// Human-in-the-loop bid logging + Connects wallet (blueprint Workflow 3).
// Connects are deducted with a conditional atomic update ({balance: {$gte: n}}) inside a
// transaction, guarded by a per-job unique index and an Idempotency-Key — so double
// clicks, retries, Telegram + web at once, or parallel tabs can never double-spend.
import mongoose, { Types } from 'mongoose';
import {
  computeBidCost,
  defaultConnectCostPaise,
  INTERVIEW_STAGES,
  PROPOSAL_VARIANTS,
  safeRate,
  VIEWED_STAGES,
  type BidStatsDTO,
  type FunnelStage,
  type WalletDTO,
} from '@fos/shared';
import { z } from 'zod';
import { bidCreateSchema } from '@fos/shared';
import { cached } from '../lib/cache.ts';
import { conflict, notFound } from '../lib/errors.ts';
import { cursorFilter, pageOf } from '../lib/http.ts';
import { toBidDTO } from '../lib/mappers.ts';
import { BidRecord, type BidDoc } from '../models/BidRecord.ts';
import { ClientContract } from '../models/ClientContract.ts';
import { JobLead, type JobLeadDoc } from '../models/JobLead.ts';
import { Wallet } from '../models/Finance.ts';
import { audit } from '../models/AuditLog.ts';
import { publish } from '../realtime/bus.ts';
import { getUsdInr } from './fx.service.ts';
import { getSettingsDoc, toSettingsDTO } from './settings.service.ts';

type BidCreateInput = z.output<typeof bidCreateSchema>;

async function ensureWallet(ownerId: Types.ObjectId) {
  return Wallet.findOneAndUpdate({ ownerId }, { $setOnInsert: { ownerId } }, { upsert: true, returnDocument: 'after' }).lean();
}

export async function getWallet(ownerId: Types.ObjectId): Promise<WalletDTO> {
  const [w, rate, settings] = await Promise.all([ensureWallet(ownerId), getUsdInr(), getSettingsDoc(ownerId)]);
  const s = toSettingsDTO(settings);
  const avg =
    w!.totalPurchased > 0
      ? Math.round(w!.totalPaidPaise / w!.totalPurchased)
      : defaultConnectCostPaise(s.connects.costPerConnectCents, s.connects.gstPercent, rate);
  const valuePaise = w!.balance * avg;
  return {
    balance: w!.balance,
    totalPurchased: w!.totalPurchased,
    totalPaidPaise: w!.totalPaidPaise,
    avgCostPerConnectPaise: avg,
    valuePaise,
    valueCents: Math.round(valuePaise / rate),
  };
}

export async function adjustWallet(ownerId: Types.ObjectId, delta: number, reason: string, ip?: string): Promise<WalletDTO> {
  await ensureWallet(ownerId);
  const filter = delta < 0 ? { ownerId, balance: { $gte: -delta } } : { ownerId };
  const res = await Wallet.updateOne(filter, { $inc: { balance: delta } });
  if (res.modifiedCount !== 1) throw conflict('Not enough Connects in wallet', 'INSUFFICIENT_CONNECTS');
  audit('wallet.adjusted', { ownerId, ip, meta: { delta, reason } });
  publish(ownerId, 'wallet', 'updated');
  return getWallet(ownerId);
}

async function revenueForBids(ownerId: Types.ObjectId, bids: BidDoc[]): Promise<Map<string, number>> {
  const ids = bids.map((b) => b.convertedContractId).filter(Boolean) as Types.ObjectId[];
  if (ids.length === 0) return new Map();
  const contracts = await ClientContract.find({ ownerId, _id: { $in: ids } }, { totalContractValueCents: 1 }).lean();
  return new Map(contracts.map((c) => [String(c._id), c.totalContractValueCents]));
}

export async function listBids(ownerId: Types.ObjectId, q: { stage?: FunnelStage; limit: number; cursor?: string }) {
  const filter: Record<string, unknown> = { ownerId, ...cursorFilter(q.cursor) };
  if (q.stage) filter.funnelStage = q.stage;
  const docs = await BidRecord.find(filter, { finalProposalText: 0, idempotencyKey: 0 })
    .sort({ _id: -1 })
    .limit(q.limit + 1)
    .lean<BidDoc[]>();
  const revenue = await revenueForBids(ownerId, docs);
  return pageOf(docs, q.limit, (b) => toBidDTO(b, revenue.get(String(b.convertedContractId)) ?? 0));
}

export async function createBid(ownerId: Types.ObjectId, input: BidCreateInput, idempotencyKey: string | undefined, ip?: string) {
  if (idempotencyKey) {
    const existing = await BidRecord.findOne({ ownerId, idempotencyKey }).lean<BidDoc>();
    if (existing) return { bid: toBidDTO(existing), replayed: true };
  }
  const job = await JobLead.findOne({ _id: input.jobLeadId, ownerId }).lean<JobLeadDoc>();
  if (!job) throw notFound('Job');

  const totalConnects = input.baseConnectsSpent + input.boostedConnectsSpent;
  const [wallet, rate] = await Promise.all([getWallet(ownerId), getUsdInr()]);
  const cost = computeBidCost(totalConnects, wallet.avgCostPerConnectPaise, rate);
  const now = new Date();

  let created: BidDoc | undefined;
  try {
    await mongoose.connection.transaction(async (session) => {
      if (totalConnects > 0) {
        const debit = await Wallet.updateOne(
          { ownerId, balance: { $gte: totalConnects } },
          { $inc: { balance: -totalConnects } },
          { session },
        );
        if (debit.modifiedCount !== 1) throw conflict(`Not enough Connects (need ${totalConnects}, have ${wallet.balance})`, 'INSUFFICIENT_CONNECTS');
      }
      const [bid] = await BidRecord.create(
        [
          {
            ownerId,
            jobLeadId: job._id,
            jobTitle: job.title,
            jobUrl: job.jobUrl,
            platform: job.platform,
            submittedAt: now,
            timeToSubmitSeconds: Math.max(0, Math.round((now.getTime() - new Date(job.ingestedAt).getTime()) / 1000)),
            baseConnectsSpent: input.baseConnectsSpent,
            boostedConnectsSpent: input.boostedConnectsSpent,
            totalConnectsSpent: totalConnects,
            totalBidCostCents: cost.totalBidCostCents,
            totalBidCostPaise: cost.totalBidCostPaise,
            proposalVariantUsed: input.proposalVariantUsed,
            finalProposalText: input.finalProposalText,
            proposedRateOrBudgetCents: input.proposedRateOrBudgetCents,
            attachedArchitectureDiagram: input.attachedArchitectureDiagram,
            idempotencyKey,
          },
        ],
        { session },
      );
      await JobLead.updateOne({ _id: job._id }, { $set: { status: 'BID_SUBMITTED' } }, { session });
      created = bid!.toObject() as BidDoc;
    });
  } catch (err) {
    if ((err as { code?: number }).code === 11000) {
      if (idempotencyKey) {
        const existing = await BidRecord.findOne({ ownerId, idempotencyKey }).lean<BidDoc>();
        if (existing) return { bid: toBidDTO(existing), replayed: true };
      }
      throw conflict('A bid was already logged for this job', 'BID_EXISTS');
    }
    throw err;
  }

  audit('bid.created', { ownerId, ip, meta: { jobId: String(job._id), connects: totalConnects } });
  publish(ownerId, 'bid', 'created', created!._id);
  publish(ownerId, 'wallet', 'updated');
  publish(ownerId, 'job', 'updated', job._id);
  return { bid: toBidDTO(created!), replayed: false };
}

export async function updateBidStage(ownerId: Types.ObjectId, id: string, stage: FunnelStage) {
  const bid = await BidRecord.findOne({ _id: id, ownerId }).lean<BidDoc>();
  if (!bid) throw notFound('Bid');
  if (bid.funnelStage === 'JOB_CANCELLED_REFUNDED' && stage !== 'JOB_CANCELLED_REFUNDED')
    throw conflict('Refunded bids cannot change stage', 'BID_REFUNDED');

  const $set: Record<string, unknown> = { funnelStage: stage };
  const now = new Date();
  if (VIEWED_STAGES.includes(stage) && !bid.viewedAt) $set.viewedAt = now;
  if (INTERVIEW_STAGES.includes(stage) && !bid.repliedAt) $set.repliedAt = now;

  if (stage === 'JOB_CANCELLED_REFUNDED' && (bid.connectsRefunded ?? 0) === 0 && bid.totalConnectsSpent > 0) {
    await mongoose.connection.transaction(async (session) => {
      const r = await BidRecord.updateOne(
        { _id: bid._id, ownerId, connectsRefunded: 0 },
        { $set: { ...$set, connectsRefunded: bid.totalConnectsSpent } },
        { session },
      );
      if (r.modifiedCount !== 1) throw conflict('Bid already refunded', 'BID_REFUNDED');
      await Wallet.updateOne({ ownerId }, { $inc: { balance: bid.totalConnectsSpent } }, { session });
    });
    publish(ownerId, 'wallet', 'updated');
  } else {
    await BidRecord.updateOne({ _id: bid._id, ownerId }, { $set });
  }
  const updated = await BidRecord.findById(bid._id).lean<BidDoc>();
  publish(ownerId, 'bid', 'updated', bid._id);
  const revenue = await revenueForBids(ownerId, [updated!]);
  return toBidDTO(updated!, revenue.get(String(updated!.convertedContractId)) ?? 0);
}

export async function bidStats(ownerId: Types.ObjectId): Promise<BidStatsDTO> {
  return cached(String(ownerId), 'bidStats', 60, async () => {
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);

    const [agg] = await BidRecord.aggregate<{
      totals: { sent: number; viewed: number; interviews: number; won: number; cost: number; avgTts: number }[];
      month: { connects: number; cents: number; paise: number }[];
      byVariant: { _id: string; sent: number; viewed: number; interviews: number; won: number }[];
    }>([
      { $match: { ownerId } },
      {
        $addFields: {
          isViewed: { $in: ['$funnelStage', VIEWED_STAGES] },
          isInterview: { $in: ['$funnelStage', INTERVIEW_STAGES] },
          isWon: { $eq: ['$funnelStage', 'WON'] },
          netConnects: { $subtract: ['$totalConnectsSpent', { $ifNull: ['$connectsRefunded', 0] }] },
          netCostCents: {
            $cond: [{ $gt: [{ $ifNull: ['$connectsRefunded', 0] }, 0] }, 0, '$totalBidCostCents'],
          },
          netCostPaise: {
            $cond: [{ $gt: [{ $ifNull: ['$connectsRefunded', 0] }, 0] }, 0, '$totalBidCostPaise'],
          },
        },
      },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                sent: { $sum: 1 },
                viewed: { $sum: { $cond: ['$isViewed', 1, 0] } },
                interviews: { $sum: { $cond: ['$isInterview', 1, 0] } },
                won: { $sum: { $cond: ['$isWon', 1, 0] } },
                cost: { $sum: '$netCostCents' },
                avgTts: { $avg: '$timeToSubmitSeconds' },
              },
            },
          ],
          month: [
            { $match: { submittedAt: { $gte: monthStart } } },
            { $group: { _id: null, connects: { $sum: '$netConnects' }, cents: { $sum: '$netCostCents' }, paise: { $sum: '$netCostPaise' } } },
          ],
          byVariant: [
            {
              $group: {
                _id: '$proposalVariantUsed',
                sent: { $sum: 1 },
                viewed: { $sum: { $cond: ['$isViewed', 1, 0] } },
                interviews: { $sum: { $cond: ['$isInterview', 1, 0] } },
                won: { $sum: { $cond: ['$isWon', 1, 0] } },
              },
            },
          ],
        },
      },
    ]);
    const [rev] = await ClientContract.aggregate<{ total: number }>([
      { $match: { ownerId, sourceBidId: { $exists: true } } },
      { $group: { _id: null, total: { $sum: '$totalContractValueCents' } } },
    ]);

    const t = agg?.totals[0] ?? { sent: 0, viewed: 0, interviews: 0, won: 0, cost: 0, avgTts: 0 };
    const m = agg?.month[0] ?? { connects: 0, cents: 0, paise: 0 };
    const revenueWonCents = rev?.total ?? 0;
    const variantMap = new Map((agg?.byVariant ?? []).map((v) => [v._id, v]));
    return {
      monthLabel: monthStart.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
      sent: t.sent,
      viewed: t.viewed,
      interviews: t.interviews,
      won: t.won,
      viewRate: safeRate(t.viewed, t.sent),
      replyRate: safeRate(t.interviews, t.sent),
      winRate: safeRate(t.won, t.sent),
      connectsSpentMonth: m.connects,
      bidCostCentsMonth: m.cents,
      bidCostPaiseMonth: m.paise,
      totalBidCostCents: t.cost,
      costPerInterviewCents: t.interviews > 0 ? Math.round(t.cost / t.interviews) : 0,
      cacCents: t.won > 0 ? Math.round(t.cost / t.won) : 0,
      revenueWonCents,
      roas: t.cost > 0 ? Math.round((revenueWonCents / t.cost) * 10) / 10 : 0,
      avgTimeToSubmitSeconds: Math.round(t.avgTts ?? 0),
      byVariant: PROPOSAL_VARIANTS.map((variant) => {
        const v = variantMap.get(variant);
        return { variant, sent: v?.sent ?? 0, viewed: v?.viewed ?? 0, interviews: v?.interviews ?? 0, won: v?.won ?? 0 };
      }),
    };
  });
}
