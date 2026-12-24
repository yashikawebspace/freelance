// One place that maps every domain status to a colour + human label.
import { Chip, type ChipProps } from '@mui/material';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import type { StatusColor } from '../../theme.ts';

const STATUS: Record<string, { color: StatusColor; label?: string }> = {
  // jobs
  NEW_ALERT: { color: 'info', label: 'New' },
  SKIPPED: { color: 'default', label: 'Skipped' },
  BID_SUBMITTED: { color: 'primary', label: 'Bid sent' },
  ARCHIVED: { color: 'default', label: 'Archived' },
  // AI
  PENDING: { color: 'secondary', label: 'Analyzing' },
  READY: { color: 'success', label: 'Ready' },
  FAILED: { color: 'error', label: 'AI failed' },
  // funnel
  SENT: { color: 'info', label: 'Sent' },
  VIEWED_BY_CLIENT: { color: 'secondary', label: 'Viewed' },
  INTERVIEWING: { color: 'warning', label: 'Interviewing' },
  WON: { color: 'success', label: 'Won' },
  LOST_NO_VIEW: { color: 'default', label: 'Lost · no view' },
  LOST_AFTER_VIEW: { color: 'default', label: 'Lost · viewed' },
  JOB_CANCELLED_REFUNDED: { color: 'default', label: 'Refunded' },
  // contracts & milestones
  DRAFT_SOW: { color: 'default', label: 'Draft SOW' },
  ACTIVE: { color: 'success', label: 'Active' },
  PAUSED: { color: 'warning', label: 'Paused' },
  COMPLETED: { color: 'primary', label: 'Completed' },
  DISPUTED: { color: 'error', label: 'Disputed' },
  IN_PROGRESS: { color: 'info', label: 'In progress' },
  SUBMITTED: { color: 'secondary', label: 'Submitted' },
  APPROVED: { color: 'primary', label: 'Approved' },
  // invoices
  DRAFT: { color: 'default', label: 'Draft' },
  PARTIALLY_PAID: { color: 'warning', label: 'Part paid' },
  PAID: { color: 'success', label: 'Paid' },
  OVERDUE: { color: 'error', label: 'Overdue' },
  CONVERTED_TO_FINAL: { color: 'secondary', label: 'Converted' },
  VOID: { color: 'default', label: 'Void' },
  PROFORMA: { color: 'warning', label: 'Proforma' },
  FINAL_EXPORT_INVOICE: { color: 'success', label: 'Export invoice' },
  // urgency
  CRITICAL_NOW: { color: 'error', label: 'Critical' },
  HIGH: { color: 'warning', label: 'High' },
  MEDIUM: { color: 'info', label: 'Medium' },
  LOW: { color: 'default', label: 'Low' },
};

export const statusLabel = (s: string) => STATUS[s]?.label ?? s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
export const statusColor = (s: string): StatusColor => STATUS[s]?.color ?? 'default';

/** Soft tinted chip (works on both light and dark schemes). */
export function StatusChip({ status, size = 'small', ...rest }: { status: string } & Omit<ChipProps, 'label' | 'color'>) {
  const color = statusColor(status);
  return (
    <Chip
      size={size}
      label={statusLabel(status)}
      sx={(t) =>
        color === 'default'
          ? { bgcolor: t.vars.palette.action.selected, color: t.vars.palette.text.secondary }
          : { bgcolor: `rgba(${t.vars.palette[color].mainChannel} / 0.12)`, color: t.vars.palette[color].dark, ...t.applyStyles('dark', { color: t.vars.palette[color].light }) }
      }
      {...rest}
    />
  );
}

export const fitColor = (score: number | null | undefined): StatusColor =>
  score == null ? 'default' : score >= 90 ? 'success' : score >= 80 ? 'primary' : score >= 65 ? 'warning' : 'error';

/** "92% fit" chip with AI sparkle. */
export function FitChip({ score, size = 'small' }: { score: number | null | undefined; size?: 'small' | 'medium' }) {
  const color = fitColor(score);
  return (
    <Chip
      size={size}
      icon={<AutoAwesomeRounded />}
      label={score == null ? 'Scoring…' : `${score}% fit`}
      sx={(t) => ({
        fontWeight: 750,
        '& .MuiChip-icon': { fontSize: 14, color: 'inherit' },
        ...(color === 'default'
          ? { bgcolor: t.vars.palette.action.selected, color: t.vars.palette.text.secondary }
          : { bgcolor: `rgba(${t.vars.palette[color].mainChannel} / 0.12)`, color: t.vars.palette[color].dark, ...t.applyStyles('dark', { color: t.vars.palette[color].light }) }),
      })}
    />
  );
}
