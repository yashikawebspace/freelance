// Query option factories — reused by components (useQuery) AND by hover-prefetch,
// so the cache key + fetcher are defined exactly once.
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import {
  QK,
  type BidDTO,
  type BidStatsDTO,
  type ContractDTO,
  type ContractStatus,
  type ExpenseCategory,
  type ExpenseDTO,
  type FinanceSummaryDTO,
  type FunnelStage,
  type FxDTO,
  type InvoiceDTO,
  type InvoiceStatus,
  type InvoiceType,
  type JobDetailDTO,
  type JobStatus,
  type JobSummaryDTO,
  type OverviewDTO,
  type Page,
  type PortfolioItemDTO,
  type SettingsDTO,
  type WalletDTO,
} from '@fos/shared';
import { api, type Query } from '../lib/api.ts';

const PAGE = 30;

function infinite<T>(root: string, path: string, filters: Query) {
  return infiniteQueryOptions({
    queryKey: [root, 'list', filters] as const,
    queryFn: ({ pageParam, signal }) => api.get<Page<T>>(path, { ...filters, limit: PAGE, cursor: pageParam }, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last: Page<T>) => last.nextCursor ?? undefined,
  });
}

export const overviewQuery = () =>
  queryOptions({
    queryKey: [QK.overview],
    queryFn: ({ signal }) => api.get<OverviewDTO>('/overview', undefined, signal),
    staleTime: 15_000,
  });

export const fxQuery = () =>
  queryOptions({ queryKey: [QK.fx], queryFn: ({ signal }) => api.get<FxDTO>('/fx', undefined, signal), staleTime: 5 * 60_000 });

export const settingsQuery = () =>
  queryOptions({ queryKey: [QK.settings], queryFn: ({ signal }) => api.get<SettingsDTO>('/settings', undefined, signal) });

// ───── jobs ─────
export interface JobFilters {
  status?: JobStatus;
  minFit?: number;
  [k: string]: string | number | undefined;
}
export const jobsInfinite = (f: JobFilters) => infinite<JobSummaryDTO>(QK.jobs, '/jobs', f);
export const jobQuery = (id: string) =>
  queryOptions({
    queryKey: [QK.job, id],
    queryFn: ({ signal }) => api.get<JobDetailDTO>(`/jobs/${id}`, undefined, signal),
    // While the AI is still analysing, poll lightly as a safety net (socket usually wins).
    refetchInterval: (q) => (q.state.data?.aiStatus === 'PENDING' ? 5_000 : false),
  });

// ───── bids / wallet ─────
export interface BidFilters {
  stage?: FunnelStage;
  [k: string]: string | number | undefined;
}
export const bidsInfinite = (f: BidFilters) => infinite<BidDTO>(QK.bids, '/bids', f);
export const bidStatsQuery = () =>
  queryOptions({ queryKey: [QK.bidStats], queryFn: ({ signal }) => api.get<BidStatsDTO>('/bids/stats', undefined, signal) });
export const walletQuery = () =>
  queryOptions({ queryKey: [QK.wallet], queryFn: ({ signal }) => api.get<WalletDTO>('/wallet', undefined, signal) });

// ───── contracts ─────
export interface ContractFilters {
  status?: ContractStatus;
  [k: string]: string | number | undefined;
}
export const contractsInfinite = (f: ContractFilters) => infinite<ContractDTO>(QK.contracts, '/contracts', f);
export const contractQuery = (id: string) =>
  queryOptions({
    queryKey: [QK.contract, id],
    queryFn: ({ signal }) => api.get<ContractDTO>(`/contracts/${id}`, undefined, signal),
  });

// ───── invoices ─────
export interface InvoiceFilters {
  type?: InvoiceType;
  status?: InvoiceStatus;
  contractId?: string;
  [k: string]: string | number | undefined;
}
export const invoicesInfinite = (f: InvoiceFilters) => infinite<InvoiceDTO>(QK.invoices, '/invoices', f);
export const invoiceQuery = (id: string) =>
  queryOptions({
    queryKey: [QK.invoice, id],
    queryFn: ({ signal }) => api.get<InvoiceDTO>(`/invoices/${id}`, undefined, signal),
  });

// ───── finance / expenses ─────
export interface ExpenseFilters {
  category?: ExpenseCategory;
  [k: string]: string | number | undefined;
}
export const expensesInfinite = (f: ExpenseFilters) => infinite<ExpenseDTO>(QK.expenses, '/expenses', f);
export const financeQuery = (fy?: number) =>
  queryOptions({
    queryKey: [QK.finance, fy ?? 'current'],
    queryFn: ({ signal }) => api.get<FinanceSummaryDTO>('/finance/summary', { fy }, signal),
  });

// ───── portfolio ─────
export const portfolioQuery = () =>
  queryOptions({
    queryKey: [QK.portfolio],
    queryFn: ({ signal }) => api.get<PortfolioItemDTO[]>('/portfolio', undefined, signal),
  });

/** Flatten infinite pages into one array. */
export const flatPages = <T,>(data: { pages: Page<T>[] } | undefined): T[] =>
  data ? data.pages.flatMap((p) => p.items) : [];
