import { Schema, model } from 'mongoose';

/**
 * Refresh-token sessions. Only an HMAC of the token is stored. Tokens rotate on every
 * refresh; presenting an already-rotated token is treated as theft and revokes the
 * whole family (OWASP refresh token reuse detection).
 */
const SessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    familyId: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date },
    rotatedAt: { type: Date },
    userAgent: { type: String, maxlength: 300 },
    ip: { type: String, maxlength: 64 },
  },
  { timestamps: true },
);
// Mongo TTL monitor deletes sessions once expired.
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session = model('Session', SessionSchema);
