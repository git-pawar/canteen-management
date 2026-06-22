import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/authenticate';
import { prisma } from '../lib/prisma';
import { p } from '../utils/params';

const router = Router();

// GET /api/v1/receipts/order/:orderId — fetch receipts for an order
router.get('/order/:orderId', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const receipts = await prisma.receipt.findMany({
      where: { orderId: p(req.params.orderId) },
      orderBy: { createdAt: 'asc' },
    });
    res.json({ success: true, receipts });
  } catch (err) { next(err); }
});

// PATCH /api/v1/receipts/:id/printed — mark a receipt as printed
router.patch('/:id/printed', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const receipt = await prisma.receipt.update({
      where: { id: p(req.params.id) },
      data: {
        printerStatus: 'printed',
        printedAt:     new Date(),
        printAttempts: { increment: 1 },
        lastError:     null,
      },
    });
    res.json({ success: true, receipt });
  } catch (err) { next(err); }
});

// PATCH /api/v1/receipts/:id/failed — mark a receipt print as failed
router.patch('/:id/failed', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { error } = req.body;
    const receipt = await prisma.receipt.update({
      where: { id: p(req.params.id) },
      data: {
        printerStatus: 'failed',
        printAttempts: { increment: 1 },
        lastError:     error ?? 'Unknown error',
      },
    });
    res.json({ success: true, receipt });
  } catch (err) { next(err); }
});

export default router;
