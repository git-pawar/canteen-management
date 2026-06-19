import React, { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { logoutThunk } from '../store/slices/authSlice';
import clsx from 'clsx';
import {
  HomeIcon, UsersIcon, ShoppingBagIcon, CreditCardIcon,
  ChartBarIcon, Cog6ToothIcon, QrCodeIcon, BuildingStorefrontIcon,
  Bars3Icon, XMarkIcon, ArrowRightOnRectangleIcon
} from '@heroicons/react/24/outline';

const NAV_ITEMS = [
  { to: '/admin',          label: 'Dashboard',  icon: HomeIcon,             end: true },
  { to: '/admin/users',    label: 'Users',       icon: UsersIcon },
  { to: '/admin/menu',     label: 'Menu',        icon: BuildingStorefrontIcon },
  { to: '/admin/orders',   label: 'Orders',      icon: ShoppingBagIcon },
  { to: '/admin/wallet',   label: 'Wallet',      icon: CreditCardIcon },
  { to: '/admin/rfid',     label: 'RFID Cards',  icon: QrCodeIcon },
  { to: '/admin/reports',  label: 'Reports',     icon: ChartBarIcon },
  { to: '/admin/config',   label: 'Settings',    icon: Cog6ToothIcon },
];

export default function AdminLayout() {
  const dispatch  = useAppDispatch();
  const navigate  = useNavigate();
  const user      = useAppSelector((s) => s.auth.user);
  const [open, setOpen] = useState(false);

  async function handleLogout() {
    await dispatch(logoutThunk());
    navigate('/login');
  }

  return (
    <div className="flex h-screen bg-gray-100 dark:bg-gray-950 overflow-hidden">
      {/* Sidebar */}
      <aside className={clsx(
        'flex flex-col bg-gray-900 text-white transition-all duration-300',
        open ? 'w-64' : 'w-16',
      )}>
        {/* Toggle */}
        <button
          onClick={() => setOpen(!open)}
          className="p-4 hover:bg-gray-800 min-h-[64px] flex items-center justify-center"
          aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'}
        >
          {open ? <XMarkIcon className="w-6 h-6" /> : <Bars3Icon className="w-6 h-6" />}
        </button>

        {/* Nav */}
        <nav className="flex-1 py-4 space-y-1" aria-label="Admin navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => clsx(
                'flex items-center gap-3 px-4 py-3 min-h-[52px] transition-colors',
                isActive ? 'bg-brand-600 text-white' : 'text-gray-300 hover:bg-gray-800',
              )}
              aria-label={label}
            >
              <Icon className="w-6 h-6 flex-shrink-0" aria-hidden="true" />
              {open && <span className="text-base font-medium">{label}</span>}
            </NavLink>
          ))}
        </nav>

        {/* User + logout */}
        <div className="border-t border-gray-700 p-4">
          {open && <p className="text-sm text-gray-400 truncate mb-2">{user?.fullName}</p>}
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 text-gray-300 hover:text-red-400 min-h-[48px]"
            aria-label="Logout"
          >
            <ArrowRightOnRectangleIcon className="w-6 h-6" aria-hidden="true" />
            {open && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-y-auto p-6">
        <Outlet />
      </main>
    </div>
  );
}
