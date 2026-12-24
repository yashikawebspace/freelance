import { SignJWT, jwtVerify } from 'jose';
import { env } from '../config/env.ts';
import { User } from '../models/User.ts';

const KEY = new Uint8Array(Buffer.from(env.JWT_ACCESS_SECRET, 'base64'));
const ISSUER = 'freelanceos';
const AUDIENCE = 'freelanceos-web';
export const ACCESS_TTL_SEC = 10 * 60;

export async function signAccessToken(userId: string, tokenVersion: number): Promise<{ token: string; expiresAt: number }> {
  const expiresAt = Math.floor(Date.now() / 1000) + ACCESS_TTL_SEC;
  const token = await new SignJWT({ tv: tokenVersion })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(KEY);
  return { token, expiresAt: expiresAt * 1000 };
}

export interface AccessClaims {
  userId: string;
  exp: number;
}

// Tiny in-process cache of tokenVersion so revocation is enforced without a DB hit per request.
const versionCache = new Map<string, { v: number; until: number }>();
const VERSION_TTL_MS = 15_000;

export function forgetTokenVersion(userId: string) {
  versionCache.delete(userId);
}

async function currentTokenVersion(userId: string): Promise<number | null> {
  const hit = versionCache.get(userId);
  if (hit && hit.until > Date.now()) return hit.v;
  const user = await User.findById(userId, { tokenVersion: 1 }).lean();
  if (!user) return null;
  versionCache.set(userId, { v: user.tokenVersion ?? 0, until: Date.now() + VERSION_TTL_MS });
  return user.tokenVersion ?? 0;
}

/** Verifies signature, algorithm, issuer, audience, expiry AND that the token hasn't been revoked. */
export async function verifyAccessToken(token: string): Promise<AccessClaims | null> {
  try {
    const { payload } = await jwtVerify(token, KEY, { algorithms: ['HS256'], issuer: ISSUER, audience: AUDIENCE });
    if (!payload.sub || typeof payload.tv !== 'number' || !payload.exp) return null;
    const v = await currentTokenVersion(payload.sub);
    if (v === null || v !== payload.tv) return null;
    return { userId: payload.sub, exp: payload.exp };
  } catch {
    return null;
  }
}
