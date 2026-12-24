// End-to-end API tests against a real (in-memory) MongoDB replica set, real Express app,
// real Socket.IO server. No mocks of our own code.
import { createServer, type Server as HttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as ioClient, type Socket } from 'socket.io-client';
import { generate as generateTotp } from 'otplib';
import { indianFiscalYearStart, SOCKET_EVENT, type RealtimeEvent } from '@fos/shared';
import { connectDb, disconnectDb, ensureIndexes } from '../src/config/db.ts';
import '../src/models/index.ts';
import { createApp } from '../src/app.ts';
import { createSocketServer } from '../src/realtime/socket.ts';
import { User } from '../src/models/User.ts';
import { Session } from '../src/models/Session.ts';
import { hashPassword } from '../src/services/auth.service.ts';
import { csvCell } from '../src/services/finance.service.ts';

const ORIGIN = 'http://localhost:5173';
const PASSWORD = 'Sup3r-Secure-Passw0rd';
let server: HttpServer;
let base = '';
const FY = indianFiscalYearStart(new Date());

interface Res<T = any> {
  status: number;
  body: T;
  headers: Headers;
}

async function call<T = any>(
  method: string,
  path: string,
  opts: { token?: string; body?: unknown; cookie?: string; headers?: Record<string, string>; csrf?: boolean } = {},
): Promise<Res<T>> {
  const headers: Record<string, string> = { origin: ORIGIN, ...opts.headers };
  if (opts.csrf !== false) headers['x-requested-with'] = 'fos';
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(base + path, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
  const text = await res.text();
  let body: any = text;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    /* non-JSON */
  }
  return { status: res.status, body, headers: res.headers };
}

const cookieFrom = (h: Headers) => (h.get('set-cookie') ?? '').split(';')[0]!;

async function login(email: string, password = PASSWORD) {
  const r = await call('POST', '/api/auth/login', { body: { email, password } });
  expect(r.status).toBe(200);
  return { token: r.body.accessToken as string, cookie: cookieFrom(r.headers) };
}

const waitFor = async (fn: () => Promise<boolean>, ms = 15_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('waitFor timed out');
};

beforeAll(async () => {
  await connectDb();
  await ensureIndexes();
  await User.create({ email: 'owner@example.com', name: 'Owner', passwordHash: await hashPassword(PASSWORD) });
  await User.create({ email: 'other@example.com', name: 'Other', passwordHash: await hashPassword(PASSWORD) });
  await User.create({ email: 'victim@example.com', name: 'Victim', passwordHash: await hashPassword(PASSWORD) });
  server = createServer(createApp());
  createSocketServer(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((r) => server.close(r));
  await disconnectDb();
});

describe('security baseline', () => {
  it('sets hardened headers and hides the stack', async () => {
    const r = await call('GET', '/api/health');
    expect(r.status).toBe(200);
    expect(r.headers.get('x-powered-by')).toBeNull();
    expect(r.headers.get('content-security-policy')).toContain("default-src 'self'");
    expect(r.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('referrer-policy')).toBe('no-referrer');
  });

  it('rejects unauthenticated API access', async () => {
    expect((await call('GET', '/api/overview')).status).toBe(401);
    expect((await call('GET', '/api/overview', { token: 'not.a.jwt' })).status).toBe(401);
  });

  it('rejects NoSQL operator injection and unknown fields', async () => {
    const inj = await call('POST', '/api/auth/login', { body: { email: { $gt: '' }, password: 'x' } });
    expect(inj.status).toBe(400);
    const extra = await call('POST', '/api/auth/login', { body: { email: 'owner@example.com', password: PASSWORD, role: 'admin' } });
    expect(extra.status).toBe(400);
  });

  it('enforces the CSRF header on state-changing requests', async () => {
    const r = await call('POST', '/api/auth/login', { body: { email: 'owner@example.com', password: PASSWORD }, csrf: false });
    expect(r.status).toBe(403);
    const foreign = await call('POST', '/api/auth/login', {
      body: { email: 'owner@example.com', password: PASSWORD },
      headers: { origin: 'https://evil.example' },
    });
    expect(foreign.status).toBe(403);
  });

  it('neutralises CSV formula injection', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell('normal')).toBe('"normal"');
  });
});

describe('auth', () => {
  it('logs in with an httpOnly SameSite=Strict refresh cookie and a generic error on bad password', async () => {
    const bad = await call('POST', '/api/auth/login', { body: { email: 'owner@example.com', password: 'wrong-password' } });
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');
    const unknown = await call('POST', '/api/auth/login', { body: { email: 'nobody@example.com', password: 'wrong-password' } });
    expect(unknown.body.error.message).toBe(bad.body.error.message); // no user enumeration

    const ok = await call('POST', '/api/auth/login', { body: { email: 'owner@example.com', password: PASSWORD } });
    expect(ok.status).toBe(200);
    const sc = ok.headers.get('set-cookie')!;
    expect(sc).toMatch(/HttpOnly/i);
    expect(sc).toMatch(/SameSite=Strict/i);
    expect(sc).toMatch(/Path=\/api\/auth/i);
    const me = await call('GET', '/api/auth/me', { token: ok.body.accessToken });
    expect(me.body.email).toBe('owner@example.com');
    expect(JSON.stringify(me.body)).not.toContain('passwordHash');
  });

  it('locks the account after repeated failures', async () => {
    for (let i = 0; i < 5; i++) await call('POST', '/api/auth/login', { body: { email: 'victim@example.com', password: 'nope-nope' } });
    const locked = await call('POST', '/api/auth/login', { body: { email: 'victim@example.com', password: PASSWORD } });
    expect(locked.status).toBe(429);
    expect(locked.body.error.code).toBe('ACCOUNT_LOCKED');
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const { cookie } = await login('owner@example.com');
    const r1 = await call('POST', '/api/auth/refresh', { cookie });
    expect(r1.status).toBe(200);
    const cookie2 = cookieFrom(r1.headers);
    expect(cookie2).not.toBe(cookie);

    // Immediate re-use (multi-tab race) is benign.
    const race = await call('POST', '/api/auth/refresh', { cookie });
    expect(race.body.error.code).toBe('REFRESH_RACE');

    // Re-use outside the grace window ⇒ theft ⇒ whole family revoked.
    await Session.updateMany({ rotatedAt: { $exists: true } }, { $set: { rotatedAt: new Date(Date.now() - 60_000) } });
    const reuse = await call('POST', '/api/auth/refresh', { cookie });
    expect(reuse.status).toBe(401);
    const afterRevoke = await call('POST', '/api/auth/refresh', { cookie: cookie2 });
    expect(afterRevoke.status).toBe(401);
  });

  it('supports TOTP 2FA: setup → enable → required at login → replay rejected → disable', async () => {
    await User.create({ email: 'totp@example.com', name: 'Totp', passwordHash: await hashPassword(PASSWORD) });
    const { token } = await login('totp@example.com');

    const setup = await call('POST', '/api/auth/totp/setup', { token, body: {} });
    expect(setup.status).toBe(200);
    expect(setup.body.otpauthUrl).toMatch(/^otpauth:\/\/totp\//);
    const secret = setup.body.secret as string;
    const now = Math.floor(Date.now() / 1000);

    expect((await call('POST', '/api/auth/totp/enable', { token, body: { code: '000000' } })).status).toBe(400);
    const code0 = await generateTotp({ secret, epoch: now });
    const enabled = await call('POST', '/api/auth/totp/enable', { token, body: { code: code0 } });
    expect(enabled.status).toBe(200);
    expect(enabled.body.totpEnabled).toBe(true);
    expect(JSON.stringify(await User.findOne({ email: 'totp@example.com' }).select('+totpSecretEnc').lean())).not.toContain(secret); // encrypted at rest

    const noCode = await call('POST', '/api/auth/login', { body: { email: 'totp@example.com', password: PASSWORD } });
    expect(noCode.status).toBe(401);
    expect(noCode.body.error.code).toBe('TOTP_REQUIRED');

    const replay = await call('POST', '/api/auth/login', { body: { email: 'totp@example.com', password: PASSWORD, totp: code0 } });
    expect(replay.body.error.code).toBe('INVALID_TOTP'); // code already consumed by enable

    const code1 = await generateTotp({ secret, epoch: now + 30 });
    const ok = await call('POST', '/api/auth/login', { body: { email: 'totp@example.com', password: PASSWORD, totp: code1 } });
    expect(ok.status).toBe(200);
    const again = await call('POST', '/api/auth/login', { body: { email: 'totp@example.com', password: PASSWORD, totp: code1 } });
    expect(again.body.error.code).toBe('INVALID_TOTP'); // one-time use

    // Allow a fresh code for the disable step without waiting for the clock.
    await User.updateOne({ email: 'totp@example.com' }, { $set: { lastTotpStep: 0, failedLoginCount: 0 } });
    const t = ok.body.accessToken as string;
    expect((await call('POST', '/api/auth/totp/disable', { token: t, body: { code: await generateTotp({ secret, epoch: now }), password: 'wrong-password' } })).status).toBe(400);
    await User.updateOne({ email: 'totp@example.com' }, { $set: { lastTotpStep: 0 } });
    const disabled = await call('POST', '/api/auth/totp/disable', { token: t, body: { code: await generateTotp({ secret, epoch: now }), password: PASSWORD } });
    expect(disabled.status).toBe(200);
    expect(disabled.body.totpEnabled).toBe(false);
  });

  it('logout invalidates the refresh token', async () => {
    const { cookie } = await login('owner@example.com');
    expect((await call('POST', '/api/auth/logout', { cookie })).status).toBe(204);
    expect((await call('POST', '/api/auth/refresh', { cookie })).status).toBe(401);
  });
});

describe('core workflows', () => {
  let token = '';
  let jobId = '';
  let socket: Socket;
  const events: RealtimeEvent[] = [];

  beforeAll(async () => {
    token = (await login('owner@example.com')).token;
  });
  afterAll(() => socket?.close());

  it('rejects sockets without a valid token and streams events to authenticated ones', async () => {
    const bad = ioClient(base, { transports: ['websocket'], auth: { token: 'bogus' }, extraHeaders: { origin: ORIGIN }, reconnection: false });
    const err = await new Promise<Error>((r) => bad.on('connect_error', r));
    expect(err.message).toBe('unauthorized');
    bad.close();

    socket = ioClient(base, { transports: ['websocket'], auth: { token }, extraHeaders: { origin: ORIGIN }, reconnection: false });
    await new Promise<void>((r, j) => {
      socket.on('connect', () => r());
      socket.on('connect_error', j);
    });
    socket.on(SOCKET_EVENT, (e: RealtimeEvent) => events.push(e));
  });

  it('ingests a job, pushes it in real time, and completes AI analysis', async () => {
    const r = await call('POST', '/api/jobs', {
      token,
      body: {
        title: 'Build RAG chatbot with Node.js and MongoDB Vector Search',
        description: 'We need a Node.js + React developer to build a RAG assistant over our PDFs using MongoDB Vector Search. Must integrate with our Express API and stream answers in real-time.',
        jobUrl: 'https://www.upwork.com/jobs/~test1',
        jobType: 'FIXED',
        budgetFixedCents: 250_000,
        clientInfo: { country: 'United States', paymentVerified: true, totalSpentCents: 1_000_000, hireRatePercent: 70, totalHires: 10 },
      },
    });
    expect(r.status).toBe(201);
    jobId = r.body.id;
    await waitFor(async () => events.some((e) => e.entity === 'job' && e.action === 'created' && e.id === jobId));
    await waitFor(async () => (await call('GET', `/api/jobs/${jobId}`, { token })).body.aiStatus === 'READY');
    const job = (await call('GET', `/api/jobs/${jobId}`, { token })).body;
    expect(job.aiAnalysis.fitScore).toBeGreaterThan(0);
    expect(job.aiAnalysis.proposals.technicalPitch.length).toBeGreaterThan(50);
    const list = await call('GET', '/api/jobs?limit=10', { token });
    expect(list.body.items[0].id).toBe(jobId);
    expect(list.body.items[0]).not.toHaveProperty('description'); // feed rows stay lightweight
  });

  it('rejects javascript: URLs', async () => {
    const r = await call('POST', '/api/jobs', {
      token,
      body: { title: 'x', description: 'y', jobUrl: 'javascript:alert(1)', jobType: 'FIXED' },
    });
    expect(r.status).toBe(400);
  });

  it('isolates tenants', async () => {
    const other = (await login('other@example.com')).token;
    expect((await call('GET', `/api/jobs/${jobId}`, { token: other })).status).toBe(404);
  });

  it('never double-spends Connects (insufficient balance, parallel clicks, idempotent replay)', async () => {
    const broke = await call('POST', '/api/bids', {
      token,
      body: { jobLeadId: jobId, proposalVariantUsed: 'TECHNICAL', baseConnectsSpent: 16 },
      headers: { 'idempotency-key': 'key-insufficient-1' },
    });
    expect(broke.status).toBe(409);
    expect(broke.body.error.code).toBe('INSUFFICIENT_CONNECTS');

    const topup = await call('POST', '/api/expenses', {
      token,
      body: { date: new Date().toISOString(), title: 'Connects 20', category: 'PLATFORM_CONNECTS_PURCHASE', amountMinor: 300, currency: 'USD', gstPaidPaise: 5000, connectsAddedToWallet: 20 },
    });
    expect(topup.status).toBe(201);
    expect((await call('GET', '/api/wallet', { token })).body.balance).toBe(20);

    const fire = (key: string) =>
      call('POST', '/api/bids', {
        token,
        body: { jobLeadId: jobId, proposalVariantUsed: 'TECHNICAL', baseConnectsSpent: 16 },
        headers: { 'idempotency-key': key },
      });
    const results = await Promise.all([fire('parallel-key-aaaa'), fire('parallel-key-bbbb'), fire('parallel-key-cccc')]);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect((await call('GET', '/api/wallet', { token })).body.balance).toBe(4);

    const winner = results.find((r) => r.status === 201)!;
    const winnerKey = ['parallel-key-aaaa', 'parallel-key-bbbb', 'parallel-key-cccc'][results.indexOf(winner)]!;
    const replay = await fire(winnerKey);
    expect(replay.status).toBe(200);
    expect(replay.body.id).toBe(winner.body.id);
    expect((await call('GET', '/api/wallet', { token })).body.balance).toBe(4);

    const refunded = await call('PATCH', `/api/bids/${winner.body.id}`, { token, body: { funnelStage: 'JOB_CANCELLED_REFUNDED' } });
    expect(refunded.status).toBe(200);
    expect((await call('GET', '/api/wallet', { token })).body.balance).toBe(20);
    await call('PATCH', `/api/bids/${winner.body.id}`, { token, body: { funnelStage: 'JOB_CANCELLED_REFUNDED' } });
    expect((await call('GET', '/api/wallet', { token })).body.balance).toBe(20); // refund is once-only
  });

  it('runs proforma → final → payment with gap-free numbering and correct reconciliation', async () => {
    const c = await call('POST', '/api/contracts', {
      token,
      body: {
        channel: 'WISE',
        client: { name: 'ApexAI Labs Inc.', country: 'United States' },
        projectTitle: 'Agent platform',
        contractType: 'FIXED_MILESTONE',
        totalContractValueCents: 100_000,
        milestones: [{ title: 'M1', amountCents: 100_000 }],
      },
    });
    expect(c.status).toBe(201);
    expect(c.body.contractCode).toBe(`CTR-${FY}-001`);
    const mid = c.body.milestones[0].id;

    // Parallel creation must still yield unique sequential numbers.
    const [a, b] = await Promise.all([
      call('POST', '/api/invoices', { token, body: { invoiceType: 'PROFORMA', contractId: c.body.id, milestoneId: mid, dueDate: new Date().toISOString(), lineItems: [{ description: 'M1', quantity: 1, unitPriceCents: 100_000 }] } }),
      call('POST', '/api/invoices', { token, body: { invoiceType: 'PROFORMA', contractId: c.body.id, dueDate: new Date().toISOString(), lineItems: [{ description: 'Extra', quantity: 2.5, unitPriceCents: 4_000, }], discountCents: 0 } }),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(new Set([a.body.invoiceNumber, b.body.invoiceNumber])).toEqual(new Set([`PI-${FY}-001`, `PI-${FY}-002`]));
    expect(b.body.grossTotalCents).toBe(10_000); // server-computed (2.5 × $40)

    const fin = await call('POST', `/api/invoices/${a.body.id}/convert`, { token });
    expect(fin.status).toBe(200);
    expect(fin.body.invoiceNumber).toBe(`INV-${FY}-001`);
    expect((await call('POST', `/api/invoices/${a.body.id}/convert`, { token })).status).toBe(409); // once only
    expect((await call('PATCH', `/api/invoices/${fin.body.id}`, { token, body: { notes: 'edit' } })).status).toBe(409); // final is immutable

    const rate = fin.body.fxRateReferenceINR as number;
    const paid = await call('POST', `/api/invoices/${fin.body.id}/payment`, {
      token,
      body: { paidDate: new Date().toISOString(), platformServiceFeeCents: 10_000, paymentGatewayFeeCents: 99, finalCreditedPaise: Math.round(89_901 * (rate - 1.7)) },
    });
    expect(paid.status).toBe(200);
    expect(paid.body.status).toBe('PAID');
    expect(paid.body.netDisbursedCents).toBe(89_901);
    expect(paid.body.fxLossSpreadPaise).toBe(Math.round(89_901 * rate) - Math.round(89_901 * (rate - 1.7)));
    expect((await call('POST', `/api/invoices/${fin.body.id}/void`, { token })).status).toBe(409); // paid cannot be voided

    const contract = await call('GET', `/api/contracts/${c.body.id}`, { token });
    expect(contract.body.status).toBe('COMPLETED');
    expect(contract.body.paidCents).toBe(100_000);

    const summary = await call('GET', '/api/finance/summary', { token });
    expect(summary.body.grossBilledCents).toBe(100_000);
    expect(summary.body.netCreditedPaise).toBe(paid.body.finalCreditedPaise);
    expect(summary.body.pipelineCents).toBe(10_000);

    const csv = await fetch(`${base}/api/finance/export.csv`, { headers: { authorization: `Bearer ${token}` } });
    expect(csv.headers.get('content-type')).toContain('text/csv');
    expect(await csv.text()).toContain(`INV-${FY}-001`);

    await waitFor(async () => events.some((e) => e.entity === 'invoice' && e.action === 'updated'));
  });

  it('invalidates access tokens after a password change', async () => {
    const s = await login('other@example.com');
    const r = await call('POST', '/api/auth/password', { token: s.token, body: { currentPassword: PASSWORD, newPassword: 'An0ther-Str0ng-Pass' } });
    expect(r.status).toBe(204);
    expect((await call('GET', '/api/overview', { token: s.token })).status).toBe(401);
    expect((await call('POST', '/api/auth/refresh', { cookie: s.cookie })).status).toBe(401);
  });
});
