import React, { useMemo, useState } from 'react';
import { AlertTriangle, Download, PackageX } from 'lucide-react';
import { Order, Product } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

interface DeadStockReportCardProps {
  products: Product[];
  orders: Order[];
}

function toMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'string' || typeof val === 'number') {
    const t = new Date(val).getTime();
    return Number.isFinite(t) ? t : 0;
  }
  if (typeof val === 'object' && val !== null) {
    const maybe = val as { toDate?: () => Date; seconds?: number };
    if (typeof maybe.toDate === 'function') return maybe.toDate().getTime();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return 0;
}

export function DeadStockReportCard({ products, orders }: DeadStockReportCardProps) {
  const [thresholdDays, setThresholdDays] = useState<number>(60);
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.category))).sort()],
    [products],
  );

  const report = useMemo(() => {
    const now = Date.now();
    const lastSoldMap = new Map<string, number>();
    const soldQtyMap = new Map<string, number>();

    for (const o of orders) {
      if (o.status === 'cancelled') continue;
      const ms = toMs(o.createdAt);
      for (const item of o.items) {
        const prev = lastSoldMap.get(item.productId) || 0;
        if (ms > prev) lastSoldMap.set(item.productId, ms);
        soldQtyMap.set(item.productId, (soldQtyMap.get(item.productId) || 0) + item.qty);
      }
    }

    const rows = products
      .filter((p) => p.stock > 0 && (categoryFilter === 'All' || p.category === categoryFilter))
      .map((p) => {
        const lastSoldMs = lastSoldMap.get(p.id) || 0;
        const createdMs = toMs(p.createdAt) || now - thresholdDays * 86400000 - 86400000;
        const refMs = lastSoldMs > 0 ? lastSoldMs : createdMs;
        const daysIdle = Math.max(0, Math.floor((now - refMs) / 86400000));
        const stockValue = Math.round(p.stock * p.price * 100) / 100;
        const totalUnitsSold = soldQtyMap.get(p.id) || 0;
        const severity: 'dead' | 'slow' | 'healthy' =
          lastSoldMs === 0 || daysIdle >= thresholdDays
            ? 'dead'
            : daysIdle >= Math.round(thresholdDays / 2)
              ? 'slow'
              : 'healthy';
        return {
          product: p,
          daysIdle,
          lastSoldDate: lastSoldMs > 0 ? new Date(lastSoldMs).toISOString().slice(0, 10) : 'Never sold',
          stockValue,
          totalUnitsSold,
          severity,
        };
      })
      .filter((r) => r.severity !== 'healthy')
      .sort((a, b) => b.stockValue - a.stockValue || b.daysIdle - a.daysIdle);

    const deadCount = rows.filter((r) => r.severity === 'dead').length;
    const slowCount = rows.filter((r) => r.severity === 'slow').length;
    const lockedCapital = rows.reduce((sum, r) => sum + r.stockValue, 0);

    return { rows, deadCount, slowCount, lockedCapital };
  }, [products, orders, thresholdDays, categoryFilter]);

  const handleExportCsv = () => {
    const header = ['SKU', 'Product', 'Category', 'Stock', 'Unit Price', 'Locked Value', 'Units Sold', 'Last Sold', 'Days Idle', 'Flag'];
    const lines = report.rows.map((r) => [
      r.product.sku,
      `"${r.product.name.replace(/"/g, '""')}"`,
      `"${r.product.category.replace(/"/g, '""')}"`,
      r.product.stock,
      r.product.price.toFixed(2),
      r.stockValue.toFixed(2),
      r.totalUnitsSold,
      r.lastSoldDate,
      r.daysIdle,
      r.severity === 'dead' ? 'DEAD STOCK' : 'SLOW MOVING',
    ]);
    const csv = [header.join(','), ...lines.map((l) => l.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dead-stock-report-${thresholdDays}d-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
            <PackageX className="w-4 h-4 text-rose-700" />
            Dead-Stock &amp; Slow-Moving Report
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Report-only analysis flagging idle SKUs and capital tied up in stock (prices are not modified automatically).
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={report.rows.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-40 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export CSV
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
          <p className="text-[11px] font-medium text-rose-800">Dead Stock ({thresholdDays}d+)</p>
          <p className="text-lg font-bold text-rose-900 tabular-nums mt-0.5">{report.deadCount}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
          <p className="text-[11px] font-medium text-amber-800">Slow Moving</p>
          <p className="text-lg font-bold text-amber-900 tabular-nums mt-0.5">{report.slowCount}</p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
          <p className="text-[11px] font-medium text-stone-600">Capital Tied Up</p>
          <p className="text-sm sm:text-base font-bold text-stone-900 tabular-nums mt-0.5">
            {formatINR(report.lockedCapital)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-xs">
          {[30, 60, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setThresholdDays(d)}
              className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                thresholdDays === d
                  ? 'bg-stone-900 text-white'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              {d} Days
            </button>
          ))}
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-800"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {report.rows.length === 0 ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-6 text-center">
          <p className="text-xs font-semibold text-emerald-900">
            No slow-moving or dead stock found for the {thresholdDays}-day threshold.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-stone-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 text-[11px] font-semibold text-stone-600 border-b border-stone-200">
              <tr>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2 text-right">Stock</th>
                <th className="px-3 py-2 text-right">Locked Value</th>
                <th className="px-3 py-2">Last Sold</th>
                <th className="px-3 py-2 text-right">Flag</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 bg-white">
              {report.rows.map((r) => (
                <tr key={r.product.id} className="hover:bg-stone-50/70">
                  <td className="px-3 py-2.5">
                    <p className="font-semibold text-stone-900 leading-snug">{r.product.name}</p>
                    <p className="text-[10px] text-stone-500 font-mono">
                      {r.product.sku} · {r.product.category}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-stone-700">
                    {r.product.stock}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-semibold text-stone-900">
                    {formatINR(r.stockValue)}
                  </td>
                  <td className="px-3 py-2.5 text-stone-600 whitespace-nowrap">
                    <div>{r.lastSoldDate}</div>
                    <div className="text-[10px] text-stone-400 tabular-nums">{r.daysIdle}d idle</div>
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-semibold ${
                        r.severity === 'dead'
                          ? 'border-rose-200 bg-rose-50 text-rose-800'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      <AlertTriangle className="w-3 h-3" />
                      {r.severity === 'dead' ? 'Dead Stock' : 'Slow Moving'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
