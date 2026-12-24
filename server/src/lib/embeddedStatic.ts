// Serves the client build from inside the server bundle (used on Vercel, where generated static
// files are not published by the Express preset). Files are embedded gzip-compressed at build time
// by scripts/build-vercel.mjs; responses carry long-lived cache headers so Vercel's edge CDN caches
// each asset after the first request.
import { gunzipSync } from 'node:zlib';
import type { RequestHandler } from 'express';

export interface EmbeddedFile {
  /** MIME type. */
  t: string;
  /** gzip-compressed content, base64. */
  gz: string;
}
export interface EmbeddedBundle {
  html: string;
  files: Record<string, EmbeddedFile>;
}

const NO_CACHE = /^\/(sw\.js|manifest\.webmanifest|theme-init\.js)$/;

export function embeddedStatic(bundle: EmbeddedBundle): RequestHandler {
  const decoded = new Map<string, Buffer>();
  const bytes = (path: string, f: EmbeddedFile) => {
    let b = decoded.get(path);
    if (!b) decoded.set(path, (b = Buffer.from(f.gz, 'base64')));
    return b;
  };

  return (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const file = bundle.files[req.path];
    if (!file) return next();
    const gz = bytes(req.path, file);
    res.setHeader('Content-Type', file.t);
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader(
      'Cache-Control',
      req.path.startsWith('/assets/')
        ? 'public, max-age=31536000, s-maxage=31536000, immutable' // content-hashed: cache forever
        : NO_CACHE.test(req.path)
          ? 'no-cache'
          : 'public, max-age=3600, s-maxage=86400',
    );
    if (/\bgzip\b/.test(req.get('accept-encoding') ?? '')) {
      res.setHeader('Content-Encoding', 'gzip');
      return res.end(req.method === 'HEAD' ? undefined : gz);
    }
    res.end(req.method === 'HEAD' ? undefined : gunzipSync(gz));
  };
}
