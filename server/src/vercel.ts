// Vercel entry point (Express preset, Fluid compute). Vercel's docs pattern for WebSockets:
// build an http.Server around the Express app, attach the socket server, `export default server`.
// No app.listen, no in-process scheduler (Vercel Cron calls /api/cron/daily instead).
import 'express'; // lets Vercel's Express detection see the framework
import { createServer } from 'node:http';
import embedded from 'virtual:fos-static'; // client build, embedded by scripts/build-vercel.mjs
import { connectDb, ensureIndexes } from './config/db.ts';
import { createApp } from './app.ts';
import { createSocketServer } from './realtime/socket.ts';
import './models/index.ts';

// Top-level await: the instance is ready (DB connected, indexes ensured) before the first request.
await connectDb();
await ensureIndexes();

const server = createServer(createApp({ embedded }));
createSocketServer(server);

export default server;
