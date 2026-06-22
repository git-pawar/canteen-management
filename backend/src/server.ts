import 'dotenv/config';
import app from './app';
import { logger } from './utils/logger';
import { prisma } from './lib/prisma';
import { redis } from './lib/redis';

const PORT = parseInt(process.env.PORT ?? '4000', 10);

async function bootstrap() {
  // PostgreSQL — required; fail fast if unavailable
  await prisma.$connect();
  logger.info('PostgreSQL connected');

  // Redis — optional; log a warning and continue without it
  try {
    await redis.ping();
    logger.info('Redis connected');
  } catch (err) {
    logger.warn(
      'Redis unavailable — rate-limiting, caching and token blacklisting will be degraded. ' +
      'Start Redis (redis-server) for full functionality.',
    );
  }

  app.listen(PORT, () => {
    logger.info(`CMS API running on port ${PORT} [${process.env.NODE_ENV}]`);
  });
}

process.on('SIGTERM', async () => {
  logger.info('SIGTERM received — shutting down gracefully');
  await prisma.$disconnect();
  try { redis.disconnect(); } catch { /* ignore */ }
  process.exit(0);
});

bootstrap().catch((err) => {
  logger.error('Bootstrap failed', err);
  process.exit(1);
});
