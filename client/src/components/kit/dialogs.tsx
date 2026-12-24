// Dialog primitives: FormDialog (any form) and ConfirmDialog (destructive confirmations).
import type { FormEvent, ReactNode } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  useMediaQuery,
  type Breakpoint,
  type Theme,
} from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';

export function FormDialog({
  open,
  onClose,
  title,
  description,
  children,
  submitLabel = 'Save',
  onSubmit,
  submitting,
  error,
  maxWidth = 'sm',
  extraActions,
  submitColor = 'primary',
  hideSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  submitLabel?: ReactNode;
  onSubmit?: () => void;
  submitting?: boolean;
  /** Form-level error (e.g. server message). */
  error?: string;
  maxWidth?: Breakpoint;
  extraActions?: ReactNode;
  submitColor?: 'primary' | 'secondary' | 'success' | 'error' | 'warning';
  hideSubmit?: boolean;
}) {
  const fullScreen = useMediaQuery((t: Theme) => t.breakpoints.down('sm'));
  const handle = (e: FormEvent) => {
    e.preventDefault();
    if (!submitting) onSubmit?.();
  };
  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : onClose}
      fullWidth
      maxWidth={maxWidth}
      fullScreen={fullScreen}
      slotProps={{ paper: { component: 'form', onSubmit: handle, noValidate: true } as object }}
    >
      <DialogTitle sx={{ pr: 6 }}>
        {title}
        <IconButton aria-label="Close" onClick={onClose} disabled={submitting} sx={{ position: 'absolute', right: 12, top: 12 }}>
          <CloseRounded />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {description && <DialogContentText sx={{ mb: 2 }}>{description}</DialogContentText>}
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}
        {children}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
        {extraActions}
        <Button onClick={onClose} color="inherit" disabled={submitting}>
          Cancel
        </Button>
        {!hideSubmit && (
          <Button type="submit" variant="contained" color={submitColor} loading={submitting}>
            {submitLabel}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = 'Confirm',
  danger,
  loading,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: ReactNode;
  body?: ReactNode;
  confirmLabel?: ReactNode;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={loading ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>{title}</DialogTitle>
      {body && (
        <DialogContent>
          <DialogContentText>{body}</DialogContentText>
        </DialogContent>
      )}
      <DialogActions sx={{ px: 3, pb: 2.5 }}>
        <Button onClick={onClose} color="inherit" disabled={loading}>
          Cancel
        </Button>
        <Button onClick={onConfirm} variant="contained" color={danger ? 'error' : 'primary'} loading={loading} autoFocus>
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
