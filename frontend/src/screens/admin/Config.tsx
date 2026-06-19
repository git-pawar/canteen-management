import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';

export default function AdminConfig() {
  const [configs, setConfigs] = useState<Array<{key: string; value: any; description?: string}>>([]);
  const [editing, setEditing] = useState<Record<string, string>>({});

  useEffect(() => {
    api.get('/config').then(({ data }) => setConfigs(data.configs)).catch(() => {});
  }, []);

  async function save(key: string) {
    try {
      let value: any = editing[key];
      try { value = JSON.parse(value); } catch { /* keep as string */ }
      await api.patch(`/config/${key}`, { value });
      toast.success(`${key} updated`);
      setConfigs((prev) => prev.map((c) => c.key === key ? { ...c, value } : c));
      setEditing((prev) => { const n = {...prev}; delete n[key]; return n; });
    } catch {
      toast.error('Failed to save config');
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white">System Configuration</h1>
      <div className="card space-y-3">
        {configs.map((c) => (
          <div key={c.key} className="flex items-center gap-3 py-2 border-b border-gray-100 dark:border-gray-700 last:border-0">
            <div className="flex-1">
              <p className="font-mono text-sm text-brand-600 dark:text-brand-400">{c.key}</p>
              {c.description && <p className="text-xs text-gray-400">{c.description}</p>}
            </div>
            <input
              value={editing[c.key] !== undefined ? editing[c.key] : JSON.stringify(c.value)}
              onChange={(e) => setEditing((prev) => ({...prev, [c.key]: e.target.value}))}
              className="px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-base w-48 font-mono"
              aria-label={`Value for ${c.key}`}
            />
            {editing[c.key] !== undefined && (
              <button onClick={() => save(c.key)} className="btn-primary text-sm px-4 min-h-[40px]">Save</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
