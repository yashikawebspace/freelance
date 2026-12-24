import { useCallback, useEffect, useMemo, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import { Alert, Box, Button, Card, CardContent, Chip, Divider, Grid, MenuItem, Skeleton, Stack, TextField, Typography } from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import FileDownloadRounded from '@mui/icons-material/FileDownloadRounded';
import TokenRounded from '@mui/icons-material/TokenRounded';
import RequestQuoteRounded from '@mui/icons-material/RequestQuoteRounded';
import PercentRounded from '@mui/icons-material/PercentRounded';
import CurrencyExchangeRounded from '@mui/icons-material/CurrencyExchangeRounded';
import ShoppingBagRounded from '@mui/icons-material/ShoppingBagRounded';
import HourglassTopRounded from '@mui/icons-material/HourglassTopRounded';
import AccountBalanceRounded from '@mui/icons-material/AccountBalanceRounded';
import SavingsRounded from '@mui/icons-material/SavingsRounded';
import { EXPENSE_CATEGORIES, indianFiscalYearStart, type ExpenseCategory, type ExpenseDTO, type FinanceSummaryDTO } from '@fos/shared';
import { expensesInfinite, financeQuery, flatPages } from '../api/queries.ts';
import { useApiMutation } from '../api/mutations.ts';
import { api, downloadFile, errorMessage } from '../lib/api.ts';
import { formatINRWhole, formatUSD } from '../lib/format.ts';
import { EmptyState, LoadMore, PageHeader, SectionCard, StatCard } from '../components/kit/layout.tsx';
import { ConfirmDialog } from '../components/kit/dialogs.tsx';
import { SkeletonStatRow, SkeletonTable } from '../components/kit/feedback.tsx';
import { toast } from '../components/kit/toast.tsx';
import { ExpenseDonut, MoneyWaterfall, MonthlyChart } from '../components/finance/FinanceCharts.tsx';
import { ExpenseModal } from '../components/finance/ExpenseModal.tsx';
import { ExpensesGrid } from '../components/finance/ExpensesGrid.tsx';
import { ReconciliationTable } from '../components/finance/ReconciliationTable.tsx';
import { EXPENSE_LABEL } from '../components/finance/labels.ts';

const fyLabel = (y: number) => `FY ${y}-${String((y + 1) % 100).padStart(2, '0')}`;

/** Indian advance-tax instalments (cumulative % of annual liability). */
const ADVANCE_TAX = [
  { m: 5, d: 15, label: '15 Jun', pct: 15 },
  { m: 8, d: 15, label: '15 Sep', pct: 45 },
  { m: 11, d: 15, label: '15 Dec', pct: 75 },
  { m: 2, d: 15, label: '15 Mar', pct: 100 },
];

function nextAdvanceTax(fy: number, now = new Date()): number {
  const dates = ADVANCE_TAX.map((a) => new Date(a.m === 2 ? fy + 1 : fy, a.m, a.d, 23, 59));
  const i = dates.findIndex((d) => d.getTime() >= now.getTime());
  return i;
}

function NetHero({ s }: { s: FinanceSummaryDTO }) {
  const positive = s.netProfitPaise >= 0;
  return (
    <Card
      sx={(t) => ({
        height: '100%',
        color: '#fff',
        border: 'none',
        background: positive
          ? `linear-gradient(140deg, ${t.vars.palette.primary.dark} 0%, ${t.vars.palette.primary.main} 55%, ${t.vars.palette.secondary.main} 130%)`
          : `linear-gradient(140deg, ${t.vars.palette.error.dark} 0%, ${t.vars.palette.error.main} 100%)`,
      })}
    >
      <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', opacity: 0.9 }}>
          <SavingsRounded fontSize="small" />
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            True net take-home · {s.fiscalYearLabel}
          </Typography>
        </Stack>
        <Typography className="tnum" sx={{ fontSize: { xs: '2rem', md: '2.4rem' }, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.1 }}>
          {formatINRWhole(s.netProfitPaise)}
        </Typography>
        <Typography variant="body2" className="tnum" sx={{ opacity: 0.85 }}>
          ≈ {formatUSD(s.netProfitCents)} after fees, FX loss and every expense
        </Typography>
        <Box sx={{ flex: 1 }} />
        <Divider sx={{ borderColor: 'rgba(255,255,255,0.25)' }} />
        <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
          <Box>
            <Typography variant="caption" sx={{ opacity: 0.8 }}>
              Credited to bank
            </Typography>
            <Typography className="tnum" sx={{ fontWeight: 750 }}>
              {formatINRWhole(s.netCreditedPaise)}
            </Typography>
          </Box>
          <Box sx={{ textAlign: 'right' }}>
            <Typography variant="caption" sx={{ opacity: 0.8 }}>
              Net margin
            </Typography>
            <Typography className="tnum" sx={{ fontWeight: 750 }}>
              {s.grossBilledRefPaise > 0 ? `${s.effectiveRate.toFixed(1)}%` : '—'}
            </Typography>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}

function TaxReserveCard({ s }: { s: FinanceSummaryDTO }) {
  const next = nextAdvanceTax(s.fiscalYear);
  return (
    <StatCard
      color="warning"
      icon={<AccountBalanceRounded />}
      label={`Tax reserve (${s.taxReservePercent}% · Sec 44ADA)`}
      value={formatINRWhole(s.taxReservePaise)}
      hint={
        <Stack spacing={1}>
          <span>
            Presumptive income (50% of receipts): <b className="tnum">{formatINRWhole(s.presumptiveIncomePaise)}</b>
          </span>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }} aria-label="Advance tax instalments">
            {ADVANCE_TAX.map((a, i) => (
              <Chip
                key={a.label}
                size="small"
                label={`${a.label} · ${a.pct}%`}
                color={i === next ? 'warning' : 'default'}
                variant={i === next ? 'filled' : 'outlined'}
                title={i === next ? 'Next advance-tax instalment' : undefined}
              />
            ))}
          </Stack>
        </Stack>
      }
    />
  );
}

export default function FinancePage() {
  const [params, setParams] = useSearchParams();
  const currentFy = indianFiscalYearStart(new Date());
  const [fy, setFy] = useState(currentFy);
  const [category, setCategory] = useState<ExpenseCategory | ''>('');
  const addParam = params.get('addExpense');
  const [addOpen, setAddOpen] = useState(false);
  const [modalCategory, setModalCategory] = useState<ExpenseCategory>('AI_AND_SAAS_TOOLS');
  const [toDelete, setToDelete] = useState<ExpenseDTO | null>(null);
  const [exporting, setExporting] = useState(false);

  // Deep link: /finance?addExpense=1|connects opens the dialog once, then cleans the URL.
  useEffect(() => {
    if (!addParam) return;
    setModalCategory(addParam === 'connects' ? 'PLATFORM_CONNECTS_PURCHASE' : 'AI_AND_SAAS_TOOLS');
    setAddOpen(true);
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        n.delete('addExpense');
        return n;
      },
      { replace: true },
    );
  }, [addParam, setParams]);

  const fin = useQuery(financeQuery(fy === currentFy ? undefined : fy));
  const expFilters = useMemo(() => ({ category: category || undefined }), [category]);
  const exp = useInfiniteQuery(expensesInfinite(expFilters));
  const expenses = useMemo(() => flatPages(exp.data), [exp.data]);

  const del = useApiMutation((id: string) => api.del(`/expenses/${id}`), {
    entity: ['expense', 'wallet'],
    success: 'Expense deleted',
    onSuccess: () => setToDelete(null),
  });

  const openAdd = (c: ExpenseCategory) => {
    setModalCategory(c);
    setAddOpen(true);
  };
  const onDelete = useCallback((e: ExpenseDTO) => setToDelete(e), []);

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadFile('/finance/export.csv', { fy }, `freelanceos-FY${fy}-${String((fy + 1) % 100).padStart(2, '0')}.csv`);
      toast.success('CSV downloaded', { description: `${fyLabel(fy)} invoices & expenses, ready for your CA` });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  const s = fin.data;
  const fyOptions = Array.from({ length: 4 }, (_, i) => currentFy - i);

  return (
    <Box>
      <PageHeader
        eyebrow="Money"
        title="Finance & P&L"
        subtitle="Follow every dollar from invoice to bank: platform fees, hidden FX spread, expenses and what you actually keep."
        actions={
          <>
            <TextField
              select
              size="small"
              value={fy}
              onChange={(e) => setFy(Number(e.target.value))}
              sx={{ width: 140 }}
              slotProps={{ htmlInput: { 'aria-label': 'Financial year' } }}
            >
              {fyOptions.map((y) => (
                <MenuItem key={y} value={y}>
                  {fyLabel(y)}
                </MenuItem>
              ))}
            </TextField>
            <Button variant="outlined" color="inherit" startIcon={<FileDownloadRounded />} loading={exporting} onClick={() => void exportCsv()}>
              CA export (CSV)
            </Button>
            <Button variant="outlined" color="warning" startIcon={<TokenRounded />} onClick={() => openAdd('PLATFORM_CONNECTS_PURCHASE')}>
              Top up Connects
            </Button>
            <Button variant="contained" startIcon={<AddRounded />} onClick={() => openAdd('AI_AND_SAAS_TOOLS')}>
              Log expense
            </Button>
          </>
        }
      />

      {fin.isPending ? (
        <>
          <Grid container spacing={2.5} sx={{ mb: 3 }}>
            <Grid size={{ xs: 12, lg: 4 }}>
              <Skeleton variant="rounded" height={300} />
            </Grid>
            <Grid size={{ xs: 12, lg: 8 }}>
              <Skeleton variant="rounded" height={300} />
            </Grid>
          </Grid>
          <SkeletonStatRow count={3} />
          <SkeletonStatRow count={3} />
        </>
      ) : fin.isError || !s ? (
        <Alert
          severity="error"
          sx={{ mb: 3 }}
          action={
            <Button color="inherit" size="small" onClick={() => void fin.refetch()}>
              Retry
            </Button>
          }
        >
          Could not load your P&L — {errorMessage(fin.error)}
        </Alert>
      ) : (
        <Stack spacing={3} sx={{ mb: 3 }}>
          <Grid container spacing={2.5}>
            <Grid size={{ xs: 12, lg: 4 }}>
              <NetHero s={s} />
            </Grid>
            <Grid size={{ xs: 12, lg: 8 }}>
              <SectionCard title="Where the money went" subtitle="Gross billed at the reference rate, step by step to what you keep (INR)">
                {s.grossBilledRefPaise === 0 && s.expensesPaise === 0 ? (
                  <EmptyState title="Nothing to show yet" body="Issue a final export invoice or log an expense to see your money flow." />
                ) : (
                  <MoneyWaterfall s={s} />
                )}
              </SectionCard>
            </Grid>
          </Grid>

          <Grid container spacing={2.5}>
            <Grid size={{ xs: 12, sm: 6, lg: 4 }}>
              <StatCard
                color="secondary"
                icon={<RequestQuoteRounded />}
                label="Gross billed"
                value={formatUSD(s.grossBilledCents)}
                hint={<span className="tnum">{formatINRWhole(s.grossBilledRefPaise)} at the reference rate</span>}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 4 }}>
              <StatCard
                color="error"
                icon={<PercentRounded />}
                label="Platform & gateway fees"
                value={`−${formatUSD(s.platformFeesCents + s.gatewayFeesCents)}`}
                hint={
                  <span className="tnum">
                    Platform {formatUSD(s.platformFeesCents)} · gateway {formatUSD(s.gatewayFeesCents)} · −{formatINRWhole(s.feesPaise)}
                  </span>
                }
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 4 }}>
              <StatCard
                color="warning"
                icon={<CurrencyExchangeRounded />}
                label="Hidden FX spread"
                value={`${s.fxLossPaise > 0 ? '−' : ''}${formatINRWhole(Math.abs(s.fxLossPaise))}`}
                hint="Mid-market reference rate vs. the rate your bank actually paid"
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 4 }}>
              <StatCard
                color="info"
                icon={<ShoppingBagRounded />}
                label="Expenses"
                value={`−${formatINRWhole(s.expensesPaise)}`}
                hint={
                  <span className="tnum">
                    ≈ {formatUSD(s.expensesCents)} · Connects purchases {formatINRWhole(s.connectsSpendPaise)}
                  </span>
                }
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 4 }}>
              <StatCard
                color="primary"
                icon={<HourglassTopRounded />}
                label="Pipeline (unpaid proformas)"
                value={formatUSD(s.pipelineCents)}
                hint="Not counted as revenue until converted and paid"
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 4 }}>
              <TaxReserveCard s={s} />
            </Grid>
          </Grid>

          <Grid container spacing={2.5}>
            <Grid size={{ xs: 12, lg: 8 }}>
              <SectionCard title="Monthly trend" subtitle={`Gross billed (USD) vs. net credited and expenses (INR) · ${s.fiscalYearLabel}`}>
                {s.monthly.some((m) => m.grossCents || m.netCreditedPaise || m.expensesPaise) ? (
                  <MonthlyChart data={s.monthly} />
                ) : (
                  <EmptyState title="No activity this year yet" />
                )}
              </SectionCard>
            </Grid>
            <Grid size={{ xs: 12, lg: 4 }}>
              <SectionCard title="Expense mix" subtitle="By category, INR incl. GST" sx={{ height: '100%' }}>
                <ExpenseDonut data={s.expenseByCategory} />
              </SectionCard>
            </Grid>
          </Grid>

          <SectionCard title="Bank realization audit" subtitle="Each paid invoice: gross USD → fees → FX loss → INR that reached your bank" noPadding>
            {s.reconciliations.length === 0 ? (
              <EmptyState title="No paid invoices yet" body="Record a payment on a final export invoice to see the FX audit here." />
            ) : (
              <ReconciliationTable rows={s.reconciliations} />
            )}
          </SectionCard>
        </Stack>
      )}

      {exp.isPending ? (
        <SkeletonTable rows={5} />
      ) : (
        <SectionCard
          title="Expense ledger"
          subtitle="Connects, SaaS, cloud, CA fees — everything that reduces your taxable profit"
          noPadding
          action={
            <TextField
              select
              size="small"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory | '')}
              sx={{ width: 220 }}
              slotProps={{ htmlInput: { 'aria-label': 'Filter by category' } }}
            >
              <MenuItem value="">All categories</MenuItem>
              {EXPENSE_CATEGORIES.map((c) => (
                <MenuItem key={c} value={c}>
                  {EXPENSE_LABEL[c]}
                </MenuItem>
              ))}
            </TextField>
          }
        >
          {exp.isError ? (
            <Alert severity="error" sx={{ m: 2 }}>
              Could not load expenses — {errorMessage(exp.error)}
            </Alert>
          ) : expenses.length === 0 ? (
            <EmptyState
              icon={<ShoppingBagRounded />}
              title={category ? 'No expenses in this category' : 'No expenses logged'}
              body="Log Connects purchases, SaaS, cloud and CA fees to see your true profit."
              action={
                <Button variant="contained" startIcon={<AddRounded />} onClick={() => openAdd(category || 'AI_AND_SAAS_TOOLS')}>
                  Log expense
                </Button>
              }
            />
          ) : (
            <>
              <ExpensesGrid rows={expenses} loading={exp.isFetching && !exp.isFetchingNextPage} onDelete={onDelete} />
              <LoadMore hasNext={exp.hasNextPage} loading={exp.isFetchingNextPage} onClick={() => void exp.fetchNextPage()} />
            </>
          )}
        </SectionCard>
      )}

      <ExpenseModal open={addOpen} onClose={() => setAddOpen(false)} initialCategory={modalCategory} />
      <ConfirmDialog
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && del.mutate(toDelete.id)}
        loading={del.isPending}
        title="Delete this expense?"
        body={
          toDelete ? (
            <>
              <b>{toDelete.title}</b> ({formatINRWhole(toDelete.totalAmountPaise)}) will be removed from the ledger.
              {toDelete.connectsAddedToWallet > 0 && ` ${toDelete.connectsAddedToWallet} Connects will also be removed from your wallet.`}
            </>
          ) : null
        }
        confirmLabel="Delete"
        danger
      />
    </Box>
  );
}
