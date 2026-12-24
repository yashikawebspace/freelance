import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { DEFAULT_SAC_CODE } from '@fos/shared';

const SettingsSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    filters: {
      minFixedBudgetCents: { type: Number, default: 30_000 }, // $300
      minHourlyRateCents: { type: Number, default: 2_000 }, // $20/hr
      minHireRatePercent: { type: Number, default: 0 },
      requirePaymentVerified: { type: Boolean, default: true },
      maxProposals: { type: Number, default: 20 },
      freshJobMinutes: { type: Number, default: 10 },
      blockedCountries: { type: [String], default: [] },
      alertMinFitScore: { type: Number, default: 75 },
    },
    connects: {
      costPerConnectCents: { type: Number, default: 15 },
      gstPercent: { type: Number, default: 18 },
      defaultConnectsPerBid: { type: Number, default: 16 },
    },
    exporter: {
      legalName: { type: String, default: '' },
      tradeName: { type: String, default: '' },
      address: { type: String, default: '' },
      gstin: { type: String, default: '' },
      lutReferenceNumber: { type: String, default: '' },
      panNumber: { type: String, default: '' },
      sacCode: { type: String, default: DEFAULT_SAC_CODE },
      bankName: { type: String, default: '' },
      // Encrypted at rest (AES-256-GCM).
      accountNumberEnc: { type: String, default: '' },
      ifscCode: { type: String, default: '' },
      swiftCode: { type: String, default: '' },
      achRoutingNumber: { type: String, default: '' },
      wiseOrPayoneerEmail: { type: String, default: '' },
    },
    telegram: {
      chatId: { type: String, default: '' },
      enabled: { type: Boolean, default: false },
    },
    taxReservePercent: { type: Number, default: 12 },
    profile: {
      headline: { type: String, default: 'Senior MERN + AI Developer' },
      targetRate: { type: String, default: '$35–$50/hr' },
    },
  },
  { timestamps: true },
);

export type SettingsDoc = InferSchemaType<typeof SettingsSchema> & { _id: Types.ObjectId };
export const Settings = model('Settings', SettingsSchema);
