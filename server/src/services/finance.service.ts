// P&L engine (blueprint §4.4): all heavy lifting happens in MongoDB aggregation
// pipelines over indexed fields; results are cached per user and invalidated on writes.
import type { Types } from 'mongoose';
import {
  EXPENSE_CATEGORIES,
  fiscalYearRange,
  indianFiscalYearStart,
  paiseToCents,
  percentOf,
  type ExpenseCategory,
  type FinanceSummaryDTO,
  type PaymentChannel,
} from '@fos/shared';
import { cached } from '../lib/cache.ts';
import { Expense } from '../models/Expense.ts';
import { Invoice } from '../models/Invoice.ts';
import { getUsdInr } from './fx.service.ts';
import { getSettingsDoc } from './settings.service.ts';

const monthKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

export async function financeSummary(ownerId: Types.ObjectId, fyInput?: number): Promise<FinanceSummaryDTO> {
  const fy = fyInput ?? indianFiscalYearStart(new Date());
  return cached(String(ownerId), `finance:${fy}`, 120, async () => {
    const { from, to } = fiscalYearRange(fy);
    const [rate, settings] = await Promise.all([getUsdInr(), getSettingsDoc(ownerId)]);
    const taxReservePercent = settings.taxReservePercent ?? 12;

    const [billed, paid, pipeline, expenses, recon] = await Promise.all([
      Invoice.aggregate<{ _id: string; gross: number; grossRef: number }>([
        { $match: { ownerId, invoiceType: 'FINAL_EXPORT_INVOICE', status: { $ne: 'VOID' }, issueDate: { $gte: from, $lt: to } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$issueDate' } },
            gross: { $sum: '$grossTotalCents' },
            grossRef: { $sum: { $round: [{ $multiply: ['$grossTotalCents', '$fxRateReferenceINR'] }, 0] } },
          },
        },
      ]),
      Invoice.aggregate<{ _id: string; platform: number; gateway: number; feesPaise: number; fxLoss: number; credited: number }>([
        { $match: { ownerId, invoiceType: 'FINAL_EXPORT_INVOICE', status: 'PAID', paidDate: { $gte: from, $lt: to } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$paidDate' } },
            platform: { $sum: '$platformServiceFeeCents' },
            gateway: { $sum: '$paymentGatewayFeeCents' },
            feesPaise: {
              $sum: {
                $round: [{ $multiply: [{ $add: ['$platformServiceFeeCents', '$paymentGatewayFeeCents'] }, '$fxRateReferenceINR'] }, 0],
              },
            },
            fxLoss: { $sum: { $ifNull: ['$fxLossSpreadPaise', 0] } },
            credited: { $sum: { $ifNull: ['$finalCreditedPaise', 0] } },
          },
        },
      ]),
      Invoice.aggregate<{ total: number }>([
        { $match: { ownerId, invoiceType: 'PROFORMA', status: { $in: ['DRAFT', 'SENT', 'PARTIALLY_PAID', 'OVERDUE'] } } },
        { $group: { _id: null, total: { $sum: '$grossTotalCents' } } },
      ]),
      Expense.aggregate<{ _id: { m: string; c: ExpenseCategory }; paise: number; cents: number }>([
        { $match: { ownerId, date: { $gte: from, $lt: to } } },
        {
          $group: {
            _id: { m: { $dateToString: { format: '%Y-%m', date: '$date' } }, c: '$category' },
            paise: { $sum: '$totalAmountPaise' },
            cents: { $sum: '$totalAmountCents' },
          },
        },
      ]),
      Invoice.find(
        { ownerId, invoiceType: 'FINAL_EXPORT_INVOICE', status: 'PAID', paidDate: { $gte: from, $lt: to } },
        { invoiceNumber: 1, channel: 1, grossTotalCents: 1, platformServiceFeeCents: 1, paymentGatewayFeeCents: 1, fxLossSpreadPaise: 1, finalCreditedPaise: 1, paidDate: 1 },
      )
        .sort({ paidDate: -1 })
        .limit(12)
        .lean(),
    ]);

    const sum = <T>(rows: T[], f: (r: T) => number) => rows.reduce((s, r) => s + f(r), 0);
    const grossBilledCents = sum(billed, (r) => r.gross);
    const grossBilledRefPaise = sum(billed, (r) => r.grossRef);
    const platformFeesCents = sum(paid, (r) => r.platform);
    const gatewayFeesCents = sum(paid, (r) => r.gateway);
    const feesPaise = sum(paid, (r) => r.feesPaise);
    const fxLossPaise = sum(paid, (r) => r.fxLoss);
    const netCreditedPaise = sum(paid, (r) => r.credited);
    const expensesPaise = sum(expenses, (r) => r.paise);
    const expensesCents = sum(expenses, (r) => r.cents);
    const connectsSpendPaise = sum(
      expenses.filter((r) => r._id.c === 'PLATFORM_CONNECTS_PURCHASE'),
      (r) => r.paise,
    );
    const netProfitPaise = netCreditedPaise - expensesPaise;

    // Section 44ADA: 50% of gross receipts deemed profit. Gross receipts ≈ INR credited + fees deducted at source.
    const grossReceiptsPaise = netCreditedPaise + feesPaise;

    const months: string[] = [];
    for (let i = 0; i < 12; i++) months.push(monthKey(new Date(Date.UTC(fy, 3 + i, 1))));
    const byMonth = <T extends { _id: string }>(rows: T[]) => new Map(rows.map((r) => [r._id, r]));
    const billedM = byMonth(billed);
    const paidM = byMonth(paid);
    const expM = new Map<string, number>();
    const expC = new Map<ExpenseCategory, number>();
    for (const r of expenses) {
      expM.set(r._id.m, (expM.get(r._id.m) ?? 0) + r.paise);
      expC.set(r._id.c, (expC.get(r._id.c) ?? 0) + r.paise);
    }

    return {
      fiscalYear: fy,
      fiscalYearLabel: `FY ${fy}-${String((fy + 1) % 100).padStart(2, '0')}`,
      grossBilledCents,
      grossBilledRefPaise,
      platformFeesCents,
      gatewayFeesCents,
      feesPaise,
      fxLossPaise,
      expensesPaise,
      expensesCents,
      connectsSpendPaise,
      netCreditedPaise,
      netProfitPaise,
      netProfitCents: paiseToCents(netProfitPaise, rate),
      presumptiveIncomePaise: Math.round(grossReceiptsPaise / 2),
      taxReservePaise: percentOf(netCreditedPaise, taxReservePercent),
      taxReservePercent,
      pipelineCents: pipeline[0]?.total ?? 0,
      effectiveRate: grossBilledRefPaise > 0 ? Math.round((netProfitPaise / grossBilledRefPaise) * 1000) / 10 : 0,
      monthly: months.map((m) => ({
        month: m,
        grossCents: billedM.get(m)?.gross ?? 0,
        netCreditedPaise: paidM.get(m)?.credited ?? 0,
        expensesPaise: expM.get(m) ?? 0,
      })),
      expenseByCategory: EXPENSE_CATEGORIES.map((category) => ({ category, totalPaise: expC.get(category) ?? 0 })).filter(
        (r) => r.totalPaise > 0,
      ),
      reconciliations: recon.map((i) => ({
        invoiceId: String(i._id),
        invoiceNumber: i.invoiceNumber,
        channel: i.channel as PaymentChannel,
        grossCents: i.grossTotalCents,
        feesCents: (i.platformServiceFeeCents ?? 0) + (i.paymentGatewayFeeCents ?? 0),
        fxLossPaise: i.fxLossSpreadPaise ?? 0,
        creditedPaise: i.finalCreditedPaise ?? 0,
        paidDate: (i.paidDate ?? new Date()).toISOString(),
      })),
    };
  });
}

/** Neutralises spreadsheet formula injection (=, +, -, @, tab, CR) and quotes every cell. */
export function csvCell(value: unknown): string {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

const major = (minor: number | null | undefined) => ((minor ?? 0) / 100).toFixed(2);

export async function exportCsv(ownerId: Types.ObjectId, fyInput?: number): Promise<{ filename: string; body: string }> {
  const fy = fyInput ?? indianFiscalYearStart(new Date());
  const { from, to } = fiscalYearRange(fy);
  const [invoices, expenses] = await Promise.all([
    Invoice.find({ ownerId, invoiceType: 'FINAL_EXPORT_INVOICE', status: { $ne: 'VOID' }, issueDate: { $gte: from, $lt: to } })
      .sort({ issueDate: 1 })
      .lean(),
    Expense.find({ ownerId, date: { $gte: from, $lt: to } }).sort({ date: 1 }).lean(),
  ]);
  const rows: unknown[][] = [
    ['Section', 'Date', 'Document', 'Party / Title', 'Country / Category', 'SAC', 'Gross USD', 'Platform fee USD', 'Gateway fee USD', 'FX ref INR/USD', 'Bank rate INR/USD', 'FX loss INR', 'Credited INR', 'GST paid INR', 'Total INR', 'Status'],
  ];
  for (const i of invoices) {
    rows.push([
      'EXPORT INVOICE', i.issueDate.toISOString().slice(0, 10), i.invoiceNumber, i.client?.name ?? '', i.client?.country ?? '',
      i.exporterDetails?.sacCode ?? '998314', major(i.grossTotalCents), major(i.platformServiceFeeCents), major(i.paymentGatewayFeeCents),
      i.fxRateReferenceINR, i.fxRateRealizedBankINR ?? '', major(i.fxLossSpreadPaise), major(i.finalCreditedPaise), '', '', i.status,
    ]);
  }
  for (const e of expenses) {
    rows.push([
      'EXPENSE', e.date.toISOString().slice(0, 10), '', e.title, e.category, '', e.currency === 'USD' ? major(e.amountMinor) : '',
      '', '', e.exchangeRateUsed, '', '', '', major(e.gstPaidPaise), major(e.totalAmountPaise), e.isTaxDeductible ? 'DEDUCTIBLE' : 'NON-DEDUCTIBLE',
    ]);
  }
  return {
    filename: `freelanceos-FY${fy}-${String((fy + 1) % 100).padStart(2, '0')}.csv`,
    body: '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n'),
  };
}
