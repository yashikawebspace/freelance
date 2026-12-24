import { createServer } from 'node:http';
import { env } from './config/env.ts';
import { logger } from './config/logger.ts';
import { closeRedis } from './config/redis.ts';
import { connectDb, disconnectDb, ensureIndexes } from './config/db.ts';
import { createApp } from './app.ts';
import { createSocketServer } from './realtime/socket.ts';
import { startScheduler, stopScheduler } from './jobs/scheduler.ts';
import './models/index.ts';

async function main() {
  await connectDb();
  await ensureIndexes();

  const app = createApp();
  const server = createServer(app);
  // Slowloris / idle-connection hardening.
  server.headersTimeout = 20_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 65_000;

  const io = createSocketServer(server);
  startScheduler();

  server.listen(env.PORT, () => logger.info(`FreelanceOS API listening on http://localhost:${env.PORT}`));

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down gracefully');
    stopScheduler();
    const force = setTimeout(() => process.exit(1), 10_000).unref();
    io.close();
    server.close(async () => {
      await disconnectDb().catch(() => undefined);
      await closeRedis();
      clearTimeout(force);
      process.exit(0);
    });
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled promise rejection'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start');
  process.exit(1);
});
