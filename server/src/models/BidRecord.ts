import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { FUNNEL_STAGES, PROPOSAL_VARIANTS } from '@fos/shared';

const BidRecordSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    jobLeadId: { type: Schema.Types.ObjectId, ref: 'JobLead', required: true },
    // Denormalised for fast list rendering without $lookup.
    jobTitle: { type: String, required: true },
    jobUrl: { type: String, required: true },
    platform: { type: String, default: 'UPWORK' },
    submittedAt: { type: Date, default: Date.now },
    timeToSubmitSeconds: { type: Number, default: 0 },
    baseConnectsSpent: { type: Number, required: true, min: 0 },
    boostedConnectsSpent: { type: Number, default: 0, min: 0 },
    totalConnectsSpent: { type: Number, required: true, min: 0 },
    totalBidCostCents: { type: Number, required: true },
    totalBidCostPaise: { type: Number, required: true },
    proposalVariantUsed: { type: String, enum: PROPOSAL_VARIANTS, required: true },
    finalProposalText: { type: String, maxlength: 8000 },
    proposedRateOrBudgetCents: Number,
    attachedArchitectureDiagram: { type: Boolean, default: false },
    funnelStage: { type: String, enum: FUNNEL_STAGES, default: 'SENT' },
    connectsRefunded: { type: Number, default: 0 },
    viewedAt: Date,
    repliedAt: Date,
    convertedContractId: { type: Schema.Types.ObjectId, ref: 'ClientContract' },
    idempotencyKey: { type: String, maxlength: 80 },
  },
  { timestamps: true },
);
BidRecordSchema.index({ ownerId: 1, _id: -1 });
BidRecordSchema.index({ ownerId: 1, funnelStage: 1, _id: -1 });
BidRecordSchema.index({ ownerId: 1, submittedAt: -1 });
// One bid per job — a second "Mark bid sent" can never double-spend Connects.
BidRecordSchema.index({ ownerId: 1, jobLeadId: 1 }, { unique: true });
BidRecordSchema.index(
  { ownerId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);

export type BidDoc = InferSchemaType<typeof BidRecordSchema> & { _id: Types.ObjectId };
export const BidRecord = model('BidRecord', BidRecordSchema);
