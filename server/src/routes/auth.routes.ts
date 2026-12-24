import { Router, type CookieOptions, type Request, type Response } from 'express';
import { changePasswordSchema, loginSchema, totpCodeSchema, totpDisableSchema } from '@fos/shared';
import { isProd } from '../config/env.ts';
import { parse } from '../lib/http.ts';
import { unauthorized } from '../lib/errors.ts';
import { requireAuth } from '../middleware/auth.ts';
import { authLimiter, refreshLimiter } from '../middleware/security.ts';
import { User } from '../models/User.ts';
import * as auth from '../services/auth.service.ts';

// __Secure- prefix: browsers refuse to set it unless Secure (prod is HTTPS-only).
export const REFRESH_COOKIE = isProd ? '__Secure-fos_rt' : 'fos_rt';
const cookieOpts: CookieOptions = {
  httpOnly: true,
  secure: isProd,
  sameSite: 'strict',
  path: '/api/auth',
};

const ctx = (req: Request) => ({ ip: req.ip, userAgent: req.get('user-agent') });

function sendSession(res: Response, s: Awaited<ReturnType<typeof auth.login>>) {
  res.cookie(REFRESH_COOKIE, s.refreshToken, { ...cookieOpts, maxAge: auth.REFRESH_TTL_MS });
  res.setHeader('Cache-Control', 'no-store');
  res.json({ accessToken: s.accessToken, expiresAt: s.expiresAt, user: s.user });
}

export const authRouter = Router();

authRouter.post('/login', authLimiter, async (req, res) => {
  const body = parse(loginSchema, req.body);
  sendSession(res, await auth.login(body.email, body.password, body.totp, ctx(req)));
});

authRouter.post('/refresh', refreshLimiter, async (req, res) => {
  try {
    sendSession(res, await auth.refresh(req.cookies?.[REFRESH_COOKIE], ctx(req)));
  } catch (err) {
    // Clear the cookie on terminal failures (not on the benign multi-tab race).
    if ((err as { code?: string }).code !== 'REFRESH_RACE') res.clearCookie(REFRESH_COOKIE, cookieOpts);
    throw err;
  }
});

authRouter.post('/logout', async (req, res) => {
  await auth.logout(req.cookies?.[REFRESH_COOKIE]);
  res.clearCookie(REFRESH_COOKIE, cookieOpts);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await User.findById(req.auth!.userId).lean();
  if (!user) throw unauthorized();
  res.json(auth.toUserDTO(user));
});

authRouter.post('/password', requireAuth, authLimiter, async (req, res) => {
  const body = parse(changePasswordSchema, req.body);
  await auth.changePassword(req.auth!.userId, body.currentPassword, body.newPassword, ctx(req));
  res.clearCookie(REFRESH_COOKIE, cookieOpts);
  res.status(204).end();
});

authRouter.post('/totp/setup', requireAuth, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(await auth.totpSetup(req.auth!.userId));
});

authRouter.post('/totp/enable', requireAuth, authLimiter, async (req, res) => {
  const body = parse(totpCodeSchema, req.body);
  res.json(await auth.totpEnable(req.auth!.userId, body.code, ctx(req)));
});

authRouter.post('/totp/disable', requireAuth, authLimiter, async (req, res) => {
  const body = parse(totpDisableSchema, req.body);
  res.json(await auth.totpDisable(req.auth!.userId, body.code, body.password, ctx(req)));
});
