import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  FileDown,
  FileText,
  MessageCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  Customer,
  OrderItem,
  Product,
  PublicStoreSettings,
  Quotation,
  QuotationStatus,
} from '../types/commerce';
import {
  buildWhatsAppLink,
  downloadQuotationRecordPdf,
  formatINR,
} from '../utils/commerceHelpers';

interface QuotationsCardProps {
  quotations: Quotation[];
  products: Product[];
  customers: Customer[];
  settings: PublicStoreSettings;
  isAdmin: boolean;
  onCreateQuotation: (payload: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    buyerGstin?: string;
    buyerCompanyName?: string;
    address?: string;
    city?: string;
    state: string;
    pincode: string;
    validUntil: string;
    items: OrderItem[];
    subtotal: number;
    gstTotal: number;
    discountTotal: number;
    grandTotal: number;
    note?: string;
  }) => Promise<void>;
  onUpdateQuotationStatus: (quote: Quotation, status: QuotationStatus) => Promise<void>;
  onConvertQuotationToOrder: (quote: Quotation) => Promise<void>;
  onDeleteQuotation: (quoteId: string) => Promise<void>;
}

const STATUS_CLS: Record<QuotationStatus, string> = {
  draft: 'bg-stone-100 text-stone-700 border-stone-200',
  sent: 'bg-sky-50 text-sky-800 border-sky-200',
  converted: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  expired: 'bg-amber-50 text-amber-800 border-amber-200',
  cancelled: 'bg-rose-50 text-rose-800 border-rose-200',
};

export const QuotationsCard: React.FC<QuotationsCardProps> = ({
  quotations,
  products,
  customers,
  settings,
  isAdmin,
  onCreateQuotation,
  onUpdateQuotationStatus,
  onConvertQuotationToOrder,
  onDeleteQuotation,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [convertingId, setConvertingId] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const defaultValidUntil = useMemo(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 14);
    return dt.toISOString().slice(0, 10);
  }, []);

  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [buyerCompanyName, setBuyerCompanyName] = useState('');
  const [buyerGstin, setBuyerGstin] = useState('');
  const [city, setCity] = useState(settings.storeCity || '');
  const [state, setState] = useState(settings.storeState || 'Uttar Pradesh');
  const [pincode, setPincode] = useState(settings.storePincode || '');
  const [validUntil, setValidUntil] = useState(defaultValidUntil);
  const [discountTotal, setDiscountTotal] = useState('0');
  const [note, setNote] = useState('');
  const [pickProductId, setPickProductId] = useState(products[0]?.id || '');
  const [pickQty, setPickQty] = useState('1');
  const [draftItems, setDraftItems] = useState<OrderItem[]>([]);

  const handleSelectCustomer = (cid: string) => {
    setCustomerId(cid);
    const c = customers.find((item) => item.id === cid);
    if (c) {
      setCustomerName(c.name);
      setCustomerPhone(c.phone);
      setBuyerCompanyName(c.companyName || '');
      setBuyerGstin(c.gstin || '');
      setCity(c.city || settings.storeCity || '');
      setState(c.state || settings.storeState || '');
      setPincode(c.pincode || settings.storePincode || '');
    }
  };

  const handleAddItem = () => {
    const prod = products.find((p) => p.id === pickProductId) || products[0];
    if (!prod) return;
    const qty = Math.max(1, Math.round(Number(pickQty) || 1));
    const lineTotal = Number((prod.price * qty).toFixed(2));
    setDraftItems((prev) => {
      const idx = prev.findIndex((i) => i.productId === prod.id);
      if (idx >= 0) {
        return prev.map((it, i) =>
          i === idx
            ? {
                ...it,
                qty: it.qty + qty,
                lineTotal: Number(((it.qty + qty) * it.price).toFixed(2)),
              }
            : it,
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          sku: prod.sku,
          name: prod.name,
          hsnCode: prod.hsnCode || '',
          qty,
          price: prod.price,
          gstRate: prod.gstRate,
          lineTotal,
        },
      ];
    });
    setPickQty('1');
  };

  const totals = useMemo(() => {
    let taxable = 0;
    let gst = 0;
    let gross = 0;
    for (const it of draftItems) {
      const div = 1 + (it.gstRate || 0) / 100;
      const t = it.lineTotal / div;
      taxable += t;
      gst += it.lineTotal - t;
      gross += it.lineTotal;
    }
    const disc = Math.max(0, Math.min(gross, Number(discountTotal) || 0));
    return {
      subtotal: Number(taxable.toFixed(2)),
      gstTotal: Number(gst.toFixed(2)),
      discountTotal: Number(disc.toFixed(2)),
      grandTotal: Number(Math.max(0, gross - disc).toFixed(2)),
    };
  }, [draftItems, discountTotal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMsg('Enter buyer name and phone number.');
      return;
    }
    if (draftItems.length === 0) {
      setErrorMsg('Add at least one item to the quotation.');
      return;
    }
    setSaving(true);
    try {
      await onCreateQuotation({
        customerId: customerId || undefined,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        buyerCompanyName: buyerCompanyName.trim() || undefined,
        buyerGstin: buyerGstin.trim().toUpperCase() || undefined,
        city: city.trim() || undefined,
        state: state.trim() || settings.storeState,
        pincode: pincode.trim() || settings.storePincode || '000000',
        validUntil,
        items: draftItems,
        ...totals,
        note: note.trim() || undefined,
      });
      setShowForm(false);
      setCustomerId('');
      setCustomerName('');
      setCustomerPhone('');
      setBuyerCompanyName('');
      setBuyerGstin('');
      setDiscountTotal('0');
      setNote('');
      setDraftItems([]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save quotation');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-800 shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900 inline-flex items-center gap-1.5">
              Quotations &amp; Proforma Invoices ({quotations.length})
              {expanded ? (
                <ChevronUp className="w-4 h-4 text-stone-400" />
              ) : (
                <ChevronDown className="w-4 h-4 text-stone-400" />
              )}
            </h3>
            <p className="text-xs text-stone-500">
              Send B2B/bulk proforma PDFs and convert approved quotes to orders in 1 click
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setExpanded(true);
            setShowForm((v) => !v);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 hover:bg-emerald-950 text-white text-xs font-semibold whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          {showForm ? 'Close Builder' : 'New Quotation'}
        </button>
      </div>

      {expanded && showForm && (
        <form
          onSubmit={handleSubmit}
          className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <label className="text-[11px] font-semibold text-stone-600">
              Existing Customer
              <select
                value={customerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs"
              >
                <option value="">Manual entry...</option>
                {customers.slice(0, 80).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Buyer Name *
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs"
              />
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Phone *
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs tabular-nums"
              />
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Valid Until
              <input
                type="date"
                required
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs"
              />
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Company (optional)
              <input
                type="text"
                value={buyerCompanyName}
                onChange={(e) => setBuyerCompanyName(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs"
              />
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Buyer GSTIN (optional)
              <input
                type="text"
                value={buyerGstin}
                onChange={(e) => setBuyerGstin(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs font-mono uppercase"
              />
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              State
              <input
                type="text"
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs"
              />
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Pincode
              <input
                type="text"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs tabular-nums"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-end gap-2 pt-1">
            <label className="text-[11px] font-semibold text-stone-600 flex-1 min-w-[200px]">
              Add Product
              <select
                value={pickProductId}
                onChange={(e) => setPickProductId(e.target.value)}
                className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatINR(p.price)}, GST {p.gstRate}%)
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
            <button
              type="button"
              onClick={handleAddItem}
              className="px-3 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-semibold whitespace-nowrap"
            >
              + Add Item
            </button>
          </div>

          {draftItems.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-stone-50 text-[11px] text-stone-500">
                  <tr>
                    <th className="text-left px-3 py-1.5 font-semibold">Item</th>
                    <th className="text-right px-2 py-1.5 font-semibold">Qty</th>
                    <th className="text-right px-2 py-1.5 font-semibold">Rate</th>
                    <th className="text-right px-3 py-1.5 font-semibold">Amount</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums">
                  {draftItems.map((it, idx) => (
                    <tr key={`${it.productId}-${idx}`}>
                      <td className="px-3 py-1.5 text-stone-900 font-medium">{it.name}</td>
                      <td className="px-2 py-1.5 text-right">{it.qty}</td>
                      <td className="px-2 py-1.5 text-right">{formatINR(it.price)}</td>
                      <td className="px-3 py-1.5 text-right font-semibold">{formatINR(it.lineTotal)}</td>
                      <td className="pr-2 text-right">
                        <button
                          type="button"
                          onClick={() => setDraftItems((prev) => prev.filter((_, i) => i !== idx))}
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

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-[11px] font-semibold text-stone-600 inline-flex items-center gap-1.5">
                Discount (₹)
                <input
                  type="number"
                  min="0"
                  value={discountTotal}
                  onChange={(e) => setDiscountTotal(e.target.value)}
                  className="w-24 px-2 py-1 rounded-lg border border-stone-200 bg-white text-xs tabular-nums"
                />
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Payment terms / note..."
                className="w-56 px-2.5 py-1 rounded-lg border border-stone-200 bg-white text-xs"
              />
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-stone-900 tabular-nums">
                Total: {formatINR(totals.grandTotal)}
              </span>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Quotation'}
              </button>
            </div>
          </div>
          {errorMsg && <p className="text-xs font-medium text-rose-700">{errorMsg}</p>}
        </form>
      )}

      {expanded && (
        quotations.length === 0 ? (
          <p className="text-xs text-stone-500 py-5 text-center bg-stone-50 rounded-xl border border-dashed border-stone-200">
            No quotations yet. Create a proforma invoice above to share with wholesale or retail buyers.
          </p>
        ) : (
          <div className="space-y-2.5">
            {quotations.map((q) => {
              const waUrl = q.customerPhone
                ? buildWhatsAppLink(
                    q.customerPhone,
                    `Namaste ${q.customerName}, quotation *${q.quoteNumber}* from ${settings.storeName} for ${formatINR(q.grandTotal)} is ready (valid until ${q.validUntil}). Reply YES to confirm your order!`,
                  )
                : '';
              return (
                <div
                  key={q.id}
                  className="p-3 rounded-xl border border-stone-200 bg-stone-50/40 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-stone-900">{q.quoteNumber}</span>
                      <span className="font-semibold text-stone-800">{q.customerName}</span>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${STATUS_CLS[q.status]}`}
                      >
                        {q.status}
                      </span>
                      {q.convertedOrderNumber && (
                        <span className="text-[11px] font-mono text-emerald-800 font-semibold">
                          → {q.convertedOrderNumber}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
                      {q.items.length} item(s) · {formatINR(q.grandTotal)} · Valid until {q.validUntil}
                      {q.buyerGstin ? ` · GSTIN: ${q.buyerGstin}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => downloadQuotationRecordPdf(q, settings)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-stone-800 text-[11px] font-semibold whitespace-nowrap"
                    >
                      <FileDown className="w-3.5 h-3.5" />
                      Proforma PDF
                    </button>
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => {
                          if (q.status === 'draft') onUpdateQuotationStatus(q, 'sent');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold whitespace-nowrap"
                      >
                        <MessageCircle className="w-3 h-3" />
                        WhatsApp
                      </a>
                    )}
                    {q.status !== 'converted' && q.status !== 'cancelled' && (
                      <button
                        type="button"
                        disabled={convertingId === q.id}
                        onClick={async () => {
                          setConvertingId(q.id);
                          try {
                            await onConvertQuotationToOrder(q);
                          } finally {
                            setConvertingId('');
                          }
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-900 hover:bg-emerald-900 text-white text-[11px] font-semibold whitespace-nowrap disabled:opacity-50"
                      >
                        <ArrowRight className="w-3 h-3" />
                        {convertingId === q.id ? 'Converting...' : 'Convert to Order'}
                      </button>
                    )}
                    {isAdmin &&
                      (confirmDeleteId === q.id ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteQuotation(q.id);
                            setConfirmDeleteId('');
                          }}
                          className="px-2 py-1.5 rounded-lg bg-rose-700 text-white text-[11px] font-semibold whitespace-nowrap"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(q.id)}
                          className="p-1.5 rounded-lg border border-stone-200 bg-white text-stone-400 hover:text-rose-700"
                          title="Delete quotation"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}
    </div>
  );
};
