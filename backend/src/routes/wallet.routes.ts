import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../lib/prisma';
import { creditWallet } from '../services/wallet.service';
import { auditLog } from '../services/audit.service';
import { p } from '../utils/params';

const router = Router();

// GET /api/v1/wallet/me — employee
router.get('/me', authenticate, requireRole('employee'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const wallet = await prisma.wallet.findUnique({
      where: { employeeId: req.user!.sub },
      include: {
        transactions: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });
    res.json({ success: true, wallet });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/wallet/:employeeId — Admin only
router.get('/:employeeId', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page = '1', limit = '20' } = req.query as Record<string, string>;
    const wallet = await prisma.wallet.findUnique({
      where: { employeeId: p(req.params.employeeId) },
    });
    const transactions = await prisma.walletTransaction.findMany({
      where: { walletId: wallet?.id },
      orderBy: { createdAt: 'desc' },
      skip: (parseInt(page) - 1) * parseInt(limit),
      take: parseInt(limit),
    });
    res.json({ success: true, wallet, transactions });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/wallet/recharge — Admin only
router.post('/recharge', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { employeeId, amount, notes } = z.object({
      employeeId: z.string().uuid(),
      amount:     z.number().positive().max(100000),
      notes:      z.string().max(256).optional(),
    }).parse(req.body);

    const result = await creditWallet(
      employeeId,
      amount,
      'admin_recharge',
      undefined,
      undefined,
      req.user!.sub,
      notes,
    );

    await auditLog({
      actorId: req.user!.sub, actorRole: req.user!.role,
      action: 'update', entityType: 'wallets',
      newValue: { employeeId, amount, type: 'recharge' }, ipAddress: req.ip,
    });

    res.json({ success: true, newBalance: result.newBalance, transactionId: result.transactionId });
  } catch (err) {
    next(err);
  }
});

export default router;
