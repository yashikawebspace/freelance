import { centsToPaise, percentOf, type Cents, type Paise } from './money.ts';

export interface LineItemInput {
  description: string;
  sacCode?: string;
  /** Quantity or hours. Up to 2 decimals (e.g. 7.5 hrs). */
  quantity: number;
  unitPriceCents: Cents;
}

export interface ComputedLineItem extends LineItemInput {
  sacCode: string;
  totalCents: Cents;
}

export interface InvoiceTotals {
  lineItems: ComputedLineItem[];
  subtotalCents: Cents;
  discountCents: Cents;
  taxPercent: number;
  taxCents: Cents;
  grossTotalCents: Cents;
}

/**
 * Authoritative invoice math. The server ALWAYS recomputes totals with this
 * (client-sent totals are never trusted); the client uses it for live preview.
 */
export function computeInvoiceTotals(
  items: LineItemInput[],
  discountCents = 0,
  taxPercent = 0,
  defaultSac = '998314',
): InvoiceTotals {
  const lineItems = items.map((li) => ({
    ...li,
    sacCode: li.sacCode || defaultSac,
    totalCents: Math.round(li.quantity * li.unitPriceCents),
  }));
  const subtotalCents = lineItems.reduce((s, li) => s + li.totalCents, 0);
  const discount = Math.min(Math.max(0, discountCents), subtotalCents);
  const taxable = subtotalCents - discount;
  const taxCents = percentOf(taxable, taxPercent);
  return {
    lineItems,
    subtotalCents,
    discountCents: discount,
    taxPercent,
    taxCents,
    grossTotalCents: taxable + taxCents,
  };
}

export interface ReconciliationInput {
  grossTotalCents: Cents;
  platformServiceFeeCents: Cents;
  paymentGatewayFeeCents: Cents;
  /** Mid-market reference rate (INR per USD) captured at invoice issue. */
  fxRateReferenceINR: number;
  /** INR that actually hit the bank account. */
  finalCreditedPaise: Paise;
}

export interface ReconciliationResult {
  netDisbursedCents: Cents;
  /** Value of disbursed USD at the mid-market reference rate. */
  referenceValuePaise: Paise;
  /** Effective rate the bank / platform actually paid. */
  fxRateRealizedBankINR: number;
  /** Hidden FX conversion loss (reference value − credited). Can be negative (gain). */
  fxLossSpreadPaise: Paise;
}

/** Blueprint §4.4 #2 — True Net Realized Revenue (USD → INR reconciliation). */
export function reconcilePayment(input: ReconciliationInput): ReconciliationResult {
  const netDisbursedCents = Math.max(
    0,
    input.grossTotalCents - input.platformServiceFeeCents - input.paymentGatewayFeeCents,
  );
  const referenceValuePaise = centsToPaise(netDisbursedCents, input.fxRateReferenceINR);
  const fxRateRealizedBankINR =
    netDisbursedCents > 0 ? Math.round((input.finalCreditedPaise / netDisbursedCents) * 10_000) / 10_000 : 0;
  return {
    netDisbursedCents,
    referenceValuePaise,
    fxRateRealizedBankINR,
    fxLossSpreadPaise: referenceValuePaise - input.finalCreditedPaise,
  };
}

/** Cost of a bid in Connects, using the wallet's weighted average INR cost (incl. GST). */
export function computeBidCost(
  totalConnects: number,
  avgCostPerConnectPaise: Paise,
  inrPerUsd: number,
): { totalBidCostPaise: Paise; totalBidCostCents: Cents } {
  const totalBidCostPaise = Math.round(totalConnects * avgCostPerConnectPaise);
  return {
    totalBidCostPaise,
    totalBidCostCents: inrPerUsd > 0 ? Math.round(totalBidCostPaise / inrPerUsd) : 0,
  };
}

/** Fallback per-connect cost when the wallet has no purchase history: $0.15 + 18% GST. */
export function defaultConnectCostPaise(costPerConnectCents: Cents, gstPercent: number, inrPerUsd: number): Paise {
  const base = centsToPaise(costPerConnectCents, inrPerUsd);
  return base + percentOf(base, gstPercent);
}

export const safeRate = (num: number, den: number): number => (den > 0 ? Math.round((num / den) * 1000) / 10 : 0);
