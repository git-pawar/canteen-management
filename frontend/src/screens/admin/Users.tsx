import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';

export default function AdminUsers() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/users', { params: { limit: 50 } })
      .then(({ data }) => setUsers(data.users))
      .catch(() => toast.error('Failed to load users'))
      .finally(() => setLoading(false));
  }, []);

  async function toggleStatus(userId: string, current: string) {
    const newStatus = current === 'active' ? 'inactive' : 'active';
    try {
      await api.patch(`/users/${userId}`, { status: newStatus });
      setUsers((prev) => prev.map((u) => u.id === userId ? { ...u, status: newStatus } : u));
      toast.success(`User ${newStatus}`);
    } catch {
      toast.error('Failed to update user');
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Users</h1>
      {loading ? (
        <div className="space-y-3">{[1,2,3,4,5].map((i) => <div key={i} className="skeleton h-16 rounded-xl" />)}</div>
      ) : (
        <div className="card overflow-hidden p-0">
          <table className="w-full text-base" aria-label="Users table">
            <thead className="bg-gray-50 dark:bg-gray-700">
              <tr>
                {['Name','Email','Role','Department','Status','Actions'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left font-semibold text-gray-600 dark:text-gray-300">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                  <td className="px-4 py-3 font-medium">{u.fullName}</td>
                  <td className="px-4 py-3 text-gray-500">{u.email}</td>
                  <td className="px-4 py-3">
                    <span className="capitalize px-2 py-0.5 rounded-full text-sm bg-brand-100 text-brand-800">{u.role}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-500">{u.department ?? '—'}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-sm ${u.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {u.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => toggleStatus(u.id, u.status)}
                      className="text-sm px-3 py-1.5 rounded-lg border border-gray-300 hover:bg-gray-100 dark:hover:bg-gray-600 min-h-[36px]"
                    >
                      {u.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
