// Upwork official GraphQL API poller (blueprint Phase 1, channel 1). Requires an approved
// Upwork API key and an OAuth2 access token (UPWORK_ACCESS_TOKEN). Field names follow
// Upwork's public GraphQL schema for `marketplaceJobPostingsSearch`; parsing is defensive so
// schema drift degrades to "no jobs" instead of crashing. Verify against your API access tier.
import type { JobIngestInput } from '@fos/shared';
import { toMinor } from '@fos/shared';
import { env } from '../../config/env.ts';
import { logger } from '../../config/logger.ts';

const QUERY = `query Search($filter: MarketplaceJobPostingsSearchFilter) {
  marketplaceJobPostingsSearch(marketPlaceJobFilter: $filter, searchType: USER_JOBS_SEARCH, sortAttributes: [{ field: RECENCY }]) {
    edges { node {
      id title description ciphertext createdDateTime totalApplicants
      amount { rawValue }
      hourlyBudgetMin { rawValue } hourlyBudgetMax { rawValue }
      client { location { country } verificationStatus totalHires totalPostedJobs totalSpent { rawValue } totalFeedback }
    } }
  }
}`;

type Node = Record<string, unknown> & {
  id?: string;
  title?: string;
  description?: string;
  ciphertext?: string;
  createdDateTime?: string;
  totalApplicants?: number;
  amount?: { rawValue?: string };
  hourlyBudgetMin?: { rawValue?: string };
  hourlyBudgetMax?: { rawValue?: string };
  client?: {
    location?: { country?: string };
    verificationStatus?: string;
    totalHires?: number;
    totalPostedJobs?: number;
    totalSpent?: { rawValue?: string };
    totalFeedback?: number;
  };
};

const num = (v?: string) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export function mapUpworkNode(n: Node): JobIngestInput | null {
  if (!n.id || !n.title || !n.description || !n.ciphertext) return null;
  const fixed = num(n.amount?.rawValue);
  const hMin = num(n.hourlyBudgetMin?.rawValue);
  const hMax = num(n.hourlyBudgetMax?.rawValue);
  const hires = n.client?.totalHires ?? 0;
  const posted = n.client?.totalPostedJobs ?? 0;
  return {
    externalId: `upwork:${n.id}`,
    platform: 'UPWORK',
    title: n.title.slice(0, 300),
    description: n.description.slice(0, 20_000),
    jobUrl: `https://www.upwork.com/jobs/${encodeURIComponent(n.ciphertext)}`,
    postedAt: n.createdDateTime ? new Date(n.createdDateTime) : new Date(),
    jobType: hMin || hMax ? 'HOURLY' : 'FIXED',
    budgetFixedCents: fixed ? toMinor(fixed) : undefined,
    hourlyMinCents: hMin ? toMinor(hMin) : undefined,
    hourlyMaxCents: hMax ? toMinor(hMax) : undefined,
    proposalsCount: n.totalApplicants,
    clientInfo: {
      country: n.client?.location?.country,
      paymentVerified: n.client?.verificationStatus === 'VERIFIED',
      totalSpentCents: num(n.client?.totalSpent?.rawValue) ? toMinor(num(n.client?.totalSpent?.rawValue)!) : 0,
      totalHires: hires,
      hireRatePercent: posted > 0 ? Math.min(100, Math.round((hires / posted) * 100)) : undefined,
      rating: typeof n.client?.totalFeedback === 'number' ? Math.min(5, n.client.totalFeedback) : undefined,
    },
  };
}

export async function fetchUpworkJobs(): Promise<JobIngestInput[]> {
  if (!env.UPWORK_ACCESS_TOKEN) return [];
  const res = await fetch('https://api.upwork.com/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env.UPWORK_ACCESS_TOKEN}` },
    body: JSON.stringify({ query: QUERY, variables: { filter: { searchExpression_eq: env.UPWORK_SEARCH_QUERY } } }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Upwork GraphQL HTTP ${res.status}`);
  const data = (await res.json()) as { data?: { marketplaceJobPostingsSearch?: { edges?: { node?: Node }[] } }; errors?: unknown[] };
  if (data.errors?.length) logger.warn({ count: data.errors.length }, 'Upwork GraphQL returned errors');
  return (data.data?.marketplaceJobPostingsSearch?.edges ?? [])
    .map((e) => (e.node ? mapUpworkNode(e.node) : null))
    .filter((j): j is JobIngestInput => j !== null);
}
