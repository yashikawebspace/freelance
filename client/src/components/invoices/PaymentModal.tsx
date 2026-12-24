import { useState } from 'react';
import { Box, Divider, Grid, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import { reconcilePayment, recordPaymentSchema, type InvoiceDTO } from '@fos/shared';
import { FormDialog } from '../kit/dialogs.tsx';
import { useApiMutation } from '../../api/mutations.ts';
import { api } from '../../lib/api.ts';
import { formatINR, formatUSD, toDateInput } from '../../lib/format.ts';
import { majorToMinor, minorToMajorInput, optStr, serverFieldErrors, validate, type FieldErrors } from '../../lib/forms.ts';

type Tone = 'error' | 'warning' | 'success';

function Line({ k, v, tone, strong }: { k: string; v: string; tone?: Tone; strong?: boolean }) {
  return (
    <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between', py: 0.6 }}>
      <Typography variant="body2" color="text.secondary">
        {k}
      </Typography>
      <Typography variant="body2" className="tnum" sx={{ fontWeight: strong ? 800 : 600, color: tone ? `${tone}.main` : 'text.primary', whiteSpace: 'nowrap' }}>
        {v}
      </Typography>
    </Stack>
  );
}

/** Record payment & reconcile bank INR with a live FX-loss preview. */
export function PaymentModal({ invoice, open, onClose }: { invoice: InvoiceDTO; open: boolean; onClose: () => void }) {
  const isUpwork = invoice.channel === 'UPWORK_ESCROW';
  const [paidDate, setPaidDate] = useState(toDateInput(new Date()));
  const [platformFee, setPlatformFee] = useState(minorToMajorInput(isUpwork ? Math.round(invoice.grossTotalCents * 0.1) : 0) || '0');
  const [gatewayFee, setGatewayFee] = useState('0');
  const [credited, setCredited] = useState('');
  const [firc, setFirc] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});

  const rec = reconcilePayment({
    grossTotalCents: invoice.grossTotalCents,
    platformServiceFeeCents: majorToMinor(platformFee) || 0,
    paymentGatewayFeeCents: majorToMinor(gatewayFee) || 0,
    fxRateReferenceINR: invoice.fxRateReferenceINR,
    finalCreditedPaise: majorToMinor(credited) || 0,
  });

  const pay = useApiMutation((body: unknown) => api.post<InvoiceDTO>(`/invoices/${invoice.id}/payment`, body), {
    entity: ['invoice', 'contract'],
    success: (inv) => `${inv.invoiceNumber} marked paid & reconciled`,
    onSuccess: onClose,
  });

  const submit = () => {
    const body = {
      paidDate,
      platformServiceFeeCents: majorToMinor(platformFee) ?? 0,
      paymentGatewayFeeCents: majorToMinor(gatewayFee) ?? 0,
      finalCreditedPaise: majorToMinor(credited) ?? Number.NaN,
      fircDocumentUrl: optStr(firc) ?? '',
    };
    const v = validate(recordPaymentSchema, body);
    if (!v.ok) return setErrors(v.errors);
    setErrors({});
    pay.mutate(body, { onError: (err) => setErrors(serverFieldErrors(err)) });
  };

  const usd = { input: { startAdornment: <InputAdornment position="start">$</InputAdornment> }, htmlInput: { inputMode: 'decimal' as const } };
  const loss = rec.fxLossSpreadPaise;

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      title={`Record payment · ${invoice.invoiceNumber}`}
      description="Enter the fees deducted and the exact INR that reached your bank. The FX spread versus the mid-market rate is calculated for you."
      submitLabel="Mark paid & reconcile"
      submitColor="success"
      onSubmit={submit}
      submitting={pay.isPending}
      error={errors._form}
    >
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 6 }}>
          <Stack spacing={2}>
            <TextField label="Gross billed (USD)" value={formatUSD(invoice.grossTotalCents)} slotProps={{ input: { readOnly: true } }} />
            <TextField label="Paid date" type="date" value={paidDate} onChange={(e) => setPaidDate(e.target.value)} error={!!errors.paidDate} helperText={errors.paidDate} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField
              label="Platform service fee"
              value={platformFee}
              onChange={(e) => setPlatformFee(e.target.value)}
              error={!!errors.platformServiceFeeCents}
              helperText={errors.platformServiceFeeCents ?? (isUpwork ? 'Prefilled with Upwork’s 10%' : undefined)}
              slotProps={usd}
            />
            <TextField
              label="Withdrawal / gateway fee"
              value={gatewayFee}
              onChange={(e) => setGatewayFee(e.target.value)}
              error={!!errors.paymentGatewayFeeCents}
              helperText={errors.paymentGatewayFeeCents}
              slotProps={usd}
            />
            <TextField
              label="INR credited to bank"
              autoFocus
              value={credited}
              onChange={(e) => setCredited(e.target.value)}
              error={!!errors.finalCreditedPaise}
              helperText={errors.finalCreditedPaise ?? 'Exact amount on your bank statement'}
              slotProps={{ input: { startAdornment: <InputAdornment position="start">₹</InputAdornment> }, htmlInput: { inputMode: 'decimal' } }}
            />
            <TextField label="FIRC document URL (optional)" type="url" value={firc} onChange={(e) => setFirc(e.target.value)} error={!!errors.fircDocumentUrl} helperText={errors.fircDocumentUrl} />
          </Stack>
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Box
            aria-live="polite"
            sx={(t) => ({ p: 2.5, borderRadius: 3, bgcolor: t.vars.palette.background.default, border: `1px solid ${t.vars.palette.divider}`, position: { md: 'sticky' }, top: 0 })}
          >
            <Typography variant="overline" color="primary">
              Live reconciliation
            </Typography>
            <Line k="Gross billed" v={formatUSD(invoice.grossTotalCents)} />
            <Line k="Platform + gateway fees" v={`−${formatUSD(invoice.grossTotalCents - rec.netDisbursedCents)}`} tone="error" />
            <Line k="Net disbursed" v={formatUSD(rec.netDisbursedCents)} strong />
            <Divider sx={{ my: 1 }} />
            <Line k={`Mid-market value @ ₹${invoice.fxRateReferenceINR.toFixed(2)}`} v={formatINR(rec.referenceValuePaise)} />
            <Line k="Bank credit" v={formatINR(majorToMinor(credited) || 0)} />
            <Line k="Realized bank rate" v={rec.fxRateRealizedBankINR ? `₹${rec.fxRateRealizedBankINR.toFixed(4)}` : '—'} />
            <Divider sx={{ my: 1 }} />
            <Line k={loss >= 0 ? 'Hidden FX conversion loss' : 'FX gain'} v={credited ? formatINR(Math.abs(loss)) : '—'} tone={loss > 0 ? 'warning' : 'success'} strong />
          </Box>
        </Grid>
      </Grid>
    </FormDialog>
  );
}
