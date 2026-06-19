import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate, requireRole, requirePermission } from '../middleware/authenticate';
import { createOrder, updateOrderStatus } from '../services/order.service';
import { generateReceipts } from '../services/receipt.service';
import { prisma } from '../lib/prisma';
import { debitWallet } from '../services/wallet.service';
import { p } from '../utils/params';

const router = Router();

const CartItemSchema = z.object({
  itemId: z.string().uuid(),
  quantity: z.number().int().min(1).max(50),
  specialInstructions: z.string().max(256).optional(),
});

const CreateOrderSchema = z.object({
  customerId:          z.string().uuid().optional(),
  customerName:        z.string().max(128).optional(),
  rfidCardId:          z.string().uuid().optional(),
  orderType:           z.enum(['dine_in', 'takeaway']),
  stationId:           z.string().uuid().optional(),
  items:               z.array(CartItemSchema).min(1).max(30),
  discountCode:        z.string().max(32).optional(),
  specialInstructions: z.string().max(500).optional(),
  paymentMethod:       z.enum(['rfid_wallet', 'upi', 'credit_card', 'debit_card', 'net_banking', 'cash']),
  terminalId:          z.string().max(64).optional(),
});

const StatusSchema = z.object({
  status: z.enum(['confirmed', 'preparing', 'ready', 'completed', 'cancelled']),
  notes:  z.string().max(256).optional(),
});

// POST /api/v1/orders — create order (employee self-service or kiosk guest)
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = CreateOrderSchema.parse(req.body);
    const actorId = req.user?.sub;

    // If RFID wallet payment, debit wallet first
    if (input.paymentMethod === 'rfid_wallet' && !input.customerId) {
      return res.status(400).json({ success: false, message: 'customerId required for RFID wallet payment' });
    }

    const order = await createOrder(input, actorId);

    // Wallet debit happens here for rfid_wallet orders
    if (input.paymentMethod === 'rfid_wallet' && input.customerId) {
      await debitWallet(
        input.customerId,
        Number(order.grandTotal),
        order.id,
        'order',
        actorId,
      );
    }

    // Generate receipts async (do not block response)
    generateReceipts(order.id, input.terminalId).catch((e) =>
      console.error('Receipt generation failed', e),
    );

    res.status(201).json({ success: true, order });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/orders — list orders (admin/operator)
router.get('/', authenticate, requireRole('admin', 'operator'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page = '1', limit = '20', status, stationId } = req.query as Record<string, string>;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where: any = {};
    if (status) where.status = status;
    if (stationId) where.stationId = stationId;

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: { items: true, payments: { select: { paymentMethod: true, paymentStatus: true, amount: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take: parseInt(limit),
      }),
      prisma.order.count({ where }),
    ]);

    res.json({ success: true, orders, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/orders/my — employee's own orders
router.get('/my', authenticate, requireRole('employee'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page = '1', limit = '10' } = req.query as Record<string, string>;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const orders = await prisma.order.findMany({
      where: { customerId: req.user!.sub },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
      skip,
      take: parseInt(limit),
    });

    res.json({ success: true, orders });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/orders/:id
router.get('/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: p(req.params.id) },
      include: { items: true, payments: true, receipts: true, statusHistory: true },
    });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    res.json({ success: true, order });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/orders/:id/status
router.patch('/:id/status', authenticate, requirePermission('order.update'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { status, notes } = StatusSchema.parse(req.body);
    const result = await updateOrderStatus(req.params.id as string, status as any, req.user!.sub, notes);
    res.json({ success: true, order: result });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/orders/:id/cancel
router.post('/:id/cancel', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { reason } = z.object({ reason: z.string().max(256).optional() }).parse(req.body);
    const order = await updateOrderStatus(req.params.id as string, 'cancelled', req.user!.sub, reason);
    res.json({ success: true, order });
  } catch (err) {
    next(err);
  }
});

export default router;
