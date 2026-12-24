import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, FileDown, Search, Store, Warehouse } from 'lucide-react';
import { Product, PublicStoreSettings, StockLocation, StockTransfer } from '../types/commerce';
import {
  downloadStockTransferPdf,
  formatINR,
  getProductSplitStock,
  getStockLocationLabel,
} from '../utils/commerceHelpers';

interface GodownTransferPanelProps {
  products: Product[];
  stockTransfers: StockTransfer[];
  settings: PublicStoreSettings;
  onCreateStockTransfer: (payload: {
    productId: string;
    fromLocation: StockLocation;
    toLocation: StockLocation;
    qty: number;
    dateStr: string;
    note?: string;
  }) => Promise<void>;
}

export const GodownTransferPanel: React.FC<GodownTransferPanelProps> = ({
  products,
  stockTransfers,
  settings,
  onCreateStockTransfer,
}) => {
  const [productId, setProductId] = useState(products[0]?.id || '');
  const [fromLocation, setFromLocation] = useState<StockLocation>('godown');
  const [qty, setQty] = useState('1');
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const toLocation: StockLocation = fromLocation === 'godown' ? 'main_shop' : 'godown';

  const summary = useMemo(() => {
    let shopUnits = 0;
    let godownUnits = 0;
    let shopValue = 0;
    let godownValue = 0;
    for (const p of products) {
      const split = getProductSplitStock(p);
      shopUnits += split.shopStock;
      godownUnits += split.godownStock;
      shopValue += split.shopStock * p.price;
      godownValue += split.godownStock * p.price;
    }
    return { shopUnits, godownUnits, shopValue, godownValue };
  }, [products]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === productId) || products[0],
    [products, productId],
  );

  const selectedSplit = selectedProduct
    ? getProductSplitStock(selectedProduct)
    : { shopStock: 0, godownStock: 0 };
  const availableInSource =
    fromLocation === 'main_shop' ? selectedSplit.shopStock : selectedSplit.godownStock;

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
  }, [products, query]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!selectedProduct) {
      setErrorMsg('Select a product to transfer.');
      return;
    }
    const parsedQty = Math.round(Number(qty));
    if (!Number.isFinite(parsedQty) || parsedQty < 1) {
      setErrorMsg('Enter a valid transfer quantity (at least 1).');
      return;
    }
    if (parsedQty > availableInSource) {
      setErrorMsg(
        `Only ${availableInSource} unit(s) available in ${getStockLocationLabel(fromLocation)}.`,
      );
      return;
    }
    setSaving(true);
    try {
      await onCreateStockTransfer({
        productId: selectedProduct.id,
        fromLocation,
        toLocation,
        qty: parsedQty,
        dateStr,
        note: note.trim() || undefined,
      });
      setQty('1');
      setNote('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Stock transfer failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-4 rounded-2xl bg-white border border-stone-200/80 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-800 shrink-0">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Main Shop Stock
            </p>
            <p className="text-lg font-bold text-stone-900 tabular-nums">
              {summary.shopUnits.toLocaleString('en-IN')} units
            </p>
            <p className="text-xs text-stone-500 tabular-nums">
              Retail value: {formatINR(summary.shopValue)}
            </p>
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-white border border-stone-200/80 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-800 shrink-0">
            <Warehouse className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Godown Stock
            </p>
            <p className="text-lg font-bold text-stone-900 tabular-nums">
              {summary.godownUnits.toLocaleString('en-IN')} units
            </p>
            <p className="text-xs text-stone-500 tabular-nums">
              Retail value: {formatINR(summary.godownValue)}
            </p>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="p-4 rounded-2xl bg-white border border-stone-200/80 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
            <ArrowLeftRight className="w-4 h-4 text-emerald-700" />
            Transfer Stock Between Main Shop & Godown
          </h4>
          <button
            type="button"
            onClick={() => setFromLocation(toLocation)}
            className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-800 whitespace-nowrap"
          >
            Swap: {getStockLocationLabel(fromLocation)} → {getStockLocationLabel(toLocation)}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="text-[11px] font-semibold text-stone-600 lg:col-span-2">
            Product
            <select
              value={selectedProduct?.id || ''}
              onChange={(e) => setProductId(e.target.value)}
              className="mt-1 w-full px-2.5 py-2 rounded-lg border border-stone-200 bg-stone-50 text-xs text-stone-900"
            >
              {products.map((p) => {
                const sp = getProductSplitStock(p);
                return (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.sku}) — Shop: {sp.shopStock} | Godown: {sp.godownStock}
                  </option>
                );
              })}
            </select>
          </label>
          <label className="text-[11px] font-semibold text-stone-600">
            Quantity (max {availableInSource})
            <input
              type="number"
              min="1"
              max={Math.max(1, availableInSource)}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="mt-1 w-full px-2.5 py-2 rounded-lg border border-stone-200 bg-stone-50 text-xs text-stone-900 tabular-nums"
            />
          </label>
          <label className="text-[11px] font-semibold text-stone-600">
            Date
            <input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="mt-1 w-full px-2.5 py-2 rounded-lg border border-stone-200 bg-stone-50 text-xs text-stone-900"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note (e.g. Weekend refill, vehicle #)"
            className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-stone-200 bg-stone-50 text-xs text-stone-900"
          />
          <button
            type="submit"
            disabled={saving || availableInSource < 1}
            className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
          >
            {saving
              ? 'Transferring...'
              : `Move to ${getStockLocationLabel(toLocation)}`}
          </button>
        </div>

        {errorMsg && <p className="text-xs font-medium text-rose-700">{errorMsg}</p>}
      </form>

      <div className="bg-white border border-stone-200/80 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold text-stone-900">Stock by Location</h4>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search product or SKU..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-stone-200 bg-stone-50 text-xs"
            />
          </div>
        </div>
        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-white">
              <tr className="text-left text-[11px] uppercase tracking-wider text-stone-500 border-b border-stone-200">
                <th className="py-2 pr-2 font-semibold">Product</th>
                <th className="py-2 px-2 font-semibold">SKU</th>
                <th className="py-2 px-2 font-semibold text-right">Main Shop</th>
                <th className="py-2 px-2 font-semibold text-right">Godown</th>
                <th className="py-2 pl-2 font-semibold text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredProducts.slice(0, 100).map((p) => {
                const sp = getProductSplitStock(p);
                return (
                  <tr key={p.id} className="hover:bg-stone-50/70">
                    <td className="py-2 pr-2 font-medium text-stone-900">{p.name}</td>
                    <td className="py-2 px-2 font-mono text-[11px] text-stone-500">{p.sku}</td>
                    <td className="py-2 px-2 text-right font-semibold text-emerald-800 tabular-nums">
                      {sp.shopStock}
                    </td>
                    <td className="py-2 px-2 text-right font-semibold text-amber-800 tabular-nums">
                      {sp.godownStock}
                    </td>
                    <td className="py-2 pl-2 text-right font-bold text-stone-900 tabular-nums">
                      {sp.shopStock + sp.godownStock}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-white border border-stone-200/80 rounded-2xl p-4 space-y-3">
        <h4 className="text-xs font-bold text-stone-900">Recent Stock Transfers</h4>
        {stockTransfers.length === 0 ? (
          <p className="text-xs text-stone-500 py-5 text-center bg-stone-50 rounded-xl border border-dashed border-stone-200">
            No internal stock transfers recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-stone-500 border-b border-stone-200">
                  <th className="py-2 pr-2 font-semibold">Slip #</th>
                  <th className="py-2 px-2 font-semibold">Date</th>
                  <th className="py-2 px-2 font-semibold">Product</th>
                  <th className="py-2 px-2 font-semibold">Route</th>
                  <th className="py-2 px-2 font-semibold text-right">Qty</th>
                  <th className="py-2 pl-2 font-semibold text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {stockTransfers.slice(0, 50).map((t) => (
                  <tr key={t.id} className="hover:bg-stone-50/70">
                    <td className="py-2 pr-2 font-mono text-[11px] font-semibold text-stone-800 whitespace-nowrap">
                      {t.transferNumber}
                    </td>
                    <td className="py-2 px-2 text-stone-600 tabular-nums whitespace-nowrap">
                      {t.dateStr}
                    </td>
                    <td className="py-2 px-2">
                      <p className="font-medium text-stone-900">{t.productName}</p>
                      {t.note && <p className="text-[11px] text-stone-500">{t.note}</p>}
                    </td>
                    <td className="py-2 px-2 text-stone-700 whitespace-nowrap">
                      {getStockLocationLabel(t.fromLocation)} → {getStockLocationLabel(t.toLocation)}
                    </td>
                    <td className="py-2 px-2 text-right font-bold text-stone-900 tabular-nums">
                      {t.qty}
                    </td>
                    <td className="py-2 pl-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => downloadStockTransferPdf(t, settings)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-stone-800 text-[11px] font-semibold whitespace-nowrap"
                      >
                        <FileDown className="w-3 h-3" />
                        Slip PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
