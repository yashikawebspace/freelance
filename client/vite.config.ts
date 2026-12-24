import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Override for a parallel test stack, e.g. FOS_API_TARGET=http://localhost:4100
const API_TARGET = process.env.FOS_API_TARGET ?? 'http://localhost:4000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: false },
      '/socket.io': { target: API_TARGET, ws: true, changeOrigin: false },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      '/api': { target: API_TARGET },
      '/socket.io': { target: API_TARGET, ws: true },
    },
  },
  build: {
    target: 'es2023',
    sourcemap: false,
    cssCodeSplit: true,
    // mermaid's optional ELK layout engine (~1.5 MB) is a lazy sub-chunk that only loads
    // for ELK diagrams, never on page load.
    chunkSizeWarningLimit: 1600,
    rolldownOptions: {
      treeshake: {
        // @fos/shared is pure (constants, schemas, helpers). Marking it side-effect free lets
        // the bundler drop unused modules (e.g. zod schemas) from the entry chunk; they load
        // with the lazy pages that actually validate forms.
        moduleSideEffects: (id) => (/[\\/]shared[\\/]src[\\/]/.test(id) ? false : undefined),
      },
    },
  },
});
