// Rule-based hard filter (blueprint Workflow 1) — zero AI cost, runs before any LLM call.
import type { JobIngestInput, SettingsDTO } from '@fos/shared';

export interface FilterResult {
  pass: boolean;
  reasons: string[];
  flags: string[];
}

export function hardFilter(job: JobIngestInput, f: SettingsDTO['filters'], now = Date.now()): FilterResult {
  const reasons: string[] = [];
  const flags: string[] = [];
  const ci = job.clientInfo ?? {};
  const ageMin = job.postedAt ? (now - job.postedAt.getTime()) / 60_000 : 0;

  if (ci.country && f.blockedCountries.some((c) => c.toLowerCase() === ci.country!.toLowerCase()))
    reasons.push(`Blocked country: ${ci.country}`);
  if (job.jobType === 'FIXED' && job.budgetFixedCents !== undefined && job.budgetFixedCents < f.minFixedBudgetCents)
    reasons.push('Fixed budget below minimum');
  if (job.jobType === 'HOURLY' && job.hourlyMaxCents !== undefined && job.hourlyMaxCents < f.minHourlyRateCents)
    reasons.push('Hourly max below minimum');
  if (f.requirePaymentVerified && ci.paymentVerified === false) reasons.push('Payment not verified');
  if (ci.hireRatePercent !== undefined && (ci.totalHires ?? 0) > 0 && ci.hireRatePercent < f.minHireRatePercent)
    reasons.push('Hire rate below minimum');
  if ((job.proposalsCount ?? 0) > f.maxProposals && ageMin > f.freshJobMinutes) reasons.push('Too many proposals');

  if ((ci.totalSpentCents ?? 0) === 0 && ci.paymentVerified) flags.push('NEW_CLIENT_OPPORTUNITY');
  if (ageMin <= 5) flags.push('FRESH');
  if ((ci.totalSpentCents ?? 0) >= 5_000_000) flags.push('HIGH_SPENDER');

  return { pass: reasons.length === 0, reasons, flags };
}
