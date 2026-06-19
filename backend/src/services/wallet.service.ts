import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { AppError, NotFoundError } from '../utils/errors';

type WalletTxSource =
  | 'admin_recharge'
  | 'payment_gateway'
  | 'order_deduction'
  | 'order_refund'
  | 'adjustment';

export interface WalletDebitResult {
  success: boolean;
  newBalance: number;
  transactionId: string;
}

export async function getOrCreateWallet(employeeId: string) {
  return prisma.wallet.upsert({
    where:  { employeeId },
    create: { employeeId, balance: 0, totalCredited: 0, totalDebited: 0 },
    update: {},
  });
}

export async function debitWallet(
  employeeId: string,
  amount: number,
  referenceId: string,
  referenceType: 'order',
  performedById?: string,
): Promise<WalletDebitResult> {
  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    // Lock the wallet row for update
    const wallet = await tx.$queryRaw<Array<{ id: string; balance: string }>>`
      SELECT id, balance FROM wallets WHERE employee_id = ${employeeId}::uuid FOR UPDATE
    `;

    if (!wallet.length) throw new NotFoundError('Wallet');

    const { id: walletId, balance: rawBalance } = wallet[0];
    const balance = parseFloat(rawBalance);

    if (balance < amount) {
      throw new AppError('Insufficient wallet balance', 402, 'INSUFFICIENT_BALANCE');
    }

    const newBalance = parseFloat((balance - amount).toFixed(2));

    await tx.wallet.update({
      where: { id: walletId },
      data: {
        balance: newBalance,
        totalDebited: { increment: amount },
      },
    });

    const txRecord = await tx.walletTransaction.create({
      data: {
        walletId,
        transactionType: 'debit',
        source: 'order_deduction',
        amount,
        balanceBefore: balance,
        balanceAfter: newBalance,
        referenceId,
        referenceType,
        performedById,
      },
    });

    return { success: true, newBalance, transactionId: txRecord.id };
  });
}

export async function creditWallet(
  employeeId: string,
  amount: number,
  source: WalletTxSource,
  referenceId?: string,
  referenceType?: string,
  performedById?: string,
  notes?: string,
): Promise<WalletDebitResult> {
  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const wallet = await tx.$queryRaw<Array<{ id: string; balance: string }>>`
      SELECT id, balance FROM wallets WHERE employee_id = ${employeeId}::uuid FOR UPDATE
    `;

    let walletId: string;
    let balance: number;

    if (!wallet.length) {
      const newWallet = await tx.wallet.create({ data: { employeeId } });
      walletId = newWallet.id;
      balance  = 0;
    } else {
      walletId = wallet[0].id;
      balance  = parseFloat(wallet[0].balance);
    }

    const newBalance = parseFloat((balance + amount).toFixed(2));

    await tx.wallet.update({
      where: { id: walletId },
      data: {
        balance: newBalance,
        totalCredited: { increment: amount },
      },
    });

    const txRecord = await tx.walletTransaction.create({
      data: {
        walletId,
        transactionType: 'credit',
        source,
        amount,
        balanceBefore: balance,
        balanceAfter:  newBalance,
        referenceId,
        referenceType,
        performedById,
        notes,
      },
    });

    return { success: true, newBalance, transactionId: txRecord.id };
  });
}

export async function refundToWallet(
  employeeId: string,
  amount: number,
  orderId: string,
  performedById: string,
): Promise<WalletDebitResult> {
  return creditWallet(
    employeeId,
    amount,
    'order_refund',
    orderId,
    'order',
    performedById,
    'Refund for cancelled/returned order',
  );
}
