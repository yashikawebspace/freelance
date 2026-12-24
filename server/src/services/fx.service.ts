// Live USD→INR mid-market rate. Primary: Frankfurter (ECB reference, no key; the
// api.frankfurter.app host now 301s to api.frankfurter.dev). Fallback: open.er-api.com.
import type { FxDTO } from '@fos/shared';
import { logger } from '../config/logger.ts';
import { FxRate } from '../models/Finance.ts';

const PAIR = 'USD_INR';
const STALE_MS = 12 * 3_600_000;
const DEFAULT_RATE = 93.3; // Only used if the DB has never seen a live rate.

let memo: { rate: number; source: string; fetchedAt: Date } | null = null;

const sane = (r: unknown): r is number => typeof r === 'number' && Number.isFinite(r) && r > 40 && r < 250;

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchLive(): Promise<{ rate: number; source: string }> {
  try {
    const j = (await fetchJson('https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR')) as { rates?: { INR?: number } };
    if (sane(j.rates?.INR)) return { rate: j.rates.INR, source: 'frankfurter.dev (ECB)' };
  } catch (err) {
    logger.warn({ err: (err as Error).message }, 'Frankfurter FX fetch failed');
  }
  const j = (await fetchJson('https://open.er-api.com/v6/latest/USD')) as { rates?: { INR?: number } };
  if (sane(j.rates?.INR)) return { rate: j.rates.INR, source: 'open.er-api.com' };
  throw new Error('No valid FX rate from providers');
}

/** Called by the scheduler every 6h. Returns true if the rate changed. */
export async function syncFxRate(): Promise<boolean> {
  const live = await fetchLive();
  const prev = memo?.rate;
  const doc = await FxRate.findOneAndUpdate(
    { _id: PAIR },
    { $set: { rate: live.rate, source: live.source, fetchedAt: new Date() } },
    { upsert: true, returnDocument: 'after' },
  ).lean();
  memo = { rate: doc!.rate, source: doc!.source, fetchedAt: doc!.fetchedAt };
  logger.info({ rate: live.rate, source: live.source }, 'FX rate synced');
  return prev !== live.rate;
}

export async function getFx(): Promise<FxDTO> {
  if (!memo) {
    const doc = await FxRate.findById(PAIR).lean();
    memo = doc
      ? { rate: doc.rate, source: doc.source, fetchedAt: doc.fetchedAt }
      : { rate: DEFAULT_RATE, source: 'default (offline)', fetchedAt: new Date(0) };
  }
  return {
    rate: memo.rate,
    source: memo.source,
    fetchedAt: memo.fetchedAt.toISOString(),
    stale: Date.now() - memo.fetchedAt.getTime() > STALE_MS,
  };
}

export const getUsdInr = async () => (await getFx()).rate;
