import mongoose, { Types } from 'mongoose';
import { z } from 'zod';
import { centsToPaise, paiseToCents, type Currency, type ExpenseCategory } from '@fos/shared';
import { expenseCreateSchema, expenseUpdateSchema } from '@fos/shared';
import { conflict, notFound } from '../lib/errors.ts';
import { cursorFilter, pageOf } from '../lib/http.ts';
import { toExpenseDTO } from '../lib/mappers.ts';
import { Expense, type ExpenseDoc } from '../models/Expense.ts';
import { Wallet } from '../models/Finance.ts';
import { audit } from '../models/AuditLog.ts';
import { publish } from '../realtime/bus.ts';
import { getUsdInr } from './fx.service.ts';

type CreateInput = z.output<typeof expenseCreateSchema>;
type UpdateInput = z.output<typeof expenseUpdateSchema>;

function computeTotals(amountMinor: number, currency: Currency, gstPaidPaise: number, rate: number) {
  const basePaise = currency === 'INR' ? amountMinor : centsToPaise(amountMinor, rate);
  const totalAmountPaise = basePaise + gstPaidPaise;
  const totalAmountCents = currency === 'USD' ? amountMinor + paiseToCents(gstPaidPaise, rate) : paiseToCents(totalAmountPaise, rate);
  return { exchangeRateUsed: rate, totalAmountPaise, totalAmountCents };
}

export async function listExpenses(ownerId: Types.ObjectId, q: { category?: ExpenseCategory; limit: number; cursor?: string }) {
  const filter: Record<string, unknown> = { ownerId, ...cursorFilter(q.cursor) };
  if (q.category) filter.category = q.category;
  const docs = await Expense.find(filter).sort({ _id: -1 }).limit(q.limit + 1).lean<ExpenseDoc[]>();
  return pageOf(docs, q.limit, toExpenseDTO);
}

export async function createExpense(ownerId: Types.ObjectId, input: CreateInput, ip?: string) {
  const rate = await getUsdInr();
  const totals = computeTotals(input.amountMinor, input.currency, input.gstPaidPaise, rate);
  const connects = input.category === 'PLATFORM_CONNECTS_PURCHASE' ? input.connectsAddedToWallet : 0;
  let created: ExpenseDoc | undefined;
  await mongoose.connection.transaction(async (session) => {
    const [doc] = await Expense.create(
      [{ ...input, receiptUrl: input.receiptUrl || undefined, ownerId, connectsAddedToWallet: connects, ...totals }],
      { session },
    );
    created = doc!.toObject() as ExpenseDoc;
    if (connects > 0) {
      await Wallet.updateOne(
        { ownerId },
        { $inc: { balance: connects, totalPurchased: connects, totalPaidPaise: totals.totalAmountPaise }, $setOnInsert: { ownerId } },
        { upsert: true, session },
      );
    }
  });
  audit('expense.created', { ownerId, ip, meta: { category: input.category, totalPaise: totals.totalAmountPaise } });
  publish(ownerId, 'expense', 'created', created!._id);
  if (connects > 0) publish(ownerId, 'wallet', 'updated');
  return toExpenseDTO(created!);
}

export async function updateExpense(ownerId: Types.ObjectId, id: string, input: UpdateInput) {
  const cur = await Expense.findOne({ _id: id, ownerId }).lean<ExpenseDoc>();
  if (!cur) throw notFound('Expense');
  if (input.category && input.category !== cur.category && cur.connectsAddedToWallet > 0)
    throw conflict('Delete and re-create a Connects purchase to change its category');
  const next = { ...cur, ...input };
  const totals = computeTotals(next.amountMinor, next.currency ?? 'INR', next.gstPaidPaise ?? 0, cur.exchangeRateUsed || (await getUsdInr()));
  let updated: ExpenseDoc | null = null;
  await mongoose.connection.transaction(async (session) => {
    updated = await Expense.findOneAndUpdate(
      { _id: cur._id, ownerId },
      { $set: { ...input, ...(input.receiptUrl === '' ? { receiptUrl: undefined } : {}), ...totals } },
      { returnDocument: 'after', runValidators: true, session },
    ).lean<ExpenseDoc>();
    const delta = totals.totalAmountPaise - cur.totalAmountPaise;
    if (cur.connectsAddedToWallet > 0 && delta !== 0) {
      await Wallet.updateOne({ ownerId }, { $inc: { totalPaidPaise: delta } }, { session });
    }
  });
  publish(ownerId, 'expense', 'updated', cur._id);
  return toExpenseDTO(updated!);
}

export async function deleteExpense(ownerId: Types.ObjectId, id: string, ip?: string) {
  const cur = await Expense.findOne({ _id: id, ownerId }).lean<ExpenseDoc>();
  if (!cur) throw notFound('Expense');
  await mongoose.connection.transaction(async (session) => {
    await Expense.deleteOne({ _id: cur._id, ownerId }, { session });
    if (cur.connectsAddedToWallet > 0) {
      const n = cur.connectsAddedToWallet;
      const r = await Wallet.updateOne(
        { ownerId, balance: { $gte: n } },
        { $inc: { balance: -n, totalPurchased: -n, totalPaidPaise: -cur.totalAmountPaise } },
        { session },
      );
      if (r.modifiedCount !== 1) throw conflict('Those Connects were already spent; the purchase cannot be deleted', 'INSUFFICIENT_CONNECTS');
    }
  });
  audit('expense.deleted', { ownerId, ip, meta: { title: cur.title, totalPaise: cur.totalAmountPaise } });
  publish(ownerId, 'expense', 'deleted', cur._id);
  if (cur.connectsAddedToWallet > 0) publish(ownerId, 'wallet', 'updated');
}
