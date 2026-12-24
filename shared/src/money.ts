// All money is stored and transported as INTEGER minor units:
//   USD → cents (1 USD = 100 cents), INR → paise (1 INR = 100 paise).
// Floats are only used for FX rates (e.g. 93.3) and are converted back to integers
// with a single Math.round at the boundary, so ledgers never accumulate float drift.

export type Cents = number;
export type Paise = number;

export const toMinor = (major: number): number => Math.round(major * 100);
export const fromMinor = (minor: number): number => minor / 100;

/** USD cents × (INR per USD) → INR paise. (1 cent × rate INR/USD = rate paise) */
export const centsToPaise = (cents: Cents, inrPerUsd: number): Paise => Math.round(cents * inrPerUsd);
/** INR paise ÷ (INR per USD) → USD cents. */
export const paiseToCents = (paise: Paise, inrPerUsd: number): Cents =>
  inrPerUsd > 0 ? Math.round(paise / inrPerUsd) : 0;

/** Percentage of a minor-unit amount, rounded to the nearest minor unit. */
export const percentOf = (minor: number, percent: number): number => Math.round((minor * percent) / 100);

const usdFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const usdCompactFmt = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 1,
});
// en-IN gives lakh/crore grouping: ₹1,11,540.00
const inrFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const inrWholeFmt = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export const formatUSD = (cents: Cents): string => usdFmt.format(cents / 100);
export const formatUSDCompact = (cents: Cents): string => usdCompactFmt.format(cents / 100);
export const formatINR = (paise: Paise): string => inrFmt.format(paise / 100);
export const formatINRWhole = (paise: Paise): string => inrWholeFmt.format(paise / 100);

/** Indian financial year (April → March). Returns the start year, e.g. 2026 for FY 2026-27. */
export function indianFiscalYearStart(date: Date): number {
  const y = date.getUTCFullYear();
  return date.getUTCMonth() >= 3 ? y : y - 1;
}

export function fiscalYearRange(startYear: number): { from: Date; to: Date } {
  return {
    from: new Date(Date.UTC(startYear, 3, 1)),
    to: new Date(Date.UTC(startYear + 1, 3, 1)),
  };
}
