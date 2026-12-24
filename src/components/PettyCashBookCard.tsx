import React, { useMemo, useState } from 'react';
import { Banknote, Download, Plus, Trash2 } from 'lucide-react';
import { PettyCashDirection, PettyCashVoucher } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

interface PettyCashBookCardProps {
  vouchers: PettyCashVoucher[];
  isAdmin: boolean;
  onCreateVoucher: (payload: {
    dateStr: string;
    direction: PettyCashDirection;
    category: string;
    amount: number;
    paidTo: string;
    reference?: string;
    note?: string;
  }) => Promise<boolean>;
  onDeleteVoucher: (id: string) => Promise<void>;
}

const CATEGORIES = ['Tea & Snacks', 'Auto / Freight', 'Packing Tape & Bags', 'Cleaning', 'Drawer Float', 'Stationery', 'Misc'];

export function PettyCashBookCard({
  vouchers,
  isAdmin,
  onCreateVoucher,
  onDeleteVoucher,
}: PettyCashBookCardProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [dateStr, setDateStr] = useState(today);
  const [direction, setDirection] = useState<PettyCashDirection>('cash_out');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [amount, setAmount] = useState('');
  const [paidTo, setPaidTo] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const totals = useMemo(() => {
    const cashIn = vouchers.filter((v) => v.direction === 'cash_in').reduce((s, v) => s + v.amount, 0);
    const cashOut = vouchers.filter((v) => v.direction === 'cash_out').reduce((s, v) => s + v.amount, 0);
    return { cashIn, cashOut, balance: Math.round((cashIn - cashOut) * 100) / 100 };
  }, [vouchers]);

  const sorted = useMemo(
    () => [...vouchers].sort((a, b) => b.dateStr.localeCompare(a.dateStr)),
    [vouchers],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!paidTo.trim() || !Number.isFinite(amt) || amt <= 0) {
      setErr('Enter a positive amount and payee/source name.');
      return;
    }
    setErr('');
    setSaving(true);
    const ok = await onCreateVoucher({
      dateStr,
      direction,
      category,
      amount: amt,
      paidTo: paidTo.trim(),
      reference: reference.trim() || undefined,
      note: note.trim() || undefined,
    });
    setSaving(false);
    if (ok) {
      setAmount('');
      setPaidTo('');
      setReference('');
      setNote('');
    }
  };

  const handleExportCsv = () => {
    const header = ['Date', 'Type', 'Category', 'Paid To / From', 'Amount', 'Ref', 'Note'];
    const lines = sorted.map((v) => [
      v.dateStr,
      v.direction === 'cash_in' ? 'CASH IN' : 'CASH OUT',
      `"${v.category.replace(/"/g, '""')}"`,
      `"${v.paidTo.replace(/"/g, '""')}"`,
      v.amount.toFixed(2),
      `"${(v.reference || '').replace(/"/g, '""')}"`,
      `"${(v.note || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [header.join(','), ...lines.map((l) => l.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `petty-cash-log-${today}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
            <Banknote className="w-4 h-4 text-emerald-800" />
            Petty Cash Daily Voucher Logbook
          </h4>
          <p className="text-xs text-stone-500 mt-0.5">
            Track small shop-drawer expenses (tea, auto, packing tape) and cash floats separately from GST bills.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={sorted.length === 0}
          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          CSV
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-2.5">
          <p className="text-[10px] font-medium text-emerald-800">Cash In (Float)</p>
          <p className="text-sm font-bold text-emerald-950 tabular-nums mt-0.5">{formatINR(totals.cashIn)}</p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-2.5">
          <p className="text-[10px] font-medium text-rose-800">Cash Out (Vouchers)</p>
          <p className="text-sm font-bold text-rose-950 tabular-nums mt-0.5">{formatINR(totals.cashOut)}</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-2.5">
          <p className="text-[10px] font-medium text-stone-600">Drawer Net</p>
          <p className={`text-sm font-bold tabular-nums mt-0.5 ${totals.balance >= 0 ? 'text-stone-900' : 'text-rose-700'}`}>
            {formatINR(totals.balance)}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-2 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
          <input
            type="date"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="rounded-lg border border-stone-200 bg-white px-2 py-1.5"
          />
          <select
            value={direction}
            onChange={(e) => setDirection(e.target.value as PettyCashDirection)}
            className="rounded-lg border border-stone-200 bg-white px-2 py-1.5"
          >
            <option value="cash_out">Cash Out</option>
            <option value="cash_in">Cash In</option>
          </select>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-stone-200 bg-white px-2 py-1.5"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount (₹) *"
            className="rounded-lg border border-stone-200 bg-white px-2 py-1.5 tabular-nums"
          />
          <input
            value={paidTo}
            onChange={(e) => setPaidTo(e.target.value)}
            placeholder="Paid to / Source *"
            className="rounded-lg border border-stone-200 bg-white px-2 py-1.5"
          />
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Receipt ref #"
            className="rounded-lg border border-stone-200 bg-white px-2 py-1.5"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Short note (optional)"
            className="flex-1 min-w-[180px] rounded-lg border border-stone-200 bg-white px-2.5 py-1.5"
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-900 px-3 py-1.5 font-semibold text-white hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Add Voucher'}
          </button>
        </div>
        {err && <p className="text-[11px] font-medium text-rose-700">{err}</p>}
      </form>

      {sorted.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-5 text-center text-xs text-stone-500">
          No petty cash vouchers logged yet.
        </div>
      ) : (
        <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
          {sorted.map((v) => (
            <div
              key={v.id}
              className="rounded-lg border border-stone-200 bg-white px-3 py-2 flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-stone-900 truncate">
                  {v.paidTo}{' '}
                  <span className="font-normal text-stone-500">· {v.category}</span>
                </p>
                <p className="text-[10px] text-stone-500 tabular-nums">
                  {v.dateStr}
                  {v.reference ? ` · Ref #${v.reference}` : ''}
                  {v.note ? ` · ${v.note}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`font-bold tabular-nums ${
                    v.direction === 'cash_in' ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {v.direction === 'cash_in' ? '+' : '-'}
                  {formatINR(v.amount)}
                </span>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onDeleteVoucher(v.id)}
                    className="p-1 text-stone-400 hover:text-rose-700"
                    aria-label="Delete voucher"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
