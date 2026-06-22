import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { authenticator } from 'otplib';
import { prisma } from '../lib/prisma';
import { redis, cacheDel } from '../lib/redis';
import { AppError, UnauthorizedError, ForbiddenError } from '../utils/errors';
import { auditLog } from './audit.service';
import type { AuthPayload } from '../middleware/authenticate';

const ACCESS_TTL  = parseInt(process.env.JWT_ACCESS_TTL  ?? '900',     10);
const REFRESH_TTL = parseInt(process.env.JWT_REFRESH_TTL ?? '2592000', 10);
const BCRYPT_ROUNDS = 12;

function signAccess(payload: Omit<AuthPayload, 'sessionId'> & { sessionId: string }): string {
  return jwt.sign(payload, process.env.JWT_ACCESS_SECRET!, { expiresIn: ACCESS_TTL });
}

function signRefresh(userId: string): { token: string; hash: string } {
  const token = crypto.randomBytes(48).toString('hex');
  const hash  = crypto.createHash('sha256').update(token).digest('hex');
  return { token, hash };
}

export async function login(
  email: string,
  password: string,
  ip: string,
  deviceInfo?: string,
): Promise<{ accessToken: string; refreshToken: string; user: object }> {
  const user = await prisma.user.findFirst({
    where: { email: email.toLowerCase().trim(), deletedAt: null },
  });

  if (!user) throw new UnauthorizedError('Invalid credentials');

  // Lockout check
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw new ForbiddenError('Account temporarily locked. Try again later.');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    const count = user.failedLoginCount + 1;
    const lockedUntil = count >= 5 ? new Date(Date.now() + 15 * 60_000) : null;
    await prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: count, lockedUntil },
    });
    throw new UnauthorizedError('Invalid credentials');
  }

  if (user.status !== 'active') {
    throw new ForbiddenError(`Account is ${user.status}`);
  }

  // Reset failed attempts
  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date(), lastLoginIp: ip },
  });

  const { token: refreshToken, hash: tokenHash } = signRefresh(user.id);
  const rt = await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      deviceInfo,
      ipAddress: ip,
      expiresAt: new Date(Date.now() + REFRESH_TTL * 1000),
    },
  });

  const accessToken = signAccess({ sub: user.id, role: user.role, sessionId: rt.id });

  await auditLog({ actorId: user.id, actorRole: user.role, action: 'login', entityType: 'users', entityId: user.id, ipAddress: ip });

  return {
    accessToken,
    refreshToken,
    user: { id: user.id, fullName: user.fullName, email: user.email, role: user.role, photoUrl: user.photoUrl, mfaEnabled: user.mfaEnabled },
  };
}

export async function refreshAccessToken(
  rawRefreshToken: string,
  ip: string,
): Promise<{ accessToken: string }> {
  const hash = crypto.createHash('sha256').update(rawRefreshToken).digest('hex');
  const rt = await prisma.refreshToken.findUnique({ where: { tokenHash: hash } });

  if (!rt || rt.revokedAt || rt.expiresAt < new Date()) {
    throw new UnauthorizedError('Invalid or expired refresh token');
  }

  const user = await prisma.user.findUnique({ where: { id: rt.userId } });
  if (!user || user.status !== 'active' || user.deletedAt) {
    throw new UnauthorizedError('User account unavailable');
  }

  const accessToken = signAccess({ sub: user.id, role: user.role, sessionId: rt.id });
  return { accessToken };
}

export async function logout(sessionId: string, userId: string, ip: string): Promise<void> {
  // Blacklist current access token session (best-effort — Redis may be unavailable)
  try {
    await redis.setex(`bl:${sessionId}`, ACCESS_TTL + 60, '1');
  } catch { /* Redis unavailable — token will expire naturally */ }

  // Revoke refresh token in DB
  await prisma.refreshToken.updateMany({
    where: { id: sessionId, userId },
    data:  { revokedAt: new Date() },
  });

  await auditLog({ actorId: userId, action: 'logout', entityType: 'users', entityId: userId, ipAddress: ip });
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_ROUNDS);
}

export async function verifyMfaToken(userId: string, token: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.mfaSecret) return false;
  // mfaSecret is stored encrypted — decrypt first
  const secret = decryptMfaSecret(user.mfaSecret);
  return authenticator.verify({ token, secret });
}

function decryptMfaSecret(encrypted: string): string {
  const key = Buffer.from(process.env.ENCRYPTION_KEY!, 'hex');
  const [ivHex, authTagHex, ciphertext] = encrypted.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  return decipher.update(ciphertext, 'hex', 'utf8') + decipher.final('utf8');
}

export function encryptMfaSecret(plain: string): string {
  const key = Buffer.from(process.env.ENCRYPTION_KEY!, 'hex');
  const iv  = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = cipher.update(plain, 'utf8', 'hex') + cipher.final('hex');
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}
