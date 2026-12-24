# FreelanceOS — AI Freelance Automation, CRM & Export-Invoicing ERP

Implementation of `../FreelanceOS_Master_Architecture_and_Implementation_Plan.md` with the UI of
`../FreelanceOS_UI_Design_and_Architecture.html`, built as a secure, real-time MERN + AI monorepo.

```
freelance-os/
├── shared/   Zod schemas, DTO types, money/finance math, realtime event contract (used by both ends)
├── server/   Node + Express 5 + Mongoose 9 + Socket.IO 4 API (TypeScript)
├── client/   React 19 + Vite 8 + MUI v9 (Material UI, X Charts, X Data Grid) + TanStack Query 5 + Zustand 5 SPA (TypeScript)
└── docs/      API.md (REST + realtime contract) · UI-GUIDE.md (design system)
```

## Quick start (development)

Requirements: **Node 22.22+** (Node **26 LTS** recommended — `.nvmrc`; some deps such as react-router 8 declare `>=22.22`).

```bash
npm install
npm run create-owner -- --email you@example.com --name "Your Name"   # prompts for a password
npm run seed            # optional: demo data mirroring the UI prototype
npm run dev             # API → http://localhost:4000 · UI → http://localhost:5173
```

* No `MONGODB_URI`? Dev mode starts a local MongoDB **replica set** (needed for transactions), persisted in `server/.data/mongo`.
  The first run downloads the MongoDB binary (~780 MB, one time).
* No secrets in `.env`? Dev mode generates strong ones once into `server/.data/dev-secrets.json` (git-ignored). **Production refuses to start without real secrets.**
* Want the radar to stream jobs live? Set `DEMO_FEED_SECONDS=60` in `server/.env`.

Other scripts: `npm run typecheck`, `npm test` (server integration tests), `npm run build`, `npm start`,
`npm run gen-secrets -w server`.

## Integrations — what needs your keys

Every external integration is an adapter that switches itself off cleanly when its env var is missing
(the header/profile card shows what is live).

| Integration | Env | Without it |
|---|---|---|
| Groq (primary LLM, chain `openai/gpt-oss-120b,openai/gpt-oss-20b`, ~1–2 s) | `GROQ_API_KEY`, `GROQ_MODEL` | Gemini, else built-in heuristic proposal engine |
| Gemini (chain `gemini-3.8-flash,gemini-3.6-flash,gemini-3.5-flash-lite`, low-thinking, ~3–10 s; embeddings `gemini-embedding-2`) | `GEMINI_API_KEY`, … | Groq only; keyword portfolio matching |
| Atlas Vector Search | `ATLAS_VECTOR_INDEX` | In-process cosine similarity (fine for tens of items) |
| Telegram alerts + inline buttons | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Web UI alerts only |
| Signed job webhook (Cloudflare Email Worker / Zapier / Vollna) | `INGEST_WEBHOOK_SECRET` | Endpoint returns 404 |
| Upwork official GraphQL API | `UPWORK_ACCESS_TOKEN` | Not polled (requires Upwork API approval; field mapping must be validated against your access tier) |
| Redis / Upstash | `REDIS_URL` | In-process cache, dedupe, locks (single instance) |
| FX rates | — (Frankfurter `api.frankfurter.dev`, fallback `open.er-api.com`) | Last cached rate |

> **LLM resilience:** each `*_MODEL` is an ordered fallback chain. A model that returns 503/429/404 or times out is put on a
> short cooldown (circuit breaker) so later jobs go straight to a healthy model; if every provider fails, the
> deterministic heuristic engine still produces a usable draft. For the blueprint's sub-3-minute target, add a free **Groq** key.
>
> Model IDs in the original blueprint are retired: Groq shut down `llama-3.3-70b-versatile` (Aug 2026) and
> Google shut down `text-embedding-004` (Jan 2026). All model IDs are env-configurable.

Human-in-the-loop is preserved: **nothing ever auto-submits a proposal** on any platform.

## Security model

| Threat | Control |
|---|---|
| Credential stuffing / brute force | argon2id (OWASP params), per-IP rate limit, per-account exponential lockout, constant-time unknown-user path, generic errors |
| Account takeover | Optional TOTP 2FA (replay-protected), password change revokes every session + outstanding access tokens (`tokenVersion`) |
| Token theft | Access JWT (HS256, iss/aud/exp, 10 min) kept **in memory only**; refresh token is opaque, httpOnly, `Secure`, `SameSite=Strict`, path-scoped, stored as an HMAC, rotated on every use, **reuse ⇒ whole session family revoked** |
| CSRF | Bearer-header auth for APIs, strict SameSite cookie, mandatory `X-Requested-With` header + Origin allowlist on every unsafe request |
| XSS | Strict CSP (`script-src 'self'`, no CDNs), React escaping only (no `dangerouslySetInnerHTML` for data), `http(s)`-only URL validation, Mermaid `securityLevel: 'strict'` + server-side directive stripping |
| NoSQL injection / mass assignment | Edge middleware rejects `$`/dotted/prototype keys; every input is a Zod `strictObject`; Mongoose `strictQuery` + `strict: 'throw'`; whitelisted DTO mappers |
| IDOR / tenant leaks | Every query is scoped by the authenticated `ownerId`; ids validated as ObjectIds |
| Double-spend / races | Mongo transactions, conditional atomic `$inc`, unique indexes, Idempotency-Key, optimistic status checks |
| Financial integrity | Integer minor units, server-recomputed totals, gap-free FY invoice counters inside transactions, immutable final invoices (void, never edit), snapshotted invoice parties |
| Sensitive data at rest | AES-256-GCM field encryption (bank account, TOTP secrets) |
| Prompt injection | Untrusted job/transcript text fenced as data, LLM output schema-validated & clamped before storage |
| Webhook forgery / replay | HMAC-SHA256 over timestamp+raw body, 5-min window, one-time signatures; Telegram secret-token header + linked chat check |
| WebSocket hijacking | Origin allowlist, JWT handshake auth, per-user rooms, server→client only, disconnect at token expiry, connection cap |
| CSV/Excel formula injection | All export cells quoted and `= + - @` prefixed |
| Information leakage | Central error handler (no stacks), pino log redaction, `no-store` on sensitive responses, `X-Powered-By` off, Permissions-Policy |
| DoS | Body-size caps, query parser `simple`, request/header timeouts, rate limits (global, auth, AI, webhooks), LLM concurrency limiter |

Audit log (13-month TTL) records logins, lockouts, refresh-token reuse, settings changes, invoices, payments and wallet adjustments.

## Performance & real-time

* **Server**: compound indexes matching every list query, `_id` cursor pagination, `.lean()` + projections (feed rows exclude descriptions/AI payloads),
  aggregation pipelines for P&L / funnel KPIs with per-user cache (invalidated by version bump on every write), gzip, immutable static assets.
* **Realtime**: Socket.IO (WebSocket transport) — every successful write publishes one `fos:event` to the owner's private room;
  the client patches the TanStack Query cache (new jobs appear instantly) or invalidates exactly the affected queries. Reconnect ⇒ refetch.
  Redis adapter enables horizontal scaling when `REDIS_URL` is set.

## Production deployment

1. MongoDB Atlas (replica set — M0 works) → `MONGODB_URI`. Optional Upstash Redis → `REDIS_URL`.
2. `npm run gen-secrets -w server` → put values in `server/.env` (or your host's secret manager).
3. `APP_ORIGINS=https://your.domain`, `NODE_ENV=production`, `TRUST_PROXY=1` behind a proxy/load balancer. Serve over HTTPS only.
4. `npm ci && npm run build && npm start` — the API serves the built SPA from the same origin.
5. Telegram: `curl "https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://your.domain/api/telegram/webhook&secret_token=<TELEGRAM_WEBHOOK_SECRET>"`,
   then put your chat id in Settings → Telegram.
6. Atlas Vector Search (optional) — index on `portfolioitems`:
   `{ "fields": [ { "type": "vector", "path": "embedding", "numDimensions": 768, "similarity": "cosine" }, { "type": "filter", "path": "ownerId" } ] }`

### Signed ingest webhook example

```bash
TS=$(date +%s); BODY='{"title":"…","description":"…","jobUrl":"https://www.upwork.com/jobs/~…","jobType":"FIXED","budgetFixedCents":250000}'
SIG=$(printf "%s.%s" "$TS" "$BODY" | openssl dgst -sha256 -hmac "$INGEST_WEBHOOK_SECRET" | cut -d' ' -f2)
curl -X POST https://your.domain/api/ingest/webhook -H "content-type: application/json" \
  -H "x-fos-timestamp: $TS" -H "x-fos-signature: sha256=$SIG" -d "$BODY"
```

## Design decisions vs. the blueprint

* Money is stored as integer cents/paise (the blueprint used float `Number`).
* Connects **purchases** are expenses (cash out); Connects **spent** on bids are tracked as bid cost/ROI — not booked as a second expense (avoids double counting).
* Invoice numbers are per Indian financial year (`INV-2026-001` = FY 2026-27), gap-free and transaction-safe.
* Invoices print to a clean A4 page via the browser ("Save as PDF") with a dedicated print stylesheet instead of bundling `@react-pdf/renderer` (~500 KB).
* UI is built on **MUI v9** with an original design (emerald-teal + iris palette, Plus Jakarta Sans): light by default, dark mode toggle (saved per browser, no flash), collapsible navigation, Ctrl+K command palette, and a new Overview home page. See `docs/UI-GUIDE.md`.
* Telegram/LLM/embeddings use plain `fetch` against official REST APIs (no SDKs → smaller, no deprecated transitive deps).

## Troubleshooting

* **"Port already in use" (Windows)** — if a dev run crashes, `concurrently` can leave the API, Vite or the local mongod
  orphaned. Free ports **4000** (API), **5173** (Vite) and **27027** (dev MongoDB):
  `Get-NetTCPConnection -LocalPort 4000,5173,27027 -State Listen | % { Stop-Process -Id $_.OwningProcess -Force }`
* **AI drafts take long / show "heuristic"** — the configured model is overloaded or the free-tier quota is exhausted;
  the router fails over automatically. A free Groq key gives ~1–2 s drafts. Keep `DEMO_FEED_SECONDS` at 0 when you
  don't need it — every demo job consumes LLM quota.
* **Reset local dev data** — stop the app and delete `server/.data/mongo` (keep `dev-secrets.json` to stay logged in).
