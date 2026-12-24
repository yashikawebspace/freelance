import { lazy, type ComponentType } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import {
  bidStatsQuery,
  bidsInfinite,
  contractsInfinite,
  expensesInfinite,
  financeQuery,
  invoicesInfinite,
  jobsInfinite,
  overviewQuery,
  portfolioQuery,
  settingsQuery,
} from './api/queries.ts';

export type RouteKey = 'dashboard' | 'radar' | 'funnel' | 'crm' | 'invoices' | 'finance' | 'portfolio' | 'settings';
export type NavGroup = 'Home' | 'Win work' | 'Deliver' | 'Money' | 'Workspace';

interface RouteDef {
  key: RouteKey;
  path: string;
  label: string;
  group: NavGroup;
  description: string;
  load: () => Promise<{ default: ComponentType }>;
  /** Warm the primary query so the page renders instantly on click. */
  prefetch: (qc: QueryClient) => Promise<unknown>;
}

export const ROUTES: RouteDef[] = [
  {
    key: 'dashboard',
    path: '/',
    label: 'Overview',
    group: 'Home',
    description: 'Today at a glance',
    load: () => import('./pages/DashboardPage.tsx'),
    prefetch: (qc) => Promise.all([qc.prefetchQuery(overviewQuery()), qc.prefetchQuery(bidStatsQuery()), qc.prefetchQuery(financeQuery())]),
  },
  {
    key: 'radar',
    path: '/radar',
    label: 'Job Radar',
    group: 'Win work',
    description: 'Live jobs & AI proposals',
    load: () => import('./pages/RadarPage.tsx'),
    prefetch: (qc) => qc.prefetchInfiniteQuery(jobsInfinite({ status: 'NEW_ALERT' })),
  },
  {
    key: 'funnel',
    path: '/bids',
    label: 'Bids & ROI',
    group: 'Win work',
    description: 'Connects spend & conversion',
    load: () => import('./pages/FunnelPage.tsx'),
    prefetch: (qc) => Promise.all([qc.prefetchQuery(bidStatsQuery()), qc.prefetchInfiniteQuery(bidsInfinite({}))]),
  },
  {
    key: 'crm',
    path: '/clients',
    label: 'Clients & Contracts',
    group: 'Deliver',
    description: 'Deals, SOWs & milestones',
    load: () => import('./pages/CrmPage.tsx'),
    prefetch: (qc) => qc.prefetchInfiniteQuery(contractsInfinite({})),
  },
  {
    key: 'invoices',
    path: '/invoices',
    label: 'Invoices',
    group: 'Money',
    description: 'Proforma & export invoices',
    load: () => import('./pages/InvoicesPage.tsx'),
    prefetch: (qc) => qc.prefetchInfiniteQuery(invoicesInfinite({})),
  },
  {
    key: 'finance',
    path: '/finance',
    label: 'Finance & P&L',
    group: 'Money',
    description: 'Fees, FX loss, expenses, tax',
    load: () => import('./pages/FinancePage.tsx'),
    prefetch: (qc) => Promise.all([qc.prefetchQuery(financeQuery()), qc.prefetchInfiniteQuery(expensesInfinite({}))]),
  },
  {
    key: 'portfolio',
    path: '/portfolio',
    label: 'Portfolio',
    group: 'Workspace',
    description: 'Projects the AI cites as proof',
    load: () => import('./pages/PortfolioPage.tsx'),
    prefetch: (qc) => qc.prefetchQuery(portfolioQuery()),
  },
  {
    key: 'settings',
    path: '/settings',
    label: 'Settings',
    group: 'Workspace',
    description: 'Business, rules & security',
    load: () => import('./pages/SettingsPage.tsx'),
    prefetch: (qc) => qc.prefetchQuery(settingsQuery()),
  },
];

export const ROUTE_BY_KEY = Object.fromEntries(ROUTES.map((r) => [r.key, r])) as Record<RouteKey, RouteDef>;

export const LAZY_PAGES = Object.fromEntries(ROUTES.map((r) => [r.key, lazy(r.load)])) as Record<RouteKey, ReturnType<typeof lazy>>;

const prefetched = new Set<RouteKey>();
/** Hover/focus prefetch: route chunk (once) + primary data (respects staleTime). */
export function prefetchRoute(key: RouteKey, qc: QueryClient): void {
  const r = ROUTE_BY_KEY[key];
  if (!prefetched.has(key)) {
    prefetched.add(key);
    void r.load();
  }
  void r.prefetch(qc).catch(() => undefined);
}
