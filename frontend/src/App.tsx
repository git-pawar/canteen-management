import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAppSelector } from './store/hooks';
import FullPageSpinner from './components/common/FullPageSpinner';

// Lazy-loaded route groups
const KioskLayout    = lazy(() => import('./layouts/KioskLayout'));
const AdminLayout    = lazy(() => import('./layouts/AdminLayout'));
const OperatorLayout = lazy(() => import('./layouts/OperatorLayout'));

// Kiosk screens
const IdleScreen    = lazy(() => import('./screens/kiosk/IdleScreen'));
const WelcomeScreen = lazy(() => import('./screens/kiosk/WelcomeScreen'));
const MenuScreen    = lazy(() => import('./screens/kiosk/MenuScreen'));
const CartScreen    = lazy(() => import('./screens/kiosk/CartScreen'));
const CheckoutScreen= lazy(() => import('./screens/kiosk/CheckoutScreen'));
const SuccessScreen = lazy(() => import('./screens/kiosk/SuccessScreen'));
const GuestMenuScreen = lazy(() => import('./screens/kiosk/GuestMenuScreen'));

// Admin screens
const AdminDashboard  = lazy(() => import('./screens/admin/Dashboard'));
const AdminUsers      = lazy(() => import('./screens/admin/Users'));
const AdminMenu       = lazy(() => import('./screens/admin/Menu'));
const AdminOrders     = lazy(() => import('./screens/admin/Orders'));
const AdminWallet     = lazy(() => import('./screens/admin/Wallet'));
const AdminReports    = lazy(() => import('./screens/admin/Reports'));
const AdminRfid       = lazy(() => import('./screens/admin/Rfid'));
const AdminConfig     = lazy(() => import('./screens/admin/Config'));

// Auth
const LoginScreen = lazy(() => import('./screens/auth/LoginScreen'));

// Route guard
function ProtectedRoute({ children, allowedRoles }: { children: React.ReactNode; allowedRoles: string[] }) {
  const { user } = useAppSelector((s) => s.auth);
  if (!user) return <Navigate to="/login" replace />;
  if (!allowedRoles.includes(user.role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <Routes>
        {/* Auth */}
        <Route path="/login" element={<LoginScreen />} />

        {/* Kiosk / Employee self-service */}
        <Route path="/" element={<KioskLayout />}>
          <Route index element={<IdleScreen />} />
          <Route path="welcome" element={<WelcomeScreen />} />
          <Route path="menu"    element={<MenuScreen />} />
          <Route path="cart"    element={<CartScreen />} />
          <Route path="checkout" element={<CheckoutScreen />} />
          <Route path="success"  element={<SuccessScreen />} />
          <Route path="guest"    element={<GuestMenuScreen />} />
        </Route>

        {/* Admin portal */}
        <Route path="/admin" element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminLayout />
          </ProtectedRoute>
        }>
          <Route index         element={<AdminDashboard />} />
          <Route path="users"  element={<AdminUsers />} />
          <Route path="menu"   element={<AdminMenu />} />
          <Route path="orders" element={<AdminOrders />} />
          <Route path="wallet" element={<AdminWallet />} />
          <Route path="reports" element={<AdminReports />} />
          <Route path="rfid"   element={<AdminRfid />} />
          <Route path="config" element={<AdminConfig />} />
        </Route>

        {/* Operator portal */}
        <Route path="/operator" element={
          <ProtectedRoute allowedRoles={['operator']}>
            <OperatorLayout />
          </ProtectedRoute>
        }>
          <Route index         element={<AdminOrders />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
