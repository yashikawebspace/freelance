import type { Types } from 'mongoose';
import type { IntegrationsDTO, OverviewDTO } from '@fos/shared';
import { env } from '../config/env.ts';
import { redis } from '../config/redis.ts';
import { cached } from '../lib/cache.ts';
import { BidRecord } from '../models/BidRecord.ts';
import { ClientContract } from '../models/ClientContract.ts';
import { Invoice } from '../models/Invoice.ts';
import { JobLead } from '../models/JobLead.ts';
import { PortfolioItem } from '../models/PortfolioItem.ts';
import { primaryModelLabel } from './ai/llm.ts';
import { bidStats, getWallet } from './bids.service.ts';
import { getFx } from './fx.service.ts';

export const integrations = (): IntegrationsDTO => ({
  groq: !!env.GROQ_API_KEY,
  gemini: !!env.GEMINI_API_KEY,
  embeddings: !!env.GEMINI_API_KEY,
  telegram: !!env.TELEGRAM_BOT_TOKEN,
  upwork: !!env.UPWORK_ACCESS_TOKEN,
  ingestWebhook: !!env.INGEST_WEBHOOK_SECRET,
  demoFeed: env.DEMO_FEED_SECONDS > 0,
  redis: !!redis,
});

export async function overview(ownerId: Types.ObjectId): Promise<OverviewDTO> {
  const counts = await cached(String(ownerId), 'overview-counts', 30, async () => {
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const [newJobs, bidsSentMonth, activeContracts, gross, portfolioCount] = await Promise.all([
      JobLead.countDocuments({ ownerId, status: 'NEW_ALERT' }),
      BidRecord.countDocuments({ ownerId, submittedAt: { $gte: monthStart } }),
      ClientContract.countDocuments({ ownerId, status: 'ACTIVE' }),
      Invoice.aggregate<{ total: number }>([
        { $match: { ownerId, invoiceType: 'FINAL_EXPORT_INVOICE', status: { $ne: 'VOID' }, issueDate: { $gte: monthStart } } },
        { $group: { _id: null, total: { $sum: '$grossTotalCents' } } },
      ]),
      PortfolioItem.countDocuments({ ownerId }),
    ]);
    return { newJobs, bidsSentMonth, activeContracts, grossBilledMonthCents: gross[0]?.total ?? 0, portfolioCount };
  });
  const [wallet, fx, stats] = await Promise.all([getWallet(ownerId), getFx(), bidStats(ownerId)]);
  return {
    ...counts,
    wallet,
    fx,
    avgTimeToSubmitSeconds: stats.avgTimeToSubmitSeconds,
    integrations: integrations(),
    aiModel: primaryModelLabel(),
  };
}
