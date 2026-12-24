// Seeds realistic demo data mirroring the UI prototype, using the REAL services so every
// ledger, counter and wallet stays consistent. Run once after `create-owner`:
//   npm run seed            (refuses if data exists)   |   npm run seed -- --force
import { parseArgs } from 'node:util';
import { toMinor } from '@fos/shared';
import { connectDb, disconnectDb, ensureIndexes } from '../src/config/db.ts';
import '../src/models/index.ts';
import { JobLead } from '../src/models/JobLead.ts';
import { ClientContract } from '../src/models/ClientContract.ts';
import { getPrimaryOwnerId } from '../src/services/owner.service.ts';
import { updateSettings } from '../src/services/settings.service.ts';
import { createPortfolio } from '../src/services/portfolio.service.ts';
import { createExpense } from '../src/services/expenses.service.ts';
import { ingestJob } from '../src/services/jobs.service.ts';
import { createBid, updateBidStage } from '../src/services/bids.service.ts';
import { createContract } from '../src/services/contracts.service.ts';
import { convertProforma, createInvoice, patchInvoice, recordPayment } from '../src/services/invoices.service.ts';
import { getUsdInr, syncFxRate } from '../src/services/fx.service.ts';
import { demoTemplates } from '../src/services/ingestion/demo.ts';

// Accept `--force` or a bare `force` (PowerShell's npm shim strips `--`, and npm swallows --force itself).
const parsed = parseArgs({ options: { force: { type: 'boolean', default: false } }, allowPositionals: true });
const values = { force: parsed.values.force || parsed.positionals.includes('force') || process.env.SEED_FORCE === '1' };
const days = (n: number) => new Date(Date.now() + n * 86_400_000);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  await connectDb();
  await ensureIndexes();
  const owner = await getPrimaryOwnerId();
  if (!values.force && ((await JobLead.exists({ ownerId: owner })) || (await ClientContract.exists({ ownerId: owner })))) {
    throw new Error('Owner already has data. Re-run with --force to add demo data anyway.');
  }
  await syncFxRate().catch(() => console.warn('! FX sync failed (offline?) — using cached/default rate'));
  const rate = await getUsdInr();

  console.log('• Settings (placeholder exporter details — replace in Settings)');
  await updateSettings(owner, {
    exporter: {
      legalName: 'Your Name / Studio Legal Entity',
      tradeName: 'MERN & AI Engineering Studio',
      address: 'Gurugram, Haryana, India',
      gstin: '06ABCDE1234F1Z5',
      lutReferenceNumber: 'AD060426000189Z',
      panNumber: 'ABCDE1234F',
      sacCode: '998314',
      bankName: 'HDFC Bank',
      accountNumber: '8310492819',
      ifscCode: 'HDFC0001234',
      swiftCode: 'HDFCINBBXXX',
      achRoutingNumber: '026073150',
      wiseOrPayoneerEmail: '',
    },
  });

  console.log('• Portfolio knowledge base');
  const portfolio = [
    { title: 'ABF Multi-Platform Video & SEO SaaS (MERN)', category: 'MERN_SAAS', techStack: ['React', 'Node.js', 'MongoDB', 'BullMQ', 'Redis', 'OpenAI'], problemSolved: 'Simultaneous YouTube/Instagram/Facebook publishing with OAuth2 token vault and AI SEO title/hashtag generation per brand.', architectureHighlights: 'BullMQ workers with chunked media streams, per-account RAG knowledge bases, Socket.io telemetry.', metricsAchieved: 'Publishes 10k videos/day; 70% faster scheduling workflow' },
    { title: 'AI-Agent Black-Box Security & QA Scanner', category: 'AI_AGENTS', techStack: ['Node.js', 'React', 'Docker', 'Playwright', 'LLM', 'Socket.io'], problemSolved: 'Automated vulnerability discovery and test-script generation without crashing target apps.', architectureHighlights: 'Rate-limited Docker sandboxes, circuit breakers, RAG-ranked CVE scoring, live progress streaming.', metricsAchieved: 'Cut manual QA effort by 60%' },
    { title: 'Multi-Tenant Financial RAG & Analytics ERP', category: 'RAG_LLM', techStack: ['Next.js', 'Node.js', 'MongoDB', 'Vector Search', 'OpenAI', 'TypeScript'], problemSolved: 'Hallucination-free answers over financial PDFs with page-level citations and strict tenant isolation.', architectureHighlights: 'Layout-aware table chunking, hybrid vector + BM25 search scoped by tenantId, SSE streaming.', metricsAchieved: '98% citation accuracy; < 2s p95 answers' },
    { title: 'Real Estate CRM Lead-Qualification Agents', category: 'AI_AGENTS', techStack: ['Node.js', 'Express', 'MongoDB', 'LangChain', 'Webhooks'], problemSolved: 'Inbound email/WhatsApp lead triage, scoring and calendar booking by AI agents.', architectureHighlights: 'Idempotent webhook ingestion, queue-backed agents, human approval step.', metricsAchieved: '3x faster lead response time' },
    { title: 'High-Performance React + Fastify Analytics Dashboard', category: 'FULL_STACK', techStack: ['React', 'TanStack Query', 'Fastify', 'MongoDB', 'Redis'], problemSolved: 'Slow dashboard (9s load) rebuilt for sub-second interactions.', architectureHighlights: 'Aggregation pipeline tuning, compound indexes, query caching, code-splitting and virtualization.', metricsAchieved: 'Load time 9s → 1.2s' },
    { title: 'Stripe Billing & Multi-tenant SaaS Backend', category: 'API_INTEGRATION', techStack: ['TypeScript', 'Node.js', 'Stripe', 'MongoDB', 'Redis'], problemSolved: 'Subscription + usage billing with secure webhooks and per-tenant RBAC.', architectureHighlights: 'Signed webhook verification, idempotency keys, metered usage aggregation.', metricsAchieved: '$1.2M ARR processed with zero double-charges' },
  ] as const;
  for (const p of portfolio) await createPortfolio(owner, { ...p, techStack: [...p.techStack] });

  console.log('• Expenses & Connects purchases');
  const expenses = [
    { title: 'Upwork 300 Connects Bundle (+18% GST)', category: 'PLATFORM_CONNECTS_PURCHASE', amountMinor: toMinor(45), currency: 'USD', gstPaidPaise: Math.round(toMinor(45) * rate * 0.18), connectsAddedToWallet: 300, date: days(-5) },
    { title: 'Upwork 212 Connects Bundle (+18% GST)', category: 'PLATFORM_CONNECTS_PURCHASE', amountMinor: toMinor(31.8), currency: 'USD', gstPaidPaise: Math.round(toMinor(31.8) * rate * 0.18), connectsAddedToWallet: 212, date: days(-15) },
    { title: 'Cursor Pro + Custom Domain + VPS', category: 'AI_AND_SAAS_TOOLS', amountMinor: toMinor(2445), currency: 'INR', gstPaidPaise: toMinor(440), connectsAddedToWallet: 0, date: days(-18) },
    { title: 'CA fee — GST LUT filing', category: 'CA_AND_LEGAL_FEES', amountMinor: toMinor(2500), currency: 'INR', gstPaidPaise: toMinor(450), connectsAddedToWallet: 0, date: days(-20) },
  ] as const;
  for (const e of expenses) await createExpense(owner, { ...e, isTaxDeductible: true });

  console.log('• Jobs (heuristic or LLM analysis)');
  const jobIds: string[] = [];
  for (const [i, t] of demoTemplates.entries()) {
    const out = await ingestJob(
      owner,
      { ...t, platform: 'UPWORK', externalId: `seed:${i}:${Date.now()}`, jobUrl: `https://www.upwork.com/jobs/~seed${i}${Date.now()}`, postedAt: new Date(Date.now() - (i + 1) * 47_000) },
      'manual',
    );
    if (out.status === 'created') jobIds.push(out.jobId);
  }
  for (let i = 0; i < 60 && (await JobLead.countDocuments({ ownerId: owner, aiStatus: 'PENDING' })) > 0; i++) await wait(500);

  console.log('• Bids & funnel');
  const variants = ['TECHNICAL', 'OUTCOME', 'SHORT_HOOK'] as const;
  const bidIds: string[] = [];
  for (const [i, jobId] of jobIds.slice(3).entries()) {
    const { bid } = await createBid(owner, { jobLeadId: jobId, proposalVariantUsed: variants[i % 3]!, baseConnectsSpent: 16, boostedConnectsSpent: 0, attachedArchitectureDiagram: i !== 2 }, undefined);
    bidIds.push(bid.id);
  }
  if (bidIds[1]) await updateBidStage(owner, bidIds[1], 'INTERVIEWING');
  if (bidIds[2]) await updateBidStage(owner, bidIds[2], 'JOB_CANCELLED_REFUNDED');

  console.log('• Contracts, milestones & invoices');
  const apex = await createContract(owner, {
    sourceBidId: bidIds[0],
    channel: 'WISE',
    client: { name: 'ApexAI Labs Inc.', companyName: 'ApexAI Labs Inc.', email: 'billing@apexai.example', country: 'United States', billingAddress: '600 Congress Ave, Floor 14, Austin, TX 78701, United States', taxIdOrEin: 'US EIN 88-4920192' },
    projectTitle: 'Multi-Agent SaaS Dashboard & Node.js Orchestrator',
    contractType: 'FIXED_MILESTONE',
    totalContractValueCents: toMinor(2800),
    platformFeePercent: 0,
    sowScopeSummary: 'Design and build a multi-agent orchestration backend (Node.js/Express) with a React live studio, MongoDB vector schema, and production Docker deployment.',
    outOfScopeRules: ['Any feature outside the 3 listed milestones requires a separate Change Request billed at $40/hr.', 'Source code & IP ownership transfers upon 100% clearance of the final commercial invoice.'],
    maxRevisionsAllowed: 2,
    changeRequestRateCents: toMinor(40),
    status: 'ACTIVE',
    milestones: [
      { title: 'Milestone 1: Architecture, Auth & MongoDB Vector Schema (35%)', deliverables: ['System design', 'Auth', 'Vector schema'], amountCents: toMinor(980), status: 'APPROVED' },
      { title: 'Milestone 2: Multi-Agent Orchestrator + React UI (40%)', deliverables: ['Groq/OpenAI router', 'React live studio'], amountCents: toMinor(1120), status: 'IN_PROGRESS' },
      { title: 'Milestone 3: Docker Deployment, Rate Limiting & Handover (25%)', deliverables: ['Docker', 'Rate limiting', 'Handover'], amountCents: toMinor(700), status: 'PENDING' },
    ],
  });
  const [m1, m2] = apex.milestones;
  const pi1 = await createInvoice(owner, { invoiceType: 'PROFORMA', contractId: apex.id, milestoneId: m1!.id, dueDate: days(-10), validUntil: days(-3), discountCents: 0, lineItems: [{ description: m1!.title, quantity: 1, unitPriceCents: m1!.amountCents }] });
  const inv1 = await convertProforma(owner, pi1.id);
  const net1 = toMinor(980) - toMinor(9.8);
  await recordPayment(owner, inv1.id, { paidDate: days(-2), platformServiceFeeCents: 0, paymentGatewayFeeCents: toMinor(9.8), finalCreditedPaise: Math.round(net1 * (rate - 0.6)) });
  const pi2 = await createInvoice(owner, {
    invoiceType: 'PROFORMA', contractId: apex.id, milestoneId: m2!.id, dueDate: days(7), validUntil: days(7), discountCents: 0,
    notes: 'Advance payment request for Milestone 2.',
    lineItems: [
      { description: 'Milestone 2: Multi-Agent LLM Orchestrator & React Live Studio', quantity: 1, unitPriceCents: toMinor(1120) },
      { description: 'Dedicated Cloud Staging Setup & Webhook Testing', quantity: 5, unitPriceCents: toMinor(40) },
    ],
  });
  await patchInvoice(owner, pi2.id, { status: 'SENT' });

  const velo = await createContract(owner, {
    channel: 'UPWORK_ESCROW',
    client: { name: 'VeloCommerce Ltd', companyName: 'VeloCommerce Ltd', country: 'United Kingdom', billingAddress: 'London, United Kingdom' },
    projectTitle: 'MERN E-Commerce Inventory + Forecasting Engine',
    contractType: 'FIXED_MILESTONE', totalContractValueCents: toMinor(2400), platformFeePercent: 10, outOfScopeRules: [], maxRevisionsAllowed: 2, status: 'ACTIVE',
    milestones: [{ title: 'Inventory core + forecasting MVP', deliverables: ['Inventory API', 'Forecast model'], amountCents: toMinor(2400), status: 'APPROVED' }],
  });
  const inv2 = await createInvoice(owner, { invoiceType: 'FINAL_EXPORT_INVOICE', contractId: velo.id, milestoneId: velo.milestones[0]!.id, dueDate: days(-1), discountCents: 0, lineItems: [{ description: 'Inventory core + forecasting MVP', quantity: 1, unitPriceCents: toMinor(2400) }] });
  await recordPayment(owner, inv2.id, { paidDate: days(-1), platformServiceFeeCents: toMinor(240), paymentGatewayFeeCents: toMinor(0.99), finalCreditedPaise: Math.round((toMinor(2160) - 99) * (rate - 1.6)) });

  const nordic = await createContract(owner, {
    channel: 'UPWORK_ESCROW',
    client: { name: 'NordicCloud AB', companyName: 'NordicCloud AB', country: 'Sweden', billingAddress: 'Stockholm, Sweden' },
    projectTitle: 'React + Fastify API Optimization Retainer',
    contractType: 'HOURLY_RETAINER', totalContractValueCents: toMinor(1200), hourlyRateCents: toMinor(40), platformFeePercent: 10, outOfScopeRules: [], maxRevisionsAllowed: 2, status: 'ACTIVE', milestones: [],
  });
  const inv3 = await createInvoice(owner, { invoiceType: 'FINAL_EXPORT_INVOICE', contractId: nordic.id, dueDate: days(3), discountCents: 0, lineItems: [{ description: 'API optimisation retainer — 30 hrs', quantity: 30, unitPriceCents: toMinor(40) }] });
  await recordPayment(owner, inv3.id, { paidDate: days(0), platformServiceFeeCents: toMinor(120), paymentGatewayFeeCents: 0, finalCreditedPaise: Math.round(toMinor(1080) * (rate - 1.6)) });

  console.log('✔ Demo data seeded.');
}

main()
  .catch((err) => {
    console.error(`✖ ${err.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await wait(300);
    await disconnectDb().catch(() => undefined);
    process.exit();
  });
