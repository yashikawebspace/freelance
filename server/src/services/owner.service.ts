import type { Types } from 'mongoose';
import { AppError } from '../lib/errors.ts';
import { User } from '../models/User.ts';

let cachedOwner: Types.ObjectId | null = null;

/**
 * FreelanceOS is a single-owner workspace: server-side sources (webhook, Upwork poller,
 * demo feed) ingest into the first (owner) account. All data is still scoped by ownerId.
 */
export async function getPrimaryOwnerId(): Promise<Types.ObjectId> {
  if (cachedOwner) return cachedOwner;
  const owner = await User.findOne({}, { _id: 1 }).sort({ createdAt: 1 }).lean();
  if (!owner) throw new AppError(503, 'NO_OWNER', 'No owner account exists yet — run `npm run create-owner`');
  cachedOwner = owner._id;
  return cachedOwner;
}

export async function findPrimaryOwnerId(): Promise<Types.ObjectId | null> {
  try {
    return await getPrimaryOwnerId();
  } catch {
    return null;
  }
}
