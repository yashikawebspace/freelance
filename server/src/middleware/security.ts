import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { env, isProd } from '../config/env.ts';
import { logger } from '../config/logger.ts';
import { AppError } from '../lib/errors.ts';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      id: string;
      auth?: { userId: string; exp: number };
      rawBody?: Buffer;
    }
  }
}

/** Strict security headers + CSP. The SPA bundle is self-hosted, so no third-party origins are needed. */
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      // Mermaid injects <style> into its SVG output; nothing else needs inline styles.
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      fontSrc: ["'self'", 'data:'],
      connectSrc: ["'self'", ...env.APP_ORIGINS.map((o) => o.replace(/^http/, 'ws'))],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      workerSrc: ["'self'", 'blob:'],
      ...(isProd ? { upgradeInsecureRequests: [] } : {}),
    },
  },
  strictTransportSecurity: isProd ? { maxAge: 63_072_000, includeSubDomains: true, preload: true } : false,
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: 'same-origin' },
  referrerPolicy: { policy: 'no-referrer' },
});

export const permissionsPolicy: RequestHandler = (_req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
  next();
};

/** CORS allowlist. Requests without Origin (curl, server-to-server webhooks) are allowed through CORS but still need auth. */
export const corsMiddleware = cors({
  origin(origin, cb) {
    if (!origin || env.APP_ORIGINS.includes(origin)) return cb(null, true);
    cb(new AppError(403, 'CORS_REJECTED', 'Origin not allowed'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Idempotency-Key'],
  maxAge: 600,
});

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * CSRF defence-in-depth for cookie-bearing routes. API auth uses a Bearer header (not
 * auto-attached by browsers), and the refresh cookie is SameSite=Strict; on top of that,
 * every state-changing browser request must carry a custom header (forces a CORS preflight)
 * and, when an Origin header is present, it must be allowlisted.
 */
export const csrfGuard: RequestHandler = (req, _res, next) => {
  if (!UNSAFE.has(req.method)) return next();
  const origin = req.get('origin');
  if (origin && !env.APP_ORIGINS.includes(origin)) return next(new AppError(403, 'CSRF_REJECTED', 'Origin not allowed'));
  if (req.get('x-requested-with') !== 'fos') return next(new AppError(403, 'CSRF_REJECTED', 'Missing request header'));
  next();
};

export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.get('x-request-id');
  req.id = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
};

export const requestLogger: RequestHandler = (req, res, next) => {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'debug';
    logger[level]({ id: req.id, method: req.method, url: req.originalUrl.split('?')[0], status: res.statusCode, ms: Math.round(ms) }, 'http');
  });
  next();
};

const limiterBase = {
  standardHeaders: 'draft-8' as const,
  legacyHeaders: false,
  handler: (_req: Request, _res: Response, next: NextFunction) =>
    next(new AppError(429, 'RATE_LIMITED', 'Too many requests, please slow down.')),
};

/** Global API budget per client IP. */
export const apiLimiter = rateLimit({ ...limiterBase, windowMs: 60_000, limit: 600 });
/** Brute-force protection for credential endpoints (on top of per-account lockout). */
export const authLimiter = rateLimit({ ...limiterBase, windowMs: 15 * 60_000, limit: 20, skipSuccessfulRequests: true });
/** Refresh is called on boot + every ~9 min per tab. */
export const refreshLimiter = rateLimit({ ...limiterBase, windowMs: 60_000, limit: 30 });
/** LLM-backed endpoints (cost + abuse control). */
export const aiLimiter = rateLimit({ ...limiterBase, windowMs: 60_000, limit: 12 });
/** Public webhooks. */
export const webhookLimiter = rateLimit({ ...limiterBase, windowMs: 60_000, limit: 120 });
