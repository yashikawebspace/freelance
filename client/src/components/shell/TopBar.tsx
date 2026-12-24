import { memo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  AppBar,
  Avatar,
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Skeleton,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
  useColorScheme,
} from '@mui/material';
import MenuRounded from '@mui/icons-material/MenuRounded';
import MenuOpenRounded from '@mui/icons-material/MenuOpenRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import LightModeRounded from '@mui/icons-material/LightModeRounded';
import DarkModeRounded from '@mui/icons-material/DarkModeRounded';
import NotificationsActiveRounded from '@mui/icons-material/NotificationsActiveRounded';
import NotificationsOffRounded from '@mui/icons-material/NotificationsOffRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import TokenRounded from '@mui/icons-material/TokenRounded';
import CurrencyExchangeRounded from '@mui/icons-material/CurrencyExchangeRounded';
import { overviewQuery } from '../../api/queries.ts';
import { useUi } from '../../store/ui.ts';
import { useAuth } from '../../store/auth.ts';
import { api } from '../../lib/api.ts';
import { formatINRWhole, formatUSD } from '../../lib/format.ts';

const SyncChip = memo(function SyncChip() {
  const status = useUi((s) => s.socketStatus);
  const cfg = {
    live: { color: 'success' as const, label: 'Live' },
    connecting: { color: 'warning' as const, label: 'Connecting' },
    offline: { color: 'error' as const, label: 'Offline' },
  }[status];
  return (
    <Tooltip title="Real-time sync — updates appear without refreshing">
      <Chip
        role="status"
        aria-live="polite"
        size="small"
        variant="outlined"
        color={cfg.color}
        label={cfg.label}
        icon={
          <Box
            component="span"
            sx={(t) => ({
              width: 8,
              height: 8,
              borderRadius: '50%',
              bgcolor: t.vars.palette[cfg.color].main,
              ml: '8px !important',
              animation: status === 'live' ? 'fosPulse 2s ease-in-out infinite' : undefined,
              '@keyframes fosPulse': { '0%,100%': { opacity: 1 }, '50%': { opacity: 0.35 } },
            })}
          />
        }
        sx={{ fontWeight: 700 }}
      />
    </Tooltip>
  );
});

function ThemeToggle() {
  const { mode, systemMode, setMode } = useColorScheme();
  const resolved = mode === 'system' ? systemMode : mode;
  const next = resolved === 'dark' ? 'light' : 'dark';
  return (
    <Tooltip title={`Switch to ${next} mode`}>
      <IconButton onClick={() => setMode(next)} aria-label={`Switch to ${next} mode`}>
        {resolved === 'dark' ? <LightModeRounded /> : <DarkModeRounded />}
      </IconButton>
    </Tooltip>
  );
}

export function TopBar({ onMenu, mini, onToggleMini }: { onMenu: () => void; mini: boolean; onToggleMini: () => void }) {
  const { data: ov, isPending } = useQuery(overviewQuery());
  const navigate = useNavigate();
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const soundEnabled = useUi((s) => s.soundEnabled);
  const toggleSound = useUi((s) => s.toggleSound);
  const user = useAuth((s) => s.user);
  const clear = useAuth((s) => s.clear);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  const logout = async () => {
    setAnchor(null);
    try {
      await api.post('/auth/logout');
    } finally {
      clear();
      navigate('/login', { replace: true });
    }
  };

  const initials = (user?.name ?? user?.email ?? 'U')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <AppBar position="sticky">
      <Toolbar sx={{ gap: 1, minHeight: { xs: 60, sm: 64 } }}>
        <IconButton onClick={onMenu} sx={{ display: { lg: 'none' } }} aria-label="Open navigation">
          <MenuRounded />
        </IconButton>
        <Tooltip title={mini ? 'Expand sidebar' : 'Collapse sidebar'}>
          <IconButton onClick={onToggleMini} sx={{ display: { xs: 'none', lg: 'inline-flex' } }} aria-label="Toggle sidebar">
            {mini ? <MenuRounded /> : <MenuOpenRounded />}
          </IconButton>
        </Tooltip>

        <Button
          onClick={() => setPaletteOpen(true)}
          color="inherit"
          startIcon={<SearchRounded />}
          sx={(t) => ({
            justifyContent: 'flex-start',
            color: 'text.secondary',
            fontWeight: 500,
            bgcolor: t.vars.palette.background.default,
            border: `1px solid ${t.vars.palette.divider}`,
            width: { xs: 'auto', md: 340 },
            minWidth: 0,
            px: 1.5,
          })}
          aria-label="Search or run a command"
        >
          <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' }, flex: 1, textAlign: 'left' }}>
            Search or jump to…
          </Box>
          <Box component="kbd" sx={{ display: { xs: 'none', md: 'inline' }, fontFamily: 'inherit', fontSize: 11, px: 0.75, py: 0.25, borderRadius: 1, border: 1, borderColor: 'divider' }}>
            Ctrl K
          </Box>
        </Button>

        <Box sx={{ flex: 1 }} />

        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <SyncChip />
          <Tooltip title={ov ? `Wallet value ${formatUSD(ov.wallet.valueCents)} · ${formatINRWhole(ov.wallet.valuePaise)} — click to log a top-up` : 'Connects wallet'}>
            <Chip
              icon={<TokenRounded />}
              color="warning"
              variant="outlined"
              onClick={() => navigate('/finance?addExpense=connects')}
              label={isPending ? <Skeleton width={56} /> : `${ov?.wallet.balance ?? 0} Connects`}
              sx={{ display: { xs: 'none', md: 'inline-flex' }, fontWeight: 700 }}
            />
          </Tooltip>
          <Tooltip title={ov ? `${ov.fx.source} · ${new Date(ov.fx.fetchedAt).toLocaleString()}${ov.fx.stale ? ' (stale)' : ''}` : 'USD → INR'}>
            <Chip
              icon={<CurrencyExchangeRounded />}
              variant="outlined"
              color={ov?.fx.stale ? 'warning' : 'default'}
              label={isPending ? <Skeleton width={48} /> : `₹${ov?.fx.rate.toFixed(2) ?? '—'}`}
              sx={{ display: { xs: 'none', sm: 'inline-flex' }, fontWeight: 700 }}
            />
          </Tooltip>
          <Tooltip title={soundEnabled ? 'Mute new-job chime' : 'Unmute new-job chime'}>
            <IconButton onClick={toggleSound} aria-pressed={soundEnabled} aria-label="Toggle new-job sound">
              {soundEnabled ? <NotificationsActiveRounded /> : <NotificationsOffRounded />}
            </IconButton>
          </Tooltip>
          <ThemeToggle />
          <Divider orientation="vertical" flexItem sx={{ mx: 0.5, display: { xs: 'none', sm: 'block' } }} />
          <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label="Account menu" sx={{ p: 0.5 }}>
            <Avatar sx={(t) => ({ width: 34, height: 34, fontSize: 14, fontWeight: 700, bgcolor: `rgba(${t.vars.palette.primary.mainChannel} / 0.15)`, color: 'primary.main' })}>
              {initials}
            </Avatar>
          </IconButton>
        </Stack>

        <Menu anchorEl={anchor} open={!!anchor} onClose={() => setAnchor(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
          <Box sx={{ px: 2, py: 1.25, minWidth: 220 }}>
            <Typography sx={{ fontWeight: 700 }}>{user?.name ?? 'Owner'}</Typography>
            <Typography variant="body2" color="text.secondary">
              {user?.email}
            </Typography>
            <Chip size="small" sx={{ mt: 1 }} color={user?.totpEnabled ? 'success' : 'warning'} variant="outlined" label={user?.totpEnabled ? '2FA enabled' : '2FA off — enable it'} />
          </Box>
          <Divider />
          <MenuItem
            onClick={() => {
              setAnchor(null);
              navigate('/settings?tab=security');
            }}
          >
            <ListItemIcon>
              <TuneRounded fontSize="small" />
            </ListItemIcon>
            Settings & security
          </MenuItem>
          <MenuItem onClick={() => void logout()} sx={{ color: 'error.main' }}>
            <ListItemIcon>
              <LogoutRounded fontSize="small" color="error" />
            </ListItemIcon>
            Sign out
          </MenuItem>
        </Menu>
      </Toolbar>
    </AppBar>
  );
}
