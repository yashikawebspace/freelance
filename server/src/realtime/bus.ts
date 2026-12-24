// Domain event bus. Every successful write calls publish(); this both invalidates the
// user's cached aggregations and pushes a RealtimeEvent into the user's private socket room.
import type { Server } from 'socket.io';
import { SOCKET_EVENT, type Entity, type EntityAction, type RealtimeEvent } from '@fos/shared';
import { invalidateUserCache } from '../lib/cache.ts';
import { logger } from '../config/logger.ts';

let io: Server | null = null;

export const userRoom = (userId: string) => `u:${userId}`;

export function attachIo(server: Server) {
  io = server;
}

export function publish(
  userId: string | { toString(): string },
  entity: Entity,
  action: EntityAction,
  id?: string | { toString(): string },
  data?: unknown,
): void {
  const uid = String(userId);
  const event: RealtimeEvent = { entity, action, id: id ? String(id) : undefined, data, at: Date.now() };
  // Invalidate before emitting so clients refetching on the event never read a stale cache.
  invalidateUserCache(uid)
    .catch((err) => logger.error({ err: err.message }, 'cache invalidation failed'))
    .finally(() => io?.to(userRoom(uid)).emit(SOCKET_EVENT, event));
}
