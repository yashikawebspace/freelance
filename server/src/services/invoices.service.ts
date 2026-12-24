// Dual-mode invoicing (blueprint Workflow 5 / Phase 4).
//  • Totals are ALWAYS recomputed server-side (client totals are never trusted).
//  • Numbers come from an atomic counter inside the same transaction (gap-free per FY).
//  • Client, contract & exporter details are SNAPSHOTTED at issue — later edits never alter an issued document.
//  • FINAL invoices are immutable: only payment reconciliation or VOID (number stays in the series).
import mongoose, { Types, type ClientSession } from 'mongoose';
import { z } from 'zod';
import {
  computeInvoiceTotals,
  reconcilePayment,
  type InvoiceStatus,
  type InvoiceType,
} from '@fos/shared';
import { invoiceCreateSchema, invoicePatchSchema, recordPaymentSchema } from '@fos/shared';
import { badRequest, conflict, notFound } from '../lib/errors.ts';
import { cursorFilter, pageOf } from '../lib/http.ts';
import { toInvoiceDTO } from '../lib/mappers.ts';
import { ClientContract, type ContractDoc } from '../models/ClientContract.ts';
import { Invoice, type InvoiceDoc } from '../models/Invoice.ts';
import { audit } from '../models/AuditLog.ts';
import { publish } from '../realtime/bus.ts';
import { nextDocumentNumber } from './counter.service.ts';
import { getUsdInr } from './fx.service.ts';
import { getSettingsDoc } from './settings.service.ts';
import { getContractDoc } from './contracts.service.ts';

type CreateInput = z.output<typeof invoiceCreateSchema>;
type PatchInput = z.output<typeof invoicePatchSchema>;
type PaymentInput = z.output<typeof recordPaymentSchema>;

const milestoneOf = (c: ContractDoc, mid?: string | Types.ObjectId | null) =>
  mid ? c.milestones.find((m) => String((m as { _id?: unknown })._id) === String(mid)) : undefined;

async function exporterSnapshot(ownerId: Types.ObjectId) {
  const s = await getSettingsDoc(ownerId);
  return { ...(s.exporter ?? {}) }; // accountNumberEnc stays encrypted in the snapshot
}

async function setMilestoneLink(
  ownerId: Types.ObjectId,
  contractId: Types.ObjectId,
  milestoneId: Types.ObjectId | string | undefined | null,
  update: Record<string, unknown>,
  session: ClientSession,
) {
  if (!milestoneId) return;
  await ClientContract.updateOne(
    { _id: contractId, ownerId, 'milestones._id': new Types.ObjectId(String(milestoneId)) },
    update,
    { session },
  );
}

export async function listInvoices(
  ownerId: Types.ObjectId,
  q: { type?: InvoiceType; status?: InvoiceStatus; contractId?: string; limit: number; cursor?: string },
) {
  const filter: Record<string, unknown> = { ownerId, ...cursorFilter(q.cursor) };
  if (q.type) filter.invoiceType = q.type;
  if (q.status) filter.status = q.status;
  if (q.contractId) filter.contractId = new Types.ObjectId(q.contractId);
  const docs = await Invoice.find(filter).sort({ _id: -1 }).limit(q.limit + 1).lean<InvoiceDoc[]>();
  return pageOf(docs, q.limit, toInvoiceDTO);
}

async function getDoc(ownerId: Types.ObjectId, id: string) {
  const inv = await Invoice.findOne({ _id: id, ownerId }).lean<InvoiceDoc>();
  if (!inv) throw notFound('Invoice');
  return inv;
}

export const getInvoice = async (ownerId: Types.ObjectId, id: string) => toInvoiceDTO(await getDoc(ownerId, id));

export async function createInvoice(ownerId: Types.ObjectId, input: CreateInput, ip?: string) {
  const contract = await getContractDoc(ownerId, input.contractId);
  const milestone = milestoneOf(contract, input.milestoneId);
  if (input.milestoneId && !milestone) throw notFound('Milestone');
  if (milestone && input.invoiceType === 'PROFORMA' && milestone.proformaInvoiceId)
    throw conflict('This milestone already has a proforma invoice');
  if (milestone && milestone.finalInvoiceId) throw conflict('This milestone already has a final invoice');

  const [exporter, rate] = await Promise.all([exporterSnapshot(ownerId), getUsdInr()]);
  const totals = computeInvoiceTotals(input.lineItems, input.discountCents, 0, exporter.sacCode || '998314');
  const prefix = input.invoiceType === 'PROFORMA' ? 'PI' : 'INV';

  let created: InvoiceDoc | undefined;
  await mongoose.connection.transaction(async (session) => {
    const invoiceNumber = await nextDocumentNumber(ownerId, prefix, session);
    const [doc] = await Invoice.create(
      [
        {
          ownerId,
          invoiceNumber,
          invoiceType: input.invoiceType,
          contractId: contract._id,
          milestoneId: input.milestoneId,
          contractCode: contract.contractCode,
          channel: contract.channel,
          projectTitle: contract.projectTitle,
          client: contract.client,
          exporterDetails: exporter,
          issueDate: new Date(),
          dueDate: input.dueDate,
          validUntil: input.validUntil,
          lineItems: totals.lineItems,
          subtotalCents: totals.subtotalCents,
          discountCents: totals.discountCents,
          taxPercent: 0,
          grossTotalCents: totals.grossTotalCents,
          fxRateReferenceINR: rate,
          notes: input.notes,
          status: input.invoiceType === 'PROFORMA' ? 'DRAFT' : 'SENT',
        },
      ],
      { session },
    );
    created = doc!.toObject() as InvoiceDoc;
    const field = input.invoiceType === 'PROFORMA' ? 'proformaInvoiceId' : 'finalInvoiceId';
    await setMilestoneLink(ownerId, contract._id, input.milestoneId, { $set: { [`milestones.$.${field}`]: doc!._id } }, session);
  });
  audit('invoice.created', { ownerId, ip, meta: { invoiceNumber: created!.invoiceNumber } });
  publish(ownerId, 'invoice', 'created', created!._id);
  publish(ownerId, 'contract', 'updated', contract._id);
  return toInvoiceDTO(created!);
}

export async function patchInvoice(ownerId: Types.ObjectId, id: string, input: PatchInput) {
  const inv = await getDoc(ownerId, id);
  if (inv.invoiceType !== 'PROFORMA' || !['DRAFT', 'SENT'].includes(inv.status))
    throw conflict('Only draft or sent proforma invoices can be edited', 'INVOICE_LOCKED');
  const $set: Record<string, unknown> = {};
  if (input.dueDate) $set.dueDate = input.dueDate;
  if (input.validUntil) $set.validUntil = input.validUntil;
  if (input.notes !== undefined) $set.notes = input.notes;
  if (input.status) $set.status = input.status;
  if (input.lineItems || input.discountCents !== undefined) {
    const totals = computeInvoiceTotals(
      input.lineItems ?? inv.lineItems,
      input.discountCents ?? inv.discountCents ?? 0,
      0,
      inv.exporterDetails?.sacCode || '998314',
    );
    Object.assign($set, {
      lineItems: totals.lineItems,
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      grossTotalCents: totals.grossTotalCents,
    });
  }
  const updated = await Invoice.findOneAndUpdate(
    { _id: inv._id, ownerId, status: inv.status }, // optimistic concurrency on status
    { $set },
    { returnDocument: 'after', runValidators: true },
  ).lean<InvoiceDoc>();
  if (!updated) throw conflict('Invoice changed concurrently, reload and retry');
  publish(ownerId, 'invoice', 'updated', updated._id);
  return toInvoiceDTO(updated);
}

export async function convertProforma(ownerId: Types.ObjectId, id: string, ip?: string) {
  const pi = await getDoc(ownerId, id);
  if (pi.invoiceType !== 'PROFORMA') throw badRequest('Only proforma invoices can be converted');
  if (!['DRAFT', 'SENT', 'PARTIALLY_PAID', 'OVERDUE'].includes(pi.status))
    throw conflict(`Proforma is ${pi.status} and cannot be converted`, 'INVOICE_LOCKED');

  const [exporter, rate] = await Promise.all([exporterSnapshot(ownerId), getUsdInr()]);
  let created: InvoiceDoc | undefined;
  await mongoose.connection.transaction(async (session) => {
    const claimed = await Invoice.updateOne(
      { _id: pi._id, ownerId, status: pi.status },
      { $set: { status: 'CONVERTED_TO_FINAL' } },
      { session },
    );
    if (claimed.modifiedCount !== 1) throw conflict('Proforma was modified concurrently');
    const invoiceNumber = await nextDocumentNumber(ownerId, 'INV', session);
    const now = new Date();
    const [doc] = await Invoice.create(
      [
        {
          ownerId,
          invoiceNumber,
          invoiceType: 'FINAL_EXPORT_INVOICE',
          linkedProformaId: pi._id,
          contractId: pi.contractId,
          milestoneId: pi.milestoneId,
          contractCode: pi.contractCode,
          channel: pi.channel,
          projectTitle: pi.projectTitle,
          client: pi.client,
          exporterDetails: exporter,
          issueDate: now,
          dueDate: pi.dueDate > now ? pi.dueDate : now,
          lineItems: pi.lineItems,
          subtotalCents: pi.subtotalCents,
          discountCents: pi.discountCents,
          taxPercent: 0,
          grossTotalCents: pi.grossTotalCents,
          fxRateReferenceINR: rate,
          notes: pi.notes,
          status: 'SENT',
        },
      ],
      { session },
    );
    created = doc!.toObject() as InvoiceDoc;
    await Invoice.updateOne({ _id: pi._id }, { $set: { linkedFinalId: doc!._id } }, { session });
    await setMilestoneLink(ownerId, pi.contractId, pi.milestoneId, { $set: { 'milestones.$.finalInvoiceId': doc!._id } }, session);
  });
  audit('invoice.converted', { ownerId, ip, meta: { from: pi.invoiceNumber, to: created!.invoiceNumber } });
  publish(ownerId, 'invoice', 'created', created!._id);
  publish(ownerId, 'invoice', 'updated', pi._id);
  publish(ownerId, 'contract', 'updated', pi.contractId);
  return toInvoiceDTO(created!);
}

export async function recordPayment(ownerId: Types.ObjectId, id: string, input: PaymentInput, ip?: string) {
  const inv = await getDoc(ownerId, id);
  if (inv.invoiceType !== 'FINAL_EXPORT_INVOICE') throw badRequest('Convert the proforma to a final invoice before recording payment');
  if (inv.status === 'PAID' || inv.status === 'VOID') throw conflict(`Invoice is already ${inv.status}`, 'INVOICE_LOCKED');
  if (input.platformServiceFeeCents + input.paymentGatewayFeeCents > inv.grossTotalCents)
    throw badRequest('Fees cannot exceed the invoice total');

  const rec = reconcilePayment({
    grossTotalCents: inv.grossTotalCents,
    platformServiceFeeCents: input.platformServiceFeeCents,
    paymentGatewayFeeCents: input.paymentGatewayFeeCents,
    fxRateReferenceINR: inv.fxRateReferenceINR,
    finalCreditedPaise: input.finalCreditedPaise,
  });

  let updated: InvoiceDoc | null = null;
  await mongoose.connection.transaction(async (session) => {
    updated = await Invoice.findOneAndUpdate(
      { _id: inv._id, ownerId, status: inv.status },
      {
        $set: {
          status: 'PAID',
          paidDate: input.paidDate,
          platformServiceFeeCents: input.platformServiceFeeCents,
          paymentGatewayFeeCents: input.paymentGatewayFeeCents,
          netDisbursedCents: rec.netDisbursedCents,
          fxRateRealizedBankINR: rec.fxRateRealizedBankINR,
          fxLossSpreadPaise: rec.fxLossSpreadPaise,
          finalCreditedPaise: input.finalCreditedPaise,
          fircDocumentUrl: input.fircDocumentUrl || undefined,
        },
      },
      { returnDocument: 'after', session },
    ).lean<InvoiceDoc>();
    if (!updated) throw conflict('Invoice changed concurrently, reload and retry');
    await setMilestoneLink(ownerId, inv.contractId, inv.milestoneId, { $set: { 'milestones.$.status': 'PAID' } }, session);
    // Fixed-milestone contracts auto-complete once every milestone is paid.
    const contract = await ClientContract.findOne({ _id: inv.contractId, ownerId }, null, { session }).lean<ContractDoc>();
    if (
      contract &&
      contract.contractType === 'FIXED_MILESTONE' &&
      contract.milestones.length > 0 &&
      contract.milestones.every((m) => m.status === 'PAID')
    ) {
      await ClientContract.updateOne({ _id: contract._id }, { $set: { status: 'COMPLETED' } }, { session });
    }
  });
  audit('invoice.paid', { ownerId, ip, meta: { invoiceNumber: inv.invoiceNumber, creditedPaise: input.finalCreditedPaise } });
  publish(ownerId, 'invoice', 'updated', inv._id);
  publish(ownerId, 'contract', 'updated', inv.contractId);
  return toInvoiceDTO(updated!);
}

export async function voidInvoice(ownerId: Types.ObjectId, id: string, ip?: string) {
  const inv = await getDoc(ownerId, id);
  if (inv.status === 'PAID') throw conflict('Paid invoices cannot be voided — issue a credit note instead', 'INVOICE_LOCKED');
  if (inv.status === 'VOID') return toInvoiceDTO(inv);
  if (inv.status === 'CONVERTED_TO_FINAL') throw conflict('Void the final invoice instead', 'INVOICE_LOCKED');

  let updated: InvoiceDoc | null = null;
  await mongoose.connection.transaction(async (session) => {
    updated = await Invoice.findOneAndUpdate(
      { _id: inv._id, ownerId, status: inv.status },
      { $set: { status: 'VOID' } },
      { returnDocument: 'after', session },
    ).lean<InvoiceDoc>();
    if (!updated) throw conflict('Invoice changed concurrently, reload and retry');
    const field = inv.invoiceType === 'PROFORMA' ? 'proformaInvoiceId' : 'finalInvoiceId';
    await setMilestoneLink(ownerId, inv.contractId, inv.milestoneId, { $unset: { [`milestones.$.${field}`]: 1 } }, session);
    if (inv.invoiceType === 'FINAL_EXPORT_INVOICE' && inv.linkedProformaId) {
      await Invoice.updateOne({ _id: inv.linkedProformaId, ownerId }, { $set: { status: 'SENT' }, $unset: { linkedFinalId: 1 } }, { session });
    }
  });
  audit('invoice.voided', { ownerId, ip, meta: { invoiceNumber: inv.invoiceNumber } });
  publish(ownerId, 'invoice', 'updated', inv._id);
  publish(ownerId, 'contract', 'updated', inv.contractId);
  return toInvoiceDTO(updated!);
}
