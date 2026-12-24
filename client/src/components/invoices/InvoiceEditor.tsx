import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Skeleton,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import {
  computeInvoiceTotals,
  DEFAULT_SAC_CODE,
  invoiceCreateSchema,
  invoicePatchSchema,
  type ExporterDetailsDTO,
  type InvoiceDTO,
  type InvoiceType,
} from '@fos/shared';
import { contractQuery, contractsInfinite, flatPages, fxQuery, settingsQuery } from '../../api/queries.ts';
import { useApiMutation } from '../../api/mutations.ts';
import { api } from '../../lib/api.ts';
import { addDays, formatUSD, toDateInput } from '../../lib/format.ts';
import { majorToMinor, minorToMajorInput, optStr, serverFieldErrors, validate, type FieldErrors } from '../../lib/forms.ts';
import { InvoicePaper, type PaperData } from './InvoicePaper.tsx';

interface ItemDraft {
  description: string;
  sacCode: string;
  quantity: string;
  unitPrice: string;
}
const blankItem = (): ItemDraft => ({ description: '', sacCode: DEFAULT_SAC_CODE, quantity: '1', unitPrice: '' });

const EMPTY_EXPORTER: ExporterDetailsDTO = {
  legalName: '',
  tradeName: '',
  address: '',
  gstin: '',
  lutReferenceNumber: '',
  panNumber: '',
  sacCode: DEFAULT_SAC_CODE,
  bankName: '',
  accountNumber: '',
  ifscCode: '',
  swiftCode: '',
  achRoutingNumber: '',
  wiseOrPayoneerEmail: '',
};

export type EditorMode =
  | { kind: 'create'; invoiceType: InvoiceType; contractId?: string; milestoneId?: string }
  | { kind: 'edit'; invoice: InvoiceDTO };

/** Create a proforma / export invoice, or edit a draft/sent proforma — with a live A4 preview. */
export function InvoiceEditor({ mode, onDone, onCancel }: { mode: EditorMode; onDone: (inv: InvoiceDTO) => void; onCancel: () => void }) {
  const editing = mode.kind === 'edit' ? mode.invoice : null;
  const [invoiceType, setInvoiceType] = useState<InvoiceType>(editing?.invoiceType ?? (mode.kind === 'create' ? mode.invoiceType : 'PROFORMA'));
  const [contractId, setContractId] = useState(editing?.contractId ?? (mode.kind === 'create' ? (mode.contractId ?? '') : ''));
  const [milestoneId, setMilestoneId] = useState(editing?.milestoneId ?? (mode.kind === 'create' ? (mode.milestoneId ?? '') : ''));
  const [dueDate, setDueDate] = useState(editing ? toDateInput(editing.dueDate) : addDays(7));
  const [validUntil, setValidUntil] = useState(editing ? toDateInput(editing.validUntil) : addDays(7));
  const [discount, setDiscount] = useState(editing ? minorToMajorInput(editing.discountCents || undefined) : '');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [items, setItems] = useState<ItemDraft[]>(
    editing
      ? editing.lineItems.map((li) => ({ description: li.description, sacCode: li.sacCode, quantity: String(li.quantity), unitPrice: minorToMajorInput(li.unitPriceCents) }))
      : [blankItem()],
  );
  const [errors, setErrors] = useState<FieldErrors>({});

  const contractsQ = useInfiniteQuery({ ...contractsInfinite({}), enabled: !editing });
  const contracts = useMemo(() => flatPages(contractsQ.data), [contractsQ.data]);
  const contractQ = useQuery({ ...contractQuery(contractId), enabled: !!contractId });
  const settingsQ = useQuery(settingsQuery());
  const fxQ = useQuery(fxQuery());
  const contract = contractQ.data;

  // Default to the first contract when creating with none preselected.
  useEffect(() => {
    if (!editing && !contractId && contracts[0]) setContractId(contracts[0].id);
  }, [contracts, contractId, editing]);

  // Prefill a line item from the chosen milestone (only while items are untouched).
  useEffect(() => {
    if (editing || !contract || !milestoneId) return;
    const m = contract.milestones.find((x) => x.id === milestoneId);
    if (!m) return;
    setItems((cur) =>
      cur.length === 1 && !cur[0]!.description && !cur[0]!.unitPrice
        ? [
            {
              description: `${m.title}${m.deliverables.length ? `\n${m.deliverables.slice(0, 3).join(' • ')}` : ''}`,
              sacCode: DEFAULT_SAC_CODE,
              quantity: '1',
              unitPrice: minorToMajorInput(m.amountCents),
            },
          ]
        : cur,
    );
  }, [contract, milestoneId, editing]);

  const parsedItems = items.map((it) => ({
    description: it.description,
    sacCode: optStr(it.sacCode),
    quantity: Number(it.quantity),
    unitPriceCents: majorToMinor(it.unitPrice) ?? Number.NaN,
  }));
  const totals = computeInvoiceTotals(
    parsedItems.map((p) => ({ ...p, quantity: Number.isFinite(p.quantity) ? p.quantity : 0, unitPriceCents: Number.isFinite(p.unitPriceCents) ? p.unitPriceCents : 0 })),
    majorToMinor(discount) || 0,
    0,
  );

  const fxRate = editing?.fxRateReferenceINR ?? fxQ.data?.rate ?? 0;
  const ms = contract?.milestones.find((m) => m.id === milestoneId);
  const preview: PaperData | null =
    editing || contract
      ? {
          invoiceNumber: editing?.invoiceNumber ?? `${invoiceType === 'PROFORMA' ? 'PI' : 'INV'}-•••• (assigned on save)`,
          invoiceType,
          status: editing?.status ?? 'PREVIEW',
          issueDate: editing?.issueDate ?? new Date().toISOString(),
          dueDate: dueDate || undefined,
          validUntil: validUntil || undefined,
          contractCode: editing?.contractCode ?? contract?.contractCode ?? '',
          channel: editing?.channel ?? contract?.channel ?? 'WISE',
          milestoneLabel: ms ? `M${(contract?.milestones.indexOf(ms) ?? 0) + 1}` : undefined,
          client: editing?.client ?? contract!.client,
          exporterDetails: editing?.exporterDetails ?? settingsQ.data?.exporter ?? EMPTY_EXPORTER,
          lineItems: totals.lineItems,
          subtotalCents: totals.subtotalCents,
          discountCents: totals.discountCents,
          taxPercent: 0,
          grossTotalCents: totals.grossTotalCents,
          fxRateReferenceINR: fxRate,
          notes: notes || undefined,
        }
      : null;

  const save = useApiMutation(
    (body: unknown) => (editing ? api.patch<InvoiceDTO>(`/invoices/${editing.id}`, body) : api.post<InvoiceDTO>('/invoices', body)),
    {
      entity: ['invoice', 'contract'],
      success: (inv) => (editing ? `${inv.invoiceNumber} updated` : `${inv.invoiceNumber} created`),
      onSuccess: onDone,
    },
  );

  const setItem = (i: number, patch: Partial<ItemDraft>) => setItems((cur) => cur.map((it, j) => (j === i ? { ...it, ...patch } : it)));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (save.isPending) return;
    const lineItems = parsedItems.map((p) => ({ ...p, sacCode: p.sacCode || undefined }));
    const common = {
      dueDate,
      validUntil: invoiceType === 'PROFORMA' && validUntil ? validUntil : undefined,
      lineItems,
      discountCents: majorToMinor(discount) ?? 0,
      notes: optStr(notes),
    };
    const body = editing ? common : { ...common, invoiceType, contractId, milestoneId: milestoneId || undefined };
    const v = validate(editing ? invoicePatchSchema : invoiceCreateSchema, body);
    if (!v.ok) return setErrors(v.errors);
    setErrors({});
    save.mutate(body, { onError: (err) => setErrors(serverFieldErrors(err)) });
  };

  const usd = { input: { startAdornment: <InputAdornment position="start">$</InputAdornment> }, htmlInput: { inputMode: 'decimal' as const } };
  const noContracts = !editing && contractsQ.isSuccess && contracts.length === 0;

  return (
    <Grid container spacing={2.5}>
      <Grid size={{ xs: 12, xl: 5 }}>
        <Card component="form" onSubmit={submit} noValidate>
          <CardContent sx={{ p: { xs: 2, md: 3 } }}>
            <Typography variant="overline" color="primary">
              {editing ? 'Edit proforma' : 'New invoice'}
            </Typography>
            <Typography variant="h6" sx={{ mb: 2 }}>
              {editing ? editing.invoiceNumber : invoiceType === 'PROFORMA' ? 'Proforma (advance request)' : 'Export tax invoice'}
            </Typography>

            {!editing && (
              <ToggleButtonGroup
                exclusive
                fullWidth
                size="small"
                value={invoiceType}
                onChange={(_e, v: InvoiceType | null) => v && setInvoiceType(v)}
                aria-label="Invoice type"
                sx={{ mb: 2.5 }}
              >
                <ToggleButton value="PROFORMA" color="warning">
                  Proforma
                </ToggleButton>
                <ToggleButton value="FINAL_EXPORT_INVOICE" color="success">
                  Export invoice
                </ToggleButton>
              </ToggleButtonGroup>
            )}

            {noContracts && (
              <Alert severity="info" sx={{ mb: 2 }}>
                Create a client contract first — invoices are issued against contracts.
              </Alert>
            )}

            <Grid container spacing={2}>
              {!editing && (
                <>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      select
                      label="Contract"
                      value={contracts.some((c) => c.id === contractId) || contract ? contractId : ''}
                      onChange={(e) => {
                        setContractId(e.target.value);
                        setMilestoneId('');
                      }}
                      error={!!errors.contractId}
                      helperText={errors.contractId ?? (contractsQ.isPending ? 'Loading contracts…' : undefined)}
                    >
                      {contract && !contracts.some((c) => c.id === contract.id) && (
                        <MenuItem value={contract.id}>
                          {contract.contractCode} — {contract.client.companyName || contract.client.name}
                        </MenuItem>
                      )}
                      {contracts.map((c) => (
                        <MenuItem key={c.id} value={c.id}>
                          {c.contractCode} — {c.client.companyName || c.client.name}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField select label="Milestone (optional)" value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)} disabled={!contract}>
                      <MenuItem value="">
                        <em>None</em>
                      </MenuItem>
                      {(contract?.milestones ?? []).map((m, i) => (
                        <MenuItem key={m.id} value={m.id} disabled={!!m.finalInvoiceId || (invoiceType === 'PROFORMA' && !!m.proformaInvoiceId)}>
                          M{i + 1}: {m.title.slice(0, 40)} ({formatUSD(m.amountCents)})
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                </>
              )}
              <Grid size={{ xs: 6 }}>
                <TextField label="Due date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} error={!!errors.dueDate} helperText={errors.dueDate} slotProps={{ inputLabel: { shrink: true } }} />
              </Grid>
              {invoiceType === 'PROFORMA' && (
                <Grid size={{ xs: 6 }}>
                  <TextField
                    label="Valid until"
                    type="date"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    error={!!errors.validUntil}
                    helperText={errors.validUntil}
                    slotProps={{ inputLabel: { shrink: true } }}
                  />
                </Grid>
              )}
            </Grid>

            <Divider sx={{ my: 2.5 }} />
            <Typography variant="subtitle2" sx={{ mb: 1.5 }}>
              Line items
            </Typography>
            <Stack spacing={1.5}>
              {items.map((it, i) => (
                <Box key={i} sx={(t) => ({ p: 1.5, borderRadius: 2.5, bgcolor: t.vars.palette.background.default, border: `1px solid ${t.vars.palette.divider}` })}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
                    <TextField
                      label={`Item ${i + 1} description`}
                      multiline
                      minRows={2}
                      value={it.description}
                      onChange={(e) => setItem(i, { description: e.target.value })}
                      error={!!errors[`lineItems.${i}.description`]}
                      helperText={errors[`lineItems.${i}.description`]}
                    />
                    <Tooltip title="Remove item">
                      <span>
                        <IconButton aria-label={`Remove item ${i + 1}`} color="error" disabled={items.length === 1} onClick={() => setItems((cur) => cur.filter((_, j) => j !== i))}>
                          <DeleteOutlineRounded />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </Stack>
                  <Grid container spacing={1.5} sx={{ mt: 0.5 }}>
                    <Grid size={{ xs: 4 }}>
                      <TextField label="SAC" value={it.sacCode} onChange={(e) => setItem(i, { sacCode: e.target.value })} />
                    </Grid>
                    <Grid size={{ xs: 3 }}>
                      <TextField
                        label="Qty / hrs"
                        value={it.quantity}
                        onChange={(e) => setItem(i, { quantity: e.target.value })}
                        error={!!errors[`lineItems.${i}.quantity`]}
                        helperText={errors[`lineItems.${i}.quantity`]}
                        slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                      />
                    </Grid>
                    <Grid size={{ xs: 5 }}>
                      <TextField
                        label="Rate"
                        value={it.unitPrice}
                        onChange={(e) => setItem(i, { unitPrice: e.target.value })}
                        error={!!errors[`lineItems.${i}.unitPriceCents`]}
                        helperText={errors[`lineItems.${i}.unitPriceCents`]}
                        slotProps={usd}
                      />
                    </Grid>
                  </Grid>
                </Box>
              ))}
              <Box>
                <Button startIcon={<AddRounded />} onClick={() => setItems((c) => [...c, blankItem()])} disabled={items.length >= 50}>
                  Add line item
                </Button>
              </Box>
              {errors.lineItems && (
                <Typography variant="caption" color="error">
                  {errors.lineItems}
                </Typography>
              )}
            </Stack>

            <Divider sx={{ my: 2.5 }} />
            <Grid container spacing={2} sx={{ alignItems: 'center' }}>
              <Grid size={{ xs: 6 }}>
                <TextField label="Discount" value={discount} onChange={(e) => setDiscount(e.target.value)} error={!!errors.discountCents} helperText={errors.discountCents} slotProps={usd} />
              </Grid>
              <Grid size={{ xs: 6 }} sx={{ textAlign: 'right' }}>
                <Typography variant="caption" color="text.secondary">
                  Total payable
                </Typography>
                <Typography className="tnum" sx={{ fontSize: 24, fontWeight: 800, color: 'primary.main' }}>
                  {formatUSD(totals.grossTotalCents)}
                </Typography>
              </Grid>
              <Grid size={12}>
                <TextField label="Notes (printed on invoice)" multiline minRows={2} value={notes} onChange={(e) => setNotes(e.target.value)} error={!!errors.notes} helperText={errors.notes} />
              </Grid>
            </Grid>

            {errors._form && (
              <Alert severity="error" sx={{ mt: 2 }}>
                {errors._form}
              </Alert>
            )}
            {settingsQ.isSuccess && !settingsQ.data.exporter.legalName && (
              <Alert severity="warning" sx={{ mt: 2 }}>
                Add your exporter & bank details in Settings — they are snapshotted onto every invoice.
              </Alert>
            )}

            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', mt: 3 }}>
              <Button color="inherit" onClick={onCancel} disabled={save.isPending}>
                Cancel
              </Button>
              <Button type="submit" variant="contained" color={invoiceType === 'PROFORMA' ? 'warning' : 'success'} loading={save.isPending} disabled={!editing && !contractId}>
                {editing ? 'Save changes' : 'Create invoice'}
              </Button>
            </Stack>
          </CardContent>
        </Card>
      </Grid>
      <Grid size={{ xs: 12, xl: 7 }}>
        <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
          Live preview
        </Typography>
        {preview ? <InvoicePaper d={preview} /> : <Skeleton variant="rounded" height={640} />}
      </Grid>
    </Grid>
  );
}
