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
 *
 * RFID scan sources (in priority order):
 *   1. Electron IPC  — window.electronAPI.onRfidScan(cb)  [production kiosk]
 *   2. CustomEvent   — window.dispatchEvent(new CustomEvent('rfid-scan', { detail: uid }))
 *      Used for: browser dev mode, test button below, automated tests
 */
export default function IdleScreen() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const isDev = import.meta.env.DEV;

  // ── Core scan handler ──────────────────────────────────────
  const handleCardScan = useCallback(async (rawUid: string) => {
    if (!rawUid?.trim()) return;
    const terminalId = (window as any).electronAPI?.terminalId ?? 'KIOSK-001';

    try {
      const { data } = await api.post('/rfid/scan', { rawUid: rawUid.trim(), terminalId });

      if (data.result === 'success') {
        dispatch(startSession({
          employeeId:    data.employeeId,
          employeeName:  data.employeeName,
          photoUrl:      data.photoUrl,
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
    // ── Source 1: Electron IPC (production kiosk) ────────────
    // preload.js exposes window.electronAPI.onRfidScan(cb)
    // It bridges ipcRenderer 'rfid-scan' events from main.js
    let electronCleanup: (() => void) | undefined;
    if ((window as any).electronAPI?.onRfidScan) {
      electronCleanup = (window as any).electronAPI.onRfidScan((uid: string) => {
        handleCardScan(uid);
      });
    }

    // ── Source 2: CustomEvent (browser dev / simulation) ─────
    // Triggered by: test button below, DevTools console, automated tests
    // Usage: window.dispatchEvent(new CustomEvent('rfid-scan', { detail: 'SOMEUID123' }))
    const customEventHandler = (e: Event) => {
      const uid = (e as CustomEvent<string>).detail;
      handleCardScan(uid);
    };
    window.addEventListener('rfid-scan', customEventHandler);

    return () => {
      if (electronCleanup) electronCleanup();
      window.removeEventListener('rfid-scan', customEventHandler);
    };
  }, [handleCardScan]);

  // ── Dev-mode test helper ──────────────────────────────────
  async function handleDevTest() {
    // Issue a test card linked to admin if none exists, then scan it
    try {
      // First get admin user id
      const loginRes = await api.post('/auth/login', {
        email: 'admin@canteen.local',
        password: 'Admin@1234',
      });
      const adminToken = loginRes.data.accessToken;
      const adminId    = loginRes.data.user.id;

      // Issue a test card
      const TEST_UID = 'DEV-TEST-CARD-001';
      await api.post('/rfid/issue',
        { rawUid: TEST_UID, employeeId: adminId },
        { headers: { Authorization: `Bearer ${adminToken}` } },
      ).catch(() => { /* card may already exist — that's fine */ });

      // Simulate the card tap
      window.dispatchEvent(new CustomEvent('rfid-scan', { detail: TEST_UID }));
    } catch (err: any) {
      // Fallback: just simulate a raw scan so you can see the error flow
      toast('Simulating card scan with test UID…', { icon: '🪪' });
      window.dispatchEvent(new CustomEvent('rfid-scan', { detail: 'DEV-TEST-CARD-001' }));
    }
  }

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

      {/* Actions */}
      <div className="flex flex-col items-center gap-4 w-full max-w-sm">
        <button
          onClick={() => navigate('/guest')}
          className="btn-secondary w-full bg-white/10 border border-white/30 text-white hover:bg-white/20"
          aria-label="Continue as guest without RFID card"
        >
          Order as Guest
        </button>
        <p className="text-brand-200 text-sm">Pay by UPI or Card</p>

        {/* Dev-only test button — hidden in production */}
        {isDev && (
          <button
            onClick={handleDevTest}
            className="mt-4 px-6 py-3 rounded-xl bg-yellow-400/20 border border-yellow-300/40 text-yellow-200 text-sm font-mono hover:bg-yellow-400/30 transition-colors"
            aria-label="Simulate RFID card scan (dev only)"
          >
            🪪 Simulate Card Scan (Dev)
          </button>
        )}
      </div>
    </div>
  );
}
