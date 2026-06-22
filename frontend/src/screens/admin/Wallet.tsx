import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';
import PageHeader from '../../components/admin/PageHeader';
import Modal from '../../components/admin/Modal';
import { PlusCircleIcon, MagnifyingGlassIcon, BanknotesIcon } from '@heroicons/react/24/outline';

interface WalletRow { employeeId: string; fullName: string; employeeCode?: string; department?: string; currentBalance: number; totalCredited: number; totalDebited: number; lastTransactionAt?: string; }
interface TxRow     { id: string; transactionType: string; source: string; amount: number; balanceBefore: number; balanceAfter: number; notes?: string; createdAt: string; }

const TX_TYPE_COLOR: Record<string, string> = {
  credit:   'text-green-600',
  debit:    'text-red-500',
  refund:   'text-blue-500',
  reversal: 'text-orange-500',
};

export default function AdminWallet() {
  const [wallets,   setWallets]   = useState<WalletRow[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [search,    setSearch]    = useState('');
  const [selected,  setSelected]  = useState<WalletRow | null>(null);
  const [txList,    setTxList]    = useState<TxRow[]>([]);
  const [txLoading, setTxLoading] = useState(false);
  const [showRecharge, setShowRecharge] = useState(false);
  const [rechargeForm, setRechargeForm] = useState({ empId: '', amount: '', notes: '' });
  const [saving,    setSaving]    = useState(false);

  const loadWallets = useCallback(async () => {
    setLoading(true);
    try {
      // Get all employees then their wallets via the report view
      const { data } = await api.get('/users', { params: { role: 'employee', limit: 200 } });
      const empList  = data.users ?? [];

      // Fetch wallet data for each — batch using the admin wallet endpoint
      const walletRows: WalletRow[] = await Promise.all(
        empList.map(async (emp: any) => {
          try {
            const w = await api.get(`/wallet/${emp.id}`);
            const wallet = w.data.wallet;
            return {
              employeeId:      emp.id,
              fullName:        emp.fullName,
              employeeCode:    emp.employeeCode,
              department:      emp.department,
              currentBalance:  Number(wallet?.balance ?? 0),
              totalCredited:   Number(wallet?.totalCredited ?? 0),
              totalDebited:    Number(wallet?.totalDebited ?? 0),
              lastTransactionAt: wallet?.updatedAt,
            };
          } catch {
            return { employeeId: emp.id, fullName: emp.fullName, employeeCode: emp.employeeCode, department: emp.department, currentBalance: 0, totalCredited: 0, totalDebited: 0 };
          }
        })
      );
      setWallets(walletRows);
    } catch { toast.error('Failed to load wallets'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadWallets(); }, [loadWallets]);

  async function loadTx(empId: string) {
    setTxLoading(true);
    try {
      const { data } = await api.get(`/wallet/${empId}`);
      setTxList(data.transactions ?? []);
    } catch { toast.error('Failed to load transactions'); }
    finally { setTxLoading(false); }
  }

  function selectEmp(row: WalletRow) {
    setSelected(row);
    loadTx(row.employeeId);
    setRechargeForm((p) => ({ ...p, empId: row.employeeId }));
  }

  async function handleRecharge(e: React.FormEvent) {
    e.preventDefault(); setSaving(true);
    try {
      await api.post('/wallet/recharge', {
        employeeId: rechargeForm.empId,
        amount:     Number(rechargeForm.amount),
        notes:      rechargeForm.notes || undefined,
      });
      toast.success(`₹${rechargeForm.amount} added to wallet`);
      setShowRecharge(false);
      setRechargeForm((p) => ({ ...p, amount: '', notes: '' }));
      loadWallets();
      if (selected?.employeeId === rechargeForm.empId) loadTx(rechargeForm.empId);
    } catch (err: any) {
      toast.error(err.response?.data?.message ?? 'Recharge failed');
    } finally { setSaving(false); }
  }

  const filtered = wallets.filter((w) =>
    w.fullName.toLowerCase().includes(search.toLowerCase()) ||
    (w.employeeCode ?? '').toLowerCase().includes(search.toLowerCase())
  );

  const totalBalance = wallets.reduce((s, w) => s + w.currentBalance, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Wallet Management"
        subtitle={`Total balance across all employees: ₹${totalBalance.toFixed(2)}`}
        action={
          <button onClick={() => setShowRecharge(true)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-500 text-white text-sm font-medium hover:bg-brand-600">
            <PlusCircleIcon className="w-4 h-4" /> Recharge Wallet
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">

        {/* ── Employee wallet table ───────────────────────── */}
        <div className="lg:col-span-2 space-y-3">
          <div className="relative">
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search employees…" className="input w-full pl-9" />
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            {loading ? (
              <div className="p-4 space-y-3">{[1,2,3,4].map((i) => <div key={i} className="h-12 bg-gray-100 dark:bg-gray-700 rounded-xl animate-pulse" />)}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 dark:bg-gray-700/50 border-b border-gray-100 dark:border-gray-700">
                    <tr>
                      <th className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase">Employee</th>
                      <th className="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 uppercase">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                    {filtered.map((w) => (
                      <tr key={w.employeeId} onClick={() => selectEmp(w)}
                        className={`cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/50 ${selected?.employeeId === w.employeeId ? 'bg-brand-50 dark:bg-brand-900/20' : ''}`}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-gray-900 dark:text-white truncate">{w.fullName}</p>
                          <p className="text-xs text-gray-400">{w.employeeCode ?? w.department ?? '—'}</p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <p className={`font-bold ${w.currentBalance > 0 ? 'text-green-600' : 'text-gray-400'}`}>
                            ₹{w.currentBalance.toFixed(2)}
                          </p>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filtered.length === 0 && <p className="text-center text-gray-400 py-8 text-sm">No employees found</p>}
              </div>
            )}
          </div>
        </div>

        {/* ── Transaction history ─────────────────────────── */}
        <div className="lg:col-span-3 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          {!selected ? (
            <div className="flex flex-col items-center justify-center h-64 text-gray-400">
              <BanknotesIcon className="w-12 h-12 mb-3 opacity-30" />
              <p className="font-medium">Select an employee</p>
              <p className="text-sm">to view transaction history</p>
            </div>
          ) : (
            <>
              <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
                <div>
                  <h2 className="font-semibold text-gray-900 dark:text-white">{selected.fullName}</h2>
                  <div className="flex gap-4 text-xs text-gray-400 mt-0.5">
                    <span>Balance: <span className="text-green-600 font-semibold">₹{selected.currentBalance.toFixed(2)}</span></span>
                    <span>Credited: ₹{selected.totalCredited.toFixed(2)}</span>
                    <span>Spent: ₹{selected.totalDebited.toFixed(2)}</span>
                  </div>
                </div>
                <button onClick={() => { setRechargeForm((p) => ({ ...p, empId: selected.employeeId })); setShowRecharge(true); }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-green-50 text-green-600 text-xs font-medium hover:bg-green-100">
                  <PlusCircleIcon className="w-3.5 h-3.5" /> Recharge
                </button>
              </div>
              {txLoading ? (
                <div className="p-4 space-y-3">{[1,2,3].map((i) => <div key={i} className="h-10 bg-gray-100 dark:bg-gray-700 rounded-xl animate-pulse" />)}</div>
              ) : txList.length === 0 ? (
                <p className="text-center text-gray-400 py-12 text-sm">No transactions yet</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 dark:bg-gray-700/50">
                      <tr>
                        {['Type','Source','Amount','Balance After','Notes','Date'].map((h) => (
                          <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                      {txList.map((tx) => (
                        <tr key={tx.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30">
                          <td className="px-4 py-2.5">
                            <span className={`font-semibold capitalize ${TX_TYPE_COLOR[tx.transactionType] ?? 'text-gray-600'}`}>
                              {tx.transactionType === 'credit' ? '+' : '−'} {tx.transactionType}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-gray-500 text-xs capitalize">{tx.source?.replace(/_/g,' ')}</td>
                          <td className={`px-4 py-2.5 font-bold ${TX_TYPE_COLOR[tx.transactionType] ?? ''}`}>
                            {tx.transactionType === 'credit' ? '+' : '−'}₹{Number(tx.amount).toFixed(2)}
                          </td>
                          <td className="px-4 py-2.5 text-gray-600 dark:text-gray-300">₹{Number(tx.balanceAfter).toFixed(2)}</td>
                          <td className="px-4 py-2.5 text-gray-400 text-xs max-w-[120px] truncate">{tx.notes ?? '—'}</td>
                          <td className="px-4 py-2.5 text-gray-400 text-xs whitespace-nowrap">
                            {new Date(tx.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Recharge Modal */}
      <Modal open={showRecharge} onClose={() => setShowRecharge(false)} title="Recharge Wallet">
        <form onSubmit={handleRecharge} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Employee *</label>
            <select required value={rechargeForm.empId} onChange={(e) => setRechargeForm((p) => ({ ...p, empId: e.target.value }))} className="input w-full">
              <option value="">Select employee…</option>
              {wallets.map((w) => <option key={w.employeeId} value={w.employeeId}>{w.fullName} (₹{w.currentBalance.toFixed(2)})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Amount (₹) *</label>
            <input required type="number" min="1" max="50000" step="1"
              value={rechargeForm.amount} onChange={(e) => setRechargeForm((p) => ({ ...p, amount: e.target.value }))}
              className="input w-full text-xl font-bold" placeholder="0" />
            <div className="flex gap-2 mt-2">
              {[100, 200, 500, 1000].map((amt) => (
                <button key={amt} type="button" onClick={() => setRechargeForm((p) => ({ ...p, amount: String(amt) }))}
                  className="px-3 py-1 rounded-lg bg-gray-100 dark:bg-gray-700 text-sm text-gray-600 dark:text-gray-300 hover:bg-brand-50 hover:text-brand-600">
                  ₹{amt}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Notes</label>
            <input value={rechargeForm.notes} onChange={(e) => setRechargeForm((p) => ({ ...p, notes: e.target.value }))}
              className="input w-full" placeholder="e.g. Monthly credit" />
          </div>
          <div className="flex justify-end gap-3 pt-2 border-t border-gray-100 dark:border-gray-700">
            <button type="button" onClick={() => setShowRecharge(false)} className="px-4 py-2 rounded-xl border border-gray-300 text-sm font-medium hover:bg-gray-50 dark:border-gray-600">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-green-500 text-white text-sm font-medium disabled:opacity-50 hover:bg-green-600">
              {saving ? 'Processing…' : `Recharge ₹${rechargeForm.amount || '0'}`}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
