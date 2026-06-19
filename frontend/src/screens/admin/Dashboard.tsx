import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';

interface DailyStat {
  total_orders:   string;
  total_revenue:  string;
  total_tax:      string;
  cancelled_orders: string;
}

export default function AdminDashboard() {
  const [stats, setStats]   = useState<DailyStat | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    api.get(`/reports/daily-sales?from=${today}T00:00:00Z&to=${today}T23:59:59Z`)
      .then(({ data }) => setStats(data.data?.[0] ?? null))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const statCards = [
    { label: "Today's Orders",  value: stats?.total_orders ?? '—',  color: 'text-blue-600' },
    { label: "Today's Revenue", value: stats ? `₹${parseFloat(stats.total_revenue).toFixed(2)}` : '—', color: 'text-green-600' },
    { label: 'GST Collected',   value: stats ? `₹${parseFloat(stats.total_tax).toFixed(2)}` : '—',     color: 'text-purple-600' },
    { label: 'Cancelled',       value: stats?.cancelled_orders ?? '—', color: 'text-red-600' },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Dashboard</h1>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((s) => (
          <div key={s.label} className="card">
            <p className="text-sm text-gray-500 dark:text-gray-400">{s.label}</p>
            <p className={`text-3xl font-bold mt-1 ${s.color} ${loading ? 'skeleton h-9 w-24' : ''}`}>
              {loading ? '' : s.value}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
