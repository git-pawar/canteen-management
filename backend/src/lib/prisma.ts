import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

export const prisma: PrismaClient =
  global.__prisma ??
  new PrismaClient({
    log: [
      { emit: 'event', level: 'query' },
      { emit: 'event', level: 'error' },
      { emit: 'event', level: 'warn' },
    ],
  });

if (process.env.NODE_ENV !== 'production') {
  global.__prisma = prisma;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
prisma.$on('error' as never, (e: any) => logger.error('Prisma error', e));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
prisma.$on('warn'  as never, (e: any) => logger.warn('Prisma warn', e));
