import type { Types } from 'mongoose';
import { z } from 'zod';
import { portfolioCreateSchema, portfolioUpdateSchema } from '@fos/shared';
import { notFound } from '../lib/errors.ts';
import { toPortfolioDTO } from '../lib/mappers.ts';
import { PortfolioItem, type PortfolioDoc } from '../models/PortfolioItem.ts';
import { publish } from '../realtime/bus.ts';
import { embed } from './ai/embeddings.ts';
import { logger } from '../config/logger.ts';

const embedText = (p: Pick<PortfolioDoc, 'title' | 'techStack' | 'problemSolved' | 'architectureHighlights'> & { metricsAchieved?: string | null }) =>
  [p.title, (p.techStack ?? []).join(', '), p.problemSolved, p.architectureHighlights, p.metricsAchieved ?? ''].join('\n');

async function refreshEmbedding(ownerId: Types.ObjectId, id: Types.ObjectId) {
  const p = await PortfolioItem.findOne({ _id: id, ownerId }).lean<PortfolioDoc>();
  if (!p) return;
  const vector = await embed(embedText(p));
  if (!vector) return;
  await PortfolioItem.updateOne({ _id: id }, { $set: { embedding: vector } });
  publish(ownerId, 'portfolio', 'updated', id);
}

export async function listPortfolio(ownerId: Types.ObjectId) {
  const docs = await PortfolioItem.aggregate<PortfolioDoc & { hasEmbedding: boolean }>([
    { $match: { ownerId } },
    { $sort: { updatedAt: -1 } },
    { $limit: 200 },
    { $addFields: { hasEmbedding: { $gt: [{ $size: { $ifNull: ['$embedding', []] } }, 0] } } },
    { $project: { embedding: 0, ownerId: 0 } },
  ]);
  return docs.map(toPortfolioDTO);
}

const clean = <T extends Record<string, unknown>>(o: T) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === '' ? undefined : v])) as T;

export async function createPortfolio(ownerId: Types.ObjectId, input: z.output<typeof portfolioCreateSchema>) {
  const doc = await PortfolioItem.create({ ...clean(input), ownerId });
  publish(ownerId, 'portfolio', 'created', doc._id);
  refreshEmbedding(ownerId, doc._id).catch((err) => logger.warn({ err: err.message }, 'embedding failed'));
  return toPortfolioDTO(doc.toObject() as PortfolioDoc);
}

export async function updatePortfolio(ownerId: Types.ObjectId, id: string, input: z.output<typeof portfolioUpdateSchema>) {
  const doc = await PortfolioItem.findOneAndUpdate({ _id: id, ownerId }, { $set: clean(input) }, { returnDocument: 'after', runValidators: true }).lean<PortfolioDoc>();
  if (!doc) throw notFound('Portfolio item');
  publish(ownerId, 'portfolio', 'updated', doc._id);
  refreshEmbedding(ownerId, doc._id).catch((err) => logger.warn({ err: err.message }, 'embedding failed'));
  return toPortfolioDTO(doc);
}

export async function deletePortfolio(ownerId: Types.ObjectId, id: string) {
  const r = await PortfolioItem.deleteOne({ _id: id, ownerId });
  if (r.deletedCount !== 1) throw notFound('Portfolio item');
  publish(ownerId, 'portfolio', 'deleted', id);
}
