import { useState } from 'react';
import { FormControlLabel, Grid, InputAdornment, MenuItem, Switch, TextField } from '@mui/material';
import { JOB_TYPES, PLATFORMS, jobIngestSchema, type JobDetailDTO } from '@fos/shared';
import { FormDialog } from '../kit/dialogs.tsx';
import { useApiMutation } from '../../api/mutations.ts';
import { api } from '../../lib/api.ts';
import { lines, majorToMinor, optStr, serverFieldErrors, validate, type FieldErrors } from '../../lib/forms.ts';
import { humanize } from '../../lib/format.ts';

const EMPTY = {
  title: '',
  jobUrl: '',
  description: '',
  platform: 'UPWORK',
  jobType: 'FIXED',
  budget: '',
  hourlyMin: '',
  hourlyMax: '',
  proposalsCount: '',
  connects: '16',
  country: '',
  paymentVerified: true,
  totalSpent: '',
  hireRate: '',
  questions: '',
};

const num = (s: string) => (s.trim() ? Number(s) : undefined);
const usd = { input: { startAdornment: <InputAdornment position="start">$</InputAdornment> } };

export function AddJobModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [f, setF] = useState(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = <K extends keyof typeof EMPTY>(k: K, v: (typeof EMPTY)[K]) => setF((s) => ({ ...s, [k]: v }));

  const create = useApiMutation((body: unknown) => api.post<JobDetailDTO>('/jobs', body), {
    entity: 'job',
    success: 'Job added — AI analysis running…',
    onSuccess: (job) => {
      setF(EMPTY);
      onCreated(job.id);
      onClose();
    },
  });

  const submit = () => {
    const body = {
      title: f.title,
      jobUrl: f.jobUrl.trim(),
      description: f.description,
      platform: f.platform,
      jobType: f.jobType,
      ...(f.jobType === 'FIXED'
        ? { budgetFixedCents: majorToMinor(f.budget) }
        : { hourlyMinCents: majorToMinor(f.hourlyMin), hourlyMaxCents: majorToMinor(f.hourlyMax) }),
      proposalsCount: num(f.proposalsCount),
      estimatedConnectsRequired: num(f.connects),
      screeningQuestions: lines(f.questions),
      postedAt: new Date().toISOString(),
      clientInfo: {
        country: optStr(f.country),
        paymentVerified: f.paymentVerified,
        totalSpentCents: majorToMinor(f.totalSpent),
        hireRatePercent: num(f.hireRate),
      },
    };
    const v = validate(jobIngestSchema, body);
    if (!v.ok) return setErrors(v.errors);
    setErrors({});
    create.mutate(body, { onError: (err) => setErrors(serverFieldErrors(err)) });
  };

  const err = (k: string) => ({ error: !!errors[k], helperText: errors[k] });

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      title="Add a job"
      description="Paste a job you found anywhere. It runs through the same filters and AI proposal pipeline as live jobs."
      submitLabel="Add & analyze"
      onSubmit={submit}
      submitting={create.isPending}
      error={errors._form}
    >
      <Grid container spacing={2}>
        <Grid size={12}>
          <TextField label="Job title" autoFocus required value={f.title} onChange={(e) => set('title', e.target.value)} {...err('title')} />
        </Grid>
        <Grid size={12}>
          <TextField label="Job URL" type="url" required placeholder="https://www.upwork.com/jobs/~01…" value={f.jobUrl} onChange={(e) => set('jobUrl', e.target.value)} {...err('jobUrl')} />
        </Grid>
        <Grid size={12}>
          <TextField label="Description" required multiline minRows={5} value={f.description} onChange={(e) => set('description', e.target.value)} {...err('description')} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <TextField select label="Platform" value={f.platform} onChange={(e) => set('platform', e.target.value)}>
            {PLATFORMS.map((p) => (
              <MenuItem key={p} value={p}>
                {humanize(p)}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <TextField select label="Job type" value={f.jobType} onChange={(e) => set('jobType', e.target.value)}>
            {JOB_TYPES.map((p) => (
              <MenuItem key={p} value={p}>
                {humanize(p)}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        {f.jobType === 'FIXED' ? (
          <Grid size={{ xs: 12, md: 6 }}>
            <TextField label="Fixed budget" inputMode="decimal" value={f.budget} onChange={(e) => set('budget', e.target.value)} slotProps={usd} {...err('budgetFixedCents')} />
          </Grid>
        ) : (
          <>
            <Grid size={{ xs: 6, md: 3 }}>
              <TextField label="Hourly min" inputMode="decimal" value={f.hourlyMin} onChange={(e) => set('hourlyMin', e.target.value)} slotProps={usd} {...err('hourlyMinCents')} />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <TextField label="Hourly max" inputMode="decimal" value={f.hourlyMax} onChange={(e) => set('hourlyMax', e.target.value)} slotProps={usd} {...err('hourlyMaxCents')} />
            </Grid>
          </>
        )}
        <Grid size={{ xs: 6, md: 3 }}>
          <TextField label="Connects required" inputMode="numeric" value={f.connects} onChange={(e) => set('connects', e.target.value)} {...err('estimatedConnectsRequired')} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <TextField label="Proposals so far" inputMode="numeric" value={f.proposalsCount} onChange={(e) => set('proposalsCount', e.target.value)} {...err('proposalsCount')} />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField label="Client country" value={f.country} onChange={(e) => set('country', e.target.value)} {...err('clientInfo.country')} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <TextField label="Client total spent" inputMode="decimal" value={f.totalSpent} onChange={(e) => set('totalSpent', e.target.value)} slotProps={usd} {...err('clientInfo.totalSpentCents')} />
        </Grid>
        <Grid size={{ xs: 6, md: 3 }}>
          <TextField
            label="Hire rate"
            inputMode="numeric"
            value={f.hireRate}
            onChange={(e) => set('hireRate', e.target.value)}
            slotProps={{ input: { endAdornment: <InputAdornment position="end">%</InputAdornment> } }}
            {...err('clientInfo.hireRatePercent')}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }} sx={{ display: 'flex', alignItems: 'center' }}>
          <FormControlLabel control={<Switch checked={f.paymentVerified} onChange={(e) => set('paymentVerified', e.target.checked)} />} label="Client payment verified" />
        </Grid>
        <Grid size={12}>
          <TextField
            label="Screening questions"
            helperText={errors.screeningQuestions ?? 'One question per line — the AI drafts answers for each.'}
            error={!!errors.screeningQuestions}
            multiline
            minRows={2}
            value={f.questions}
            onChange={(e) => set('questions', e.target.value)}
          />
        </Grid>
      </Grid>
    </FormDialog>
  );
}
