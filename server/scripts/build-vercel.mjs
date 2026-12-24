// Vercel build: bundles the API (with shared code and the SPA's index.html embedded) into
// server/dist/vercel.js, and stages the client's static files into /public for Vercel's CDN.
// Run from the repo root after `npm run build -w client`.
import { build } from 'esbuild';
import { cpSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = resolve(serverDir, '..');
const clientDist = resolve(root, 'client', 'dist');
const publicDir = resolve(root, 'public');

if (!existsSync(resolve(clientDist, 'index.html'))) throw new Error('client/dist missing — run the client build first');
const html = readFileSync(resolve(clientDist, 'index.html'), 'utf8');

await build({
  entryPoints: [resolve(serverDir, 'src/vercel.ts')],
  outfile: resolve(serverDir, 'dist/vercel.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: true,
  legalComments: 'none',
  define: { __FOS_SPA_HTML__: JSON.stringify(html) },
  plugins: [
    {
      // Third-party packages stay external (Vercel traces them from node_modules); workspace code is bundled.
      name: 'externalize-deps',
      setup(b) {
        b.onResolve({ filter: /^[^./]/ }, (args) =>
          args.kind === 'entry-point' || isAbsolute(args.path) || args.path === '@fos/shared' || args.path.startsWith('@fos/shared/') ? undefined : { path: args.path, external: true },
        );
      },
    },
  ],
});

// Static files for the CDN. index.html is deliberately NOT published statically: it is served by
// Express so it always carries the CSP/HSTS headers.
rmSync(publicDir, { recursive: true, force: true });
cpSync(clientDist, publicDir, { recursive: true });
rmSync(resolve(publicDir, 'index.html'));
console.log('✔ vercel bundle → server/dist/vercel.js, static → public/');
