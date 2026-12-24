import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Box, Dialog, InputAdornment, List, ListItemButton, ListItemText, TextField, Typography } from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import KeyboardReturnRounded from '@mui/icons-material/KeyboardReturnRounded';
import { useUi } from '../../store/ui.ts';
import { prefetchRoute, ROUTES } from '../../routes.ts';

interface Cmd {
  id: string;
  label: string;
  hint: string;
  run: () => void;
  warm?: () => void;
}

/** Ctrl/Cmd+K palette: fuzzy-ish filter, ↑ ↓ Enter, Esc. */
export function CommandPalette() {
  const open = useUi((s) => s.paletteOpen);
  const setOpen = useUi((s) => s.setPaletteOpen);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);

  const commands = useMemo<Cmd[]>(() => {
    const go = (path: string) => () => navigate(path);
    return [
      ...ROUTES.map((r) => ({ id: `nav-${r.key}`, label: r.label, hint: r.description, run: go(r.path), warm: () => prefetchRoute(r.key, qc) })),
      { id: 'add-job', label: 'Add a job manually', hint: 'Job Radar', run: go('/radar?add=1') },
      { id: 'new-contract', label: 'New client contract', hint: 'Clients', run: go('/clients?new=1') },
      { id: 'sow', label: 'Draft a SOW with AI', hint: 'Clients', run: go('/clients?sow=1') },
      { id: 'new-proforma', label: 'New proforma invoice', hint: 'Invoices', run: go('/invoices?new=PROFORMA') },
      { id: 'new-final', label: 'New export invoice', hint: 'Invoices', run: go('/invoices?new=FINAL_EXPORT_INVOICE') },
      { id: 'add-expense', label: 'Log an expense', hint: 'Finance', run: go('/finance?addExpense=1') },
      { id: 'top-up', label: 'Top up Connects', hint: 'Finance', run: go('/finance?addExpense=connects') },
      { id: 'add-portfolio', label: 'Add portfolio project', hint: 'Portfolio', run: go('/portfolio?new=1') },
      { id: 'security', label: 'Password & two-factor auth', hint: 'Settings', run: go('/settings?tab=security') },
    ];
  }, [navigate, qc]);

  const filtered = useMemo(() => {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    return commands.filter((c) => terms.every((t) => `${c.label} ${c.hint}`.toLowerCase().includes(t)));
  }, [commands, q]);

  useEffect(() => {
    if (open) {
      setQ('');
      setActive(0);
    }
  }, [open]);
  useEffect(() => setActive(0), [q]);

  const run = (c: Cmd | undefined) => {
    if (!c) return;
    setOpen(false);
    c.run();
  };

  return (
    <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="sm" slotProps={{ paper: { sx: { position: 'absolute', top: '12vh', m: 2 } } }}>
      <Box sx={{ p: 2, pb: 1 }}>
        <TextField
          autoFocus
          placeholder="Search pages and actions…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setActive((a) => Math.min(filtered.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === 'Enter') {
              e.preventDefault();
              run(filtered[active]);
            }
          }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRounded />
                </InputAdornment>
              ),
            },
            htmlInput: { 'aria-label': 'Command', 'aria-controls': 'cmd-list', 'aria-activedescendant': filtered[active] ? `cmd-${filtered[active]!.id}` : undefined },
          }}
        />
      </Box>
      <List id="cmd-list" role="listbox" sx={{ maxHeight: 380, overflowY: 'auto', px: 1, pb: 1 }}>
        {filtered.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: 'center' }}>
            No matches
          </Typography>
        )}
        {filtered.map((c, i) => (
          <ListItemButton
            key={c.id}
            id={`cmd-${c.id}`}
            role="option"
            aria-selected={i === active}
            selected={i === active}
            onMouseEnter={() => {
              setActive(i);
              c.warm?.();
            }}
            onClick={() => run(c)}
            sx={{ mx: 0 }}
          >
            <ListItemText primary={c.label} secondary={c.hint} slotProps={{ primary: { sx: { fontWeight: 600 } } }} />
            {i === active && <KeyboardReturnRounded fontSize="small" color="action" />}
          </ListItemButton>
        ))}
      </List>
    </Dialog>
  );
}
