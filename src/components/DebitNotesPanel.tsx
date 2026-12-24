import React, { useMemo, useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  DebitNote,
  DebitNoteReason,
  DebitNoteStatus,
  ExpenseEntry,
  Order,
  Product,
  PublicStoreSettings,
  StockInGrn,
  StockInGrnItem,
  Supplier,
} from '../types/commerce';
import {
  CaPnlItcSummary,
  downloadCaPnlPdf,
  downloadDebitNotePdf,
  downloadItcSummaryPdf,
  exportCaPnlExcel,
  formatINR,
  parseOrderDate,
} from '../utils/commerceHelpers';

interface DebitNotesAndCaPanelProps {
  suppliers: Supplier[];
  products: Product[];
  orders: Order[];
  expenses: ExpenseEntry[];
  grns: StockInGrn[];
  debitNotes: DebitNote[];
  settings: PublicStoreSettings;
  onCreateDebitNote: (payload: {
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
  onUpdateDebitNoteStatus: (note: DebitNote, status: DebitNoteStatus) => Promise<void>;
}

const DN_BADGE: Record<DebitNoteStatus, string> = {
  issued: 'bg-amber-50 text-amber-800 border-amber-200',
  settled: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  cancelled: 'bg-rose-50 text-rose-800 border-rose-200',
};

export const DebitNotesAndCaPanel: React.FC<DebitNotesAndCaPanelProps> = ({
  suppliers,
  products,
  orders,
  expenses,
  grns,
  debitNotes,
  settings,
  onCreateDebitNote,
  onUpdateDebitNoteStatus,
}) => {
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [showForm, setShowForm] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [supplierGstin, setSupplierGstin] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [reason, setReason] = useState<DebitNoteReason>('damaged');
  const [gstRate, setGstRate] = useState('18');
  const [deductStock, setDeductStock] = useState(true);
  const [note, setNote] = useState('');
  const [pickProductId, setPickProductId] = useState(products[0]?.id || '');
  const [pickQty, setPickQty] = useState('1');
  const [pickCost, setPickCost] = useState('');
  const [items, setItems] = useState<StockInGrnItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const caSummary = useMemo<CaPnlItcSummary>(() => {
    const mOrders = orders.filter((o) => {
      if (o.status === 'cancelled' || o.status === 'refunded') return false;
      const d = parseOrderDate(o.createdAt);
      if (Number.isNaN(d.getTime())) return false;
      return d.toISOString().slice(0, 7) === selectedMonth;
    });
    const mExpenses = expenses.filter((e) => e.dateStr?.slice(0, 7) === selectedMonth);
    const mGrns = grns.filter((g) => g.dateStr?.slice(0, 7) === selectedMonth);
    const mDebitNotes = debitNotes.filter(
      (dn) => dn.status !== 'cancelled' && dn.dateStr?.slice(0, 7) === selectedMonth,
    );

    const grossSales = mOrders.reduce((s, o) => s + Number(o.grandTotal || 0), 0);
    const outputGst = mOrders.reduce((s, o) => s + Number(o.gstTotal || 0), 0);
    const taxableSales = mOrders.reduce((s, o) => s + Number(o.subtotal || 0), 0);
    const discounts = mOrders.reduce((s, o) => s + Number(o.discountTotal || 0), 0);

    const grnPurchases = mGrns.reduce((s, g) => s + Number(g.totalAmount || 0), 0);
    const billExpenses = mExpenses
      .filter((e) => e.category === 'purchase_bill')
      .reduce((s, e) => s + Number(e.amount || 0), 0);
    const purchasesTotal = Math.max(grnPurchases, billExpenses);
    const operatingExpenses = mExpenses
      .filter((e) => e.category !== 'purchase_bill')
      .reduce((s, e) => s + Number(e.amount || 0), 0);

    const avgSalesGstRate =
      taxableSales > 0 ? Math.min(0.28, Math.max(0.05, outputGst / taxableSales)) : 0.12;
    const estimatedInputGst = Number(
      ((purchasesTotal * avgSalesGstRate) / (1 + avgSalesGstRate)).toFixed(2),
    );

    const debitNotesTotal = mDebitNotes.reduce((s, d) => s + Number(d.totalAmount || 0), 0);
    const itcReversal = mDebitNotes.reduce((s, d) => s + Number(d.gstAmount || 0), 0);
    const netItc = Math.max(0, Number((estimatedInputGst - itcReversal).toFixed(2)));
    const netGstPayable = Number((outputGst - netItc).toFixed(2));
    const netProfitLoss = Number(
      (taxableSales - purchasesTotal + debitNotesTotal - operatingExpenses).toFixed(2),
    );

    const catMap = new Map<string, number>();
    mExpenses
      .filter((e) => e.category !== 'purchase_bill')
      .forEach((e) => {
        catMap.set(e.category, (catMap.get(e.category) || 0) + Number(e.amount || 0));
      });
    const expensesByCategory = Array.from(catMap.entries())
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);

    return {
      month: selectedMonth,
      ordersCount: mOrders.length,
      grossSales,
      taxableSales,
      outputGst,
      discounts,
      purchasesTotal,
      estimatedInputGst,
      debitNotesTotal,
      itcReversal,
      netItc,
      netGstPayable,
      operatingExpenses,
      netProfitLoss,
      expensesByCategory,
    };
  }, [orders, expenses, grns, debitNotes, selectedMonth]);

  const draftTotals = useMemo(() => {
    const subtotal = items.reduce((s, it) => s + it.lineTotal, 0);
    const rate = Math.max(0, Number(gstRate || 0));
    const gst = Number(((subtotal * rate) / 100).toFixed(2));
    return {
      taxable: Number(subtotal.toFixed(2)),
      gst,
      total: Number((subtotal + gst).toFixed(2)),
    };
  }, [items, gstRate]);

  const handleSelectSupplier = (id: string) => {
    setSupplierId(id);
    const sup = suppliers.find((s) => s.id === id);
    if (sup) {
      setSupplierName(sup.name);
      setSupplierGstin(sup.gstin || '');
    }
  };

  const handleAddItem = () => {
    const prod = products.find((p) => p.id === pickProductId) || products[0];
    if (!prod) return;
    const qty = Math.max(1, Math.round(Number(pickQty) || 1));
    const unitCost = Math.max(0, Number(pickCost || (prod.price * 0.72).toFixed(2)));
    const lineTotal = Number((qty * unitCost).toFixed(2));
    setItems((prev) => [
      ...prev,
      { productId: prod.id, sku: prod.sku, name: prod.name, qty, unitCost, lineTotal },
    ]);
    setPickQty('1');
    setPickCost('');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!supplierName.trim()) {
      setErrorMsg('Select or enter a supplier name.');
      return;
    }
    if (items.length === 0) {
      setErrorMsg('Add at least one item to return.');
      return;
    }
    setSaving(true);
    try {
      await onCreateDebitNote({
        supplierId: supplierId || undefined,
        supplierName: supplierName.trim(),
        supplierGstin: supplierGstin.trim().toUpperCase() || undefined,
        billNumber: billNumber.trim() || undefined,
        dateStr: new Date().toISOString().slice(0, 10),
        reason,
        items,
        taxableAmount: draftTotals.taxable,
        gstAmount: draftTotals.gst,
        totalAmount: draftTotals.total,
        deductStock,
        note: note.trim() || undefined,
      });
      setItems([]);
      setBillNumber('');
      setNote('');
      setShowForm(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save debit note.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="border-t border-stone-200 bg-stone-50/40 p-5 space-y-5">
      {/* CA P&L + Net GST Payable / ITC Export Bar */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-stone-900">
              Net GST Payable, Purchase ITC &amp; CA Profit/Loss Exports
            </h4>
            <p className="text-[11px] text-stone-500">
              Reconciles sales Output GST, GRN purchase ITC, and Debit Note reversals for your CA.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg bg-white font-mono"
            />
            <button
              type="button"
              onClick={() => downloadItcSummaryPdf(caSummary, settings)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5 text-amber-700" />
              ITC &amp; Net GST PDF
            </button>
            <button
              type="button"
              onClick={() => downloadCaPnlPdf(caSummary, settings)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5 text-emerald-800" />
              CA P&amp;L PDF
            </button>
            <button
              type="button"
              onClick={() => exportCaPnlExcel(caSummary, settings)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-900 hover:bg-emerald-950 text-white whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              CA P&amp;L Excel
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs tabular-nums">
          <div className="p-3 rounded-lg bg-stone-50 border border-stone-200">
            <p className="text-[11px] text-stone-500">Output GST (Sales)</p>
            <p className="text-sm font-bold text-stone-900 mt-0.5">{formatINR(caSummary.outputGst)}</p>
          </div>
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
            <p className="text-[11px] text-emerald-800">Net Purchase ITC</p>
            <p className="text-sm font-bold text-emerald-950 mt-0.5">{formatINR(caSummary.netItc)}</p>
          </div>
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
            <p className="text-[11px] text-amber-800">Net GST Payable</p>
            <p className="text-sm font-bold text-amber-950 mt-0.5">
              {formatINR(caSummary.netGstPayable)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-stone-50 border border-stone-200">
            <p className="text-[11px] text-stone-500">Est. Net Profit / (Loss)</p>
            <p
              className={`text-sm font-bold mt-0.5 ${
                caSummary.netProfitLoss >= 0 ? 'text-emerald-800' : 'text-rose-700'
              }`}
            >
              {formatINR(caSummary.netProfitLoss)}
            </p>
          </div>
        </div>
      </div>

      {/* Supplier Debit Notes & Purchase Returns */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-rose-700" />
            <div>
              <h4 className="text-sm font-bold text-stone-900">
                Supplier Debit Notes &amp; Purchase Returns ({debitNotes.length})
              </h4>
              <p className="text-[11px] text-stone-500">
                Return damaged or expired stock to vendors with automatic ITC reversal &amp; Debit Note PDF.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            {showForm ? 'Close Form' : 'New Debit Note'}
          </button>
        </div>

        {showForm && (
          <form onSubmit={handleCreate} className="p-4 bg-rose-50/30 border-b border-stone-200 space-y-3 text-xs">
            {errorMsg && (
              <p className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-medium">
                {errorMsg}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <select
                value={supplierId}
                onChange={(e) => handleSelectSupplier(e.target.value)}
                className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="">Select Supplier...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Supplier Name *"
                className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              />
              <input
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value)}
                placeholder="Ref Bill No."
                className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
              />
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value as DebitNoteReason)}
                className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="damaged">Damaged Stock</option>
                <option value="expired">Expired Stock</option>
                <option value="wrong_item">Wrong Item</option>
                <option value="rate_diff">Rate Difference</option>
                <option value="other">Other</option>
              </select>
              <select
                value={gstRate}
                onChange={(e) => setGstRate(e.target.value)}
                className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="0">GST 0%</option>
                <option value="5">GST 5%</option>
                <option value="12">GST 12%</option>
                <option value="18">GST 18%</option>
                <option value="28">GST 28%</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={pickProductId}
                onChange={(e) => setPickProductId(e.target.value)}
                className="flex-1 min-w-[180px] px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Stock: {p.stock})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={pickQty}
                onChange={(e) => setPickQty(e.target.value)}
                placeholder="Qty"
                className="w-20 px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
              />
              <input
                type="number"
                min={0}
                step="0.01"
                value={pickCost}
                onChange={(e) => setPickCost(e.target.value)}
                placeholder="Unit Cost"
                className="w-28 px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
              />
              <button
                type="button"
                onClick={handleAddItem}
                className="px-3 py-2 rounded-lg bg-stone-900 text-white font-semibold whitespace-nowrap"
              >
                Add Item
              </button>
            </div>

            {items.length > 0 && (
              <div className="bg-white border border-stone-200 rounded-lg p-2.5 space-y-1.5">
                {items.map((it, idx) => (
                  <div key={`${it.productId}_${idx}`} className="flex items-center justify-between gap-2">
                    <span>
                      {it.name} · {it.qty} × {formatINR(it.unitCost)}
                    </span>
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="font-semibold">{formatINR(it.lineTotal)}</span>
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-stone-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                <div className="pt-2 border-t border-stone-100 flex flex-wrap justify-between gap-2 font-bold tabular-nums">
                  <span>
                    Taxable: {formatINR(draftTotals.taxable)} · GST Reversal: {formatINR(draftTotals.gst)}
                  </span>
                  <span className="text-rose-800">Total: {formatINR(draftTotals.total)}</span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-stone-700 font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={deductStock}
                  onChange={(e) => setDeductStock(e.target.checked)}
                />
                Deduct returned quantity from product stock
              </label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional note / reason details"
                className="flex-1 min-w-[180px] px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white"
              />
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold disabled:opacity-50 whitespace-nowrap"
              >
                {saving ? 'Saving...' : 'Issue Debit Note'}
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-stone-100">
          {debitNotes.length === 0 ? (
            <p className="p-6 text-center text-xs text-stone-500">
              No supplier debit notes recorded yet. Click New Debit Note to log a purchase return.
            </p>
          ) : (
            debitNotes.map((dn) => (
              <div key={dn.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-stone-900">{dn.noteNumber}</span>
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${DN_BADGE[dn.status]}`}>
                      {dn.status}
                    </span>
                    <span className="text-[11px] text-stone-500">{dn.dateStr}</span>
                  </div>
                  <p className="text-stone-700 truncate">
                    {dn.supplierName} · {dn.reason.replace(/_/g, ' ')} · {dn.items.length} item(s)
                    {dn.billNumber ? ` · Bill ${dn.billNumber}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 tabular-nums">
                  <span className="font-mono font-bold text-rose-800">{formatINR(dn.totalAmount)}</span>
                  <button
                    type="button"
                    onClick={() => downloadDebitNotePdf(dn, settings)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 font-semibold text-stone-800 whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    Debit Note PDF
                  </button>
                  {dn.status === 'issued' && (
                    <button
                      type="button"
                      onClick={() => onUpdateDebitNoteStatus(dn, 'settled')}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-900 hover:bg-emerald-950 text-white font-semibold whitespace-nowrap"
                    >
                      Mark Settled
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
