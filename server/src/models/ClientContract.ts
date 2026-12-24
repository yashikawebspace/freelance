import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { CONTRACT_STATUSES, CONTRACT_TYPES, MILESTONE_STATUSES, PAYMENT_CHANNELS } from '@fos/shared';

const MilestoneSchema = new Schema({
  title: { type: String, required: true, maxlength: 300 },
  deliverables: { type: [String], default: [] },
  amountCents: { type: Number, required: true, min: 0 },
  dueDate: Date,
  status: { type: String, enum: MILESTONE_STATUSES, default: 'PENDING' },
  proformaInvoiceId: { type: Schema.Types.ObjectId, ref: 'Invoice' },
  finalInvoiceId: { type: Schema.Types.ObjectId, ref: 'Invoice' },
});

const ClientContractSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    contractCode: { type: String, required: true },
    sourceBidId: { type: Schema.Types.ObjectId, ref: 'BidRecord' },
    channel: { type: String, enum: PAYMENT_CHANNELS, required: true },
    client: {
      name: { type: String, required: true, maxlength: 200 },
      companyName: String,
      email: String,
      country: { type: String, required: true },
      billingAddress: String,
      taxIdOrEin: String,
    },
    projectTitle: { type: String, required: true, maxlength: 300 },
    contractType: { type: String, enum: CONTRACT_TYPES, required: true },
    totalContractValueCents: { type: Number, required: true, min: 0 },
    hourlyRateCents: Number,
    platformFeePercent: { type: Number, default: 0 },
    sowScopeSummary: String,
    outOfScopeRules: { type: [String], default: [] },
    maxRevisionsAllowed: { type: Number, default: 2 },
    changeRequestRateCents: Number,
    milestones: { type: [MilestoneSchema], default: [] },
    status: { type: String, enum: CONTRACT_STATUSES, default: 'ACTIVE' },
  },
  { timestamps: true },
);
ClientContractSchema.index({ ownerId: 1, contractCode: 1 }, { unique: true });
ClientContractSchema.index({ ownerId: 1, status: 1, _id: -1 });
ClientContractSchema.index({ ownerId: 1, _id: -1 });

export type ContractDoc = InferSchemaType<typeof ClientContractSchema> & { _id: Types.ObjectId };
export const ClientContract = model('ClientContract', ClientContractSchema);
