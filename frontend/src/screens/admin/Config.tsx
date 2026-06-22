import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';
import PageHeader from '../../components/admin/PageHeader';
import { CheckIcon, PencilIcon } from '@heroicons/react/24/outline';

// Human-readable metadata for each config key
const CONFIG_META: Record<string, { label: string; description: string; type: 'text' | 'number' | 'select'; options?: string[]; group: string; }> = {
  'canteen.name':             { label: 'Canteen Name',          description: 'Displayed on receipts and the kiosk screen',      type: 'text',   group: 'Canteen Details' },
  'canteen.address':          { label: 'Address',               description: 'Printed on customer receipts',                    type: 'text',   group: 'Canteen Details' },
  'canteen.gstin':            { label: 'GSTIN',                 description: 'GST Identification Number for tax invoices',       type: 'text',   group: 'Canteen Details' },
  'tax.cgst_rate':            { label: 'CGST Rate (%)',         description: 'Central GST percentage applied to orders',         type: 'number', group: 'Tax Settings' },
  'tax.sgst_rate':            { label: 'SGST Rate (%)',         description: 'State GST percentage applied to orders',           type: 'number', group: 'Tax Settings' },
  'kiosk.idle_timeout_secs':  { label: 'Idle Timeout (seconds)', description: 'Auto-logout after inactivity on kiosk',          type: 'number', group: 'Kiosk Behaviour' },
  'kiosk.rfid_lockout_secs':  { label: 'RFID Lockout (seconds)', description: 'Duration to lock a card after 5 failed scans',   type: 'number', group: 'Kiosk Behaviour' },
  'printer.paper_width_mm':   { label: 'Paper Width (mm)',      description: '58mm or 80mm thermal roll',                       type: 'select', options: ['58','80'], group: 'Printer' },
  'payment.gateway':          { label: 'Payment Gateway',       description: 'Active gateway for UPI/card payments',             type: 'select', options: ['razorpay','payu','stripe'], group: 'Payments' },
  'session.access_token_ttl': { label: 'Access Token TTL (s)',  description: 'JWT access token lifetime in seconds (default 900)', type: 'number', group: 'Security' },
  'session.refresh_token_ttl':{ label: 'Refresh Token TTL (s)', description: 'Refresh token lifetime in seconds (default 30 days)', type: 'number', group: 'Security' },
};

interface ConfigEntry { key: string; value: any; description?: string; updatedAt?: string; }

function rawToDisplay(key: string, value: any): string {
  if (typeof value === 'string') return value.replace(/^"|"$/g, '');
  return String(value);
}

function displayToPayload(meta: (typeof CONFIG_META)[string] | undefined, display: string): any {
  if (!meta) return display;
  if (meta.type === 'number') return Number(display);
  return display;
}

export default function AdminConfig() {
  const [configs,  setConfigs]  = useState<ConfigEntry[]>([]);
  const [editing,  setEditing]  = useState<Record<string, string>>({});
  const [saving,   setSaving]   = useState<Record<string, boolean>>({});
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    api.get('/config')
      .then(({ data }) => setConfigs(data.configs ?? []))
      .catch(() => toast.error('Failed to load settings'))
      .finally(() => setLoading(false));
  }, []);

  async function save(key: string) {
    const meta    = CONFIG_META[key];
    const display = editing[key];
    const payload = displayToPayload(meta, display);

    setSaving((p) => ({ ...p, [key]: true }));
    try {
      await api.patch(`/config/${key}`, { value: payload });
      toast.success(`${meta?.label ?? key} saved`);
      setConfigs((prev) => prev.map((c) => c.key === key ? { ...c, value: payload } : c));
      setEditing((prev) => { const n = { ...prev }; delete n[key]; return n; });
    } catch { toast.error('Failed to save'); }
    finally { setSaving((p) => ({ ...p, [key]: false })); }
  }

  // Group configs
  const groups: Record<string, ConfigEntry[]> = {};
  for (const c of configs) {
    const group = CONFIG_META[c.key]?.group ?? 'Other';
    if (!groups[group]) groups[group] = [];
    groups[group].push(c);
  }

  return (
    <div className="space-y-6">
      <PageHeader title="System Settings" subtitle="Configure canteen, taxes, printer, and kiosk behaviour" />

      {loading ? (
        <div className="space-y-4">{[1,2,3,4].map((i) => <div key={i} className="h-32 bg-gray-100 dark:bg-gray-800 rounded-2xl animate-pulse" />)}</div>
      ) : (
        Object.entries(groups).map(([groupName, items]) => (
          <div key={groupName} className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
            {/* Group header */}
            <div className="px-5 py-3 bg-gray-50 dark:bg-gray-700/50 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">{groupName}</h2>
            </div>

            <div className="divide-y divide-gray-100 dark:divide-gray-700">
              {items.map((c) => {
                const meta     = CONFIG_META[c.key];
                const isEditing = editing[c.key] !== undefined;
                const display   = rawToDisplay(c.key, c.value);
                const currentEdit = editing[c.key] ?? display;

                return (
                  <div key={c.key} className="px-5 py-4 flex items-center gap-4">
                    {/* Label & description */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 dark:text-white">
                        {meta?.label ?? c.key}
                      </p>
                      <p className="text-xs text-gray-400 mt-0.5">{meta?.description ?? c.key}</p>
                    </div>

                    {/* Input */}
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {!isEditing ? (
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-mono text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 px-3 py-1.5 rounded-lg min-w-[80px] text-right">
                            {display}
                          </span>
                          <button onClick={() => setEditing((p) => ({ ...p, [c.key]: display }))}
                            className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-400 hover:text-brand-500">
                            <PencilIcon className="w-4 h-4" />
                          </button>
                        </div>
                      ) : meta?.type === 'select' ? (
                        <>
                          <select value={currentEdit} onChange={(e) => setEditing((p) => ({ ...p, [c.key]: e.target.value }))}
                            className="input text-sm min-w-[120px]">
                            {meta.options?.map((o) => <option key={o} value={o}>{o}</option>)}
                          </select>
                          <button onClick={() => save(c.key)} disabled={saving[c.key]}
                            className="p-1.5 rounded-lg bg-brand-500 text-white hover:bg-brand-600 disabled:opacity-50">
                            <CheckIcon className="w-4 h-4" />
                          </button>
                          <button onClick={() => setEditing((p) => { const n={...p}; delete n[c.key]; return n; })}
                            className="text-xs text-gray-400 hover:text-gray-600">Cancel</button>
                        </>
                      ) : (
                        <>
                          <input
                            type={meta?.type === 'number' ? 'number' : 'text'}
                            value={currentEdit}
                            onChange={(e) => setEditing((p) => ({ ...p, [c.key]: e.target.value }))}
                            onKeyDown={(e) => e.key === 'Enter' && save(c.key)}
                            className="input text-sm w-40"
                            autoFocus
                          />
                          <button onClick={() => save(c.key)} disabled={saving[c.key]}
                            className="p-1.5 rounded-lg bg-brand-500 text-white hover:bg-brand-600 disabled:opacity-50">
                            <CheckIcon className="w-4 h-4" />
                          </button>
                          <button onClick={() => setEditing((p) => { const n={...p}; delete n[c.key]; return n; })}
                            className="text-xs text-gray-400 hover:text-gray-600">Cancel</button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
