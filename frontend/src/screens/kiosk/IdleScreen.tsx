import React, { useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAppDispatch } from '../../store/hooks';
import { startSession } from '../../store/slices/sessionSlice';
import { clearCart } from '../../store/slices/cartSlice';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';

/**
 * IdleScreen — RFID kiosk entry point.
 * Shows animated NFC tap prompt. Listens for RFID scan events
 * dispatched from Electron's main process via window.electronAPI.
 */
export default function IdleScreen() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const handleCardScan = useCallback(async (rawUid: string) => {
    const terminalId = (window as any).electronAPI?.terminalId ?? 'KIOSK-001';
    try {
      const { data } = await api.post('/rfid/scan', { rawUid, terminalId });

      if (data.result === 'success') {
        dispatch(startSession({
          employeeId:   data.employeeId,
          employeeName: data.employeeName,
          photoUrl:     data.photoUrl,
          walletBalance: data.walletBalance,
        }));
        dispatch(clearCart());
        navigate('/welcome');
      } else if (data.result === 'blocked') {
        toast.error(`Card blocked: ${data.reason}`, { duration: 4000 });
      } else if (data.result === 'rate_limited') {
        toast.error(data.reason, { duration: 4000 });
      } else {
        toast.error(data.reason ?? 'Card not recognised', { duration: 3000 });
      }
    } catch {
      toast.error('Could not verify card. Please try again.');
    }
  }, [dispatch, navigate]);

  useEffect(() => {
    // Listen for RFID scan from Electron IPC
    const handler = (_event: Event) => {
      const uid = (event as CustomEvent<string>).detail;
      handleCardScan(uid);
    };
    window.addEventListener('rfid-scan', handler as EventListener);
    return () => window.removeEventListener('rfid-scan', handler as EventListener);
  }, [handleCardScan]);

  return (
    <div className="kiosk-root flex flex-col items-center justify-between min-h-screen bg-gradient-to-b from-brand-600 to-brand-900 text-white px-8 py-16">

      {/* Header */}
      <div className="text-center">
        <h1 className="text-4xl font-bold tracking-tight">Company Canteen</h1>
        <p className="text-brand-100 mt-2 text-xl">Fresh food, every day</p>
      </div>

      {/* NFC Animation */}
      <div className="flex flex-col items-center gap-8">
        <div className="relative w-48 h-48 flex items-center justify-center">
          {/* Pulsing rings */}
          {[1, 2, 3].map((i) => (
            <motion.div
              key={i}
              className="absolute rounded-full border-2 border-white/40"
              initial={{ scale: 0.5, opacity: 0.8 }}
              animate={{ scale: 2.5, opacity: 0 }}
              transition={{ duration: 2, delay: i * 0.6, repeat: Infinity, ease: 'easeOut' }}
              style={{ width: 80, height: 80 }}
            />
          ))}
          {/* NFC Icon */}
          <div className="relative z-10 w-24 h-24 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-sm">
            <svg className="w-12 h-12 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.288 15.038a5.25 5.25 0 017.424 0M5.106 11.856c3.807-3.808 9.98-3.808 13.788 0M1.924 8.674c5.565-5.565 14.587-5.565 20.152 0M12.53 18.22l-.53.53-.53-.53a.75.75 0 011.06 0z" />
            </svg>
          </div>
        </div>

        <div className="text-center space-y-2">
          <p className="text-3xl font-semibold">Tap your card to order</p>
          <p className="text-brand-200 text-xl">Hold your RFID badge near the reader</p>
        </div>
      </div>

      {/* Guest mode */}
      <div className="flex flex-col items-center gap-4">
        <button
          onClick={() => navigate('/guest')}
          className="btn-secondary bg-white/10 border border-white/30 text-white hover:bg-white/20 px-10"
          aria-label="Continue as guest without RFID card"
        >
          Order as Guest
        </button>
        <p className="text-brand-200 text-sm">Pay by UPI or Card</p>
      </div>
    </div>
  );
}
