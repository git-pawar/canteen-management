import { Router, Request, Response, NextFunction } from 'express';
import { verifyRazorpayWebhook, handlePaymentSuccess } from '../services/payment.service';
import { generateReceipts } from '../services/receipt.service';
import { logger } from '../utils/logger';

const router = Router();

// Webhook routes use raw body — mounted before express.json() in app.ts
router.use('/razorpay', (req, _res, next) => {
  let rawBody = '';
  req.on('data', (chunk: Buffer) => { rawBody += chunk.toString(); });
  req.on('end', () => {
    (req as any).rawBody = rawBody;
    next();
  });
});

// POST /api/v1/webhooks/razorpay
router.post('/razorpay', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signature = req.headers['x-razorpay-signature'] as string;
    const rawBody   = (req as any).rawBody as string;

    if (!signature || !rawBody) {
      return res.status(400).json({ error: 'Missing signature or body' });
    }

    const valid = await verifyRazorpayWebhook(rawBody, signature);
    if (!valid) {
      logger.warn('Razorpay webhook: invalid signature');
      return res.status(400).json({ error: 'Invalid signature' });
    }

    const event = JSON.parse(rawBody);
    logger.info(`Razorpay webhook: ${event.event}`);

    if (event.event === 'payment.captured') {
      const p = event.payload.payment.entity;
      const orderId = await handlePaymentSuccess({
        razorpay_order_id:  p.order_id,
        razorpay_payment_id: p.id,
        razorpay_signature: signature,
        method: p.method,
      });
      generateReceipts(orderId).catch((e) => logger.error('Receipt error', e));
    }

    res.json({ status: 'ok' });
  } catch (err) {
    next(err);
  }
});

export default router;
