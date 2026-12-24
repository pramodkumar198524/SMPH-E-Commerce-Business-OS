import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  Landmark,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  BankReconciliationEntry,
  PublicStoreSettings,
  ReconMode,
  ReconStatus,
} from '../types/commerce';
import { exportBankReconExcel, formatINR } from '../utils/commerceHelpers';

interface BankReconciliationCardProps {
  entries: BankReconciliationEntry[];
  settings: PublicStoreSettings;
  onCreateEntry?: (payload: {
    dateStr: string;
    mode: ReconMode;
    referenceUtr: string;
    expectedAmount: number;
    settledAmount: number;
    note?: string;
  }) => Promise<boolean>;
  onUpdateStatus?: (entry: BankReconciliationEntry, status: ReconStatus) => Promise<boolean>;
  onDeleteEntry?: (id: string) => Promise<void>;
}

const MODE_LABELS: Record<ReconMode, string> = {
  upi: 'UPI Settlement',
  bank_neft: 'Bank NEFT / IMPS',
  card: 'Card Terminal',
  pg_settlement: 'PG Settlement',
};

const STATUS_CLS: Record<ReconStatus, string> = {
  matched: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  mismatch: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const BankReconciliationCard: React.FC<BankReconciliationCardProps> = ({
  entries,
  settings,
  onCreateEntry,
  onUpdateStatus,
  onDeleteEntry,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [mode, setMode] = useState<ReconMode>('upi');
  const [referenceUtr, setReferenceUtr] = useState('');
  const [expectedAmount, setExpectedAmount] = useState('');
  const [settledAmount, setSettledAmount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const summary = useMemo(() => {
    let expected = 0;
    let settled = 0;
    let mismatchCount = 0;
    entries.forEach((e) => {
      expected += e.expectedAmount;
      settled += e.settledAmount;
      if (e.status === 'mismatch') mismatchCount += 1;
    });
    return {
      expected,
      settled,
      diff: settled - expected,
      mismatchCount,
    };
  }, [entries]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateEntry) return;
    const exp = Number(expectedAmount) || 0;
    const set = Number(settledAmount) || 0;
    if (!referenceUtr.trim() || (exp <= 0 && set <= 0)) {
      setNotice('Enter UTR/Ref and expected or settled amount.');
      return;
    }
    setSaving(true);
    setNotice('');
    try {
      const ok = await onCreateEntry({
        dateStr,
        mode,
        referenceUtr: referenceUtr.trim(),
        expectedAmount: exp,
        settledAmount: set,
        note: note.trim() || undefined,
      });
      if (ok) {
        setReferenceUtr('');
        setExpectedAmount('');
        setSettledAmount('');
        setNote('');
        setNotice('Settlement entry recorded.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
      <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-stone-50/70">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-900 text-white flex items-center justify-center shrink-0">
            <Landmark className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              Bank & UPI Settlement Reconciliation
            </h3>
            <p className="text-[11px] text-stone-500 tabular-nums">
              {entries.length} batch(es) · Settled {formatINR(summary.settled)} /{' '}
              {formatINR(summary.expected)}
              {summary.mismatchCount > 0 && (
                <span className="ml-1.5 text-rose-700 font-semibold">
                  · {summary.mismatchCount} mismatch
                </span>
              )}
            </p>
          </div>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-stone-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
          )}
        </button>

        <button
          type="button"
          disabled={entries.length === 0}
          onClick={() => exportBankReconExcel(entries, settings)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Export Recon Excel
        </button>
      </div>

      {expanded && (
        <div className="p-4 space-y-4 border-t border-stone-200">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-lg border border-stone-200 bg-stone-50">
              <p className="text-[11px] text-stone-500">Expected Total</p>
              <p className="text-base font-bold text-stone-900 tabular-nums">
                {formatINR(summary.expected)}
              </p>
            </div>
            <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/60">
              <p className="text-[11px] text-emerald-700">Settled in Bank</p>
              <p className="text-base font-bold text-emerald-900 tabular-nums">
                {formatINR(summary.settled)}
              </p>
            </div>
            <div
              className={`p-3 rounded-lg border ${
                Math.abs(summary.diff) < 1
                  ? 'border-stone-200 bg-stone-50'
                  : 'border-rose-200 bg-rose-50/70'
              }`}
            >
              <p className="text-[11px] text-stone-600">Net Variance</p>
              <p
                className={`text-base font-bold tabular-nums ${
                  Math.abs(summary.diff) < 1
                    ? 'text-emerald-800'
                    : summary.diff < 0
                      ? 'text-rose-700'
                      : 'text-amber-800'
                }`}
              >
                {summary.diff >= 0 ? '+' : ''}
                {formatINR(summary.diff)}
              </p>
            </div>
          </div>

          {onCreateEntry && (
            <form
              onSubmit={handleAdd}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 bg-stone-50 p-3 rounded-lg border border-stone-200"
            >
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                required
                className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg"
              />
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as ReconMode)}
                className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg"
              >
                {Object.entries(MODE_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {lbl}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={referenceUtr}
                onChange={(e) => setReferenceUtr(e.target.value)}
                placeholder="UTR / Batch Ref *"
                required
                className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg"
              />
              <input
                type="number"
                step="0.01"
                min="0"
                value={expectedAmount}
                onChange={(e) => setExpectedAmount(e.target.value)}
                placeholder="Expected ₹"
                className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg tabular-nums"
              />
              <input
                type="number"
                step="0.01"
                min="0"
                value={settledAmount}
                onChange={(e) => setSettledAmount(e.target.value)}
                placeholder="Settled ₹"
                className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg tabular-nums"
              />
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Log Batch'}
              </button>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional note (e.g., MDR fee ₹12, bank holiday delay)"
                className="sm:col-span-2 lg:col-span-6 px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg"
              />
            </form>
          )}

          {notice && (
            <p className="text-xs font-medium text-emerald-800 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {notice}
            </p>
          )}

          {entries.length === 0 ? (
            <p className="text-center text-xs text-stone-500 py-4">
              No bank or UPI settlement entries logged yet.
            </p>
          ) : (
            <div className="overflow-x-auto border border-stone-200 rounded-lg">
              <table className="w-full text-xs">
                <thead className="bg-stone-50 text-stone-600 border-b border-stone-200">
                  <tr>
                    <th className="text-left px-3 py-2 font-semibold">Date</th>
                    <th className="text-left px-3 py-2 font-semibold">Mode</th>
                    <th className="text-left px-3 py-2 font-semibold">UTR / Ref</th>
                    <th className="text-right px-3 py-2 font-semibold">Expected</th>
                    <th className="text-right px-3 py-2 font-semibold">Settled</th>
                    <th className="text-right px-3 py-2 font-semibold">Diff</th>
                    <th className="text-left px-3 py-2 font-semibold">Status</th>
                    <th className="text-right px-3 py-2 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {entries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-stone-50/70">
                      <td className="px-3 py-2 whitespace-nowrap text-stone-700">
                        {entry.dateStr}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap font-medium text-stone-800">
                        {MODE_LABELS[entry.mode]}
                      </td>
                      <td className="px-3 py-2">
                        <span className="font-mono font-semibold text-stone-900">
                          {entry.referenceUtr}
                        </span>
                        {entry.note && (
                          <p className="text-[11px] text-stone-500 truncate max-w-[180px]">
                            {entry.note}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-stone-700">
                        {formatINR(entry.expectedAmount)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums font-semibold text-stone-900">
                        {formatINR(entry.settledAmount)}
                      </td>
                      <td
                        className={`px-3 py-2 text-right tabular-nums font-semibold ${
                          Math.abs(entry.difference) < 1
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {entry.difference >= 0 ? '+' : ''}
                        {formatINR(entry.difference)}
                      </td>
                      <td className="px-3 py-2">
                        {onUpdateStatus ? (
                          <select
                            value={entry.status}
                            onChange={(e) =>
                              onUpdateStatus(entry, e.target.value as ReconStatus)
                            }
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${STATUS_CLS[entry.status]}`}
                          >
                            <option value="matched">Matched</option>
                            <option value="pending">Pending</option>
                            <option value="mismatch">Mismatch</option>
                          </select>
                        ) : (
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${STATUS_CLS[entry.status]}`}
                          >
                            {entry.status}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {onDeleteEntry && (
                          <button
                            type="button"
                            onClick={() => onDeleteEntry(entry.id)}
                            className="p-1 text-stone-400 hover:text-rose-700 rounded"
                            title="Delete entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
