// Request validation schemas — the single source of truth for every API input.
// Every object is z.strictObject(): unknown keys are REJECTED (no mass-assignment,
// no `$where`/operator smuggling into Mongo queries).
import { z } from 'zod';
import {
  AI_STATUSES,
  CONTRACT_STATUSES,
  CONTRACT_TYPES,
  CURRENCIES,
  EXPENSE_CATEGORIES,
  FUNNEL_STAGES,
  INVOICE_STATUSES,
  INVOICE_TYPES,
  JOB_STATUSES,
  JOB_TYPES,
  MILESTONE_STATUSES,
  PAYMENT_CHANNELS,
  PLATFORMS,
  PORTFOLIO_CATEGORIES,
  PROPOSAL_VARIANTS,
  URGENCY_LEVELS,
} from './constants.ts';

// ───────────────────────── primitives ─────────────────────────
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const MAX_MINOR = 1_000_000_000_00; // 1 billion major units — sanity cap
export const minor = z.number().int().min(0).max(MAX_MINOR);
export const text = (max: number) => z.string().trim().max(max);
export const reqText = (max: number) => z.string().trim().min(1).max(max);
/** Only http(s) URLs — blocks `javascript:` / `data:` URLs that would become XSS in <a href>. */
export const httpUrl = z.url({ protocol: /^https?$/, hostname: z.regexes.domain }).max(2048);
export const optionalUrl = z.union([httpUrl, z.literal('')]).optional();
export const isoDate = z.coerce.date().refine((d) => !Number.isNaN(d.getTime()), 'Invalid date');
const stringList = (maxItems: number, maxLen: number) => z.array(reqText(maxLen)).max(maxItems);

export const cursorQuery = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: objectId.optional(),
});
export const idParam = z.strictObject({ id: objectId });

// ───────────────────────── auth ─────────────────────────
export const loginSchema = z.strictObject({
  email: z.email().max(254).transform((e) => e.toLowerCase()),
  password: z.string().min(1).max(256),
  totp: z.string().regex(/^\d{6}$/).optional(),
});
export const passwordPolicy = z
  .string()
  .min(12, 'Use at least 12 characters')
  .max(256)
  .refine((p) => /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p), 'Use upper, lower case letters and a digit');
export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(256),
  newPassword: passwordPolicy,
});
export const totpCodeSchema = z.strictObject({ code: z.string().regex(/^\d{6}$/) });
export const totpDisableSchema = z.strictObject({
  code: z.string().regex(/^\d{6}$/),
  password: z.string().min(1).max(256),
});

// ───────────────────────── settings ─────────────────────────
export const settingsUpdateSchema = z.strictObject({
  filters: z
    .strictObject({
      minFixedBudgetCents: minor,
      minHourlyRateCents: minor,
      minHireRatePercent: z.number().min(0).max(100),
      requirePaymentVerified: z.boolean(),
      maxProposals: z.number().int().min(0).max(1000),
      freshJobMinutes: z.number().int().min(0).max(1440),
      blockedCountries: stringList(100, 60),
      alertMinFitScore: z.number().int().min(0).max(100),
    })
    .partial()
    .optional(),
  connects: z
    .strictObject({
      costPerConnectCents: minor,
      gstPercent: z.number().min(0).max(100),
      defaultConnectsPerBid: z.number().int().min(0).max(100),
    })
    .partial()
    .optional(),
  exporter: z
    .strictObject({
      legalName: text(200),
      tradeName: text(200),
      address: text(500),
      gstin: text(20),
      lutReferenceNumber: text(60),
      panNumber: text(12),
      sacCode: text(10),
      bankName: text(120),
      accountNumber: text(40),
      ifscCode: text(20),
      swiftCode: text(20),
      achRoutingNumber: text(20),
      wiseOrPayoneerEmail: z.union([z.email().max(254), z.literal('')]),
    })
    .partial()
    .optional(),
  telegram: z.strictObject({ chatId: text(40), enabled: z.boolean() }).partial().optional(),
  taxReservePercent: z.number().min(0).max(60).optional(),
  profile: z
    .strictObject({ headline: text(120), targetRate: text(60) })
    .partial()
    .optional(),
});
export type SettingsUpdate = z.infer<typeof settingsUpdateSchema>;

// ───────────────────────── jobs ─────────────────────────
export const clientInfoSchema = z.strictObject({
  country: text(60).optional(),
  paymentVerified: z.boolean().optional(),
  totalSpentCents: minor.optional(),
  hireRatePercent: z.number().min(0).max(100).optional(),
  totalHires: z.number().int().min(0).max(1_000_000).optional(),
  rating: z.number().min(0).max(5).optional(),
});

export const jobIngestSchema = z.strictObject({
  externalId: text(120).optional(),
  platform: z.enum(PLATFORMS).default('UPWORK'),
  title: reqText(300),
  description: reqText(20_000),
  jobUrl: httpUrl,
  postedAt: isoDate.optional(),
  jobType: z.enum(JOB_TYPES),
  budgetFixedCents: minor.optional(),
  hourlyMinCents: minor.optional(),
  hourlyMaxCents: minor.optional(),
  proposalsCount: z.number().int().min(0).max(10_000).optional(),
  estimatedConnectsRequired: z.number().int().min(0).max(100).optional(),
  screeningQuestions: stringList(10, 1000).optional(),
  clientInfo: clientInfoSchema.optional(),
});
export type JobIngestInput = z.infer<typeof jobIngestSchema>;

export const jobListQuery = cursorQuery.extend({
  status: z.enum(JOB_STATUSES).optional(),
  minFit: z.coerce.number().int().min(0).max(100).optional(),
});
export const jobPatchSchema = z.strictObject({ status: z.enum(JOB_STATUSES) });

/** Validates (untrusted) LLM output before it is persisted. */
export const aiAnalysisOutputSchema = z.object({
  fitScore: z.coerce.number().min(0).max(100).transform(Math.round),
  urgencyLevel: z.enum(URGENCY_LEVELS).catch('MEDIUM'),
  corePainPoints: z.array(z.string().max(400)).max(8).catch([]),
  recommendedTechStack: z.array(z.string().max(60)).max(20).catch([]),
  clientRedFlags: z.array(z.string().max(400)).max(8).catch([]),
  suggestedBidUSD: z.coerce.number().min(0).max(10_000_000).catch(0),
  estimatedTimeline: z.string().max(120).catch(''),
  proposals: z.object({
    technicalPitch: z.string().min(1).max(4000),
    outcomePitch: z.string().min(1).max(4000),
    shortHookPitch: z.string().min(1).max(2000),
  }),
  screeningAnswers: z
    .array(z.object({ question: z.string().max(1000), answer: z.string().max(3000) }))
    .max(10)
    .catch([]),
  mermaidDiagramCode: z.string().max(6000).catch(''),
});
export type AiAnalysisOutput = z.infer<typeof aiAnalysisOutputSchema>;

// ───────────────────────── bids & wallet ─────────────────────────
export const bidCreateSchema = z.strictObject({
  jobLeadId: objectId,
  proposalVariantUsed: z.enum(PROPOSAL_VARIANTS),
  finalProposalText: text(8000).optional(),
  proposedRateOrBudgetCents: minor.optional(),
  baseConnectsSpent: z.number().int().min(0).max(100),
  boostedConnectsSpent: z.number().int().min(0).max(500).default(0),
  attachedArchitectureDiagram: z.boolean().default(false),
});
export const bidPatchSchema = z.strictObject({
  funnelStage: z.enum(FUNNEL_STAGES),
});
export const bidListQuery = cursorQuery.extend({ stage: z.enum(FUNNEL_STAGES).optional() });
export const walletAdjustSchema = z.strictObject({
  delta: z
    .number()
    .int()
    .min(-10_000)
    .max(10_000)
    .refine((n) => n !== 0, 'delta must be non-zero'),
  reason: reqText(200),
});

// ───────────────────────── portfolio ─────────────────────────
export const portfolioCreateSchema = z.strictObject({
  title: reqText(200),
  category: z.enum(PORTFOLIO_CATEGORIES),
  techStack: stringList(30, 60).default([]),
  problemSolved: reqText(3000),
  architectureHighlights: reqText(3000),
  metricsAchieved: text(1000).optional(),
  liveUrl: optionalUrl,
  githubUrl: optionalUrl,
  loomDemoUrl: optionalUrl,
});
export const portfolioUpdateSchema = portfolioCreateSchema.partial();

// ───────────────────────── contracts ─────────────────────────
export const milestoneInputSchema = z.strictObject({
  title: reqText(300),
  deliverables: stringList(30, 500).default([]),
  amountCents: minor,
  dueDate: isoDate.optional(),
  status: z.enum(MILESTONE_STATUSES).default('PENDING'),
});
export const milestonePatchSchema = milestoneInputSchema.partial();

export const contractClientSchema = z.strictObject({
  name: reqText(200),
  companyName: text(200).optional(),
  email: z.union([z.email().max(254), z.literal('')]).optional(),
  country: reqText(80),
  billingAddress: text(600).optional(),
  taxIdOrEin: text(60).optional(),
});

export const contractCreateSchema = z.strictObject({
  sourceBidId: objectId.optional(),
  channel: z.enum(PAYMENT_CHANNELS),
  client: contractClientSchema,
  projectTitle: reqText(300),
  contractType: z.enum(CONTRACT_TYPES),
  totalContractValueCents: minor,
  hourlyRateCents: minor.optional(),
  platformFeePercent: z.number().min(0).max(50).default(0),
  sowScopeSummary: text(10_000).optional(),
  outOfScopeRules: stringList(30, 1000).default([]),
  maxRevisionsAllowed: z.number().int().min(0).max(50).default(2),
  changeRequestRateCents: minor.optional(),
  milestones: z.array(milestoneInputSchema).max(30).default([]),
  status: z.enum(CONTRACT_STATUSES).default('ACTIVE'),
});
export const contractUpdateSchema = contractCreateSchema.omit({ sourceBidId: true, milestones: true }).partial();
export const contractListQuery = cursorQuery.extend({ status: z.enum(CONTRACT_STATUSES).optional() });
export const sowDraftSchema = z.strictObject({
  transcript: reqText(50_000),
  projectTitle: text(300).optional(),
  budgetHintUSD: z.number().min(0).max(10_000_000).optional(),
});
export const sowDraftOutputSchema = z.object({
  sowScopeSummary: z.string().max(10_000),
  outOfScopeRules: z.array(z.string().max(1000)).max(30).catch([]),
  milestones: z
    .array(
      z.object({
        title: z.string().max(300),
        deliverables: z.array(z.string().max(500)).max(30).catch([]),
        percent: z.coerce.number().min(0).max(100).catch(0),
      }),
    )
    .max(15),
  techStack: z.array(z.string().max(60)).max(30).catch([]),
});
export type SowDraftOutput = z.infer<typeof sowDraftOutputSchema>;

// ───────────────────────── invoices ─────────────────────────
export const lineItemSchema = z.strictObject({
  description: reqText(1000),
  sacCode: text(10).optional(),
  quantity: z
    .number()
    .positive()
    .max(100_000)
    .refine((q) => Number.isInteger(Math.round(q * 100)), 'Max 2 decimals'),
  unitPriceCents: minor,
});

export const invoiceCreateSchema = z.strictObject({
  invoiceType: z.enum(INVOICE_TYPES),
  contractId: objectId,
  milestoneId: objectId.optional(),
  dueDate: isoDate,
  validUntil: isoDate.optional(),
  lineItems: z.array(lineItemSchema).min(1).max(50),
  discountCents: minor.default(0),
  notes: text(2000).optional(),
});
export const invoicePatchSchema = z.strictObject({
  dueDate: isoDate.optional(),
  validUntil: isoDate.optional(),
  lineItems: z.array(lineItemSchema).min(1).max(50).optional(),
  discountCents: minor.optional(),
  notes: text(2000).optional(),
  status: z.enum(['DRAFT', 'SENT']).optional(),
});
export const recordPaymentSchema = z.strictObject({
  paidDate: isoDate,
  platformServiceFeeCents: minor.default(0),
  paymentGatewayFeeCents: minor.default(0),
  finalCreditedPaise: minor,
  fircDocumentUrl: optionalUrl,
});
export const invoiceListQuery = cursorQuery.extend({
  type: z.enum(INVOICE_TYPES).optional(),
  status: z.enum(INVOICE_STATUSES).optional(),
  contractId: objectId.optional(),
});

// ───────────────────────── expenses ─────────────────────────
export const expenseCreateSchema = z.strictObject({
  date: isoDate,
  title: reqText(300),
  category: z.enum(EXPENSE_CATEGORIES),
  /** Amount EXCLUDING GST, in minor units of `currency`. */
  amountMinor: minor,
  currency: z.enum(CURRENCIES).default('INR'),
  /** GST paid, in INR paise. */
  gstPaidPaise: minor.default(0),
  connectsAddedToWallet: z.number().int().min(0).max(100_000).default(0),
  isTaxDeductible: z.boolean().default(true),
  receiptUrl: optionalUrl,
  notes: text(2000).optional(),
});
export const expenseUpdateSchema = expenseCreateSchema.omit({ connectsAddedToWallet: true }).partial();
export const expenseListQuery = cursorQuery.extend({
  category: z.enum(EXPENSE_CATEGORIES).optional(),
});

export const financeQuery = z.strictObject({
  fy: z.coerce.number().int().min(2000).max(2100).optional(),
});

export const aiStatusEnum = z.enum(AI_STATUSES);
