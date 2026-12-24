import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { env } from '../config/env.ts';
import { logger } from '../config/logger.ts';
import { redis } from '../config/redis.ts';
import { verifyAccessToken } from '../services/token.service.ts';
import { attachIo, userRoom } from './bus.ts';

const MAX_SOCKETS_PER_USER = 20;

export function createSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    path: '/socket.io',
    serveClient: false,
    cors: { origin: env.APP_ORIGINS, credentials: true },
    transports: ['websocket', 'polling'],
    maxHttpBufferSize: 10_000, // server→client only; clients have nothing large to send
    pingInterval: 25_000,
    pingTimeout: 20_000,
    connectionStateRecovery: { maxDisconnectionDuration: 2 * 60_000, skipMiddlewares: false },
    allowRequest: (req, cb) => {
      const origin = req.headers.origin;
      // Browsers always send Origin on WS upgrades; reject foreign origins (cross-site WebSocket hijacking).
      cb(null, !origin || env.APP_ORIGINS.includes(origin));
    },
  });

  if (redis) {
    io.adapter(createAdapter(redis.duplicate(), redis.duplicate()));
    logger.info('Socket.IO Redis adapter enabled (horizontal scaling)');
  }

  io.use(async (socket, next) => {
    const token = typeof socket.handshake.auth?.token === 'string' ? socket.handshake.auth.token : '';
    const claims = token ? await verifyAccessToken(token) : null;
    if (!claims) return next(new Error('unauthorized'));
    const existing = await io.in(userRoom(claims.userId)).fetchSockets();
    if (existing.length >= MAX_SOCKETS_PER_USER) return next(new Error('too_many_connections'));
    socket.data.userId = claims.userId;
    socket.data.exp = claims.exp;
    next();
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as string;
    void socket.join(userRoom(userId));
    // Hard-stop the socket when its access token expires; the client refreshes and reconnects.
    const ttl = Math.max(1_000, (socket.data.exp as number) * 1000 - Date.now());
    const timer = setTimeout(() => {
      socket.emit('fos:auth-expired');
      socket.disconnect(true);
    }, ttl);
    // Server → client channel only: ignore anything clients emit.
    socket.onAny(() => undefined);
    socket.on('disconnect', () => clearTimeout(timer));
  });

  attachIo(io);
  return io;
}
