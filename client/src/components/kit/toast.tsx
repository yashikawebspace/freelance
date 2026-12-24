// Tiny toast system on MUI Snackbar + Alert (replaces sonner). API-compatible subset:
// toast.success / error / info / warning (message, { description })
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { Alert, AlertTitle, Snackbar } from '@mui/material';

type Severity = 'success' | 'error' | 'info' | 'warning';
interface ToastItem {
  id: number;
  severity: Severity;
  message: string;
  description?: string;
}
interface ToastState {
  queue: ToastItem[];
  push: (t: Omit<ToastItem, 'id'>) => void;
  shift: () => void;
}

let seq = 0;
const useToasts = create<ToastState>()((set) => ({
  queue: [],
  push: (t) => set((s) => ({ queue: [...s.queue.slice(-4), { ...t, id: ++seq }] })),
  shift: () => set((s) => ({ queue: s.queue.slice(1) })),
}));

const make = (severity: Severity) => (message: string, opts?: { description?: string }) =>
  useToasts.getState().push({ severity, message, description: opts?.description });

export const toast = { success: make('success'), error: make('error'), info: make('info'), warning: make('warning') };

/** Renders queued toasts one at a time (MUI guideline: never stack Snackbars). */
export function Toaster() {
  const current = useToasts((s) => s.queue[0]);
  const shift = useToasts((s) => s.shift);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (current) setOpen(true);
  }, [current]);

  return (
    <Snackbar
      key={current?.id}
      open={open && !!current}
      autoHideDuration={current?.severity === 'error' ? 6000 : 3500}
      onClose={(_e, reason) => reason !== 'clickaway' && setOpen(false)}
      slotProps={{ transition: { onExited: shift } }}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
    >
      {current ? (
        <Alert severity={current.severity} variant="filled" onClose={() => setOpen(false)} sx={{ minWidth: 300, maxWidth: 440, boxShadow: 6 }}>
          {current.description ? <AlertTitle sx={{ mb: 0.25 }}>{current.message}</AlertTitle> : current.message}
          {current.description}
        </Alert>
      ) : undefined}
    </Snackbar>
  );
}
