import React, { useMemo, useState } from 'react';
import { Award, Download, Plus, Trash2, X } from 'lucide-react';
import { Order, StaffMember, StaffSalesTarget } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

interface StaffTargetsCardProps {
  targets: StaffSalesTarget[];
  staffMembers: StaffMember[];
  orders: Order[];
  isAdmin: boolean;
  onCreateTarget: (payload: {
    staffId?: string;
    staffName: string;
    monthStr: string;
    targetAmount: number;
    commissionPercent: number;
    manualAchieved?: number;
    note?: string;
  }) => Promise<boolean>;
  onUpdateAchieved: (target: StaffSalesTarget, manualAchieved: number) => Promise<void>;
  onDeleteTarget: (id: string) => Promise<void>;
}

export function StaffTargetsCard({
  targets,
  staffMembers,
  orders,
  isAdmin,
  onCreateTarget,
  onUpdateAchieved,
  onDeleteTarget,
}: StaffTargetsCardProps) {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [monthFilter, setMonthFilter] = useState(currentMonth);
  const [showForm, setShowForm] = useState(false);
  const [staffId, setStaffId] = useState('');
  const [staffName, setStaffName] = useState('');
  const [targetAmount, setTargetAmount] = useState('50000');
  const [commissionPercent, setCommissionPercent] = useState('2.5');
  const [manualAchieved, setManualAchieved] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const leaderboard = useMemo(() => {
    return targets
      .filter((t) => t.monthStr === monthFilter)
      .map((t) => {
        const nameKey = t.staffName.trim().toLowerCase();
        const orderSales = orders
          .filter((o) => {
            if (o.status === 'cancelled') return false;
            const dateIso =
              typeof o.createdAt === 'string'
                ? o.createdAt.slice(0, 7)
                : o.createdAt && typeof (o.createdAt as { toDate?: () => Date }).toDate === 'function'
                  ? (o.createdAt as { toDate: () => Date }).toDate().toISOString().slice(0, 7)
                  : '';
            const matchesMonth = !dateIso || dateIso === t.monthStr;
            const matchesStaff = (o.deliveryBoyName || '').trim().toLowerCase() === nameKey;
            return matchesMonth && matchesStaff;
          })
          .reduce((sum, o) => sum + o.grandTotal, 0);
        const achieved = typeof t.manualAchieved === 'number' ? t.manualAchieved : orderSales;
        const pct = t.targetAmount > 0 ? Math.min(200, Math.round((achieved / t.targetAmount) * 100)) : 0;
        const commission = Math.round(((achieved * t.commissionPercent) / 100) * 100) / 100;
        return { target: t, achieved, pct, commission };
      })
      .sort((a, b) => b.pct - a.pct || b.achieved - a.achieved);
  }, [targets, orders, monthFilter]);

  const totalCommission = leaderboard.reduce((s, r) => s + r.commission, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const tAmt = Number(targetAmount);
    const cPct = Number(commissionPercent);
    if (!staffName.trim() || !Number.isFinite(tAmt) || tAmt <= 0 || !Number.isFinite(cPct) || cPct < 0 || cPct > 50) {
      setErr('Enter staff name, positive target amount, and commission 0–50%.');
      return;
    }
    setErr('');
    setSaving(true);
    const ok = await onCreateTarget({
      staffId: staffId || undefined,
      staffName: staffName.trim(),
      monthStr: monthFilter,
      targetAmount: tAmt,
      commissionPercent: cPct,
      manualAchieved: manualAchieved.trim() !== '' ? Math.max(0, Number(manualAchieved) || 0) : undefined,
      note: note.trim() || undefined,
    });
    setSaving(false);
    if (ok) {
      setStaffId('');
      setStaffName('');
      setManualAchieved('');
      setNote('');
      setShowForm(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['Month', 'Staff', 'Target', 'Achieved', 'Progress %', 'Commission %', 'Commission Payout'];
    const rows = leaderboard.map((r) => [
      r.target.monthStr,
      `"${r.target.staffName.replace(/"/g, '""')}"`,
      r.target.targetAmount.toFixed(2),
      r.achieved.toFixed(2),
      r.pct,
      r.target.commissionPercent,
      r.commission.toFixed(2),
    ]);
    const csv = [header.join(','), ...rows.map((l) => l.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `staff-commissions-${monthFilter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-amber-600" />
            Staff Sales Targets &amp; Commission Leaderboard
          </h3>
          <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
            Total Payout ({monthFilter}): <strong className="text-emerald-800">{formatINR(totalCommission)}</strong>
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-xs"
          />
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={leaderboard.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 whitespace-nowrap"
          >
            {showForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {showForm ? 'Cancel' : 'Add Target'}
          </button>
        </div>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-2 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={staffId}
              onChange={(e) => {
                setStaffId(e.target.value);
                const m = staffMembers.find((s) => s.id === e.target.value);
                if (m) setStaffName(m.name);
              }}
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5"
            >
              <option value="">Pick staff member (optional)</option>
              {staffMembers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.role})
                </option>
              ))}
            </select>
            <input
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              placeholder="Staff name *"
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5"
            />
            <input
              type="number"
              min={1}
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              placeholder="Monthly target (₹) *"
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 tabular-nums"
            />
            <input
              type="number"
              min={0}
              max={50}
              step={0.1}
              value={commissionPercent}
              onChange={(e) => setCommissionPercent(e.target.value)}
              placeholder="Commission % *"
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 tabular-nums"
            />
            <input
              type="number"
              min={0}
              value={manualAchieved}
              onChange={(e) => setManualAchieved(e.target.value)}
              placeholder="Achieved sales override (optional)"
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 tabular-nums"
            />
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Bonus note (optional)"
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5"
            />
          </div>
          {err && <p className="text-[11px] font-medium text-rose-700">{err}</p>}
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-900 px-3 py-1.5 font-semibold text-white hover:bg-emerald-950 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Target'}
          </button>
        </form>
      )}

      {leaderboard.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-6 text-center text-xs text-stone-500">
          No staff sales targets configured for {monthFilter}.
        </div>
      ) : (
        <div className="space-y-2.5">
          {leaderboard.map((row, idx) => (
            <div key={row.target.id} className="rounded-xl border border-stone-200 bg-white p-3 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-stone-900">
                    #{idx + 1} {row.target.staffName}
                  </p>
                  <p className="text-[11px] text-stone-500 tabular-nums">
                    Target {formatINR(row.target.targetAmount)} · Rate {row.target.commissionPercent}%
                  </p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="text-xs font-bold text-emerald-800">{formatINR(row.commission)}</p>
                  <p className="text-[10px] text-stone-500">Commission</p>
                </div>
              </div>
              <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
                <div
                  className={`h-full rounded-full ${row.pct >= 100 ? 'bg-emerald-600' : row.pct >= 60 ? 'bg-amber-500' : 'bg-stone-400'}`}
                  style={{ width: `${Math.min(100, row.pct)}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <label className="inline-flex items-center gap-1.5 text-stone-600">
                  Achieved (₹):
                  <input
                    type="number"
                    min={0}
                    defaultValue={row.achieved}
                    onBlur={(e) => {
                      const v = Math.max(0, Number(e.target.value) || 0);
                      if (v !== row.achieved) void onUpdateAchieved(row.target, v);
                    }}
                    className="w-24 rounded border border-stone-200 px-1.5 py-0.5 text-right tabular-nums font-semibold text-stone-900"
                  />
                  <span className="font-bold text-stone-800 tabular-nums">({row.pct}%)</span>
                </label>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => onDeleteTarget(row.target.id)}
                    className="p-1 text-stone-400 hover:text-rose-700"
                    aria-label="Delete target"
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
