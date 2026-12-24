// Environment is validated once at boot. In production every secret is REQUIRED and
// must be strong; the process refuses to start otherwise (fail fast, fail closed).
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/** Nearest ancestor with a package.json — works from src/config (dev) and dist/ (bundled prod). */
function findServerRoot(start: string): string {
  let dir = start;
  while (!existsSync(resolve(dir, 'package.json'))) {
    const parent = dirname(dir);
    if (parent === dir) return start;
    dir = parent;
  }
  return dir;
}
export const SERVER_ROOT = findServerRoot(dirname(fileURLToPath(import.meta.url)));
export const DATA_DIR = resolve(SERVER_ROOT, '.data');

loadDotEnv(resolve(SERVER_ROOT, '.env'));

const b64Secret = (minBytes: number) =>
  z
    .string()
    .refine((v) => Buffer.from(v, 'base64').length >= minBytes, `must be >= ${minBytes} random bytes, base64-encoded`);

const optional = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() ? v.trim() : undefined));

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((s) => s.split(',').map((o) => o.trim()).filter(Boolean)),
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  MONGODB_URI: optional,
  REDIS_URL: optional,
  JWT_ACCESS_SECRET: b64Secret(32),
  REFRESH_TOKEN_PEPPER: b64Secret(32),
  FIELD_ENCRYPTION_KEY: z
    .string()
    .refine((v) => Buffer.from(v, 'base64').length === 32, 'must be exactly 32 bytes, base64-encoded'),
  GROQ_API_KEY: optional,
  GROQ_MODEL: z.string().default('openai/gpt-oss-120b,openai/gpt-oss-20b'),
  GEMINI_API_KEY: optional,
  GEMINI_MODEL: z.string().default('gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite'),
  GEMINI_EMBEDDING_MODEL: z.string().default('gemini-embedding-2'),
  EMBEDDING_DIMENSIONS: z.coerce.number().int().min(128).max(3072).default(768),
  ATLAS_VECTOR_INDEX: optional,
  TELEGRAM_BOT_TOKEN: optional,
  TELEGRAM_WEBHOOK_SECRET: optional,
  INGEST_WEBHOOK_SECRET: optional,
  UPWORK_ACCESS_TOKEN: optional,
  UPWORK_SEARCH_QUERY: z.string().default('MERN OR "Node.js" OR "AI agent" OR RAG'),
  UPWORK_POLL_SECONDS: z.coerce.number().int().min(30).max(3600).default(45),
  // Vercel Cron bearer secret (generate with gen-secrets). Enables GET /api/cron/daily.
  CRON_SECRET: optional,
  DEMO_FEED_SECONDS: z.coerce.number().int().min(0).max(86_400).default(0),
});

function buildEnv() {
  const raw = { ...process.env };
  applyVercelDefaults(raw);
  const nodeEnv = raw.NODE_ENV ?? 'development';
  if (nodeEnv !== 'production') fillDevSecrets(raw);

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    console.error(`\n[config] Invalid environment configuration:\n${issues}\n`);
    process.exit(1);
  }
  const env = parsed.data;
  if (env.NODE_ENV === 'production') {
    if (!env.MONGODB_URI) fatal('MONGODB_URI is required in production');
    if (env.APP_ORIGINS.some((o) => !o.startsWith('https://'))) fatal('APP_ORIGINS must be https:// in production');
    if (env.TELEGRAM_BOT_TOKEN && !env.TELEGRAM_WEBHOOK_SECRET)
      fatal('TELEGRAM_WEBHOOK_SECRET is required when TELEGRAM_BOT_TOKEN is set');
    if (env.DEMO_FEED_SECONDS > 0) fatal('DEMO_FEED_SECONDS must be 0 in production');
  }
  return Object.freeze(env);
}

/**
 * On Vercel (System Environment Variables enabled) derive sensible defaults so only real secrets
 * must be configured: production mode, proxy trust, and allowed origins = this deployment's URLs.
 * Anything set explicitly in the dashboard always wins.
 */
function applyVercelDefaults(raw: Record<string, string | undefined>) {
  if (raw.VERCEL !== '1') return;
  raw.NODE_ENV ??= 'production';
  raw.TRUST_PROXY ??= '1';
  if (!raw.APP_ORIGINS) {
    const hosts = [raw.VERCEL_PROJECT_PRODUCTION_URL, raw.VERCEL_BRANCH_URL, raw.VERCEL_URL].filter(Boolean) as string[];
    if (hosts.length) raw.APP_ORIGINS = [...new Set(hosts)].map((h) => `https://${h}`).join(',');
  }
}

function fatal(msg: string): never {
  console.error(`[config] ${msg}`);
  process.exit(1);
}

/** Development convenience only: generate strong secrets once and persist them under .data/ (gitignored). */
function fillDevSecrets(raw: Record<string, string | undefined>) {
  const file = resolve(DATA_DIR, 'dev-secrets.json');
  let stored: Record<string, string> = {};
  if (existsSync(file)) stored = JSON.parse(readFileSync(file, 'utf8'));
  let changed = false;
  for (const key of ['JWT_ACCESS_SECRET', 'REFRESH_TOKEN_PEPPER', 'FIELD_ENCRYPTION_KEY']) {
    if (raw[key]) continue;
    if (!stored[key]) {
      stored[key] = randomBytes(32).toString('base64');
      changed = true;
    }
    raw[key] = stored[key];
  }
  if (changed) {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(file, JSON.stringify(stored, null, 2), { mode: 0o600 });
  }
}

/** Native Node .env loader (no dotenv dependency). Already-set process env vars are not overridden. */
function loadDotEnv(path: string) {
  if (existsSync(path)) process.loadEnvFile(path);
}

export const env = buildEnv();
export const isProd = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
