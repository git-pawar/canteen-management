import React, { useState } from 'react';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';

type ReportType = 'daily-sales' | 'item-popularity' | 'peak-hours' | 'payment-reconciliation' | 'employee-consumption';

export default function AdminReports() {
  const [reportType, setReportType] = useState<ReportType>('daily-sales');
  const [from, setFrom] = useState(new Date(Date.now() - 7 * 86400_000).toISOString().slice(0,10));
  const [to,   setTo  ] = useState(new Date().toISOString().slice(0,10));
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  async function fetchReport() {
    setLoading(true);
    try {
      const params: any = {};
      if (reportType !== 'peak-hours') {
        params.from = `${from}T00:00:00Z`;
        params.to   = `${to}T23:59:59Z`;
      }
      const res = await api.get(`/reports/${reportType}`, { params });
      setData(res.data.data ?? []);
    } catch {
      toast.error('Failed to fetch report');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Reports</h1>

      <div className="card flex flex-wrap gap-4 items-end">
        <div>
          <label className="block text-sm font-medium mb-1">Report Type</label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value as ReportType)}
            className="px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-base"
          >
            <option value="daily-sales">Daily Sales</option>
            <option value="item-popularity">Item Popularity</option>
            <option value="peak-hours">Peak Hours</option>
            <option value="payment-reconciliation">Payment Reconciliation</option>
            <option value="employee-consumption">Employee Consumption</option>
          </select>
        </div>

        {reportType !== 'peak-hours' && (
          <>
            <div>
              <label className="block text-sm font-medium mb-1">From</label>
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)}
                className="px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-base" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">To</label>
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)}
                className="px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-base" />
            </div>
          </>
        )}

        <button onClick={fetchReport} disabled={loading} className="btn-primary px-8">
          {loading ? 'Loading…' : 'Run Report'}
        </button>
      </div>

      {data.length > 0 && (
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-sm" aria-label={`${reportType} report`}>
            <thead className="bg-gray-50 dark:bg-gray-700">
              <tr>
                {Object.keys(data[0]).map((k) => (
                  <th key={k} className="px-4 py-3 text-left font-semibold text-gray-600 dark:text-gray-300 capitalize">
                    {k.replace(/_/g, ' ')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {data.map((row, i) => (
                <tr key={i} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                  {Object.values(row).map((v: any, j) => (
                    <td key={j} className="px-4 py-3 text-gray-700 dark:text-gray-300">
                      {typeof v === 'number' ? v.toLocaleString('en-IN') : String(v ?? '—')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
