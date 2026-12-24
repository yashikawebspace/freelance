// Vercel build: bundles the API into server/dist/vercel.js with the whole client build embedded
// (gzip + base64, served by lib/embeddedStatic.ts and edge-cached by Vercel's CDN).
// Run from the repo root after `npm run build -w client`.
import { build } from 'esbuild';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const serverDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = resolve(serverDir, '..');
const clientDist = resolve(root, 'client', 'dist');

if (!existsSync(resolve(clientDist, 'index.html'))) throw new Error('client/dist missing — run the client build first');

const TYPES = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
};

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const files = {};
let raw = 0;
let packed = 0;
for (const abs of walk(clientDist)) {
  const urlPath = '/' + relative(clientDist, abs).split('\\').join('/');
  if (urlPath === '/index.html') continue; // served by Express with security headers
  const type = TYPES[extname(abs).toLowerCase()];
  if (!type) continue;
  const buf = readFileSync(abs);
  const gz = gzipSync(buf, { level: 9 });
  raw += buf.length;
  packed += gz.length;
  files[urlPath] = { t: type, gz: gz.toString('base64') };
}
const html = readFileSync(resolve(clientDist, 'index.html'), 'utf8');

await build({
  entryPoints: [resolve(serverDir, 'src/vercel.ts')],
  outfile: resolve(serverDir, 'dist/vercel.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: false,
  legalComments: 'none',
  plugins: [
    {
      name: 'fos-static',
      setup(b) {
        b.onResolve({ filter: /^virtual:fos-static$/ }, () => ({ path: 'fos-static', namespace: 'fos-static' }));
        b.onLoad({ filter: /.*/, namespace: 'fos-static' }, () => ({
          contents: `export default ${JSON.stringify({ html, files })};`,
          loader: 'js',
        }));
      },
    },
    {
      // Third-party packages stay external (Vercel traces them from node_modules); workspace code is bundled.
      name: 'externalize-deps',
      setup(b) {
        b.onResolve({ filter: /^[^./]/ }, (args) =>
          args.kind === 'entry-point' ||
          isAbsolute(args.path) ||
          args.path.startsWith('virtual:') ||
          args.path === '@fos/shared' ||
          args.path.startsWith('@fos/shared/')
            ? undefined
            : { path: args.path, external: true },
        );
      },
    },
  ],
});

// Remove the old static staging folder from earlier builds, if present.
rmSync(resolve(root, 'public'), { recursive: true, force: true });
const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
console.log(`✔ vercel bundle → server/dist/vercel.js (${Object.keys(files).length} files embedded, ${mb(raw)} → ${mb(packed)} gzip)`);
