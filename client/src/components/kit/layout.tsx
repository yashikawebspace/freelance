// Page-level building blocks shared by every screen.
import type { ReactNode } from 'react';
import { Avatar, Box, Button, Card, CardContent, CardHeader, Divider, Link, Stack, Typography, type SxProps, type Theme } from '@mui/material';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import InboxRounded from '@mui/icons-material/InboxRounded';
import type { StatusColor } from '../../theme.ts';
import { isSafeHttpUrl } from '../../lib/format.ts';

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { md: 'flex-end' }, mb: 3 }}>
      <Box sx={{ minWidth: 0 }}>
        {eyebrow && (
          <Typography variant="overline" color="primary" sx={{ display: 'block', lineHeight: 1.6 }}>
            {eyebrow}
          </Typography>
        )}
        <Typography variant="h4" component="h1">
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, maxWidth: 720 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
      {actions && (
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1, flexShrink: 0 }}>
          {actions}
        </Stack>
      )}
    </Stack>
  );
}

/** Card with a consistent header row; content padding optional (tables/grids want none). */
export function SectionCard({
  title,
  subtitle,
  action,
  children,
  noPadding,
  sx,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  noPadding?: boolean;
  sx?: SxProps<Theme>;
}) {
  return (
    <Card sx={{ display: 'flex', flexDirection: 'column', ...((sx as object) ?? {}) }}>
      {(title || action) && (
        <>
          <CardHeader title={title} subheader={subtitle} action={action} />
          <Divider />
        </>
      )}
      {noPadding ? children : <CardContent sx={{ flex: 1 }}>{children}</CardContent>}
    </Card>
  );
}

/** KPI tile: icon chip, label, big tabular number, optional hint line. */
export function StatCard({
  label,
  value,
  hint,
  icon,
  color = 'primary',
  loading,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  color?: Exclude<StatusColor, 'default'>;
  loading?: boolean;
}) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 1.5 }}>
          {icon && (
            <Avatar
              variant="rounded"
              sx={(t) => ({
                width: 36,
                height: 36,
                borderRadius: 2.5,
                bgcolor: `rgba(${t.vars.palette[color].mainChannel} / 0.12)`,
                color: t.vars.palette[color].main,
                '& svg': { fontSize: 20 },
              })}
            >
              {icon}
            </Avatar>
          )}
          <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600 }}>
            {label}
          </Typography>
        </Stack>
        {loading ? (
          <Box sx={(t) => ({ height: 34, width: '60%', borderRadius: 2, bgcolor: t.vars.palette.action.hover })} />
        ) : (
          <Typography className="tnum" sx={{ fontSize: { xs: '1.45rem', md: '1.65rem' }, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.2 }}>
            {value}
          </Typography>
        )}
        {hint && (
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.75 }}>
            {hint}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: ReactNode; body?: ReactNode; action?: ReactNode }) {
  return (
    <Stack spacing={1.25} sx={{ alignItems: 'center', textAlign: 'center', py: 6, px: 3 }}>
      <Avatar sx={(t) => ({ width: 52, height: 52, bgcolor: t.vars.palette.action.hover, color: t.vars.palette.text.secondary })}>
        {icon ?? <InboxRounded />}
      </Avatar>
      <Typography variant="subtitle1">{title}</Typography>
      {body && (
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 420 }}>
          {body}
        </Typography>
      )}
      {action && <Box sx={{ pt: 1 }}>{action}</Box>}
    </Stack>
  );
}

export function LoadMore({ hasNext, loading, onClick }: { hasNext: boolean | undefined; loading: boolean; onClick: () => void }) {
  if (!hasNext) return null;
  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
      <Button variant="outlined" color="inherit" loading={loading} onClick={onClick}>
        Load more
      </Button>
    </Box>
  );
}

/** Safe external link: only http(s), always noopener/noreferrer. */
export function ExternalLink({ href, children }: { href: string | undefined; children: ReactNode }) {
  if (!isSafeHttpUrl(href)) return <>{children}</>;
  return (
    <Link href={href} target="_blank" rel="noopener noreferrer" underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
      {children}
      <OpenInNewRounded sx={{ fontSize: 14 }} />
    </Link>
  );
}

/** Label / value row used in detail panels. */
export function KeyValue({ k, v }: { k: ReactNode; v: ReactNode }) {
  return (
    <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between', py: 0.6 }}>
      <Typography variant="body2" color="text.secondary">
        {k}
      </Typography>
      <Typography variant="body2" className="tnum" sx={{ fontWeight: 600, textAlign: 'right', minWidth: 0, overflowWrap: 'anywhere' }}>
        {v}
      </Typography>
    </Stack>
  );
}
