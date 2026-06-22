import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';
import PageHeader from '../../components/admin/PageHeader';
import Modal from '../../components/admin/Modal';
import { ArrowPathIcon, MagnifyingGlassIcon, PrinterIcon } from '@heroicons/react/24/outline';
import { usePrint } from '../../hooks/usePrint';

interface OrderItem { itemName: string; itemUnit?: string; quantity: number; unitPrice: number; lineTotal: number; }
interface Order {
  id: string; orderNumber: number; customerName?: string; status: string;
  grandTotal: number; orderType: string; items: OrderItem[];
  createdAt: string; terminalId?: string; payments?: any[];
}

const STATUS_COLORS: Record<string, string> = {
  pending:   'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300',
  confirmed: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
  preparing: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
  ready:     'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300',
  completed: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400',
  cancelled: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  refunded:  'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
};

const PIPELINE: string[] = ['pending', 'confirmed', 'preparing', 'ready', 'completed'];
const NEXT: Record<string, string> = { confirmed: 'preparing', preparing: 'ready', ready: 'completed' };

export default function AdminOrders() {
  const [orders,       setOrders]       = useState<Order[]>([]);
  const [loading,      setLoading]      = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [search,       setSearch]       = useState('');
  const [selectedOrder,setSelectedOrder]= useState<Order | null>(null);
  const [advancing,    setAdvancing]    = useState<string | null>(null);
  const [printing,     setPrinting]     = useState<string | null>(null);
  const { printReceipt } = usePrint();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = { page: 1, limit: 50 };
      if (statusFilter) params.status = statusFilter;
      const { data } = await api.get('/orders', { params });
      setOrders(data.orders ?? []);
    } catch { toast.error('Failed to load orders'); }
    finally { setLoading(false); }
  }, [statusFilter]);

  useEffect(() => { load(); }, [load]);

  async function advanceOrder(orderId: string, newStatus: string) {
    setAdvancing(orderId);
    try {
      await api.patch(`/orders/${orderId}/status`, { status: newStatus });
      setOrders((prev) => prev.map((o) => o.id === orderId ? { ...o, status: newStatus } : o));
      if (selectedOrder?.id === orderId) setSelectedOrder((p) => p ? { ...p, status: newStatus } : p);
      toast.success(`Order → ${newStatus}`);
    } catch (e: any) {
      toast.error(e.response?.data?.message ?? 'Update failed');
    } finally { setAdvancing(null); }
  }

  async function cancelOrder(orderId: string) {
    if (!confirm('Cancel this order?')) return;
    try {
      await api.post(`/orders/${orderId}/cancel`, { reason: 'Cancelled by admin' });
      setOrders((prev) => prev.map((o) => o.id === orderId ? { ...o, status: 'cancelled' } : o));
      toast.success('Order cancelled');
    } catch { toast.error('Failed'); }
  }

  async function printKot(orderId: string) {
    setPrinting(orderId);
    await printReceipt(orderId, 'kitchen_ticket');
    setPrinting(null);
  }

  const filtered = orders.filter((o) => {
    if (!search) return true;
    return String(o.orderNumber).includes(search) || (o.customerName ?? '').toLowerCase().includes(search.toLowerCase());
  });

  const counts = PIPELINE.reduce((acc, s) => {
    acc[s] = orders.filter((o) => o.status === s).length;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Order Management"
        subtitle={`${orders.length} orders`}
        action={
          <button onClick={load} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 text-sm text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700">
            <ArrowPathIcon className="w-4 h-4" /> Refresh
          </button>
        }
      />

      {/* Status pipeline summary */}
      <div className="flex gap-3 overflow-x-auto pb-1">
        {PIPELINE.map((s) => (
          <button key={s} onClick={() => setStatusFilter(statusFilter === s ? '' : s)}
            className={`flex-shrink-0 px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors ${statusFilter === s ? 'bg-brand-500 text-white border-brand-500' : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-brand-400'}`}>
            <span className="capitalize">{s}</span>
            <span className={`ml-2 px-1.5 py-0.5 rounded-full text-xs ${statusFilter === s ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-500'}`}>
              {counts[s] ?? 0}
            </span>
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by order # or customer…" className="input w-full pl-9" />
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">{[1,2,3,4,5].map((i) => <div key={i} className="h-14 bg-gray-100 dark:bg-gray-700 rounded-xl animate-pulse" />)}</div>
        ) : filtered.length === 0 ? (
          <p className="text-center text-gray-400 py-16">No orders found</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" aria-label="Orders table">
              <thead className="bg-gray-50 dark:bg-gray-700/50 border-b border-gray-200 dark:border-gray-700">
                <tr>
                  {['Order #','Customer','Type','Items','Total','Payment','Status','Time','Actions'].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                {filtered.map((o) => (
                  <tr key={o.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30 cursor-pointer"
                    onClick={() => setSelectedOrder(o)}>
                    <td className="px-4 py-3 font-mono font-bold text-gray-900 dark:text-white">#{String(o.orderNumber)}</td>
                    <td className="px-4 py-3 text-gray-700 dark:text-gray-300 max-w-[120px] truncate">{o.customerName ?? 'Guest'}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded-full text-xs bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 capitalize">
                        {o.orderType?.replace('_',' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500">{o.items?.length ?? 0}</td>
                    <td className="px-4 py-3 font-semibold text-gray-900 dark:text-white">₹{Number(o.grandTotal).toFixed(2)}</td>
                    <td className="px-4 py-3 text-gray-500 text-xs capitalize">
                      {o.payments?.[0]?.paymentMethod?.replace(/_/g,' ') ?? '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize ${STATUS_COLORS[o.status] ?? ''}`}>{o.status}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                      {new Date(o.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1">
                        {/* Print KOT button — available for any active order */}
                        {!['completed','cancelled','refunded'].includes(o.status) && (
                          <button
                            onClick={() => printKot(o.id)}
                            disabled={printing === o.id}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-50 dark:bg-gray-700 text-gray-500 dark:text-gray-400 text-xs font-medium hover:bg-brand-50 hover:text-brand-600 disabled:opacity-40"
                            title="Print Kitchen Ticket (KOT)"
                          >
                            <PrinterIcon className={`w-3.5 h-3.5 ${printing === o.id ? 'animate-pulse' : ''}`} />
                            KOT
                          </button>
                        )}
                        {NEXT[o.status] && (
                          <button onClick={() => advanceOrder(o.id, NEXT[o.status])}
                            disabled={advancing === o.id}
                            className="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-600 text-xs font-medium hover:bg-brand-100 disabled:opacity-50 whitespace-nowrap">
                            {advancing === o.id ? '…' : `→ ${NEXT[o.status]}`}
                          </button>
                        )}
                        {['pending','confirmed','preparing'].includes(o.status) && (
                          <button onClick={() => cancelOrder(o.id)}
                            className="px-2.5 py-1 rounded-lg bg-red-50 text-red-500 text-xs font-medium hover:bg-red-100">
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order detail modal */}
      <Modal open={!!selectedOrder} onClose={() => setSelectedOrder(null)} title={`Order #${selectedOrder?.orderNumber}`} maxWidth="max-w-xl">
        {selectedOrder && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className={`px-3 py-1 rounded-full text-sm font-medium capitalize ${STATUS_COLORS[selectedOrder.status] ?? ''}`}>{selectedOrder.status}</span>
              <span className="text-sm text-gray-500">{new Date(selectedOrder.createdAt).toLocaleString('en-IN')}</span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-gray-50 dark:bg-gray-700 rounded-xl p-3">
                <p className="text-xs text-gray-400 uppercase">Customer</p>
                <p className="font-medium mt-0.5">{selectedOrder.customerName ?? 'Guest'}</p>
              </div>
              <div className="bg-gray-50 dark:bg-gray-700 rounded-xl p-3">
                <p className="text-xs text-gray-400 uppercase">Type</p>
                <p className="font-medium mt-0.5 capitalize">{selectedOrder.orderType?.replace('_',' ')}</p>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 dark:bg-gray-700/50">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500">Item</th>
                    <th className="px-3 py-2 text-center text-xs font-semibold text-gray-500">Qty</th>
                    <th className="px-3 py-2 text-right text-xs font-semibold text-gray-500">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                  {selectedOrder.items?.map((item, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2">
                        <p>{item.itemName}</p>
                        <p className="text-xs text-gray-400">{item.itemUnit || '1 Portion'}</p>
                      </td>
                      <td className="px-3 py-2 text-center text-gray-500">×{item.quantity}</td>
                      <td className="px-3 py-2 text-right font-medium">₹{Number(item.lineTotal).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/50">
                  <tr>
                    <td colSpan={2} className="px-3 py-2.5 text-right font-bold">Grand Total</td>
                    <td className="px-3 py-2.5 text-right font-bold text-brand-600">₹{Number(selectedOrder.grandTotal).toFixed(2)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {NEXT[selectedOrder.status] && (
              <button onClick={() => advanceOrder(selectedOrder.id, NEXT[selectedOrder.status])}
                className="w-full btn-primary text-base">
                Move to {NEXT[selectedOrder.status]}
              </button>
            )}
            <button
              onClick={() => printKot(selectedOrder.id)}
              disabled={printing === selectedOrder.id}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 text-sm font-medium hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50"
            >
              <PrinterIcon className={`w-4 h-4 ${printing === selectedOrder.id ? 'animate-pulse' : ''}`} />
              {printing === selectedOrder.id ? 'Printing KOT…' : 'Print KOT (Kitchen Ticket)'}
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}
