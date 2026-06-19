import React from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { logoutThunk } from '../store/slices/authSlice';
import { ArrowRightOnRectangleIcon } from '@heroicons/react/24/outline';

export default function OperatorLayout() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector((s) => s.auth.user);

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-950">
      <header className="bg-gray-900 text-white px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Operator Console</h1>
          <p className="text-sm text-gray-400">{user?.fullName}</p>
        </div>
        <button
          onClick={async () => { await dispatch(logoutThunk()); navigate('/login'); }}
          className="flex items-center gap-2 text-gray-300 hover:text-red-400 min-h-[48px]"
          aria-label="Logout"
        >
          <ArrowRightOnRectangleIcon className="w-6 h-6" />
          Logout
        </button>
      </header>
      <main className="p-6">
        <Outlet />
      </main>
    </div>
  );
}
