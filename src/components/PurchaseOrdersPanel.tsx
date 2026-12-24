import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  FileDown,
  MessageCircle,
  PackageCheck,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Product,
  PublicStoreSettings,
  PurchaseOrder,
  PurchaseOrderStatus,
  StockInGrnItem,
  Supplier,
} from '../types/commerce';
import {
  buildWhatsAppLink,
  downloadPurchaseOrderRecordPdf,
  formatINR,
} from '../utils/commerceHelpers';

interface PurchaseOrdersPanelProps {
  purchaseOrders: PurchaseOrder[];
  products: Product[];
  suppliers: Supplier[];
  settings: PublicStoreSettings;
  onCreatePurchaseOrder: (payload: {
    supplierId?: string;
    supplierName: string;
    supplierPhone?: string;
    dateStr: string;
    expectedDate?: string;
    items: StockInGrnItem[];
    totalAmount: number;
    note?: string;
  }) => Promise<void>;
  onUpdatePurchaseOrderStatus: (po: PurchaseOrder, status: PurchaseOrderStatus) => Promise<void>;
  onReceivePurchaseOrderToGrn: (po: PurchaseOrder, logAsExpense: boolean) => Promise<void>;
}

const PO_BADGE: Record<PurchaseOrderStatus, string> = {
  draft: 'bg-stone-100 text-stone-700 border-stone-200',
  ordered: 'bg-amber-50 text-amber-800 border-amber-200',
  received: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  cancelled: 'bg-rose-50 text-rose-800 border-rose-200',
};

export const PurchaseOrdersPanel: React.FC<PurchaseOrdersPanelProps> = ({
  purchaseOrders,
  products,
  suppliers,
  settings,
  onCreatePurchaseOrder,
  onUpdatePurchaseOrderStatus,
  onReceivePurchaseOrderToGrn,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [expectedDate, setExpectedDate] = useState('');
  const [note, setNote] = useState('');
  const [pickProductId, setPickProductId] = useState(products[0]?.id || '');
  const [pickQty, setPickQty] = useState('10');
  const [pickCost, setPickCost] = useState('');
  const [items, setItems] = useState<StockInGrnItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [receivingId, setReceivingId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const totalAmount = useMemo(
    () => Number(items.reduce((s, it) => s + it.lineTotal, 0).toFixed(2)),
    [items],
  );

  const handleSelectSupplier = (id: string) => {
    setSupplierId(id);
    const s = suppliers.find((item) => item.id === id);
    if (s) {
      setSupplierName(s.name);
      setSupplierPhone(s.phone || '');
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
    setPickQty('10');
    setPickCost('');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!supplierName.trim()) {
      setErrorMsg('Enter or select a supplier.');
      return;
    }
    if (items.length === 0) {
      setErrorMsg('Add at least one item to the PO.');
      return;
    }
    setSaving(true);
    try {
      await onCreatePurchaseOrder({
        supplierId: supplierId || undefined,
        supplierName: supplierName.trim(),
        supplierPhone: supplierPhone.trim() || undefined,
        dateStr: new Date().toISOString().slice(0, 10),
        expectedDate: expectedDate || undefined,
        items,
        totalAmount,
        note: note.trim() || undefined,
      });
      setShowForm(false);
      setSupplierId('');
      setSupplierName('');
      setSupplierPhone('');
      setExpectedDate('');
      setNote('');
      setItems([]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create purchase order');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-800 shrink-0">
            <ClipboardList className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              Purchase Order Tracker ({purchaseOrders.length})
            </h3>
            <p className="text-xs text-stone-500">
              Draft supplier POs, share PDF/WhatsApp, and 1-click receive into GRN stock
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          {showForm ? 'Close PO Form' : 'New Purchase Order'}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <label className="text-[11px] font-semibold text-stone-600">
              Supplier Directory
              <select
                value={supplierId}
                onChange={(e) => handleSelectSupplier(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs"
              >
                <option value="">Manual supplier...</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.phone})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Supplier Name *
              <input
                type="text"
                required
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs"
              />
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Supplier Phone
              <input
                type="tel"
                value={supplierPhone}
                onChange={(e) => setSupplierPhone(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs tabular-nums"
              />
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Expected Delivery
              <input
                type="date"
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-end gap-2">
            <label className="text-[11px] font-semibold text-stone-600 flex-1 min-w-[200px]">
              Product
              <select
                value={pickProductId}
                onChange={(e) => setPickProductId(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku}) · Stock {p.stock}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-semibold text-stone-600 w-20">
              Qty
              <input
                type="number"
                min="1"
                value={pickQty}
                onChange={(e) => setPickQty(e.target.value)}
                className="mt-1 w-full px-2 py-1.5 rounded-lg border border-stone-200 bg-white text-xs tabular-nums"
              />
            </label>
            <label className="text-[11px] font-semibold text-stone-600 w-28">
              Unit Cost (₹)
              <input
                type="number"
                min="0"
                step="0.01"
                value={pickCost}
                onChange={(e) => setPickCost(e.target.value)}
                placeholder="Est. cost"
                className="mt-1 w-full px-2 py-1.5 rounded-lg border border-stone-200 bg-white text-xs tabular-nums"
              />
            </label>
            <button
              type="button"
              onClick={handleAddItem}
              className="px-3 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-semibold whitespace-nowrap"
            >
              + Add Line
            </button>
          </div>

          {items.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-stone-50 text-[11px] text-stone-500">
                  <tr>
                    <th className="text-left px-3 py-1.5 font-semibold">Item</th>
                    <th className="text-right px-2 py-1.5 font-semibold">Qty</th>
                    <th className="text-right px-2 py-1.5 font-semibold">Unit Cost</th>
                    <th className="text-right px-3 py-1.5 font-semibold">Total</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums">
                  {items.map((it, idx) => (
                    <tr key={`${it.productId}-${idx}`}>
                      <td className="px-3 py-1.5 font-medium text-stone-900">{it.name}</td>
                      <td className="px-2 py-1.5 text-right">{it.qty}</td>
                      <td className="px-2 py-1.5 text-right">{formatINR(it.unitCost)}</td>
                      <td className="px-3 py-1.5 text-right font-semibold">{formatINR(it.lineTotal)}</td>
                      <td className="pr-2 text-right">
                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-stone-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Delivery note / payment terms..."
              className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs"
            />
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-stone-900 tabular-nums">
                Total: {formatINR(totalAmount)}
              </span>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Purchase Order'}
              </button>
            </div>
          </div>
          {errorMsg && <p className="text-xs font-medium text-rose-700">{errorMsg}</p>}
        </form>
      )}

      {purchaseOrders.length === 0 ? (
        <p className="text-xs text-stone-500 py-5 text-center bg-stone-50 rounded-xl border border-dashed border-stone-200">
          No purchase orders tracked yet. Create a PO above to manage supplier reorders and receive stock directly into GRN.
        </p>
      ) : (
        <div className="space-y-2.5">
          {purchaseOrders.map((po) => {
            const waUrl = po.supplierPhone
              ? buildWhatsAppLink(
                  po.supplierPhone,
                  `Namaste ${po.supplierName}, Purchase Order *${po.poNumber}* from ${settings.storeName} (${po.items.map((i) => `${i.name} x${i.qty}`).join(', ')}) — Total: ${formatINR(po.totalAmount)}. Please confirm dispatch schedule.`,
                )
              : '';
            return (
              <div
                key={po.id}
                className="p-3 rounded-xl border border-stone-200 bg-stone-50/40 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-stone-900">{po.poNumber}</span>
                    <span className="font-semibold text-stone-800">{po.supplierName}</span>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${PO_BADGE[po.status]}`}
                    >
                      {po.status}
                    </span>
                    {po.linkedGrnNumber && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-emerald-800">
                        <CheckCircle2 className="w-3 h-3" />
                        {po.linkedGrnNumber}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
                    {po.dateStr} · {po.items.length} line(s) · {formatINR(po.totalAmount)}
                    {po.expectedDate ? ` · Expected ${po.expectedDate}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => downloadPurchaseOrderRecordPdf(po, settings)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-stone-800 text-[11px] font-semibold whitespace-nowrap"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    PO PDF
                  </button>
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => {
                        if (po.status === 'draft') onUpdatePurchaseOrderStatus(po, 'ordered');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold whitespace-nowrap"
                    >
                      <MessageCircle className="w-3 h-3" />
                      WhatsApp
                    </a>
                  )}
                  {(po.status === 'draft' || po.status === 'ordered') && (
                    <button
                      type="button"
                      disabled={receivingId === po.id}
                      onClick={async () => {
                        setReceivingId(po.id);
                        try {
                          await onReceivePurchaseOrderToGrn(po, true);
                        } finally {
                          setReceivingId('');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-900 hover:bg-emerald-900 text-white text-[11px] font-semibold whitespace-nowrap disabled:opacity-50"
                    >
                      <PackageCheck className="w-3.5 h-3.5" />
                      {receivingId === po.id ? 'Receiving...' : 'Receive into GRN'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
