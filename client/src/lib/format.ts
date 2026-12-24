import { formatUSD } from '@fos/shared';
export { formatUSD, formatINR, formatINRWhole, formatUSDCompact, fromMinor, toMinor } from '@fos/shared';

const numFmt = new Intl.NumberFormat('en-US');
export const formatNumber = (n: number): string => numFmt.format(n);
export const formatPct = (n: number, digits = 1): string => `${n.toFixed(digits)}%`;

/** "42s ago", "3m ago", "5h ago", "2d ago". `now` comes from the shared ticker. */
export function relativeTime(iso: string | undefined, now: number): string {
  if (!iso) return '—';
  const diff = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86_400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86_400)}d ago`;
}

/** 138 → "2m 18s" */
export function formatDuration(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return '—';
  const s = Math.round(seconds);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const shortDateFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short' });
export const formatDate = (iso?: string): string => (iso ? dateFmt.format(new Date(iso)) : '—');
export const formatShortDate = (iso?: string): string => (iso ? shortDateFmt.format(new Date(iso)) : '—');
/** ISO / Date → yyyy-mm-dd for <input type="date"> */
export const toDateInput = (iso?: string | Date): string => {
  if (!iso) return '';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
};
export const addDays = (days: number): string => toDateInput(new Date(Date.now() + days * 86_400_000));

const trimZeros = (s: string) => s.replace(/\.00$/, '');

export function budgetLabel(j: {
  jobType: 'HOURLY' | 'FIXED';
  budgetFixedCents?: number;
  hourlyMinCents?: number;
  hourlyMaxCents?: number;
}): string {
  if (j.jobType === 'FIXED') return j.budgetFixedCents ? `${trimZeros(formatUSD(j.budgetFixedCents))} Fixed` : 'Fixed';
  const lo = j.hourlyMinCents ? trimZeros(formatUSD(j.hourlyMinCents)) : '';
  const hi = j.hourlyMaxCents ? trimZeros(formatUSD(j.hourlyMaxCents)) : '';
  return lo && hi ? `${lo}–${hi}/hr` : lo || hi ? `${lo || hi}/hr` : 'Hourly';
}

export const usdShort = (cents: number): string => trimZeros(formatUSD(cents));

/** Only render links that are http(s) — defends against javascript:/data: URLs. */
export const isSafeHttpUrl = (u: string | undefined | null): u is string => !!u && /^https?:\/\//i.test(u);

export const humanize = (s: string): string => s.replace(/_/g, ' ');

export const wordCount = (s: string): number => (s.trim() ? s.trim().split(/\s+/).length : 0);

/** Parse a major-unit money input ("1,320.50") → number or NaN. */
export const parseMoney = (s: string): number => {
  const n = Number(String(s).replace(/[,\s₹$]/g, ''));
  return Number.isFinite(n) ? n : Number.NaN;
};
