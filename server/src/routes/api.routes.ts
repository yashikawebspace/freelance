// Authenticated REST API. Every handler: validate input with a strict zod schema →
// scope every query by the authenticated owner → return a whitelisted DTO.
// (Express 5 forwards rejected promises to the error handler automatically.)
import { Router } from 'express';
import { z } from 'zod';
import {
  bidCreateSchema,
  bidListQuery,
  bidPatchSchema,
  contractCreateSchema,
  contractListQuery,
  contractUpdateSchema,
  expenseCreateSchema,
  expenseListQuery,
  expenseUpdateSchema,
  financeQuery,
  idParam,
  invoiceCreateSchema,
  invoiceListQuery,
  invoicePatchSchema,
  jobIngestSchema,
  jobListQuery,
  jobPatchSchema,
  milestoneInputSchema,
  milestonePatchSchema,
  objectId,
  portfolioCreateSchema,
  portfolioUpdateSchema,
  recordPaymentSchema,
  settingsUpdateSchema,
  sowDraftSchema,
  walletAdjustSchema,
} from '@fos/shared';
import { ownerId, parse } from '../lib/http.ts';
import { badRequest } from '../lib/errors.ts';
import { aiLimiter } from '../middleware/security.ts';
import * as jobs from '../services/jobs.service.ts';
import * as bids from '../services/bids.service.ts';
import * as contracts from '../services/contracts.service.ts';
import * as invoices from '../services/invoices.service.ts';
import * as expenses from '../services/expenses.service.ts';
import * as finance from '../services/finance.service.ts';
import * as portfolio from '../services/portfolio.service.ts';
import { overview } from '../services/overview.service.ts';
import { getFx } from '../services/fx.service.ts';
import { getSettingsDoc, toSettingsDTO, updateSettings } from '../services/settings.service.ts';
import { draftSow } from '../services/ai/sow.ts';

export const apiRouter = Router();
const id = (p: unknown) => parse(idParam, p).id;
const milestoneParams = z.strictObject({ id: objectId, mid: objectId });
const idempotencyKey = z.string().regex(/^[A-Za-z0-9_-]{8,80}$/).optional();

// ── dashboard ──
apiRouter.get('/overview', async (req, res) => res.json(await overview(ownerId(req))));
apiRouter.get('/fx', async (_req, res) => res.json(await getFx()));
apiRouter.get('/settings', async (req, res) => res.json(toSettingsDTO(await getSettingsDoc(ownerId(req)))));
apiRouter.put('/settings', async (req, res) =>
  res.json(await updateSettings(ownerId(req), parse(settingsUpdateSchema, req.body), req.ip)),
);

// ── jobs ──
apiRouter.get('/jobs', async (req, res) => res.json(await jobs.listJobs(ownerId(req), parse(jobListQuery, req.query))));
apiRouter.get('/jobs/:id', async (req, res) => res.json(await jobs.getJob(ownerId(req), id(req.params))));
apiRouter.post('/jobs', aiLimiter, async (req, res) => {
  const owner = ownerId(req);
  const out = await jobs.ingestJob(owner, parse(jobIngestSchema, req.body), 'manual');
  if (out.status !== 'created') throw badRequest(out.status === 'duplicate' ? 'This job was already ingested' : 'Job rejected');
  res.status(201).json(await jobs.getJob(owner, out.jobId));
});
apiRouter.patch('/jobs/:id', async (req, res) =>
  res.json(await jobs.setJobStatus(ownerId(req), id(req.params), parse(jobPatchSchema, req.body).status)),
);
apiRouter.post('/jobs/:id/analyze', aiLimiter, async (req, res) => {
  await jobs.reanalyze(ownerId(req), id(req.params));
  res.status(202).json({ ok: true });
});

// ── bids & wallet ──
apiRouter.get('/bids', async (req, res) => res.json(await bids.listBids(ownerId(req), parse(bidListQuery, req.query))));
apiRouter.get('/bids/stats', async (req, res) => res.json(await bids.bidStats(ownerId(req))));
apiRouter.post('/bids', async (req, res) => {
  const key = parse(idempotencyKey, req.get('idempotency-key'));
  const out = await bids.createBid(ownerId(req), parse(bidCreateSchema, req.body), key, req.ip);
  res.status(out.replayed ? 200 : 201).json(out.bid);
});
apiRouter.patch('/bids/:id', async (req, res) =>
  res.json(await bids.updateBidStage(ownerId(req), id(req.params), parse(bidPatchSchema, req.body).funnelStage)),
);
apiRouter.get('/wallet', async (req, res) => res.json(await bids.getWallet(ownerId(req))));
apiRouter.post('/wallet/adjust', async (req, res) => {
  const body = parse(walletAdjustSchema, req.body);
  res.json(await bids.adjustWallet(ownerId(req), body.delta, body.reason, req.ip));
});

// ── contracts ──
apiRouter.get('/contracts', async (req, res) =>
  res.json(await contracts.listContracts(ownerId(req), parse(contractListQuery, req.query))),
);
apiRouter.post('/contracts/sow-draft', aiLimiter, async (req, res) => {
  const body = parse(sowDraftSchema, req.body);
  res.json(await draftSow(body.transcript, body.projectTitle, body.budgetHintUSD));
});
apiRouter.get('/contracts/:id', async (req, res) => res.json(await contracts.getContract(ownerId(req), id(req.params))));
apiRouter.post('/contracts', async (req, res) =>
  res.status(201).json(await contracts.createContract(ownerId(req), parse(contractCreateSchema, req.body), req.ip)),
);
apiRouter.patch('/contracts/:id', async (req, res) =>
  res.json(await contracts.updateContract(ownerId(req), id(req.params), parse(contractUpdateSchema, req.body))),
);
apiRouter.post('/contracts/:id/milestones', async (req, res) =>
  res.json(await contracts.addMilestone(ownerId(req), id(req.params), parse(milestoneInputSchema, req.body))),
);
apiRouter.patch('/contracts/:id/milestones/:mid', async (req, res) => {
  const p = parse(milestoneParams, req.params);
  res.json(await contracts.patchMilestone(ownerId(req), p.id, p.mid, parse(milestonePatchSchema, req.body)));
});
apiRouter.delete('/contracts/:id/milestones/:mid', async (req, res) => {
  const p = parse(milestoneParams, req.params);
  res.json(await contracts.deleteMilestone(ownerId(req), p.id, p.mid));
});

// ── invoices ──
apiRouter.get('/invoices', async (req, res) =>
  res.json(await invoices.listInvoices(ownerId(req), parse(invoiceListQuery, req.query))),
);
apiRouter.get('/invoices/:id', async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store'); // contains bank details
  res.json(await invoices.getInvoice(ownerId(req), id(req.params)));
});
apiRouter.post('/invoices', async (req, res) =>
  res.status(201).json(await invoices.createInvoice(ownerId(req), parse(invoiceCreateSchema, req.body), req.ip)),
);
apiRouter.patch('/invoices/:id', async (req, res) =>
  res.json(await invoices.patchInvoice(ownerId(req), id(req.params), parse(invoicePatchSchema, req.body))),
);
apiRouter.post('/invoices/:id/convert', async (req, res) =>
  res.json(await invoices.convertProforma(ownerId(req), id(req.params), req.ip)),
);
apiRouter.post('/invoices/:id/payment', async (req, res) =>
  res.json(await invoices.recordPayment(ownerId(req), id(req.params), parse(recordPaymentSchema, req.body), req.ip)),
);
apiRouter.post('/invoices/:id/void', async (req, res) =>
  res.json(await invoices.voidInvoice(ownerId(req), id(req.params), req.ip)),
);

// ── expenses & finance ──
apiRouter.get('/expenses', async (req, res) =>
  res.json(await expenses.listExpenses(ownerId(req), parse(expenseListQuery, req.query))),
);
apiRouter.post('/expenses', async (req, res) =>
  res.status(201).json(await expenses.createExpense(ownerId(req), parse(expenseCreateSchema, req.body), req.ip)),
);
apiRouter.patch('/expenses/:id', async (req, res) =>
  res.json(await expenses.updateExpense(ownerId(req), id(req.params), parse(expenseUpdateSchema, req.body))),
);
apiRouter.delete('/expenses/:id', async (req, res) => {
  await expenses.deleteExpense(ownerId(req), id(req.params), req.ip);
  res.status(204).end();
});
apiRouter.get('/finance/summary', async (req, res) =>
  res.json(await finance.financeSummary(ownerId(req), parse(financeQuery, req.query).fy)),
);
apiRouter.get('/finance/export.csv', async (req, res) => {
  const out = await finance.exportCsv(ownerId(req), parse(financeQuery, req.query).fy);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${out.filename}"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.send(out.body);
});

// ── portfolio ──
apiRouter.get('/portfolio', async (req, res) => res.json(await portfolio.listPortfolio(ownerId(req))));
apiRouter.post('/portfolio', async (req, res) =>
  res.status(201).json(await portfolio.createPortfolio(ownerId(req), parse(portfolioCreateSchema, req.body))),
);
apiRouter.patch('/portfolio/:id', async (req, res) =>
  res.json(await portfolio.updatePortfolio(ownerId(req), id(req.params), parse(portfolioUpdateSchema, req.body))),
);
apiRouter.delete('/portfolio/:id', async (req, res) => {
  await portfolio.deletePortfolio(ownerId(req), id(req.params));
  res.status(204).end();
});
