import React from 'react';
import { Outlet } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useIdleTimeout } from '../hooks/useIdleTimeout';

function IdleWarningBanner({ remaining }: { remaining: number }) {
  return (
    <div
      className="fixed top-0 inset-x-0 z-[100] bg-amber-500 text-white text-center py-3 text-xl font-semibold"
      role="alert"
      aria-live="assertive"
    >
      Session ending in {remaining}s due to inactivity. Tap anywhere to continue.
    </div>
  );
}

export default function KioskLayout() {
  const { showWarning, remaining } = useIdleTimeout();

  return (
    <div className="kiosk-root">
      <AnimatePresence>{showWarning && <IdleWarningBanner remaining={remaining} />}</AnimatePresence>
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
      >
        <Outlet />
      </motion.div>
    </div>
  );
}
