// Portfolio RAG: Gemini embeddings (gemini-embedding-2; text-embedding-004 was shut down
// in Jan 2026) + MongoDB Atlas $vectorSearch when an index is configured, otherwise an
// in-process cosine scan (a freelancer's portfolio is tens of items, so this is ~µs).
import type { Types } from 'mongoose';
import { env } from '../../config/env.ts';
import { logger } from '../../config/logger.ts';
import { PortfolioItem } from '../../models/PortfolioItem.ts';

export const embeddingsAvailable = () => !!env.GEMINI_API_KEY;

export async function embed(text: string): Promise<number[] | null> {
  if (!env.GEMINI_API_KEY) return null;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_EMBEDDING_MODEL)}:embedContent`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
        body: JSON.stringify({
          content: { parts: [{ text: text.slice(0, 24_000) }] },
          outputDimensionality: env.EMBEDDING_DIMENSIONS,
        }),
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { embedding?: { values?: number[] } };
    const v = data.embedding?.values;
    if (!Array.isArray(v) || v.length === 0) throw new Error('empty embedding');
    return normalize(v);
  } catch (err) {
    logger.warn({ err: (err as Error).message }, 'Embedding request failed');
    return null;
  }
}

function normalize(v: number[]): number[] {
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}

const cosine = (a: number[], b: number[]) => {
  let dot = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) dot += a[i]! * b[i]!;
  return dot; // vectors are pre-normalised
};

const tokenize = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9.+#\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 1),
  );

export interface PortfolioMatch {
  id: Types.ObjectId;
  title: string;
  score: number;
  techStack: string[];
  problemSolved: string;
  metricsAchieved?: string;
  liveUrl?: string;
}

export async function matchPortfolio(ownerId: Types.ObjectId, jobText: string, limit = 2): Promise<PortfolioMatch[]> {
  const queryVector = await embed(jobText);

  if (queryVector && env.ATLAS_VECTOR_INDEX) {
    try {
      const rows = await PortfolioItem.aggregate([
        {
          $vectorSearch: {
            index: env.ATLAS_VECTOR_INDEX,
            path: 'embedding',
            queryVector,
            numCandidates: 50,
            limit,
            filter: { ownerId },
          },
        },
        { $project: { title: 1, techStack: 1, problemSolved: 1, metricsAchieved: 1, liveUrl: 1, score: { $meta: 'vectorSearchScore' } } },
      ]);
      return rows.map((r) => ({ ...r, id: r._id, score: Math.round(r.score * 100) / 100 }));
    } catch (err) {
      logger.warn({ err: (err as Error).message }, '$vectorSearch failed; falling back to in-process cosine');
    }
  }

  const items = await PortfolioItem.find({ ownerId })
    .select('+embedding title techStack problemSolved metricsAchieved liveUrl architectureHighlights')
    .limit(200)
    .lean();
  const jobTokens = tokenize(jobText);

  return items
    .map((p) => {
      let score: number;
      if (queryVector && p.embedding?.length) score = cosine(queryVector, p.embedding);
      else {
        // Keyword fallback: weighted overlap of the item's stack/title with the job text.
        const stack = (p.techStack ?? []).map((t) => t.toLowerCase());
        const stackHits = stack.filter((t) => jobTokens.has(t) || jobText.toLowerCase().includes(t)).length;
        const titleHits = [...tokenize(`${p.title} ${p.architectureHighlights}`)].filter((t) => jobTokens.has(t)).length;
        score = Math.min(1, (stackHits / Math.max(3, stack.length)) * 0.75 + Math.min(titleHits, 10) * 0.025);
      }
      return {
        id: p._id,
        title: p.title,
        score: Math.round(score * 100) / 100,
        techStack: p.techStack ?? [],
        problemSolved: p.problemSolved,
        metricsAchieved: p.metricsAchieved ?? undefined,
        liveUrl: p.liveUrl ?? undefined,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
