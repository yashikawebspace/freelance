import mongoose, { Types } from 'mongoose';
import { z } from 'zod';
import type { ContractStatus } from '@fos/shared';
import { contractCreateSchema, contractUpdateSchema, milestoneInputSchema, milestonePatchSchema } from '@fos/shared';
import { conflict, notFound } from '../lib/errors.ts';
import { cursorFilter, pageOf } from '../lib/http.ts';
import { toContractDTO } from '../lib/mappers.ts';
import { BidRecord } from '../models/BidRecord.ts';
import { ClientContract, type ContractDoc } from '../models/ClientContract.ts';
import { Invoice } from '../models/Invoice.ts';
import { audit } from '../models/AuditLog.ts';
import { publish } from '../realtime/bus.ts';
import { nextDocumentNumber } from './counter.service.ts';

type CreateInput = z.output<typeof contractCreateSchema>;
type UpdateInput = z.output<typeof contractUpdateSchema>;

async function paidByContract(ownerId: Types.ObjectId, ids: Types.ObjectId[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const rows = await Invoice.aggregate<{ _id: Types.ObjectId; paid: number }>([
    { $match: { ownerId, contractId: { $in: ids }, invoiceType: 'FINAL_EXPORT_INVOICE', status: 'PAID' } },
    { $group: { _id: '$contractId', paid: { $sum: '$grossTotalCents' } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.paid]));
}

async function dto(ownerId: Types.ObjectId, c: ContractDoc) {
  const paid = await paidByContract(ownerId, [c._id]);
  return toContractDTO(c, paid.get(String(c._id)) ?? 0);
}

export async function listContracts(ownerId: Types.ObjectId, q: { status?: ContractStatus; limit: number; cursor?: string }) {
  const filter: Record<string, unknown> = { ownerId, ...cursorFilter(q.cursor) };
  if (q.status) filter.status = q.status;
  const docs = await ClientContract.find(filter).sort({ _id: -1 }).limit(q.limit + 1).lean<ContractDoc[]>();
  const paid = await paidByContract(ownerId, docs.map((d) => d._id));
  return pageOf(docs, q.limit, (c) => toContractDTO(c, paid.get(String(c._id)) ?? 0));
}

export async function getContractDoc(ownerId: Types.ObjectId, id: string | Types.ObjectId) {
  const c = await ClientContract.findOne({ _id: id, ownerId }).lean<ContractDoc>();
  if (!c) throw notFound('Contract');
  return c;
}

export async function getContract(ownerId: Types.ObjectId, id: string) {
  return dto(ownerId, await getContractDoc(ownerId, id));
}

export async function createContract(ownerId: Types.ObjectId, input: CreateInput, ip?: string) {
  let created: ContractDoc | undefined;
  await mongoose.connection.transaction(async (session) => {
    if (input.sourceBidId) {
      const bid = await BidRecord.findOne({ _id: input.sourceBidId, ownerId }, null, { session }).lean();
      if (!bid) throw notFound('Bid');
      if (bid.convertedContractId) throw conflict('This bid was already converted to a contract');
    }
    const contractCode = await nextDocumentNumber(ownerId, 'CTR', session);
    const [doc] = await ClientContract.create([{ ...input, ownerId, contractCode }], { session });
    created = doc!.toObject() as ContractDoc;
    if (input.sourceBidId) {
      await BidRecord.updateOne(
        { _id: input.sourceBidId, ownerId },
        { $set: { convertedContractId: doc!._id, funnelStage: 'WON', repliedAt: new Date() } },
        { session },
      );
    }
  });
  audit('contract.created', { ownerId, ip, meta: { contractCode: created!.contractCode } });
  publish(ownerId, 'contract', 'created', created!._id);
  if (input.sourceBidId) publish(ownerId, 'bid', 'updated', input.sourceBidId);
  return dto(ownerId, created!);
}

export async function updateContract(ownerId: Types.ObjectId, id: string, input: UpdateInput) {
  const $set: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (k === 'client' && v) for (const [ck, cv] of Object.entries(v)) $set[`client.${ck}`] = cv;
    else $set[k] = v;
  }
  const c = await ClientContract.findOneAndUpdate({ _id: id, ownerId }, { $set }, { returnDocument: 'after', runValidators: true }).lean<ContractDoc>();
  if (!c) throw notFound('Contract');
  publish(ownerId, 'contract', 'updated', c._id);
  return dto(ownerId, c);
}

export async function addMilestone(ownerId: Types.ObjectId, id: string, input: z.output<typeof milestoneInputSchema>) {
  const c = await ClientContract.findOneAndUpdate(
    { _id: id, ownerId, 'milestones.29': { $exists: false } },
    { $push: { milestones: input } },
    { returnDocument: 'after', runValidators: true },
  ).lean<ContractDoc>();
  if (!c) throw notFound('Contract');
  publish(ownerId, 'contract', 'updated', c._id);
  return dto(ownerId, c);
}

export async function patchMilestone(ownerId: Types.ObjectId, id: string, mid: string, input: z.output<typeof milestonePatchSchema>) {
  const current = await getContractDoc(ownerId, id);
  const m = current.milestones.find((x) => String((x as { _id?: unknown })._id) === mid);
  if (!m) throw notFound('Milestone');
  if (input.amountCents !== undefined && input.amountCents !== m.amountCents && (m.finalInvoiceId || m.proformaInvoiceId))
    throw conflict('Amount of an invoiced milestone cannot change; void the invoice first');
  const $set: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) $set[`milestones.$.${k}`] = v;
  const c = await ClientContract.findOneAndUpdate(
    { _id: id, ownerId, 'milestones._id': new Types.ObjectId(mid) },
    { $set },
    { returnDocument: 'after', runValidators: true },
  ).lean<ContractDoc>();
  if (!c) throw notFound('Milestone');
  publish(ownerId, 'contract', 'updated', c._id);
  return dto(ownerId, c);
}

export async function deleteMilestone(ownerId: Types.ObjectId, id: string, mid: string) {
  const c = await ClientContract.findOneAndUpdate(
    {
      _id: id,
      ownerId,
      milestones: {
        $elemMatch: { _id: new Types.ObjectId(mid), proformaInvoiceId: { $exists: false }, finalInvoiceId: { $exists: false } },
      },
    },
    { $pull: { milestones: { _id: new Types.ObjectId(mid) } } },
    { returnDocument: 'after' },
  ).lean<ContractDoc>();
  if (!c) throw conflict('Milestone not found or already invoiced');
  publish(ownerId, 'contract', 'updated', c._id);
  return dto(ownerId, c);
}
