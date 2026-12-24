// Domain enums shared by server (Mongoose + Zod) and client (UI labels).
// `as const` tuples so they can feed z.enum() and Mongoose `enum` without duplication.

export const PLATFORMS = ['UPWORK', 'FIVERR', 'LINKEDIN', 'CONTRA', 'DIRECT'] as const;
export const JOB_TYPES = ['HOURLY', 'FIXED'] as const;
export const URGENCY_LEVELS = ['CRITICAL_NOW', 'HIGH', 'MEDIUM', 'LOW'] as const;
export const JOB_STATUSES = ['NEW_ALERT', 'SKIPPED', 'BID_SUBMITTED', 'ARCHIVED'] as const;
export const AI_STATUSES = ['PENDING', 'READY', 'FAILED'] as const;

export const PROPOSAL_VARIANTS = ['TECHNICAL', 'OUTCOME', 'SHORT_HOOK', 'CUSTOM'] as const;
export const FUNNEL_STAGES = [
  'SENT',
  'VIEWED_BY_CLIENT',
  'INTERVIEWING',
  'WON',
  'LOST_NO_VIEW',
  'LOST_AFTER_VIEW',
  'JOB_CANCELLED_REFUNDED',
] as const;

export const PAYMENT_CHANNELS = ['UPWORK_ESCROW', 'DIRECT_WIRE_SWIFT', 'WISE', 'PAYONEER', 'STRIPE'] as const;
export const CONTRACT_TYPES = ['FIXED_MILESTONE', 'HOURLY_RETAINER', 'DEDICATED_MONTHLY'] as const;
export const CONTRACT_STATUSES = ['DRAFT_SOW', 'ACTIVE', 'PAUSED', 'COMPLETED', 'DISPUTED'] as const;
export const MILESTONE_STATUSES = ['PENDING', 'IN_PROGRESS', 'SUBMITTED', 'APPROVED', 'PAID'] as const;

export const INVOICE_TYPES = ['PROFORMA', 'FINAL_EXPORT_INVOICE'] as const;
export const INVOICE_STATUSES = [
  'DRAFT',
  'SENT',
  'PARTIALLY_PAID',
  'PAID',
  'OVERDUE',
  'CONVERTED_TO_FINAL',
  'VOID',
] as const;

export const EXPENSE_CATEGORIES = [
  'PLATFORM_CONNECTS_PURCHASE',
  'PLATFORM_MEMBERSHIP',
  'AI_AND_SAAS_TOOLS',
  'CLOUD_INFRASTRUCTURE',
  'HARDWARE_AND_OFFICE',
  'SUBCONTRACTOR_PAYOUT',
  'CA_AND_LEGAL_FEES',
] as const;
export const CURRENCIES = ['USD', 'INR'] as const;

export const PORTFOLIO_CATEGORIES = ['MERN_SAAS', 'AI_AGENTS', 'RAG_LLM', 'FULL_STACK', 'API_INTEGRATION'] as const;

export type Platform = (typeof PLATFORMS)[number];
export type JobType = (typeof JOB_TYPES)[number];
export type UrgencyLevel = (typeof URGENCY_LEVELS)[number];
export type JobStatus = (typeof JOB_STATUSES)[number];
export type AiStatus = (typeof AI_STATUSES)[number];
export type ProposalVariant = (typeof PROPOSAL_VARIANTS)[number];
export type FunnelStage = (typeof FUNNEL_STAGES)[number];
export type PaymentChannel = (typeof PAYMENT_CHANNELS)[number];
export type ContractType = (typeof CONTRACT_TYPES)[number];
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];
export type InvoiceType = (typeof INVOICE_TYPES)[number];
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type Currency = (typeof CURRENCIES)[number];
export type PortfolioCategory = (typeof PORTFOLIO_CATEGORIES)[number];

/** Funnel stages that count as "the client opened the proposal". */
export const VIEWED_STAGES: readonly FunnelStage[] = ['VIEWED_BY_CLIENT', 'INTERVIEWING', 'WON', 'LOST_AFTER_VIEW'];
/** Funnel stages that count as "the client replied / interview". */
export const INTERVIEW_STAGES: readonly FunnelStage[] = ['INTERVIEWING', 'WON'];

export const DEFAULT_SAC_CODE = '998314';
export const LUT_DECLARATION =
  'Supply meant for export of services under Letter of Undertaking (LUT) without payment of IGST.';
