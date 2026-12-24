import { Schema, model, Types } from 'mongoose';
import { logger } from '../config/logger.ts';

const AuditLogSchema = new Schema(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    action: { type: String, required: true, maxlength: 80 },
    ip: { type: String, maxlength: 64 },
    meta: { type: Schema.Types.Mixed },
    at: { type: Date, default: Date.now },
  },
  { versionKey: false },
);
// Keep 13 months of audit history.
AuditLogSchema.index({ at: 1 }, { expireAfterSeconds: 400 * 86_400 });
AuditLogSchema.index({ ownerId: 1, at: -1 });

export const AuditLog = model('AuditLog', AuditLogSchema);

/** Fire-and-forget security audit trail; never blocks or fails the request. */
export function audit(action: string, opts: { ownerId?: string | Types.ObjectId; ip?: string; meta?: unknown } = {}) {
  AuditLog.create({
    action,
    ownerId: opts.ownerId ? new Types.ObjectId(String(opts.ownerId)) : undefined,
    ip: opts.ip,
    meta: opts.meta,
  }).catch((err) => logger.error({ err: err.message, action }, 'audit write failed'));
}
