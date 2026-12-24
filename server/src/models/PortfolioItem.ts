import { Schema, model, type InferSchemaType, type Types } from 'mongoose';
import { PORTFOLIO_CATEGORIES } from '@fos/shared';

const PortfolioItemSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, maxlength: 200 },
    category: { type: String, enum: PORTFOLIO_CATEGORIES, required: true },
    techStack: { type: [String], default: [] },
    problemSolved: { type: String, required: true },
    architectureHighlights: { type: String, required: true },
    metricsAchieved: { type: String },
    liveUrl: { type: String },
    githubUrl: { type: String },
    loomDemoUrl: { type: String },
    // Gemini embedding (EMBEDDING_DIMENSIONS-dim). Excluded from normal reads.
    embedding: { type: [Number], select: false, default: undefined },
  },
  { timestamps: true },
);
PortfolioItemSchema.index({ ownerId: 1, updatedAt: -1 });

export type PortfolioDoc = InferSchemaType<typeof PortfolioItemSchema> & { _id: Types.ObjectId };
export const PortfolioItem = model('PortfolioItem', PortfolioItemSchema);
