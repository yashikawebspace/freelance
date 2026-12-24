import type { SettingsDTO, SettingsUpdate } from '@fos/shared';
import type { Types } from 'mongoose';
import { encryptField } from '../lib/crypto.ts';
import { toExporterDTO } from '../lib/mappers.ts';
import { Settings, type SettingsDoc } from '../models/Settings.ts';
import { audit } from '../models/AuditLog.ts';
import { publish } from '../realtime/bus.ts';

export async function getSettingsDoc(ownerId: Types.ObjectId | string): Promise<SettingsDoc> {
  const doc = await Settings.findOneAndUpdate(
    { ownerId },
    { $setOnInsert: { ownerId } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
  ).lean();
  return doc as SettingsDoc;
}

export function toSettingsDTO(s: SettingsDoc): SettingsDTO {
  return {
    filters: {
      minFixedBudgetCents: s.filters?.minFixedBudgetCents ?? 0,
      minHourlyRateCents: s.filters?.minHourlyRateCents ?? 0,
      minHireRatePercent: s.filters?.minHireRatePercent ?? 0,
      requirePaymentVerified: s.filters?.requirePaymentVerified ?? false,
      maxProposals: s.filters?.maxProposals ?? 20,
      freshJobMinutes: s.filters?.freshJobMinutes ?? 10,
      blockedCountries: s.filters?.blockedCountries ?? [],
      alertMinFitScore: s.filters?.alertMinFitScore ?? 75,
    },
    connects: {
      costPerConnectCents: s.connects?.costPerConnectCents ?? 15,
      gstPercent: s.connects?.gstPercent ?? 18,
      defaultConnectsPerBid: s.connects?.defaultConnectsPerBid ?? 16,
    },
    exporter: toExporterDTO(s.exporter as Record<string, unknown>),
    telegram: { chatId: s.telegram?.chatId ?? '', enabled: !!s.telegram?.enabled },
    taxReservePercent: s.taxReservePercent ?? 12,
    profile: { headline: s.profile?.headline ?? '', targetRate: s.profile?.targetRate ?? '' },
  };
}

/** Flattens a validated partial update into dotted $set paths (no object replacement, no unknown keys). */
export async function updateSettings(ownerId: Types.ObjectId, input: SettingsUpdate, ip?: string): Promise<SettingsDTO> {
  const $set: Record<string, unknown> = {};
  for (const section of ['filters', 'connects', 'telegram', 'profile'] as const) {
    for (const [k, v] of Object.entries(input[section] ?? {})) $set[`${section}.${k}`] = v;
  }
  for (const [k, v] of Object.entries(input.exporter ?? {})) {
    if (k === 'accountNumber') $set['exporter.accountNumberEnc'] = encryptField(String(v));
    else $set[`exporter.${k}`] = v;
  }
  if (input.taxReservePercent !== undefined) $set.taxReservePercent = input.taxReservePercent;

  await getSettingsDoc(ownerId);
  const doc = await Settings.findOneAndUpdate({ ownerId }, { $set }, { returnDocument: 'after' }).lean();
  audit('settings.updated', { ownerId, ip, meta: { sections: Object.keys(input) } });
  publish(ownerId, 'settings', 'updated');
  return toSettingsDTO(doc as SettingsDoc);
}
