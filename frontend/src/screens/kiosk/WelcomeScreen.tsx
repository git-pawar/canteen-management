import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAppSelector, useAppDispatch } from '../../store/hooks';
import { fetchMenu } from '../../store/slices/menuSlice';

export default function WelcomeScreen() {
  const navigate  = useNavigate();
  const dispatch  = useAppDispatch();
  const session   = useAppSelector((s) => s.session);

  useEffect(() => {
    dispatch(fetchMenu());
    // Auto-advance after 2.5s
    const t = setTimeout(() => navigate('/menu', { replace: true }), 2500);
    return () => clearTimeout(t);
  }, [dispatch, navigate]);

  return (
    <div className="kiosk-root flex flex-col items-center justify-center min-h-screen bg-brand-600 text-white px-8 gap-8">
      <motion.div
        className="flex flex-col items-center gap-6"
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4 }}
      >
        {/* Avatar */}
        {session.photoUrl ? (
          <img
            src={session.photoUrl}
            alt={session.employeeName ?? 'Employee'}
            className="w-32 h-32 rounded-full object-cover border-4 border-white/50 shadow-xl"
          />
        ) : (
          <div className="w-32 h-32 rounded-full bg-white/20 flex items-center justify-center text-5xl font-bold">
            {session.employeeName?.[0]?.toUpperCase() ?? '?'}
          </div>
        )}

        <div className="text-center">
          <p className="text-2xl text-brand-100">Welcome back,</p>
          <h1 className="text-4xl font-bold mt-1">{session.employeeName}</h1>
        </div>

        <div className="bg-white/10 rounded-2xl px-8 py-4 text-center">
          <p className="text-brand-100 text-xl">Wallet Balance</p>
          <p className="text-4xl font-bold">₹{session.walletBalance.toFixed(2)}</p>
        </div>

        <p className="text-brand-200 text-xl animate-pulse">Loading menu…</p>
      </motion.div>
    </div>
  );
}
