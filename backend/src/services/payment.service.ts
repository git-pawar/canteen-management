import Razorpay from 'razorpay';
import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import { AppError, NotFoundError } from '../utils/errors';
import { auditLog } from './audit.service';
import { refundToWallet } from './wallet.service';

const razorpay = new Razorpay({
  key_id:     process.env.RAZORPAY_KEY_ID!,
  key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

export async function createRazorpayOrder(orderId: string, amount: number, currency = 'INR') {
  const idempotencyKey = `rzp:${orderId}:${Date.now()}`;

  // Check for existing pending payment (idempotency)
  const existing = await prisma.payment.findFirst({
    where: { orderId, paymentStatus: { in: ['pending', 'processing'] } },
  });
  if (existing?.gatewayOrderId) {
    return { gatewayOrderId: existing.gatewayOrderId, paymentDbId: existing.id };
  }

  const rzpOrder = await (razorpay.orders as any).create({
    amount: Math.round(amount * 100), // Razorpay uses paise
    currency,
    receipt: orderId,
  });

  const payment = await prisma.payment.create({
    data: {
      orderId,
      paymentMethod: 'upi',  // will be updated on webhook
      paymentStatus: 'pending',
      amount,
      currency,
      gatewayName: 'razorpay',
      gatewayOrderId: rzpOrder.id,
      idempotencyKey,
    },
  });

  return { gatewayOrderId: rzpOrder.id, paymentDbId: payment.id };
}

export async function verifyRazorpayWebhook(
  rawBody: string,
  signature: string,
): Promise<boolean> {
  const expected = crypto
    .createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!)
    .update(rawBody)
    .digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}

export async function handlePaymentSuccess(payload: {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  method?: string;
}) {
  const payment = await prisma.payment.findUnique({
    where: { gatewayOrderId: payload.razorpay_order_id },
    include: { order: true },
  });

  if (!payment) throw new NotFoundError('Payment');

  // Verify signature
  const message = `${payload.razorpay_order_id}|${payload.razorpay_payment_id}`;
  const expectedSig = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
    .update(message)
    .digest('hex');

  if (!crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(payload.razorpay_signature))) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: { paymentStatus: 'failed', failureReason: 'Signature mismatch', failedAt: new Date() },
    });
    throw new AppError('Payment signature verification failed', 400, 'SIGNATURE_MISMATCH');
  }

  // Map Razorpay method to our enum
  const methodMap: Record<string, string> = {
    upi: 'upi', card: 'credit_card', netbanking: 'net_banking',
  };
  const paymentMethod = (methodMap[payload.method ?? ''] ?? 'upi') as any;

  await prisma.payment.update({
    where: { id: payment.id },
    data: {
      paymentStatus: 'success',
      paymentMethod,
      gatewayPaymentId: payload.razorpay_payment_id,
      gatewaySignature: payload.razorpay_signature,
      confirmedAt: new Date(),
    },
  });

  await prisma.order.update({
    where: { id: payment.orderId },
    data: { status: 'confirmed', confirmedAt: new Date() },
  });

  await auditLog({
    action: 'update',
    entityType: 'payments',
    entityId: payment.id,
    newValue: { status: 'success', method: paymentMethod },
  });

  return payment.orderId;
}

export async function initiateRefund(
  orderId: string,
  amount: number,
  reason: string,
  initiatedById: string,
) {
  const payment = await prisma.payment.findFirst({
    where: { orderId, paymentStatus: 'success' },
    include: { order: { include: { customer: true } } },
  });

  if (!payment) throw new NotFoundError('Successful payment for this order');

  if (amount > Number(payment.amount) - Number(payment.refundedAmount)) {
    throw new AppError('Refund amount exceeds refundable balance', 400, 'INVALID_REFUND_AMOUNT');
  }

  let gatewayRefundId: string | undefined;

  // Gateway refund for non-wallet payments
  if (payment.gatewayPaymentId && payment.gatewayName === 'razorpay') {
    const rzpRefund = await (razorpay.payments as any).refund(payment.gatewayPaymentId, {
      amount: Math.round(amount * 100),
      notes: { reason, orderId },
    });
    gatewayRefundId = rzpRefund.id;
  }

  // Wallet refund if paid by RFID wallet
  if (payment.paymentMethod === 'rfid_wallet' && payment.order.customerId) {
    await refundToWallet(payment.order.customerId, amount, orderId, initiatedById);
  }

  const refund = await prisma.refund.create({
    data: {
      paymentId: payment.id,
      orderId,
      amount,
      reason,
      gatewayRefundId,
      refundStatus: 'success',
      initiatedById,
      completedAt: new Date(),
    },
  });

  await prisma.payment.update({
    where: { id: payment.id },
    data: {
      refundedAmount: { increment: amount },
      paymentStatus: amount === Number(payment.amount) ? 'refunded' : 'partially_refunded',
    },
  });

  return refund;
}
