// Loading & error states: skeletons shaped like the real layouts, full-screen loader, error boundary.
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Alert, AlertTitle, Box, Button, Card, CardContent, CircularProgress, Grid, Skeleton, Stack, Typography } from '@mui/material';

export function FullScreenLoader({ text = 'Loading FreelanceOS…' }: { text?: string }) {
  return (
    <Stack spacing={2} sx={{ height: '100vh', alignItems: 'center', justifyContent: 'center', bgcolor: 'background.default' }} role="status" aria-live="polite">
      <Box
        sx={(t) => ({
          width: 48,
          height: 48,
          borderRadius: 3,
          display: 'grid',
          placeItems: 'center',
          color: '#fff',
          fontWeight: 800,
          background: `linear-gradient(135deg, ${t.vars.palette.primary.main}, ${t.vars.palette.secondary.main})`,
        })}
      >
        F
      </Box>
      <CircularProgress size={22} thickness={5} />
      <Typography variant="body2" color="text.secondary">
        {text}
      </Typography>
    </Stack>
  );
}

export function SkeletonStatRow({ count = 4 }: { count?: number }) {
  return (
    <Grid container spacing={2} sx={{ mb: 3 }}>
      {Array.from({ length: count }, (_, i) => (
        <Grid key={i} size={{ xs: 12, sm: 6, lg: 12 / count }}>
          <Card>
            <CardContent>
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 1.5 }}>
                <Skeleton variant="rounded" width={36} height={36} />
                <Skeleton width="45%" />
              </Stack>
              <Skeleton height={36} width="65%" />
              <Skeleton width="40%" />
            </CardContent>
          </Card>
        </Grid>
      ))}
    </Grid>
  );
}

export function SkeletonList({ rows = 5, height = 72 }: { rows?: number; height?: number }) {
  return (
    <Stack spacing={1.5}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} variant="rounded" height={height} />
      ))}
    </Stack>
  );
}

export function SkeletonTable({ rows = 6 }: { rows?: number }) {
  return (
    <Card>
      <Box sx={{ p: 2 }}>
        <Skeleton width="30%" height={28} />
      </Box>
      {Array.from({ length: rows }, (_, i) => (
        <Stack key={i} direction="row" spacing={2} sx={{ px: 2, py: 1.25, borderTop: 1, borderColor: 'divider' }}>
          <Skeleton width="35%" />
          <Skeleton width="15%" />
          <Skeleton width="15%" />
          <Skeleton width="20%" />
        </Stack>
      ))}
    </Card>
  );
}

/** Generic route-level skeleton: header + KPI row + two content blocks. */
export function PageSkeleton({ kpis = 4 }: { kpis?: number }) {
  return (
    <Box aria-busy="true" aria-label="Loading page">
      <Skeleton width={260} height={44} sx={{ maxWidth: "100%" }} />
      <Skeleton width={420} sx={{ mb: 3, maxWidth: "100%" }} />
      {kpis > 0 && <SkeletonStatRow count={kpis} />}
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, lg: 5 }}>
          <SkeletonList rows={4} height={110} />
        </Grid>
        <Grid size={{ xs: 12, lg: 7 }}>
          <Skeleton variant="rounded" height={460} />
        </Grid>
      </Grid>
    </Box>
  );
}

interface EBState {
  error: Error | null;
}

/** Route-level error boundary with retry; resets when `resetKey` (route) changes. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, EBState> {
  state: EBState = { error: null };

  static getDerivedStateFromError(error: Error): EBState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI error', error, info.componentStack);
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Alert
        severity="error"
        variant="outlined"
        action={
          <Button color="inherit" size="small" onClick={() => this.setState({ error: null })}>
            Retry
          </Button>
        }
      >
        <AlertTitle>This section failed to load</AlertTitle>
        {this.state.error.message || 'Unexpected error'}
      </Alert>
    );
  }
}
