import React, { useMemo, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Plus,
  ReceiptText,
  Trash2,
} from 'lucide-react';
import {
  DebitNote,
  DebitNoteReason,
  DebitNoteStatus,
  ExpenseCategory,
  ExpenseEntry,
  Order,
  Product,
  PublicStoreSettings,
  PurchaseOrder,
  RiderLedgerEntry,
  StockInGrn,
  StockInGrnItem,
  Supplier,
} from '../types/commerce';
import {
  downloadExpenseProfitPdf,
  EXPENSE_CATEGORY_LABELS,
  exportExpensesExcel,
  formatINR,
  parseOrderDate,
} from '../utils/commerceHelpers';
import { SuppliersPanel } from './SuppliersPanel';

interface OverviewExpenseProfitPanelProps {
  orders: Order[];
  expenses: ExpenseEntry[];
  riderLedgerEntries: RiderLedgerEntry[];
  suppliers?: Supplier[];
  products?: Product[];
  grns?: StockInGrn[];
  purchaseOrders?: PurchaseOrder[];
  debitNotes?: DebitNote[];
  settings: PublicStoreSettings;
  onAddExpense: (payload: {
    category: ExpenseCategory;
    title: string;
    vendorName: string;
    billNumber: string;
    amount: number;
    mode: 'cash' | 'upi' | 'bank';
    dateStr: string;
    note: string;
  }) => Promise<boolean>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
  onSaveSupplier?: (payload: {
    id?: string;
    name: string;
    contactName: string;
    phone: string;
    gstin: string;
    city: string;
    category: string;
    openingBalance: number;
    notes: string;
  }) => Promise<boolean>;
  onRecordSupplierPayment?: (supplier: Supplier, amount: number) => Promise<boolean>;
  onDeleteSupplier?: (supplierId: string) => Promise<void>;
  onCreateDebitNote?: (payload: {
    supplierId?: string;
    supplierName: string;
    supplierGstin?: string;
    billNumber?: string;
    dateStr: string;
    reason: DebitNoteReason;
    items: StockInGrnItem[];
    taxableAmount: number;
    gstAmount: number;
    totalAmount: number;
    deductStock: boolean;
    note?: string;
  }) => Promise<void>;
  onUpdateDebitNoteStatus?: (note: DebitNote, status: DebitNoteStatus) => Promise<void>;
}

export function OverviewExpenseProfitPanel({
  orders,
  expenses,
  riderLedgerEntries,
  suppliers = [],
  products = [],
  grns = [],
  purchaseOrders = [],
  debitNotes = [],
  settings,
  onAddExpense,
  onDeleteExpense,
  onSaveSupplier,
  onRecordSupplierPayment,
  onDeleteSupplier,
  onCreateDebitNote,
  onUpdateDebitNoteStatus,
}: OverviewExpenseProfitPanelProps) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [subTab, setSubTab] = useState<'expenses' | 'suppliers'>('expenses');
  const [range, setRange] = useState<'7d' | '30d' | 'all'>('30d');
  const [showForm, setShowForm] = useState(false);

  const [category, setCategory] = useState<ExpenseCategory>('purchase_bill');
  const [title, setTitle] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<'cash' | 'upi' | 'bank'>('upi');
  const [dateStr, setDateStr] = useState(todayStr);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const cutoffMs = useMemo(() => {
    if (range === 'all') return 0;
    return Date.now() - (range === '7d' ? 7 : 30) * 24 * 60 * 60 * 1000;
  }, [range]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (o.status === 'cancelled' || o.status === 'returned' || o.status === 'refunded') {
        return false;
      }
      if (cutoffMs === 0) return true;
      return parseOrderDate(o.createdAt).getTime() >= cutoffMs;
    });
  }, [orders, cutoffMs]);

  const filteredExpenses = useMemo(() => {
    return expenses
      .filter((e) => {
        if (cutoffMs === 0) return true;
        const ts = new Date(`${e.dateStr}T00:00:00`).getTime();
        return Number.isFinite(ts) ? ts >= cutoffMs : true;
      })
      .sort((a, b) => b.dateStr.localeCompare(a.dateStr));
  }, [expenses, cutoffMs]);

  const riderFuelTotal = useMemo(() => {
    return riderLedgerEntries
      .filter((r) => {
        if (r.entryType !== 'fuel_allowance') return false;
        if (cutoffMs === 0) return true;
        const ts = new Date(`${r.dateStr}T00:00:00`).getTime();
        return Number.isFinite(ts) ? ts >= cutoffMs : true;
      })
      .reduce((s, r) => s + r.amount, 0);
  }, [riderLedgerEntries, cutoffMs]);

  const summary = useMemo(() => {
    const grossSales = filteredOrders.reduce((s, o) => s + (o.grandTotal || 0), 0);
    const purchaseBills = filteredExpenses
      .filter((e) => e.category === 'purchase_bill')
      .reduce((s, e) => s + e.amount, 0);
    const operatingExp = filteredExpenses
      .filter((e) => e.category !== 'purchase_bill')
      .reduce((s, e) => s + e.amount, 0);
    const totalOutflow = purchaseBills + operatingExp + riderFuelTotal;
    const netProfit = grossSales - totalOutflow;
    const marginPct = grossSales > 0 ? (netProfit / grossSales) * 100 : 0;
    return { grossSales, purchaseBills, operatingExp, totalOutflow, netProfit, marginPct };
  }, [filteredOrders, filteredExpenses, riderFuelTotal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (title.trim().length < 2) {
      setFormError('Enter a short title or bill description.');
      return;
    }
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setFormError('Enter a valid amount greater than 0.');
      return;
    }
    setSaving(true);
    try {
      const ok = await onAddExpense({
        category,
        title: title.trim(),
        vendorName: vendorName.trim(),
        billNumber: billNumber.trim(),
        amount: Number(num.toFixed(2)),
        mode,
        dateStr: /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : todayStr,
        note: note.trim(),
      });
      if (ok) {
        setTitle('');
        setVendorName('');
        setBillNumber('');
        setAmount('');
        setNote('');
        setShowForm(false);
      } else {
        setFormError('Could not save expense entry.');
      }
    } finally {
      setSaving(false);
    }
  };

  const rangeLabel = range === '7d' ? 'Last 7 Days' : range === '30d' ? 'Last 30 Days' : 'All Time';

  const canManageSuppliers = Boolean(onSaveSupplier && onRecordSupplierPayment && onDeleteSupplier);

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
      <div className="px-5 py-3.5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            <ReceiptText className="w-4 h-4 text-emerald-800 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-stone-900">
                {subTab === 'expenses'
                  ? 'Shop Expenses, Purchase Bills & Profit Report'
                  : 'Supplier Directory & Vendor Payment Ledger'}
              </h3>
              <p className="text-[11px] text-stone-500">
                {subTab === 'expenses'
                  ? 'Track vendor purchase bills & shop overheads alongside sales and rider fuel for live net profit.'
                  : 'Manage wholesale suppliers, GSTIN records, linked purchase bills, and payable balances.'}
              </p>
            </div>
          </div>
          {canManageSuppliers && (
            <div className="inline-flex items-center gap-0.5 p-0.5 bg-stone-100 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setSubTab('expenses')}
                className={`px-2.5 py-1 rounded font-semibold whitespace-nowrap ${
                  subTab === 'expenses' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                }`}
              >
                Expenses &amp; Profit
              </button>
              <button
                type="button"
                onClick={() => setSubTab('suppliers')}
                className={`px-2.5 py-1 rounded font-semibold whitespace-nowrap ${
                  subTab === 'suppliers' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                }`}
              >
                Suppliers &amp; Vendors ({suppliers.length})
              </button>
            </div>
          )}
        </div>
        {subTab === 'expenses' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-0.5 p-0.5 bg-stone-100 rounded-lg text-xs">
              {(['7d', '30d', 'all'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`px-2 py-1 rounded font-semibold ${
                    range === r ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                  }`}
                >
                  {r === 'all' ? 'All' : r.toUpperCase()}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() =>
                downloadExpenseProfitPdf(filteredOrders, filteredExpenses, riderFuelTotal, settings, rangeLabel)
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-stone-300 bg-white text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-emerald-800" />
              Profit PDF
            </button>
            <button
              type="button"
              onClick={() =>
                exportExpensesExcel(filteredOrders, filteredExpenses, riderFuelTotal, settings)
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-stone-300 bg-white text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-800" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {showForm ? 'Close' : 'Add Expense / Bill'}
            </button>
          </div>
        )}
      </div>

      {subTab === 'suppliers' && canManageSuppliers ? (
        <SuppliersPanel
          suppliers={suppliers}
          expenses={expenses}
          products={products}
          orders={orders}
          grns={grns}
          purchaseOrders={purchaseOrders}
          debitNotes={debitNotes}
          settings={settings}
          onSaveSupplier={onSaveSupplier!}
          onRecordPayment={onRecordSupplierPayment!}
          onDeleteSupplier={onDeleteSupplier!}
          onCreateDebitNote={onCreateDebitNote}
          onUpdateDebitNoteStatus={onUpdateDebitNoteStatus}
        />
      ) : (
        <>
      {/* Profit Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-stone-100 border-b border-stone-200 tabular-nums">
        <div className="p-4">
          <p className="text-[11px] text-stone-500">Gross Sales ({rangeLabel})</p>
          <p className="text-lg font-bold text-stone-900 mt-0.5">{formatINR(summary.grossSales)}</p>
        </div>
        <div className="p-4">
          <p className="text-[11px] text-stone-500">Purchase Bills</p>
          <p className="text-lg font-bold text-amber-800 mt-0.5">{formatINR(summary.purchaseBills)}</p>
        </div>
        <div className="p-4">
          <p className="text-[11px] text-stone-500">Operating Exp. + Rider Fuel</p>
          <p className="text-lg font-bold text-blue-900 mt-0.5">
            {formatINR(summary.operatingExp + riderFuelTotal)}
          </p>
          {riderFuelTotal > 0 && (
            <p className="text-[10px] text-stone-500">incl. {formatINR(riderFuelTotal)} fuel</p>
          )}
        </div>
        <div className="p-4">
          <p className="text-[11px] text-stone-500">Estimated Net Profit</p>
          <p
            className={`text-lg font-bold mt-0.5 ${
              summary.netProfit >= 0 ? 'text-emerald-900' : 'text-rose-700'
            }`}
          >
            {formatINR(summary.netProfit)}
          </p>
          <p className="text-[10px] text-stone-500">
            Margin: {summary.marginPct.toFixed(1)}%
          </p>
        </div>
      </div>

      {/* Quick Add Form */}
      {showForm && (
        <form onSubmit={handleSubmit} className="p-4 bg-stone-50/70 border-b border-stone-200 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-stone-500 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              >
                {Object.entries(EXPENSE_CATEGORY_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Title / Description *</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Wholesale flour stock"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Vendor / Supplier</label>
              {category === 'purchase_bill' && suppliers.length > 0 ? (
                <select
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
                >
                  <option value="">Select supplier (optional)</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  placeholder="Supplier name"
                  className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
                />
              )}
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Bill / Invoice #</label>
              <input
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value)}
                placeholder="e.g. INV-402"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-2">
              <label className="block text-stone-500 mb-1">Amount (₹) *</label>
              <input
                required
                type="number"
                min={1}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="2500"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-stone-500 mb-1">Mode</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as 'cash' | 'upi' | 'bank')}
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank">Bank</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-stone-500 mb-1">Date</label>
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-stone-500 mb-1">Note</label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional note"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Entry'}
              </button>
            </div>
          </div>

          {formError && (
            <p className="text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
              {formError}
            </p>
          )}
        </form>
      )}

      {/* Entries Table */}
      {filteredExpenses.length === 0 ? (
        <p className="p-6 text-center text-xs text-stone-400">
          No expenses or purchase bills logged for {rangeLabel}. Click &ldquo;Add Expense / Bill&rdquo; to track vendor bills, rent, salary, and net profit.
        </p>
      ) : (
        <div className="overflow-x-auto max-h-72">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 text-stone-500 text-left sticky top-0">
                <th className="py-2 px-4 font-medium">Date</th>
                <th className="py-2 px-3 font-medium">Category</th>
                <th className="py-2 px-3 font-medium">Title / Vendor</th>
                <th className="py-2 px-3 font-medium">Mode</th>
                <th className="py-2 px-3 font-medium text-right">Amount</th>
                <th className="py-2 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {filteredExpenses.slice(0, 25).map((item) => (
                <tr key={item.id}>
                  <td className="py-2 px-4 font-mono text-stone-600 whitespace-nowrap">
                    {item.dateStr}
                  </td>
                  <td className="py-2 px-3 font-semibold text-stone-800 whitespace-nowrap">
                    {EXPENSE_CATEGORY_LABELS[item.category]}
                  </td>
                  <td className="py-2 px-3">
                    <p className="font-medium text-stone-900 truncate max-w-[220px]">{item.title}</p>
                    {(item.vendorName || item.billNumber) && (
                      <p className="text-[11px] text-stone-500 truncate max-w-[220px]">
                        {[item.vendorName, item.billNumber ? `#${item.billNumber}` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </td>
                  <td className="py-2 px-3 uppercase font-mono text-stone-500">{item.mode}</td>
                  <td className="py-2 px-3 text-right font-mono font-semibold text-stone-900 whitespace-nowrap">
                    {formatINR(item.amount)}
                  </td>
                  <td className="py-2 px-4 text-right whitespace-nowrap">
                    {confirmDeleteId === item.id ? (
                      <span className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteExpense(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="text-rose-700 font-semibold hover:underline"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-stone-500 hover:underline"
                        >
                          Cancel
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        aria-label={`Delete expense ${item.title}`}
                        className="p-1 text-stone-400 hover:text-rose-600"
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
        </>
      )}
    </div>
  );
}
