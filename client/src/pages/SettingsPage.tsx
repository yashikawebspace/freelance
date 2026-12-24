import { useEffect, useState, type ChangeEvent, type ReactElement, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Card,
  Chip,
  Divider,
  FormControlLabel,
  Grid,
  IconButton,
  InputAdornment,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Paper,
  Skeleton,
  Slider,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import BusinessRounded from '@mui/icons-material/BusinessRounded';
import RuleRounded from '@mui/icons-material/RuleRounded';
import SecurityRounded from '@mui/icons-material/SecurityRounded';
import HubRounded from '@mui/icons-material/HubRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import VisibilityOffRounded from '@mui/icons-material/VisibilityOffRounded';
import VerifiedUserRounded from '@mui/icons-material/VerifiedUserRounded';
import GppMaybeRounded from '@mui/icons-material/GppMaybeRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import RadioButtonUncheckedRounded from '@mui/icons-material/RadioButtonUncheckedRounded';
import {
  changePasswordSchema,
  settingsUpdateSchema,
  totpCodeSchema,
  totpDisableSchema,
  type IntegrationsDTO,
  type SettingsDTO,
  type SettingsUpdate,
  type UserDTO,
} from '@fos/shared';
import { overviewQuery, settingsQuery } from '../api/queries.ts';
import { useApiMutation } from '../api/mutations.ts';
import { api, errorMessage } from '../lib/api.ts';
import { useAuth } from '../store/auth.ts';
import { formatINR } from '../lib/format.ts';
import { majorToMinor, minorToMajorInput, serverFieldErrors, validate, type FieldErrors } from '../lib/forms.ts';
import { PageHeader, SectionCard } from '../components/kit/layout.tsx';
import { usePwa } from '../lib/pwa.ts';
import InstallDesktopRounded from '@mui/icons-material/InstallDesktopRounded';
import SystemUpdateAltRounded from '@mui/icons-material/SystemUpdateAltRounded';
import { FormDialog } from '../components/kit/dialogs.tsx';
import { toast } from '../components/kit/toast.tsx';

type TabKey = 'business' | 'rules' | 'security' | 'integrations';
const TABS: { key: TabKey; label: string; icon: ReactNode }[] = [
  { key: 'business', label: 'Business & invoicing', icon: <BusinessRounded /> },
  { key: 'rules', label: 'Bidding rules', icon: <RuleRounded /> },
  { key: 'security', label: 'Security', icon: <SecurityRounded /> },
  { key: 'integrations', label: 'Integrations', icon: <HubRounded /> },
];
const isTab = (v: string | null): v is TabKey => TABS.some((t) => t.key === v);

// ───────────────────────── shared helpers ─────────────────────────
function useSaveSettings(success: string) {
  return useApiMutation((body: SettingsUpdate) => api.put<SettingsDTO>('/settings', body), { entity: 'settings', success });
}

/** Validate with the shared schema, then PUT only the given section(s). */
function submitSettings(body: SettingsUpdate, setErrors: (e: FieldErrors) => void, mutate: ReturnType<typeof useSaveSettings>['mutate']) {
  const v = validate(settingsUpdateSchema, body);
  if (!v.ok) return setErrors(v.errors);
  setErrors({});
  mutate(body, { onError: (err) => setErrors(serverFieldErrors(err)) });
}

const errProps = (errors: FieldErrors, key: string, hint?: ReactNode) => ({ error: !!errors[key], helperText: errors[key] ?? hint });

function SaveBar({ loading, label = 'Save changes', onReset }: { loading: boolean; label?: string; onReset?: () => void }) {
  return (
    <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end', pt: 1 }}>
      {onReset && (
        <Button color="inherit" onClick={onReset} disabled={loading}>
          Reset
        </Button>
      )}
      <Button type="submit" variant="contained" loading={loading}>
        {label}
      </Button>
    </Stack>
  );
}

function FormCard({ title, subtitle, onSubmit, children }: { title: string; subtitle?: string; onSubmit: () => void; children: ReactNode }) {
  return (
    <SectionCard title={title} subtitle={subtitle}>
      <Box
        component="form"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
      >
        {children}
      </Box>
    </SectionCard>
  );
}

// ───────────────────────── Business tab ─────────────────────────
function ExporterForm({ s }: { s: SettingsDTO }) {
  const [f, setF] = useState(s.exporter);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [showAcct, setShowAcct] = useState(false);
  const save = useSaveSettings('Business & bank details saved');
  useEffect(() => setF(s.exporter), [s.exporter]);
  const set = (k: keyof SettingsDTO['exporter'], v: string) => setF((x) => ({ ...x, [k]: v }));
  const field = (k: keyof SettingsDTO['exporter'], label: string, extra: Record<string, unknown> = {}, hint?: ReactNode) => (
    <TextField label={label} value={f[k]} onChange={(e) => set(k, e.target.value)} {...errProps(errors, `exporter.${k}`, hint)} {...extra} />
  );
  const upper = (k: keyof SettingsDTO['exporter']) => ({ onChange: (e: ChangeEvent<HTMLInputElement>) => set(k, e.target.value.toUpperCase()), slotProps: { htmlInput: { autoComplete: 'off' } } });

  return (
    <FormCard title="Invoice identity & payout details" subtitle="Snapshotted onto every invoice at the moment it is issued — the legal record." onSubmit={() => submitSettings({ exporter: f }, setErrors, save.mutate)}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>{field('legalName', 'Legal name')}</Grid>
        <Grid size={{ xs: 12, md: 6 }}>{field('tradeName', 'Trade / studio name')}</Grid>
        <Grid size={12}>{field('address', 'Registered address', { multiline: true, minRows: 2 })}</Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>{field('panNumber', 'PAN', upper('panNumber'))}</Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>{field('gstin', 'GSTIN', upper('gstin'))}</Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>{field('lutReferenceNumber', 'LUT reference no.', {}, 'Export without IGST')}</Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>{field('sacCode', 'SAC code', {}, '998314 = IT design & development')}</Grid>
      </Grid>

      <Divider sx={{ my: 3 }}>
        <Chip size="small" icon={<SecurityRounded />} label="Bank details · encrypted at rest" />
      </Divider>

      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 6 }}>{field('bankName', 'Bank name')}</Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <TextField
            label="Account number"
            type={showAcct ? 'text' : 'password'}
            value={f.accountNumber}
            onChange={(e) => set('accountNumber', e.target.value)}
            {...errProps(errors, 'exporter.accountNumber')}
            slotProps={{
              htmlInput: { autoComplete: 'off' },
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton size="small" onClick={() => setShowAcct((v) => !v)} aria-label={showAcct ? 'Hide account number' : 'Show account number'} edge="end">
                      {showAcct ? <VisibilityOffRounded fontSize="small" /> : <VisibilityRounded fontSize="small" />}
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>{field('ifscCode', 'IFSC', upper('ifscCode'))}</Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>{field('swiftCode', 'SWIFT / BIC', upper('swiftCode'))}</Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>{field('achRoutingNumber', 'USD ACH routing', { slotProps: { htmlInput: { autoComplete: 'off' } } }, 'Wise / Skydo USD account')}</Grid>
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>{field('wiseOrPayoneerEmail', 'Wise / Payoneer email', { type: 'email' })}</Grid>
      </Grid>
      <SaveBar loading={save.isPending} onReset={() => setF(s.exporter)} />
    </FormCard>
  );
}

function ProfileTaxForm({ s }: { s: SettingsDTO }) {
  const init = () => ({ headline: s.profile.headline, targetRate: s.profile.targetRate, reserve: String(s.taxReservePercent) });
  const [f, setF] = useState(init);
  const [errors, setErrors] = useState<FieldErrors>({});
  const save = useSaveSettings('Profile & tax settings saved');
  useEffect(() => setF(init()), [s.profile, s.taxReservePercent]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <FormCard
      title="Profile & tax"
      subtitle="Used across the workspace and for the Section 44ADA reserve estimate."
      onSubmit={() =>
        submitSettings({ profile: { headline: f.headline, targetRate: f.targetRate }, taxReservePercent: Number(f.reserve || 0) }, setErrors, save.mutate)
      }
    >
      <Grid container spacing={2}>
        <Grid size={12}>
          <TextField label="Professional headline" value={f.headline} onChange={(e) => setF({ ...f, headline: e.target.value })} {...errProps(errors, 'profile.headline')} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label="Target rate" placeholder="$35–$50/hr" value={f.targetRate} onChange={(e) => setF({ ...f, targetRate: e.target.value })} {...errProps(errors, 'profile.targetRate')} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            label="Tax reserve"
            value={f.reserve}
            onChange={(e) => setF({ ...f, reserve: e.target.value })}
            {...errProps(errors, 'taxReservePercent', '% of INR credited set aside for advance tax')}
            slotProps={{ htmlInput: { inputMode: 'decimal' }, input: { endAdornment: <InputAdornment position="end">%</InputAdornment> } }}
          />
        </Grid>
      </Grid>
      <SaveBar loading={save.isPending} />
    </FormCard>
  );
}

// ───────────────────────── Rules tab ─────────────────────────
function FiltersForm({ s }: { s: SettingsDTO }) {
  const init = () => ({
    minFixed: minorToMajorInput(s.filters.minFixedBudgetCents),
    minHourly: minorToMajorInput(s.filters.minHourlyRateCents),
    minHire: String(s.filters.minHireRatePercent),
    verified: s.filters.requirePaymentVerified,
    maxProposals: String(s.filters.maxProposals),
    freshMinutes: String(s.filters.freshJobMinutes),
    blocked: s.filters.blockedCountries,
    alertFit: s.filters.alertMinFitScore,
  });
  const [f, setF] = useState(init);
  const [errors, setErrors] = useState<FieldErrors>({});
  const save = useSaveSettings('Job filters saved — applied to new jobs immediately');
  useEffect(() => setF(init()), [s.filters]); // eslint-disable-line react-hooks/exhaustive-deps
  const usd = { input: { startAdornment: <InputAdornment position="start">$</InputAdornment> }, htmlInput: { inputMode: 'decimal' as const } };

  return (
    <FormCard
      title="Job qualification filters"
      subtitle="Zero-cost rules applied before any AI runs. Jobs that fail are dropped silently."
      onSubmit={() =>
        submitSettings(
          {
            filters: {
              minFixedBudgetCents: majorToMinor(f.minFixed) ?? 0,
              minHourlyRateCents: majorToMinor(f.minHourly) ?? 0,
              minHireRatePercent: Number(f.minHire || 0),
              requirePaymentVerified: f.verified,
              maxProposals: Number(f.maxProposals || 0),
              freshJobMinutes: Number(f.freshMinutes || 0),
              blockedCountries: f.blocked.map((c) => c.trim()).filter(Boolean),
              alertMinFitScore: f.alertFit,
            },
          },
          setErrors,
          save.mutate,
        )
      }
    >
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label="Minimum fixed budget" value={f.minFixed} onChange={(e) => setF({ ...f, minFixed: e.target.value })} {...errProps(errors, 'filters.minFixedBudgetCents')} slotProps={usd} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField
            label="Minimum hourly rate"
            value={f.minHourly}
            onChange={(e) => setF({ ...f, minHourly: e.target.value })}
            {...errProps(errors, 'filters.minHourlyRateCents')}
            slotProps={{ ...usd, input: { ...usd.input, endAdornment: <InputAdornment position="end">/hr</InputAdornment> } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="Min client hire rate"
            value={f.minHire}
            onChange={(e) => setF({ ...f, minHire: e.target.value })}
            {...errProps(errors, 'filters.minHireRatePercent')}
            slotProps={{ htmlInput: { inputMode: 'numeric' }, input: { endAdornment: <InputAdornment position="end">%</InputAdornment> } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="Max proposals"
            value={f.maxProposals}
            onChange={(e) => setF({ ...f, maxProposals: e.target.value })}
            {...errProps(errors, 'filters.maxProposals', 'Ignored for fresh jobs')}
            slotProps={{ htmlInput: { inputMode: 'numeric' } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="'Fresh job' window"
            value={f.freshMinutes}
            onChange={(e) => setF({ ...f, freshMinutes: e.target.value })}
            {...errProps(errors, 'filters.freshJobMinutes')}
            slotProps={{ htmlInput: { inputMode: 'numeric' }, input: { endAdornment: <InputAdornment position="end">min</InputAdornment> } }}
          />
        </Grid>
        <Grid size={12}>
          <Autocomplete
            multiple
            freeSolo
            options={['India', 'Pakistan', 'Bangladesh', 'Nigeria', 'Russia']}
            value={f.blocked}
            onChange={(_e, v) => setF({ ...f, blocked: v.map(String).slice(0, 100) })}
            renderValue={(value, getItemProps) =>
              value.map((option, index) => {
                const { key, ...itemProps } = getItemProps({ index });
                return <Chip key={key} size="small" label={option} {...itemProps} />;
              })
            }
            renderInput={(params) => (
              <TextField {...params} label="Blocked client countries" placeholder={f.blocked.length ? '' : 'Type a country and press Enter'} {...errProps(errors, 'filters.blockedCountries')} />
            )}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }} id="alert-fit-label">
            Alert me (Telegram) at fit score ≥ <b className="tnum">{f.alertFit}%</b>
          </Typography>
          <Slider
            value={f.alertFit}
            onChange={(_e, v) => setF({ ...f, alertFit: v as number })}
            min={0}
            max={100}
            step={5}
            marks={[{ value: 50, label: '50' }, { value: 75, label: '75' }, { value: 90, label: '90' }]}
            valueLabelDisplay="auto"
            aria-labelledby="alert-fit-label"
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }} sx={{ display: 'flex', alignItems: 'center' }}>
          <FormControlLabel
            control={<Switch checked={f.verified} onChange={(e) => setF({ ...f, verified: e.target.checked })} />}
            label={
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Payment-verified clients only
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  Skip clients without a verified payment method
                </Typography>
              </Box>
            }
          />
        </Grid>
      </Grid>
      <SaveBar loading={save.isPending} onReset={() => setF(init())} label="Save filters" />
    </FormCard>
  );
}

function ConnectsForm({ s, fxRate }: { s: SettingsDTO; fxRate?: number }) {
  const init = () => ({ cpc: minorToMajorInput(s.connects.costPerConnectCents), gst: String(s.connects.gstPercent), perBid: String(s.connects.defaultConnectsPerBid) });
  const [f, setF] = useState(init);
  const [errors, setErrors] = useState<FieldErrors>({});
  const save = useSaveSettings('Connects economics saved');
  useEffect(() => setF(init()), [s.connects]); // eslint-disable-line react-hooks/exhaustive-deps
  const cpcCents = majorToMinor(f.cpc);
  const perConnectPaise = fxRate && cpcCents && Number.isFinite(cpcCents) ? Math.round(cpcCents * fxRate * (1 + Number(f.gst || 0) / 100)) : 0;
  return (
    <FormCard
      title="Connects economics"
      subtitle="Default cost basis until you log real Connects purchases."
      onSubmit={() =>
        submitSettings(
          { connects: { costPerConnectCents: majorToMinor(f.cpc) ?? 0, gstPercent: Number(f.gst || 0), defaultConnectsPerBid: Number(f.perBid || 0) } },
          setErrors,
          save.mutate,
        )
      }
    >
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="Cost per Connect"
            value={f.cpc}
            onChange={(e) => setF({ ...f, cpc: e.target.value })}
            {...errProps(errors, 'connects.costPerConnectCents')}
            slotProps={{ htmlInput: { inputMode: 'decimal' }, input: { startAdornment: <InputAdornment position="start">$</InputAdornment> } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="GST on Connects"
            value={f.gst}
            onChange={(e) => setF({ ...f, gst: e.target.value })}
            {...errProps(errors, 'connects.gstPercent')}
            slotProps={{ htmlInput: { inputMode: 'decimal' }, input: { endAdornment: <InputAdornment position="end">%</InputAdornment> } }}
          />
        </Grid>
        <Grid size={{ xs: 12, sm: 4 }}>
          <TextField
            label="Default Connects per bid"
            value={f.perBid}
            onChange={(e) => setF({ ...f, perBid: e.target.value })}
            {...errProps(errors, 'connects.defaultConnectsPerBid')}
            slotProps={{ htmlInput: { inputMode: 'numeric' } }}
          />
        </Grid>
      </Grid>
      {perConnectPaise > 0 && (
        <Alert severity="info" variant="outlined" sx={{ mt: 2 }}>
          ≈ <b className="tnum">{formatINR(perConnectPaise)}</b> per Connect incl. GST · a {f.perBid || 0}-Connect bid costs ≈{' '}
          <b className="tnum">{formatINR(perConnectPaise * Number(f.perBid || 0))}</b>
        </Alert>
      )}
      <SaveBar loading={save.isPending} />
    </FormCard>
  );
}

// ───────────────────────── Security tab ─────────────────────────
function PasswordRule({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', color: ok ? 'success.main' : 'text.secondary' }}>
      {ok ? <CheckCircleRounded sx={{ fontSize: 16 }} /> : <RadioButtonUncheckedRounded sx={{ fontSize: 16 }} />}
      <Typography variant="caption">{children}</Typography>
    </Stack>
  );
}

function PasswordForm() {
  const [currentPassword, setCurrent] = useState('');
  const [newPassword, setNew] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const clear = useAuth((s) => s.clear);
  const change = useApiMutation((body: unknown) => api.post('/auth/password', body), {
    success: 'Password changed — every session was signed out. Please sign in again.',
    onSuccess: () => clear(),
  });
  const submit = () => {
    const body = { currentPassword, newPassword };
    const v = validate(changePasswordSchema, body);
    if (!v.ok) return setErrors(v.errors);
    if (newPassword !== confirm) return setErrors({ confirm: 'Passwords do not match' });
    setErrors({});
    change.mutate(body, { onError: (err) => setErrors(serverFieldErrors(err)) });
  };
  const type = show ? 'text' : 'password';
  return (
    <FormCard title="Password" subtitle="Changing it signs out every device and session." onSubmit={submit}>
      <Stack spacing={2}>
        <TextField
          label="Current password"
          type={type}
          value={currentPassword}
          onChange={(e) => setCurrent(e.target.value)}
          {...errProps(errors, 'currentPassword')}
          slotProps={{
            htmlInput: { autoComplete: 'current-password' },
            input: {
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton size="small" edge="end" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide passwords' : 'Show passwords'}>
                    {show ? <VisibilityOffRounded fontSize="small" /> : <VisibilityRounded fontSize="small" />}
                  </IconButton>
                </InputAdornment>
              ),
            },
          }}
        />
        <TextField label="New password" type={type} value={newPassword} onChange={(e) => setNew(e.target.value)} {...errProps(errors, 'newPassword')} slotProps={{ htmlInput: { autoComplete: 'new-password' } }} />
        <Stack direction="row" sx={{ flexWrap: 'wrap', columnGap: 2, rowGap: 0.5 }}>
          <PasswordRule ok={newPassword.length >= 12}>12+ characters</PasswordRule>
          <PasswordRule ok={/[A-Z]/.test(newPassword)}>Uppercase</PasswordRule>
          <PasswordRule ok={/[a-z]/.test(newPassword)}>Lowercase</PasswordRule>
          <PasswordRule ok={/\d/.test(newPassword)}>Number</PasswordRule>
        </Stack>
        <TextField label="Confirm new password" type={type} value={confirm} onChange={(e) => setConfirm(e.target.value)} {...errProps(errors, 'confirm')} slotProps={{ htmlInput: { autoComplete: 'new-password' } }} />
      </Stack>
      <SaveBar loading={change.isPending} label="Change password" />
    </FormCard>
  );
}

const codeInputProps = { htmlInput: { inputMode: 'numeric' as const, autoComplete: 'one-time-code', maxLength: 6, style: { letterSpacing: '0.4em', fontFamily: 'monospace', fontSize: 18 } } };

function TotpSection() {
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const [setup, setSetup] = useState<{ otpauthUrl: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [disableOpen, setDisableOpen] = useState(false);
  const [dCode, setDCode] = useState('');
  const [dPassword, setDPassword] = useState('');
  const [dErrors, setDErrors] = useState<FieldErrors>({});

  const begin = useApiMutation(() => api.post<{ otpauthUrl: string; secret: string }>('/auth/totp/setup'), { onSuccess: setSetup });
  const enable = useApiMutation((body: unknown) => api.post<UserDTO>('/auth/totp/enable', body), {
    success: 'Two-factor authentication is on',
    onSuccess: (u) => {
      setUser(u);
      setSetup(null);
      setCode('');
    },
  });
  const disable = useApiMutation((body: unknown) => api.post<UserDTO>('/auth/totp/disable', body), {
    success: 'Two-factor authentication disabled',
    onSuccess: (u) => {
      setUser(u);
      setDisableOpen(false);
      setDCode('');
      setDPassword('');
    },
  });

  const copy = (text: string, what: string) =>
    void navigator.clipboard
      .writeText(text)
      .then(() => toast.success(`${what} copied`))
      .catch(() => toast.error('Copy blocked — select the text manually'));

  const submitEnable = () => {
    const v = validate(totpCodeSchema, { code });
    if (!v.ok) return setErrors(v.errors);
    setErrors({});
    enable.mutate({ code }, { onError: (err) => setErrors(serverFieldErrors(err)) });
  };

  const submitDisable = () => {
    const body = { code: dCode, password: dPassword };
    const v = validate(totpDisableSchema, body);
    if (!v.ok) return setDErrors(v.errors);
    setDErrors({});
    disable.mutate(body, { onError: (err) => setDErrors(serverFieldErrors(err)) });
  };

  return (
    <SectionCard title="Two-factor authentication" subtitle="A time-based code from your authenticator app at every sign-in.">
      {user?.totpEnabled ? (
        <Stack spacing={2}>
          <Alert severity="success" icon={<VerifiedUserRounded />}>
            2FA is active on this account.
          </Alert>
          <Box>
            <Button color="error" variant="outlined" onClick={() => setDisableOpen(true)}>
              Disable 2FA
            </Button>
          </Box>
        </Stack>
      ) : !setup ? (
        <Stack spacing={2}>
          <Alert severity="warning" icon={<GppMaybeRounded />}>
            2FA is off. FreelanceOS holds bank and financial data — turning it on is strongly recommended.
          </Alert>
          <Box>
            <Button variant="contained" startIcon={<VerifiedUserRounded />} loading={begin.isPending} onClick={() => begin.mutate(undefined)}>
              Set up authenticator app
            </Button>
          </Box>
        </Stack>
      ) : (
        <Box
          component="form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submitEnable();
          }}
        >
          <Stack spacing={2}>
            <List dense disablePadding>
              {[
                'Open Google Authenticator, 1Password, Authy or similar.',
                'Add an account manually with the secret below (or paste the setup URL).',
                'Enter the 6-digit code the app shows to finish.',
              ].map((t, i) => (
                <ListItem key={t} disableGutters>
                  <ListItemIcon sx={{ minWidth: 32 }}>
                    <Chip size="small" label={i + 1} color="primary" sx={{ height: 22, minWidth: 22 }} />
                  </ListItemIcon>
                  <ListItemText primary={t} />
                </ListItem>
              ))}
            </List>
            <Paper variant="outlined" sx={{ p: 2, bgcolor: 'background.default' }}>
              <Stack spacing={1.5}>
                <Box>
                  <Typography variant="overline" color="text.secondary">
                    Secret key
                  </Typography>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <Typography sx={{ fontFamily: 'monospace', fontWeight: 700, wordBreak: 'break-all', flex: 1, userSelect: 'all' }}>{setup.secret}</Typography>
                    <Tooltip title="Copy secret">
                      <IconButton size="small" onClick={() => copy(setup.secret, 'Secret')} aria-label="Copy secret">
                        <ContentCopyRounded fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </Box>
                <Box>
                  <Typography variant="overline" color="text.secondary">
                    Setup URL (otpauth)
                  </Typography>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <Typography variant="caption" sx={{ fontFamily: 'monospace', wordBreak: 'break-all', flex: 1, userSelect: 'all' }}>
                      {setup.otpauthUrl}
                    </Typography>
                    <Tooltip title="Copy setup URL">
                      <IconButton size="small" onClick={() => copy(setup.otpauthUrl, 'Setup URL')} aria-label="Copy setup URL">
                        <ContentCopyRounded fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </Box>
              </Stack>
            </Paper>
            <TextField
              label="6-digit code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              {...errProps(errors, 'code')}
              slotProps={codeInputProps}
              sx={{ maxWidth: 240 }}
            />
            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
              <Button color="inherit" onClick={() => setSetup(null)} disabled={enable.isPending}>
                Cancel
              </Button>
              <Button type="submit" variant="contained" color="success" loading={enable.isPending}>
                Verify & turn on
              </Button>
            </Stack>
          </Stack>
        </Box>
      )}

      <FormDialog
        open={disableOpen}
        onClose={() => setDisableOpen(false)}
        title="Disable two-factor authentication?"
        description="Your account will be protected by your password only. Confirm with a current code and your password."
        submitLabel="Disable 2FA"
        submitColor="error"
        onSubmit={submitDisable}
        submitting={disable.isPending}
        maxWidth="xs"
        error={dErrors._form}
      >
        <Stack spacing={2}>
          <TextField label="6-digit code" autoFocus value={dCode} onChange={(e) => setDCode(e.target.value.replace(/\D/g, '').slice(0, 6))} {...errProps(dErrors, 'code')} slotProps={codeInputProps} />
          <TextField label="Password" type="password" value={dPassword} onChange={(e) => setDPassword(e.target.value)} {...errProps(dErrors, 'password')} slotProps={{ htmlInput: { autoComplete: 'current-password' } }} />
        </Stack>
      </FormDialog>
    </SectionCard>
  );
}

// ───────────────────────── Integrations tab ─────────────────────────
const INTEGRATIONS: { key: keyof IntegrationsDTO; name: string; what: string; env: string }[] = [
  { key: 'groq', name: 'Groq LLM', what: 'Fastest AI proposal drafting (~1–2 s).', env: 'GROQ_API_KEY' },
  { key: 'gemini', name: 'Google Gemini', what: 'Fallback AI + long SOW drafting.', env: 'GEMINI_API_KEY' },
  { key: 'embeddings', name: 'Portfolio embeddings', what: 'Semantic matching of jobs to your projects.', env: 'GEMINI_API_KEY' },
  { key: 'telegram', name: 'Telegram bot', what: 'Instant high-fit job alerts with 1-tap actions.', env: 'TELEGRAM_BOT_TOKEN + TELEGRAM_WEBHOOK_SECRET' },
  { key: 'upwork', name: 'Upwork API', what: 'Official job feed polling.', env: 'UPWORK_ACCESS_TOKEN' },
  { key: 'ingestWebhook', name: 'Signed job webhook', what: 'Push jobs from email workers, Zapier or Vollna.', env: 'INGEST_WEBHOOK_SECRET' },
  { key: 'redis', name: 'Redis', what: 'Shared cache, dedupe and multi-instance realtime.', env: 'REDIS_URL' },
  { key: 'demoFeed', name: 'Demo job feed', what: 'Generates sample jobs (development only).', env: 'DEMO_FEED_SECONDS' },
];

/** Install FreelanceOS as an app (PWA) + apply a downloaded update. Lives only here in Settings. */
function AppInstallCard() {
  const canInstall = usePwa((s) => s.canInstall);
  const updateReady = usePwa((s) => s.updateReady);
  const install = usePwa((s) => s.install);
  const applyUpdate = usePwa((s) => s.applyUpdate);
  const installed = typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches;
  const isIos = typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);

  return (
    <SectionCard title="Install as an app" subtitle="Open FreelanceOS in its own window, with a desktop or home-screen icon.">
      <Stack spacing={2}>
        {updateReady && (
          <Alert
            severity="info"
            action={
              <Button color="inherit" size="small" startIcon={<SystemUpdateAltRounded />} onClick={applyUpdate}>
                Update now
              </Button>
            }
          >
            A new version is ready.
          </Alert>
        )}
        {installed ? (
          <Alert severity="success" icon={<CheckCircleRounded />}>
            Installed — you're using the app version.
          </Alert>
        ) : canInstall ? (
          <Button variant="contained" startIcon={<InstallDesktopRounded />} onClick={() => void install()} sx={{ alignSelf: 'flex-start' }}>
            Install FreelanceOS
          </Button>
        ) : (
          <Typography variant="body2" color="text.secondary">
            {isIos
              ? 'In Safari, tap Share, then "Add to Home Screen".'
              : 'Use your browser menu → "Install FreelanceOS" (Chrome / Edge). Installing needs the deployed HTTPS version; it is not offered on the local dev server.'}
          </Typography>
        )}
        <Typography variant="caption" color="text.secondary">
          Only the app itself is stored for offline use — your jobs, invoices and money data never are.
        </Typography>
      </Stack>
    </SectionCard>
  );
}

function IntegrationsPanel({ s }: { s: SettingsDTO }) {
  const { data: ov, isPending } = useQuery(overviewQuery());
  const [chatId, setChatId] = useState(s.telegram.chatId);
  const [enabled, setEnabled] = useState(s.telegram.enabled);
  const [errors, setErrors] = useState<FieldErrors>({});
  const save = useSaveSettings('Telegram settings saved');
  useEffect(() => {
    setChatId(s.telegram.chatId);
    setEnabled(s.telegram.enabled);
  }, [s.telegram]);

  return (
    <Grid container spacing={2.5}>
      <Grid size={{ xs: 12, lg: 7 }}>
        <SectionCard title="Connected services" subtitle="Configured on the server via environment variables — each turns off cleanly when absent." noPadding>
          <List disablePadding>
            {INTEGRATIONS.map((it, i) => {
              const on = !!ov?.integrations[it.key];
              return (
                <ListItem key={it.key} divider={i < INTEGRATIONS.length - 1} sx={{ px: 2.5, py: 1.5, alignItems: 'flex-start' }}>
                  <ListItemIcon sx={{ minWidth: 36, mt: 0.25 }}>
                    {isPending ? <Skeleton variant="circular" width={20} height={20} /> : on ? <CheckCircleRounded color="success" /> : <RadioButtonUncheckedRounded color="disabled" />}
                  </ListItemIcon>
                  <ListItemText
                    primary={
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <span>{it.name}</span>
                        <Chip size="small" label={on ? 'Connected' : 'Not configured'} color={on ? 'success' : 'default'} variant="outlined" />
                      </Stack>
                    }
                    secondary={
                      <>
                        {it.what}
                        {!on && (
                          <Box component="span" sx={{ display: 'block', mt: 0.5, fontFamily: 'monospace', fontSize: 12 }}>
                            Set {it.env} in server/.env
                          </Box>
                        )}
                      </>
                    }
                    slotProps={{ primary: { sx: { fontWeight: 650 } } }}
                  />
                </ListItem>
              );
            })}
          </List>
        </SectionCard>
      </Grid>
      <Grid size={{ xs: 12, lg: 5 }} sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <AppInstallCard />
        <FormCard
          title="Telegram alerts"
          subtitle="Only this chat can trigger bot actions (log bid / skip)."
          onSubmit={() => submitSettings({ telegram: { chatId: chatId.trim(), enabled } }, setErrors, save.mutate)}
        >
          <Stack spacing={2}>
            {!ov?.integrations.telegram && !isPending && (
              <Alert severity="info" variant="outlined">
                The bot token isn't configured on the server yet — alerts stay off until it is.
              </Alert>
            )}
            <TextField
              label="Your chat ID"
              value={chatId}
              onChange={(e) => setChatId(e.target.value)}
              {...errProps(errors, 'telegram.chatId', 'Message your bot, then read the chat id from its getUpdates response.')}
              slotProps={{ htmlInput: { autoComplete: 'off' } }}
            />
            <FormControlLabel control={<Switch checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />} label="Send alerts for high-fit jobs" />
            <Typography variant="caption" color="text.secondary">
              Threshold is set in Bidding rules → alert fit score ({s.filters.alertMinFitScore}%).
            </Typography>
          </Stack>
          <SaveBar loading={save.isPending} />
        </FormCard>
      </Grid>
    </Grid>
  );
}

// ───────────────────────── page ─────────────────────────
export default function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const { data, isPending, isError, error, refetch } = useQuery(settingsQuery());
  const { data: ov } = useQuery(overviewQuery());

  // Legacy #security hash → ?tab=security
  useEffect(() => {
    if (window.location.hash === '#security' && params.get('tab') !== 'security') {
      setParams((p) => {
        const n = new URLSearchParams(p);
        n.set('tab', 'security');
        return n;
      }, { replace: true });
    }
  }, [params, setParams]);

  const raw = params.get('tab');
  const tab: TabKey = isTab(raw) ? raw : 'business';
  const setTab = (t: TabKey) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (t === 'business') n.delete('tab');
        else n.set('tab', t);
        return n;
      },
      { replace: true },
    );

  return (
    <Box>
      <PageHeader eyebrow="Workspace" title="Settings" subtitle="Your business identity, bidding rules, account security and connected services." />

      <Card sx={{ mb: 3, px: 1 }}>
        <Tabs value={tab} onChange={(_e, v: TabKey) => setTab(v)} variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile aria-label="Settings sections">
          {TABS.map((t) => (
            <Tab key={t.key} value={t.key} label={t.label} icon={t.icon as ReactElement} iconPosition="start" id={`settings-tab-${t.key}`} aria-controls={`settings-panel-${t.key}`} />
          ))}
        </Tabs>
      </Card>

      <Box role="tabpanel" id={`settings-panel-${tab}`} aria-labelledby={`settings-tab-${tab}`}>
        {tab === 'security' ? (
          <Grid container spacing={2.5}>
            <Grid size={{ xs: 12, lg: 6 }}>
              <PasswordForm />
            </Grid>
            <Grid size={{ xs: 12, lg: 6 }}>
              <TotpSection />
            </Grid>
          </Grid>
        ) : isPending ? (
          <Grid container spacing={2.5}>
            <Grid size={{ xs: 12, lg: 8 }}>
              <Skeleton variant="rounded" height={460} />
            </Grid>
            <Grid size={{ xs: 12, lg: 4 }}>
              <Skeleton variant="rounded" height={280} />
            </Grid>
          </Grid>
        ) : isError || !data ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={() => void refetch()}>
                Retry
              </Button>
            }
          >
            Could not load settings — {errorMessage(error)}
          </Alert>
        ) : tab === 'business' ? (
          <Grid container spacing={2.5}>
            <Grid size={{ xs: 12, lg: 8 }}>
              <ExporterForm s={data} />
            </Grid>
            <Grid size={{ xs: 12, lg: 4 }}>
              <ProfileTaxForm s={data} />
            </Grid>
          </Grid>
        ) : tab === 'rules' ? (
          <Grid container spacing={2.5}>
            <Grid size={{ xs: 12, lg: 7 }}>
              <FiltersForm s={data} />
            </Grid>
            <Grid size={{ xs: 12, lg: 5 }}>
              <ConnectsForm s={data} fxRate={ov?.fx.rate} />
            </Grid>
          </Grid>
        ) : (
          <IntegrationsPanel s={data} />
        )}
      </Box>
    </Box>
  );
}
