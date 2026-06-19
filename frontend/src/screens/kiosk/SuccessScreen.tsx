import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircleIcon } from '@heroicons/react/24/solid';
import { useAppDispatch } from '../../store/hooks';
import { endSession } from '../../store/slices/sessionSlice';

const AUTO_RETURN_SECS = 30;

export default function SuccessScreen() {
  const navigate  = useNavigate();
  const location  = useLocation();
  const dispatch  = useAppDispatch();
  const order     = location.state?.order;
  const [countdown, setCountdown] = useState(AUTO_RETURN_SECS);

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
                ? Math.ceil((new Date(order.estimatedReadyAt).getTime() - Date.now()) / 60_000)
                : 10} minutes
            </p>
          </>
        )}
        <p className="text-base text-gray-500 dark:text-gray-400">
          Receipt printing… you'll get it at the counter.
        </p>
      </motion.div>

      {/* Countdown & return */}
      <div className="flex flex-col items-center gap-4">
        <div
          className="w-20 h-20 rounded-full border-4 border-green-300 flex items-center justify-center text-3xl font-bold text-green-700"
          aria-live="polite"
          aria-label={`Returning to home screen in ${countdown} seconds`}
        >
          {countdown}
        </div>
        <p className="text-gray-500">Returning to home screen in {countdown}s</p>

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
