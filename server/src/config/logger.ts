import { pino } from 'pino';
import { env, isProd, isTest } from './env.ts';

// Secrets and PII are redacted from every log line.
export const logger = pino({
  level: isTest ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-telegram-bot-api-secret-token"]',
      'req.headers["x-fos-signature"]',
      'res.headers["set-cookie"]',
      '*.password',
      '*.newPassword',
      '*.currentPassword',
      '*.totp',
      '*.code',
      '*.accessToken',
      '*.refreshToken',
      '*.token',
      '*.secret',
      '*.accountNumber',
      '*.apiKey',
    ],
    censor: '[REDACTED]',
  },
  ...(isProd || isTest
    ? {}
    : { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } }),
});
