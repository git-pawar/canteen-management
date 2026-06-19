import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/authenticate';
import { createRazorpayOrder, initiateRefund } from '../services/payment.service';
import { prisma } from '../lib/prisma';

const router = Router();

// POST /api/v1/payments/gateway-order — initiate gateway payment
router.post('/gateway-order', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { orderId } = z.object({ orderId: z.string().uuid() }).parse(req.body);

    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    const result = await createRazorpayOrder(orderId, Number(order.grandTotal));
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/payments/:paymentId/refund — Admin only
router.post('/:paymentId/refund', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { amount, reason, orderId } = z.object({
      amount:  z.number().positive(),
      reason:  z.string().max(256),
      orderId: z.string().uuid(),
    }).parse(req.body);

    const refund = await initiateRefund(orderId, amount, reason, req.user!.sub);
    res.json({ success: true, refund });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/payments — Admin only
router.get('/', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page = '1', limit = '20', status, method } = req.query as Record<string, string>;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where: any = {};
    if (status) where.paymentStatus = status;
    if (method) where.paymentMethod = method;

    const [payments, total] = await Promise.all([
      prisma.payment.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: parseInt(limit) }),
      prisma.payment.count({ where }),
    ]);

    res.json({ success: true, payments, total });
  } catch (err) {
    next(err);
  }
});

export default router;
