import type { Request } from 'express';
import { Types } from 'mongoose';
import type { z } from 'zod';
import { AppError, unauthorized } from './errors.ts';

/** Parse untrusted input with a zod schema; throws a 400 with field issues on failure. */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data ?? {});
  if (!result.success) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Validation failed',
      result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}

export function ownerId(req: Request): Types.ObjectId {
  if (!req.auth) throw unauthorized();
  return new Types.ObjectId(req.auth.userId);
}

export const oid = (id: string) => new Types.ObjectId(id);

/** Cursor pagination on _id (desc). Fetches limit+1 to know whether another page exists. */
export function pageOf<T extends { _id: Types.ObjectId }, R>(
  docs: T[],
  limit: number,
  map: (d: T) => R,
): { items: R[]; nextCursor: string | null } {
  const hasMore = docs.length > limit;
  const slice = hasMore ? docs.slice(0, limit) : docs;
  return { items: slice.map(map), nextCursor: hasMore ? String(slice[slice.length - 1]!._id) : null };
}

export const cursorFilter = (cursor?: string) => (cursor ? { _id: { $lt: new Types.ObjectId(cursor) } } : {});

export const iso = (d?: Date | null) => (d ? new Date(d).toISOString() : undefined);
