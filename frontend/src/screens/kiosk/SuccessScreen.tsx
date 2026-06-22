import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircleIcon, PrinterIcon } from '@heroicons/react/24/solid';
import { useAppDispatch } from '../../store/hooks';
import { endSession } from '../../store/slices/sessionSlice';
import { usePrint } from '../../hooks/usePrint';

const AUTO_RETURN_SECS = 30;

type PrintStatus = 'printing' | 'done' | 'failed' | 'idle';

export default function SuccessScreen() {
  const navigate  = useNavigate();
  const location  = useLocation();
  const dispatch  = useAppDispatch();
  const { printReceipt } = usePrint();

  const order     = location.state?.order;
  const [countdown,    setCountdown]    = useState(AUTO_RETURN_SECS);
  const [printStatus,  setPrintStatus]  = useState<PrintStatus>('idle');

  // ── Auto-print customer receipt on mount ──────────────────
  useEffect(() => {
    if (!order?.id) return;

    async function autoPrint() {
      setPrintStatus('printing');
      // Small delay to let the backend finish receipt generation
      await new Promise((r) => setTimeout(r, 800));
      const result = await printReceipt(order.id, 'customer_receipt', true);
      setPrintStatus(result.success ? 'done' : 'failed');
    }

    autoPrint();
  }, [order?.id]); // eslint-disable-line

  // ── Countdown auto-return ─────────────────────────────────
  useEffect(() => {
    const interval = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(interval);
          dispatch(endSession());
          navigate('/', { replace: true });
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [dispatch, navigate]);

  async function handleReprint() {
    if (!order?.id) return;
    setPrintStatus('printing');
    const result = await printReceipt(order.id, 'customer_receipt');
    setPrintStatus(result.success ? 'done' : 'failed');
  }

  const printLabel = {
    idle:     '',
    printing: '🖨️  Printing receipt…',
    done:     '✅ Receipt printed',
    failed:   '❌ Printer error — tap to retry',
  }[printStatus];

  return (
    <div className="kiosk-root flex flex-col items-center justify-center min-h-screen bg-green-50 dark:bg-gray-900 px-8 text-center gap-8">

      {/* Success icon */}
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 200, damping: 15 }}
      >
        <CheckCircleIcon className="w-32 h-32 text-green-500" aria-hidden="true" />
      </motion.div>

      {/* Order details */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="space-y-3"
      >
        <h1 className="text-4xl font-bold text-green-800 dark:text-green-400">Order Placed!</h1>
        {order && (
          <>
            <p className="text-3xl font-semibold text-gray-800 dark:text-gray-100">
              Order #{String(order.orderNumber)}
            </p>
            <p className="text-xl text-gray-600 dark:text-gray-300">
              Estimated ready in ~{order.estimatedReadyAt
                ? Math.max(1, Math.ceil((new Date(order.estimatedReadyAt).getTime() - Date.now()) / 60_000))
                : 10} minutes
            </p>
          </>
        )}

        {/* Print status */}
        <button
          onClick={printStatus === 'failed' ? handleReprint : undefined}
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-base font-medium transition-colors ${
            printStatus === 'printing' ? 'bg-blue-100 text-blue-700' :
            printStatus === 'done'     ? 'bg-green-100 text-green-700' :
            printStatus === 'failed'   ? 'bg-red-100 text-red-700 cursor-pointer hover:bg-red-200' :
            'bg-gray-100 text-gray-500'
          }`}
          aria-live="polite"
        >
          <PrinterIcon className={`w-5 h-5 ${printStatus === 'printing' ? 'animate-pulse' : ''}`} aria-hidden="true" />
          {printStatus === 'printing' ? 'Printing receipt…' :
           printStatus === 'done'     ? 'Receipt printed' :
           printStatus === 'failed'   ? 'Printer error — tap to retry' :
           'Preparing receipt…'}
        </button>
      </motion.div>

      {/* Countdown */}
      <div className="flex flex-col items-center gap-4">
        <div
          className="w-20 h-20 rounded-full border-4 border-green-300 flex items-center justify-center text-3xl font-bold text-green-700"
          aria-live="polite"
          aria-label={`Returning to home screen in ${countdown} seconds`}
        >
          {countdown}
        </div>
        <p className="text-gray-500">Returning to home in {countdown}s</p>

        <button
          onClick={() => { dispatch(endSession()); navigate('/', { replace: true }); }}
          className="btn-primary bg-green-600 hover:bg-green-700 px-10"
          aria-label="Return to home screen now"
        >
          Done
        </button>
      </div>
    </div>
  );
}
