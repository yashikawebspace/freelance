import { memo, type ReactElement } from 'react';
import { NavLink, useLocation } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Chip,
  Divider,
  Drawer,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import SpaceDashboardRounded from '@mui/icons-material/SpaceDashboardRounded';
import RadarRounded from '@mui/icons-material/RadarRounded';
import InsightsRounded from '@mui/icons-material/InsightsRounded';
import HandshakeRounded from '@mui/icons-material/HandshakeRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import AccountBalanceWalletRounded from '@mui/icons-material/AccountBalanceWalletRounded';
import WorkspacesRounded from '@mui/icons-material/WorkspacesRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import { overviewQuery } from '../../api/queries.ts';
import { prefetchRoute, ROUTES, type NavGroup, type RouteKey } from '../../routes.ts';
import { formatUSDCompact } from '../../lib/format.ts';

export const DRAWER_WIDTH = 264;
export const DRAWER_MINI = 76;

const ICONS: Record<RouteKey, ReactElement> = {
  dashboard: <SpaceDashboardRounded />,
  radar: <RadarRounded />,
  funnel: <InsightsRounded />,
  crm: <HandshakeRounded />,
  invoices: <ReceiptLongRounded />,
  finance: <AccountBalanceWalletRounded />,
  portfolio: <WorkspacesRounded />,
  settings: <TuneRounded />,
};
const GROUPS: NavGroup[] = ['Home', 'Win work', 'Deliver', 'Money', 'Workspace'];

function Brand({ mini }: { mini: boolean }) {
  return (
    <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', px: mini ? 0 : 2.5, justifyContent: mini ? 'center' : 'flex-start', height: 64 }}>
      <Box
        sx={(t) => ({
          width: 34,
          height: 34,
          borderRadius: 2.5,
          display: 'grid',
          placeItems: 'center',
          color: '#fff',
          fontWeight: 800,
          fontSize: 16,
          flexShrink: 0,
          background: `linear-gradient(135deg, ${t.vars.palette.primary.main} 0%, ${t.vars.palette.secondary.main} 100%)`,
          boxShadow: `0 6px 16px rgba(${t.vars.palette.primary.mainChannel} / 0.3)`,
        })}
        aria-hidden
      >
        F
      </Box>
      {!mini && (
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.1 }}>FreelanceOS</Typography>
          <Typography variant="caption" color="text.secondary" noWrap>
            Win, deliver & get paid
          </Typography>
        </Box>
      )}
    </Stack>
  );
}

const NavContent = memo(function NavContent({ mini }: { mini: boolean }) {
  const { data: ov } = useQuery(overviewQuery());
  const qc = useQueryClient();
  const { pathname } = useLocation();

  const badge: Partial<Record<RouteKey, { v: string; color: 'primary' | 'success' | 'info' }>> = ov
    ? {
        radar: ov.newJobs ? { v: String(ov.newJobs), color: 'info' } : undefined,
        crm: ov.activeContracts ? { v: String(ov.activeContracts), color: 'success' } : undefined,
        finance: ov.grossBilledMonthCents ? { v: formatUSDCompact(ov.grossBilledMonthCents), color: 'primary' } : undefined,
      }
    : {};

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Brand mini={mini} />
      <Divider />
      <Box component="nav" aria-label="Main" sx={{ flex: 1, overflowY: 'auto', py: 1 }}>
        {GROUPS.map((g) => (
          <List
            key={g}
            dense
            subheader={
              mini || g === 'Home' ? undefined : (
                <ListSubheader disableSticky sx={{ bgcolor: 'transparent', lineHeight: '32px', fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'text.disabled', px: 3 }}>
                  {g}
                </ListSubheader>
              )
            }
            sx={{ py: 0.25 }}
          >
            {ROUTES.filter((r) => r.group === g).map((r) => {
              const selected = r.path === '/' ? pathname === '/' : pathname.startsWith(r.path);
              const b = badge[r.key];
              const item = (
                <ListItemButton
                  key={r.key}
                  component={NavLink}
                  to={r.path}
                  selected={selected}
                  onMouseEnter={() => prefetchRoute(r.key, qc)}
                  onFocus={() => prefetchRoute(r.key, qc)}
                  sx={{ justifyContent: mini ? 'center' : 'flex-start', minHeight: 42 }}
                  aria-label={mini ? r.label : undefined}
                >
                  <ListItemIcon sx={{ minWidth: mini ? 0 : 36, color: 'text.secondary', '& svg': { fontSize: 21 } }}>{ICONS[r.key]}</ListItemIcon>
                  {!mini && (
                    <>
                      <ListItemText primary={r.label} slotProps={{ primary: { sx: { fontWeight: selected ? 700 : 600, fontSize: 14 } } }} />
                      {b && <Chip size="small" color={b.color} variant={selected ? 'filled' : 'outlined'} label={b.v} sx={{ height: 20, fontSize: 11 }} />}
                    </>
                  )}
                </ListItemButton>
              );
              return mini ? (
                <Tooltip key={r.key} title={r.label} placement="right">
                  {item}
                </Tooltip>
              ) : (
                item
              );
            })}
          </List>
        ))}
      </Box>
      {!mini && ov && (
        <Box sx={{ p: 2 }}>
          <Box sx={(t) => ({ p: 1.75, borderRadius: 3, bgcolor: t.vars.palette.background.default, border: `1px solid ${t.vars.palette.divider}` })}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, display: 'block', mb: 1 }}>
              INTEGRATIONS
            </Typography>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
              {(
                [
                  ['groq', 'Groq'],
                  ['gemini', 'Gemini'],
                  ['embeddings', 'RAG'],
                  ['telegram', 'Telegram'],
                  ['upwork', 'Upwork'],
                  ['redis', 'Redis'],
                ] as const
              ).map(([k, label]) => (
                <Chip
                  key={k}
                  size="small"
                  label={label}
                  variant="outlined"
                  color={ov.integrations[k] ? 'success' : 'default'}
                  sx={{ height: 22, fontSize: 11, opacity: ov.integrations[k] ? 1 : 0.6 }}
                  title={ov.integrations[k] ? `${label}: connected` : `${label}: not configured`}
                />
              ))}
            </Stack>
          </Box>
        </Box>
      )}
    </Box>
  );
});

export function NavDrawer({ mini, mobileOpen, onMobileClose }: { mini: boolean; mobileOpen: boolean; onMobileClose: () => void }) {
  const width = mini ? DRAWER_MINI : DRAWER_WIDTH;
  return (
    <>
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={onMobileClose}
        ModalProps={{ keepMounted: true }}
        sx={{ display: { xs: 'block', lg: 'none' }, '& .MuiDrawer-paper': { width: DRAWER_WIDTH } }}
      >
        <NavContent mini={false} />
      </Drawer>
      <Drawer
        variant="permanent"
        open
        sx={(t) => ({
          display: { xs: 'none', lg: 'block' },
          width,
          flexShrink: 0,
          transition: t.transitions.create('width', { duration: t.transitions.duration.shorter }),
          '& .MuiDrawer-paper': { width, overflowX: 'hidden', transition: t.transitions.create('width', { duration: t.transitions.duration.shorter }) },
        })}
      >
        <NavContent mini={mini} />
      </Drawer>
    </>
  );
}
