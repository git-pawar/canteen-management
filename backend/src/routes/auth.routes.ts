import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { login, refreshAccessToken, logout, verifyMfaToken } from '../services/auth.service';
import { authenticate } from '../middleware/authenticate';

const router = Router();

const loginLimiter = rateLimit({ windowMs: 15 * 60_000, max: 10 });

const LoginSchema = z.object({
  email:    z.string().email(),
  password: z.string().min(8).max(128),
  mfaToken: z.string().length(6).optional(),
});

const RefreshSchema = z.object({
  refreshToken: z.string().min(1),
});

// POST /api/v1/auth/login
router.post('/login', loginLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password, mfaToken } = LoginSchema.parse(req.body);
    const ip = req.ip ?? 'unknown';
    const deviceInfo = req.headers['user-agent'];

    const result = await login(email, password, ip, deviceInfo);

    // If admin and MFA enabled, require token
    if ((result.user as any).role === 'admin') {
      if (!mfaToken) {
        return res.status(202).json({
          success: true,
          requiresMfa: true,
          message: 'MFA token required',
          tempUserId: (result.user as any).id,
        });
      }
      const mfaValid = await verifyMfaToken((result.user as any).id, mfaToken);
      if (!mfaValid) {
        return res.status(401).json({ success: false, message: 'Invalid MFA token' });
      }
    }

    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/refresh
router.post('/refresh', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { refreshToken } = RefreshSchema.parse(req.body);
    const result = await refreshAccessToken(refreshToken, req.ip ?? 'unknown');
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/auth/logout
router.post('/logout', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await logout(req.user!.sessionId, req.user!.sub, req.ip ?? 'unknown');
    res.json({ success: true, message: 'Logged out' });
  } catch (err) {
    next(err);
  }
});

export default router;
