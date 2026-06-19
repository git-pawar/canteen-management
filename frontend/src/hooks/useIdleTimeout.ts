import { useEffect, useCallback, useRef, useState } from 'react';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { endSession, touchSession } from '../store/slices/sessionSlice';
import { clearCart } from '../store/slices/cartSlice';
import { useNavigate } from 'react-router-dom';

const IDLE_TIMEOUT_MS   = 30_000; // 30s from config
const WARNING_BEFORE_MS = 10_000; // show warning 10s before logout

export function useIdleTimeout() {
  const dispatch  = useAppDispatch();
  const navigate  = useNavigate();
  const session   = useAppSelector((s) => s.session);
  const [showWarning, setShowWarning] = useState(false);
  const [remaining, setRemaining]     = useState(10);
  const warningTimer = useRef<ReturnType<typeof setTimeout>>();
  const logoutTimer  = useRef<ReturnType<typeof setTimeout>>();
  const countdownRef = useRef<ReturnType<typeof setInterval>>();

  const resetTimers = useCallback(() => {
    clearTimeout(warningTimer.current);
    clearTimeout(logoutTimer.current);
    clearInterval(countdownRef.current);
    setShowWarning(false);

    if (!session.isActive) return;

    warningTimer.current = setTimeout(() => {
      setShowWarning(true);
      setRemaining(Math.round(WARNING_BEFORE_MS / 1000));
      countdownRef.current = setInterval(() => {
        setRemaining((r) => r - 1);
      }, 1000);
    }, IDLE_TIMEOUT_MS - WARNING_BEFORE_MS);

    logoutTimer.current = setTimeout(() => {
      clearInterval(countdownRef.current);
      setShowWarning(false);
      dispatch(endSession());
      dispatch(clearCart());
      navigate('/', { replace: true });
    }, IDLE_TIMEOUT_MS);
  }, [session.isActive, dispatch, navigate]);

  // Reset on any pointer/key activity
  useEffect(() => {
    const handler = () => {
      dispatch(touchSession());
      resetTimers();
    };
    window.addEventListener('pointerdown', handler);
    window.addEventListener('keydown', handler);
    return () => {
      window.removeEventListener('pointerdown', handler);
      window.removeEventListener('keydown', handler);
      clearTimeout(warningTimer.current);
      clearTimeout(logoutTimer.current);
      clearInterval(countdownRef.current);
    };
  }, [resetTimers, dispatch]);

  // Start on session begin
  useEffect(() => {
    if (session.isActive) resetTimers();
  }, [session.isActive, resetTimers]);

  return { showWarning, remaining };
}
