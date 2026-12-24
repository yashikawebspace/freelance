import { mkdirSync } from 'node:fs';
import { connect } from 'node:net';
import { resolve } from 'node:path';
import mongoose from 'mongoose';
import { DATA_DIR, env, isProd, isTest } from './env.ts';
import { logger } from './logger.ts';

// ── Global hardening ──────────────────────────────────────────────────────────
// NoSQL-injection defence is layered:
//   1. middleware/noOperatorKeys rejects any request whose body/query contains `$` or `.` keys;
//   2. every input passes a zod strictObject schema that yields only primitives;
//   3. strictQuery drops unknown filter paths; strict:'throw' rejects unknown update fields.
// (Mongoose's global sanitizeFilter is intentionally NOT used: it also wraps the server's own
//  trusted operators like $lt/$exists, silently breaking queries.)
mongoose.set('strictQuery', true);
mongoose.set('strict', 'throw');
// Never buffer commands forever when the DB is down — fail fast instead.
mongoose.set('bufferTimeoutMS', 5000);

type Stoppable = { stop: (opts?: { doCleanup?: boolean }) => Promise<boolean> };
let memoryServer: Stoppable | null = null;
const DEV_PORT = 27027;
const DEV_RS = 'fos-rs';

function portOpen(port: number): Promise<boolean> {
  return new Promise((done) => {
    const sock = connect({ port, host: '127.0.0.1' });
    sock.setTimeout(500);
    sock.once('connect', () => (sock.destroy(), done(true)));
    sock.once('error', () => done(false));
    sock.once('timeout', () => (sock.destroy(), done(false)));
  });
}

/** Resolves a connection string. In development without MONGODB_URI, boots a local replica set (transactions need one). */
async function resolveUri(): Promise<string> {
  if (env.MONGODB_URI) return env.MONGODB_URI;
  if (isProd) throw new Error('MONGODB_URI is required in production');
  const { MongoMemoryReplSet } = await import('mongodb-memory-server');
  // Reuse the dev database if another process (dev server / seed script) already started it.
  if (!isTest && (await portOpen(DEV_PORT))) return `mongodb://127.0.0.1:${DEV_PORT}/freelanceos?replicaSet=${DEV_RS}`;
  const dbPath = resolve(DATA_DIR, 'mongo');
  if (!isTest) mkdirSync(dbPath, { recursive: true });
  logger.warn('MONGODB_URI not set — starting local MongoDB replica set (dev only)');
  const rs = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger', name: DEV_RS },
    instanceOpts: isTest ? [{}] : [{ dbPath, port: DEV_PORT }],
  });
  memoryServer = rs;
  return rs.getUri('freelanceos');
}

export async function connectDb(uriOverride?: string): Promise<void> {
  const uri = uriOverride ?? (await resolveUri());
  // A URI without a database path (e.g. Atlas ".../") would otherwise land in "test".
  const hasDbInUri = /^mongodb(\+srv)?:\/\/[^/]+\/[^/?]+/.test(uri);
  await mongoose.connect(uri, {
    ...(hasDbInUri ? {} : { dbName: 'freelanceos' }),
    maxPoolSize: 20,
    minPoolSize: 2,
    serverSelectionTimeoutMS: 10_000,
    socketTimeoutMS: 45_000,
    retryWrites: true,
    // Indexes are created explicitly by ensureIndexes() at boot, not lazily per model.
    autoIndex: false,
  });
  logger.info({ host: mongoose.connection.host, db: mongoose.connection.name }, 'MongoDB connected');
}

export async function ensureIndexes(): Promise<void> {
  await Promise.all(Object.values(mongoose.models).map((m) => m.createIndexes()));
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop({ doCleanup: isTest });
}
