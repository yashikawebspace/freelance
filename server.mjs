// Vercel entry (Express preset). Re-exports the bundled API server built by
// `node server/scripts/build-vercel.mjs` during `vercel build`.
import 'express';
export { default } from './server/dist/vercel.js';
