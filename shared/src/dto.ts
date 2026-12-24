// API response shapes (what the server sends, what the client renders).
// Dates are ISO strings on the wire. Money is integer minor units (see money.ts).
import type {
  AiStatus,
  ContractStatus,
  ContractType,
  Currency,
  ExpenseCategory,
  FunnelStage,
  InvoiceStatus,
  InvoiceType,
  JobStatus,
  JobType,
  MilestoneStatus,
  PaymentChannel,
  Platform,
  PortfolioCategory,
  ProposalVariant,
  UrgencyLevel,
} from './constants.ts';

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown; requestId?: string };
}

export interface UserDTO {
  id: string;
  email: string;
  name: string;
  totpEnabled: boolean;
}

export interface LoginResponse {
  accessToken: string;
  expiresAt: number;
  user: UserDTO;
}

export interface ClientInfoDTO {
  country?: string;
  paymentVerified?: boolean;
  totalSpentCents?: number;
  hireRatePercent?: number;
  totalHires?: number;
  rating?: number;
}

export interface MatchedPortfolioDTO {
  id: string;
  title: string;
  score: number;
}

export interface AiAnalysisDTO {
  fitScore: number;
  urgencyLevel: UrgencyLevel;
  corePainPoints: string[];
  recommendedTechStack: string[];
  clientRedFlags: string[];
  matchedPortfolio: MatchedPortfolioDTO[];
  proposals: { technicalPitch: string; outcomePitch: string; shortHookPitch: string };
  screeningAnswers: { question: string; answer: string }[];
  mermaidDiagramCode: string;
  suggestedBidCents: number;
  estimatedTimeline: string;
  provider: string;
  model: string;
  latencyMs: number;
}

/** Lightweight row for the live feed (no full description / AI payload). */
export interface JobSummaryDTO {
  id: string;
  platform: Platform;
  title: string;
  snippet: string;
  jobUrl: string;
  postedAt: string;
  ingestedAt: string;
  jobType: JobType;
  budgetFixedCents?: number;
  hourlyMinCents?: number;
  hourlyMaxCents?: number;
  estimatedConnectsRequired: number;
  clientInfo: ClientInfoDTO;
  flags: string[];
  status: JobStatus;
  aiStatus: AiStatus;
  fitScore: number | null;
  urgencyLevel: UrgencyLevel | null;
}

export interface JobDetailDTO extends JobSummaryDTO {
  externalId: string;
  description: string;
  proposalsCount?: number;
  screeningQuestions: string[];
  aiAnalysis: AiAnalysisDTO | null;
  aiError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BidDTO {
  id: string;
  jobLeadId: string;
  jobTitle: string;
  jobUrl: string;
  platform: string;
  submittedAt: string;
  timeToSubmitSeconds: number;
  baseConnectsSpent: number;
  boostedConnectsSpent: number;
  totalConnectsSpent: number;
  totalBidCostCents: number;
  totalBidCostPaise: number;
  proposalVariantUsed: ProposalVariant;
  finalProposalText?: string;
  proposedRateOrBudgetCents?: number;
  attachedArchitectureDiagram: boolean;
  funnelStage: FunnelStage;
  connectsRefunded: number;
  viewedAt?: string;
  repliedAt?: string;
  convertedContractId?: string;
  revenueWonCents: number;
}

export interface BidStatsDTO {
  monthLabel: string;
  sent: number;
  viewed: number;
  interviews: number;
  won: number;
  viewRate: number;
  replyRate: number;
  winRate: number;
  connectsSpentMonth: number;
  bidCostCentsMonth: number;
  bidCostPaiseMonth: number;
  totalBidCostCents: number;
  costPerInterviewCents: number;
  cacCents: number;
  revenueWonCents: number;
  roas: number;
  avgTimeToSubmitSeconds: number;
  byVariant: { variant: ProposalVariant; sent: number; viewed: number; interviews: number; won: number }[];
}

export interface WalletDTO {
  balance: number;
  totalPurchased: number;
  totalPaidPaise: number;
  avgCostPerConnectPaise: number;
  valuePaise: number;
  valueCents: number;
}

export interface PortfolioItemDTO {
  id: string;
  title: string;
  category: PortfolioCategory;
  techStack: string[];
  problemSolved: string;
  architectureHighlights: string;
  metricsAchieved?: string;
  liveUrl?: string;
  githubUrl?: string;
  loomDemoUrl?: string;
  hasEmbedding: boolean;
  updatedAt: string;
}

export interface MilestoneDTO {
  id: string;
  title: string;
  deliverables: string[];
  amountCents: number;
  dueDate?: string;
  status: MilestoneStatus;
  proformaInvoiceId?: string;
  finalInvoiceId?: string;
}

export interface ContractDTO {
  id: string;
  contractCode: string;
  sourceBidId?: string;
  channel: PaymentChannel;
  client: {
    name: string;
    companyName?: string;
    email?: string;
    country: string;
    billingAddress?: string;
    taxIdOrEin?: string;
  };
  projectTitle: string;
  contractType: ContractType;
  totalContractValueCents: number;
  hourlyRateCents?: number;
  platformFeePercent: number;
  sowScopeSummary?: string;
  outOfScopeRules: string[];
  maxRevisionsAllowed: number;
  changeRequestRateCents?: number;
  milestones: MilestoneDTO[];
  status: ContractStatus;
  paidCents: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExporterDetailsDTO {
  legalName: string;
  tradeName: string;
  address: string;
  gstin: string;
  lutReferenceNumber: string;
  panNumber: string;
  sacCode: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  swiftCode: string;
  achRoutingNumber: string;
  wiseOrPayoneerEmail: string;
}

export interface InvoiceDTO {
  id: string;
  invoiceNumber: string;
  invoiceType: InvoiceType;
  linkedProformaId?: string;
  linkedFinalId?: string;
  contractId: string;
  milestoneId?: string;
  contractCode: string;
  channel: PaymentChannel;
  client: ContractDTO['client'];
  projectTitle: string;
  issueDate: string;
  dueDate: string;
  validUntil?: string;
  paidDate?: string;
  exporterDetails: ExporterDetailsDTO;
  lineItems: { description: string; sacCode: string; quantity: number; unitPriceCents: number; totalCents: number }[];
  subtotalCents: number;
  discountCents: number;
  taxPercent: number;
  grossTotalCents: number;
  platformServiceFeeCents: number;
  paymentGatewayFeeCents: number;
  netDisbursedCents?: number;
  fxRateReferenceINR: number;
  fxRateRealizedBankINR?: number;
  fxLossSpreadPaise?: number;
  finalCreditedPaise?: number;
  fircDocumentUrl?: string;
  notes?: string;
  status: InvoiceStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseDTO {
  id: string;
  date: string;
  title: string;
  category: ExpenseCategory;
  amountMinor: number;
  currency: Currency;
  exchangeRateUsed: number;
  gstPaidPaise: number;
  totalAmountPaise: number;
  totalAmountCents: number;
  connectsAddedToWallet: number;
  isTaxDeductible: boolean;
  receiptUrl?: string;
  notes?: string;
}

export interface FxDTO {
  rate: number;
  source: string;
  fetchedAt: string;
  stale: boolean;
}

export interface FinanceSummaryDTO {
  fiscalYear: number;
  fiscalYearLabel: string;
  grossBilledCents: number;
  grossBilledRefPaise: number;
  platformFeesCents: number;
  gatewayFeesCents: number;
  feesPaise: number;
  fxLossPaise: number;
  expensesPaise: number;
  expensesCents: number;
  connectsSpendPaise: number;
  netCreditedPaise: number;
  netProfitPaise: number;
  netProfitCents: number;
  presumptiveIncomePaise: number;
  taxReservePaise: number;
  taxReservePercent: number;
  pipelineCents: number;
  effectiveRate: number;
  monthly: { month: string; grossCents: number; netCreditedPaise: number; expensesPaise: number }[];
  expenseByCategory: { category: ExpenseCategory; totalPaise: number }[];
  reconciliations: {
    invoiceId: string;
    invoiceNumber: string;
    channel: PaymentChannel;
    grossCents: number;
    feesCents: number;
    fxLossPaise: number;
    creditedPaise: number;
    paidDate: string;
  }[];
}

export interface IntegrationsDTO {
  groq: boolean;
  gemini: boolean;
  embeddings: boolean;
  telegram: boolean;
  upwork: boolean;
  ingestWebhook: boolean;
  demoFeed: boolean;
  redis: boolean;
}

export interface OverviewDTO {
  newJobs: number;
  bidsSentMonth: number;
  activeContracts: number;
  grossBilledMonthCents: number;
  wallet: WalletDTO;
  fx: FxDTO;
  avgTimeToSubmitSeconds: number;
  portfolioCount: number;
  integrations: IntegrationsDTO;
  aiModel: string;
}

export interface SettingsDTO {
  filters: {
    minFixedBudgetCents: number;
    minHourlyRateCents: number;
    minHireRatePercent: number;
    requirePaymentVerified: boolean;
    maxProposals: number;
    freshJobMinutes: number;
    blockedCountries: string[];
    alertMinFitScore: number;
  };
  connects: { costPerConnectCents: number; gstPercent: number; defaultConnectsPerBid: number };
  exporter: ExporterDetailsDTO;
  telegram: { chatId: string; enabled: boolean };
  taxReservePercent: number;
  profile: { headline: string; targetRate: string };
}

export interface SowDraftDTO {
  sowScopeSummary: string;
  outOfScopeRules: string[];
  milestones: { title: string; deliverables: string[]; percent: number }[];
  techStack: string[];
  provider: string;
}
