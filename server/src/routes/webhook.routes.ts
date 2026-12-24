// Public webhook endpoints. Each is authenticated by a shared secret (never by cookies),
// rate-limited, body-size-capped and replay-protected.
import express, { Router } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { jobIngestSchema } from '@fos/shared';
import { env } from '../config/env.ts';
import { logger } from '../config/logger.ts';
import { cache } from '../lib/cache.ts';
import { hmacSha256Hex, safeEqual } from '../lib/crypto.ts';
import { AppError, unauthorized } from '../lib/errors.ts';
import { parse } from '../lib/http.ts';
import { webhookLimiter } from '../middleware/security.ts';
import { Settings } from '../models/Settings.ts';
import { audit } from '../models/AuditLog.ts';
import { getPrimaryOwnerId } from '../services/owner.service.ts';
import { ingestJob } from '../services/jobs.service.ts';
import { createBid } from '../services/bids.service.ts';
import { setJobStatus } from '../services/jobs.service.ts';
import { answerCallback } from '../services/notifications/telegram.ts';

const rawJson = express.json({
  limit: '100kb',
  verify: (req, _res, buf) => {
    (req as express.Request).rawBody = Buffer.from(buf);
  },
});

export const webhookRouter = Router();
const REPLAY_WINDOW_SEC = 300;

/**
 * POST /api/ingest/webhook — for Cloudflare Email Workers, Zapier, Vollna, n8n …
 * Headers: X-FOS-Timestamp: <unix seconds>, X-FOS-Signature: sha256=<hex HMAC(secret, `${ts}.${rawBody}`)>
 */
webhookRouter.post('/ingest/webhook', webhookLimiter, rawJson, async (req, res) => {
  if (!env.INGEST_WEBHOOK_SECRET) throw new AppError(404, 'NOT_FOUND', 'Route not found');
  const ts = Number(req.get('x-fos-timestamp'));
  const sig = req.get('x-fos-signature') ?? '';
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > REPLAY_WINDOW_SEC) throw unauthorized('Stale or missing timestamp');
  const expected = `sha256=${hmacSha256Hex(env.INGEST_WEBHOOK_SECRET, Buffer.concat([Buffer.from(`${ts}.`), req.rawBody ?? Buffer.alloc(0)]))}`;
  if (!safeEqual(sig, expected)) {
    audit('webhook.ingest.bad_signature', { ip: req.ip });
    throw unauthorized('Invalid signature');
  }
  // Replay protection: each signature is accepted once within the window.
  if (!(await cache.setNX(`whsig:${sig}`, '1', REPLAY_WINDOW_SEC * 2))) throw unauthorized('Replayed request');

  const owner = await getPrimaryOwnerId();
  const out = await ingestJob(owner, parse(jobIngestSchema, req.body), 'webhook');
  res.status(202).json(out);
});

const telegramUpdate = z.object({
  callback_query: z
    .object({
      id: z.string().max(100),
      data: z.string().max(64).optional(),
      message: z.object({ chat: z.object({ id: z.union([z.number(), z.string()]) }) }).optional(),
    })
    .optional(),
});

/** POST /api/telegram/webhook — inline button actions from job alerts. */
webhookRouter.post('/telegram/webhook', webhookLimiter, rawJson, async (req, res) => {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) throw new AppError(404, 'NOT_FOUND', 'Route not found');
  if (!safeEqual(req.get('x-telegram-bot-api-secret-token') ?? '', env.TELEGRAM_WEBHOOK_SECRET)) {
    audit('webhook.telegram.bad_secret', { ip: req.ip });
    throw unauthorized('Invalid secret');
  }
  res.json({ ok: true }); // ack fast; Telegram retries on slow responses

  const update = telegramUpdate.safeParse(req.body);
  const cb = update.success ? update.data.callback_query : undefined;
  if (!cb?.data || !cb.message) return;
  const chatId = String(cb.message.chat.id);
  const settings = await Settings.findOne({ 'telegram.chatId': chatId, 'telegram.enabled': true }, { ownerId: 1, connects: 1 }).lean();
  if (!settings) return void answerCallback(cb.id, 'This chat is not linked to FreelanceOS.');

  const [action, jobId] = cb.data.split(':');
  if (!jobId || !Types.ObjectId.isValid(jobId)) return void answerCallback(cb.id, 'Invalid action');
  const owner = settings.ownerId as Types.ObjectId;
  try {
    if (action === 'bid') {
      await createBid(
        owner,
        {
          jobLeadId: jobId,
          proposalVariantUsed: 'SHORT_HOOK',
          baseConnectsSpent: settings.connects?.defaultConnectsPerBid ?? 16,
          boostedConnectsSpent: 0,
          attachedArchitectureDiagram: false,
        },
        `tg-${cb.id}`.slice(0, 80),
      );
      await answerCallback(cb.id, '✅ Bid logged & Connects deducted');
    } else if (action === 'skip') {
      await setJobStatus(owner, jobId, 'SKIPPED');
      await answerCallback(cb.id, '⏭ Job skipped');
    }
  } catch (err) {
    logger.warn({ err: (err as Error).message }, 'telegram action failed');
    await answerCallback(cb.id, `⚠️ ${(err as Error).message}`);
  }
});
