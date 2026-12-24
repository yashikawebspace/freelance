import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { AI_STATUSES, JOB_STATUSES, JOB_TYPES, PLATFORMS, URGENCY_LEVELS } from '@fos/shared';

const AiAnalysisSchema = new Schema(
  {
    fitScore: { type: Number, min: 0, max: 100 },
    urgencyLevel: { type: String, enum: URGENCY_LEVELS },
    corePainPoints: [String],
    recommendedTechStack: [String],
    clientRedFlags: [String],
    matchedPortfolio: [{ _id: false, id: Schema.Types.ObjectId, title: String, score: Number }],
    proposals: { technicalPitch: String, outcomePitch: String, shortHookPitch: String },
    screeningAnswers: [{ _id: false, question: String, answer: String }],
    mermaidDiagramCode: String,
    suggestedBidCents: Number,
    estimatedTimeline: String,
    provider: String,
    model: String,
    latencyMs: Number,
  },
  { _id: false },
);

const JobLeadSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    externalId: { type: String, required: true, maxlength: 120 },
    platform: { type: String, enum: PLATFORMS, default: 'UPWORK' },
    title: { type: String, required: true, maxlength: 300 },
    description: { type: String, required: true, maxlength: 20_000 },
    jobUrl: { type: String, required: true },
    postedAt: { type: Date, required: true },
    ingestedAt: { type: Date, default: Date.now },
    jobType: { type: String, enum: JOB_TYPES, required: true },
    budgetFixedCents: Number,
    hourlyMinCents: Number,
    hourlyMaxCents: Number,
    proposalsCount: Number,
    estimatedConnectsRequired: { type: Number, default: 16 },
    screeningQuestions: { type: [String], default: [] },
    clientInfo: {
      country: String,
      paymentVerified: Boolean,
      totalSpentCents: Number,
      hireRatePercent: Number,
      totalHires: Number,
      rating: Number,
    },
    flags: { type: [String], default: [] },
    aiStatus: { type: String, enum: AI_STATUSES, default: 'PENDING' },
    aiError: { type: String, maxlength: 300 },
    aiAnalysis: { type: AiAnalysisSchema, default: undefined },
    status: { type: String, enum: JOB_STATUSES, default: 'NEW_ALERT' },
  },
  { timestamps: true },
);

// Dedupe per owner + source id.
JobLeadSchema.index({ ownerId: 1, externalId: 1 }, { unique: true });
// Live feed: newest first, optionally filtered by status (covers both list query shapes).
JobLeadSchema.index({ ownerId: 1, status: 1, _id: -1 });
JobLeadSchema.index({ ownerId: 1, _id: -1 });
// Old skipped/archived jobs are noise: auto-expire after 60 days.
JobLeadSchema.index(
  { updatedAt: 1 },
  { expireAfterSeconds: 60 * 86_400, partialFilterExpression: { status: { $in: ['SKIPPED', 'ARCHIVED'] } } },
);

export type JobLeadDoc = InferSchemaType<typeof JobLeadSchema> & { _id: Types.ObjectId };
export const JobLead = model('JobLead', JobLeadSchema);
