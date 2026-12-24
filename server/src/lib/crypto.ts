import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.ts';

const FIELD_KEY = Buffer.from(env.FIELD_ENCRYPTION_KEY, 'base64');
const PEPPER = Buffer.from(env.REFRESH_TOKEN_PEPPER, 'base64');
const PREFIX = 'enc:v1:';

/** AES-256-GCM authenticated encryption for sensitive fields at rest (bank a/c, TOTP secret, tokens). */
export function encryptField(plain: string): string {
  if (!plain) return '';
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', FIELD_KEY, iv);
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64url')}.${tag.toString('base64url')}.${ct.toString('base64url')}`;
}

export function decryptField(stored: string | undefined | null): string {
  if (!stored) return '';
  if (!stored.startsWith(PREFIX)) return stored; // legacy / plain value
  const [ivB, tagB, ctB] = stored.slice(PREFIX.length).split('.');
  if (!ivB || !tagB || !ctB) throw new Error('Malformed encrypted field');
  const decipher = createDecipheriv('aes-256-gcm', FIELD_KEY, Buffer.from(ivB, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagB, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ctB, 'base64url')), decipher.final()]).toString('utf8');
}

/** Opaque high-entropy token (refresh tokens, nonces). */
export const randomToken = (bytes = 32): string => randomBytes(bytes).toString('base64url');

/** Keyed hash for storing tokens: a DB leak alone cannot be replayed. */
export const hashToken = (token: string): string => createHmac('sha256', PEPPER).update(token).digest('hex');

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export const hmacSha256Hex = (secret: string, payload: string | Buffer): string =>
  createHmac('sha256', secret).update(payload).digest('hex');
