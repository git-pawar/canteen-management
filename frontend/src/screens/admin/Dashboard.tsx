import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import StatCard from '../../components/admin/StatCard';
import {
  ShoppingBagIcon, CurrencyRupeeIcon, UserGroupIcon,
  ReceiptPercentIcon, ClockIcon,
} from '@heroicons/react/24/outline';

const STATUS_COLORS: Record<string, string> = {
  pending:   'bg-yellow-100 text-yellow-700',
  confirmed: 'bg-blue-100 text-blue-700',
  preparing: 'bg-orange-100 text-orange-700',
  ready:     'bg-green-100 text-green-700',
  completed: 'bg-gray-100 text-gray-600',
  cancelled: 'bg-red-100 text-red-700',
};

export default function AdminDashboard() {
  const [stats,        setStats]        = useState<any>(null);
  const [recentOrders, setRecentOrders] = useState<any[]>([]);
  const [popularItems, setPopularItems] = useState<any[]>([]);
  const [loading,      setLoading]      = useState(true);

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    const week  = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);

    Promise.all([
      api.get(`/reports/daily-sales?from=${today}T00:00:00Z&to=${today}T23:59:59Z`),
      api.get('/orders', { params: { limit: 8, page: 1 } }),
      api.get(`/reports/item-popularity?from=${week}T00:00:00Z&to=${today}T23:59:59Z`),
    ])
      .then(([salesRes, ordersRes, itemsRes]) => {
        setStats(salesRes.data.data?.[0] ?? {});
        setRecentOrders(ordersRes.data.orders ?? []);
        setPopularItems((itemsRes.data.data ?? []).slice(0, 5));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const totalOrders   = Number(stats?.total_orders   ?? 0);
  const totalRevenue  = Number(stats?.total_revenue  ?? 0);
  const totalTax      = Number(stats?.total_tax      ?? 0);
  const cancelled     = Number(stats?.cancelled_orders ?? 0);

  return (
    <div className="space-y-6">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Dashboard</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">Today's overview</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Today's Orders"  value={totalOrders}              icon={<ShoppingBagIcon className="w-6 h-6" />}      color="blue"   loading={loading} />
        <StatCard label="Today's Revenue" value={`₹${totalRevenue.toFixed(2)}`} icon={<CurrencyRupeeIcon className="w-6 h-6" />} color="green"  loading={loading} />
        <StatCard label="GST Collected"   value={`₹${totalTax.toFixed(2)}`}     icon={<ReceiptPercentIcon className="w-6 h-6" />} color="purple" loading={loading} />
        <StatCard label="Cancelled"       value={cancelled}                icon={<ClockIcon className="w-6 h-6" />}           color="red"    loading={loading} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

        {/* Recent Orders */}
        <div className="xl:col-span-2 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
            <h2 className="font-semibold text-gray-900 dark:text-white">Recent Orders</h2>
            <a href="/admin/orders" className="text-sm text-brand-600 hover:underline">View all →</a>
          </div>
          {loading ? (
            <div className="p-5 space-y-3">
              {[1,2,3,4].map((i) => <div key={i} className="h-12 bg-gray-100 dark:bg-gray-700 rounded-xl animate-pulse" />)}
            </div>
          ) : recentOrders.length === 0 ? (
            <p className="text-center text-gray-400 py-12">No orders today</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 dark:bg-gray-700/50">
                  <tr>
                    {['Order', 'Customer', 'Items', 'Total', 'Status', 'Time'].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                  {recentOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30">
                      <td className="px-4 py-3 font-mono font-bold text-gray-900 dark:text-white">#{String(o.orderNumber)}</td>
                      <td className="px-4 py-3 text-gray-700 dark:text-gray-300 max-w-[120px] truncate">{o.customerName ?? 'Guest'}</td>
                      <td className="px-4 py-3 text-gray-500">{o.items?.length ?? 0}</td>
                      <td className="px-4 py-3 font-semibold text-gray-900 dark:text-white">₹{Number(o.grandTotal).toFixed(2)}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[o.status] ?? 'bg-gray-100 text-gray-600'}`}>
                          {o.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                        {new Date(o.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Top Items */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-700">
            <h2 className="font-semibold text-gray-900 dark:text-white">Top Items (7 days)</h2>
          </div>
          {loading ? (
            <div className="p-5 space-y-3">
              {[1,2,3,4,5].map((i) => <div key={i} className="h-10 bg-gray-100 dark:bg-gray-700 rounded-xl animate-pulse" />)}
            </div>
          ) : popularItems.length === 0 ? (
            <p className="text-center text-gray-400 py-12 text-sm">No data yet</p>
          ) : (
            <div className="p-4 space-y-3">
              {popularItems.map((item, idx) => (
                <div key={item.item_id ?? idx} className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-brand-100 text-brand-700 text-xs font-bold flex items-center justify-center flex-shrink-0">
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{item.item_name}</p>
                    <p className="text-xs text-gray-400">{Number(item.total_qty)} sold · ₹{Number(item.total_revenue).toFixed(0)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
