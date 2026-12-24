// Production bundle: one ESM file for the API. Third-party packages stay external
// (installed with `npm ci --omit=dev`); the workspace's shared TS source is bundled in.
import { build } from 'esbuild';

await build({
  entryPoints: ['src/index.ts'],
  outfile: 'dist/index.js',
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: true,
  legalComments: 'none',
  plugins: [
    {
      name: 'externalize-deps',
      setup(b) {
        b.onResolve({ filter: /^[^./]/ }, (args) =>
          args.path === '@fos/shared' || args.path.startsWith('@fos/shared/') ? undefined : { path: args.path, external: true },
        );
      },
    },
  ],
});
console.log('✔ server built → dist/index.js');
