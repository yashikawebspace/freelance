// Real-time sync contract. The server emits ONE socket event name (`fos:event`) into
// the owner's private room after every successful write; the client maps the entity
// to the TanStack Query cache roots it must patch or invalidate.

export const SOCKET_EVENT = 'fos:event' as const;

export const ENTITIES = [
  'job',
  'bid',
  'contract',
  'invoice',
  'expense',
  'wallet',
  'portfolio',
  'settings',
  'fx',
] as const;
export type Entity = (typeof ENTITIES)[number];
export type EntityAction = 'created' | 'updated' | 'deleted';

export interface RealtimeEvent<T = unknown> {
  entity: Entity;
  action: EntityAction;
  id?: string;
  /** Optional payload for instant cache patching (e.g. a new JobSummaryDTO). */
  data?: T;
  at: number;
}

/** Query-key roots used by the client. Kept here so server + client agree. */
export const QK = {
  overview: 'overview',
  jobs: 'jobs',
  job: 'job',
  bids: 'bids',
  bidStats: 'bidStats',
  wallet: 'wallet',
  contracts: 'contracts',
  contract: 'contract',
  invoices: 'invoices',
  invoice: 'invoice',
  expenses: 'expenses',
  finance: 'finance',
  portfolio: 'portfolio',
  settings: 'settings',
  fx: 'fx',
} as const;

/** Which cached queries become stale when an entity changes. */
export const INVALIDATION_MAP: Record<Entity, readonly string[]> = {
  job: [QK.jobs, QK.job, QK.overview],
  bid: [QK.bids, QK.bidStats, QK.overview, QK.jobs, QK.job, QK.wallet, QK.finance],
  contract: [QK.contracts, QK.contract, QK.overview, QK.bids, QK.bidStats],
  invoice: [QK.invoices, QK.invoice, QK.contracts, QK.contract, QK.finance, QK.overview, QK.bidStats],
  expense: [QK.expenses, QK.finance, QK.wallet, QK.overview],
  wallet: [QK.wallet, QK.overview],
  portfolio: [QK.portfolio, QK.overview],
  settings: [QK.settings],
  fx: [QK.fx, QK.overview],
};
