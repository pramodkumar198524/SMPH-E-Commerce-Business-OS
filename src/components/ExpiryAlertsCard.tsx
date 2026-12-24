import React, { useMemo } from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2 } from 'lucide-react';
import { Product } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

interface ExpiryAlertsCardProps {
  products: Product[];
}

interface ExpiryRow {
  product: Product;
  daysLeft: number;
  valueAtRisk: number;
}

export function ExpiryAlertsCard({ products }: ExpiryAlertsCardProps) {
  const { rows, expiredCount, criticalCount, totalValueAtRisk } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const list: ExpiryRow[] = [];
    for (const product of products) {
      const raw = (product.expiryDate || '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) continue;
      const exp = new Date(`${raw}T00:00:00`);
      if (Number.isNaN(exp.getTime())) continue;
      const daysLeft = Math.floor((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      if (daysLeft <= 60) {
        list.push({
          product,
          daysLeft,
          valueAtRisk: Math.max(0, product.price) * Math.max(0, product.stock),
        });
      }
    }

    list.sort((a, b) => a.daysLeft - b.daysLeft);
    return {
      rows: list,
      expiredCount: list.filter((r) => r.daysLeft < 0).length,
      criticalCount: list.filter((r) => r.daysLeft >= 0 && r.daysLeft <= 30).length,
      totalValueAtRisk: list.reduce((s, r) => s + r.valueAtRisk, 0),
    };
  }, [products]);

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700">
            <CalendarClock className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">Batch &amp; Expiry Alerts</h3>
            <p className="text-xs text-stone-500">
              Products expired or expiring within 60 days
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
          {expiredCount > 0 && (
            <span className="font-semibold text-rose-800 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md">
              {expiredCount} expired
            </span>
          )}
          {criticalCount > 0 && (
            <span className="font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
              {criticalCount} ≤ 30d
            </span>
          )}
          <span className="font-mono font-semibold text-stone-700">
            At risk: {formatINR(totalValueAtRisk)}
          </span>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="flex items-center gap-2 text-xs text-emerald-900 bg-emerald-50/70 border border-emerald-200 rounded-lg px-3 py-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>No batches are expired or expiring within the next 60 days.</span>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-stone-200 text-stone-500">
                <th className="py-2 pr-3 font-semibold">Product</th>
                <th className="py-2 px-2 font-semibold">Batch No</th>
                <th className="py-2 px-2 font-semibold">Expiry Date</th>
                <th className="py-2 px-2 font-semibold text-right">Stock</th>
                <th className="py-2 px-2 font-semibold text-right">Stock Value</th>
                <th className="py-2 pl-2 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {rows.slice(0, 12).map(({ product, daysLeft, valueAtRisk }) => {
                const isExpired = daysLeft < 0;
                const isSoon = daysLeft >= 0 && daysLeft <= 30;
                return (
                  <tr key={product.id} className="hover:bg-stone-50/80">
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-stone-900 line-clamp-1">{product.name}</p>
                      <p className="text-[11px] text-stone-500 font-mono">{product.sku}</p>
                    </td>
                    <td className="py-2.5 px-2 font-mono text-stone-700">
                      {product.batchNo || '—'}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-stone-800 whitespace-nowrap">
                      {product.expiryDate}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-stone-800">
                      {product.stock}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-stone-800 whitespace-nowrap">
                      {formatINR(valueAtRisk)}
                    </td>
                    <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          isExpired
                            ? 'text-rose-700'
                            : isSoon
                              ? 'text-amber-700'
                              : 'text-stone-600'
                        }`}
                      >
                        {(isExpired || isSoon) && <AlertTriangle className="w-3 h-3" />}
                        {isExpired
                          ? `Expired ${Math.abs(daysLeft)}d ago`
                          : daysLeft === 0
                            ? 'Expires today'
                            : `${daysLeft}d left`}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
