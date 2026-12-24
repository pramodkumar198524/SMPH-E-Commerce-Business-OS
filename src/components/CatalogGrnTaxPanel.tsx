import React, { useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  MessageCircle,
  PackagePlus,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Order,
  Product,
  PublicStoreSettings,
  PurchaseOrder,
  PurchaseOrderStatus,
  StockInGrn,
  StockInGrnItem,
  StockWaitlistEntry,
  Supplier,
} from '../types/commerce';
import {
  buildWhatsAppLink,
  downloadGstr1Pdf,
  exportGstr1Excel,
  formatINR,
  parseOrderDate,
} from '../utils/commerceHelpers';
import { PurchaseOrdersPanel } from './PurchaseOrdersPanel';

interface CatalogGrnTaxPanelProps {
  products: Product[];
  orders: Order[];
  suppliers?: Supplier[];
  grns?: StockInGrn[];
  purchaseOrders?: PurchaseOrder[];
  waitlist?: StockWaitlistEntry[];
  settings: PublicStoreSettings;
  onCreateGrn?: (payload: {
    supplierId?: string;
    supplierName: string;
    billNumber: string;
    dateStr: string;
    note: string;
    logAsExpense: boolean;
    items: StockInGrnItem[];
  }) => Promise<boolean>;
  onCreatePurchaseOrder?: (payload: {
    supplierId?: string;
    supplierName: string;
    supplierPhone?: string;
    dateStr: string;
    expectedDate?: string;
    items: StockInGrnItem[];
    totalAmount: number;
    note?: string;
  }) => Promise<void>;
  onUpdatePurchaseOrderStatus?: (po: PurchaseOrder, status: PurchaseOrderStatus) => Promise<void>;
  onReceivePurchaseOrderToGrn?: (po: PurchaseOrder, logAsExpense: boolean) => Promise<void>;
  onMarkWaitlistNotified?: (entry: StockWaitlistEntry) => Promise<void>;
  onDeleteWaitlistEntry?: (entryId: string) => Promise<void>;
}

export function CatalogGrnTaxPanel({
  products,
  orders,
  suppliers = [],
  grns = [],
  purchaseOrders = [],
  waitlist = [],
  settings,
  onCreateGrn,
  onCreatePurchaseOrder,
  onUpdatePurchaseOrderStatus,
  onReceivePurchaseOrderToGrn,
  onMarkWaitlistNotified,
  onDeleteWaitlistEntry,
}: CatalogGrnTaxPanelProps) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const currentMonth = todayStr.slice(0, 7);

  // GSTR-1 Filter
  const [periodMode, setPeriodMode] = useState<'all' | 'month'>('month');
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);

  // GRN Form State
  const [supplierId, setSupplierId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [grnDate, setGrnDate] = useState(todayStr);
  const [grnNote, setGrnNote] = useState('');
  const [logAsExpense, setLogAsExpense] = useState(true);
  const [pickProductId, setPickProductId] = useState('');
  const [pickQty, setPickQty] = useState('10');
  const [pickCost, setPickCost] = useState('');
  const [grnItems, setGrnItems] = useState<StockInGrnItem[]>([]);
  const [savingGrn, setSavingGrn] = useState(false);
  const [grnMsg, setGrnMsg] = useState('');

  // Filtered Orders for GSTR-1
  const filteredOrders = useMemo(() => {
    if (periodMode === 'all') return orders;
    return orders.filter((o) => {
      const d = parseOrderDate(o.createdAt).toISOString().slice(0, 7);
      return d === selectedMonth;
    });
  }, [orders, periodMode, selectedMonth]);

  const gstrSummary = useMemo(() => {
    const active = filteredOrders.filter(
      (o) => o.status !== 'cancelled' && o.status !== 'returned' && o.status !== 'refunded',
    );
    const returns = filteredOrders.filter(
      (o) => o.status === 'return_requested' || o.status === 'returned' || o.status === 'refunded',
    );
    let taxable = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    let gross = 0;
    const slabMap = new Map<number, { rate: number; taxable: number; tax: number; gross: number }>();

    active.forEach((o) => {
      const isIntra =
        (o.state || '').trim().toLowerCase() === (settings.storeState || '').trim().toLowerCase();
      taxable += o.subtotal || 0;
      gross += o.grandTotal || 0;
      if (isIntra) {
        cgst += (o.gstTotal || 0) / 2;
        sgst += (o.gstTotal || 0) / 2;
      } else {
        igst += o.gstTotal || 0;
      }
      o.items.forEach((it) => {
        const t = it.lineTotal / (1 + it.gstRate / 100);
        const gst = it.lineTotal - t;
        const cur = slabMap.get(it.gstRate) || { rate: it.gstRate, taxable: 0, tax: 0, gross: 0 };
        cur.taxable += t;
        cur.tax += gst;
        cur.gross += it.lineTotal;
        slabMap.set(it.gstRate, cur);
      });
    });

    const slabs = Array.from(slabMap.values()).sort((a, b) => a.rate - b.rate);
    return { activeCount: active.length, returnCount: returns.length, taxable, cgst, sgst, igst, gross, slabs };
  }, [filteredOrders, settings.storeState]);

  const periodLabel = periodMode === 'all' ? 'All Time' : selectedMonth;

  const grnTotal = useMemo(
    () => grnItems.reduce((s, it) => s + it.lineTotal, 0),
    [grnItems],
  );

  const handleSelectSupplier = (id: string) => {
    setSupplierId(id);
    const match = suppliers.find((s) => s.id === id);
    if (match) setSupplierName(match.name);
  };

  const handleAddGrnLine = () => {
    const prod = products.find((p) => p.id === pickProductId);
    const qty = Math.max(1, Math.round(Number(pickQty) || 0));
    const cost = Math.max(0, Number(pickCost !== '' ? pickCost : prod ? prod.price * 0.7 : 0));
    if (!prod || qty <= 0) return;

    setGrnItems((prev) => {
      const existing = prev.find((x) => x.productId === prod.id);
      if (existing) {
        return prev.map((x) =>
          x.productId === prod.id
            ? {
                ...x,
                qty: x.qty + qty,
                unitCost: Number(cost.toFixed(2)),
                lineTotal: Number(((x.qty + qty) * cost).toFixed(2)),
              }
            : x,
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          sku: prod.sku,
          name: prod.name,
          qty,
          unitCost: Number(cost.toFixed(2)),
          lineTotal: Number((qty * cost).toFixed(2)),
        },
      ];
    });
    setPickProductId('');
    setPickQty('10');
    setPickCost('');
  };

  const handleSubmitGrn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateGrn) return;
    const cleanName = supplierName.trim();
    if (!cleanName || cleanName.length < 2 || grnItems.length === 0) return;
    setSavingGrn(true);
    setGrnMsg('');
    try {
      const ok = await onCreateGrn({
        supplierId: supplierId || undefined,
        supplierName: cleanName,
        billNumber: billNumber.trim(),
        dateStr: grnDate,
        note: grnNote.trim(),
        logAsExpense,
        items: grnItems,
      });
      if (ok) {
        setGrnItems([]);
        setBillNumber('');
        setGrnNote('');
        setGrnMsg('Stock-In GRN saved and product quantities updated in inventory.');
      }
    } finally {
      setSavingGrn(false);
    }
  };

  const sortedWaitlist = useMemo(
    () =>
      [...waitlist].sort((a, b) => {
        if (a.status !== b.status) return a.status === 'waiting' ? -1 : 1;
        return b.productName.localeCompare(a.productName);
      }),
    [waitlist],
  );

  return (
    <div className="space-y-6">
      {/* 1. GSTR-1 Tax Filing Summary */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-800" />
              GSTR-1 Tax Filing Summary (Excel &amp; PDF)
            </h3>
            <p className="text-[11px] text-stone-500 mt-0.5">
              B2CS GST slab breakdown, HSN-wise Table 12 summary, CGST/SGST/IGST split &amp; returns.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={periodMode}
              onChange={(e) => setPeriodMode(e.target.value as 'all' | 'month')}
              className="px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
            >
              <option value="month">Monthly Filing</option>
              <option value="all">All Time</option>
            </select>
            {periodMode === 'month' && (
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value || currentMonth)}
                aria-label="GSTR-1 month"
                className="px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded-lg bg-white"
              />
            )}
            <button
              type="button"
              onClick={() => exportGstr1Excel(filteredOrders, settings, periodLabel)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-stone-300 bg-white text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-800" />
              Export GSTR-1 Excel
            </button>
            <button
              type="button"
              onClick={() => downloadGstr1Pdf(filteredOrders, settings, periodLabel)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              GSTR-1 PDF
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-stone-100 border-b border-stone-200 text-xs tabular-nums">
          <div className="p-3.5">
            <p className="text-[11px] text-stone-500">Invoices</p>
            <p className="text-sm font-bold text-stone-900 mt-0.5">{gstrSummary.activeCount}</p>
          </div>
          <div className="p-3.5">
            <p className="text-[11px] text-stone-500">Taxable Value</p>
            <p className="text-sm font-bold text-stone-900 mt-0.5">{formatINR(gstrSummary.taxable)}</p>
          </div>
          <div className="p-3.5">
            <p className="text-[11px] text-stone-500">CGST / SGST</p>
            <p className="text-sm font-bold text-stone-900 mt-0.5">
              {formatINR(gstrSummary.cgst + gstrSummary.sgst)}
            </p>
          </div>
          <div className="p-3.5">
            <p className="text-[11px] text-stone-500">IGST</p>
            <p className="text-sm font-bold text-stone-900 mt-0.5">{formatINR(gstrSummary.igst)}</p>
          </div>
          <div className="p-3.5">
            <p className="text-[11px] text-stone-500">Returns / CN</p>
            <p className="text-sm font-bold text-amber-800 mt-0.5">{gstrSummary.returnCount}</p>
          </div>
          <div className="p-3.5 bg-emerald-50/40">
            <p className="text-[11px] text-emerald-900 font-medium">Gross Sales</p>
            <p className="text-sm font-bold text-emerald-950 mt-0.5">{formatINR(gstrSummary.gross)}</p>
          </div>
        </div>

        {gstrSummary.slabs.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-stone-50 text-stone-500 text-left">
                <tr>
                  <th className="px-4 py-2 font-medium">GST Slab</th>
                  <th className="px-4 py-2 font-medium text-right">Taxable Value</th>
                  <th className="px-4 py-2 font-medium text-right">CGST (Est.)</th>
                  <th className="px-4 py-2 font-medium text-right">SGST (Est.)</th>
                  <th className="px-4 py-2 font-medium text-right">Total GST</th>
                  <th className="px-4 py-2 font-medium text-right">Gross Sales</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {gstrSummary.slabs.map((s) => (
                  <tr key={s.rate}>
                    <td className="px-4 py-2 font-semibold text-stone-900">{s.rate}% GST</td>
                    <td className="px-4 py-2 text-right font-mono">{formatINR(s.taxable)}</td>
                    <td className="px-4 py-2 text-right font-mono">{formatINR(s.tax / 2)}</td>
                    <td className="px-4 py-2 text-right font-mono">{formatINR(s.tax / 2)}</td>
                    <td className="px-4 py-2 text-right font-mono font-semibold text-emerald-900">
                      {formatINR(s.tax)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono font-semibold">{formatINR(s.gross)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 2. Supplier Stock-In (GRN) — Auto-Adds Inventory */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200">
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
            <PackagePlus className="w-4 h-4 text-emerald-800" />
            Supplier Stock-In (GRN) — Auto-Update Product Inventory
          </h3>
          <p className="text-[11px] text-stone-500 mt-0.5">
            Record received purchase bills to automatically increment live stock counts and optionally log the bill in Expenses.
          </p>
        </div>

        <form onSubmit={handleSubmitGrn} className="p-5 space-y-4 text-xs border-b border-stone-200 bg-stone-50/40">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-stone-500 mb-1">Supplier Directory</label>
              <select
                value={supplierId}
                onChange={(e) => handleSelectSupplier(e.target.value)}
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="">Custom Vendor</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Supplier / Vendor Name *</label>
              <input
                required
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="e.g. Sharma Wholesale"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Bill / Invoice No.</label>
              <input
                value={billNumber}
                onChange={(e) => setBillNumber(e.target.value)}
                placeholder="INV-2026-104"
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
              />
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Received Date</label>
              <input
                type="date"
                value={grnDate}
                onChange={(e) => setGrnDate(e.target.value || todayStr)}
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
              />
            </div>
          </div>

          {/* Add Product Line */}
          <div className="flex flex-wrap items-end gap-2.5 pt-2 border-t border-stone-200">
            <div className="flex-1 min-w-[200px]">
              <label className="block text-stone-500 mb-1">Select Catalog Product</label>
              <select
                value={pickProductId}
                onChange={(e) => {
                  const id = e.target.value;
                  setPickProductId(id);
                  const prod = products.find((p) => p.id === id);
                  if (prod) setPickCost(String(Math.round(prod.price * 0.7)));
                }}
                className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="">Choose product to receive...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (Stock: {p.stock}) · {p.sku}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Received Qty</label>
              <input
                type="number"
                min={1}
                value={pickQty}
                onChange={(e) => setPickQty(e.target.value)}
                className="w-24 px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
              />
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Unit Cost (₹)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={pickCost}
                onChange={(e) => setPickCost(e.target.value)}
                className="w-28 px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono"
              />
            </div>
            <button
              type="button"
              disabled={!pickProductId}
              onClick={handleAddGrnLine}
              className="inline-flex items-center gap-1 px-3.5 py-2 border border-stone-300 bg-white text-stone-900 font-semibold rounded-lg hover:bg-stone-100 disabled:opacity-40 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Item
            </button>
          </div>

          {grnItems.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-stone-50 text-stone-500 text-left">
                  <tr>
                    <th className="px-3 py-2 font-medium">Product</th>
                    <th className="px-3 py-2 font-medium text-right">Qty Added</th>
                    <th className="px-3 py-2 font-medium text-right">Unit Cost</th>
                    <th className="px-3 py-2 font-medium text-right">Line Total</th>
                    <th className="px-3 py-2 w-10"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums">
                  {grnItems.map((it) => (
                    <tr key={it.productId}>
                      <td className="px-3 py-2 font-medium text-stone-900">
                        {it.name} <span className="text-stone-400 font-mono">({it.sku})</span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-800">
                        +{it.qty}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">{formatINR(it.unitCost)}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold">
                        {formatINR(it.lineTotal)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setGrnItems((prev) => prev.filter((x) => x.productId !== it.productId))
                          }
                          aria-label={`Remove ${it.name}`}
                          className="text-stone-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="px-3 py-2.5 bg-stone-50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={logAsExpense}
                    onChange={(e) => setLogAsExpense(e.target.checked)}
                    className="rounded border-stone-300 text-emerald-900"
                  />
                  Also log bill amount in Expenses (purchase_bill) for profit report
                </label>
                <span className="text-sm font-bold text-stone-900 tabular-nums">
                  GRN Total: {formatINR(grnTotal)}
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              value={grnNote}
              onChange={(e) => setGrnNote(e.target.value)}
              placeholder="Optional note (e.g. received in good condition, transporter LR no.)"
              className="flex-1 min-w-[200px] px-3 py-2 border border-stone-300 rounded-lg bg-white"
            />
            <button
              type="submit"
              disabled={savingGrn || grnItems.length === 0 || !supplierName.trim() || !onCreateGrn}
              className="px-4 py-2 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
            >
              {savingGrn ? 'Updating Stock...' : 'Receive Stock & Save GRN'}
            </button>
          </div>
          {grnMsg && (
            <p className="text-xs font-medium text-emerald-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {grnMsg}
            </p>
          )}
        </form>

        {/* Recent GRN History */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-stone-50 text-stone-500 text-left">
              <tr>
                <th className="px-4 py-2.5 font-medium">GRN #</th>
                <th className="px-4 py-2.5 font-medium">Date</th>
                <th className="px-4 py-2.5 font-medium">Supplier</th>
                <th className="px-4 py-2.5 font-medium">Bill #</th>
                <th className="px-4 py-2.5 font-medium text-right">Units In</th>
                <th className="px-4 py-2.5 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {grns.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-stone-500">
                    No Stock-In GRNs recorded yet.
                  </td>
                </tr>
              ) : (
                grns.slice(0, 20).map((g) => (
                  <tr key={g.id}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-stone-900">{g.grnNumber}</td>
                    <td className="px-4 py-2.5 font-mono text-stone-600">{g.dateStr}</td>
                    <td className="px-4 py-2.5 font-medium text-stone-800">{g.supplierName}</td>
                    <td className="px-4 py-2.5 font-mono text-stone-500">{g.billNumber || '—'}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-800">
                      +{g.items.reduce((s, x) => s + x.qty, 0)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold">
                      {formatINR(g.totalAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Back-in-Stock Notify Me Waitlist */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
              <BellRing className="w-4 h-4 text-emerald-800" />
              Back-in-Stock &ldquo;Notify Me&rdquo; Waitlist ({sortedWaitlist.filter((w) => w.status === 'waiting').length} waiting)
            </h3>
            <p className="text-[11px] text-stone-500 mt-0.5">
              Send 1-click WhatsApp alerts as soon as out-of-stock items are restocked via GRN or Catalog.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-stone-50 text-stone-500 text-left">
              <tr>
                <th className="px-4 py-2.5 font-medium">Product</th>
                <th className="px-4 py-2.5 font-medium">Current Stock</th>
                <th className="px-4 py-2.5 font-medium">Buyer</th>
                <th className="px-4 py-2.5 font-medium">Phone</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {sortedWaitlist.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-stone-500">
                    No buyers waiting for restock alerts right now.
                  </td>
                </tr>
              ) : (
                sortedWaitlist.map((w) => {
                  const prod = products.find((p) => p.id === w.productId);
                  const currentStock = prod?.stock ?? 0;
                  const waText = `Namaste ${w.customerName}! Good news from ${settings.storeName} — "${w.productName}" is now BACK IN STOCK (${currentStock} available). Order now before it sells out!`;
                  return (
                    <tr key={w.id}>
                      <td className="px-4 py-2.5 font-medium text-stone-900">{w.productName}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded font-mono font-semibold text-[11px] ${
                            currentStock > 0
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {currentStock > 0 ? `${currentStock} in stock` : 'Out of stock'}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-stone-800">{w.customerName}</td>
                      <td className="px-4 py-2.5 font-mono text-stone-600">{w.customerPhone}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            w.status === 'notified'
                              ? 'bg-stone-100 text-stone-600'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {w.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <a
                            href={buildWhatsAppLink(w.customerPhone, waText)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-900 text-white text-[11px] font-semibold rounded hover:bg-emerald-950 whitespace-nowrap"
                          >
                            <MessageCircle className="w-3 h-3" />
                            Alert
                          </a>
                          {w.status === 'waiting' && onMarkWaitlistNotified && (
                            <button
                              type="button"
                              onClick={() => onMarkWaitlistNotified(w)}
                              className="px-2 py-1 border border-stone-300 text-stone-700 text-[11px] font-semibold rounded hover:bg-stone-50 whitespace-nowrap"
                            >
                              Mark Done
                            </button>
                          )}
                          {onDeleteWaitlistEntry && (
                            <button
                              type="button"
                              onClick={() => onDeleteWaitlistEntry(w.id)}
                              aria-label="Remove waitlist entry"
                              className="p-1 text-stone-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {onCreatePurchaseOrder && onUpdatePurchaseOrderStatus && onReceivePurchaseOrderToGrn && (
        <PurchaseOrdersPanel
          purchaseOrders={purchaseOrders}
          products={products}
          suppliers={suppliers}
          settings={settings}
          onCreatePurchaseOrder={onCreatePurchaseOrder}
          onUpdatePurchaseOrderStatus={onUpdatePurchaseOrderStatus}
          onReceivePurchaseOrderToGrn={onReceivePurchaseOrderToGrn}
        />
      )}
    </div>
  );
}
