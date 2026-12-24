// A4 invoice document. Intentionally uses fixed print colours (always white paper with dark ink,
// in light AND dark mode) — the documented exception to "colours come from the theme".
import { memo, type ReactNode } from 'react';
import { Box, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { centsToPaise, LUT_DECLARATION, type ContractDTO, type ExporterDetailsDTO, type InvoiceStatus, type InvoiceType, type PaymentChannel } from '@fos/shared';
import { formatDate, formatINR, formatUSD, humanize } from '../../lib/format.ts';

export interface PaperData {
  invoiceNumber: string;
  invoiceType: InvoiceType;
  status: InvoiceStatus | 'PREVIEW';
  issueDate: string;
  dueDate?: string;
  validUntil?: string;
  paidDate?: string;
  contractCode: string;
  channel: PaymentChannel;
  milestoneLabel?: string;
  client: ContractDTO['client'];
  exporterDetails: ExporterDetailsDTO;
  lineItems: { description: string; sacCode: string; quantity: number; unitPriceCents: number; totalCents: number }[];
  subtotalCents: number;
  discountCents: number;
  taxPercent: number;
  grossTotalCents: number;
  fxRateReferenceINR: number;
  notes?: string;
}

const INK = '#101828';
const INK_2 = '#475467';
const INK_3 = '#98A2B3';
const LINE = '#E4E7EC';
const TINT = '#F8FAFC';
const ACCENT = '#0E7C66';

const qtyLabel = (q: number) => (Number.isInteger(q) ? String(q) : q.toFixed(2));

function Label({ children }: { children: ReactNode }) {
  return (
    <Typography sx={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: INK_3, mb: 0.75 }}>{children}</Typography>
  );
}

function Meta({ k, v }: { k: string; v: ReactNode }) {
  return (
    <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between', py: 0.35 }}>
      <Typography sx={{ fontSize: 12, color: INK_2 }}>{k}</Typography>
      <Typography className="tnum" sx={{ fontSize: 12, fontWeight: 600, color: INK, textAlign: 'right' }}>
        {v}
      </Typography>
    </Stack>
  );
}

function TotalRow({ k, v, strong, color }: { k: string; v: string; strong?: boolean; color?: string }) {
  return (
    <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between', py: 0.75, borderBottom: `1px solid ${LINE}` }}>
      <Typography sx={{ fontSize: 12.5, color: INK_2 }}>{k}</Typography>
      <Typography className="tnum" sx={{ fontSize: 12.5, fontWeight: strong ? 700 : 600, color: color ?? INK }}>
        {v}
      </Typography>
    </Stack>
  );
}

/** Same template for Proforma and Final Export invoices. Root has className "invoice-paper" for print.css. */
export const InvoicePaper = memo(function InvoicePaper({ d }: { d: PaperData }) {
  const proforma = d.invoiceType === 'PROFORMA';
  const ex = d.exporterDetails;
  const inrPaise = centsToPaise(d.grossTotalCents, d.fxRateReferenceINR);
  const taxCents = d.grossTotalCents - (d.subtotalCents - d.discountCents);
  const stamp = d.status === 'VOID' ? 'VOID' : d.status === 'CONVERTED_TO_FINAL' ? 'CONVERTED' : d.status === 'PAID' ? 'PAID' : null;
  const badgeBg = proforma ? '#FFF4E5' : '#E7F6F1';
  const badgeFg = proforma ? '#9A3412' : '#0A5E4D';

  return (
    <Box
      component="article"
      className="invoice-paper"
      aria-label={`${proforma ? 'Proforma invoice' : 'Export invoice'} ${d.invoiceNumber}`}
      sx={{
        position: 'relative',
        bgcolor: '#FFFFFF',
        color: INK,
        borderRadius: 3,
        border: `1px solid ${LINE}`,
        boxShadow: '0 12px 32px rgba(16,24,40,0.10)',
        p: { xs: 2.5, md: 5 },
        overflow: 'hidden',
        fontFamily: 'inherit',
        colorScheme: 'light',
      }}
    >
      <Box sx={{ position: 'absolute', top: 0, left: 0, right: 0, height: 6, bgcolor: proforma ? '#F59E0B' : ACCENT }} />
      {stamp && (
        <Typography
          aria-hidden
          sx={{
            position: 'absolute',
            top: 70,
            right: -10,
            transform: 'rotate(12deg)',
            fontSize: 28,
            fontWeight: 900,
            letterSpacing: '0.12em',
            color: stamp === 'PAID' ? 'rgba(21,128,61,0.22)' : 'rgba(220,38,38,0.22)',
            border: `3px solid ${stamp === 'PAID' ? 'rgba(21,128,61,0.22)' : 'rgba(220,38,38,0.22)'}`,
            borderRadius: 2,
            px: 2,
            pointerEvents: 'none',
          }}
        >
          {stamp}
        </Typography>
      )}

      {/* Header */}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} sx={{ justifyContent: 'space-between', pb: 3, borderBottom: `2px solid ${LINE}` }}>
        <Box sx={{ minWidth: 0 }}>
          {ex.tradeName && <Typography sx={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', color: ACCENT }}>{ex.tradeName}</Typography>}
          <Typography sx={{ fontSize: 20, fontWeight: 800, color: INK, letterSpacing: '-0.01em' }}>{ex.legalName || 'Your legal name (set in Settings)'}</Typography>
          <Typography sx={{ fontSize: 12, color: INK_2, mt: 0.75, whiteSpace: 'pre-line', lineHeight: 1.6 }}>
            {ex.address}
            {ex.panNumber ? `\nPAN: ${ex.panNumber}` : ''}
            {ex.gstin ? `\nGSTIN: ${ex.gstin}` : ''}
            {ex.lutReferenceNumber ? `\nLUT ref: ${ex.lutReferenceNumber}` : ''}
          </Typography>
        </Box>
        <Box sx={{ textAlign: { sm: 'right' }, flexShrink: 0 }}>
          <Box component="span" sx={{ display: 'inline-block', px: 1.5, py: 0.5, borderRadius: 1.5, bgcolor: badgeBg, color: badgeFg, fontSize: 11, fontWeight: 800, letterSpacing: '0.06em' }}>
            {proforma ? 'PROFORMA INVOICE' : 'EXPORT TAX INVOICE'}
          </Box>
          <Typography className="tnum" sx={{ fontSize: 20, fontWeight: 800, color: INK, mt: 1.25 }}>
            {d.invoiceNumber}
          </Typography>
          <Typography sx={{ fontSize: 12, color: INK_2 }}>Issued {formatDate(d.issueDate)}</Typography>
          <Typography sx={{ fontSize: 12, color: INK_2 }}>
            {proforma ? `Valid until ${formatDate(d.validUntil ?? d.dueDate)}` : d.status === 'PAID' ? `Paid ${formatDate(d.paidDate)}` : `Due ${formatDate(d.dueDate)}`}
          </Typography>
        </Box>
      </Stack>

      {/* Parties */}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mt: 3 }}>
        <Box sx={{ flex: 1, p: 2, borderRadius: 2, bgcolor: TINT, border: `1px solid ${LINE}` }}>
          <Label>Billed to</Label>
          <Typography sx={{ fontSize: 14, fontWeight: 700, color: INK }}>{d.client.companyName || d.client.name}</Typography>
          <Typography sx={{ fontSize: 12, color: INK_2, whiteSpace: 'pre-line', lineHeight: 1.6, mt: 0.5 }}>
            {d.client.companyName && d.client.name !== d.client.companyName ? `Attn: ${d.client.name}\n` : ''}
            {d.client.billingAddress ? `${d.client.billingAddress}\n` : ''}
            {d.client.country}
            {d.client.taxIdOrEin ? `\nTax ID: ${d.client.taxIdOrEin}` : ''}
            {`\nPlace of supply: Outside India (${d.client.country})`}
          </Typography>
        </Box>
        <Box sx={{ flex: 1, p: 2, borderRadius: 2, bgcolor: TINT, border: `1px solid ${LINE}` }}>
          <Label>Export details</Label>
          <Meta k="Contract" v={`${d.contractCode}${d.milestoneLabel ? ` · ${d.milestoneLabel}` : ''}`} />
          <Meta k="SAC code" v={`${ex.sacCode || '998314'} · IT software services`} />
          <Meta k="Currency" v="USD ($)" />
          <Meta k="FX reference" v={`1 USD = ₹${d.fxRateReferenceINR.toFixed(2)}`} />
          <Meta k="Payment channel" v={humanize(d.channel)} />
        </Box>
      </Stack>

      {/* Line items */}
      <Box sx={{ mt: 3, overflowX: 'auto' }}>
        <Table size="small" sx={{ minWidth: 520, '& td, & th': { borderColor: LINE, color: INK } }}>
          <TableHead>
            <TableRow sx={{ '& th': { bgcolor: INK, color: '#FFFFFF !important', fontSize: 11, letterSpacing: '0.04em', py: 1.25 } }}>
              <TableCell sx={{ borderTopLeftRadius: 8 }}>Description</TableCell>
              <TableCell>SAC</TableCell>
              <TableCell align="right">Qty / hrs</TableCell>
              <TableCell align="right">Rate (USD)</TableCell>
              <TableCell align="right" sx={{ borderTopRightRadius: 8 }}>
                Amount (USD)
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {d.lineItems.map((li, i) => (
              <TableRow key={i}>
                <TableCell sx={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'pre-line', py: 1.5 }}>{li.description || '—'}</TableCell>
                <TableCell className="tnum" sx={{ fontSize: 12 }}>
                  {li.sacCode}
                </TableCell>
                <TableCell align="right" className="tnum" sx={{ fontSize: 12 }}>
                  {qtyLabel(li.quantity)}
                </TableCell>
                <TableCell align="right" className="tnum" sx={{ fontSize: 12 }}>
                  {formatUSD(li.unitPriceCents)}
                </TableCell>
                <TableCell align="right" className="tnum" sx={{ fontSize: 12.5, fontWeight: 700 }}>
                  {formatUSD(li.totalCents)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>

      {/* Payment + totals */}
      <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={3} sx={{ mt: 3, alignItems: 'flex-start' }}>
        <Box sx={{ flex: 1, p: 2, borderRadius: 2, bgcolor: TINT, border: `1px solid ${LINE}`, width: '100%' }}>
          <Label>Payment details (USD wire / ACH / Wise)</Label>
          <Box sx={{ fontSize: 12, color: INK_2, lineHeight: 1.75, '& b': { color: INK, fontWeight: 600 } }}>
            <div>
              <b>Beneficiary:</b> {ex.legalName || '—'}
            </div>
            {ex.bankName && (
              <div>
                <b>Bank:</b> {ex.bankName}
              </div>
            )}
            {ex.accountNumber && (
              <div>
                <b>Account no:</b> {ex.accountNumber}
              </div>
            )}
            {ex.achRoutingNumber && (
              <div>
                <b>ACH routing:</b> {ex.achRoutingNumber}
              </div>
            )}
            {ex.swiftCode && (
              <div>
                <b>SWIFT:</b> {ex.swiftCode}
              </div>
            )}
            {ex.ifscCode && (
              <div>
                <b>IFSC:</b> {ex.ifscCode}
              </div>
            )}
            {ex.wiseOrPayoneerEmail && (
              <div>
                <b>Wise / Payoneer:</b> {ex.wiseOrPayoneerEmail}
              </div>
            )}
          </Box>
          <Typography sx={{ fontSize: 11.5, mt: 1.25, fontWeight: 600, color: proforma ? '#9A3412' : '#0A5E4D', lineHeight: 1.55 }}>
            {proforma
              ? 'Note: this proforma is an advance payment request, not a tax invoice. A final export tax invoice is issued on receipt of payment.'
              : `Declaration: ${LUT_DECLARATION} Eligible for e-FIRC.`}
          </Typography>
          {d.notes && <Typography sx={{ fontSize: 12, color: INK, mt: 1, whiteSpace: 'pre-line' }}>{d.notes}</Typography>}
        </Box>

        <Box sx={{ width: { xs: '100%', sm: 300 }, flexShrink: 0 }}>
          <TotalRow k="Subtotal" v={formatUSD(d.subtotalCents)} />
          {d.discountCents > 0 && <TotalRow k="Discount" v={`−${formatUSD(d.discountCents)}`} />}
          <TotalRow k={`IGST ${d.taxPercent.toFixed(2)}% (export under LUT)`} v={formatUSD(Math.max(0, taxCents))} color="#15803D" />
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mt: 1.5, px: 2, py: 1.5, borderRadius: 2, bgcolor: INK, color: '#FFFFFF' }}>
            <Typography sx={{ fontSize: 13, fontWeight: 700, color: '#FFFFFF' }}>Total due</Typography>
            <Typography className="tnum" sx={{ fontSize: 18, fontWeight: 800, color: '#FFFFFF' }}>
              {formatUSD(d.grossTotalCents)}
            </Typography>
          </Stack>
          <Typography className="tnum" sx={{ fontSize: 11.5, color: INK_2, textAlign: 'right', mt: 0.75 }}>
            ≈ {formatINR(inrPaise)} at ₹{d.fxRateReferenceINR.toFixed(2)}
          </Typography>
          {!proforma && (
            <Box sx={{ mt: 5, textAlign: 'right' }}>
              <Box component="span" sx={{ display: 'inline-block', borderTop: `1px solid ${INK_3}`, pt: 0.75, px: 4, fontSize: 11.5, color: INK_2 }}>
                Authorised signatory
              </Box>
            </Box>
          )}
        </Box>
      </Stack>
    </Box>
  );
});
