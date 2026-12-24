import type { ClientSession, Types } from 'mongoose';
import { indianFiscalYearStart } from '@fos/shared';
import { Counter } from '../models/Finance.ts';

/**
 * Atomic, gap-free per-owner sequence (runs inside the caller's transaction, so an aborted
 * invoice creation also rolls the counter back — satisfying GST's sequential numbering rule).
 * Format: PREFIX-<FY start year>-NNN, e.g. INV-2026-001 for FY 2026-27.
 */
export async function nextDocumentNumber(
  ownerId: Types.ObjectId,
  prefix: 'PI' | 'INV' | 'CTR',
  session?: ClientSession,
  date = new Date(),
): Promise<string> {
  const fy = indianFiscalYearStart(date);
  const counter = await Counter.findOneAndUpdate(
    { _id: `${ownerId}:${prefix}:${fy}` },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', session },
  ).lean();
  return `${prefix}-${fy}-${String(counter!.seq).padStart(3, '0')}`;
}
