import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import express from 'express';
import { env, isProd, SERVER_ROOT } from './config/env.ts';
import { requireAuth } from './middleware/auth.ts';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.ts';
import { noOperatorKeys } from './middleware/noOperatorKeys.ts';
import {
  apiLimiter,
  corsMiddleware,
  csrfGuard,
  permissionsPolicy,
  requestId,
  requestLogger,
  securityHeaders,
} from './middleware/security.ts';
import { apiRouter } from './routes/api.routes.ts';
import { authRouter } from './routes/auth.routes.ts';
import { webhookRouter } from './routes/webhook.routes.ts';
import { cronRouter } from './routes/cron.routes.ts';
import { embeddedStatic, type EmbeddedBundle } from './lib/embeddedStatic.ts';

export function createApp(opts: { embedded?: EmbeddedBundle } = {}) {
  const embedded = opts.embedded;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);
  app.set('query parser', 'simple'); // flat key=value only — no nested objects from query strings
  app.set('json spaces', 0);

  app.use(requestId);
  app.use(requestLogger);
  app.use(securityHeaders);
  app.use(permissionsPolicy);
  app.use(compression({ threshold: 1024 }));

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true });
  });

  app.use('/api', corsMiddleware, apiLimiter);
  // Webhooks verify signatures over the raw body, so they mount before the JSON parser and CSRF guard.
  app.use('/api', webhookRouter);
  app.use('/api/cron', cronRouter);

  app.use('/api', express.json({ limit: '256kb', strict: true, type: 'application/json' }));
  app.use('/api', cookieParser());
  app.use('/api', noOperatorKeys, csrfGuard);
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-cache');
    next();
  });
  app.use('/api/auth', authRouter);
  app.use('/api', requireAuth, apiRouter);
  app.use('/api', notFoundHandler);

  // Vercel: the client build is embedded in the bundle. Static files are served (edge-cached), and
  // every other route gets index.html — with the strict CSP and security headers above.
  if (embedded) {
    app.use(embeddedStatic(embedded));
    // Missing hashed assets must 404 (never fall back to HTML).
    app.get(/^\/assets\//, (_req, res) => res.status(404).type('text').send('Not found'));
    app.get(/^(?!\/api\/|\/socket\.io\/).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.type('html').send(embedded.html);
    });
  }

  // Production: serve the built SPA from the same origin (cookies stay first-party, CSP 'self').
  const dist = resolve(SERVER_ROOT, '..', 'client', 'dist');
  if (isProd && existsSync(dist) && !embedded) {
    app.use(
      '/assets',
      express.static(resolve(dist, 'assets'), { immutable: true, maxAge: '1y', index: false, fallthrough: false }),
    );
    app.use(
      express.static(dist, {
        index: false,
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          // The service worker, manifest and theme script must revalidate on every load so updates roll out.
          if (/[\\/](sw\.js|manifest\.webmanifest|theme-init\.js)$/.test(filePath)) res.setHeader('Cache-Control', 'no-cache');
          if (filePath.endsWith('.webmanifest')) res.setHeader('Content-Type', 'application/manifest+json');
        },
      }),
    );
    app.get(/^(?!\/api\/|\/socket\.io\/).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(resolve(dist, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
