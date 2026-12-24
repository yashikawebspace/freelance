// Small key/value cache with TTL. Uses Redis when configured, otherwise an in-process
// bounded LRU-ish map. Per-user invalidation uses a version counter in the key, so a
// single INCR invalidates every cached view for that user without SCAN/KEYS.
import { redis } from '../config/redis.ts';

interface Entry {
  value: string;
  expiresAt: number;
}

const MAX_ENTRIES = 5000;
const mem = new Map<string, Entry>();

function memGet(key: string): string | null {
  const e = mem.get(key);
  if (!e) return null;
  if (e.expiresAt <= Date.now()) {
    mem.delete(key);
    return null;
  }
  return e.value;
}

function memSet(key: string, value: string, ttlSec: number) {
  if (mem.size >= MAX_ENTRIES) {
    const oldest = mem.keys().next().value;
    if (oldest !== undefined) mem.delete(oldest);
  }
  mem.set(key, { value, expiresAt: Date.now() + ttlSec * 1000 });
}

setInterval(() => {
  const now = Date.now();
  for (const [k, e] of mem) if (e.expiresAt <= now) mem.delete(k);
}, 60_000).unref();

export const cache = {
  async get<T>(key: string): Promise<T | null> {
    const raw = redis ? await redis.get(key) : memGet(key);
    return raw ? (JSON.parse(raw) as T) : null;
  },
  async set(key: string, value: unknown, ttlSec: number): Promise<void> {
    const raw = JSON.stringify(value);
    if (redis) await redis.set(key, raw, 'EX', ttlSec);
    else memSet(key, raw, ttlSec);
  },
  async del(key: string): Promise<void> {
    if (redis) await redis.del(key);
    else mem.delete(key);
  },
  /** Atomic "set if absent" — used for dedupe, idempotency keys and replay nonces. Returns true if newly set. */
  async setNX(key: string, value: string, ttlSec: number): Promise<boolean> {
    if (redis) return (await redis.set(key, value, 'EX', ttlSec, 'NX')) === 'OK';
    if (memGet(key) !== null) return false;
    memSet(key, value, ttlSec);
    return true;
  },
  async incr(key: string): Promise<number> {
    if (redis) return redis.incr(key);
    const next = Number(memGet(key) ?? '0') + 1;
    memSet(key, String(next), 30 * 86_400);
    return next;
  },
};

/** Per-user cache namespace version. Bump it to invalidate all derived views for a user. */
async function userVersion(userId: string): Promise<number> {
  return Number((await cache.get<number>(`uv:${userId}`)) ?? 0);
}

export async function invalidateUserCache(userId: string): Promise<void> {
  await cache.incr(`uv:${userId}`);
}

/** Read-through cache for expensive per-user aggregations (finance, funnel stats, overview). */
export async function cached<T>(userId: string, name: string, ttlSec: number, compute: () => Promise<T>): Promise<T> {
  const key = `uc:${userId}:${await userVersion(userId)}:${name}`;
  const hit = await cache.get<T>(key);
  if (hit !== null) return hit;
  const value = await compute();
  await cache.set(key, value, ttlSec);
  return value;
}
