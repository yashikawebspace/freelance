import argon2 from 'argon2';
import { generateSecret, generateURI, verify as verifyTotp } from 'otplib';
import type { UserDTO } from '@fos/shared';
import { AppError, badRequest, unauthorized } from '../lib/errors.ts';
import { decryptField, encryptField, hashToken, randomToken } from '../lib/crypto.ts';
import { User, type UserDoc } from '../models/User.ts';
import { Session } from '../models/Session.ts';
import { audit } from '../models/AuditLog.ts';
import { forgetTokenVersion, signAccessToken } from './token.service.ts';

// OWASP-recommended argon2id parameters (m=19 MiB, t=2, p=1).
const ARGON_OPTS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;
export const REFRESH_TTL_MS = 14 * 86_400_000;
/** Concurrent refreshes from multiple tabs within this window are benign, not theft. */
const ROTATION_GRACE_MS = 20_000;
const MAX_FAILED = 5;

let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= argon2.hash('dummy-password-for-timing', ARGON_OPTS));

export const hashPassword = (pw: string) => argon2.hash(pw, ARGON_OPTS);

export const toUserDTO = (u: Pick<UserDoc, '_id' | 'email' | 'name' | 'totpEnabled'>): UserDTO => ({
  id: String(u._id),
  email: u.email,
  name: u.name,
  totpEnabled: !!u.totpEnabled,
});

/** otplib's functional verify() is typed as a TOTP|HOTP union; TOTP results carry the matched time-step. */
const timeStepOf = (r: object): number => ('timeStep' in r && typeof r.timeStep === 'number' ? r.timeStep : Math.floor(Date.now() / 30_000));

interface Ctx {
  ip?: string;
  userAgent?: string;
}

async function checkTotp(userId: string, token: string, encSecret: string, lastStep: number): Promise<boolean> {
  const result = await verifyTotp({
    secret: decryptField(encSecret),
    token,
    epochTolerance: 30,
    afterTimeStep: lastStep || undefined,
  });
  if (!result.valid) return false;
  const step = timeStepOf(result);
  // Persist the accepted step atomically; a concurrent replay of the same code loses the race.
  const updated = await User.updateOne(
    { _id: userId, $or: [{ lastTotpStep: { $lt: step } }, { lastTotpStep: { $exists: false } }] },
    { $set: { lastTotpStep: step } },
  );
  return updated.modifiedCount === 1;
}

async function issueSession(user: UserDoc, ctx: Ctx, familyId = randomToken(16)) {
  const refreshToken = randomToken(48);
  await Session.create({
    userId: user._id,
    tokenHash: hashToken(refreshToken),
    familyId,
    expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    ip: ctx.ip,
    userAgent: ctx.userAgent?.slice(0, 300),
  });
  const access = await signAccessToken(String(user._id), user.tokenVersion ?? 0);
  return { refreshToken, accessToken: access.token, expiresAt: access.expiresAt, user: toUserDTO(user) };
}

export async function login(email: string, password: string, totp: string | undefined, ctx: Ctx) {
  const user = await User.findOne({ email }).select('+passwordHash +totpSecretEnc +lastTotpStep');
  if (!user) {
    await argon2.verify(await getDummyHash(), password).catch(() => false); // equalise timing
    audit('auth.login.unknown_user', { ip: ctx.ip });
    throw unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }
  if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
    audit('auth.login.locked', { ownerId: user._id, ip: ctx.ip });
    throw new AppError(429, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again later.');
  }

  const passwordOk = await argon2.verify(user.passwordHash, password).catch(() => false);
  let ok = passwordOk;
  if (passwordOk && user.totpEnabled) {
    if (!totp) throw unauthorized('Enter the 6-digit code from your authenticator app', 'TOTP_REQUIRED');
    ok = await checkTotp(String(user._id), totp, user.totpSecretEnc ?? '', user.lastTotpStep ?? 0);
  }

  if (!ok) {
    const failed = (user.failedLoginCount ?? 0) + 1;
    const lockMinutes = failed >= MAX_FAILED ? Math.min(60, 2 ** (failed - MAX_FAILED)) : 0;
    await User.updateOne(
      { _id: user._id },
      { $set: { failedLoginCount: failed, ...(lockMinutes ? { lockUntil: new Date(Date.now() + lockMinutes * 60_000) } : {}) } },
    );
    audit('auth.login.failed', { ownerId: user._id, ip: ctx.ip, meta: { failed, lockMinutes } });
    throw unauthorized(
      passwordOk ? 'Invalid authentication code' : 'Invalid email or password',
      passwordOk ? 'INVALID_TOTP' : 'INVALID_CREDENTIALS',
    );
  }

  const updates: Record<string, unknown> = { failedLoginCount: 0, lastLoginAt: new Date() };
  if (argon2.needsRehash(user.passwordHash, ARGON_OPTS)) updates.passwordHash = await hashPassword(password);
  await User.updateOne({ _id: user._id }, { $set: updates, $unset: { lockUntil: 1 } });
  audit('auth.login.success', { ownerId: user._id, ip: ctx.ip });
  return issueSession(user, ctx);
}

export async function refresh(refreshToken: string | undefined, ctx: Ctx) {
  if (!refreshToken) throw unauthorized('Session expired', 'SESSION_EXPIRED');
  const session = await Session.findOne({ tokenHash: hashToken(refreshToken) });
  if (!session || session.expiresAt.getTime() < Date.now()) throw unauthorized('Session expired', 'SESSION_EXPIRED');

  if (session.revokedAt) throw unauthorized('Session revoked', 'SESSION_EXPIRED');
  if (session.rotatedAt) {
    if (Date.now() - session.rotatedAt.getTime() < ROTATION_GRACE_MS) {
      // Another tab refreshed a moment ago; the browser already holds the new cookie.
      throw unauthorized('Session refreshed elsewhere, retry', 'REFRESH_RACE');
    }
    // Reuse of a rotated token outside the grace window ⇒ likely stolen. Kill the whole family.
    await Session.updateMany({ familyId: session.familyId }, { $set: { revokedAt: new Date() } });
    audit('auth.refresh.reuse_detected', { ownerId: session.userId, ip: ctx.ip });
    throw unauthorized('Session revoked', 'SESSION_EXPIRED');
  }

  const claimed = await Session.findOneAndUpdate(
    { _id: session._id, rotatedAt: { $exists: false }, revokedAt: { $exists: false } },
    { $set: { rotatedAt: new Date() } },
  );
  if (!claimed) throw unauthorized('Session refreshed elsewhere, retry', 'REFRESH_RACE');

  const user = await User.findById(session.userId);
  if (!user) throw unauthorized('Session expired', 'SESSION_EXPIRED');
  return issueSession(user, ctx, session.familyId);
}

export async function logout(refreshToken: string | undefined) {
  if (!refreshToken) return;
  const session = await Session.findOne({ tokenHash: hashToken(refreshToken) }, { familyId: 1, userId: 1 }).lean();
  if (session) {
    await Session.updateMany({ familyId: session.familyId }, { $set: { revokedAt: new Date() } });
    audit('auth.logout', { ownerId: session.userId });
  }
}

export async function changePassword(userId: string, current: string, next: string, ctx: Ctx) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) throw unauthorized();
  if (!(await argon2.verify(user.passwordHash, current).catch(() => false))) {
    audit('auth.password.failed', { ownerId: userId, ip: ctx.ip });
    throw badRequest('Current password is incorrect');
  }
  await User.updateOne({ _id: userId }, { $set: { passwordHash: await hashPassword(next) }, $inc: { tokenVersion: 1 } });
  await Session.updateMany({ userId, revokedAt: { $exists: false } }, { $set: { revokedAt: new Date() } });
  forgetTokenVersion(userId);
  audit('auth.password.changed', { ownerId: userId, ip: ctx.ip });
}

export async function totpSetup(userId: string) {
  const user = await User.findById(userId);
  if (!user) throw unauthorized();
  if (user.totpEnabled) throw badRequest('Two-factor authentication is already enabled');
  const secret = generateSecret();
  await User.updateOne({ _id: userId }, { $set: { totpPendingEnc: encryptField(secret) } });
  return { secret, otpauthUrl: generateURI({ issuer: 'FreelanceOS', label: user.email, secret }) };
}

export async function totpEnable(userId: string, code: string, ctx: Ctx) {
  const user = await User.findById(userId).select('+totpPendingEnc');
  if (!user?.totpPendingEnc) throw badRequest('Start 2FA setup first');
  const result = await verifyTotp({ secret: decryptField(user.totpPendingEnc), token: code, epochTolerance: 30 });
  if (!result.valid) throw badRequest('Invalid authentication code');
  await User.updateOne(
    { _id: userId },
    { $set: { totpSecretEnc: user.totpPendingEnc, totpEnabled: true, lastTotpStep: timeStepOf(result) }, $unset: { totpPendingEnc: 1 } },
  );
  audit('auth.totp.enabled', { ownerId: userId, ip: ctx.ip });
  return toUserDTO({ ...user.toObject(), totpEnabled: true });
}

export async function totpDisable(userId: string, code: string, password: string, ctx: Ctx) {
  const user = await User.findById(userId).select('+passwordHash +totpSecretEnc +lastTotpStep');
  if (!user?.totpEnabled) throw badRequest('Two-factor authentication is not enabled');
  const pwOk = await argon2.verify(user.passwordHash, password).catch(() => false);
  const codeOk = pwOk && (await checkTotp(userId, code, user.totpSecretEnc ?? '', user.lastTotpStep ?? 0));
  if (!codeOk) {
    audit('auth.totp.disable_failed', { ownerId: userId, ip: ctx.ip });
    throw badRequest('Invalid password or authentication code');
  }
  await User.updateOne({ _id: userId }, { $set: { totpEnabled: false }, $unset: { totpSecretEnc: 1, lastTotpStep: 1 } });
  audit('auth.totp.disabled', { ownerId: userId, ip: ctx.ip });
  return toUserDTO({ ...user.toObject(), totpEnabled: false });
}
