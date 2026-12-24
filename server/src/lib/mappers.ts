// Document → DTO mappers. Only whitelisted fields ever leave the server
// (no ownerId, no embeddings, no encrypted blobs, no idempotency keys).
import type {
  BidDTO,
  ContractDTO,
  ExpenseDTO,
  ExporterDetailsDTO,
  InvoiceDTO,
  JobDetailDTO,
  JobSummaryDTO,
  PortfolioItemDTO,
} from '@fos/shared';
import type { BidDoc } from '../models/BidRecord.ts';
import type { ContractDoc } from '../models/ClientContract.ts';
import type { ExpenseDoc } from '../models/Expense.ts';
import type { InvoiceDoc } from '../models/Invoice.ts';
import type { JobLeadDoc } from '../models/JobLead.ts';
import type { PortfolioDoc } from '../models/PortfolioItem.ts';
import { decryptField } from './crypto.ts';
import { iso } from './http.ts';

type ClientLike = {
  name?: string | null;
  companyName?: string | null;
  email?: string | null;
  country?: string | null;
  billingAddress?: string | null;
  taxIdOrEin?: string | null;
} | null | undefined;

const mapClient = (cl: ClientLike): ContractDTO['client'] => ({
  name: cl?.name ?? '',
  companyName: cl?.companyName ?? undefined,
  email: cl?.email ?? undefined,
  country: cl?.country ?? '',
  billingAddress: cl?.billingAddress ?? undefined,
  taxIdOrEin: cl?.taxIdOrEin ?? undefined,
});

const s = (v: unknown) => (v == null ? undefined : String(v));

/** Projection for feed rows — keeps the description payload off the wire and out of memory. */
export const JOB_SUMMARY_PROJECTION = {
  platform: 1,
  title: 1,
  snippet: { $substrCP: ['$description', 0, 240] },
  jobUrl: 1,
  postedAt: 1,
  ingestedAt: 1,
  jobType: 1,
  budgetFixedCents: 1,
  hourlyMinCents: 1,
  hourlyMaxCents: 1,
  estimatedConnectsRequired: 1,
  clientInfo: 1,
  flags: 1,
  status: 1,
  aiStatus: 1,
  'aiAnalysis.fitScore': 1,
  'aiAnalysis.urgencyLevel': 1,
} as const;

type JobLike = Partial<JobLeadDoc> & { _id: JobLeadDoc['_id']; snippet?: string };

export function toJobSummary(j: JobLike): JobSummaryDTO {
  const description = j.description ?? '';
  return {
    id: String(j._id),
    platform: j.platform ?? 'UPWORK',
    title: j.title ?? '',
    snippet: j.snippet ?? description.slice(0, 240),
    jobUrl: j.jobUrl ?? '',
    postedAt: iso(j.postedAt) ?? new Date().toISOString(),
    ingestedAt: iso(j.ingestedAt) ?? new Date().toISOString(),
    jobType: j.jobType ?? 'FIXED',
    budgetFixedCents: j.budgetFixedCents ?? undefined,
    hourlyMinCents: j.hourlyMinCents ?? undefined,
    hourlyMaxCents: j.hourlyMaxCents ?? undefined,
    estimatedConnectsRequired: j.estimatedConnectsRequired ?? 16,
    clientInfo: {
      country: j.clientInfo?.country ?? undefined,
      paymentVerified: j.clientInfo?.paymentVerified ?? undefined,
      totalSpentCents: j.clientInfo?.totalSpentCents ?? undefined,
      hireRatePercent: j.clientInfo?.hireRatePercent ?? undefined,
      totalHires: j.clientInfo?.totalHires ?? undefined,
      rating: j.clientInfo?.rating ?? undefined,
    },
    flags: j.flags ?? [],
    status: j.status ?? 'NEW_ALERT',
    aiStatus: j.aiStatus ?? 'PENDING',
    fitScore: j.aiAnalysis?.fitScore ?? null,
    urgencyLevel: j.aiAnalysis?.urgencyLevel ?? null,
  };
}

export function toJobDetail(j: JobLeadDoc): JobDetailDTO {
  const a = j.aiAnalysis;
  return {
    ...toJobSummary(j),
    externalId: j.externalId,
    description: j.description,
    proposalsCount: j.proposalsCount ?? undefined,
    screeningQuestions: j.screeningQuestions ?? [],
    aiError: j.aiError ?? undefined,
    aiAnalysis: a
      ? {
          fitScore: a.fitScore ?? 0,
          urgencyLevel: a.urgencyLevel ?? 'MEDIUM',
          corePainPoints: a.corePainPoints ?? [],
          recommendedTechStack: a.recommendedTechStack ?? [],
          clientRedFlags: a.clientRedFlags ?? [],
          matchedPortfolio: (a.matchedPortfolio ?? []).map((m) => ({
            id: String(m.id),
            title: m.title ?? '',
            score: m.score ?? 0,
          })),
          proposals: {
            technicalPitch: a.proposals?.technicalPitch ?? '',
            outcomePitch: a.proposals?.outcomePitch ?? '',
            shortHookPitch: a.proposals?.shortHookPitch ?? '',
          },
          screeningAnswers: (a.screeningAnswers ?? []).map((q) => ({ question: q.question ?? '', answer: q.answer ?? '' })),
          mermaidDiagramCode: a.mermaidDiagramCode ?? '',
          suggestedBidCents: a.suggestedBidCents ?? 0,
          estimatedTimeline: a.estimatedTimeline ?? '',
          provider: a.provider ?? '',
          model: a.model ?? '',
          latencyMs: a.latencyMs ?? 0,
        }
      : null,
    createdAt: iso((j as { createdAt?: Date }).createdAt) ?? '',
    updatedAt: iso((j as { updatedAt?: Date }).updatedAt) ?? '',
  };
}

export function toBidDTO(b: BidDoc, revenueWonCents = 0): BidDTO {
  return {
    id: String(b._id),
    jobLeadId: String(b.jobLeadId),
    jobTitle: b.jobTitle,
    jobUrl: b.jobUrl,
    platform: b.platform ?? 'UPWORK',
    submittedAt: iso(b.submittedAt)!,
    timeToSubmitSeconds: b.timeToSubmitSeconds ?? 0,
    baseConnectsSpent: b.baseConnectsSpent,
    boostedConnectsSpent: b.boostedConnectsSpent ?? 0,
    totalConnectsSpent: b.totalConnectsSpent,
    totalBidCostCents: b.totalBidCostCents,
    totalBidCostPaise: b.totalBidCostPaise,
    proposalVariantUsed: b.proposalVariantUsed,
    finalProposalText: b.finalProposalText ?? undefined,
    proposedRateOrBudgetCents: b.proposedRateOrBudgetCents ?? undefined,
    attachedArchitectureDiagram: !!b.attachedArchitectureDiagram,
    funnelStage: b.funnelStage,
    connectsRefunded: b.connectsRefunded ?? 0,
    viewedAt: iso(b.viewedAt),
    repliedAt: iso(b.repliedAt),
    convertedContractId: s(b.convertedContractId),
    revenueWonCents,
  };
}

export function toContractDTO(c: ContractDoc, paidCents = 0): ContractDTO {
  return {
    id: String(c._id),
    contractCode: c.contractCode,
    sourceBidId: s(c.sourceBidId),
    channel: c.channel,
    client: mapClient(c.client),
    projectTitle: c.projectTitle,
    contractType: c.contractType,
    totalContractValueCents: c.totalContractValueCents,
    hourlyRateCents: c.hourlyRateCents ?? undefined,
    platformFeePercent: c.platformFeePercent ?? 0,
    sowScopeSummary: c.sowScopeSummary ?? undefined,
    outOfScopeRules: c.outOfScopeRules ?? [],
    maxRevisionsAllowed: c.maxRevisionsAllowed ?? 2,
    changeRequestRateCents: c.changeRequestRateCents ?? undefined,
    milestones: (c.milestones ?? []).map((m) => ({
      id: String((m as { _id?: unknown })._id),
      title: m.title,
      deliverables: m.deliverables ?? [],
      amountCents: m.amountCents,
      dueDate: iso(m.dueDate),
      status: m.status ?? 'PENDING',
      proformaInvoiceId: s(m.proformaInvoiceId),
      finalInvoiceId: s(m.finalInvoiceId),
    })),
    status: c.status,
    paidCents,
    createdAt: iso((c as { createdAt?: Date }).createdAt) ?? '',
    updatedAt: iso((c as { updatedAt?: Date }).updatedAt) ?? '',
  };
}

export function toExporterDTO(e: Record<string, unknown> | undefined | null): ExporterDetailsDTO {
  const g = (k: string) => (typeof e?.[k] === 'string' ? (e[k] as string) : '');
  return {
    legalName: g('legalName'),
    tradeName: g('tradeName'),
    address: g('address'),
    gstin: g('gstin'),
    lutReferenceNumber: g('lutReferenceNumber'),
    panNumber: g('panNumber'),
    sacCode: g('sacCode') || '998314',
    bankName: g('bankName'),
    accountNumber: decryptField(g('accountNumberEnc')),
    ifscCode: g('ifscCode'),
    swiftCode: g('swiftCode'),
    achRoutingNumber: g('achRoutingNumber'),
    wiseOrPayoneerEmail: g('wiseOrPayoneerEmail'),
  };
}

export function toInvoiceDTO(i: InvoiceDoc): InvoiceDTO {
  return {
    id: String(i._id),
    invoiceNumber: i.invoiceNumber,
    invoiceType: i.invoiceType,
    linkedProformaId: s(i.linkedProformaId),
    linkedFinalId: s(i.linkedFinalId),
    contractId: String(i.contractId),
    milestoneId: s(i.milestoneId),
    contractCode: i.contractCode,
    channel: i.channel,
    client: mapClient(i.client),
    projectTitle: i.projectTitle,
    issueDate: iso(i.issueDate)!,
    dueDate: iso(i.dueDate)!,
    validUntil: iso(i.validUntil),
    paidDate: iso(i.paidDate),
    exporterDetails: toExporterDTO(i.exporterDetails as Record<string, unknown>),
    lineItems: (i.lineItems ?? []).map((li) => ({
      description: li.description,
      sacCode: li.sacCode,
      quantity: li.quantity,
      unitPriceCents: li.unitPriceCents,
      totalCents: li.totalCents,
    })),
    subtotalCents: i.subtotalCents,
    discountCents: i.discountCents ?? 0,
    taxPercent: i.taxPercent ?? 0,
    grossTotalCents: i.grossTotalCents,
    platformServiceFeeCents: i.platformServiceFeeCents ?? 0,
    paymentGatewayFeeCents: i.paymentGatewayFeeCents ?? 0,
    netDisbursedCents: i.netDisbursedCents ?? undefined,
    fxRateReferenceINR: i.fxRateReferenceINR,
    fxRateRealizedBankINR: i.fxRateRealizedBankINR ?? undefined,
    fxLossSpreadPaise: i.fxLossSpreadPaise ?? undefined,
    finalCreditedPaise: i.finalCreditedPaise ?? undefined,
    fircDocumentUrl: i.fircDocumentUrl ?? undefined,
    notes: i.notes ?? undefined,
    status: i.status,
    createdAt: iso((i as { createdAt?: Date }).createdAt) ?? '',
    updatedAt: iso((i as { updatedAt?: Date }).updatedAt) ?? '',
  };
}

export function toExpenseDTO(e: ExpenseDoc): ExpenseDTO {
  return {
    id: String(e._id),
    date: iso(e.date)!,
    title: e.title,
    category: e.category,
    amountMinor: e.amountMinor,
    currency: e.currency ?? 'INR',
    exchangeRateUsed: e.exchangeRateUsed ?? 1,
    gstPaidPaise: e.gstPaidPaise ?? 0,
    totalAmountPaise: e.totalAmountPaise,
    totalAmountCents: e.totalAmountCents,
    connectsAddedToWallet: e.connectsAddedToWallet ?? 0,
    isTaxDeductible: e.isTaxDeductible ?? true,
    receiptUrl: e.receiptUrl ?? undefined,
    notes: e.notes ?? undefined,
  };
}

export function toPortfolioDTO(p: PortfolioDoc & { hasEmbedding?: boolean }): PortfolioItemDTO {
  return {
    id: String(p._id),
    title: p.title,
    category: p.category,
    techStack: p.techStack ?? [],
    problemSolved: p.problemSolved,
    architectureHighlights: p.architectureHighlights,
    metricsAchieved: p.metricsAchieved ?? undefined,
    liveUrl: p.liveUrl ?? undefined,
    githubUrl: p.githubUrl ?? undefined,
    loomDemoUrl: p.loomDemoUrl ?? undefined,
    hasEmbedding: !!p.hasEmbedding,
    updatedAt: iso((p as { updatedAt?: Date }).updatedAt) ?? '',
  };
}
