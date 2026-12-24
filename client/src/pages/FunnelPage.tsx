import { useMemo, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { Alert, Box, Button, Card, Chip, Grid, LinearProgress, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { DataGrid, type GridColDef } from '@mui/x-data-grid';
import { BarChart } from '@mui/x-charts/BarChart';
import TokenRounded from '@mui/icons-material/TokenRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import ForumRounded from '@mui/icons-material/ForumRounded';
import EmojiEventsRounded from '@mui/icons-material/EmojiEventsRounded';
import BoltRounded from '@mui/icons-material/BoltRounded';
import HandshakeRounded from '@mui/icons-material/HandshakeRounded';
import AccountTreeRounded from '@mui/icons-material/AccountTreeRounded';
import RadarRounded from '@mui/icons-material/RadarRounded';
import { FUNNEL_STAGES, type BidDTO, type BidStatsDTO, type FunnelStage } from '@fos/shared';
import { bidStatsQuery, bidsInfinite, flatPages } from '../api/queries.ts';
import { useBidStage } from '../api/mutations.ts';
import { EmptyState, ExternalLink, LoadMore, PageHeader, SectionCard, StatCard } from '../components/kit/layout.tsx';
import { SkeletonStatRow, SkeletonTable } from '../components/kit/feedback.tsx';
import { StatusChip, statusColor, statusLabel } from '../components/kit/status.tsx';
import { ContractFormModal, type ContractPrefill } from '../components/crm/ContractFormModal.tsx';
import { useSchemePalette } from '../components/radar/useSchemePalette.ts';
import { errorMessage } from '../lib/api.ts';
import { formatDuration, formatINRWhole, formatPct, formatShortDate, formatUSD, humanize, usdShort } from '../lib/format.ts';

const VARIANT_LABEL: Record<string, string> = { TECHNICAL: 'Technical', OUTCOME: 'Outcome', SHORT_HOOK: 'Short hook', CUSTOM: 'Custom' };

function FunnelBars({ s }: { s: BidStatsDTO }) {
  const steps = [
    { label: 'Sent', value: s.sent, color: 'info' as const },
    { label: 'Viewed by client', value: s.viewed, color: 'secondary' as const },
    { label: 'Interview / reply', value: s.interviews, color: 'warning' as const },
    { label: 'Won', value: s.won, color: 'success' as const },
  ];
  return (
    <Stack spacing={2.25}>
      {steps.map((st, i) => {
        const pct = s.sent ? (st.value / s.sent) * 100 : 0;
        const prev = i > 0 ? steps[i - 1]!.value : 0;
        return (
          <Box key={st.label}>
            <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.75 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {st.label}
              </Typography>
              <Typography variant="body2" className="tnum" sx={{ fontWeight: 700 }}>
                {st.value}{' '}
                <Box component="span" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                  · {formatPct(pct)}
                  {i > 0 && prev > 0 ? ` (${formatPct((st.value / prev) * 100, 0)} step)` : ''}
                </Box>
              </Typography>
            </Stack>
            <LinearProgress variant="determinate" color={st.color} value={pct} sx={{ height: 10 }} />
          </Box>
        );
      })}
    </Stack>
  );
}

export default function FunnelPage() {
  const navigate = useNavigate();
  const [stage, setStage] = useState('');
  const stats = useQuery(bidStatsQuery());
  const filters = useMemo(() => ({ stage: (stage || undefined) as FunnelStage | undefined }), [stage]);
  const q = useInfiniteQuery(bidsInfinite(filters));
  const bids = useMemo(() => flatPages(q.data), [q.data]);
  const stageMut = useBidStage();
  const [prefill, setPrefill] = useState<ContractPrefill | undefined>();
  const pal = useSchemePalette();
  const s = stats.data;

  const columns = useMemo<GridColDef<BidDTO>[]>(
    () => [
      {
        field: 'jobTitle',
        headerName: 'Job',
        flex: 1.6,
        minWidth: 240,
        sortable: false,
        renderCell: ({ row }) => (
          <Box sx={{ py: 1, lineHeight: 1.35, minWidth: 0 }}>
            <Typography variant="body2" sx={{ fontWeight: 650, whiteSpace: 'normal', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              <ExternalLink href={row.jobUrl}>{row.jobTitle}</ExternalLink>
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {formatShortDate(row.submittedAt)}
            </Typography>
          </Box>
        ),
      },
      {
        field: 'timeToSubmitSeconds',
        headerName: 'Speed',
        width: 110,
        renderCell: ({ row }) => {
          const fast = row.timeToSubmitSeconds > 0 && row.timeToSubmitSeconds <= 180;
          return (
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', height: '100%', color: fast ? 'success.main' : 'text.primary' }}>
              {fast && <BoltRounded sx={{ fontSize: 16 }} />}
              <Typography variant="body2" className="tnum" sx={{ fontWeight: 600, color: 'inherit' }}>
                {formatDuration(row.timeToSubmitSeconds)}
              </Typography>
            </Stack>
          );
        },
      },
      {
        field: 'proposalVariantUsed',
        headerName: 'Pitch',
        width: 150,
        renderCell: ({ row }) => (
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', height: '100%' }}>
            <Chip size="small" variant="outlined" label={VARIANT_LABEL[row.proposalVariantUsed] ?? humanize(row.proposalVariantUsed)} />
            {row.attachedArchitectureDiagram && (
              <Tooltip title="Architecture diagram attached">
                <AccountTreeRounded sx={{ fontSize: 18, color: 'secondary.main' }} />
              </Tooltip>
            )}
          </Stack>
        ),
      },
      {
        field: 'totalConnectsSpent',
        headerName: 'Connects',
        width: 170,
        renderCell: ({ row }) =>
          row.connectsRefunded > 0 ? (
            <Chip size="small" color="success" variant="outlined" label={`${row.connectsRefunded} refunded`} />
          ) : (
            <Box sx={{ lineHeight: 1.3 }}>
              <Typography variant="body2" className="tnum" sx={{ fontWeight: 650 }}>
                {row.totalConnectsSpent}
              </Typography>
              <Typography variant="caption" color="text.secondary" className="tnum">
                {formatUSD(row.totalBidCostCents)} · {formatINRWhole(row.totalBidCostPaise)}
              </Typography>
            </Box>
          ),
      },
      {
        field: 'funnelStage',
        headerName: 'Stage',
        width: 190,
        sortable: false,
        renderCell: ({ row }) => (
          <TextField
            select
            size="small"
            variant="standard"
            value={row.funnelStage}
            onChange={(e) => stageMut.mutate({ id: row.id, funnelStage: e.target.value as FunnelStage })}
            onKeyDown={(e) => e.stopPropagation()}
            slotProps={{
              htmlInput: { 'aria-label': `Funnel stage for ${row.jobTitle}` },
              input: { disableUnderline: true },
              select: { renderValue: (v) => <StatusChip status={String(v)} sx={{ cursor: 'pointer' }} /> },
            }}
            sx={{ width: '100%' }}
          >
            {FUNNEL_STAGES.map((st) => (
              <MenuItem key={st} value={st}>
                <Box component="span" sx={{ width: 8, height: 8, borderRadius: '50%', mr: 1.25, bgcolor: statusColor(st) === 'default' ? 'text.disabled' : `${statusColor(st)}.main` }} />
                {statusLabel(st)}
              </MenuItem>
            ))}
          </TextField>
        ),
      },
      {
        field: 'revenueWonCents',
        headerName: 'Revenue',
        width: 140,
        renderCell: ({ row }) =>
          row.revenueWonCents > 0 ? (
            <Typography variant="body2" className="tnum" sx={{ fontWeight: 750, color: 'success.main' }}>
              {formatUSD(row.revenueWonCents)}
            </Typography>
          ) : row.proposedRateOrBudgetCents ? (
            <Typography variant="body2" color="text.secondary" className="tnum">
              Pipeline {usdShort(row.proposedRateOrBudgetCents)}
            </Typography>
          ) : (
            <Typography variant="body2" color="text.disabled">
              —
            </Typography>
          ),
      },
      {
        field: 'actions',
        headerName: '',
        width: 140,
        sortable: false,
        align: 'right',
        renderCell: ({ row }) =>
          row.convertedContractId ? (
            <Button size="small" color="success" onClick={() => navigate(`/clients?contract=${row.convertedContractId}`)}>
              View contract
            </Button>
          ) : row.funnelStage === 'WON' || row.funnelStage === 'INTERVIEWING' ? (
            <Button
              size="small"
              variant="contained"
              startIcon={<HandshakeRounded />}
              onClick={() =>
                setPrefill({
                  sourceBidId: row.id,
                  projectTitle: row.jobTitle,
                  channel: row.platform === 'UPWORK' ? 'UPWORK_ESCROW' : 'WISE',
                  platformFeePercent: row.platform === 'UPWORK' ? 10 : 0,
                  totalValueCents: row.proposedRateOrBudgetCents,
                })
              }
            >
              Convert
            </Button>
          ) : null,
      },
    ],
    [stageMut, navigate],
  );

  return (
    <Box>
      <PageHeader eyebrow="Win work" title="Bids & ROI" subtitle="Every Connect spent, how clients respond, and what each won contract really cost you — updated live." />

      {stats.isPending ? (
        <SkeletonStatRow count={5} />
      ) : stats.isError || !s ? (
        <Alert severity="error" sx={{ mb: 3 }}>
          Could not load stats — {errorMessage(stats.error)}
        </Alert>
      ) : (
        <>
          <Grid container spacing={2.5} sx={{ mb: 3 }}>
            <Grid size={{ xs: 12, sm: 6, lg: 'grow' }}>
              <StatCard
                icon={<TokenRounded />}
                color="warning"
                label={`Connects · ${s.monthLabel}`}
                value={s.connectsSpentMonth}
                hint={`${formatUSD(s.bidCostCentsMonth)} · ${formatINRWhole(s.bidCostPaiseMonth)} incl. GST`}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 'grow' }}>
              <StatCard icon={<VisibilityRounded />} color="secondary" label="View rate" value={formatPct(s.viewRate)} hint={`${s.viewed} of ${s.sent} proposals opened`} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 'grow' }}>
              <StatCard icon={<ForumRounded />} color="info" label="Reply rate" value={formatPct(s.replyRate)} hint={`${s.interviews} interviews · ${formatUSD(s.costPerInterviewCents)} each`} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, lg: 'grow' }}>
              <StatCard
                icon={<EmojiEventsRounded />}
                color="success"
                label="Won · ROAS"
                value={`${s.won} · ${s.roas.toFixed(1)}×`}
                hint={`${usdShort(s.revenueWonCents)} won · CAC ${formatUSD(s.cacCents)}`}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 12, lg: 'grow' }}>
              <StatCard icon={<BoltRounded />} color="primary" label="Avg time to bid" value={formatDuration(s.avgTimeToSubmitSeconds)} hint="Goal: under 3 minutes" />
            </Grid>
          </Grid>

          <Grid container spacing={2.5} sx={{ mb: 3 }}>
            <Grid size={{ xs: 12, md: 5 }}>
              <SectionCard title="Conversion funnel" subtitle="All-time, from proposal sent to contract won" sx={{ height: '100%' }}>
                {s.sent ? <FunnelBars s={s} /> : <EmptyState title="No bids yet" body="The funnel fills in as you log bids." />}
              </SectionCard>
            </Grid>
            <Grid size={{ xs: 12, md: 7 }}>
              <SectionCard title="Pitch style performance" subtitle="Which proposal variant actually converts" sx={{ height: '100%' }}>
                {s.byVariant.some((v) => v.sent > 0) ? (
                  <BarChart
                    height={260}
                    xAxis={[{ scaleType: 'band', data: s.byVariant.map((v) => VARIANT_LABEL[v.variant] ?? v.variant) }]}
                    series={[
                      { data: s.byVariant.map((v) => v.sent), label: 'Sent', color: pal.info.main },
                      { data: s.byVariant.map((v) => v.viewed), label: 'Viewed', color: pal.secondary.main },
                      { data: s.byVariant.map((v) => v.interviews), label: 'Interviews', color: pal.warning.light },
                      { data: s.byVariant.map((v) => v.won), label: 'Won', color: pal.success.main },
                    ]}
                    borderRadius={6}
                    grid={{ horizontal: true }}
                    margin={{ left: 0, right: 8, top: 16, bottom: 0 }}
                  />
                ) : (
                  <EmptyState title="Not enough data" body="Log a few bids with different pitch variants to compare them." />
                )}
              </SectionCard>
            </Grid>
          </Grid>
        </>
      )}

      {q.isPending ? (
        <SkeletonTable rows={6} />
      ) : (
        <SectionCard
          noPadding
          title="Bid ledger"
          subtitle="Change a stage inline — Connects are refunded automatically when a job is cancelled."
          action={
            <TextField select size="small" value={stage} onChange={(e) => setStage(e.target.value)} sx={{ width: 190 }} slotProps={{ htmlInput: { 'aria-label': 'Filter by stage' } }}>
              <MenuItem value="">All stages</MenuItem>
              {FUNNEL_STAGES.map((st) => (
                <MenuItem key={st} value={st}>
                  {statusLabel(st)}
                </MenuItem>
              ))}
            </TextField>
          }
        >
          {q.isError ? (
            <Alert severity="error" sx={{ m: 2 }}>
              Could not load bids — {errorMessage(q.error)}
            </Alert>
          ) : bids.length === 0 ? (
            <EmptyState
              icon={<RadarRounded />}
              title="No bids yet"
              body="Log a bid from the Job Radar and it appears here instantly."
              action={
                <Button variant="contained" onClick={() => navigate('/radar')}>
                  Open Job Radar
                </Button>
              }
            />
          ) : (
            <Card variant="outlined" sx={{ border: 0, borderRadius: 0, boxShadow: 'none' }}>
              <Box sx={{ width: '100%', overflowX: 'auto' }}>
                <DataGrid
                  rows={bids}
                  columns={columns}
                  autoHeight
                  hideFooter
                  disableColumnMenu
                  getRowHeight={() => 'auto'}
                  sx={{ minWidth: 980, '& .MuiDataGrid-cell': { display: 'flex', alignItems: 'center', py: 0.75 } }}
                />
              </Box>
              <LoadMore hasNext={q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
            </Card>
          )}
        </SectionCard>
      )}

      <ContractFormModal open={!!prefill} prefill={prefill} onClose={() => setPrefill(undefined)} onCreated={(c) => navigate(`/clients?contract=${c.id}`)} />
    </Box>
  );
}
