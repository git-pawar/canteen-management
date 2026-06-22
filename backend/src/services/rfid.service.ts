import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import { cacheGet, cacheSet, cacheDel } from '../lib/redis';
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
  const rateLimitKey = `rfid:rl:${cardUidHash}`;

  // Rate-limit check (5 failures per card per minute via Redis)
  // cacheGet already swallows Redis errors — returns null when unavailable
  const failCountStr = await cacheGet<string>(rateLimitKey);
  const failCount = parseInt(failCountStr ?? '0', 10);

  if (failCount >= MAX_FAILED_SCANS) {
    await logScan(cardUidHash, terminalId, 'rate_limited', undefined, ipAddress);
    return { result: 'rate_limited', reason: 'Too many failed attempts. Please wait 60 seconds.' };
  }

  const card = await prisma.rfidCard.findUnique({
    where: { cardUidHash },
    include: {
      employee: { include: { wallet: true } },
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

  // Success — reset rate-limit counter and update card last-used timestamp
  await cacheDel(rateLimitKey); // swallows Redis errors internally
  await prisma.rfidCard.update({
    where: { id: card.id },
    data: { lastUsedAt: new Date(), failedScanCount: 0, lockedUntil: null },
  });

  await logScan(cardUidHash, terminalId, 'success', emp.id, ipAddress);
  await auditLog({
    actorId: emp.id,
    actorRole: emp.role,
    action: 'rfid_scan',
    entityType: 'rfid_cards',
    entityId: card.id,
    terminalId,
  });

  return {
    result:        'success',
    employeeId:    emp.id,
    employeeName:  emp.fullName,
    photoUrl:      emp.photoUrl,
    walletBalance: Number(emp.wallet?.balance ?? 0),
  };
}

async function incrementFailRate(key: string): Promise<void> {
  // Read current count, increment, write back with TTL
  // All via the safe cacheGet/cacheSet helpers that swallow Redis errors
  const current = parseInt((await cacheGet<string>(key)) ?? '0', 10);
  await cacheSet(key, String(current + 1), RATE_LIMIT_WINDOW);
}

async function logScan(
  cardUidHash: string,
  terminalId: string,
  scanResult: string,
  employeeId?: string,
  ipAddress?: string,
): Promise<void> {
  try {
    await prisma.rfidScanLog.create({
      data: { cardUidHash, terminalId, scanResult, employeeId, ipAddress },
    });
  } catch (err) {
    // Logging should never break the scan response
    console.error('rfid_scan_log write failed', err);
  }
}
