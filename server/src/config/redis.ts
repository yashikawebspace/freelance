import { Redis } from 'ioredis';
import { env } from './env.ts';
import { logger } from './logger.ts';

/** Optional Redis (Upstash works). When REDIS_URL is unset, callers fall back to in-process stores. */
export const redis: Redis | null = env.REDIS_URL
  ? new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 2,
      enableAutoPipelining: true,
      lazyConnect: false,
      tls: env.REDIS_URL.startsWith('rediss://') ? {} : undefined,
    })
  : null;

redis?.on('error', (err) => logger.error({ err: err.message }, 'Redis error'));
redis?.on('ready', () => logger.info('Redis connected'));

export async function closeRedis() {
  if (redis) await redis.quit().catch(() => undefined);
}
