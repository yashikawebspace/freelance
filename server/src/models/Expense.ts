import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { CURRENCIES, EXPENSE_CATEGORIES } from '@fos/shared';

const ExpenseSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: Date, required: true },
    title: { type: String, required: true, maxlength: 300 },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true },
    amountMinor: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: CURRENCIES, default: 'INR' },
    exchangeRateUsed: { type: Number, default: 1 },
    gstPaidPaise: { type: Number, default: 0 },
    totalAmountPaise: { type: Number, required: true },
    totalAmountCents: { type: Number, required: true },
    connectsAddedToWallet: { type: Number, default: 0 },
    isTaxDeductible: { type: Boolean, default: true },
    receiptUrl: String,
    notes: String,
  },
  { timestamps: true },
);
ExpenseSchema.index({ ownerId: 1, _id: -1 });
ExpenseSchema.index({ ownerId: 1, category: 1, _id: -1 });
ExpenseSchema.index({ ownerId: 1, date: -1 });

export type ExpenseDoc = InferSchemaType<typeof ExpenseSchema> & { _id: Types.ObjectId };
export const Expense = model('Expense', ExpenseSchema);
