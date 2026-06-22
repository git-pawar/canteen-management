import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { UnauthorizedError, ForbiddenError } from '../utils/errors';
import { prisma } from '../lib/prisma';
import { redis } from '../lib/redis';

export type UserRole = 'admin' | 'operator' | 'employee';

export interface AuthPayload {
  sub: string;        // user UUID
  role: UserRole;
  sessionId: string;  // refresh token ID for invalidation
}

// Extend Express Request
declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return next(new UnauthorizedError('Missing or invalid Authorization header'));
  }

  const token = header.slice(7);
  try {
    const payload = jwt.verify(
      token,
      process.env.JWT_ACCESS_SECRET!,
    ) as AuthPayload;
    req.user = payload;
    next();
  } catch {
    next(new UnauthorizedError('Token invalid or expired'));
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) return next(new UnauthorizedError());
    if (!roles.includes(req.user.role)) {
      return next(new ForbiddenError(`Requires role: ${roles.join(' or ')}`));
    }
    next();
  };
}

// Check if operator has a specific delegated permission
export function requirePermission(permissionKey: string) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) return next(new UnauthorizedError());

    // Admins bypass permission checks
    if (req.user.role === 'admin') return next();

    try {
      const perm = await prisma.operatorPermission.findFirst({
        where: {
          operatorId: req.user.sub,
          permissionKey,
          revokedAt: null,
        },
      });

      if (!perm) return next(new ForbiddenError(`Missing permission: ${permissionKey}`));
      next();
    } catch (err) {
      next(err);
    }
  };
}

// Check token not revoked (Redis blacklist check)
export async function checkTokenRevoked(req: Request, _res: Response, next: NextFunction): Promise<void> {
  if (!req.user) return next(new UnauthorizedError());
  try {
    const blacklisted = await redis.exists(`bl:${req.user.sessionId}`);
    if (blacklisted) return next(new UnauthorizedError('Session has been revoked'));
  } catch {
    // Redis unavailable — allow request to proceed (fail open)
  }
  next();
}
