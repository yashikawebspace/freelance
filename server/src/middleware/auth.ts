import type { RequestHandler } from 'express';
import { unauthorized } from '../lib/errors.ts';
import { verifyAccessToken } from '../services/token.service.ts';

/** Requires a valid, non-revoked Bearer access token. Sets req.auth. */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const header = req.get('authorization');
  const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
  if (!token) return next(unauthorized());
  const claims = await verifyAccessToken(token);
  if (!claims) return next(unauthorized('Session expired', 'TOKEN_EXPIRED'));
  req.auth = claims;
  next();
};
