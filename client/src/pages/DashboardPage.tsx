import { useMemo, type ReactNode } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import {
  Alert,
  Box,
  Button,
  Card,
  CardActionArea,
  Divider,
  Grid,
  LinearProgress,
  List,
  ListItemButton,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import RadarRounded from '@mui/icons-material/RadarRounded';
import SendRounded from '@mui/icons-material/SendRounded';
import HandshakeRounded from '@mui/icons-material/HandshakeRounded';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import AddRounded from '@mui/icons-material/AddRounded';
import PostAddRounded from '@mui/icons-material/PostAddRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import ShoppingBagRounded from '@mui/icons-material/ShoppingBagRounded';
import TokenRounded from '@mui/icons-material/TokenRounded';
import CurrencyExchangeRounded from '@mui/icons-material/CurrencyExchangeRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import { bidStatsQuery, financeQuery, flatPages, jobsInfinite, overviewQuery } from '../api/queries.ts';
import { EmptyState, PageHeader, SectionCard, StatCard } from '../components/kit/layout.tsx';
import { FitChip } from '../components/kit/status.tsx';
import { useAuth } from '../store/auth.ts';
import { useNow } from '../hooks/useNow.ts';
import { prefetchRoute } from '../routes.ts';
import { errorMessage } from '../lib/api.ts';
import { budgetLabel, formatDuration, formatINRWhole, formatPct, formatUSD, formatUSDCompact, relativeTime } from '../lib/format.ts';

function greeting(h: number) {
  return h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function MoneyRow({ label, value, tone, hint }: { label: string; value: ReactNode; tone?: 'success.main' | 'error.main' | 'warning.main' | 'text.primary'; hint?: string }) {
  return (
    <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', py: 1 }}>
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {label}
        </Typography>
        {hint && (
          <Typography variant="caption" color="text.secondary">
            {hint}
          </Typography>
        )}
      </Box>
      <Typography className="tnum" sx={{ fontWeight: 750, color: tone ?? 'text.primary' }}>
        {value}
      </Typography>
    </Stack>
  );
}

function QuickAction({ icon, label, to }: { icon: ReactNode; label: string; to: string }) {
  const navigate = useNavigate();
  return (
    <Card sx={{ height: '100%' }}>
      <CardActionArea onClick={() => navigate(to)} sx={{ p: 2, height: '100%' }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <Box sx={(t) => ({ display: 'grid', placeItems: 'center', width: 36, height: 36, borderRadius: 2.5, bgcolor: `rgba(${t.vars.palette.primary.mainChannel} / 0.1)`, color: 'primary.main' })}>
            {icon}
          </Box>
          <Typography variant="body2" sx={{ fontWeight: 650 }}>
            {label}
          </Typography>
        </Stack>
      </CardActionArea>
    </Card>
  );
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const user = useAuth((s) => s.user);
  const now = useNow(15_000);
  const ov = useQuery(overviewQuery());
  const stats = useQuery(bidStatsQuery());
  const fin = useQuery(financeQuery());
  const jobsQ = useInfiniteQuery(jobsInfinite({ status: 'NEW_ALERT' }));

  const topJobs = useMemo(
    () =>
      flatPages(jobsQ.data)
        .slice()
        .sort((a, b) => (b.fitScore ?? -1) - (a.fitScore ?? -1) || +new Date(b.postedAt) - +new Date(a.postedAt))
        .slice(0, 5),
    [jobsQ.data],
  );

  const o = ov.data;
  const s = stats.data;
  const f = fin.data;
  const firstName = (user?.name ?? '').split(/\s+/)[0];
  const today = new Date(now).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <Box>
      <PageHeader
        eyebrow={today}
        title={`${greeting(new Date(now).getHours())}${firstName ? `, ${firstName}` : ''}`}
        subtitle="Here's what needs your attention — new matches, your bid funnel and where the money stands."
        actions={
          <Button variant="contained" startIcon={<RadarRounded />} onClick={() => navigate('/radar')} onMouseEnter={() => prefetchRoute('radar', qc)}>
            Open Job Radar
          </Button>
        }
      />

      {ov.isError && (
        <Alert severity="error" sx={{ mb: 3 }}>
          Could not load the overview — {errorMessage(ov.error)}
        </Alert>
      )}

      {/* KPIs */}
      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard loading={ov.isPending} icon={<RadarRounded />} color="info" label="New matching jobs" value={o?.newJobs ?? 0} hint={`Avg ${formatDuration(o?.avgTimeToSubmitSeconds)} from detection to bid`} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            loading={ov.isPending}
            icon={<SendRounded />}
            color="secondary"
            label="Bids this month"
            value={o?.bidsSentMonth ?? 0}
            hint={s ? `${formatPct(s.viewRate)} viewed · ${formatPct(s.replyRate)} replied` : ' '}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard loading={ov.isPending} icon={<HandshakeRounded />} color="success" label="Active contracts" value={o?.activeContracts ?? 0} hint={s ? `${s.won} won all-time · ${formatUSDCompact(s.revenueWonCents)}` : ' '} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
          <StatCard
            loading={ov.isPending}
            icon={<PaymentsRounded />}
            color="primary"
            label="Billed this month"
            value={formatUSD(o?.grossBilledMonthCents ?? 0)}
            hint={f ? `${f.fiscalYearLabel} net take-home ${formatINRWhole(f.netProfitPaise)}` : ' '}
          />
        </Grid>
      </Grid>

      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        {/* Top matches */}
        <Grid size={{ xs: 12, lg: 7 }}>
          <SectionCard
            noPadding
            title="Top matches right now"
            subtitle="Highest-fit new jobs — every minute counts on fresh posts"
            action={
              <Button size="small" endIcon={<ArrowForwardRounded />} onClick={() => navigate('/radar')}>
                All jobs
              </Button>
            }
            sx={{ height: '100%' }}
          >
            {jobsQ.isPending ? (
              <Stack spacing={1.5} sx={{ p: 2 }}>
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} variant="rounded" height={58} />
                ))}
              </Stack>
            ) : topJobs.length === 0 ? (
              <EmptyState icon={<RadarRounded />} title="No new jobs yet" body="New qualified jobs show up here and on the radar the moment they're detected." />
            ) : (
              <List disablePadding>
                {topJobs.map((j, i) => (
                  <Box key={j.id}>
                    {i > 0 && <Divider component="li" />}
                    <ListItemButton
                      onClick={() => navigate(`/radar?job=${j.id}`)}
                      onMouseEnter={() => prefetchRoute('radar', qc)}
                      sx={{ mx: 0, borderRadius: 0, px: 2.5, py: 1.5, gap: 2 }}
                    >
                      <FitChip score={j.aiStatus === 'READY' ? j.fitScore : null} />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography variant="body2" sx={{ fontWeight: 650 }} noWrap>
                          {j.title}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap component="div">
                          {budgetLabel(j)}
                          {j.clientInfo.country ? ` · ${j.clientInfo.country}` : ''}
                          {j.clientInfo.hireRatePercent !== undefined ? ` · hires ${j.clientInfo.hireRatePercent}%` : ''}
                        </Typography>
                      </Box>
                      <Typography variant="caption" color="text.secondary" className="tnum" sx={{ whiteSpace: 'nowrap' }}>
                        {relativeTime(j.postedAt, now)}
                      </Typography>
                    </ListItemButton>
                  </Box>
                ))}
              </List>
            )}
          </SectionCard>
        </Grid>

        {/* Funnel snapshot */}
        <Grid size={{ xs: 12, lg: 5 }}>
          <SectionCard
            title="Bid funnel"
            subtitle="All-time conversion"
            action={
              <Button size="small" endIcon={<ArrowForwardRounded />} onClick={() => navigate('/bids')} onMouseEnter={() => prefetchRoute('funnel', qc)}>
                Details
              </Button>
            }
            sx={{ height: '100%' }}
          >
            {stats.isPending ? (
              <Stack spacing={2}>
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} height={34} />
                ))}
              </Stack>
            ) : !s || s.sent === 0 ? (
              <EmptyState title="No bids logged yet" body="Mark a bid as sent from the radar to start tracking conversion." />
            ) : (
              <Stack spacing={2}>
                {(
                  [
                    ['Sent', s.sent, 'info'],
                    ['Viewed', s.viewed, 'secondary'],
                    ['Interviews', s.interviews, 'warning'],
                    ['Won', s.won, 'success'],
                  ] as const
                ).map(([label, v, color]) => (
                  <Box key={label}>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.5 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {label}
                      </Typography>
                      <Typography variant="body2" className="tnum" sx={{ fontWeight: 700 }}>
                        {v}{' '}
                        <Box component="span" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                          {formatPct(s.sent ? (v / s.sent) * 100 : 0, 0)}
                        </Box>
                      </Typography>
                    </Stack>
                    <LinearProgress variant="determinate" color={color} value={s.sent ? (v / s.sent) * 100 : 0} sx={{ height: 8 }} />
                  </Box>
                ))}
                <Typography variant="caption" color="text.secondary" className="tnum">
                  ROAS {s.roas.toFixed(1)}× · cost per interview {formatUSD(s.costPerInterviewCents)} · CAC {formatUSD(s.cacCents)}
                </Typography>
              </Stack>
            )}
          </SectionCard>
        </Grid>
      </Grid>

      <Grid container spacing={2.5} sx={{ mb: 3 }}>
        {/* Money snapshot */}
        <Grid size={{ xs: 12, lg: 8 }}>
          <SectionCard
            title="Money snapshot"
            subtitle={f ? `${f.fiscalYearLabel} — from gross billed to what actually reached your bank` : 'This financial year'}
            action={
              <Button size="small" endIcon={<ArrowForwardRounded />} onClick={() => navigate('/finance')} onMouseEnter={() => prefetchRoute('finance', qc)}>
                Finance
              </Button>
            }
            sx={{ height: '100%' }}
          >
            {fin.isPending ? (
              <Stack spacing={1}>
                {[0, 1, 2, 3, 4].map((i) => (
                  <Skeleton key={i} height={32} />
                ))}
              </Stack>
            ) : !f ? (
              <Alert severity="warning">Finance data unavailable — {errorMessage(fin.error)}</Alert>
            ) : (
              <Grid container spacing={3}>
                <Grid size={{ xs: 12, md: 6 }}>
                  <MoneyRow label="Gross billed" value={formatUSD(f.grossBilledCents)} hint={`${formatINRWhole(f.grossBilledRefPaise)} at reference rate`} />
                  <Divider />
                  <MoneyRow label="Platform & gateway fees" value={`−${formatUSD(f.platformFeesCents + f.gatewayFeesCents)}`} tone="error.main" />
                  <Divider />
                  <MoneyRow label="Hidden FX spread" value={`−${formatINRWhole(f.fxLossPaise)}`} tone="warning.main" hint="Mid-market vs. bank rate" />
                </Grid>
                <Grid size={{ xs: 12, md: 6 }}>
                  <MoneyRow label="Net credited to bank" value={formatINRWhole(f.netCreditedPaise)} />
                  <Divider />
                  <MoneyRow label="Expenses & Connects" value={`−${formatINRWhole(f.expensesPaise)}`} tone="error.main" />
                  <Divider />
                  <MoneyRow label="True net take-home" value={formatINRWhole(f.netProfitPaise)} tone={f.netProfitPaise >= 0 ? 'success.main' : 'error.main'} hint={`Set aside ${formatINRWhole(f.taxReservePaise)} for tax (${f.taxReservePercent}%)`} />
                </Grid>
                {f.pipelineCents > 0 && (
                  <Grid size={12}>
                    <Alert severity="info" variant="outlined" icon={<ReceiptLongRounded />}>
                      {formatUSD(f.pipelineCents)} in unpaid proformas — not counted as revenue until paid.
                    </Alert>
                  </Grid>
                )}
              </Grid>
            )}
          </SectionCard>
        </Grid>

        {/* Wallet & FX */}
        <Grid size={{ xs: 12, lg: 4 }}>
          <SectionCard title="Connects & FX" sx={{ height: '100%' }}>
            {ov.isPending || !o ? (
              <Stack spacing={1.5}>
                <Skeleton height={48} />
                <Skeleton height={48} />
              </Stack>
            ) : (
              <Stack spacing={2.5}>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                  <TokenRounded color="warning" />
                  <Box sx={{ flex: 1 }}>
                    <Typography className="tnum" sx={{ fontSize: 26, fontWeight: 800, lineHeight: 1.1 }}>
                      {o.wallet.balance}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" className="tnum">
                      Connects · worth {formatUSD(o.wallet.valueCents)} · {formatINRWhole(o.wallet.avgCostPerConnectPaise)} each
                    </Typography>
                  </Box>
                </Stack>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
                  <CurrencyExchangeRounded color={o.fx.stale ? 'warning' : 'primary'} />
                  <Box sx={{ flex: 1 }}>
                    <Typography className="tnum" sx={{ fontSize: 26, fontWeight: 800, lineHeight: 1.1 }}>
                      ₹{o.fx.rate.toFixed(2)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      USD → INR · {o.fx.source}
                      {o.fx.stale ? ' · stale' : ''}
                    </Typography>
                  </Box>
                </Stack>
                <Button variant="outlined" color="warning" startIcon={<AddRounded />} onClick={() => navigate('/finance?addExpense=connects')}>
                  Log a Connects top-up
                </Button>
              </Stack>
            )}
          </SectionCard>
        </Grid>
      </Grid>

      {/* Quick actions */}
      <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mb: 1.25 }}>
        Quick actions
      </Typography>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <QuickAction icon={<PostAddRounded />} label="Add a job manually" to="/radar?add=1" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <QuickAction icon={<HandshakeRounded />} label="New client contract" to="/clients?new=1" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <QuickAction icon={<ReceiptLongRounded />} label="New proforma invoice" to="/invoices?new=PROFORMA" />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
          <QuickAction icon={<ShoppingBagRounded />} label="Log an expense" to="/finance?addExpense=1" />
        </Grid>
      </Grid>
    </Box>
  );
}
