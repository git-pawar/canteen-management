import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../lib/prisma';
import { auditLog } from '../services/audit.service';
import { p } from '../utils/params';

const router = Router();

// GET /api/v1/config — Admin only
router.get('/', authenticate, requireRole('admin'), async (_req, res, next) => {
  try {
    const configs = await prisma.systemConfig.findMany({ orderBy: { key: 'asc' } });
    res.json({ success: true, configs });
  } catch (err) { next(err); }
});

// PATCH /api/v1/config/:key — Admin only
router.patch('/:key', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { value } = z.object({ value: z.any() }).parse(req.body);
    const config = await prisma.systemConfig.upsert({
      where:  { key: p(req.params.key) },
      create: { key: p(req.params.key), value, updatedById: req.user!.sub },
      update: { value, updatedById: req.user!.sub, updatedAt: new Date() },
    });
    await auditLog({
      actorId: req.user!.sub, actorRole: req.user!.role,
      action: 'update', entityType: 'system_config',
      newValue: { key: p(req.params.key), value }, ipAddress: req.ip,
    });
    res.json({ success: true, config });
  } catch (err) { next(err); }
});

export default router;
