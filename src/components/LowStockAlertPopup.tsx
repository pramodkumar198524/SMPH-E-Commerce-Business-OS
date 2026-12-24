import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRight,
  Download,
  MessageCircle,
  PackagePlus,
  X,
} from 'lucide-react';
import type { Product, PublicStoreSettings, Supplier } from '../types/commerce';
import {
  buildWhatsAppLink,
  downloadPurchaseOrderPdf,
  formatINR,
} from '../utils/commerceHelpers';
import { notifySuccess } from '../utils/feedbackToast';

interface LowStockAlertPopupProps {
  open: boolean;
  products: Product[];
  suppliers: Supplier[];
  settings: PublicStoreSettings;
  lang: 'en' | 'hi';
  onOpenPurchaseOrders: () => void;
  onClose: () => void;
}

export const LowStockAlertPopup: React.FC<LowStockAlertPopupProps> = ({
  open,
  products,
  suppliers,
  settings,
  lang,
  onOpenPurchaseOrders,
  onClose,
}) => {
  const hi = lang === 'hi';
  const [threshold, setThreshold] = useState(5);
  const [supplierId, setSupplierId] = useState('');
  const [qtys, setQtys] = useState<Record<string, number>>({});

  const lowStockItems = useMemo(
    () =>
      products
        .filter((p) => p.stock <= threshold)
        .sort((a, b) => a.stock - b.stock),
    [products, threshold],
  );

  const activeSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) || suppliers[0] || null,
    [suppliers, supplierId],
  );

  const buildPayload = () => {
    const poNumber = `PO-LOW-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`;
    const items = lowStockItems.slice(0, 30).map((p) => {
      const qty = Math.max(1, Number(qtys[p.id]) || Math.max(10, threshold * 3 - p.stock));
      return {
        name: p.name,
        sku: p.sku,
        qty,
        unit: p.unit || 'Unit',
        rate: Math.max(1, Math.round(p.price * 0.72 * 100) / 100),
      };
    });
    return { poNumber, items };
  };

  const waHref = useMemo(() => {
    if (lowStockItems.length === 0) return '';
    const { poNumber, items } = buildPayload();
    const lines = items
      .slice(0, 15)
      .map((it, idx) => `${idx + 1}. ${it.name} (${it.sku}) — Qty: ${it.qty} ${it.unit}`);
    const body = hi
      ? [
          `नमस्ते ${activeSupplier?.name || 'सप्लायर'},`,
          `*${settings.storeName}* से लो-स्टॉक परचेज ऑर्डर *${poNumber}*:`,
          '',
          ...lines,
          '',
          'कृपया स्टॉक उपलब्धता, रेट और डिस्पैच तारीख कन्फर्म करें।',
        ].join('\n')
      : [
          `Hello ${activeSupplier?.name || 'Supplier'},`,
          `Low-stock Purchase Order *${poNumber}* from *${settings.storeName}*:`,
          '',
          ...lines,
          '',
          'Please confirm availability, wholesale rate & dispatch date.',
        ].join('\n');
    return buildWhatsAppLink(activeSupplier?.phone || settings.whatsappNumber, body);
  }, [lowStockItems, qtys, activeSupplier, settings, threshold, hi]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[93] flex items-center justify-center p-3 sm:p-4 bg-stone-950/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl border-2 border-rose-300 overflow-hidden">
        <div className="bg-gradient-to-r from-rose-900 to-rose-700 text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold truncate">
                {hi ? 'लो-स्टॉक अलर्ट और तुरंत सप्लायर PO' : 'Low-Stock Alert & Quick Supplier PO'}
              </h2>
              <p className="text-[11px] text-rose-100">
                {hi
                  ? `${lowStockItems.length} प्रोडक्ट स्टॉक ≤ ${threshold} यूनिट`
                  : `${lowStockItems.length} SKU(s) at or below ${threshold} units`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/15"
            aria-label={hi ? 'बंद करें' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 border-b border-stone-200 bg-stone-50 flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-1.5 font-semibold text-stone-700">
            {hi ? 'सीमा ≤' : 'Alert ≤'}
            <input
              type="number"
              min={0}
              max={100}
              value={threshold}
              onChange={(e) => setThreshold(Math.max(0, Number(e.target.value) || 0))}
              className="w-16 px-2 py-1 rounded-lg border border-stone-300 bg-white font-mono"
            />
          </label>
          <label className="inline-flex items-center gap-1.5 font-semibold text-stone-700 flex-1 min-w-[180px]">
            {hi ? 'सप्लायर:' : 'Supplier:'}
            <select
              value={activeSupplier?.id || ''}
              onChange={(e) => setSupplierId(e.target.value)}
              className="flex-1 px-2 py-1 rounded-lg border border-stone-300 bg-white"
            >
              {suppliers.length === 0 ? (
                <option value="">{hi ? 'डिफ़ॉल्ट / WhatsApp' : 'Default / Store WhatsApp'}</option>
              ) : (
                suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.phone ? `(${s.phone})` : ''}
                  </option>
                ))
              )}
            </select>
          </label>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {lowStockItems.length === 0 ? (
            <div className="py-10 text-center text-sm text-stone-500">
              {hi
                ? `बढ़िया! किसी भी प्रोडक्ट का स्टॉक ${threshold} से कम नहीं है।`
                : `All products are stocked above ${threshold} units.`}
            </div>
          ) : (
            lowStockItems.slice(0, 30).map((p) => {
              const suggested = Math.max(10, threshold * 3 - p.stock);
              const qty = qtys[p.id] ?? suggested;
              return (
                <div
                  key={p.id}
                  className="p-2.5 rounded-xl border border-stone-200 bg-white flex items-center gap-3 text-xs"
                >
                  <div className="w-10 h-10 rounded-lg bg-stone-100 border border-stone-200 overflow-hidden shrink-0">
                    {p.imageUrl ? (
                      <img src={p.imageUrl} alt={p.name} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-stone-400">
                        <PackagePlus className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-stone-900 truncate">{p.name}</p>
                    <p className="text-[11px] text-stone-500">
                      SKU: {p.sku} · {formatINR(p.price)}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-md font-bold tabular-nums whitespace-nowrap ${
                      p.stock <= 0
                        ? 'bg-rose-100 text-rose-900'
                        : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    {p.stock <= 0
                      ? hi
                        ? 'खत्म (0)'
                        : 'OUT (0)'
                      : hi
                        ? `बचे ${p.stock}`
                        : `${p.stock} left`}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={9999}
                    value={qty}
                    onChange={(e) =>
                      setQtys((prev) => ({
                        ...prev,
                        [p.id]: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    title={hi ? 'PO मात्रा' : 'PO Qty'}
                    className="w-16 px-2 py-1 rounded-lg border border-stone-300 text-center font-mono"
                  />
                </div>
              );
            })
          )}
        </div>

        <div className="p-4 border-t border-stone-200 bg-stone-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenPurchaseOrders();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-semibold"
          >
            {hi ? 'Purchase Orders खोलें' : 'Open Purchase Orders'}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={lowStockItems.length === 0}
              onClick={() => {
                const { poNumber, items } = buildPayload();
                downloadPurchaseOrderPdf({
                  settings,
                  poNumber,
                  supplierName: activeSupplier?.name || 'Supplier (To Be Assigned)',
                  supplierPhone: activeSupplier?.phone || settings.whatsappNumber,
                  supplierGstin: activeSupplier?.gstin,
                  supplierCity: activeSupplier?.city,
                  expectedDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
                  notes: `Quick low-stock reorder PO (threshold <= ${threshold} units).`,
                  items,
                });
                notifySuccess(
                  hi
                    ? `PO PDF (${poNumber}) डाउनलोड हो गया।`
                    : `Downloaded ${poNumber}.pdf for ${items.length} SKU(s).`,
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              {hi ? 'PO PDF' : 'PO PDF'}
            </button>
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                {hi ? 'WhatsApp PO भेजें' : 'Send PO on WhatsApp'}
              </a>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
