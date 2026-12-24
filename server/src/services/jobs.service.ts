// Job ingestion pipeline: dedupe → hard filter → persist → realtime push → async AI
// analysis (concurrency-limited) → realtime update → Telegram alert for high-fit jobs.
import { createHash } from 'node:crypto';
import { Types } from 'mongoose';
import type { JobIngestInput, JobStatus } from '@fos/shared';
import { cache } from '../lib/cache.ts';
import { notFound } from '../lib/errors.ts';
import { createLimiter } from '../lib/semaphore.ts';
import { JOB_SUMMARY_PROJECTION, toJobDetail, toJobSummary } from '../lib/mappers.ts';
import { cursorFilter, pageOf } from '../lib/http.ts';
import { JobLead, type JobLeadDoc } from '../models/JobLead.ts';
import { publish } from '../realtime/bus.ts';
import { logger } from '../config/logger.ts';
import { getSettingsDoc, toSettingsDTO } from './settings.service.ts';
import { hardFilter } from './ingestion/hardFilter.ts';
import { matchPortfolio } from './ai/embeddings.ts';
import { analyzeJob, suggestedBidCents } from './ai/proposal.ts';
import { sendJobAlert } from './notifications/telegram.ts';

const aiLimit = createLimiter(3);
const DEDUPE_TTL = 14 * 86_400;

export type IngestSource = 'manual' | 'webhook' | 'upwork' | 'demo';
export type IngestOutcome =
  | { status: 'created'; jobId: string }
  | { status: 'duplicate' }
  | { status: 'rejected'; reasons: string[] };

const deriveExternalId = (input: JobIngestInput) =>
  input.externalId || `url:${createHash('sha256').update(input.jobUrl).digest('hex').slice(0, 32)}`;

export async function ingestJob(ownerId: Types.ObjectId, input: JobIngestInput, source: IngestSource): Promise<IngestOutcome> {
  const externalId = deriveExternalId(input);
  // Fast-path dedupe (Redis SET NX / memory); the unique index is the source of truth.
  const fresh = await cache.setNX(`dedupe:${ownerId}:${externalId}`, '1', DEDUPE_TTL);
  if (!fresh && source !== 'manual') return { status: 'duplicate' };

  const settings = toSettingsDTO(await getSettingsDoc(ownerId));
  const filter = hardFilter(input, settings.filters);
  if (!filter.pass && source !== 'manual') {
    logger.debug({ externalId, reasons: filter.reasons }, 'job rejected by hard filter');
    return { status: 'rejected', reasons: filter.reasons };
  }

  let doc: JobLeadDoc;
  try {
    doc = (
      await JobLead.create({
        ownerId,
        externalId,
        platform: input.platform,
        title: input.title,
        description: input.description,
        jobUrl: input.jobUrl,
        postedAt: input.postedAt ?? new Date(),
        jobType: input.jobType,
        budgetFixedCents: input.budgetFixedCents,
        hourlyMinCents: input.hourlyMinCents,
        hourlyMaxCents: input.hourlyMaxCents,
        proposalsCount: input.proposalsCount,
        estimatedConnectsRequired: input.estimatedConnectsRequired ?? settings.connects.defaultConnectsPerBid,
        screeningQuestions: input.screeningQuestions ?? [],
        clientInfo: input.clientInfo ?? {},
        flags: [...filter.flags, ...(filter.pass ? [] : ['MANUAL_OVERRIDE'])],
      })
    ).toObject() as JobLeadDoc;
  } catch (err) {
    if ((err as { code?: number }).code === 11000) return { status: 'duplicate' };
    throw err;
  }

  publish(ownerId, 'job', 'created', doc._id, toJobSummary(doc));
  void runAnalysis(doc._id);
  return { status: 'created', jobId: String(doc._id) };
}

/** Runs (or re-runs) AI analysis for a job. Never throws — failures are recorded on the job. */
export function runAnalysis(jobId: Types.ObjectId): Promise<void> {
  return aiLimit(async () => {
    const job = await JobLead.findById(jobId).lean<JobLeadDoc>();
    if (!job) return;
    try {
      const matches = await matchPortfolio(job.ownerId, `${job.title}\n${job.description}`);
      const r = await analyzeJob(job, matches);
      const updated = await JobLead.findByIdAndUpdate(
        jobId,
        {
          $set: {
            aiStatus: 'READY',
            aiAnalysis: {
              fitScore: r.fitScore,
              urgencyLevel: r.urgencyLevel,
              corePainPoints: r.corePainPoints,
              recommendedTechStack: r.recommendedTechStack,
              clientRedFlags: r.clientRedFlags,
              matchedPortfolio: matches.map((m) => ({ id: m.id, title: m.title, score: m.score })),
              proposals: r.proposals,
              screeningAnswers: r.screeningAnswers,
              mermaidDiagramCode: r.mermaidDiagramCode,
              suggestedBidCents: suggestedBidCents(r.suggestedBidUSD),
              estimatedTimeline: r.estimatedTimeline,
              provider: r.provider,
              model: r.model,
              latencyMs: r.latencyMs,
            },
          },
          $unset: { aiError: 1 },
        },
        { returnDocument: 'after' },
      ).lean<JobLeadDoc>();
      if (!updated) return;
      publish(job.ownerId, 'job', 'updated', jobId, toJobSummary(updated));

      const settings = toSettingsDTO(await getSettingsDoc(job.ownerId));
      if (settings.telegram.enabled && r.fitScore >= settings.filters.alertMinFitScore && updated.status === 'NEW_ALERT') {
        void sendJobAlert(settings.telegram.chatId, toJobDetail(updated));
      }
    } catch (err) {
      logger.error({ err: (err as Error).message, jobId: String(jobId) }, 'AI analysis failed');
      await JobLead.updateOne({ _id: jobId }, { $set: { aiStatus: 'FAILED', aiError: 'Analysis failed — retry later' } });
      publish(job.ownerId, 'job', 'updated', jobId);
    }
  });
}

export async function listJobs(ownerId: Types.ObjectId, q: { status?: JobStatus; minFit?: number; limit: number; cursor?: string }) {
  const filter: Record<string, unknown> = { ownerId, ...cursorFilter(q.cursor) };
  if (q.status) filter.status = q.status;
  if (q.minFit !== undefined) filter['aiAnalysis.fitScore'] = { $gte: q.minFit };
  const docs = await JobLead.aggregate<JobLeadDoc & { snippet: string }>([
    { $match: filter },
    { $sort: { _id: -1 } },
    { $limit: q.limit + 1 },
    { $project: JOB_SUMMARY_PROJECTION },
  ]);
  return pageOf(docs, q.limit, toJobSummary);
}

export async function getJob(ownerId: Types.ObjectId, id: string) {
  const job = await JobLead.findOne({ _id: id, ownerId }).lean<JobLeadDoc>();
  if (!job) throw notFound('Job');
  return toJobDetail(job);
}

export async function setJobStatus(ownerId: Types.ObjectId, id: string, status: JobStatus) {
  const job = await JobLead.findOneAndUpdate({ _id: id, ownerId }, { $set: { status } }, { returnDocument: 'after' }).lean<JobLeadDoc>();
  if (!job) throw notFound('Job');
  publish(ownerId, 'job', 'updated', job._id, toJobSummary(job));
  return toJobDetail(job);
}

export async function reanalyze(ownerId: Types.ObjectId, id: string) {
  const job = await JobLead.findOneAndUpdate({ _id: id, ownerId }, { $set: { aiStatus: 'PENDING' } }, { returnDocument: 'after' }).lean<JobLeadDoc>();
  if (!job) throw notFound('Job');
  publish(ownerId, 'job', 'updated', job._id, toJobSummary(job));
  void runAnalysis(job._id);
}
