import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';

const STATUS_COLORS: Record<string, string> = {
  pending:   'bg-yellow-100 text-yellow-800',
  confirmed: 'bg-blue-100 text-blue-800',
  preparing: 'bg-orange-100 text-orange-800',
  ready:     'bg-green-100 text-green-800',
  completed: 'bg-gray-100 text-gray-600',
  cancelled: 'bg-red-100 text-red-700',
  refunded:  'bg-purple-100 text-purple-700',
};

const NEXT_STATUS: Record<string, string> = {
  confirmed: 'preparing',
  preparing: 'ready',
  ready:     'completed',
};

export default function AdminOrders() {
  const [orders,  setOrders]  = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter,  setFilter]  = useState('');

  const fetchOrders = useCallback(async () => {
    try {
      const params: any = { page: 1, limit: 50 };
      if (filter) params.status = filter;
      const { data } = await api.get('/orders', { params });
      setOrders(data.orders);
    } catch {
      toast.error('Failed to load orders');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  async function advance(orderId: string, newStatus: string) {
    try {
      await api.patch(`/orders/${orderId}/status`, { status: newStatus });
      fetchOrders();
      toast.success(`Order moved to ${newStatus}`);
    } catch (e: any) {
      toast.error(e.response?.data?.message ?? 'Failed to update status');
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Orders</h1>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="px-4 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-base"
          aria-label="Filter by status"
        >
          <option value="">All Statuses</option>
          {['pending','confirmed','preparing','ready','completed','cancelled'].map((s) => (
            <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1,2,3,4,5].map((i) => <div key={i} className="skeleton h-20 rounded-xl" />)}
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <div key={order.id} className="card flex items-center justify-between gap-4">
              <div className="flex-1">
                <div className="flex items-center gap-3">
                  <span className="font-bold text-xl text-gray-900 dark:text-white">
                    #{String(order.orderNumber)}
                  </span>
                  <span className={`text-sm px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[order.status]}`}>
                    {order.status}
                  </span>
                </div>
                <p className="text-sm text-gray-500 mt-1">
                  {order.customerName ?? 'Guest'} · {order.items?.length} items · ₹{Number(order.grandTotal).toFixed(2)}
                </p>
                <p className="text-xs text-gray-400">{new Date(order.createdAt).toLocaleString('en-IN')}</p>
              </div>

              {NEXT_STATUS[order.status] && (
                <button
                  onClick={() => advance(order.id, NEXT_STATUS[order.status])}
                  className="btn-primary text-base px-5 min-h-[48px]"
                  aria-label={`Move order ${order.orderNumber} to ${NEXT_STATUS[order.status]}`}
                >
                  → {NEXT_STATUS[order.status]}
                </button>
              )}
            </div>
          ))}
          {orders.length === 0 && (
            <p className="text-center text-gray-400 text-xl py-12">No orders found</p>
          )}
        </div>
      )}
    </div>
  );
}
