import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';

export default function AdminWallet() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [rechargeId, setRechargeId] = useState('');
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/users', { params: { role: 'employee', limit: 100 } })
      .then(({ data }) => setEmployees(data.users))
      .catch(() => toast.error('Failed to load employees'))
      .finally(() => setLoading(false));
  }, []);

  async function handleRecharge(e: React.FormEvent) {
    e.preventDefault();
    if (!rechargeId || !amount) return;
    try {
      await api.post('/wallet/recharge', { employeeId: rechargeId, amount: parseFloat(amount) });
      toast.success(`Wallet recharged by ₹${amount}`);
      setAmount('');
    } catch (err: any) {
      toast.error(err.response?.data?.message ?? 'Recharge failed');
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Wallet Management</h1>

      {/* Recharge form */}
      <form onSubmit={handleRecharge} className="card space-y-4 max-w-md">
        <h2 className="text-xl font-semibold">Recharge Employee Wallet</h2>
        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="emp-select">Employee</label>
          <select
            id="emp-select"
            value={rechargeId}
            onChange={(e) => setRechargeId(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-base"
            required
          >
            <option value="">Select employee…</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode ?? e.email})</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1" htmlFor="amount">Amount (₹)</label>
          <input
            id="amount" type="number" min="1" max="50000" step="1"
            value={amount} onChange={(e) => setAmount(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-base"
            required
          />
        </div>
        <button type="submit" className="btn-primary w-full">Recharge Wallet</button>
      </form>
    </div>
  );
}
