import { Schema, model, type InferSchemaType, type Types } from 'mongoose';

const UserSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    passwordHash: { type: String, required: true, select: false },
    // AES-256-GCM encrypted TOTP secret (see lib/crypto.ts).
    totpSecretEnc: { type: String, select: false },
    totpPendingEnc: { type: String, select: false },
    totpEnabled: { type: Boolean, default: false },
    // Last accepted TOTP time-step — prevents replay of a code inside its 30s window.
    lastTotpStep: { type: Number, default: 0, select: false },
    failedLoginCount: { type: Number, default: 0 },
    lockUntil: { type: Date },
    // Bumped on password change / "log out everywhere" — invalidates outstanding access tokens.
    tokenVersion: { type: Number, default: 0 },
    lastLoginAt: { type: Date },
  },
  { timestamps: true },
);

export type UserDoc = InferSchemaType<typeof UserSchema> & { _id: Types.ObjectId };
export const User = model('User', UserSchema);
