import React, { useEffect, useState, useRef, useCallback } from 'react';
import { api } from '../../lib/api';
import toast from 'react-hot-toast';
import PageHeader from '../../components/admin/PageHeader';
import Modal from '../../components/admin/Modal';
import { PlusIcon, MagnifyingGlassIcon, SignalIcon, NoSymbolIcon, CheckCircleIcon } from '@heroicons/react/24/outline';

interface Employee { id: string; fullName: string; email: string; employeeCode?: string; }
interface RfidCard { id: string; status: string; issuedAt: string; expiresAt?: string; lastUsedAt?: string; notes?: string; }

const STATUS_BADGE: Record<string, string> = {
  active:   'bg-green-100 text-green-700',
  inactive: 'bg-gray-100 text-gray-500',
  blocked:  'bg-red-100 text-red-700',
  expired:  'bg-orange-100 text-orange-700',
  lost:     'bg-yellow-100 text-yellow-700',
};

export default function AdminRfid() {
  const [employees,    setEmployees]    = useState<Employee[]>([]);
  const [selectedEmp,  setSelectedEmp]  = useState<Employee | null>(null);
  const [empCards,     setEmpCards]     = useState<RfidCard[]>([]);
  const [empSearch,    setEmpSearch]    = useState('');
  const [loadingCards, setLoadingCards] = useState(false);
  const [showIssue,    setShowIssue]    = useState(false);
  const [saving,       setSaving]       = useState(false);

  // Scan state
  const [scanning,     setScanning]     = useState(false);
  const [scannedUid,   setScannedUid]   = useState('');
  const [issueForm,    setIssueForm]    = useState({ empId: '', rawUid: '', expiresAt: '', notes: '' });
  const scanInputRef = useRef<HTMLInputElement>(null);

  // Load employees
  useEffect(() => {
    api.get('/users', { params: { role: 'employee', limit: 200 } })
      .then(({ data }) => setEmployees(data.users ?? []))
      .catch(() => toast.error('Failed to load employees'));
  }, []);

  // Load cards when employee selected
  const loadCards = useCallback(async (empId: string) => {
    setLoadingCards(true);
    try {
      const { data } = await api.get(`/rfid/employee/${empId}`);
      setEmpCards(data.cards ?? []);
    } catch { toast.error('Failed to load cards'); }
    finally { setLoadingCards(false); }
  }, []);

  function selectEmployee(emp: Employee) {
    setSelectedEmp(emp);
    setIssueForm((p) => ({ ...p, empId: emp.id }));
    loadCards(emp.id);
  }

  // ── Live scan capture ──────────────────────────────────────
  // When scanning=true, focus a hidden input that captures keystrokes.
  // The RFID reader in keyboard-emulation mode types the UID + Enter.
  useEffect(() => {
    if (scanning && scanInputRef.current) {
      scanInputRef.current.focus();
      scanInputRef.current.value = '';
    }
  }, [scanning]);

  function handleScanInput(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      const uid = (e.target as HTMLInputElement).value.trim();
      if (uid) {
        setScannedUid(uid);
        setIssueForm((p) => ({ ...p, rawUid: uid }));
        setScanning(false);
        toast.success(`Card UID captured: ${uid}`);
      }
    }
  }

  // ── Issue card ─────────────────────────────────────────────
  async function issueCard(e: React.FormEvent) {
    e.preventDefault();
    if (!issueForm.rawUid) { toast.error('Please scan or enter a card UID'); return; }
    if (!issueForm.empId)  { toast.error('Please select an employee'); return; }
    setSaving(true);
    try {
      await api.post('/rfid/issue', {
        rawUid:     issueForm.rawUid,
        employeeId: issueForm.empId,
        expiresAt:  issueForm.expiresAt ? new Date(issueForm.expiresAt).toISOString() : undefined,
        notes:      issueForm.notes || undefined,
      });
      toast.success('Card issued successfully');
      setShowIssue(false);
      setScannedUid('');
      setIssueForm((p) => ({ ...p, rawUid: '', expiresAt: '', notes: '' }));
      if (selectedEmp) loadCards(selectedEmp.id);
    } catch (err: any) {
      toast.error(err.response?.data?.message ?? 'Failed to issue card');
    } finally { setSaving(false); }
  }

  // ── Block / Unblock card ──────────────────────────────────
  async function setCardStatus(cardId: string, status: string, reason?: string) {
    try {
      await api.patch(`/rfid/${cardId}/status`, { status, reason });
      toast.success(`Card ${status}`);
      if (selectedEmp) loadCards(selectedEmp.id);
    } catch { toast.error('Failed to update card'); }
  }

  const filteredEmps = employees.filter((e) =>
    e.fullName.toLowerCase().includes(empSearch.toLowerCase()) ||
    e.email.toLowerCase().includes(empSearch.toLowerCase()) ||
    (e.employeeCode ?? '').toLowerCase().includes(empSearch.toLowerCase()),
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="RFID Card Management"
        subtitle="Issue, manage and track employee RFID cards"
        action={
          <button onClick={() => { setShowIssue(true); setScannedUid(''); setIssueForm((p) => ({ ...p, rawUid: '' })); }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-500 text-white text-sm font-medium hover:bg-brand-600">
            <PlusIcon className="w-4 h-4" /> Issue Card
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* ── Employee list ───────────────────────────────── */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-700">
            <h2 className="font-semibold text-gray-900 dark:text-white text-sm mb-2">Select Employee</h2>
            <div className="relative">
              <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input value={empSearch} onChange={(e) => setEmpSearch(e.target.value)}
                placeholder="Search employees…" className="input w-full pl-9 text-xs" />
            </div>
          </div>
          <div className="overflow-y-auto max-h-[500px]">
            {filteredEmps.length === 0 ? (
              <p className="text-center text-gray-400 py-8 text-sm">No employees found</p>
            ) : filteredEmps.map((emp) => (
              <button key={emp.id} onClick={() => selectEmployee(emp)}
                className={`w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors border-b border-gray-50 dark:border-gray-700/50 ${selectedEmp?.id === emp.id ? 'bg-brand-50 dark:bg-brand-900/20 border-l-2 border-l-brand-500' : ''}`}>
                <div className="w-8 h-8 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
                  {emp.fullName[0]?.toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{emp.fullName}</p>
                  <p className="text-xs text-gray-400 truncate">{emp.employeeCode ?? emp.email}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* ── Card list ───────────────────────────────────── */}
        <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          {!selectedEmp ? (
            <div className="flex flex-col items-center justify-center h-64 text-gray-400">
              <SignalIcon className="w-12 h-12 mb-3 opacity-30" />
              <p className="font-medium">Select an employee</p>
              <p className="text-sm">to view their RFID cards</p>
            </div>
          ) : (
            <>
              <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between">
                <div>
                  <h2 className="font-semibold text-gray-900 dark:text-white">{selectedEmp.fullName}</h2>
                  <p className="text-xs text-gray-400">{empCards.length} card{empCards.length !== 1 ? 's' : ''} registered</p>
                </div>
                <button
                  onClick={() => { setIssueForm((p) => ({ ...p, empId: selectedEmp.id, rawUid: '', expiresAt: '', notes: '' })); setShowIssue(true); }}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-brand-50 text-brand-600 text-xs font-medium hover:bg-brand-100"
                >
                  <PlusIcon className="w-3.5 h-3.5" /> Issue Card
                </button>
              </div>

              {loadingCards ? (
                <div className="p-5 space-y-3">{[1,2,3].map((i) => <div key={i} className="h-16 bg-gray-100 dark:bg-gray-700 rounded-xl animate-pulse" />)}</div>
              ) : empCards.length === 0 ? (
                <div className="text-center py-12 text-gray-400">
                  <p className="font-medium">No cards issued</p>
                  <p className="text-sm mt-1">Click "Issue Card" to add one</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 dark:bg-gray-700/50">
                      <tr>
                        {['Status','Issued','Expires','Last Used','Notes','Actions'].map((h) => (
                          <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                      {empCards.map((card) => (
                        <tr key={card.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/30">
                          <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${STATUS_BADGE[card.status] ?? 'bg-gray-100'}`}>
                              {card.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">
                            {new Date(card.issuedAt).toLocaleDateString('en-IN')}
                          </td>
                          <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">
                            {card.expiresAt ? new Date(card.expiresAt).toLocaleDateString('en-IN') : '—'}
                          </td>
                          <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">
                            {card.lastUsedAt ? new Date(card.lastUsedAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : 'Never'}
                          </td>
                          <td className="px-4 py-3 text-gray-400 text-xs max-w-[120px] truncate">{card.notes ?? '—'}</td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1">
                              {card.status === 'active' ? (
                                <button onClick={() => { const r = prompt('Reason for blocking?'); if (r !== null) setCardStatus(card.id, 'blocked', r); }}
                                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 text-red-600 text-xs hover:bg-red-100"
                                  title="Block card">
                                  <NoSymbolIcon className="w-3.5 h-3.5" /> Block
                                </button>
                              ) : card.status === 'blocked' ? (
                                <button onClick={() => setCardStatus(card.id, 'active')}
                                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-green-50 text-green-600 text-xs hover:bg-green-100"
                                  title="Activate card">
                                  <CheckCircleIcon className="w-3.5 h-3.5" /> Unblock
                                </button>
                              ) : null}
                              {card.status !== 'lost' && (
                                <button onClick={() => setCardStatus(card.id, 'lost', 'Reported lost')}
                                  className="px-2 py-1 rounded-lg bg-yellow-50 text-yellow-600 text-xs hover:bg-yellow-100">
                                  Lost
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
            </>
          )}
        </div>
      </div>

      {/* ── Issue Card Modal ───────────────────────────────────── */}
      <Modal open={showIssue} onClose={() => { setShowIssue(false); setScanning(false); }} title="Issue RFID Card">
        <form onSubmit={issueCard} className="space-y-5">

          {/* Employee selector */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Employee *</label>
            <select required value={issueForm.empId} onChange={(e) => setIssueForm((p) => ({ ...p, empId: e.target.value }))} className="input w-full">
              <option value="">Select employee…</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>{emp.fullName} — {emp.employeeCode ?? emp.email}</option>
              ))}
            </select>
          </div>

          {/* Card UID — scan or type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Card UID *</label>

            {/* Hidden input that captures RFID keystrokes when scanning */}
            <input
              ref={scanInputRef}
              className="sr-only"
              onKeyDown={handleScanInput}
              readOnly={false}
              aria-hidden="true"
              tabIndex={-1}
            />

            {scannedUid ? (
              /* ── Scan captured ── */
              <div className="flex items-center gap-3 p-3 rounded-xl bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-700">
                <CheckCircleIcon className="w-5 h-5 text-green-600 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-green-700 dark:text-green-400">Card captured</p>
                  <p className="text-xs font-mono text-green-600 dark:text-green-500 truncate">{scannedUid}</p>
                </div>
                <button type="button" onClick={() => { setScannedUid(''); setIssueForm((p) => ({ ...p, rawUid: '' })); }}
                  className="text-xs text-green-600 underline">Re-scan</button>
              </div>
            ) : scanning ? (
              /* ── Scanning mode ── */
              <div className="flex flex-col items-center gap-3 p-6 rounded-xl border-2 border-dashed border-brand-400 bg-brand-50 dark:bg-brand-900/20"
                onClick={() => scanInputRef.current?.focus()}>
                <div className="w-14 h-14 rounded-full bg-brand-100 dark:bg-brand-900/40 flex items-center justify-center">
                  <SignalIcon className="w-7 h-7 text-brand-500 animate-pulse" />
                </div>
                <p className="font-semibold text-brand-700 dark:text-brand-300">Waiting for card tap…</p>
                <p className="text-sm text-brand-500">Hold the RFID card near the reader</p>
                <button type="button" onClick={() => setScanning(false)}
                  className="text-sm text-gray-500 underline mt-1">Cancel scan</button>
              </div>
            ) : (
              /* ── Default: scan button + manual entry ── */
              <div className="space-y-2">
                <button type="button" onClick={() => setScanning(true)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-brand-400 hover:text-brand-600 transition-colors text-sm font-medium">
                  <SignalIcon className="w-5 h-5" />
                  Click here then tap card on reader
                </button>
                <div className="flex items-center gap-2 text-xs text-gray-400">
                  <div className="flex-1 h-px bg-gray-200 dark:bg-gray-700" />
                  <span>or type manually</span>
                  <div className="flex-1 h-px bg-gray-200 dark:bg-gray-700" />
                </div>
                <input
                  value={issueForm.rawUid}
                  onChange={(e) => { setIssueForm((p) => ({ ...p, rawUid: e.target.value })); setScannedUid(e.target.value); }}
                  placeholder="Enter card UID manually…"
                  className="input w-full font-mono"
                />
              </div>
            )}
            <p className="text-xs text-gray-400 mt-1">The UID is hashed (SHA-256) before storage — never stored in plain text.</p>
          </div>

          {/* Expiry */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Expires On (optional)</label>
              <input type="date" value={issueForm.expiresAt}
                onChange={(e) => setIssueForm((p) => ({ ...p, expiresAt: e.target.value }))} className="input w-full" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Notes</label>
              <input value={issueForm.notes} onChange={(e) => setIssueForm((p) => ({ ...p, notes: e.target.value }))}
                className="input w-full" placeholder="e.g. Replacement card" />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-gray-100 dark:border-gray-700">
            <button type="button" onClick={() => { setShowIssue(false); setScanning(false); }}
              className="px-4 py-2 rounded-xl border border-gray-300 text-sm font-medium hover:bg-gray-50 dark:border-gray-600">Cancel</button>
            <button type="submit" disabled={saving || !issueForm.rawUid}
              className="px-5 py-2 rounded-xl bg-brand-500 text-white text-sm font-medium disabled:opacity-50 hover:bg-brand-600">
              {saving ? 'Issuing…' : 'Issue Card'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
