import Redis from 'ioredis';
import { logger } from '../utils/logger';

const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';

// Redis is optional — if unavailable, all operations degrade gracefully.
// Set retryStrategy to null to stop reconnect spam when Redis isn't running.
export const redis = new Redis(REDIS_URL, {
  maxRetriesPerRequest: 1,
  enableOfflineQueue:   false,   // reject commands immediately when disconnected
  lazyConnect:          true,
  retryStrategy: (times) => {
    // Retry up to 3 times with backoff, then give up to avoid log spam
    if (times > 3) return null;  // null = stop retrying
    return Math.min(times * 500, 2000);
  },
  reconnectOnError: () => false, // don't reconnect on command errors
});

redis.on('connect',      () => logger.info('Redis: connected'));
redis.on('error',        (err: NodeJS.ErrnoException) => {
  // Only log the first occurrence to avoid log spam
  if (err.code === 'ECONNREFUSED') {
    // Suppress — expected when Redis isn't running
    return;
  }
  logger.error('Redis error', { message: err.message });
});
redis.on('reconnecting', () => logger.warn('Redis: reconnecting'));

// ─── Cache helpers ──────────────────────────────────────────

export async function cacheGet<T>(key: string): Promise<T | null> {
  try {
    const raw = await redis.get(key);
    if (!raw) return null;
    try { return JSON.parse(raw) as T; } catch { return null; }
  } catch {
    return null; // Redis unavailable — cache miss
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds = 300): Promise<void> {
  try {
    await redis.setex(key, ttlSeconds, JSON.stringify(value));
  } catch { /* Redis unavailable — skip caching */ }
}

export async function cacheDel(key: string): Promise<void> {
  try {
    await redis.del(key);
  } catch { /* ignore */ }
}

export async function cacheDelPattern(pattern: string): Promise<void> {
  try {
    const keys = await redis.keys(pattern);
    if (keys.length > 0) await redis.del(...keys);
  } catch { /* ignore */ }
}
