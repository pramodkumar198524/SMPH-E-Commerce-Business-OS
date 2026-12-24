import React, { useMemo, useState } from 'react';
import { Layers, Percent, Plus, Trash2 } from 'lucide-react';
import { Product, ProductBundle, ProductBundleItem } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

interface CatalogBundlesBulkPanelProps {
  products: Product[];
  bundles: ProductBundle[];
  onBulkUpsertProducts: (items: Omit<Product, 'createdAt' | 'updatedAt'>[]) => Promise<void>;
  onSaveBundle: (bundle: Omit<ProductBundle, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => Promise<boolean>;
  onToggleBundle: (bundle: ProductBundle) => Promise<void>;
  onDeleteBundle: (bundleId: string) => Promise<void>;
}

export function CatalogBundlesBulkPanel({
  products,
  bundles,
  onBulkUpsertProducts,
  onSaveBundle,
  onToggleBundle,
  onDeleteBundle,
}: CatalogBundlesBulkPanelProps) {
  // === Bulk Price & GST Updater ===
  const [bulkCategory, setBulkCategory] = useState('All');
  const [priceMode, setPriceMode] = useState<'none' | 'percent' | 'flat'>('percent');
  const [priceDelta, setPriceDelta] = useState('5');
  const [scaleMrp, setScaleMrp] = useState(true);
  const [newGstRate, setNewGstRate] = useState<string>('keep');
  const [applyingBulk, setApplyingBulk] = useState(false);
  const [bulkMsg, setBulkMsg] = useState('');

  const categories = useMemo(() => {
    const s = new Set<string>(['All']);
    products.forEach((p) => s.add(p.category));
    return Array.from(s);
  }, [products]);

  const bulkPreview = useMemo(() => {
    const targets =
      bulkCategory === 'All'
        ? products
        : products.filter((p) => p.category === bulkCategory);
    const delta = Number(priceDelta) || 0;
    return targets.map((p) => {
      let nextPrice = p.price;
      let nextMrp = p.mrp;
      if (priceMode === 'percent' && delta !== 0) {
        nextPrice = Math.max(1, Math.round(p.price * (1 + delta / 100)));
        if (scaleMrp) nextMrp = Math.max(nextPrice, Math.round(p.mrp * (1 + delta / 100)));
      } else if (priceMode === 'flat' && delta !== 0) {
        nextPrice = Math.max(1, Math.round((p.price + delta) * 100) / 100);
        if (scaleMrp) nextMrp = Math.max(nextPrice, Math.round((p.mrp + delta) * 100) / 100);
      }
      const nextGst = newGstRate === 'keep' ? p.gstRate : Number(newGstRate);
      return { product: p, nextPrice, nextMrp, nextGst };
    });
  }, [products, bulkCategory, priceMode, priceDelta, scaleMrp, newGstRate]);

  const handleApplyBulk = async () => {
    if (bulkPreview.length === 0) return;
    setApplyingBulk(true);
    setBulkMsg('');
    try {
      const updates: Omit<Product, 'createdAt' | 'updatedAt'>[] = bulkPreview.map(
        ({ product, nextPrice, nextMrp, nextGst }) => ({
          id: product.id,
          sku: product.sku,
          esinCode: product.esinCode || '',
          name: product.name,
          category: product.category,
          description: product.description || '',
          price: nextPrice,
          mrp: nextMrp,
          gstRate: nextGst,
          hsnCode: product.hsnCode,
          stock: product.stock,
          unit: product.unit,
          imageUrl: product.imageUrl || '',
          galleryUrls: product.galleryUrls,
          sourceUrl: product.sourceUrl || '',
          isPublished: product.isPublished,
          merchantId: product.merchantId || '',
          merchantName: product.merchantName || '',
          variants: product.variants,
          wholesaleSlabs: product.wholesaleSlabs,
          batchNo: product.batchNo,
          expiryDate: product.expiryDate,
        }),
      );
      await onBulkUpsertProducts(updates);
      setBulkMsg(`Updated ${updates.length} product(s) successfully.`);
    } finally {
      setApplyingBulk(false);
    }
  };

  // === Product Bundles & Combo Builder ===
  const [bundleName, setBundleName] = useState('');
  const [bundleDesc, setBundleDesc] = useState('');
  const [bundleImage, setBundleImage] = useState('');
  const [comboPrice, setComboPrice] = useState('');
  const [draftItems, setDraftItems] = useState<ProductBundleItem[]>([]);
  const [pickProductId, setPickProductId] = useState('');
  const [pickQty, setPickQty] = useState(1);
  const [savingBundle, setSavingBundle] = useState(false);

  const originalBundleTotal = useMemo(
    () => draftItems.reduce((s, it) => s + it.unitPrice * it.qty, 0),
    [draftItems],
  );

  const handleAddBundleItem = () => {
    const prod = products.find((p) => p.id === pickProductId) || products[0];
    if (!prod) return;
    setDraftItems((prev) => {
      const existing = prev.find((i) => i.productId === prod.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === prod.id ? { ...i, qty: i.qty + Math.max(1, pickQty) } : i,
        );
      }
      return [
        ...prev,
        {
          productId: prod.id,
          name: prod.name,
          qty: Math.max(1, pickQty),
          unitPrice: prod.price,
        },
      ];
    });
    setPickQty(1);
  };

  const handleCreateBundle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bundleName.trim() || draftItems.length === 0) return;
    const finalCombo = Number(comboPrice) || Math.round(originalBundleTotal * 0.9);
    if (finalCombo <= 0) return;
    setSavingBundle(true);
    try {
      const firstProd = products.find((p) => p.id === draftItems[0]?.productId);
      const ok = await onSaveBundle({
        name: bundleName.trim().slice(0, 140),
        description: bundleDesc.trim().slice(0, 500),
        imageUrl: (bundleImage.trim() || firstProd?.imageUrl || '').slice(0, 500),
        comboPrice: finalCombo,
        originalPrice: originalBundleTotal,
        items: draftItems,
        isActive: true,
      });
      if (ok) {
        setBundleName('');
        setBundleDesc('');
        setBundleImage('');
        setComboPrice('');
        setDraftItems([]);
      }
    } finally {
      setSavingBundle(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Bulk Price & GST Slab Updater */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-900">
              <Percent className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-900">Bulk Price &amp; GST Slab Updater</h3>
              <p className="text-xs text-stone-500">
                Apply % markup/markdown, flat ₹ adjustments, or GST rate updates across a category.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-stone-600 tabular-nums">
            {bulkPreview.length} product{bulkPreview.length === 1 ? '' : 's'} matched
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-stone-600 mb-1">Category</label>
            <select
              value={bulkCategory}
              onChange={(e) => setBulkCategory(e.target.value)}
              className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-stone-600 mb-1">Price Action</label>
            <select
              value={priceMode}
              onChange={(e) => setPriceMode(e.target.value as 'none' | 'percent' | 'flat')}
              className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
            >
              <option value="none">Keep Prices Unchanged</option>
              <option value="percent">Adjust by % (e.g. 10 or -5)</option>
              <option value="flat">Adjust by Flat ₹ (e.g. 50 or -20)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-stone-600 mb-1">
              {priceMode === 'percent' ? 'Percent (%)' : priceMode === 'flat' ? 'Amount (₹)' : 'Delta'}
            </label>
            <input
              type="number"
              disabled={priceMode === 'none'}
              value={priceDelta}
              onChange={(e) => setPriceDelta(e.target.value)}
              className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white font-mono disabled:opacity-40"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-stone-600 mb-1">GST Rate Slab</label>
            <select
              value={newGstRate}
              onChange={(e) => setNewGstRate(e.target.value)}
              className="w-full px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
            >
              <option value="keep">Keep Current GST</option>
              <option value="0">0% (Exempt)</option>
              <option value="5">5%</option>
              <option value="12">12%</option>
              <option value="18">18%</option>
              <option value="28">28%</option>
            </select>
          </div>
          <div className="flex flex-col justify-end">
            <button
              type="button"
              disabled={applyingBulk || bulkPreview.length === 0}
              onClick={handleApplyBulk}
              className="w-full py-2 px-3 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
            >
              {applyingBulk ? 'Updating...' : `Apply to ${bulkPreview.length} Items`}
            </button>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-stone-600 cursor-pointer">
          <input
            type="checkbox"
            checked={scaleMrp}
            onChange={(e) => setScaleMrp(e.target.checked)}
            className="accent-emerald-900"
          />
          Also scale MRP proportionally when prices change
        </label>

        {bulkMsg && <p className="text-xs font-semibold text-emerald-800">{bulkMsg}</p>}

        {bulkPreview.length > 0 && (
          <div className="max-h-52 overflow-y-auto border border-stone-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-stone-50 sticky top-0 border-b border-stone-200 text-stone-600">
                <tr>
                  <th className="py-2 px-3 font-semibold">Product</th>
                  <th className="py-2 px-2 font-semibold text-right">Current Price</th>
                  <th className="py-2 px-2 font-semibold text-right">New Price</th>
                  <th className="py-2 px-2 font-semibold text-right">Current GST</th>
                  <th className="py-2 px-3 font-semibold text-right">New GST</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {bulkPreview.slice(0, 25).map(({ product, nextPrice, nextGst }) => (
                  <tr key={product.id}>
                    <td className="py-1.5 px-3 font-medium text-stone-900 truncate max-w-[240px]">
                      {product.name}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono text-stone-500">
                      {formatINR(product.price)}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-semibold text-emerald-900">
                      {formatINR(nextPrice)}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono text-stone-500">
                      {product.gstRate}%
                    </td>
                    <td className="py-1.5 px-3 text-right font-mono font-semibold text-emerald-900">
                      {nextGst}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section 2: Product Bundles & Combo Offers */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-800">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">Product Bundles &amp; Combo Offers</h3>
            <p className="text-xs text-stone-500">
              Active bundles automatically appear inside the dedicated Combos tab on your storefront.
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateBundle} className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              required
              value={bundleName}
              onChange={(e) => setBundleName(e.target.value)}
              placeholder="Combo name (e.g. Kitchen Starter Pack)"
              className="px-3 py-2 border border-stone-300 rounded-lg bg-white"
            />
            <input
              value={bundleDesc}
              onChange={(e) => setBundleDesc(e.target.value)}
              placeholder="Short pitch (optional)"
              className="px-3 py-2 border border-stone-300 rounded-lg bg-white"
            />
            <input
              value={bundleImage}
              onChange={(e) => setBundleImage(e.target.value)}
              placeholder="Cover image URL (optional)"
              className="px-3 py-2 border border-stone-300 rounded-lg bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={pickProductId || products[0]?.id || ''}
              onChange={(e) => setPickProductId(e.target.value)}
              className="flex-1 min-w-[200px] px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatINR(p.price)}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              max={50}
              value={pickQty}
              onChange={(e) => setPickQty(Math.max(1, Number(e.target.value) || 1))}
              className="w-16 px-2 py-2 border border-stone-300 rounded-lg bg-white font-mono text-center"
            />
            <button
              type="button"
              onClick={handleAddBundleItem}
              className="inline-flex items-center gap-1 px-3 py-2 border border-stone-300 bg-white font-semibold rounded-lg hover:bg-stone-100 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Item
            </button>
          </div>

          {draftItems.length > 0 && (
            <div className="space-y-1.5">
              {draftItems.map((it) => (
                <div
                  key={it.productId}
                  className="flex items-center justify-between gap-2 bg-white border border-stone-200 rounded-lg px-3 py-1.5"
                >
                  <span className="font-medium text-stone-900 truncate">
                    {it.name} × {it.qty}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-stone-600">
                      {formatINR(it.unitPrice * it.qty)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setDraftItems((prev) => prev.filter((x) => x.productId !== it.productId))
                      }
                      aria-label="Remove item from combo"
                      className="text-stone-400 hover:text-rose-700"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-3 tabular-nums">
              <span className="text-stone-600">
                Original Value:{' '}
                <strong className="font-mono text-stone-900">
                  {formatINR(originalBundleTotal)}
                </strong>
              </span>
              <div className="flex items-center gap-1.5">
                <label className="font-semibold text-stone-800">Combo Price ₹</label>
                <input
                  required
                  type="number"
                  min={1}
                  value={comboPrice}
                  onChange={(e) => setComboPrice(e.target.value)}
                  placeholder={String(Math.round(originalBundleTotal * 0.9) || 999)}
                  className="w-28 px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white font-mono"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingBundle || draftItems.length === 0 || !bundleName.trim()}
              className="px-4 py-2 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
            >
              {savingBundle ? 'Saving...' : 'Publish Combo Offer'}
            </button>
          </div>
        </form>

        {bundles.length === 0 ? (
          <p className="text-xs text-stone-500 text-center py-4">
            No combo bundles yet. Create your first bundle above to display it under Combos on the storefront.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {bundles.map((b) => {
              const savings = Math.max(0, b.originalPrice - b.comboPrice);
              return (
                <div
                  key={b.id}
                  className="border border-stone-200 rounded-xl p-3.5 space-y-2 bg-white"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-stone-900 truncate">{b.name}</p>
                      <p className="text-[11px] text-stone-500 line-clamp-1">
                        {b.items.map((it) => `${it.name} ×${it.qty}`).join(' + ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleBundle(b)}
                        className={`px-2 py-1 rounded-md text-[10px] font-semibold border whitespace-nowrap ${
                          b.isActive
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : 'bg-stone-100 border-stone-200 text-stone-600'
                        }`}
                      >
                        {b.isActive ? 'Live' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteBundle(b.id)}
                        aria-label="Delete bundle"
                        className="p-1 text-stone-400 hover:text-rose-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between tabular-nums">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono font-bold text-emerald-900 text-sm">
                        {formatINR(b.comboPrice)}
                      </span>
                      {b.originalPrice > b.comboPrice && (
                        <span className="text-[11px] text-stone-400 line-through font-mono">
                          {formatINR(b.originalPrice)}
                        </span>
                      )}
                    </div>
                    {savings > 0 && (
                      <span className="text-[11px] font-semibold text-emerald-800">
                        Save {formatINR(savings)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
