import React from 'react';
import { useNavigate } from 'react-router-dom';
import MenuScreen from './MenuScreen';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';

/**
 * GuestMenuScreen — same menu UX as the RFID flow,
 * but no wallet; user pays via gateway at checkout.
 */
export default function GuestMenuScreen() {
  const navigate = useNavigate();

  return (
    <div className="relative">
      {/* Back to idle */}
      <button
        onClick={() => navigate('/')}
        className="absolute top-4 left-4 z-20 p-2 bg-white/80 dark:bg-gray-800/80 rounded-xl shadow min-h-[48px] min-w-[48px]"
        aria-label="Return to home screen"
      >
        <ArrowLeftIcon className="w-6 h-6" />
      </button>
      <MenuScreen />
    </div>
  );
}
