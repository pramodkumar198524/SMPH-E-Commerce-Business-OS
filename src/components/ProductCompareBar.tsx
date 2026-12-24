import React, { useState } from 'react';
import { Scale, ShoppingBag, Star, X } from 'lucide-react';
import { Product } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';
import { ProductImage } from './ProductImage';

interface ProductCompareBarProps {
  products: Product[];
  onRemove: (productId: string) => void;
  onClear: () => void;
  onAddToCart: (product: Product) => void;
}

export const ProductCompareBar: React.FC<ProductCompareBarProps> = ({
  products,
  onRemove,
  onClear,
  onAddToCart,
}) => {
  const [modalOpen, setModalOpen] = useState(false);

  if (products.length === 0) return null;

  return (
    <>
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-2xl bg-stone-950 text-white border border-stone-700 rounded-2xl shadow-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Scale className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="flex items-center gap-2 overflow-x-auto">
            {products.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-1.5 bg-stone-800 border border-stone-700 rounded-lg pl-2 pr-1 py-1 text-[11px] shrink-0"
              >
                <span className="max-w-[90px] truncate font-medium">{p.name}</span>
                <button
                  type="button"
                  onClick={() => onRemove(p.id)}
                  className="p-0.5 text-stone-400 hover:text-white rounded"
                  aria-label={`Remove ${p.name}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClear}
            className="text-[11px] text-stone-400 hover:text-white font-medium whitespace-nowrap"
          >
            Clear
          </button>
          <button
            type="button"
            disabled={products.length < 2}
            onClick={() => setModalOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
          >
            Compare ({products.length}/3)
          </button>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-stone-200 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between bg-stone-900 text-white">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-emerald-400" />
                <h2 className="text-sm font-bold">Side-by-Side Product Comparison</h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10"
                aria-label="Close comparison"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-auto p-4">
              <table className="w-full text-xs border-collapse min-w-[520px]">
                <thead>
                  <tr>
                    <th className="w-32 text-left p-2.5 text-stone-500 font-semibold border-b border-stone-200 align-top">
                      Product
                    </th>
                    {products.map((p) => (
                      <th
                        key={p.id}
                        className="p-2.5 border-b border-stone-200 align-top text-left"
                      >
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => onRemove(p.id)}
                            className="absolute top-1 right-1 p-1 rounded-full bg-white/90 border border-stone-200 text-stone-500 hover:text-rose-700"
                          >
                            <X className="w-3 h-3" />
                          </button>
                          <div className="h-28 w-full rounded-lg overflow-hidden bg-stone-100 mb-2">
                            <ProductImage
                              src={p.imageUrl}
                              alt={p.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <p className="font-bold text-stone-900 leading-snug">{p.name}</p>
                          <p className="text-[11px] text-stone-500">{p.category}</p>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  <tr>
                    <td className="p-2.5 font-semibold text-stone-600">Price</td>
                    {products.map((p) => (
                      <td key={p.id} className="p-2.5 tabular-nums">
                        <span className="text-sm font-bold text-emerald-900">
                          {formatINR(p.price)}
                        </span>
                        {p.mrp > p.price && (
                          <span className="ml-2 text-[11px] line-through text-stone-400">
                            {formatINR(p.mrp)}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-2.5 font-semibold text-stone-600">GST & Unit</td>
                    {products.map((p) => (
                      <td key={p.id} className="p-2.5 text-stone-800">
                        {p.gstRate}% GST · per {p.unit}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-2.5 font-semibold text-stone-600">Rating</td>
                    {products.map((p) => (
                      <td key={p.id} className="p-2.5 text-stone-800">
                        {p.rating ? (
                          <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            {p.rating.toFixed(1)}
                          </span>
                        ) : (
                          <span className="text-stone-400">New arrival</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-2.5 font-semibold text-stone-600">Availability</td>
                    {products.map((p) => (
                      <td key={p.id} className="p-2.5">
                        {p.stock > 0 ? (
                          <span className="text-emerald-800 font-semibold">
                            In stock ({p.stock})
                          </span>
                        ) : (
                          <span className="text-rose-700 font-semibold">Out of stock</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-2.5 font-semibold text-stone-600">Wholesale Slab</td>
                    {products.map((p) => {
                      const best = p.wholesaleSlabs?.[0];
                      return (
                        <td key={p.id} className="p-2.5 text-stone-700 tabular-nums">
                          {best ? `${best.minQty}+ qty @ ${formatINR(best.price)}` : '—'}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="p-2.5 font-semibold text-stone-600">Warranty</td>
                    {products.map((p) => (
                      <td key={p.id} className="p-2.5 text-stone-700">
                        {p.warrantyMonths && p.warrantyMonths > 0
                          ? `${p.warrantyMonths} months`
                          : 'Standard'}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="p-2.5" />
                    {products.map((p) => (
                      <td key={p.id} className="p-2.5">
                        <button
                          type="button"
                          disabled={p.stock <= 0}
                          onClick={() => onAddToCart(p)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-900 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          Add to Bag
                        </button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
