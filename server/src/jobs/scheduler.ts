// Lightweight background scheduler. Each task takes a short distributed lock (Redis SET NX
// when configured) so running several API instances never duplicates work.
import { env } from '../config/env.ts';
import { logger } from '../config/logger.ts';
import { cache } from '../lib/cache.ts';
import { Invoice } from '../models/Invoice.ts';
import { publish } from '../realtime/bus.ts';
import { syncFxRate } from '../services/fx.service.ts';
import { ingestJob } from '../services/jobs.service.ts';
import { findPrimaryOwnerId } from '../services/owner.service.ts';
import { fetchUpworkJobs } from '../services/ingestion/upwork.ts';
import { nextDemoJob } from '../services/ingestion/demo.ts';

const timers: NodeJS.Timeout[] = [];

function every(name: string, ms: number, task: () => Promise<void>, runAtStart = false) {
  const run = async () => {
    // Lock slightly shorter than the interval.
    if (!(await cache.setNX(`lock:${name}`, String(process.pid), Math.max(5, Math.floor(ms / 1000) - 2)))) return;
    try {
      await task();
    } catch (err) {
      logger.warn({ task: name, err: (err as Error).message }, 'scheduled task failed');
    }
  };
  if (runAtStart) setTimeout(run, 2_000).unref();
  timers.push(setInterval(run, ms).unref());
}

/** FX rate sync — shared by the in-process scheduler and the Vercel Cron endpoint. */
export async function runFxSync(): Promise<void> {
  const changed = await syncFxRate();
  const owner = await findPrimaryOwnerId();
  if (changed && owner) publish(owner, 'fx', 'updated');
}

/** Flag unpaid export invoices past their due date — shared by scheduler and cron. */
export async function runOverdueCheck(): Promise<number> {
  const r = await Invoice.updateMany(
    { invoiceType: 'FINAL_EXPORT_INVOICE', status: 'SENT', dueDate: { $lt: new Date() } },
    { $set: { status: 'OVERDUE' } },
  );
  if (r.modifiedCount > 0) {
    const owner = await findPrimaryOwnerId();
    if (owner) publish(owner, 'invoice', 'updated');
  }
  return r.modifiedCount;
}

export function startScheduler() {
  every('fx-sync', 6 * 3_600_000, runFxSync, true);
  every('invoice-overdue', 3_600_000, async () => void (await runOverdueCheck()), true);

  if (env.UPWORK_ACCESS_TOKEN) {
    every('upwork-poll', env.UPWORK_POLL_SECONDS * 1000, async () => {
      const owner = await findPrimaryOwnerId();
      if (!owner) return;
      const jobs = await fetchUpworkJobs();
      let created = 0;
      for (const job of jobs) if ((await ingestJob(owner, job, 'upwork')).status === 'created') created++;
      if (created) logger.info({ created, scanned: jobs.length }, 'Upwork poll ingested jobs');
    });
  }

  if (env.DEMO_FEED_SECONDS > 0) {
    logger.warn({ every: env.DEMO_FEED_SECONDS }, 'Demo job feed enabled (development only)');
    every('demo-feed', env.DEMO_FEED_SECONDS * 1000, async () => {
      const owner = await findPrimaryOwnerId();
      if (owner) await ingestJob(owner, nextDemoJob(), 'demo');
    });
  }
}

export function stopScheduler() {
  for (const t of timers) clearInterval(t);
  timers.length = 0;
}
