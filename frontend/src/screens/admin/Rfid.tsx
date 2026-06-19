import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';

export default function AdminRfid() {
  const [employees, setEmployees] = useState<any[]>([]);
  const [empId, setEmpId] = useState('');
  const [cardUid, setCardUid] = useState('');

  useEffect(() => {
    api.get('/users', { params: { role: 'employee', limit: 100 } })
      .then(({ data }) => setEmployees(data.users))
      .catch(() => {});
  }, []);

  async function issueCard(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api.post('/rfid/issue', { rawUid: cardUid, employeeId: empId });
      toast.success('Card issued successfully');
      setCardUid('');
    } catch (err: any) {
      toast.error(err.response?.data?.message ?? 'Failed to issue card');
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white">RFID Card Management</h1>
      <form onSubmit={issueCard} className="card space-y-4 max-w-md">
        <h2 className="text-xl font-semibold">Issue New Card</h2>
        <div>
          <label className="block text-sm font-medium mb-1">Employee</label>
          <select value={empId} onChange={(e) => setEmpId(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-base" required>
            <option value="">Select employee…</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode ?? e.email})</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium mb-1">Card UID</label>
          <input value={cardUid} onChange={(e) => setCardUid(e.target.value)} placeholder="Tap or enter card UID"
            className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-base" required />
          <p className="text-xs text-gray-400 mt-1">UID is hashed before storage — never stored in plain text.</p>
        </div>
        <button type="submit" className="btn-primary w-full">Issue Card</button>
      </form>
    </div>
  );
}
