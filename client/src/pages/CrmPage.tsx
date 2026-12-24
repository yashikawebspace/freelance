import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Card,
  CardActionArea,
  CardContent,
  Divider,
  Grid,
  IconButton,
  LinearProgress,
  MenuItem,
  Skeleton,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  type Theme,
} from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import HandshakeRounded from '@mui/icons-material/HandshakeRounded';
import ShieldRounded from '@mui/icons-material/ShieldRounded';
import EventRounded from '@mui/icons-material/EventRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import {
  CONTRACT_STATUSES,
  MILESTONE_STATUSES,
  milestoneInputSchema,
  type ContractDTO,
  type ContractStatus,
  type MilestoneDTO,
  type MilestoneStatus,
} from '@fos/shared';
import { contractQuery, contractsInfinite, flatPages } from '../api/queries.ts';
import { useApiMutation } from '../api/mutations.ts';
import { api, errorMessage } from '../lib/api.ts';
import { formatDate, formatUSD, humanize } from '../lib/format.ts';
import { lines, majorToMinor, validate, type FieldErrors } from '../lib/forms.ts';
import { EmptyState, KeyValue, LoadMore, PageHeader } from '../components/kit/layout.tsx';
import { StatusChip, statusLabel } from '../components/kit/status.tsx';
import { ConfirmDialog, FormDialog } from '../components/kit/dialogs.tsx';
import { SkeletonList } from '../components/kit/feedback.tsx';
import { ContractFormModal, type ContractPrefill } from '../components/crm/ContractFormModal.tsx';
import { SowDraftModal } from '../components/crm/SowDraftModal.tsx';

type Filter = ContractStatus | 'ALL';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'DRAFT_SOW', label: 'Draft' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'DISPUTED', label: 'Disputed' },
];

const paidPct = (c: ContractDTO) => (c.totalContractValueCents > 0 ? Math.min(100, (c.paidCents / c.totalContractValueCents) * 100) : 0);

// ───────────────────────── list ─────────────────────────
const ContractCard = memo(function ContractCard({ c, selected, onSelect }: { c: ContractDTO; selected: boolean; onSelect: (id: string) => void }) {
  const pct = paidPct(c);
  return (
    <Card
      sx={(t) => ({
        borderColor: selected ? t.vars.palette.primary.main : t.vars.palette.divider,
        borderWidth: selected ? 2 : 1,
        bgcolor: selected ? `rgba(${t.vars.palette.primary.mainChannel} / 0.04)` : undefined,
      })}
    >
      <CardActionArea onClick={() => onSelect(c.id)} aria-pressed={selected} aria-label={`Open contract ${c.contractCode}`}>
        <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, letterSpacing: '0.02em' }} noWrap>
              {c.contractCode} · {humanize(c.channel)}
            </Typography>
            <StatusChip status={c.status} />
          </Stack>
          <Typography variant="subtitle2" noWrap>
            {c.client.companyName || c.client.name}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap sx={{ mb: 1.5 }}>
            {c.projectTitle}
          </Typography>
          <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.75 }}>
            <Typography variant="body2" className="tnum" sx={{ fontWeight: 700 }}>
              {formatUSD(c.totalContractValueCents)}
            </Typography>
            <Typography variant="caption" color="text.secondary" className="tnum">
              {Math.round(pct)}% paid · {c.platformFeePercent}% fee
            </Typography>
          </Stack>
          <LinearProgress variant="determinate" value={pct} color={pct >= 100 ? 'success' : 'primary'} aria-label="Paid progress" />
        </CardContent>
      </CardActionArea>
    </Card>
  );
});

// ───────────────────────── milestones ─────────────────────────
function AddMilestoneDialog({ contractId, open, onClose }: { contractId: string; open: boolean; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [deliverables, setDeliverables] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  useEffect(() => {
    if (open) {
      setTitle('');
      setAmount('');
      setDueDate('');
      setDeliverables('');
      setErrors({});
    }
  }, [open]);
  const add = useApiMutation((body: unknown) => api.post<ContractDTO>(`/contracts/${contractId}/milestones`, body), {
    entity: 'contract',
    success: 'Milestone added',
    onSuccess: onClose,
  });
  const submit = () => {
    const body = { title, amountCents: majorToMinor(amount) ?? Number.NaN, dueDate: dueDate || undefined, deliverables: lines(deliverables), status: 'PENDING' };
    const v = validate(milestoneInputSchema, body);
    if (!v.ok) return setErrors(v.errors);
    setErrors({});
    add.mutate(body);
  };
  return (
    <FormDialog open={open} onClose={onClose} title="Add milestone" submitLabel="Add milestone" onSubmit={submit} submitting={add.isPending}>
      <Grid container spacing={2}>
        <Grid size={12}>
          <TextField label="Title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} error={!!errors.title} helperText={errors.title} />
        </Grid>
        <Grid size={{ xs: 6 }}>
          <TextField
            label="Amount (USD)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            error={!!errors.amountCents}
            helperText={errors.amountCents}
            slotProps={{ htmlInput: { inputMode: 'decimal' } }}
          />
        </Grid>
        <Grid size={{ xs: 6 }}>
          <TextField label="Due date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        </Grid>
        <Grid size={12}>
          <TextField label="Deliverables (one per line)" multiline minRows={3} value={deliverables} onChange={(e) => setDeliverables(e.target.value)} />
        </Grid>
      </Grid>
    </FormDialog>
  );
}

function MilestoneItem({ c, m, index }: { c: ContractDTO; m: MilestoneDTO; index: number }) {
  const navigate = useNavigate();
  const [confirmDel, setConfirmDel] = useState(false);
  const patch = useApiMutation((status: MilestoneStatus) => api.patch<ContractDTO>(`/contracts/${c.id}/milestones/${m.id}`, { status }), {
    entity: 'contract',
    success: 'Milestone updated',
  });
  const del = useApiMutation(() => api.del<ContractDTO>(`/contracts/${c.id}/milestones/${m.id}`), { entity: 'contract', success: 'Milestone removed' });
  const pct = c.totalContractValueCents ? Math.round((m.amountCents / c.totalContractValueCents) * 100) : 0;
  const invoiced = !!(m.proformaInvoiceId || m.finalInvoiceId);
  const active = m.status === 'IN_PROGRESS' || m.status === 'SUBMITTED';

  return (
    <Box
      sx={(t) => ({
        p: 2,
        borderRadius: 3,
        border: `1px solid ${active ? t.vars.palette.primary.main : t.vars.palette.divider}`,
        bgcolor: m.status === 'PAID' ? `rgba(${t.vars.palette.success.mainChannel} / 0.05)` : 'background.paper',
      })}
    >
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ justifyContent: 'space-between' }}>
        <Stack direction="row" spacing={1.5} sx={{ minWidth: 0, flex: 1 }}>
          <Box
            sx={(t) => ({
              width: 30,
              height: 30,
              borderRadius: '50%',
              flexShrink: 0,
              display: 'grid',
              placeItems: 'center',
              fontWeight: 800,
              fontSize: 13,
              bgcolor: m.status === 'PAID' ? t.vars.palette.success.main : `rgba(${t.vars.palette.primary.mainChannel} / 0.12)`,
              color: m.status === 'PAID' ? t.vars.palette.success.contrastText : t.vars.palette.primary.main,
            })}
          >
            {index + 1}
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
              <Typography variant="subtitle2">{m.title}</Typography>
              <StatusChip status={m.status} />
            </Stack>
            <Stack direction="row" spacing={2} sx={{ mt: 0.5, flexWrap: 'wrap', rowGap: 0.5, color: 'text.secondary' }}>
              <Typography variant="body2" className="tnum" sx={{ fontWeight: 700, color: 'text.primary' }}>
                {formatUSD(m.amountCents)}
                {pct ? (
                  <Typography component="span" variant="caption" color="text.secondary">
                    {' '}
                    · {pct}%
                  </Typography>
                ) : null}
              </Typography>
              <Typography variant="body2" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                <EventRounded sx={{ fontSize: 16 }} />
                {m.dueDate ? formatDate(m.dueDate) : 'No due date'}
              </Typography>
              {m.finalInvoiceId ? (
                <Typography variant="body2">Final invoice issued</Typography>
              ) : m.proformaInvoiceId ? (
                <Typography variant="body2">Proforma issued</Typography>
              ) : null}
            </Stack>
            {m.deliverables.length > 0 && (
              <Box component="ul" sx={{ m: 0, mt: 1, pl: 2.25, color: 'text.secondary' }}>
                {m.deliverables.slice(0, 5).map((d, i) => (
                  <Typography component="li" variant="body2" key={i}>
                    {d}
                  </Typography>
                ))}
              </Box>
            )}
          </Box>
        </Stack>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', flexShrink: 0, flexWrap: 'wrap', rowGap: 1 }}>
          <TextField
            select
            size="small"
            label="Status"
            value={m.status}
            disabled={patch.isPending}
            onChange={(e) => patch.mutate(e.target.value as MilestoneStatus)}
            sx={{ width: 150 }}
            fullWidth={false}
          >
            {MILESTONE_STATUSES.map((s) => (
              <MenuItem key={s} value={s}>
                {statusLabel(s)}
              </MenuItem>
            ))}
          </TextField>
          {m.finalInvoiceId ? (
            <Button variant="outlined" size="small" onClick={() => navigate(`/invoices?invoice=${m.finalInvoiceId}`)} endIcon={<ArrowForwardRounded />}>
              View invoice
            </Button>
          ) : m.proformaInvoiceId ? (
            <Button variant="outlined" color="success" size="small" onClick={() => navigate(`/invoices?invoice=${m.proformaInvoiceId}`)} endIcon={<ArrowForwardRounded />}>
              Open proforma
            </Button>
          ) : (
            <Button
              variant="contained"
              size="small"
              startIcon={<ReceiptLongRounded />}
              onClick={() => navigate(`/invoices?new=PROFORMA&contract=${c.id}&milestone=${m.id}`)}
            >
              Create proforma
            </Button>
          )}
          {!invoiced && (
            <Tooltip title="Delete milestone">
              <IconButton size="small" color="error" aria-label={`Delete milestone ${m.title}`} onClick={() => setConfirmDel(true)}>
                <DeleteOutlineRounded fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
      </Stack>
      <ConfirmDialog
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        onConfirm={() => del.mutate(undefined, { onSettled: () => setConfirmDel(false) })}
        title="Delete milestone?"
        body={`"${m.title}" will be removed from ${c.contractCode}. This cannot be undone.`}
        confirmLabel="Delete"
        danger
        loading={del.isPending}
      />
    </Box>
  );
}

// ───────────────────────── detail ─────────────────────────
function InfoCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Box sx={(t) => ({ p: 2, borderRadius: 3, bgcolor: t.vars.palette.background.default, border: `1px solid ${t.vars.palette.divider}`, height: '100%' })}>
      <Typography variant="overline" color="text.secondary">
        {title}
      </Typography>
      {children}
    </Box>
  );
}

function DetailSkeleton() {
  return (
    <Card>
      <CardContent>
        <Skeleton width="30%" />
        <Skeleton width="55%" height={36} />
        <Skeleton width="40%" sx={{ mb: 2 }} />
        <Grid container spacing={2} sx={{ mb: 2 }}>
          {[0, 1, 2].map((i) => (
            <Grid key={i} size={{ xs: 12, md: 4 }}>
              <Skeleton variant="rounded" height={130} />
            </Grid>
          ))}
        </Grid>
        <SkeletonList rows={3} height={92} />
      </CardContent>
    </Card>
  );
}

function ContractDetail({ id }: { id: string }) {
  const navigate = useNavigate();
  const { data: c, isPending, isError, error } = useQuery(contractQuery(id));
  const [adding, setAdding] = useState(false);
  const setStatus = useApiMutation((status: ContractStatus) => api.patch<ContractDTO>(`/contracts/${id}`, { status }), {
    entity: 'contract',
    success: 'Contract updated',
  });

  if (isPending) return <DetailSkeleton />;
  if (isError || !c)
    return (
      <Card>
        <EmptyState title="Could not load contract" body={errorMessage(error)} />
      </Card>
    );

  const outstanding = Math.max(0, c.totalContractValueCents - c.paidCents);
  const pct = paidPct(c);

  return (
    <Card>
      <CardContent sx={{ p: { xs: 2, md: 3 } }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { sm: 'flex-start' } }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="overline" color="primary">
              {c.contractCode} · {humanize(c.contractType)}
            </Typography>
            <Typography variant="h5">{c.client.companyName || c.client.name}</Typography>
            <Typography variant="body2" color="text.secondary">
              {c.projectTitle}
            </Typography>
          </Box>
          <Stack direction="row" spacing={1} sx={{ flexShrink: 0, alignItems: 'center' }}>
            <TextField
              select
              size="small"
              label="Contract status"
              value={c.status}
              disabled={setStatus.isPending}
              onChange={(e) => setStatus.mutate(e.target.value as ContractStatus)}
              sx={{ width: 160 }}
              fullWidth={false}
            >
              {CONTRACT_STATUSES.map((s) => (
                <MenuItem key={s} value={s}>
                  {statusLabel(s)}
                </MenuItem>
              ))}
            </TextField>
            <Button variant="contained" startIcon={<ReceiptLongRounded />} onClick={() => navigate(`/invoices?new=PROFORMA&contract=${c.id}`)}>
              Invoice
            </Button>
          </Stack>
        </Stack>

        <Grid container spacing={2} sx={{ mt: 2 }}>
          <Grid size={{ xs: 12, md: 4 }}>
            <InfoCard title="Client">
              <KeyValue k="Name" v={c.client.name} />
              {c.client.email && <KeyValue k="Email" v={c.client.email} />}
              <KeyValue k="Country" v={c.client.country} />
              {c.client.taxIdOrEin && <KeyValue k="Tax ID" v={c.client.taxIdOrEin} />}
            </InfoCard>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <InfoCard title="Commercials">
              <KeyValue k="Channel" v={humanize(c.channel)} />
              <KeyValue k="Value" v={formatUSD(c.totalContractValueCents)} />
              {c.hourlyRateCents ? <KeyValue k="Rate" v={`${formatUSD(c.hourlyRateCents)}/hr`} /> : null}
              <KeyValue k="Platform fee" v={`${c.platformFeePercent}%`} />
            </InfoCard>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <InfoCard title="Progress">
              <KeyValue k="Paid" v={<Box component="span" sx={{ color: 'success.main' }}>{formatUSD(c.paidCents)}</Box>} />
              <KeyValue k="Outstanding" v={formatUSD(outstanding)} />
              <KeyValue k="Revisions" v={`${c.maxRevisionsAllowed} max`} />
              <LinearProgress variant="determinate" value={pct} color={pct >= 100 ? 'success' : 'primary'} sx={{ mt: 1 }} aria-label="Paid progress" />
            </InfoCard>
          </Grid>
        </Grid>

        <Divider sx={{ my: 3 }} />

        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
          <Box>
            <Typography variant="h6">Milestones</Typography>
            <Typography variant="body2" color="text.secondary">
              Invoice each milestone as a proforma, then convert it to an export invoice once paid.
            </Typography>
          </Box>
          <Button startIcon={<AddRounded />} onClick={() => setAdding(true)}>
            Add milestone
          </Button>
        </Stack>
        {c.milestones.length === 0 ? (
          <Box sx={(t) => ({ border: `1px dashed ${t.vars.palette.divider}`, borderRadius: 3 })}>
            <EmptyState
              icon={<EventRounded />}
              title="No milestones yet"
              body="Add milestones to plan delivery and invoice them as proformas."
              action={
                <Button variant="outlined" startIcon={<AddRounded />} onClick={() => setAdding(true)}>
                  Add milestone
                </Button>
              }
            />
          </Box>
        ) : (
          <Stack spacing={1.5}>
            {c.milestones.map((m, i) => (
              <MilestoneItem key={m.id} c={c} m={m} index={i} />
            ))}
          </Stack>
        )}

        {c.sowScopeSummary && (
          <Box sx={{ mt: 3 }}>
            <Typography variant="h6" sx={{ mb: 1 }}>
              Scope of work
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap', lineHeight: 1.75 }}>
              {c.sowScopeSummary}
            </Typography>
          </Box>
        )}

        <Alert severity="warning" variant="outlined" icon={<ShieldRounded />} sx={{ mt: 3, alignItems: 'flex-start' }}>
          <AlertTitle>Scope-creep protection</AlertTitle>
          <Stack spacing={0.5}>
            {c.outOfScopeRules.map((r, i) => (
              <Typography key={i} variant="body2">
                • {r}
              </Typography>
            ))}
            {c.changeRequestRateCents ? (
              <Typography variant="body2">
                • Work outside the listed milestones requires a Change Request billed at <strong className="tnum">{formatUSD(c.changeRequestRateCents)}/hr</strong>.
              </Typography>
            ) : null}
            <Typography variant="body2">• Maximum {c.maxRevisionsAllowed} revision rounds per milestone.</Typography>
          </Stack>
        </Alert>

        <Typography variant="caption" color="text.disabled" component="div" sx={{ mt: 2 }}>
          Created {formatDate(c.createdAt)} · updated {formatDate(c.updatedAt)}
        </Typography>
      </CardContent>
      <AddMilestoneDialog contractId={c.id} open={adding} onClose={() => setAdding(false)} />
    </Card>
  );
}

// ───────────────────────── page ─────────────────────────
export default function CrmPage() {
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [newOpen, setNewOpen] = useState(false);
  const [sowOpen, setSowOpen] = useState(false);
  const [prefill, setPrefill] = useState<ContractPrefill | undefined>();
  const isDesktop = useMediaQuery((t: Theme) => t.breakpoints.up('lg'));
  const detailRef = useRef<HTMLDivElement>(null);

  const filters = useMemo(() => ({ status: filter === 'ALL' ? undefined : filter }), [filter]);
  const q = useInfiniteQuery(contractsInfinite(filters));
  const contracts = useMemo(() => flatPages(q.data), [q.data]);
  const selected = params.get('contract') ?? contracts[0]?.id ?? null;

  const newParam = params.get('new');
  const sowParam = params.get('sow');
  useEffect(() => {
    if (newParam === '1') {
      setPrefill(undefined);
      setNewOpen(true);
    }
    if (sowParam === '1') setSowOpen(true);
    if (newParam || sowParam) {
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          n.delete('new');
          n.delete('sow');
          return n;
        },
        { replace: true },
      );
    }
  }, [newParam, sowParam, setParams]);

  const select = (id: string) => {
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        n.set('contract', id);
        return n;
      },
      { replace: true },
    );
    if (!isDesktop) requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  return (
    <Box>
      <PageHeader
        title="Clients & contracts"
        subtitle="Every active deal with its scope, milestones and payment progress — and one click to invoice."
        actions={
          <>
            <Button variant="outlined" color="secondary" startIcon={<AutoAwesomeRounded />} onClick={() => setSowOpen(true)}>
              AI SOW draft
            </Button>
            <Button
              variant="contained"
              startIcon={<AddRounded />}
              onClick={() => {
                setPrefill(undefined);
                setNewOpen(true);
              }}
            >
              New contract
            </Button>
          </>
        }
      />

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Card sx={{ mb: 2 }}>
            <Tabs
              value={filter}
              onChange={(_e, v: Filter) => setFilter(v)}
              variant="scrollable"
              scrollButtons="auto"
              aria-label="Filter contracts by status"
              sx={{ px: 1 }}
            >
              {FILTERS.map((f) => (
                <Tab key={f.value} value={f.value} label={f.label} />
              ))}
            </Tabs>
          </Card>
          {q.isPending ? (
            <SkeletonList rows={4} height={142} />
          ) : q.isError ? (
            <Alert severity="error">Could not load contracts — {errorMessage(q.error)}</Alert>
          ) : contracts.length === 0 ? (
            <Card>
              <EmptyState
                icon={<HandshakeRounded />}
                title={filter === 'ALL' ? 'No contracts yet' : `No ${statusLabel(filter).toLowerCase()} contracts`}
                body="Convert a won bid from Bids & ROI, or create a contract manually."
                action={
                  <Button variant="contained" startIcon={<AddRounded />} onClick={() => setNewOpen(true)}>
                    New contract
                  </Button>
                }
              />
            </Card>
          ) : (
            <Stack spacing={1.5} sx={{ maxHeight: { lg: 'calc(100vh - 250px)' }, overflowY: { lg: 'auto' }, pr: { lg: 0.5 } }}>
              {contracts.map((c) => (
                <ContractCard key={c.id} c={c} selected={c.id === selected} onSelect={select} />
              ))}
              <LoadMore hasNext={q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
            </Stack>
          )}
        </Grid>
        <Grid size={{ xs: 12, lg: 8 }} ref={detailRef} sx={{ scrollMarginTop: 80 }}>
          {selected ? (
            <ContractDetail key={selected} id={selected} />
          ) : (
            !q.isPending && (
              <Card>
                <EmptyState icon={<HandshakeRounded />} title="Select a contract" body="Pick a contract on the left to see its milestones and scope." />
              </Card>
            )
          )}
        </Grid>
      </Grid>

      <ContractFormModal
        open={newOpen}
        prefill={prefill}
        onClose={() => {
          setNewOpen(false);
          setPrefill(undefined);
        }}
        onCreated={(c) => select(c.id)}
      />
      <SowDraftModal
        open={sowOpen}
        onClose={() => setSowOpen(false)}
        onApply={(p) => {
          setPrefill(p);
          setNewOpen(true);
        }}
      />
    </Box>
  );
}
