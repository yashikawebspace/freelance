import { memo } from 'react';
import { Box, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import type { FinanceSummaryDTO } from '@fos/shared';
import { formatINR, formatINRWhole, formatShortDate, formatUSD } from '../../lib/format.ts';
import { CHANNEL_LABEL } from './labels.ts';

/** USD invoice → INR bank realization audit (latest reconciled payments). */
export const ReconciliationTable = memo(function ReconciliationTable({ rows }: { rows: FinanceSummaryDTO['reconciliations'] }) {
  return (
    <TableContainer sx={{ overflowX: 'auto' }}>
      <Table size="small" sx={{ minWidth: 760 }}>
        <TableHead>
          <TableRow>
            <TableCell>Invoice</TableCell>
            <TableCell>Paid</TableCell>
            <TableCell>Channel</TableCell>
            <TableCell align="right">Gross</TableCell>
            <TableCell align="right">Fees</TableCell>
            <TableCell align="right">FX loss</TableCell>
            <TableCell align="right">Credited to bank</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.invoiceId} hover>
              <TableCell>
                <Typography variant="body2" sx={{ fontWeight: 700, fontFamily: 'monospace' }}>
                  {r.invoiceNumber}
                </Typography>
              </TableCell>
              <TableCell className="tnum">{formatShortDate(r.paidDate)}</TableCell>
              <TableCell>{CHANNEL_LABEL[r.channel] ?? r.channel}</TableCell>
              <TableCell align="right" className="tnum">
                {formatUSD(r.grossCents)}
              </TableCell>
              <TableCell align="right" className="tnum">
                <Box component="span" sx={{ color: r.feesCents ? 'error.main' : 'text.secondary' }}>
                  {r.feesCents ? `−${formatUSD(r.feesCents)}` : '—'}
                </Box>
              </TableCell>
              <TableCell align="right" className="tnum">
                <Box component="span" sx={{ color: r.fxLossPaise > 0 ? 'warning.main' : 'success.main' }}>
                  {r.fxLossPaise > 0 ? `−${formatINR(r.fxLossPaise)}` : formatINR(Math.abs(r.fxLossPaise))}
                </Box>
              </TableCell>
              <TableCell align="right" className="tnum" sx={{ fontWeight: 800, color: 'primary.main' }}>
                {formatINRWhole(r.creditedPaise)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
});
