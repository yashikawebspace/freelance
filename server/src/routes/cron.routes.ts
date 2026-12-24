// Scheduled-job endpoints for Vercel Cron (serverless has no long-lived timers).
// Vercel sends `Authorization: Bearer <CRON_SECRET>`; anything else is rejected.
import { Router } from 'express';
import { env } from '../config/env.ts';
import { safeEqual } from '../lib/crypto.ts';
import { AppError, unauthorized } from '../lib/errors.ts';
import { runFxSync, runOverdueCheck } from '../jobs/scheduler.ts';

export const cronRouter = Router();

cronRouter.use((req, _res, next) => {
  if (!env.CRON_SECRET) return next(new AppError(404, 'NOT_FOUND', 'Route not found'));
  if (!safeEqual(req.get('authorization') ?? '', `Bearer ${env.CRON_SECRET}`)) return next(unauthorized('Invalid cron secret'));
  next();
});

cronRouter.get('/daily', async (_req, res) => {
  await runFxSync();
  const overdue = await runOverdueCheck();
  res.setHeader('Cache-Control', 'no-store');
  res.json({ ok: true, overdue });
});
