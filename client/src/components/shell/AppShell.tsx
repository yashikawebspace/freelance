import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { Box, Container, Link } from '@mui/material';
import { useRealtime } from '../../hooks/useRealtime.ts';
import { useUi } from '../../store/ui.ts';
import { NavDrawer } from './NavDrawer.tsx';
import { TopBar } from './TopBar.tsx';
import { CommandPalette } from './CommandPalette.tsx';

const MINI_KEY = 'fos.navMini';
const readMini = () => {
  try {
    return localStorage.getItem(MINI_KEY) === '1';
  } catch {
    return false;
  }
};

export function AppShell() {
  useRealtime();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mini, setMini] = useState(readMini);
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);

  useEffect(() => setMobileOpen(false), [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(!useUi.getState().paletteOpen);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setPaletteOpen]);

  const toggleMini = () =>
    setMini((m) => {
      try {
        localStorage.setItem(MINI_KEY, m ? '0' : '1');
      } catch {
        /* storage unavailable */
      }
      return !m;
    });

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <Link
        href="#main"
        sx={{ position: 'absolute', left: -9999, zIndex: 2000, '&:focus': { left: 16, top: 16, bgcolor: 'primary.main', color: 'primary.contrastText', px: 2, py: 1, borderRadius: 2 } }}
      >
        Skip to content
      </Link>
      <NavDrawer mini={mini} mobileOpen={mobileOpen} onMobileClose={() => setMobileOpen(false)} />
      <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <TopBar onMenu={() => setMobileOpen(true)} mini={mini} onToggleMini={toggleMini} />
        <Box component="main" id="main" tabIndex={-1} sx={{ flex: 1, outline: 'none', py: { xs: 2.5, md: 4 } }}>
          <Container maxWidth="xl" sx={{ px: { xs: 2, md: 4 } }}>
            <Outlet />
          </Container>
        </Box>
      </Box>
      <CommandPalette />
    </Box>
  );
}
