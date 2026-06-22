import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { processCardScan, hashCardUid } from '../services/rfid.service';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../lib/prisma';
import { auditLog } from '../services/audit.service';
import { p } from '../utils/params';

const router = Router();

const isProd = process.env.NODE_ENV === 'production';

// Stricter rate limit for scan endpoint — skip entirely in dev
const scanLimiter = rateLimit({
  windowMs: 60_000,
  max:      isProd ? 60 : 10_000,
  skip:     () => !isProd,
});

const ScanSchema = z.object({
  rawUid:    z.string().min(4).max(64),
  terminalId: z.string().min(1),
});

const IssueCardSchema = z.object({
  rawUid:     z.string().min(4).max(64),
  employeeId: z.string().uuid(),
  expiresAt:  z.string().datetime().optional(),
  notes:      z.string().max(256).optional(),
});

// POST /api/v1/rfid/scan — kiosk calls this on card tap
router.post('/scan', scanLimiter, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rawUid, terminalId } = ScanSchema.parse(req.body);
    const result = await processCardScan(rawUid, terminalId, req.ip);
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/rfid/issue — Admin only
router.post('/issue', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { rawUid, employeeId, expiresAt, notes } = IssueCardSchema.parse(req.body);
    const cardUidHash = hashCardUid(rawUid);

    const card = await prisma.rfidCard.create({
      data: {
        cardUidHash,
        employeeId,
        issuedById: req.user!.sub,
        expiresAt: expiresAt ? new Date(expiresAt) : undefined,
        notes,
      },
    });

    await auditLog({
      actorId: req.user!.sub,
      actorRole: req.user!.role,
      action: 'create',
      entityType: 'rfid_cards',
      entityId: card.id,
      newValue: { employeeId, expiresAt },
      ipAddress: req.ip,
    });

    res.status(201).json({ success: true, cardId: card.id });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/rfid/:id/status — Admin only
router.patch('/:id/status', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { status, reason } = z.object({
      status: z.enum(['active', 'inactive', 'blocked', 'expired', 'lost']),
      reason: z.string().optional(),
    }).parse(req.body);

    const card = await prisma.rfidCard.update({
      where: { id: p(req.params.id) },
      data: {
        status: status as any,
        deactivatedAt: status !== 'active' ? new Date() : null,
        deactivatedById: status !== 'active' ? req.user!.sub : null,
        deactivationReason: reason,
      },
    });

    await auditLog({
      actorId: req.user!.sub, actorRole: req.user!.role,
      action: 'update', entityType: 'rfid_cards', entityId: card.id,
      newValue: { status, reason }, ipAddress: req.ip,
    });

    res.json({ success: true, card });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/rfid/employee/:employeeId — Admin only
router.get('/employee/:employeeId', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const cards = await prisma.rfidCard.findMany({
      where: { employeeId: p(req.params.employeeId) },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true, issuedAt: true, expiresAt: true, lastUsedAt: true, notes: true },
    });
    res.json({ success: true, cards });
  } catch (err) {
    next(err);
  }
});

export default router;
