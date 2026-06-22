import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';
import Modal from '../../components/admin/Modal';
import PageHeader from '../../components/admin/PageHeader';
import { PlusIcon, MagnifyingGlassIcon, PencilIcon } from '@heroicons/react/24/outline';

interface User {
  id: string; fullName: string; email: string; phone?: string;
  role: string; status: string; department?: string; designation?: string;
  employeeCode?: string; createdAt: string;
}

const ROLE_BADGE: Record<string, string> = {
  admin:    'bg-purple-100 text-purple-700',
  operator: 'bg-blue-100 text-blue-700',
  employee: 'bg-gray-100 text-gray-600',
};

const BLANK = {
  fullName: '', email: '', phone: '', password: '',
  role: 'employee', department: '', designation: '', employeeCode: '',
};

export default function AdminUsers() {
  const [users,   setUsers]   = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search,  setSearch]  = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editUser,  setEditUser]  = useState<any>(BLANK);
  const [saving,    setSaving]    = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/users', {
        params: { limit: 100, ...(roleFilter ? { role: roleFilter } : {}), ...(search ? { q: search } : {}) },
      });
      setUsers(data.users);
    } catch { toast.error('Failed to load users'); }
    finally { setLoading(false); }
  }, [search, roleFilter]);

  useEffect(() => { load(); }, [load]);

  async function saveUser(e: React.FormEvent) {
    e.preventDefault(); setSaving(true);
    try {
      if (editUser.id) {
        const { password, ...rest } = editUser;
        await api.patch(`/users/${editUser.id}`, rest);
        toast.success('User updated');
      } else {
        await api.post('/users', editUser);
        toast.success('User created');
      }
      setShowModal(false); load();
    } catch (err: any) {
      toast.error(err.response?.data?.message ?? 'Save failed');
    } finally { setSaving(false); }
  }

  async function toggleStatus(user: User) {
    const next = user.status === 'active' ? 'inactive' : 'active';
    try {
      await api.patch(`/users/${user.id}`, { status: next });
      setUsers((prev) => prev.map((u) => u.id === user.id ? { ...u, status: next } : u));
      toast.success(`User ${next}`);
    } catch { toast.error('Failed'); }
  }

  function openAdd()         { setEditUser(BLANK);   setShowModal(true); }
  function openEdit(u: User) { setEditUser({ ...u, password: '' }); setShowModal(true); }

  return (
    <div className="space-y-5">
      <PageHeader
        title="User Management"
        subtitle={`${users.length} users`}
        action={
          <button onClick={openAdd} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-500 text-white text-sm font-medium hover:bg-brand-600">
            <PlusIcon className="w-4 h-4" /> Add User
          </button>
        }
      />

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name…"
            className="input w-full pl-9" />
        </div>
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="input">
          <option value="">All Roles</option>
          <option value="admin">Admin</option>
          <option value="operator">Operator</option>
          <option value="employee">Employee</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">{[1,2,3,4,5].map((i) => <div key={i} className="h-12 bg-gray-100 dark:bg-gray-700 rounded-xl animate-pulse" />)}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm" aria-label="Users table">
              <thead className="bg-gray-50 dark:bg-gray-700/50 border-b border-gray-200 dark:border-gray-700">
                <tr>
                  {['Employee','Email','Phone','Role','Department','Status','Joined','Actions'].map((h) => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30 group">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
                          {u.fullName[0]?.toUpperCase()}
                        </div>
                        <div>
                          <p className="font-medium text-gray-900 dark:text-white">{u.fullName}</p>
                          {u.employeeCode && <p className="text-xs text-gray-400">{u.employeeCode}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-500 dark:text-gray-400">{u.email}</td>
                    <td className="px-4 py-3 text-gray-500 dark:text-gray-400">{u.phone ?? '—'}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${ROLE_BADGE[u.role] ?? 'bg-gray-100'}`}>{u.role}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-500">{u.department ?? '—'}</td>
                    <td className="px-4 py-3">
                      <button onClick={() => toggleStatus(u)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${u.status === 'active' ? 'bg-green-100 text-green-700 hover:bg-green-200' : 'bg-red-100 text-red-700 hover:bg-red-200'}`}>
                        {u.status}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                      {new Date(u.createdAt).toLocaleDateString('en-IN')}
                    </td>
                    <td className="px-4 py-3">
                      <button onClick={() => openEdit(u)}
                        className="p-1.5 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/30 text-blue-500 opacity-0 group-hover:opacity-100 transition-opacity">
                        <PencilIcon className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {users.length === 0 && <p className="text-center text-gray-400 py-12">No users found</p>}
          </div>
        )}
      </div>

      {/* Modal */}
      <Modal open={showModal} onClose={() => setShowModal(false)} title={editUser.id ? 'Edit User' : 'Add User'}>
        <form onSubmit={saveUser} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Full Name *</label>
              <input required value={editUser.fullName} onChange={(e) => setEditUser((p: any) => ({ ...p, fullName: e.target.value }))} className="input w-full" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Email *</label>
              <input required type="email" value={editUser.email} onChange={(e) => setEditUser((p: any) => ({ ...p, email: e.target.value }))} className="input w-full" disabled={!!editUser.id} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Phone</label>
              <input value={editUser.phone ?? ''} onChange={(e) => setEditUser((p: any) => ({ ...p, phone: e.target.value }))} className="input w-full" />
            </div>
            {!editUser.id && (
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Password *</label>
                <input required type="password" value={editUser.password} onChange={(e) => setEditUser((p: any) => ({ ...p, password: e.target.value }))} className="input w-full" />
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Role</label>
              <select value={editUser.role} onChange={(e) => setEditUser((p: any) => ({ ...p, role: e.target.value }))} className="input w-full">
                <option value="employee">Employee</option>
                <option value="operator">Operator</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Employee Code</label>
              <input value={editUser.employeeCode ?? ''} onChange={(e) => setEditUser((p: any) => ({ ...p, employeeCode: e.target.value }))} className="input w-full" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Department</label>
              <input value={editUser.department ?? ''} onChange={(e) => setEditUser((p: any) => ({ ...p, department: e.target.value }))} className="input w-full" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Designation</label>
              <input value={editUser.designation ?? ''} onChange={(e) => setEditUser((p: any) => ({ ...p, designation: e.target.value }))} className="input w-full" />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2 border-t border-gray-100 dark:border-gray-700">
            <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 rounded-xl border border-gray-300 text-sm font-medium hover:bg-gray-50 dark:border-gray-600">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-brand-500 text-white text-sm font-medium disabled:opacity-50">
              {saving ? 'Saving…' : editUser.id ? 'Update User' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
