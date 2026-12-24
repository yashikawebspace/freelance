import { memo } from 'react';
import { Box, Card, CardActionArea, Chip, Stack, Typography } from '@mui/material';
import PublicRounded from '@mui/icons-material/PublicRounded';
import TokenRounded from '@mui/icons-material/TokenRounded';
import VerifiedRounded from '@mui/icons-material/VerifiedRounded';
import GppMaybeRounded from '@mui/icons-material/GppMaybeRounded';
import type { JobSummaryDTO } from '@fos/shared';
import { FitChip, StatusChip, statusLabel } from '../kit/status.tsx';
import { budgetLabel, humanize, relativeTime, usdShort } from '../../lib/format.ts';

interface Props {
  job: JobSummaryDTO;
  selected: boolean;
  now: number;
  connectCostLabel: (n: number) => string;
  onSelect: (id: string) => void;
}

const meta = { height: 22, fontSize: 11.5, fontWeight: 600 } as const;

/** Memoized: a new job prepending or the clock tick only re-renders what actually changed. */
export const JobCard = memo(function JobCard({ job, selected, now, connectCostLabel, onSelect }: Props) {
  const ageSec = (now - new Date(job.postedAt).getTime()) / 1000;
  const fresh = ageSec < 120;
  const ci = job.clientInfo;

  return (
    <Card
      sx={(t) => ({
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? t.vars.palette.primary.main : t.vars.palette.divider,
        boxShadow: selected ? `0 0 0 4px rgba(${t.vars.palette.primary.mainChannel} / 0.10)` : undefined,
        transition: 'border-color .15s, box-shadow .15s',
      })}
    >
      <CardActionArea onClick={() => onSelect(job.id)} aria-pressed={selected} sx={{ p: selected ? 1.875 : 2, alignItems: 'stretch' }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
            {job.aiStatus === 'PENDING' ? (
              <StatusChip status="PENDING" />
            ) : job.aiStatus === 'FAILED' ? (
              <StatusChip status="FAILED" />
            ) : (
              <FitChip score={job.fitScore} />
            )}
            {job.urgencyLevel && job.aiStatus === 'READY' && (job.urgencyLevel === 'CRITICAL_NOW' || job.urgencyLevel === 'HIGH') && <StatusChip status={job.urgencyLevel} />}
          </Stack>
          <Typography variant="caption" className="tnum" sx={{ fontWeight: 600, whiteSpace: 'nowrap', color: fresh ? 'success.main' : 'text.secondary' }}>
            {fresh && (
              <Box component="span" sx={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', bgcolor: 'success.main', mr: 0.75, verticalAlign: 'middle' }} />
            )}
            {relativeTime(job.postedAt, now)}
          </Typography>
        </Stack>

        <Typography variant="subtitle2" sx={{ fontSize: 15, lineHeight: 1.35, mb: 0.5 }}>
          {job.title}
        </Typography>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', mb: 1.5 }}
        >
          {job.snippet}
        </Typography>

        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
          <Chip size="small" label={budgetLabel(job)} color="primary" sx={meta} />
          {(ci.country || ci.totalSpentCents !== undefined) && (
            <Chip
              size="small"
              variant="outlined"
              icon={<PublicRounded />}
              label={`${ci.country ?? '—'}${ci.totalSpentCents !== undefined ? ` · ${usdShort(ci.totalSpentCents)} spent` : ''}`}
              sx={meta}
            />
          )}
          {ci.hireRatePercent !== undefined && (
            <Chip size="small" variant="outlined" color={ci.hireRatePercent >= 50 ? 'success' : 'warning'} label={`Hire ${ci.hireRatePercent}%`} sx={meta} />
          )}
          {ci.paymentVerified === true && <Chip size="small" variant="outlined" color="success" icon={<VerifiedRounded />} label="Verified" sx={meta} />}
          {ci.paymentVerified === false && <Chip size="small" variant="outlined" color="error" icon={<GppMaybeRounded />} label="Unverified" sx={meta} />}
          <Chip
            size="small"
            variant="outlined"
            color="warning"
            icon={<TokenRounded />}
            label={`${job.estimatedConnectsRequired} · ${connectCostLabel(job.estimatedConnectsRequired)}`}
            sx={meta}
          />
          {job.flags.map((f) => (
            <Chip key={f} size="small" variant="outlined" color="secondary" label={humanize(f).toLowerCase()} sx={{ ...meta, textTransform: 'capitalize' }} />
          ))}
          {job.status !== 'NEW_ALERT' && <Chip size="small" label={statusLabel(job.status)} sx={meta} />}
        </Stack>
      </CardActionArea>
    </Card>
  );
});
