import React from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { logoutThunk } from '../store/slices/authSlice';
import clsx from 'clsx';
import {
  HomeIcon, UsersIcon, ShoppingBagIcon, CreditCardIcon,
  ChartBarIcon, Cog6ToothIcon, QrCodeIcon, BuildingStorefrontIcon,
  ArrowRightOnRectangleIcon, BellIcon,
} from '@heroicons/react/24/outline';

const NAV_SECTIONS = [
  {
    label: 'Overview',
    items: [
      { to: '/admin',         label: 'Dashboard',    icon: HomeIcon,                end: true },
      { to: '/admin/orders',  label: 'Orders',       icon: ShoppingBagIcon },
    ],
  },
  {
    label: 'Management',
    items: [
      { to: '/admin/users',   label: 'Users',        icon: UsersIcon },
      { to: '/admin/menu',    label: 'Menu',         icon: BuildingStorefrontIcon },
      { to: '/admin/wallet',  label: 'Wallet',       icon: CreditCardIcon },
      { to: '/admin/rfid',    label: 'RFID Cards',   icon: QrCodeIcon },
    ],
  },
  {
    label: 'Analytics',
    items: [
      { to: '/admin/reports', label: 'Reports',      icon: ChartBarIcon },
    ],
  },
  {
    label: 'System',
    items: [
      { to: '/admin/config',  label: 'Settings',     icon: Cog6ToothIcon },
    ],
  },
];

export default function AdminLayout() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user     = useAppSelector((s) => s.auth.user);

  async function handleLogout() {
    await dispatch(logoutThunk());
    navigate('/login');
  }

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-gray-950 overflow-hidden">

      {/* ── Sidebar ─────────────────────────────────────────── */}
      <aside className="w-60 flex-shrink-0 flex flex-col bg-gray-900 text-white overflow-y-auto">

        {/* Logo */}
        <div className="px-5 py-5 border-b border-gray-700/50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-brand-500 rounded-xl flex items-center justify-center">
              <BuildingStorefrontIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="font-bold text-white text-sm leading-tight">Canteen Admin</p>
              <p className="text-gray-400 text-xs">Management Console</p>
            </div>
          </div>
        </div>

        {/* Nav sections */}
        <nav className="flex-1 py-4 space-y-6 px-3" aria-label="Admin navigation">
          {NAV_SECTIONS.map((section) => (
            <div key={section.label}>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider px-2 mb-1">
                {section.label}
              </p>
              <div className="space-y-0.5">
                {section.items.map(({ to, label, icon: Icon, end }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) => clsx(
                      'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-brand-600 text-white shadow-sm'
                        : 'text-gray-300 hover:bg-gray-800 hover:text-white',
                    )}
                  >
                    <Icon className="w-5 h-5 flex-shrink-0" aria-hidden="true" />
                    {label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* User card */}
        <div className="border-t border-gray-700/50 p-4 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-brand-500 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
              {user?.fullName?.[0]?.toUpperCase() ?? 'A'}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-white truncate">{user?.fullName}</p>
              <p className="text-xs text-gray-400 truncate">{user?.email}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-gray-400 hover:bg-gray-800 hover:text-red-400 transition-colors text-sm"
          >
            <ArrowRightOnRectangleIcon className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </aside>

      {/* ── Content ─────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top bar */}
        <header className="bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700 px-6 py-3 flex items-center justify-between flex-shrink-0">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-100 text-green-700 text-xs font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              System Online
            </span>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
