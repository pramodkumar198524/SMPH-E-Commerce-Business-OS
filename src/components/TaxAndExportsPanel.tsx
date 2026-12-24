import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCode2,
  Save,
  Wallet,
} from 'lucide-react';
import {
  ExpenseCategory,
  ExpenseEntry,
  Order,
  PublicStoreSettings,
  StockInGrn,
} from '../types/commerce';
import {
  EXPENSE_CATEGORY_LABELS,
  exportTallyXml,
  formatINR,
} from '../utils/commerceHelpers';
import { Gstr2bReconCard } from './Gstr2bReconCard';

interface TaxAndExportsPanelProps {
  settings: PublicStoreSettings;
  orders: Order[];
  expenses: ExpenseEntry[];
  grns?: StockInGrn[];
  onSaveSettings: (patch: Partial<PublicStoreSettings>) => Promise<void>;
}

const ALL_CATEGORIES: ExpenseCategory[] = [
  'purchase_bill',
  'rent',
  'electricity',
  'salary',
  'packaging',
  'transport',
  'other',
];

export const TaxAndExportsPanel: React.FC<TaxAndExportsPanelProps> = ({
  settings,
  orders,
  expenses,
  grns = [],
  onSaveSettings,
}) => {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [caps, setCaps] = useState<Partial<Record<ExpenseCategory, string>>>(() => {
    const out: Partial<Record<ExpenseCategory, string>> = {};
    ALL_CATEGORIES.forEach((cat) => {
      const val = settings.expenseBudgetCaps?.[cat];
      if (val && val > 0) out[cat] = String(val);
    });
    return out;
  });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const monthlySpend = useMemo(() => {
    const map: Record<ExpenseCategory, number> = {
      purchase_bill: 0,
      rent: 0,
      electricity: 0,
      salary: 0,
      packaging: 0,
      transport: 0,
      other: 0,
    };
    expenses
      .filter((e) => (e.dateStr || '').startsWith(month))
      .forEach((e) => {
        map[e.category] = (map[e.category] || 0) + Number(e.amount || 0);
      });
    return map;
  }, [expenses, month]);

  const budgetAlerts = useMemo(() => {
    const list: { category: ExpenseCategory; spent: number; cap: number; pct: number }[] = [];
    ALL_CATEGORIES.forEach((cat) => {
      const cap = Number(settings.expenseBudgetCaps?.[cat] || 0);
      if (cap <= 0) return;
      const spent = monthlySpend[cat] || 0;
      const pct = Math.round((spent / cap) * 100);
      if (pct >= 80) list.push({ category: cat, spent, cap, pct });
    });
    return list.sort((a, b) => b.pct - a.pct);
  }, [monthlySpend, settings.expenseBudgetCaps]);

  const monthOrderCount = useMemo(
    () =>
      orders.filter((o) => {
        if (o.status === 'cancelled' || o.status === 'refunded') return false;
        const d =
          o.createdAt && typeof o.createdAt === 'object' && 'toDate' in o.createdAt
            ? o.createdAt.toDate()
            : new Date(o.createdAt as string | number | Date);
        return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 7) === month;
      }).length,
    [orders, month],
  );

  const monthExpenseCount = useMemo(
    () => expenses.filter((e) => (e.dateStr || '').startsWith(month)).length,
    [expenses, month],
  );

  const handleSaveCaps = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    try {
      const cleaned: Partial<Record<ExpenseCategory, number>> = {};
      ALL_CATEGORIES.forEach((cat) => {
        const num = Number(caps[cat] || 0);
        if (Number.isFinite(num) && num > 0) cleaned[cat] = Math.round(num);
      });
      await onSaveSettings({ expenseBudgetCaps: cleaned });
      setNotice('Monthly expense budget caps saved.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full min-w-0 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <FileCode2 className="w-4 h-4 text-emerald-800" />
            Tax & Exports — Tally XML & Expense Budget Caps
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Download Tally Prime XML vouchers for sales & purchases, and set monthly overspend alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
          />
          <button
            type="button"
            onClick={() => exportTallyXml(orders, expenses, settings, month)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            Export Tally XML ({monthOrderCount}S / {monthExpenseCount}P)
          </button>
        </div>
      </div>

      {budgetAlerts.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-1.5">
          <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-700" />
            Monthly Expense Budget Alerts ({month})
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {budgetAlerts.map((a) => (
              <div
                key={a.category}
                className={`text-xs px-3 py-2 rounded-lg border flex items-center justify-between tabular-nums ${
                  a.pct >= 100
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-white border-amber-200 text-amber-900'
                }`}
              >
                <span className="font-semibold">{EXPENSE_CATEGORY_LABELS[a.category]}</span>
                <span>
                  {formatINR(a.spent)} / {formatINR(a.cap)} ({a.pct}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSaveCaps} className="space-y-3 border-t border-stone-100 pt-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-bold text-stone-800 uppercase tracking-wide flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-emerald-800" />
            Monthly Expense Budget Caps (₹)
          </h4>
          {notice && (
            <span className="text-xs font-semibold text-emerald-800 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {notice}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {ALL_CATEGORIES.map((cat) => {
            const spent = monthlySpend[cat] || 0;
            const capNum = Number(caps[cat] || 0);
            const pct = capNum > 0 ? Math.min(100, Math.round((spent / capNum) * 100)) : 0;
            return (
              <div key={cat} className="p-3 rounded-lg border border-stone-200 bg-stone-50/70 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-stone-800">
                    {EXPENSE_CATEGORY_LABELS[cat]}
                  </span>
                  <span className="text-[11px] text-stone-500 tabular-nums">
                    Spent: {formatINR(spent)}
                  </span>
                </div>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={caps[cat] || ''}
                  onChange={(e) => setCaps((prev) => ({ ...prev, [cat]: e.target.value }))}
                  placeholder="No cap (e.g. 25000)"
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg tabular-nums"
                />
                {capNum > 0 && (
                  <div className="h-1.5 rounded-full bg-stone-200 overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        spent > capNum
                          ? 'bg-rose-600'
                          : pct >= 80
                            ? 'bg-amber-500'
                            : 'bg-emerald-700'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold disabled:opacity-50 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : 'Save Budget Caps'}
          </button>
        </div>
      </form>

      <Gstr2bReconCard expenses={expenses} grns={grns} />
    </div>
  );
};
