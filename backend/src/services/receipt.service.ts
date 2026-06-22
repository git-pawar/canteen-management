import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

type ReceiptType = 'customer_receipt' | 'kitchen_ticket';

// Generates receipt number: RCP-YYYYMMDD-00001 or KT-YYYYMMDD-00001
let localSeq = 0;
function nextReceiptNumber(type: ReceiptType): string {
  const prefix = type === 'customer_receipt' ? 'RCP' : 'KT';
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  localSeq++;
  return `${prefix}-${date}-${String(localSeq).padStart(5, '0')}`;
}

export interface ReceiptContentJSON {
  receiptNumber: string;
  receiptType: ReceiptType;
  orderNumber: number | bigint;
  orderId: string;
  date: string;
  stationName?: string;
  customerName: string;
  items: Array<{
    name: string;
    unit: string;
    qty: number;
    unitPrice: number;
    lineTotal: number;
    specialInstructions?: string;
  }>;
  subtotal: number;
  discountAmount?: number;
  cgstRate?: number;
  sgstRate?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  grandTotal: number;
  paymentMethod?: string;
  orderType?: string;
  canteenName: string;
  canteenAddress: string;
  gstin: string;
}

export async function generateReceipts(orderId: string, terminalId?: string): Promise<void> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: true, station: true, payments: { where: { paymentStatus: 'success' } } },
  });

  if (!order) {
    logger.error(`generateReceipts: order ${orderId} not found`);
    return;
  }

  const configs = await prisma.systemConfig.findMany({
    where: { key: { in: ['canteen.name', 'canteen.address', 'canteen.gstin'] } },
  });
  const cfg = Object.fromEntries(configs.map((c: { key: string; value: unknown }) => [c.key, c.value]));

  const baseContent = {
    orderId,
    orderNumber: Number(order.orderNumber),
    date: order.createdAt.toISOString(),
    stationName: order.station?.name,
    customerName: order.customerName ?? 'Guest',
    items: order.items.map((i: {
      itemName: string; quantity: number; unitPrice: unknown;
      lineTotal: unknown; specialInstructions: string | null; itemUnit?: string;
    }) => ({
      name:                i.itemName,
      unit:                i.itemUnit ?? '1 Portion',
      qty:                 i.quantity,
      unitPrice:           Number(i.unitPrice),
      lineTotal:           Number(i.lineTotal),
      specialInstructions: i.specialInstructions ?? undefined,
    })),
    subtotal:       Number(order.subtotal),
    discountAmount: Number(order.discountAmount),
    cgstRate:       Number(order.cgstRate),
    sgstRate:       Number(order.sgstRate),
    cgstAmount:     Number(order.cgstAmount),
    sgstAmount:     Number(order.sgstAmount),
    grandTotal:     Number(order.grandTotal),
    paymentMethod:  order.payments[0]?.paymentMethod ?? 'unknown',
    orderType:      order.orderType,
    canteenName:    (cfg['canteen.name'] as string)?.replace(/"/g, '') ?? 'Canteen',
    canteenAddress: (cfg['canteen.address'] as string)?.replace(/"/g, '') ?? '',
    gstin:          (cfg['canteen.gstin'] as string)?.replace(/"/g, '') ?? '',
  };

  for (const rtype of ['customer_receipt', 'kitchen_ticket'] as ReceiptType[]) {
    const receiptNumber = nextReceiptNumber(rtype);
    try {
      await prisma.receipt.create({
        data: {
          orderId,
          receiptType: rtype,
          receiptNumber,
          contentJson: { ...baseContent, receiptNumber, receiptType: rtype },
          printerStatus: 'pending',
          terminalId,
          printAttempts: 0,
        },
      });
    } catch (err) {
      logger.error(`Failed to create ${rtype} for order ${orderId}`, err);
    }
  }
}

export async function markReceiptPrinted(receiptId: string, error?: string): Promise<void> {
  await prisma.receipt.update({
    where: { id: receiptId },
    data: {
      printerStatus: error ? 'failed' : 'printed',
      printedAt: error ? undefined : new Date(),
      lastError: error ?? null,
      printAttempts: { increment: 1 },
    },
  });
}
