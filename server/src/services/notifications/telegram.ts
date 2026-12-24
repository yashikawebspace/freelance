// Telegram Bot API over plain fetch (no node-telegram-bot-api dependency tree).
import { env } from '../../config/env.ts';
import { logger } from '../../config/logger.ts';
import { formatUSD, type JobDetailDTO } from '@fos/shared';

export const telegramAvailable = () => !!env.TELEGRAM_BOT_TOKEN;

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function call(method: string, body: unknown): Promise<unknown> {
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Telegram ${method} HTTP ${res.status}`);
  return res.json();
}

export async function sendJobAlert(chatId: string, job: JobDetailDTO): Promise<void> {
  if (!telegramAvailable() || !chatId) return;
  const a = job.aiAnalysis;
  const budget =
    job.jobType === 'FIXED'
      ? `${formatUSD(job.budgetFixedCents ?? 0)} fixed`
      : `${formatUSD(job.hourlyMinCents ?? 0)}–${formatUSD(job.hourlyMaxCents ?? 0)}/hr`;
  const text = [
    `⚡ <b>${a?.fitScore ?? '?'}% FIT • ${escapeHtml(a?.urgencyLevel ?? '')}</b>`,
    `<b>${escapeHtml(job.title)}</b>`,
    `${escapeHtml(budget)} • ${escapeHtml(job.clientInfo.country ?? '—')} • ${job.estimatedConnectsRequired} Connects`,
    '',
    `<pre>${escapeHtml((a?.proposals.shortHookPitch ?? '').slice(0, 900))}</pre>`,
  ].join('\n');
  const isHttp = /^https?:\/\//i.test(job.jobUrl);
  try {
    await call('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      reply_markup: {
        inline_keyboard: [
          ...(isHttp ? [[{ text: '🔗 Open job', url: job.jobUrl }]] : []),
          [
            { text: `✅ Log bid sent (−${job.estimatedConnectsRequired})`, callback_data: `bid:${job.id}` },
            { text: '⏭ Skip', callback_data: `skip:${job.id}` },
          ],
        ],
      },
    });
  } catch (err) {
    logger.warn({ err: (err as Error).message }, 'Telegram alert failed');
  }
}

export async function answerCallback(callbackQueryId: string, text: string): Promise<void> {
  await call('answerCallbackQuery', { callback_query_id: callbackQueryId, text: text.slice(0, 190) }).catch(() => undefined);
}
