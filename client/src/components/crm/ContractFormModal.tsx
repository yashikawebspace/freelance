import { useEffect, useState } from 'react';
import { Box, Button, Card, Grid, IconButton, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import {
  CONTRACT_STATUSES,
  CONTRACT_TYPES,
  PAYMENT_CHANNELS,
  contractCreateSchema,
  type ContractDTO,
  type ContractStatus,
  type ContractType,
  type PaymentChannel,
} from '@fos/shared';
import { FormDialog } from '../kit/dialogs.tsx';
import { statusLabel } from '../kit/status.tsx';
import { useApiMutation } from '../../api/mutations.ts';
import { api } from '../../lib/api.ts';
import { formatUSD, humanize } from '../../lib/format.ts';
import { lines, majorToMinor, minorToMajorInput, optStr, serverFieldErrors, validate, type FieldErrors } from '../../lib/forms.ts';

export interface MilestoneDraft {
  title: string;
  amount: string;
  dueDate: string;
  deliverables: string;
}

export interface ContractPrefill {
  sourceBidId?: string;
  projectTitle?: string;
  clientName?: string;
  country?: string;
  channel?: PaymentChannel;
  contractType?: ContractType;
  totalValueCents?: number;
  platformFeePercent?: number;
  sowScopeSummary?: string;
  outOfScopeRules?: string[];
  milestones?: MilestoneDraft[];
}

const blankMilestone = (): MilestoneDraft => ({ title: '', amount: '', dueDate: '', deliverables: '' });

function initial(p?: ContractPrefill) {
  return {
    clientName: p?.clientName ?? '',
    companyName: '',
    email: '',
    country: p?.country ?? '',
    billingAddress: '',
    taxIdOrEin: '',
    projectTitle: p?.projectTitle ?? '',
    channel: (p?.channel ?? 'UPWORK_ESCROW') as string,
    contractType: (p?.contractType ?? 'FIXED_MILESTONE') as string,
    totalValue: minorToMajorInput(p?.totalValueCents),
    hourlyRate: '',
    platformFeePercent: String(p?.platformFeePercent ?? (p?.channel && p.channel !== 'UPWORK_ESCROW' ? 0 : 10)),
    sowScopeSummary: p?.sowScopeSummary ?? '',
    outOfScope: (p?.outOfScopeRules ?? []).join('\n'),
    maxRevisions: '2',
    crRate: '',
    status: 'ACTIVE' as string,
    milestones: p?.milestones?.length ? p.milestones : [blankMilestone()],
  };
}
type FormState = ReturnType<typeof initial>;

function SectionTitle({ children, extra }: { children: string; extra?: string }) {
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'baseline', mb: 1.5, mt: 1 }}>
      <Typography variant="overline" color="primary">
        {children}
      </Typography>
      {extra && (
        <Typography variant="caption" color="text.secondary" className="tnum">
          {extra}
        </Typography>
      )}
    </Stack>
  );
}

export function ContractFormModal({
  open,
  onClose,
  prefill,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  prefill?: ContractPrefill;
  onCreated?: (c: ContractDTO) => void;
}) {
  const [f, setF] = useState<FormState>(() => initial(prefill));
  const [errors, setErrors] = useState<FieldErrors>({});
  useEffect(() => {
    if (open) {
      setF(initial(prefill));
      setErrors({});
    }
  }, [open, prefill]);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }));
  const setMs = (i: number, patch: Partial<MilestoneDraft>) =>
    setF((s) => ({ ...s, milestones: s.milestones.map((m, j) => (j === i ? { ...m, ...patch } : m)) }));

  const create = useApiMutation((body: unknown) => api.post<ContractDTO>('/contracts', body), {
    entity: prefill?.sourceBidId ? ['contract', 'bid'] : 'contract',
    success: (c) => `Contract ${c.contractCode} created`,
    onSuccess: (c) => {
      onCreated?.(c);
      onClose();
    },
  });

  const msTotal = f.milestones.reduce((s, m) => s + (majorToMinor(m.amount) || 0), 0);

  const submit = () => {
    const body = {
      ...(prefill?.sourceBidId ? { sourceBidId: prefill.sourceBidId } : {}),
      channel: f.channel as PaymentChannel,
      client: {
        name: f.clientName,
        companyName: optStr(f.companyName),
        email: f.email.trim(),
        country: f.country,
        billingAddress: optStr(f.billingAddress),
        taxIdOrEin: optStr(f.taxIdOrEin),
      },
      projectTitle: f.projectTitle,
      contractType: f.contractType as ContractType,
      totalContractValueCents: majorToMinor(f.totalValue) ?? msTotal,
      hourlyRateCents: majorToMinor(f.hourlyRate),
      platformFeePercent: Number(f.platformFeePercent || 0),
      sowScopeSummary: optStr(f.sowScopeSummary),
      outOfScopeRules: lines(f.outOfScope),
      maxRevisionsAllowed: Number(f.maxRevisions || 0),
      changeRequestRateCents: majorToMinor(f.crRate),
      status: f.status as ContractStatus,
      milestones: f.milestones
        .filter((m) => m.title.trim() || m.amount.trim())
        .map((m) => ({
          title: m.title,
          amountCents: majorToMinor(m.amount) ?? 0,
          dueDate: m.dueDate || undefined,
          deliverables: lines(m.deliverables),
          status: 'PENDING' as const,
        })),
    };
    const v = validate(contractCreateSchema, body);
    if (!v.ok) return setErrors(v.errors);
    setErrors({});
    create.mutate(body, { onError: (err) => setErrors(serverFieldErrors(err)) });
  };

  const tf = (key: keyof FormState, label: string, errKey?: string, extra: Record<string, unknown> = {}) => (
    <TextField
      label={label}
      value={f[key] as string}
      onChange={(e) => set(key, e.target.value as never)}
      error={!!(errKey && errors[errKey])}
      helperText={errKey ? errors[errKey] : undefined}
      {...extra}
    />
  );

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      title={prefill?.sourceBidId ? 'Convert won bid into a contract' : 'New client contract'}
      description="Client record, commercials, statement of work and milestones — with scope-creep guardrails."
      submitLabel="Create contract"
      onSubmit={submit}
      submitting={create.isPending}
      error={errors._form}
    >
      <SectionTitle>Client</SectionTitle>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6, md: 4 }}>{tf('clientName', 'Client name', 'client.name', { autoFocus: true, required: true })}</Grid>
        <Grid size={{ xs: 12, sm: 6, md: 4 }}>{tf('companyName', 'Company', 'client.companyName')}</Grid>
        <Grid size={{ xs: 12, sm: 6, md: 4 }}>{tf('email', 'Email', 'client.email', { type: 'email' })}</Grid>
        <Grid size={{ xs: 12, sm: 6, md: 4 }}>{tf('country', 'Country', 'client.country', { required: true })}</Grid>
        <Grid size={{ xs: 12, md: 8 }}>{tf('taxIdOrEin', 'Tax ID / EIN / VAT', 'client.taxIdOrEin')}</Grid>
        <Grid size={12}>{tf('billingAddress', 'Billing address', 'client.billingAddress', { multiline: true, minRows: 2 })}</Grid>
      </Grid>

      <SectionTitle>Project & commercials</SectionTitle>
      <Grid container spacing={2}>
        <Grid size={12}>{tf('projectTitle', 'Project title', 'projectTitle', { required: true })}</Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField select label="Payment channel" value={f.channel} onChange={(e) => set('channel', e.target.value)}>
            {PAYMENT_CHANNELS.map((c) => (
              <MenuItem key={c} value={c}>
                {humanize(c)}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField select label="Contract type" value={f.contractType} onChange={(e) => set('contractType', e.target.value)}>
            {CONTRACT_TYPES.map((c) => (
              <MenuItem key={c} value={c}>
                {humanize(c)}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField select label="Status" value={f.status} onChange={(e) => set('status', e.target.value)}>
            {CONTRACT_STATUSES.map((c) => (
              <MenuItem key={c} value={c}>
                {statusLabel(c)}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          {tf('totalValue', 'Total value (USD)', 'totalContractValueCents', {
            placeholder: msTotal ? `${(msTotal / 100).toFixed(2)} (sum of milestones)` : '',
            slotProps: { htmlInput: { inputMode: 'decimal' }, inputLabel: { shrink: true } },
          })}
        </Grid>
        <Grid size={{ xs: 6, sm: 4 }}>{tf('hourlyRate', 'Hourly rate (USD)', 'hourlyRateCents', { slotProps: { htmlInput: { inputMode: 'decimal' } } })}</Grid>
        <Grid size={{ xs: 6, sm: 4 }}>{tf('platformFeePercent', 'Platform fee %', 'platformFeePercent', { slotProps: { htmlInput: { inputMode: 'decimal' } } })}</Grid>
        <Grid size={{ xs: 6, sm: 4 }}>{tf('maxRevisions', 'Max revisions', 'maxRevisionsAllowed', { slotProps: { htmlInput: { inputMode: 'numeric' } } })}</Grid>
        <Grid size={{ xs: 6, sm: 8 }}>{tf('crRate', 'Change-request rate (USD/hr)', 'changeRequestRateCents', { slotProps: { htmlInput: { inputMode: 'decimal' } } })}</Grid>
      </Grid>

      <SectionTitle>Statement of work</SectionTitle>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>{tf('sowScopeSummary', 'Scope summary', 'sowScopeSummary', { multiline: true, minRows: 5 })}</Grid>
        <Grid size={{ xs: 12, md: 6 }}>{tf('outOfScope', 'Out-of-scope rules (one per line)', 'outOfScopeRules', { multiline: true, minRows: 5 })}</Grid>
      </Grid>

      <SectionTitle extra={`Total ${formatUSD(msTotal)}`}>Milestones</SectionTitle>
      <Stack spacing={1.5}>
        {f.milestones.map((m, i) => (
          <Card key={i} sx={{ p: 2, bgcolor: 'background.default', boxShadow: 'none' }}>
            <Grid container spacing={1.5}>
              <Grid size={{ xs: 12, md: 6 }}>
                <TextField
                  label={`Milestone ${i + 1} title`}
                  value={m.title}
                  onChange={(e) => setMs(i, { title: e.target.value })}
                  error={!!errors[`milestones.${i}.title`]}
                  helperText={errors[`milestones.${i}.title`]}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <TextField
                  label="Amount (USD)"
                  value={m.amount}
                  onChange={(e) => setMs(i, { amount: e.target.value })}
                  error={!!errors[`milestones.${i}.amountCents`]}
                  helperText={errors[`milestones.${i}.amountCents`]}
                  slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <TextField label="Due date" type="date" value={m.dueDate} onChange={(e) => setMs(i, { dueDate: e.target.value })} slotProps={{ inputLabel: { shrink: true } }} />
              </Grid>
              <Grid size={{ xs: 11 }}>
                <TextField label="Deliverables (one per line)" multiline minRows={2} value={m.deliverables} onChange={(e) => setMs(i, { deliverables: e.target.value })} />
              </Grid>
              <Grid size={{ xs: 1 }} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Tooltip title="Remove milestone">
                  <IconButton
                    aria-label={`Remove milestone ${i + 1}`}
                    color="error"
                    onClick={() => setF((s) => ({ ...s, milestones: s.milestones.filter((_, j) => j !== i) }))}
                  >
                    <DeleteOutlineRounded />
                  </IconButton>
                </Tooltip>
              </Grid>
            </Grid>
          </Card>
        ))}
        <Box>
          <Button startIcon={<AddRounded />} onClick={() => setF((s) => ({ ...s, milestones: [...s.milestones, blankMilestone()] }))} disabled={f.milestones.length >= 30}>
            Add milestone
          </Button>
        </Box>
      </Stack>
    </FormDialog>
  );
}
