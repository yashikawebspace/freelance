import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Alert, Box, Button, Card, CardContent, IconButton, InputAdornment, Stack, TextField, Typography, type SxProps, type Theme } from '@mui/material';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import SendRounded from '@mui/icons-material/SendRounded';
import PaymentsRounded from '@mui/icons-material/PaymentsRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import ShieldRounded from '@mui/icons-material/ShieldRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import VisibilityOffRounded from '@mui/icons-material/VisibilityOffRounded';
import LockRounded from '@mui/icons-material/LockRounded';
import VerifiedUserRounded from '@mui/icons-material/VerifiedUserRounded';
import { loginSchema, type LoginResponse } from '@fos/shared';
import { api, ApiError } from '../lib/api.ts';
import { useAuth } from '../store/auth.ts';
import { validate, type FieldErrors } from '../lib/forms.ts';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const setSession = useAuth((s) => s.setSession);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [totp, setTotp] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading] = useState(false);
  const totpRef = useRef<HTMLInputElement>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setFormError('');
    const v = validate(loginSchema, { email, password, ...(needTotp ? { totp } : {}) });
    if (!v.ok) return setErrors(v.errors);
    setErrors({});
    setLoading(true);
    try {
      const res = await api.post<LoginResponse>('/auth/login', v.data);
      setSession(res);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from.startsWith('/') && !from.startsWith('//') ? from : '/', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        switch (err.code) {
          case 'TOTP_REQUIRED':
            setNeedTotp(true);
            setTimeout(() => totpRef.current?.focus(), 0);
            break;
          case 'INVALID_TOTP':
            setErrors({ totp: 'That code is invalid or expired — try the next one' });
            setTotp('');
            break;
          case 'INVALID_CREDENTIALS':
            setFormError('Email or password is incorrect.');
            setPassword('');
            break;
          case 'ACCOUNT_LOCKED':
            setFormError(err.message || 'Too many failed attempts. The account is temporarily locked.');
            break;
          case 'RATE_LIMITED':
            setFormError('Too many attempts. Please wait a few minutes and try again.');
            break;
          default:
            setFormError(err.message);
        }
      } else setFormError("Can't reach the server. Check that FreelanceOS is running and try again.");
    } finally {
      setLoading(false);
    }
  };

  const resetTotp = () => {
    setNeedTotp(false);
    setTotp('');
    setPassword('');
    setErrors({});
  };

  return (
    <Box
      sx={(t) => ({
        minHeight: '100vh',
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: { xs: 2, sm: 4 },
        bgcolor: 'background.default',
        // Faint dot grid for texture.
        backgroundImage: `radial-gradient(rgba(${t.vars.palette.text.primaryChannel} / 0.07) 1px, transparent 1px)`,
        backgroundSize: '22px 22px',
      })}
    >
      {/* Soft drifting colour glows (decorative). */}
      <Glow color="primary" size={520} sx={{ top: '-14%', left: '-8%', animationDelay: '0s' }} />
      <Glow color="secondary" size={460} sx={{ bottom: '-16%', right: '-6%', animationDelay: '-6s' }} />

      {/* Floating previews of what the app does — desktop only, hidden from screen readers. */}
      <PreviewChip sx={{ top: '18%', left: '12%' }} delay="0s" icon={<AutoAwesomeRounded />} color="secondary" title="92% fit" body="RAG portal · $2,500" />
      <PreviewChip sx={{ top: '62%', left: '9%' }} delay="-2s" icon={<SendRounded />} color="primary" title="Bid sent" body="in 2m 04s" />
      <PreviewChip sx={{ top: '24%', right: '11%' }} delay="-4s" icon={<PaymentsRounded />} color="success" title="Paid" body="₹2,43,120 credited" />
      <PreviewChip sx={{ top: '68%', right: '13%' }} delay="-1s" icon={<ReceiptLongRounded />} color="warning" title="INV-2026-014" body="Export · LUT 0%" />

      <Box sx={{ width: '100%', maxWidth: 410, position: 'relative', zIndex: 1 }}>
          <Card
            sx={(t) => ({
              borderRadius: '24px',
              backdropFilter: 'blur(14px)',
              backgroundColor: `rgba(${t.vars.palette.background.paperChannel} / 0.82)`,
              boxShadow: '0 24px 60px -18px rgba(16,24,40,0.25)',
              ...t.applyStyles('dark', { boxShadow: '0 24px 60px -18px rgba(0,0,0,0.6)' }),
            })}
          >
            <CardContent sx={{ p: { xs: 3, sm: 4.5 } }}>
              <Box
                sx={(t) => ({
                  width: 52,
                  height: 52,
                  mx: 'auto',
                  mb: 2.5,
                  borderRadius: '15px',
                  display: 'grid',
                  placeItems: 'center',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: 24,
                  background: `linear-gradient(135deg, ${t.vars.palette.primary.main}, ${t.vars.palette.secondary.main})`,
                  boxShadow: `0 10px 24px -6px rgba(${t.vars.palette.primary.mainChannel} / 0.55)`,
                })}
                aria-hidden
              >
                F
              </Box>
              <Typography variant="h5" component="h1" sx={{ textAlign: 'center', fontWeight: 800 }}>
                {needTotp ? 'Two-step verification' : 'Welcome back'}
              </Typography>
              <Typography color="text.secondary" sx={{ mt: 0.5, mb: 3.5, textAlign: 'center' }}>
                {needTotp ? 'Enter the code from your authenticator app.' : (
                  <>
                    Win work. <Box component="span" sx={{ color: 'primary.main', fontWeight: 700 }}>Get paid.</Box>
                  </>
                )}
              </Typography>
              <Box component="form" onSubmit={submit} noValidate>
                <Stack spacing={2.25}>
                  {formError && (
                    <Alert severity="error" role="alert">
                      {formError}
                    </Alert>
                  )}
                  {!needTotp ? (
                    <>
                      <TextField
                        label="Email"
                        type="email"
                        autoFocus
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        error={!!errors.email}
                        helperText={errors.email}
                        slotProps={{ htmlInput: { autoComplete: 'username' } }}
                      />
                      <TextField
                        label="Password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        error={!!errors.password}
                        helperText={errors.password}
                        slotProps={{
                          htmlInput: { autoComplete: 'current-password' },
                          input: {
                            endAdornment: (
                              <InputAdornment position="end">
                                <IconButton onClick={() => setShowPassword((v) => !v)} edge="end" size="small" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                                  {showPassword ? <VisibilityOffRounded fontSize="small" /> : <VisibilityRounded fontSize="small" />}
                                </IconButton>
                              </InputAdornment>
                            ),
                          },
                        }}
                      />
                    </>
                  ) : (
                    <>
                      <Alert severity="info" icon={<VerifiedUserRounded />}>
                        Signing in as <b>{email}</b>
                      </Alert>
                      <TextField
                        inputRef={totpRef}
                        label="Authentication code"
                        value={totp}
                        onChange={(e) => setTotp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        error={!!errors.totp}
                        helperText={errors.totp}
                        slotProps={{
                          htmlInput: {
                            inputMode: 'numeric',
                            autoComplete: 'one-time-code',
                            pattern: '\\d{6}',
                            maxLength: 6,
                            style: { letterSpacing: '0.5em', textAlign: 'center', fontSize: 22, fontFamily: 'monospace' },
                          },
                        }}
                      />
                    </>
                  )}
                  <Button type="submit" variant="contained" size="large" fullWidth loading={loading} startIcon={<LockRounded />} sx={{ py: 1.25 }}>
                    {needTotp ? 'Verify & sign in' : 'Sign in'}
                  </Button>
                  {needTotp && (
                    <Button color="inherit" onClick={resetTotp} sx={{ color: 'text.secondary' }}>
                      Use a different account
                    </Button>
                  )}
                </Stack>
              </Box>
            </CardContent>
          </Card>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.75, mt: 2.5 }}>
            <ShieldRounded sx={{ fontSize: 15 }} /> Encrypted session
          </Typography>
        </Box>
    </Box>
  );
}

type Tone = 'primary' | 'secondary' | 'success' | 'warning';

function Glow({ color, size, sx }: { color: 'primary' | 'secondary'; size: number; sx: SxProps<Theme> }) {
  return (
    <Box
      aria-hidden
      sx={[
        (t) => ({
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: '50%',
          filter: 'blur(70px)',
          opacity: 0.35,
          background: t.vars.palette[color].main,
          animation: 'fosDrift 18s ease-in-out infinite alternate',
          '@keyframes fosDrift': { from: { transform: 'translate(0,0) scale(1)' }, to: { transform: 'translate(40px,30px) scale(1.12)' } },
          ...t.applyStyles('dark', { opacity: 0.22 }),
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    />
  );
}

function PreviewChip({ icon, color, title, body, delay, sx }: { icon: ReactNode; color: Tone; title: string; body: string; delay: string; sx: SxProps<Theme> }) {
  return (
    <Stack
      aria-hidden
      direction="row"
      spacing={1.25}
      sx={[
        (t) => ({
          display: { xs: 'none', lg: 'flex' },
          position: 'absolute',
          alignItems: 'center',
          px: 1.75,
          py: 1.25,
          borderRadius: '14px',
          bgcolor: `rgba(${t.vars.palette.background.paperChannel} / 0.9)`,
          border: `1px solid ${t.vars.palette.divider}`,
          boxShadow: '0 12px 30px -12px rgba(16,24,40,0.22)',
          animation: 'fosFloat 7s ease-in-out infinite',
          animationDelay: delay,
          '@keyframes fosFloat': { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-10px)' } },
        }),
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Box
        sx={(t) => ({
          width: 34,
          height: 34,
          borderRadius: '10px',
          display: 'grid',
          placeItems: 'center',
          bgcolor: `rgba(${t.vars.palette[color].mainChannel} / 0.14)`,
          color: t.vars.palette[color].main,
          '& svg': { fontSize: 18 },
        })}
      >
        {icon}
      </Box>
      <Box>
        <Typography sx={{ fontWeight: 750, fontSize: 13.5, lineHeight: 1.2 }}>{title}</Typography>
        <Typography variant="caption" color="text.secondary">
          {body}
        </Typography>
      </Box>
    </Stack>
  );
}
