// MUI X Charts live ONLY in the Finance route chunk (imported solely by FinancePage).
import { memo, useMemo } from 'react';
import { Box, Stack, Typography } from '@mui/material';
import { BarChart } from '@mui/x-charts/BarChart';
import { PieChart } from '@mui/x-charts/PieChart';
import type { FinanceSummaryDTO } from '@fos/shared';
import { formatINRWhole, formatUSD } from '../../lib/format.ts';
import { EXPENSE_LABEL } from './labels.ts';
import { inrCompact, usdCompact, useChartPalette } from './chartColors.ts';

const monthLabel = (m: string) => {
  const [y, mo] = m.split('-');
  return new Date(Date.UTC(Number(y), Number(mo) - 1, 1)).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
};

/** Monthly gross billed (USD, left axis) vs net credited & expenses (INR, right axis). */
export const MonthlyChart = memo(function MonthlyChart({ data }: { data: FinanceSummaryDTO['monthly'] }) {
  const c = useChartPalette();
  const dataset = useMemo(
    () =>
      data.map((m) => ({
        month: monthLabel(m.month),
        grossUSD: m.grossCents / 100,
        netINR: m.netCreditedPaise / 100,
        expensesINR: m.expensesPaise / 100,
      })),
    [data],
  );
  return (
    <BarChart
      height={320}
      dataset={dataset}
      xAxis={[{ scaleType: 'band', dataKey: 'month', categoryGapRatio: 0.35, barGapRatio: 0.15 }]}
      yAxis={[
        { id: 'usd', position: 'left', valueFormatter: (v: number) => usdCompact(v), width: 56 },
        { id: 'inr', position: 'right', valueFormatter: (v: number) => inrCompact(v), width: 64 },
      ]}
      series={[
        { dataKey: 'grossUSD', label: 'Gross billed (USD)', yAxisId: 'usd', color: c.secondary, valueFormatter: (v) => (v == null ? '—' : formatUSD(Math.round(v * 100))) },
        { dataKey: 'netINR', label: 'Net credited (INR)', yAxisId: 'inr', color: c.primary, valueFormatter: (v) => (v == null ? '—' : formatINRWhole(Math.round(v * 100))) },
        { dataKey: 'expensesINR', label: 'Expenses (INR)', yAxisId: 'inr', color: c.warning, valueFormatter: (v) => (v == null ? '—' : formatINRWhole(Math.round(v * 100))) },
      ]}
      grid={{ horizontal: true }}
      borderRadius={6}
      margin={{ top: 16, right: 8, bottom: 8, left: 8 }}
      slotProps={{ legend: { position: { vertical: 'top', horizontal: 'center' } } }}
    />
  );
});

/** Expense mix as a donut with an accessible legend list beside it. */
export const ExpenseDonut = memo(function ExpenseDonut({ data }: { data: FinanceSummaryDTO['expenseByCategory'] }) {
  const c = useChartPalette();
  const rows = data.filter((d) => d.totalPaise > 0);
  const total = rows.reduce((s, r) => s + r.totalPaise, 0);
  if (!rows.length) {
    return (
      <Box sx={{ height: 260, display: 'grid', placeItems: 'center' }}>
        <Typography variant="body2" color="text.secondary">
          No expenses logged this year
        </Typography>
      </Box>
    );
  }
  return (
    <Stack direction={{ xs: 'column', sm: 'row', lg: 'column', xl: 'row' }} spacing={2} sx={{ alignItems: 'center' }}>
      <Box sx={{ position: 'relative', width: 220, height: 220, flexShrink: 0 }}>
        <PieChart
          width={220}
          height={220}
          hideLegend
          margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
          series={[
            {
              data: rows.map((r, i) => ({ id: r.category, value: r.totalPaise / 100, label: EXPENSE_LABEL[r.category], color: c.categorical[i % c.categorical.length] })),
              innerRadius: 68,
              outerRadius: 104,
              paddingAngle: 2,
              cornerRadius: 5,
              valueFormatter: (v) => formatINRWhole(Math.round(v.value * 100)),
              highlightScope: { fade: 'global', highlight: 'item' },
            },
          ]}
        />
        <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none', textAlign: 'center' }}>
          <Box>
            <Typography variant="caption" color="text.secondary">
              Total
            </Typography>
            <Typography className="tnum" sx={{ fontWeight: 800 }}>
              {formatINRWhole(total)}
            </Typography>
          </Box>
        </Box>
      </Box>
      <Stack component="ul" spacing={1} sx={{ listStyle: 'none', p: 0, m: 0, flex: 1, width: '100%' }}>
        {rows.map((r, i) => (
          <Stack component="li" key={r.category} direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
            <Box sx={{ width: 10, height: 10, borderRadius: 1, bgcolor: c.categorical[i % c.categorical.length], flexShrink: 0 }} />
            <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>
              {EXPENSE_LABEL[r.category]}
            </Typography>
            <Typography variant="body2" className="tnum" sx={{ fontWeight: 650 }}>
              {formatINRWhole(r.totalPaise)}
            </Typography>
            <Typography variant="caption" color="text.secondary" className="tnum" sx={{ width: 40, textAlign: 'right' }}>
              {total ? Math.round((r.totalPaise / total) * 100) : 0}%
            </Typography>
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
});

/**
 * Money waterfall (INR): gross billed → fees → FX loss → awaiting payment → credited → expenses → net.
 * Rendered as a horizontal stacked bar with an invisible "offset" series (classic waterfall technique).
 */
export const MoneyWaterfall = memo(function MoneyWaterfall({ s }: { s: FinanceSummaryDTO }) {
  const c = useChartPalette();
  const steps = useMemo(() => {
    const gross = s.grossBilledRefPaise / 100;
    const fees = s.feesPaise / 100;
    const fx = Math.max(0, s.fxLossPaise / 100);
    const credited = s.netCreditedPaise / 100;
    const awaiting = Math.max(0, gross - fees - fx - credited);
    const expenses = s.expensesPaise / 100;
    const net = s.netProfitPaise / 100;
    // [label, offset, value, color, signed value for tooltip]
    const rows: { label: string; offset: number; value: number; color: string; signed: number }[] = [];
    rows.push({ label: 'Gross billed', offset: 0, value: gross, color: c.secondary, signed: gross });
    let level = gross;
    const down = (label: string, amount: number, color: string) => {
      level -= amount;
      rows.push({ label, offset: Math.max(0, level), value: amount, color, signed: -amount });
    };
    down('Platform & gateway fees', fees, c.error);
    down('FX spread loss', fx, c.warning);
    if (awaiting > 0.5) down('Awaiting payment', awaiting, c.muted);
    rows.push({ label: 'Credited to bank', offset: 0, value: credited, color: c.info, signed: credited });
    // If expenses exceed credited income the bar is clipped at zero; the tooltip still shows the true amount.
    rows.push({ label: 'Expenses', offset: Math.max(0, credited - expenses), value: Math.min(expenses, Math.max(0, credited)), color: c.warning, signed: -expenses });
    // A negative net is drawn below zero (stacking keeps negative values on their own side).
    rows.push({ label: 'Net take-home', offset: 0, value: net, color: net >= 0 ? c.success : c.error, signed: net });
    return rows;
  }, [s, c]);

  return (
    <BarChart
      height={300}
      layout="horizontal"
      dataset={steps.map((r) => ({ ...r }))}
      yAxis={[{ scaleType: 'band', dataKey: 'label', width: 150, categoryGapRatio: 0.35 }]}
      xAxis={[{ valueFormatter: (v: number) => inrCompact(v) }]}
      series={[
        { dataKey: 'offset', stack: 'w', color: 'transparent', valueFormatter: () => null, label: undefined },
        {
          dataKey: 'value',
          stack: 'w',
          label: 'Amount (INR)',
          colorGetter: ({ dataIndex }) => steps[dataIndex]?.color ?? c.primary,
          valueFormatter: (_v, { dataIndex }) => {
            const signed = steps[dataIndex]?.signed ?? 0;
            return `${signed < 0 ? '−' : ''}${formatINRWhole(Math.round(Math.abs(signed) * 100))}`;
          },
        },
      ]}
      grid={{ vertical: true }}
      borderRadius={6}
      hideLegend
      margin={{ top: 8, right: 16, bottom: 8, left: 8 }}
    />
  );
});
