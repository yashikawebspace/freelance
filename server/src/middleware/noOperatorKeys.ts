import type { RequestHandler } from 'express';
import { AppError } from '../lib/errors.ts';

const MAX_DEPTH = 12;

function hasForbiddenKey(value: unknown, depth = 0): boolean {
  if (depth > MAX_DEPTH) return true;
  if (Array.isArray(value)) return value.some((v) => hasForbiddenKey(v, depth + 1));
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (key.startsWith('$') || key.includes('.') || key === '__proto__' || key === 'constructor' || key === 'prototype')
        return true;
      if (hasForbiddenKey((value as Record<string, unknown>)[key], depth + 1)) return true;
    }
  }
  return false;
}

/**
 * Rejects (does not mutate — Express 5 req.query is a read-only getter) any request whose
 * JSON body or query string carries Mongo operator keys, dotted paths or prototype-pollution
 * keys, or is nested absurdly deep.
 */
export const noOperatorKeys: RequestHandler = (req, _res, next) => {
  if (hasForbiddenKey(req.body) || hasForbiddenKey(req.query)) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'Request contains forbidden keys'));
  }
  next();
};
