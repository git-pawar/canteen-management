import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import { redis } from '../lib/redis';
import { AppError, NotFoundError } from '../utils/errors';
import { auditLog } from './audit.service';

const RATE_LIMIT_WINDOW = 60;  // seconds
const MAX_FAILED_SCANS  = 5;

export function hashCardUid(uid: string): string {
  return crypto.createHash('sha256').update(uid.toUpperCase().trim()).digest('hex');
}

export interface RfidScanResult {
  result: 'success' | 'invalid' | 'blocked' | 'expired' | 'rate_limited';
  employeeId?: string;
  employeeName?: string;
  photoUrl?: string | null;
  walletBalance?: number;
  reason?: string;
}

export async function processCardScan(
  rawUid: string,
  terminalId: string,
  ipAddress?: string,
): Promise<RfidScanResult> {
  const cardUidHash = hashCardUid(rawUid);

  // Rate-limit check via Redis (5 failures per card per minute)
  const rateLimitKey = `rfid:rl:${cardUidHash}`;
  const failCount = parseInt((await redis.get(rateLimitKey)) ?? '0', 10);

  if (failCount >= MAX_FAILED_SCANS) {
    await logScan(cardUidHash, terminalId, 'rate_limited', undefined, ipAddress);
    return { result: 'rate_limited', reason: 'Too many failed attempts. Please wait 60 seconds.' };
  }

  const card = await prisma.rfidCard.findUnique({
    where: { cardUidHash },
    include: {
      employee: {
        include: { wallet: true },
      },
    },
  });

  if (!card) {
    await incrementFailRate(rateLimitKey);
    await logScan(cardUidHash, terminalId, 'invalid', undefined, ipAddress);
    return { result: 'invalid', reason: 'Card not recognised' };
  }

  // Expiry check
  if (card.expiresAt && card.expiresAt < new Date()) {
    await logScan(cardUidHash, terminalId, 'expired', card.employeeId ?? undefined, ipAddress);
    return { result: 'expired', reason: 'Card has expired. Contact admin to renew.' };
  }

  if (card.status === 'blocked') {
    await logScan(cardUidHash, terminalId, 'blocked', card.employeeId ?? undefined, ipAddress);
    return { result: 'blocked', reason: 'Card is blocked. Contact helpdesk at ext. 100.' };
  }

  if (card.status !== 'active') {
    await incrementFailRate(rateLimitKey);
    await logScan(cardUidHash, terminalId, 'invalid', card.employeeId ?? undefined, ipAddress);
    return { result: 'invalid', reason: `Card is ${card.status}` };
  }

  const emp = card.employee;
  if (!emp || emp.status !== 'active' || emp.deletedAt) {
    await logScan(cardUidHash, terminalId, 'invalid', undefined, ipAddress);
    return { result: 'invalid', reason: 'Employee account inactive' };
  }

  // Reset card-level lockout on success
  await redis.del(rateLimitKey);
  await prisma.rfidCard.update({
    where: { id: card.id },
    data: { lastUsedAt: new Date(), failedScanCount: 0, lockedUntil: null },
  });

  await logScan(cardUidHash, terminalId, 'success', emp.id, ipAddress);
  await auditLog({ actorId: emp.id, actorRole: emp.role, action: 'rfid_scan', entityType: 'rfid_cards', entityId: card.id, terminalId });

  return {
    result: 'success',
    employeeId: emp.id,
    employeeName: emp.fullName,
    photoUrl: emp.photoUrl,
    walletBalance: Number(emp.wallet?.balance ?? 0),
  };
}

async function incrementFailRate(key: string): Promise<void> {
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, RATE_LIMIT_WINDOW);
}

async function logScan(
  cardUidHash: string,
  terminalId: string,
  scanResult: string,
  employeeId?: string,
  ipAddress?: string,
): Promise<void> {
  await prisma.rfidScanLog.create({
    data: { cardUidHash, terminalId, scanResult, employeeId, ipAddress },
  });
}
