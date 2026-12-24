import { memo, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Divider,
  Grid,
  Link,
  List,
  ListItemButton,
  MenuItem,
  Skeleton,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
  useMediaQuery,
  type Theme,
} from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import PrintRounded from '@mui/icons-material/PrintRounded';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import SendRounded from '@mui/icons-material/SendRounded';
import SyncAltRounded from '@mui/icons-material/SyncAltRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import VerifiedRounded from '@mui/icons-material/VerifiedRounded';
import { INVOICE_STATUSES, type InvoiceDTO, type InvoiceStatus, type InvoiceType } from '@fos/shared';
import { flatPages, invoiceQuery, invoicesInfinite } from '../api/queries.ts';
import { useApiMutation } from '../api/mutations.ts';
import { api, errorMessage } from '../lib/api.ts';
import { formatDate, formatINR, formatUSD, humanize } from '../lib/format.ts';
import { EmptyState, KeyValue, LoadMore, PageHeader } from '../components/kit/layout.tsx';
import { StatusChip, statusLabel } from '../components/kit/status.tsx';
import { ConfirmDialog } from '../components/kit/dialogs.tsx';
import { SkeletonList } from '../components/kit/feedback.tsx';
import { InvoicePaper, type PaperData } from '../components/invoices/InvoicePaper.tsx';
import { InvoiceEditor, type EditorMode } from '../components/invoices/InvoiceEditor.tsx';
import { PaymentModal } from '../components/invoices/PaymentModal.tsx';
import { PrintPortal } from '../components/invoices/PrintPortal.tsx';

type TypeFilter = InvoiceType | 'ALL';

const toPaper = (inv: InvoiceDTO): PaperData => ({ ...inv });

// ───────────────────────── list ─────────────────────────
const InvoiceRow = memo(function InvoiceRow({ inv, selected, onSelect }: { inv: InvoiceDTO; selected: boolean; onSelect: (id: string) => void }) {
  const proforma = inv.invoiceType === 'PROFORMA';
  return (
    <ListItemButton selected={selected} onClick={() => onSelect(inv.id)} aria-pressed={selected} sx={{ mx: 0, mb: 0.5, py: 1.25, alignItems: 'flex-start', display: 'block' }}>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
          <Box sx={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, bgcolor: proforma ? 'warning.main' : 'success.main' }} aria-hidden />
          <Typography variant="subtitle2" className="tnum" noWrap>
            {inv.invoiceNumber}
          </Typography>
        </Stack>
        <StatusChip status={inv.status} />
      </Stack>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', mt: 0.5 }}>
        <Typography variant="body2" color="text.secondary" noWrap>
          {inv.client.companyName || inv.client.name}
        </Typography>
        <Typography variant="body2" className="tnum" sx={{ fontWeight: 700, color: 'text.primary', whiteSpace: 'nowrap' }}>
          {formatUSD(inv.grossTotalCents)}
        </Typography>
      </Stack>
      <Typography variant="caption" color="text.disabled">
        {inv.contractCode} · {formatDate(inv.issueDate)}
      </Typography>
    </ListItemButton>
  );
});

// ───────────────────────── actions & details ─────────────────────────
function InvoiceActions({ inv, onEdit, onSelect }: { inv: InvoiceDTO; onEdit: () => void; onSelect: (id: string) => void }) {
  const [payOpen, setPayOpen] = useState(false);
  const [voidOpen, setVoidOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const markSent = useApiMutation(() => api.patch<InvoiceDTO>(`/invoices/${inv.id}`, { status: 'SENT' }), { entity: 'invoice', success: 'Marked as sent' });
  const convert = useApiMutation(() => api.post<InvoiceDTO>(`/invoices/${inv.id}/convert`), {
    entity: ['invoice', 'contract'],
    success: (f) => `Converted to export invoice ${f.invoiceNumber}`,
    onSuccess: (f) => {
      setConvertOpen(false);
      onSelect(f.id);
    },
  });
  const voidInv = useApiMutation(() => api.post<InvoiceDTO>(`/invoices/${inv.id}/void`), {
    entity: ['invoice', 'contract'],
    success: 'Invoice voided',
    onSuccess: () => setVoidOpen(false),
  });

  const proforma = inv.invoiceType === 'PROFORMA';
  const open = inv.status === 'DRAFT' || inv.status === 'SENT' || inv.status === 'OVERDUE';
  const canVoid = inv.status !== 'VOID' && inv.status !== 'PAID' && inv.status !== 'CONVERTED_TO_FINAL';

  return (
    <Stack spacing={2}>
      <Card>
        <CardContent>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
            <StatusChip status={inv.invoiceType} />
            <StatusChip status={inv.status} />
          </Stack>
          <Typography variant="h5" className="tnum" sx={{ mt: 1 }}>
            {formatUSD(inv.grossTotalCents)}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {proforma ? 'Advance request — no tax liability until converted.' : 'SAC 998314 · 0% IGST under LUT.'}
          </Typography>
          <Stack spacing={1}>
            {proforma && open && (
              <Button variant="contained" color="success" startIcon={<SyncAltRounded />} onClick={() => setConvertOpen(true)}>
                Convert to export invoice
              </Button>
            )}
            {!proforma && open && (
              <Button variant="contained" color="success" startIcon={<PaymentsRounded />} onClick={() => setPayOpen(true)}>
                Record payment
              </Button>
            )}
            {inv.status === 'DRAFT' && (
              <Button variant="outlined" startIcon={<SendRounded />} loading={markSent.isPending} onClick={() => markSent.mutate(undefined)}>
                Mark as sent
              </Button>
            )}
            {proforma && (inv.status === 'DRAFT' || inv.status === 'SENT') && (
              <Button variant="outlined" color="inherit" startIcon={<EditRounded />} onClick={onEdit}>
                Edit proforma
              </Button>
            )}
            <Button variant="outlined" color="inherit" startIcon={<PrintRounded />} onClick={() => window.print()}>
              Print / save PDF
            </Button>
            {canVoid && (
              <Button color="error" startIcon={<BlockRounded />} onClick={() => setVoidOpen(true)}>
                Void invoice
              </Button>
            )}
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="overline" color="text.secondary">
            Export compliance
          </Typography>
          <KeyValue k="Client" v={inv.client.companyName || inv.client.name} />
          <KeyValue k="SAC code" v={inv.exporterDetails.sacCode || '998314'} />
          <KeyValue k="GST" v={<Box component="span" sx={{ color: 'success.main' }}>0% IGST under LUT</Box>} />
          <KeyValue k="Channel" v={humanize(inv.channel)} />
          <KeyValue k="FX reference" v={`₹${inv.fxRateReferenceINR.toFixed(2)}`} />
          <KeyValue k="Due" v={formatDate(inv.dueDate)} />
          {inv.linkedProformaId && (
            <KeyValue
              k="From proforma"
              v={
                <Link component="button" type="button" onClick={() => onSelect(inv.linkedProformaId!)}>
                  Open
                </Link>
              }
            />
          )}
          {inv.linkedFinalId && (
            <KeyValue
              k="Export invoice"
              v={
                <Link component="button" type="button" onClick={() => onSelect(inv.linkedFinalId!)}>
                  Open
                </Link>
              }
            />
          )}
        </CardContent>
      </Card>

      {inv.status === 'PAID' && (
        <Card sx={(t) => ({ borderColor: t.vars.palette.success.main, bgcolor: `rgba(${t.vars.palette.success.mainChannel} / 0.04)` })}>
          <CardContent>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <VerifiedRounded color="success" fontSize="small" />
              <Typography variant="overline" color="success.main">
                Bank realization
              </Typography>
            </Stack>
            <KeyValue k="Paid on" v={formatDate(inv.paidDate)} />
            <KeyValue k="Platform fee" v={<Box component="span" sx={{ color: 'error.main' }}>−{formatUSD(inv.platformServiceFeeCents)}</Box>} />
            <KeyValue k="Gateway fee" v={<Box component="span" sx={{ color: 'error.main' }}>−{formatUSD(inv.paymentGatewayFeeCents)}</Box>} />
            <KeyValue k="Net disbursed" v={formatUSD(inv.netDisbursedCents ?? 0)} />
            <KeyValue k="Realized rate" v={inv.fxRateRealizedBankINR ? `₹${inv.fxRateRealizedBankINR.toFixed(4)}` : '—'} />
            <KeyValue k="FX spread loss" v={<Box component="span" sx={{ color: 'warning.main' }}>{formatINR(inv.fxLossSpreadPaise ?? 0)}</Box>} />
            <Divider sx={{ my: 1 }} />
            <KeyValue k="Credited" v={<Box component="span" sx={{ color: 'success.main', fontWeight: 800 }}>{formatINR(inv.finalCreditedPaise ?? 0)}</Box>} />
            {inv.fircDocumentUrl && /^https?:\/\//i.test(inv.fircDocumentUrl) && (
              <Link href={inv.fircDocumentUrl} target="_blank" rel="noopener noreferrer" variant="body2" sx={{ mt: 1, display: 'inline-block' }}>
                View FIRC document
              </Link>
            )}
          </CardContent>
        </Card>
      )}

      {payOpen && <PaymentModal invoice={inv} open={payOpen} onClose={() => setPayOpen(false)} />}
      <ConfirmDialog
        open={convertOpen}
        onClose={() => setConvertOpen(false)}
        onConfirm={() => convert.mutate(undefined)}
        loading={convert.isPending}
        title="Convert to an export tax invoice?"
        body="This issues a new sequence-locked INV- number with SAC 998314 and the LUT declaration. Export invoices are immutable — they can be voided, never edited."
        confirmLabel="Convert"
      />
      <ConfirmDialog
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        onConfirm={() => voidInv.mutate(undefined)}
        loading={voidInv.isPending}
        title={`Void ${inv.invoiceNumber}?`}
        body="The number stays in the sequence (required for GST audit trails) but the document is cancelled. This cannot be undone."
        confirmLabel="Void invoice"
        danger
      />
    </Stack>
  );
}

function InvoiceView({ id, onSelect, onEdit }: { id: string; onSelect: (id: string) => void; onEdit: (inv: InvoiceDTO) => void }) {
  const { data: inv, isPending, isError, error } = useQuery(invoiceQuery(id));
  if (isPending)
    return (
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, md: 4 }}>
          <SkeletonList rows={2} height={220} />
        </Grid>
        <Grid size={{ xs: 12, md: 8 }}>
          <Skeleton variant="rounded" height={720} />
        </Grid>
      </Grid>
    );
  if (isError || !inv)
    return (
      <Card>
        <EmptyState title="Could not load invoice" body={errorMessage(error)} />
      </Card>
    );
  const paper = toPaper(inv);
  return (
    <Grid container spacing={2.5}>
      <Grid size={{ xs: 12, md: 4 }}>
        <InvoiceActions inv={inv} onEdit={() => onEdit(inv)} onSelect={onSelect} />
      </Grid>
      <Grid size={{ xs: 12, md: 8 }}>
        <InvoicePaper d={paper} />
      </Grid>
      <PrintPortal>
        <InvoicePaper d={paper} />
      </PrintPortal>
    </Grid>
  );
}

// ───────────────────────── page ─────────────────────────
export default function InvoicesPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState('');
  const [editing, setEditing] = useState<InvoiceDTO | null>(null);
  const isDesktop = useMediaQuery((t: Theme) => t.breakpoints.up('lg'));
  const mainRef = useRef<HTMLDivElement>(null);

  const filters = useMemo(
    () => ({ type: typeFilter === 'ALL' ? undefined : typeFilter, status: (statusFilter || undefined) as InvoiceStatus | undefined }),
    [typeFilter, statusFilter],
  );
  const q = useInfiniteQuery(invoicesInfinite(filters));
  const invoices = useMemo(() => flatPages(q.data), [q.data]);

  const newType = params.get('new') as InvoiceType | null;
  const selected = params.get('invoice') ?? (newType ? null : (invoices[0]?.id ?? null));

  const setP = (patch: Record<string, string | null>) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        for (const [k, v] of Object.entries(patch)) (v === null ? n.delete(k) : n.set(k, v));
        return n;
      },
      { replace: true },
    );

  const reveal = () => {
    if (!isDesktop) requestAnimationFrame(() => mainRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

  const select = (id: string) => {
    setEditing(null);
    setP({ invoice: id, new: null, contract: null, milestone: null });
    reveal();
  };

  const startNew = (t: InvoiceType) => {
    setEditing(null);
    setP({ new: t, invoice: null, contract: null, milestone: null });
    reveal();
  };

  const editorMode: EditorMode | null = editing
    ? { kind: 'edit', invoice: editing }
    : newType === 'PROFORMA' || newType === 'FINAL_EXPORT_INVOICE'
      ? { kind: 'create', invoiceType: newType, contractId: params.get('contract') ?? undefined, milestoneId: params.get('milestone') ?? undefined }
      : null;

  return (
    <Box>
      <PageHeader
        title="Invoices"
        subtitle="Proforma advance requests and export tax invoices (SAC 998314, 0% IGST under LUT), with bank-INR reconciliation."
        actions={
          <>
            <Button variant="outlined" color="warning" startIcon={<AddRounded />} onClick={() => startNew('PROFORMA')}>
              New proforma
            </Button>
            <Button variant="contained" startIcon={<AddRounded />} onClick={() => startNew('FINAL_EXPORT_INVOICE')}>
              New export invoice
            </Button>
          </>
        }
      />

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 3 }}>
          <Card>
            <Tabs value={typeFilter} onChange={(_e, v: TypeFilter) => setTypeFilter(v)} variant="fullWidth" aria-label="Invoice type">
              <Tab value="ALL" label="All" />
              <Tab value="PROFORMA" label="Proforma" />
              <Tab value="FINAL_EXPORT_INVOICE" label="Export" />
            </Tabs>
            <Divider />
            <Box sx={{ p: 1.5 }}>
              <TextField select label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <MenuItem value="">All statuses</MenuItem>
                {INVOICE_STATUSES.map((s) => (
                  <MenuItem key={s} value={s}>
                    {statusLabel(s)}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
            <Divider />
            {q.isPending ? (
              <Box sx={{ p: 1.5 }}>
                <SkeletonList rows={5} height={76} />
              </Box>
            ) : q.isError ? (
              <Alert severity="error" sx={{ m: 1.5 }}>
                Could not load invoices — {errorMessage(q.error)}
              </Alert>
            ) : invoices.length === 0 ? (
              <EmptyState
                icon={<ReceiptLongRounded />}
                title={statusFilter || typeFilter !== 'ALL' ? 'No matching invoices' : 'No invoices yet'}
                body="Invoices are raised against client contracts and their milestones."
                action={
                  <Button variant="outlined" onClick={() => navigate('/clients')}>
                    Open clients
                  </Button>
                }
              />
            ) : (
              <List sx={{ p: 1, maxHeight: { lg: 'calc(100vh - 320px)' }, overflowY: { lg: 'auto' } }} aria-label="Invoices">
                {invoices.map((inv) => (
                  <InvoiceRow key={inv.id} inv={inv} selected={!editorMode && inv.id === selected} onSelect={select} />
                ))}
                <LoadMore hasNext={q.hasNextPage} loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()} />
              </List>
            )}
          </Card>
        </Grid>

        <Grid size={{ xs: 12, lg: 9 }} ref={mainRef} sx={{ scrollMarginTop: 80 }}>
          {editorMode ? (
            <InvoiceEditor
              key={editing ? `edit-${editing.id}` : `new-${newType}-${params.get('contract') ?? ''}-${params.get('milestone') ?? ''}`}
              mode={editorMode}
              onCancel={() => {
                setEditing(null);
                setP({ new: null, contract: null, milestone: null });
              }}
              onDone={(inv) => select(inv.id)}
            />
          ) : selected ? (
            <InvoiceView key={selected} id={selected} onSelect={select} onEdit={setEditing} />
          ) : (
            !q.isPending && (
              <Card>
                <EmptyState
                  icon={<ReceiptLongRounded />}
                  title="Select or create an invoice"
                  body="Pick an invoice from the list, or start a new proforma for a contract milestone."
                  action={
                    <Button variant="contained" startIcon={<AddRounded />} onClick={() => startNew('PROFORMA')}>
                      New proforma
                    </Button>
                  }
                />
              </Card>
            )
          )}
        </Grid>
      </Grid>
    </Box>
  );
}
