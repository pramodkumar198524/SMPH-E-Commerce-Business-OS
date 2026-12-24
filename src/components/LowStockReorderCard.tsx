import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  MessageCircle,
  PackagePlus,
} from 'lucide-react';
import { Product, PublicStoreSettings, Supplier } from '../types/commerce';
import {
  buildWhatsAppLink,
  downloadPurchaseOrderPdf,
  formatINR,
} from '../utils/commerceHelpers';

interface LowStockReorderCardProps {
  products: Product[];
  suppliers: Supplier[];
  settings: PublicStoreSettings;
}

export function LowStockReorderCard({
  products,
  suppliers,
  settings,
}: LowStockReorderCardProps) {
  const [threshold, setThreshold] = useState(5);
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [orderQtys, setOrderQtys] = useState<Record<string, number>>({});
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [poStatus, setPoStatus] = useState('');

  const lowStockProducts = useMemo(() => {
    return products
      .filter((p) => p.stock <= threshold)
      .sort((a, b) => a.stock - b.stock);
  }, [products, threshold]);

  const activeSupplier = useMemo(() => {
    return suppliers.find((s) => s.id === selectedSupplierId) || suppliers[0] || null;
  }, [suppliers, selectedSupplierId]);

  const chosenProducts = useMemo(() => {
    const anyExplicit = lowStockProducts.some((p) => selectedIds[p.id]);
    return lowStockProducts.filter((p) => (anyExplicit ? Boolean(selectedIds[p.id]) : true));
  }, [lowStockProducts, selectedIds]);

  const buildPoPayload = () => {
    const poNumber = `PO-LOW-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}`;
    const items = chosenProducts.map((p) => {
      const qty = Math.max(1, Number(orderQtys[p.id]) || Math.max(10, threshold * 3 - p.stock));
      const estRate = Math.max(1, Math.round(p.price * 0.72 * 100) / 100);
      return {
        name: p.name,
        sku: p.sku,
        qty,
        unit: p.unit || 'Unit',
        rate: estRate,
      };
    });
    return { poNumber, items };
  };

  const handleDownloadPo = () => {
    if (chosenProducts.length === 0) return;
    const { poNumber, items } = buildPoPayload();
    downloadPurchaseOrderPdf({
      settings,
      poNumber,
      supplierName: activeSupplier?.name || 'Supplier (To Be Assigned)',
      supplierPhone: activeSupplier?.phone || settings.whatsappNumber,
      supplierGstin: activeSupplier?.gstin,
      supplierCity: activeSupplier?.city,
      expectedDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
      notes: `Auto-generated low-stock reorder PO (threshold <= ${threshold} units).`,
      items,
    });
    setPoStatus(`Downloaded ${poNumber}.pdf for ${items.length} low-stock SKU(s).`);
    window.setTimeout(() => setPoStatus(''), 3500);
  };

  const whatsappUrl = useMemo(() => {
    if (chosenProducts.length === 0) return '';
    const { poNumber, items } = buildPoPayload();
    const lines = items
      .slice(0, 20)
      .map((it, idx) => `${idx + 1}. ${it.name} (${it.sku}) — Qty: ${it.qty} ${it.unit}`);
    const text = [
      `Namaste ${activeSupplier?.name || 'Supplier'},`,
      `Purchase Order *${poNumber}* from *${settings.storeName}* (Low-Stock Reorder):`,
      '',
      ...lines,
      '',
      'Please confirm stock availability, wholesale rate & dispatch date.',
    ].join('\n');
    return buildWhatsAppLink(activeSupplier?.phone || settings.whatsappNumber, text);
  }, [chosenProducts, orderQtys, activeSupplier, settings, threshold]);

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-700">
            <PackagePlus className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              Low-Stock Reorder &amp; 1-Click PO
            </h3>
            <p className="text-xs text-stone-500">
              {lowStockProducts.length} SKU{lowStockProducts.length === 1 ? '' : 's'} at or below{' '}
              {threshold} units
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <label className="text-stone-500 whitespace-nowrap">Alert ≤</label>
          <input
            type="number"
            min={0}
            max={100}
            value={threshold}
            onChange={(e) => setThreshold(Math.max(0, Number(e.target.value) || 0))}
            className="w-16 px-2 py-1 border border-stone-300 rounded-lg bg-white font-mono text-center"
          />
        </div>
      </div>

      {lowStockProducts.length === 0 ? (
        <div className="flex items-center gap-2 text-xs text-emerald-900 bg-emerald-50/70 border border-emerald-200 rounded-lg px-3 py-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>All inventory items are stocked above {threshold} units.</span>
        </div>
      ) : (
        <>
          <div className="max-h-56 overflow-y-auto border border-stone-200 rounded-xl divide-y divide-stone-100 text-xs">
            {lowStockProducts.slice(0, 20).map((p) => {
              const checked = Boolean(selectedIds[p.id]);
              const defaultQty = Math.max(10, threshold * 3 - p.stock);
              return (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 hover:bg-stone-50"
                >
                  <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedIds((prev) => ({ ...prev, [p.id]: e.target.checked }))
                      }
                      className="accent-emerald-900"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-stone-900 truncate">{p.name}</p>
                      <p className="text-[11px] font-mono text-stone-500">
                        {p.sku} · Price {formatINR(p.price)}
                      </p>
                    </div>
                  </label>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                        p.stock === 0 ? 'text-rose-700' : 'text-amber-700'
                      }`}
                    >
                      <AlertTriangle className="w-3 h-3" />
                      {p.stock === 0 ? 'Out' : `${p.stock} left`}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={10000}
                      value={orderQtys[p.id] ?? defaultQty}
                      onChange={(e) =>
                        setOrderQtys((prev) => ({
                          ...prev,
                          [p.id]: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      aria-label={`PO quantity for ${p.name}`}
                      className="w-16 px-2 py-1 border border-stone-300 rounded-md font-mono text-right bg-white"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {suppliers.length > 0 && (
              <select
                value={activeSupplier?.id || ''}
                onChange={(e) => setSelectedSupplierId(e.target.value)}
                aria-label="Select supplier for PO"
                className="flex-1 min-w-[160px] px-2.5 py-2 text-xs border border-stone-300 rounded-lg bg-white text-stone-900"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.phone})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={handleDownloadPo}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              1-Click PO PDF ({chosenProducts.length})
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-emerald-300 bg-emerald-50 text-emerald-950 text-xs font-semibold rounded-lg hover:bg-emerald-100 whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-800" />
              Send PO on WhatsApp
            </a>
          </div>
          {poStatus && (
            <p className="text-[11px] font-medium text-emerald-800">{poStatus}</p>
          )}
        </>
      )}
    </div>
  );
}
