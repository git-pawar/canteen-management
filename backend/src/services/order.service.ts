import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AppError, NotFoundError } from '../utils/errors';
import { debitWallet } from './wallet.service';
import { auditLog } from './audit.service';
import { generateReceipts } from './receipt.service';

type OrderStatus   = 'pending' | 'confirmed' | 'preparing' | 'ready' | 'completed' | 'cancelled' | 'refunded';
type OrderType     = 'dine_in' | 'takeaway';
type PaymentMethod = 'rfid_wallet' | 'upi' | 'credit_card' | 'debit_card' | 'net_banking' | 'cash';

export interface CartItem {
  itemId: string;
  quantity: number;
  specialInstructions?: string;
}

export interface CreateOrderInput {
  customerId?: string;
  customerName?: string;
  rfidCardId?: string;
  orderType: OrderType;
  stationId?: string;
  items: CartItem[];
  discountCode?: string;
  specialInstructions?: string;
  paymentMethod: PaymentMethod;
  terminalId?: string;
}

interface RawMenuItem {
  id:                  string;
  name:                string;
  sku:                 string | null;
  unit:                string;
  currentPrice:        Prisma.Decimal;
  status:              string;
  preparationTimeMins: number;
}

export async function createOrder(input: CreateOrderInput, actorId?: string) {
  // 1. Fetch and validate menu items
  const itemIds = input.items.map((i) => i.itemId);
  const menuItems = await prisma.menuItem.findMany({
    where: { id: { in: itemIds } },
    select: { id: true, name: true, sku: true, unit: true, currentPrice: true, status: true, preparationTimeMins: true },
  }) as RawMenuItem[];

  if (menuItems.length !== itemIds.length) {
    throw new AppError('One or more menu items not found', 400, 'INVALID_ITEMS');
  }

  const unavailable = menuItems.filter((m) => m.status !== 'available');
  if (unavailable.length) {
    throw new AppError(
      `Items not available: ${unavailable.map((i) => i.name).join(', ')}`,
      400,
      'ITEMS_UNAVAILABLE',
    );
  }

  // 2. Fetch tax config
  const config = await prisma.systemConfig.findMany({
    where: { key: { in: ['tax.cgst_rate', 'tax.sgst_rate'] } },
  });
  const cgstRate = parseFloat(String((config.find((c) => c.key === 'tax.cgst_rate')?.value) ?? '9'));
  const sgstRate = parseFloat(String((config.find((c) => c.key === 'tax.sgst_rate')?.value) ?? '9'));

  const itemMap = new Map(menuItems.map((m) => [m.id, m]));
  let subtotal = 0;

  const orderItemsData = input.items.map((ci) => {
    const m = itemMap.get(ci.itemId)!;
    const unitPrice = Number(m.currentPrice);
    const lineTotal = parseFloat((unitPrice * ci.quantity).toFixed(2));
    subtotal += lineTotal;
    return {
      itemId:   ci.itemId,
      itemName: m.name,
      itemUnit: m.unit ?? '1 Portion',   // snapshot unit at order time
      itemSku:  m.sku ?? undefined,
      unitPrice,
      quantity: ci.quantity,
      lineTotal,
      specialInstructions: ci.specialInstructions,
    };
  });

  subtotal = parseFloat(subtotal.toFixed(2));

  // 3. Apply discount
  let discountAmount = 0;
  let discountId: string | undefined;

  if (input.discountCode) {
    const discount = await prisma.discount.findFirst({
      where: {
        code:     input.discountCode,
        isActive: true,
        validFrom: { lte: new Date() },
        OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }],
      },
    });

    if (discount && subtotal >= Number(discount.minOrderValue)) {
      if (discount.discountType === 'percentage') {
        discountAmount = (subtotal * Number(discount.value)) / 100;
        if (discount.maxDiscount) {
          discountAmount = Math.min(discountAmount, Number(discount.maxDiscount));
        }
      } else {
        discountAmount = Number(discount.value);
      }
      discountAmount = parseFloat(Math.min(discountAmount, subtotal).toFixed(2));
      discountId     = discount.id;
    }
  }

  const taxableAmount = subtotal - discountAmount;
  const cgstAmount    = parseFloat(((taxableAmount * cgstRate) / 100).toFixed(2));
  const sgstAmount    = parseFloat(((taxableAmount * sgstRate) / 100).toFixed(2));
  const totalTax      = parseFloat((cgstAmount + sgstAmount).toFixed(2));
  const grandTotal    = parseFloat((taxableAmount + totalTax).toFixed(2));

  // 4. Create order in a transaction
  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const seq = await tx.$queryRaw<[{ nextval: bigint }]>`SELECT nextval('order_number_seq')`;
    const orderNumber = seq[0].nextval;

    const order = await tx.order.create({
      data: {
        orderNumber,
        customerId:   input.customerId,
        customerName: input.customerName ?? 'Guest',
        rfidCardId:   input.rfidCardId,
        orderType:    input.orderType,
        stationId:    input.stationId,
        subtotal,
        discountAmount,
        discountId,
        cgstRate,
        sgstRate,
        cgstAmount,
        sgstAmount,
        totalTax,
        grandTotal,
        specialInstructions: input.specialInstructions,
        terminalId:          input.terminalId,
        status:              'confirmed',
        confirmedAt:         new Date(),
        estimatedReadyAt:    new Date(Date.now() + maxPrepTime(menuItems) * 60_000),
        items: { create: orderItemsData },
      },
      include: { items: true },
    });

    // Create payment record
    const idempotencyKey = `${order.id}:${input.paymentMethod}:${Date.now()}`;
    await tx.payment.create({
      data: {
        orderId:         order.id,
        paymentMethod:   input.paymentMethod,
        paymentStatus:   input.paymentMethod === 'rfid_wallet' ? 'success' : 'pending',
        amount:          grandTotal,
        gatewayName:     input.paymentMethod === 'rfid_wallet' ? 'wallet' : undefined,
        idempotencyKey,
        confirmedAt:     input.paymentMethod === 'rfid_wallet' ? new Date() : undefined,
      },
    });

    await tx.orderStatusHistory.create({
      data: { orderId: order.id, newStatus: 'confirmed', changedById: actorId },
    });

    return order;
  });
}

export async function updateOrderStatus(
  orderId: string,
  newStatus: OrderStatus,
  actorId: string,
  notes?: string,
) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw new NotFoundError('Order');

  const validTransitions: Record<OrderStatus, OrderStatus[]> = {
    pending:   ['confirmed', 'cancelled'],
    confirmed: ['preparing', 'cancelled'],
    preparing: ['ready',     'cancelled'],
    ready:     ['completed'],
    completed: [],
    cancelled: [],
    refunded:  [],
  };

  if (!validTransitions[order.status as OrderStatus].includes(newStatus)) {
    throw new AppError(
      `Cannot transition from ${order.status} to ${newStatus}`,
      400,
      'INVALID_TRANSITION',
    );
  }

  const statusTimestamps: Record<string, Date> = {};
  if (newStatus === 'preparing') statusTimestamps.preparingAt = new Date();
  if (newStatus === 'ready')     statusTimestamps.readyAt     = new Date();
  if (newStatus === 'completed') statusTimestamps.completedAt = new Date();
  if (newStatus === 'cancelled') statusTimestamps.cancelledAt = new Date();

  const updated = await prisma.order.update({
    where: { id: orderId },
    data:  { status: newStatus, ...statusTimestamps },
  });

  await prisma.orderStatusHistory.create({
    data: { orderId, oldStatus: order.status as OrderStatus, newStatus, changedById: actorId, notes },
  });

  await auditLog({
    actorId,
    action:     'update',
    entityType: 'orders',
    entityId:   orderId,
    oldValue:   { status: order.status },
    newValue:   { status: newStatus },
  });

  return updated;
}

function maxPrepTime(items: RawMenuItem[]): number {
  return items.reduce((max, i) => Math.max(max, i.preparationTimeMins), 10);
}
