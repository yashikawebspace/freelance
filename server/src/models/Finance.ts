// Small finance support collections: Connects wallet, invoice sequence counters, FX cache.
import { Schema, model } from 'mongoose';

/** Connects wallet. Mutated ONLY via conditional atomic $inc inside transactions. */
const WalletSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    balance: { type: Number, default: 0, min: 0 },
    totalPurchased: { type: Number, default: 0 },
    totalPaidPaise: { type: Number, default: 0 },
  },
  { timestamps: true },
);
export const Wallet = model('Wallet', WalletSchema);

/** Gap-free, sequence-locked document numbers (PI-2026-001 / INV-2026-001 / CTR-2026-001). */
const CounterSchema = new Schema({ _id: { type: String, required: true }, seq: { type: Number, default: 0 } }, { versionKey: false });
export const Counter = model('Counter', CounterSchema);

const FxRateSchema = new Schema(
  {
    _id: { type: String, required: true }, // e.g. "USD_INR"
    rate: { type: Number, required: true },
    source: { type: String, required: true },
    fetchedAt: { type: Date, required: true },
  },
  { versionKey: false },
);
export const FxRate = model('FxRate', FxRateSchema);
