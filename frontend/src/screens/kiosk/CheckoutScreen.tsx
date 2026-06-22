import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { clearCart, selectCartSubtotal } from '../../store/slices/cartSlice';
import { touchSession } from '../../store/slices/sessionSlice';
import { api } from '../../lib/api';
import { usePrint } from '../../hooks/usePrint';
import toast from 'react-hot-toast';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';

const GST_RATE = 0.18; // 9% CGST + 9% SGST

type PaymentMethod = 'rfid_wallet' | 'upi' | 'credit_card' | 'debit_card';

export default function CheckoutScreen() {
  const navigate  = useNavigate();
  const dispatch  = useAppDispatch();
  const session   = useAppSelector((s) => s.session);
  const { items, orderType, discountCode, specialInstructions } = useAppSelector((s) => s.cart);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    session.isActive ? 'rfid_wallet' : 'upi',
  );
  const [loading, setLoading] = useState(false);
  const { printReceipt } = usePrint();

  const subtotal      = selectCartSubtotal(items);
  const gstAmount     = parseFloat((subtotal * GST_RATE).toFixed(2));
  const grandTotal    = parseFloat((subtotal + gstAmount).toFixed(2));
  const canAfford     = !session.isActive || session.walletBalance >= grandTotal;

  async function handleConfirmOrder() {
    if (!items.length) return;
    dispatch(touchSession());
    setLoading(true);

    try {
      const orderPayload = {
        customerId:          session.employeeId ?? undefined,
        customerName:        session.employeeName ?? 'Guest',
        orderType,
        items: items.map((i) => ({
          itemId:    i.itemId,
          quantity:  i.quantity,
          specialInstructions: i.specialInstructions,
        })),
        discountCode:        discountCode || undefined,
        specialInstructions: specialInstructions || undefined,
        paymentMethod,
        terminalId:          (window as any).electronAPI?.terminalId ?? 'KIOSK-001',
      };

      const { data } = await api.post('/orders', orderPayload);

      if (paymentMethod !== 'rfid_wallet') {
        // Initiate gateway payment
        const gwRes = await api.post('/payments/gateway-order', { orderId: data.order.id });
        if ((window as any).electronAPI?.openPayment) {
          await (window as any).electronAPI.openPayment(gwRes.data.gatewayOrderId, grandTotal);
        }
      }

      // Print KOT immediately to kitchen printer (non-blocking)
      // Give backend ~800ms to generate the receipt record
      setTimeout(() => {
        printReceipt(data.order.id, 'kitchen_ticket', true).catch(() => {});
      }, 800);

      dispatch(clearCart());
      navigate('/success', { state: { order: data.order } });
    } catch (err: any) {
      const msg = err.response?.data?.message ?? 'Order failed. Please try again.';
      toast.error(msg, { duration: 4000 });
    } finally {
      setLoading(false);
    }
  }

  const paymentOptions: { id: PaymentMethod; label: string; icon: string }[] = [
    ...(session.isActive ? [{ id: 'rfid_wallet' as PaymentMethod, label: 'RFID Wallet', icon: '💳' }] : []),
    { id: 'upi',         label: 'UPI / QR Code', icon: '📱' },
    { id: 'credit_card', label: 'Credit Card',   icon: '💳' },
    { id: 'debit_card',  label: 'Debit Card',    icon: '💳' },
  ];

  return (
    <div className="kiosk-root flex flex-col min-h-screen bg-gray-50 dark:bg-gray-900" onPointerDown={() => dispatch(touchSession())}>

      {/* Header */}
      <header className="bg-white dark:bg-gray-800 shadow-sm px-4 py-4 flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-700 min-h-[48px] min-w-[48px]" aria-label="Go back">
          <ArrowLeftIcon className="w-6 h-6" />
        </button>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Order Review</h1>
      </header>

      <main className="flex-1 overflow-y-auto p-4 space-y-4">

        {/* Order items */}
        <section className="card space-y-3" aria-label="Order items">
          {items.map((item) => (
            <div key={item.itemId} className="flex justify-between items-center py-2 border-b border-gray-100 dark:border-gray-700 last:border-0">
              <div>
                <p className="font-semibold text-lg text-gray-900 dark:text-white">{item.itemName}</p>
                <p className="text-gray-400 text-sm">{item.unit} &nbsp;×&nbsp; {item.quantity}</p>
              </div>
              <p className="font-bold text-xl text-gray-900 dark:text-white">
                ₹{(Number(item.unitPrice) * item.quantity).toFixed(2)}
              </p>
            </div>
          ))}
        </section>

        {/* Price breakdown */}
        <section className="card space-y-2 text-lg" aria-label="Price breakdown">
          <div className="flex justify-between text-gray-600">
            <span>Subtotal</span>
            <span>₹{subtotal.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-gray-600">
            <span>GST (18%)</span>
            <span>₹{gstAmount.toFixed(2)}</span>
          </div>
          <div className="flex justify-between font-bold text-2xl border-t border-gray-200 pt-2 text-gray-900 dark:text-white">
            <span>Total</span>
            <span>₹{grandTotal.toFixed(2)}</span>
          </div>
          {session.isActive && (
            <div className={`flex justify-between text-base ${canAfford ? 'text-green-600' : 'text-red-600'}`}>
              <span>Wallet balance after payment</span>
              <span>₹{(session.walletBalance - grandTotal).toFixed(2)}</span>
            </div>
          )}
        </section>

        {/* Payment method selection */}
        <section className="card" aria-label="Payment method">
          <h2 className="font-semibold text-xl mb-3 text-gray-700 dark:text-gray-200">Payment Method</h2>
          <div className="grid grid-cols-2 gap-3">
            {paymentOptions.map((opt) => (
              <button
                key={opt.id}
                onClick={() => setPaymentMethod(opt.id)}
                className={`p-4 rounded-xl border-2 text-left transition-all min-h-[64px] ${
                  paymentMethod === opt.id
                    ? 'border-brand-500 bg-brand-50 dark:bg-brand-900/30'
                    : 'border-gray-200 bg-white dark:bg-gray-700 dark:border-gray-600'
                }`}
                aria-pressed={paymentMethod === opt.id}
                aria-label={`Select ${opt.label} payment`}
              >
                <span className="text-2xl mr-2" aria-hidden="true">{opt.icon}</span>
                <span className="font-semibold text-base">{opt.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Insufficient balance warning */}
        {paymentMethod === 'rfid_wallet' && !canAfford && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-red-700" role="alert">
            <p className="font-semibold text-lg">Insufficient wallet balance</p>
            <p className="text-base">You need ₹{(grandTotal - session.walletBalance).toFixed(2)} more. Please top up or choose another payment method.</p>
          </div>
        )}
      </main>

      {/* CTA */}
      <footer className="p-4 bg-white dark:bg-gray-800 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]">
        <button
          onClick={handleConfirmOrder}
          disabled={loading || (paymentMethod === 'rfid_wallet' && !canAfford)}
          className="btn-primary w-full"
          aria-label={`Confirm order for ₹${grandTotal.toFixed(2)}`}
        >
          {loading ? (
            <span className="flex items-center gap-2">
              <span className="w-5 h-5 border-2 border-white/40 border-t-white rounded-full animate-spin" aria-hidden="true" />
              Processing…
            </span>
          ) : (
            `Confirm & Pay ₹${grandTotal.toFixed(2)}`
          )}
        </button>
      </footer>
    </div>
  );
}
