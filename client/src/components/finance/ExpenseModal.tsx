import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Checkbox, FormControlLabel, Grid, InputAdornment, MenuItem, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { EXPENSE_CATEGORIES, expenseCreateSchema, type ExpenseCategory, type ExpenseDTO } from '@fos/shared';
import { useApiMutation } from '../../api/mutations.ts';
import { overviewQuery } from '../../api/queries.ts';
import { api } from '../../lib/api.ts';
import { formatINRWhole, toDateInput } from '../../lib/format.ts';
import { majorToMinor, optStr, serverFieldErrors, validate, type FieldErrors } from '../../lib/forms.ts';
import { FormDialog } from '../kit/dialogs.tsx';
import { EXPENSE_LABEL } from './labels.ts';

const init = (category: ExpenseCategory) => ({
  date: toDateInput(new Date()),
  title: category === 'PLATFORM_CONNECTS_PURCHASE' ? 'Upwork Connects bundle' : '',
  category: category as string,
  amount: '',
  currency: (category === 'PLATFORM_CONNECTS_PURCHASE' ? 'USD' : 'INR') as 'USD' | 'INR',
  gst: '',
  connects: '',
  deductible: true,
  receiptUrl: '',
  notes: '',
});

export function ExpenseModal({ open, onClose, initialCategory = 'AI_AND_SAAS_TOOLS' }: { open: boolean; onClose: () => void; initialCategory?: ExpenseCategory }) {
  const [f, setF] = useState(() => init(initialCategory));
  const [errors, setErrors] = useState<FieldErrors>({});
  const { data: ov } = useQuery(overviewQuery());
  useEffect(() => {
    if (open) {
      setF(init(initialCategory));
      setErrors({});
    }
  }, [open, initialCategory]);
  const set = <K extends keyof ReturnType<typeof init>>(k: K, v: ReturnType<typeof init>[K]) => setF((s) => ({ ...s, [k]: v }));
  const isConnects = f.category === 'PLATFORM_CONNECTS_PURCHASE';

  const create = useApiMutation((body: unknown) => api.post<ExpenseDTO>('/expenses', body), {
    entity: ['expense', 'wallet'],
    success: (e) => (e.connectsAddedToWallet ? `Logged — ${e.connectsAddedToWallet} Connects added to wallet` : 'Expense logged'),
    onSuccess: onClose,
  });

  // Suggest 18% GST for Connects purchases (Upwork charges GST on Connects).
  const amountMinor = majorToMinor(f.amount);
  const rate = ov?.fx.rate ?? 0;
  const suggestedGstPaise =
    isConnects && amountMinor && Number.isFinite(amountMinor) ? Math.round((f.currency === 'USD' ? amountMinor * rate : amountMinor) * 0.18) : 0;

  const submit = () => {
    const body = {
      date: f.date,
      title: f.title,
      category: f.category,
      amountMinor: majorToMinor(f.amount) ?? Number.NaN,
      currency: f.currency,
      gstPaidPaise: majorToMinor(f.gst) ?? 0,
      connectsAddedToWallet: isConnects ? Number(f.connects || 0) : 0,
      isTaxDeductible: f.deductible,
      receiptUrl: optStr(f.receiptUrl) ?? '',
      notes: optStr(f.notes),
    };
    const v = validate(expenseCreateSchema, body);
    if (!v.ok) return setErrors(v.errors);
    setErrors({});
    create.mutate(body, { onError: (err) => setErrors(serverFieldErrors(err)) });
  };

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={isConnects ? 'Top up Connects' : 'Log an expense'}
      description={
        isConnects
          ? 'Logs the purchase as a business expense and adds the Connects to your wallet.'
          : 'Business expenses feed your P&L and the Section 44ADA estimate.'
      }
      submitLabel={isConnects ? 'Add Connects' : 'Save expense'}
      onSubmit={submit}
      submitting={create.isPending}
      error={errors._form}
    >
      <Grid container spacing={2}>
        <Grid size={12}>
          <TextField label="What was it for?" autoFocus value={f.title} onChange={(e) => set('title', e.target.value)} error={!!errors.title} helperText={errors.title} />
        </Grid>
        <Grid size={{ xs: 12, sm: 7 }}>
          <TextField select label="Category" value={f.category} onChange={(e) => set('category', e.target.value)} error={!!errors.category} helperText={errors.category}>
            {EXPENSE_CATEGORIES.map((c) => (
              <MenuItem key={c} value={c}>
                {EXPENSE_LABEL[c]}
              </MenuItem>
            ))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 12, sm: 5 }}>
          <TextField label="Date" type="date" value={f.date} onChange={(e) => set('date', e.target.value)} error={!!errors.date} helperText={errors.date} slotProps={{ inputLabel: { shrink: true } }} />
        </Grid>
        <Grid size={{ xs: 12, sm: 7 }}>
          <TextField
            label="Amount (excl. GST)"
            value={f.amount}
            onChange={(e) => set('amount', e.target.value)}
            error={!!errors.amountMinor}
            helperText={errors.amountMinor}
            slotProps={{
              htmlInput: { inputMode: 'decimal' },
              input: { startAdornment: <InputAdornment position="start">{f.currency === 'USD' ? '$' : '₹'}</InputAdornment> },
            }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 5 }}>
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            value={f.currency}
            onChange={(_e, v: 'USD' | 'INR' | null) => v && set('currency', v)}
            aria-label="Currency"
            sx={{ height: 40 }}
          >
            <ToggleButton value="INR">INR ₹</ToggleButton>
            <ToggleButton value="USD">USD $</ToggleButton>
          </ToggleButtonGroup>
        </Grid>
        <Grid size={{ xs: 12, sm: isConnects ? 6 : 12 }}>
          <TextField
            label="GST paid"
            value={f.gst}
            onChange={(e) => set('gst', e.target.value)}
            error={!!errors.gstPaidPaise}
            helperText={
              errors.gstPaidPaise ??
              (suggestedGstPaise > 0 ? (
                <>
                  18% would be {formatINRWhole(suggestedGstPaise)} —{' '}
                  <Typography
                    component="button"
                    type="button"
                    variant="caption"
                    onClick={() => set('gst', (suggestedGstPaise / 100).toFixed(2))}
                    sx={{ border: 0, p: 0, bgcolor: 'transparent', color: 'primary.main', cursor: 'pointer', fontWeight: 700 }}
                  >
                    use it
                  </Typography>
                </>
              ) : (
                'In rupees'
              ))
            }
            slotProps={{ htmlInput: { inputMode: 'decimal' }, input: { startAdornment: <InputAdornment position="start">₹</InputAdornment> } }}
          />
        </Grid>
        {isConnects && (
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="Connects added"
              value={f.connects}
              onChange={(e) => set('connects', e.target.value.replace(/\D/g, ''))}
              error={!!errors.connectsAddedToWallet}
              helperText={errors.connectsAddedToWallet ?? 'Credited to your wallet immediately'}
              slotProps={{ htmlInput: { inputMode: 'numeric' } }}
            />
          </Grid>
        )}
        <Grid size={12}>
          <TextField label="Receipt link (optional)" type="url" value={f.receiptUrl} onChange={(e) => set('receiptUrl', e.target.value)} error={!!errors.receiptUrl} helperText={errors.receiptUrl} />
        </Grid>
        <Grid size={12}>
          <TextField label="Notes" multiline minRows={2} value={f.notes} onChange={(e) => set('notes', e.target.value)} error={!!errors.notes} helperText={errors.notes} />
        </Grid>
        <Grid size={12}>
          <FormControlLabel control={<Checkbox checked={f.deductible} onChange={(e) => set('deductible', e.target.checked)} />} label="Tax deductible" />
        </Grid>
        {isConnects && f.currency === 'USD' && rate > 0 && (
          <Grid size={12}>
            <Alert severity="info" variant="outlined">
              USD amounts are converted at today's reference rate (₹{rate.toFixed(2)}) for your INR ledger.
            </Alert>
          </Grid>
        )}
      </Grid>
    </FormDialog>
  );
}
