import { useCallback, useEffect, useMemo, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Drawer,
  Grid,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  useMediaQuery,
  type Theme,
} from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import RadarRounded from '@mui/icons-material/RadarRounded';
import BoltRounded from '@mui/icons-material/BoltRounded';
import ShieldRounded from '@mui/icons-material/ShieldRounded';
import TouchAppRounded from '@mui/icons-material/TouchAppRounded';
import type { JobStatus } from '@fos/shared';
import { flatPages, jobsInfinite, overviewQuery, walletQuery } from '../api/queries.ts';
import { JobFeed } from '../components/radar/JobFeed.tsx';
import { ProposalStudio, StudioSkeleton } from '../components/radar/ProposalStudio.tsx';
import { AddJobModal } from '../components/radar/AddJobModal.tsx';
import { EmptyState, PageHeader } from '../components/kit/layout.tsx';
import { SkeletonList } from '../components/kit/feedback.tsx';
import { errorMessage } from '../lib/api.ts';
import { formatDuration, formatINRWhole, formatUSD } from '../lib/format.ts';

type StatusTab = JobStatus | 'ALL';
const TABS: { value: StatusTab; label: string }[] = [
  { value: 'NEW_ALERT', label: 'New' },
  { value: 'BID_SUBMITTED', label: 'Bid sent' },
  { value: 'SKIPPED', label: 'Skipped' },
  { value: 'ALL', label: 'All' },
];
const FIT_OPTIONS = [
  { value: '', label: 'Any fit' },
  { value: '60', label: '60%+' },
  { value: '75', label: '75%+' },
  { value: '85', label: '85%+' },
  { value: '90', label: '90%+' },
];

export default function RadarPage() {
  const [params, setParams] = useSearchParams();
  const isDesktop = useMediaQuery((t: Theme) => t.breakpoints.up('lg'));
  const tab = (params.get('status') as StatusTab | null) ?? 'NEW_ALERT';
  const minFit = params.get('minFit') ?? '';
  const selectedParam = params.get('job');
  const [addOpen, setAddOpen] = useState(false);

  const filters = useMemo(() => ({ status: tab === 'ALL' ? undefined : tab, minFit: minFit ? Number(minFit) : undefined }), [tab, minFit]);
  const q = useInfiniteQuery(jobsInfinite(filters));
  const jobs = useMemo(() => flatPages(q.data), [q.data]);
  const { data: wallet } = useQuery(walletQuery());
  const { data: ov } = useQuery(overviewQuery());

  const updateParams = useCallback(
    (patch: Record<string, string | null>) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) (v === null || v === '' ? next.delete(k) : next.set(k, v));
          return next;
        },
        { replace: true },
      ),
    [setParams],
  );

  // Desktop auto-selects the newest job; on mobile the studio opens only on an explicit tap.
  const selectedId = selectedParam ?? (isDesktop ? (jobs[0]?.id ?? null) : null);

  // Deep link (?add=1, e.g. from the command palette) works even when already on this page.
  const addParam = params.get('add');
  useEffect(() => {
    if (addParam === '1') {
      setAddOpen(true);
      updateParams({ add: null });
    }
  }, [addParam, updateParams]);

  const onSelect = useCallback((id: string) => updateParams({ job: id }), [updateParams]);

  const rate = ov?.fx.rate ?? 0;
  const perConnectPaise = wallet?.avgCostPerConnectPaise ?? 0;
  const connectCostLabel = useCallback(
    (n: number) => {
      if (!perConnectPaise) return '—';
      const paise = n * perConnectPaise;
      return rate ? `${formatUSD(Math.round(paise / rate))} · ${formatINRWhole(paise)}` : formatINRWhole(paise);
    },
    [perConnectPaise, rate],
  );

  const studio = selectedId ? (
    <ProposalStudio
      key={selectedId}
      jobId={selectedId}
      connectCostLabel={connectCostLabel}
      walletBalance={wallet?.balance}
      onClose={isDesktop ? undefined : () => updateParams({ job: null })}
    />
  ) : null;

  return (
    <Box>
      <PageHeader
        eyebrow="Win work"
        title="Job Radar"
        subtitle="Qualified jobs stream in live. Review the AI draft, copy it, submit on the platform yourself, then log the bid — nothing is ever auto-submitted."
        actions={
          <>
            <Tooltip title="Human-in-the-loop: you always submit proposals yourself (platform-ToS safe)">
              <Chip icon={<ShieldRounded />} label="Human-in-the-loop" color="success" variant="outlined" />
            </Tooltip>
            <Tooltip title="Average time from job detected to bid logged">
              <Chip icon={<BoltRounded />} label={`Avg ${formatDuration(ov?.avgTimeToSubmitSeconds)} to bid`} variant="outlined" className="tnum" />
            </Tooltip>
            <Button variant="contained" startIcon={<AddRounded />} onClick={() => setAddOpen(true)}>
              Add job
            </Button>
          </>
        }
      />

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 5 }}>
          <Stack direction="row" spacing={1.5} sx={{ mb: 2, alignItems: 'center', justifyContent: 'space-between' }}>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={tab}
              onChange={(_e, v: StatusTab | null) => v && updateParams({ status: v === 'NEW_ALERT' ? null : v, job: null })}
              aria-label="Job status"
              sx={{ flexWrap: 'wrap' }}
            >
              {TABS.map((t) => (
                <ToggleButton key={t.value} value={t.value} sx={{ px: 1.75 }}>
                  {t.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
            <TextField
              select
              size="small"
              value={minFit}
              onChange={(e) => updateParams({ minFit: e.target.value || null, job: null })}
              sx={{ width: 130, flexShrink: 0 }}
              slotProps={{
                htmlInput: { 'aria-label': 'Minimum fit score' },
                // Show the "Any fit" option label for the empty value instead of a blank box.
                select: { displayEmpty: true, renderValue: (v) => FIT_OPTIONS.find((o) => o.value === v)?.label ?? 'Any fit' },
              }}
            >
              {FIT_OPTIONS.map((o) => (
                <MenuItem key={o.value} value={o.value}>
                  {o.label}
                </MenuItem>
              ))}
            </TextField>
          </Stack>

          {q.isPending ? (
            <SkeletonList rows={4} height={170} />
          ) : q.isError ? (
            <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void q.refetch()}>Retry</Button>}>
              Could not load jobs — {errorMessage(q.error)}
            </Alert>
          ) : jobs.length === 0 ? (
            <Card>
              <EmptyState
                icon={<RadarRounded />}
                title="The radar is listening…"
                body="No jobs match this view yet. New qualified jobs appear here instantly — no refresh needed."
                action={
                  <Button variant="contained" startIcon={<AddRounded />} onClick={() => setAddOpen(true)}>
                    Paste a job manually
                  </Button>
                }
              />
            </Card>
          ) : (
            <JobFeed
              jobs={jobs}
              selectedId={selectedId}
              onSelect={onSelect}
              hasNextPage={q.hasNextPage}
              isFetchingNextPage={q.isFetchingNextPage}
              fetchNextPage={() => void q.fetchNextPage()}
              connectCostLabel={connectCostLabel}
            />
          )}
        </Grid>

        {isDesktop && (
          <Grid size={{ xs: 12, lg: 7 }}>
            <Box sx={{ position: 'sticky', top: 88 }}>
              {studio ??
                (q.isPending ? (
                  <Card sx={{ p: 3 }}>
                    <StudioSkeleton />
                  </Card>
                ) : (
                  <Card>
                    <EmptyState icon={<TouchAppRounded />} title="Select a job" body="Pick a job from the feed to open the AI proposal studio." />
                  </Card>
                ))}
            </Box>
          </Grid>
        )}
      </Grid>

      {!isDesktop && (
        <Drawer
          anchor="right"
          open={!!selectedParam}
          onClose={() => updateParams({ job: null })}
          slotProps={{ paper: { sx: { width: { xs: '100%', sm: 640 }, bgcolor: 'background.default', p: { xs: 1, sm: 2 } } } }}
        >
          {studio}
        </Drawer>
      )}

      <AddJobModal open={addOpen} onClose={() => setAddOpen(false)} onCreated={onSelect} />
    </Box>
  );
}
