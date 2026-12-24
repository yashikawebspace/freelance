import type { z } from 'zod';
import { ApiError } from './api.ts';

export type FieldErrors = Record<string, string>;

/** Validate with the SAME zod schema the server uses; returns flat "a.b.0" → message errors. */
export function validate<S extends z.ZodType>(
  schema: S,
  data: unknown,
): { ok: true; data: z.output<S>; errors: FieldErrors } | { ok: false; errors: FieldErrors } {
  const r = schema.safeParse(data);
  if (r.success) return { ok: true, data: r.data, errors: {} };
  const errors: FieldErrors = {};
  for (const issue of r.error.issues) {
    const key = issue.path.map(String).join('.') || '_form';
    errors[key] ??= issue.message;
  }
  return { ok: false, errors };
}

/** Map a server VALIDATION_ERROR (zod issues in details) back onto fields when possible. */
export function serverFieldErrors(e: unknown): FieldErrors {
  if (!(e instanceof ApiError) || e.code !== 'VALIDATION_ERROR') return {};
  const out: FieldErrors = {};
  const details = e.details as { path?: (string | number)[]; message?: string }[] | { issues?: { path?: (string | number)[]; message?: string }[] } | undefined;
  const issues = Array.isArray(details) ? details : details?.issues;
  issues?.forEach((i) => {
    const k = (i.path ?? []).map(String).join('.') || '_form';
    if (i.message) out[k] ??= i.message;
  });
  return out;
}

/** "1,320.50" → 132050 minor units; '' → undefined; invalid → NaN (zod will reject). */
export function majorToMinor(s: string): number | undefined {
  const t = s.trim();
  if (!t) return undefined;
  const n = Number(t.replace(/[,\s₹$]/g, ''));
  return Number.isFinite(n) ? Math.round(n * 100) : Number.NaN;
}

export const minorToMajorInput = (m: number | undefined): string => (m === undefined || m === null ? '' : (m / 100).toFixed(2).replace(/\.00$/, ''));

export const optStr = (s: string): string | undefined => (s.trim() ? s.trim() : undefined);
export const lines = (s: string): string[] =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
export const csv = (s: string): string[] =>
  s
    .split(',')
    .map((l) => l.trim())
    .filter(Boolean);
