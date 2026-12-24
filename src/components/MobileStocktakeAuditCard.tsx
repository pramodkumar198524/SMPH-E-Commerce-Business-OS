import React, { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Download, Minus, Plus, RotateCcw, Search } from 'lucide-react';
import { Product } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

interface MobileStocktakeAuditCardProps {
  products: Product[];
  onSaveProduct: (product: Omit<Product, 'createdAt' | 'updatedAt'>) => Promise<void>;
}

export const MobileStocktakeAuditCard: React.FC<MobileStocktakeAuditCardProps> = ({
  products,
  onSaveProduct,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [onlyVariance, setOnlyVariance] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [applying, setApplying] = useState(false);
  const [notice, setNotice] = useState('');

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.category?.trim()) set.add(p.category.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [products]);

  const setPhysicalCount = (productId: string, val: number) => {
    setCounts((prev) => ({
      ...prev,
      [productId]: Math.max(0, Math.floor(val)),
    }));
  };

  const summary = useMemo(() => {
    let counted = 0;
    let matched = 0;
    let shortItems = 0;
    let excessItems = 0;
    let netValueDiff = 0;
    const changedProducts: { product: Product; physical: number; diff: number }[] = [];

    products.forEach((p) => {
      if (typeof counts[p.id] !== 'number') return;
      counted += 1;
      const diff = counts[p.id] - p.stock;
      if (diff === 0) matched += 1;
      else if (diff < 0) shortItems += 1;
      else excessItems += 1;
      netValueDiff += diff * p.price;
      if (diff !== 0) {
        changedProducts.push({ product: p, physical: counts[p.id], diff });
      }
    });

    return { counted, matched, shortItems, excessItems, netValueDiff, changedProducts };
  }, [products, counts]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (q && !p.name.toLowerCase().includes(q) && !(p.sku || '').toLowerCase().includes(q)) {
        return false;
      }
      if (onlyVariance) {
        if (typeof counts[p.id] !== 'number') return false;
        return counts[p.id] !== p.stock;
      }
      return true;
    });
  }, [products, search, categoryFilter, onlyVariance, counts]);

  const handleExportCsv = () => {
    const header = 'SKU,Product Name,Category,System Stock,Physical Count,Variance Qty,Unit Price,Variance Value\n';
    const rows = products
      .filter((p) => typeof counts[p.id] === 'number')
      .map((p) => {
        const physical = counts[p.id];
        const diff = physical - p.stock;
        const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
        return [
          esc(p.sku || p.id),
          esc(p.name),
          esc(p.category || ''),
          p.stock,
          physical,
          diff,
          p.price,
          (diff * p.price).toFixed(2),
        ].join(',');
      })
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stocktake-variance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleApplyAdjustments = async () => {
    if (summary.changedProducts.length === 0) return;
    setApplying(true);
    setNotice('');
    try {
      for (const item of summary.changedProducts) {
        await onSaveProduct({
          id: item.product.id,
          sku: item.product.sku,
          esinCode: item.product.esinCode,
          name: item.product.name,
          category: item.product.category,
          description: item.product.description,
          price: item.product.price,
          mrp: item.product.mrp,
          gstRate: item.product.gstRate,
          hsnCode: item.product.hsnCode,
          stock: item.physical,
          unit: item.product.unit,
          imageUrl: item.product.imageUrl,
          galleryUrls: item.product.galleryUrls,
          sourceUrl: item.product.sourceUrl,
          rating: item.product.rating,
          isPublished: item.product.isPublished,
          merchantId: item.product.merchantId,
          merchantName: item.product.merchantName,
          variants: item.product.variants,
          wholesaleSlabs: item.product.wholesaleSlabs,
          batchNo: item.product.batchNo,
          expiryDate: item.product.expiryDate,
          shopStock: item.product.shopStock,
          godownStock: item.product.godownStock,
          warrantyMonths: item.product.warrantyMonths,
        });
      }
      setNotice(`Updated stock for ${summary.changedProducts.length} product(s) successfully.`);
      setCounts({});
      window.setTimeout(() => setNotice(''), 3500);
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div className="bg-stone-50 border border-stone-200 rounded-xl p-3">
          <p className="text-stone-500">Counted</p>
          <p className="text-base font-bold text-stone-900 tabular-nums">
            {summary.counted} / {products.length}
          </p>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3">
          <p className="text-emerald-800">Matched</p>
          <p className="text-base font-bold text-emerald-950 tabular-nums">{summary.matched}</p>
        </div>
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3">
          <p className="text-rose-800">Shortage</p>
          <p className="text-base font-bold text-rose-900 tabular-nums">{summary.shortItems}</p>
        </div>
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-3">
          <p className="text-sky-800">Excess</p>
          <p className="text-base font-bold text-sky-900 tabular-nums">{summary.excessItems}</p>
        </div>
        <div className="bg-stone-50 border border-stone-200 rounded-xl p-3 col-span-2 lg:col-span-1">
          <p className="text-stone-500">Variance Value</p>
          <p
            className={`text-base font-bold tabular-nums ${
              summary.netValueDiff < 0
                ? 'text-rose-700'
                : summary.netValueDiff > 0
                  ? 'text-emerald-800'
                  : 'text-stone-900'
            }`}
          >
            {summary.netValueDiff > 0 ? '+' : ''}
            {formatINR(summary.netValueDiff)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product or SKU..."
            className="w-full pl-8 pr-3 py-2 border border-stone-200 rounded-lg bg-white"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 border border-stone-200 rounded-lg bg-white"
        >
          <option value="all">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-stone-200 rounded-lg bg-white cursor-pointer whitespace-nowrap">
          <input
            type="checkbox"
            checked={onlyVariance}
            onChange={(e) => setOnlyVariance(e.target.checked)}
            className="accent-emerald-900"
          />
          <span>Variance Only</span>
        </label>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={summary.counted === 0}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-stone-200 bg-white font-semibold hover:bg-stone-50 disabled:opacity-40 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
        <button
          type="button"
          onClick={() => setCounts({})}
          disabled={summary.counted === 0}
          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50 disabled:opacity-40"
          title="Clear counts"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleApplyAdjustments}
          disabled={summary.changedProducts.length === 0 || applying}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          {applying
            ? 'Updating...'
            : `Apply Adjustments (${summary.changedProducts.length})`}
        </button>
      </div>

      {notice && (
        <p className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
          {notice}
        </p>
      )}

      <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
        {filteredProducts.length === 0 ? (
          <div className="py-10 text-center text-stone-400 border border-stone-200 rounded-xl bg-white">
            <ClipboardCheck className="w-6 h-6 mx-auto mb-1 opacity-50" />
            No items match current filters.
          </div>
        ) : (
          filteredProducts.map((p) => {
            const hasCount = typeof counts[p.id] === 'number';
            const physical = hasCount ? counts[p.id] : p.stock;
            const diff = hasCount ? physical - p.stock : 0;
            return (
              <div
                key={p.id}
                className={`border rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 bg-white ${
                  !hasCount
                    ? 'border-stone-200'
                    : diff === 0
                      ? 'border-emerald-200 bg-emerald-50/30'
                      : diff < 0
                        ? 'border-rose-200 bg-rose-50/30'
                        : 'border-sky-200 bg-sky-50/30'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-stone-900 truncate">{p.name}</p>
                  <p className="text-[11px] text-stone-500 font-mono">
                    {p.sku || p.id} · System: <strong>{p.stock}</strong> {p.unit} · ₹{p.price}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPhysicalCount(p.id, physical - 1)}
                    className="w-8 h-8 rounded-lg border border-stone-300 bg-white flex items-center justify-center hover:bg-stone-50"
                    aria-label="Decrease count"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={0}
                    value={hasCount ? counts[p.id] : ''}
                    placeholder={String(p.stock)}
                    onChange={(e) => {
                      if (e.target.value === '') {
                        setCounts((prev) => {
                          const next = { ...prev };
                          delete next[p.id];
                          return next;
                        });
                      } else {
                        setPhysicalCount(p.id, Number(e.target.value));
                      }
                    }}
                    className="w-16 text-center py-1.5 border border-stone-300 rounded-lg font-mono font-bold tabular-nums bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setPhysicalCount(p.id, physical + 1)}
                    className="w-8 h-8 rounded-lg border border-stone-300 bg-white flex items-center justify-center hover:bg-stone-50"
                    aria-label="Increase count"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <div className="w-20 text-right tabular-nums font-semibold">
                    {!hasCount ? (
                      <span className="text-stone-400">Pending</span>
                    ) : diff === 0 ? (
                      <span className="text-emerald-700">Matched</span>
                    ) : (
                      <span className={diff < 0 ? 'text-rose-700' : 'text-sky-700'}>
                        {diff > 0 ? `+${diff}` : diff} ({formatINR(diff * p.price)})
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
