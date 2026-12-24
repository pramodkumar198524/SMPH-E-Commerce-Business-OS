import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Scale, Search } from 'lucide-react';
import { PurchaseOrder, StockInGrn } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

interface SupplierRateCompareCardProps {
  grns: StockInGrn[];
  purchaseOrders?: PurchaseOrder[];
}

interface RateObs {
  supplierName: string;
  rate: number;
  dateStr: string;
  source: string;
}

export function SupplierRateCompareCard({
  grns,
  purchaseOrders = [],
}: SupplierRateCompareCardProps) {
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const map = new Map<
      string,
      { key: string; sku: string; name: string; obs: RateObs[] }
    >();

    const record = (
      sku: string,
      name: string,
      supplierName: string,
      rate: number,
      dateStr: string,
      source: string,
    ) => {
      if (!name || !supplierName || !Number.isFinite(rate) || rate <= 0) return;
      const key = (sku || name).trim().toLowerCase();
      const existing = map.get(key) || {
        key,
        sku: sku || '-',
        name: name.trim(),
        obs: [],
      };
      existing.obs.push({
        supplierName: supplierName.trim(),
        rate: Number(rate),
        dateStr: dateStr || '',
        source,
      });
      map.set(key, existing);
    };

    for (const g of grns) {
      for (const it of g.items || []) {
        record(it.sku, it.name, g.supplierName, it.unitCost, g.dateStr, g.grnNumber);
      }
    }
    for (const po of purchaseOrders) {
      if (po.status === 'cancelled') continue;
      for (const it of po.items || []) {
        record(it.sku, it.name, po.supplierName, it.unitCost, po.dateStr, po.poNumber);
      }
    }

    const list = Array.from(map.values()).map((entry) => {
      const sorted = [...entry.obs].sort((a, b) => b.dateStr.localeCompare(a.dateStr));
      const latest = sorted[0];
      let minObs = sorted[0];
      let maxObs = sorted[0];
      const bySupplier = new Map<string, RateObs>();
      for (const o of sorted) {
        if (o.rate < minObs.rate) minObs = o;
        if (o.rate > maxObs.rate) maxObs = o;
        const sk = o.supplierName.toLowerCase();
        if (!bySupplier.has(sk)) bySupplier.set(sk, o);
      }
      const hikePct =
        minObs.rate > 0 ? Math.round(((latest.rate - minObs.rate) / minObs.rate) * 100) : 0;

      return {
        ...entry,
        latest,
        minObs,
        maxObs,
        supplierCount: bySupplier.size,
        supplierRates: Array.from(bySupplier.values()).sort((a, b) => a.rate - b.rate),
        hikePct,
      };
    });

    const q = query.trim().toLowerCase();
    return list
      .filter((r) =>
        !q
          ? true
          : r.name.toLowerCase().includes(q) ||
            r.sku.toLowerCase().includes(q) ||
            r.supplierRates.some((s) => s.supplierName.toLowerCase().includes(q)),
      )
      .sort((a, b) => b.hikePct - a.hikePct || b.supplierCount - a.supplierCount);
  }, [grns, purchaseOrders, query]);

  return (
    <section className="mt-6 rounded-xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Scale className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">
              Supplier Purchase Rate Comparison
            </h3>
            <p className="text-xs text-zinc-500">
              Compare last, lowest, and highest buy rates across GRNs and POs to spot price hikes
            </p>
          </div>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter SKU, item, supplier..."
            className="w-52 rounded-lg border border-zinc-300 bg-white py-1.5 pr-3 pl-8 text-xs"
          />
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="py-8 text-center text-xs text-zinc-500">
          Record a Stock-In GRN or Purchase Order to start comparing supplier buy rates automatically.
        </div>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-600">
                <th className="px-3 py-2">Product / SKU</th>
                <th className="px-3 py-2 text-right">Last Rate</th>
                <th className="px-3 py-2 text-right">Best (Min)</th>
                <th className="px-3 py-2 text-right">High (Max)</th>
                <th className="px-3 py-2">Supplier Spread</th>
                <th className="px-3 py-2 text-right">Alert</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {rows.slice(0, 25).map((r) => (
                <tr key={r.key} className="hover:bg-zinc-50/70">
                  <td className="px-3 py-2.5">
                    <p className="font-medium text-zinc-900">{r.name}</p>
                    <p className="text-[11px] text-zinc-400">
                      SKU: {r.sku} · {r.obs.length} entr{r.obs.length === 1 ? 'y' : 'ies'}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    <p className="font-semibold text-zinc-900">{formatINR(r.latest.rate)}</p>
                    <p className="text-[10px] text-zinc-400">{r.latest.supplierName}</p>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    <p className="font-semibold text-emerald-700">{formatINR(r.minObs.rate)}</p>
                    <p className="text-[10px] text-zinc-400">{r.minObs.supplierName}</p>
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">
                    <p className="font-medium text-zinc-700">{formatINR(r.maxObs.rate)}</p>
                    <p className="text-[10px] text-zinc-400">{r.maxObs.supplierName}</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {r.supplierRates.slice(0, 4).map((sr) => (
                        <span
                          key={sr.supplierName}
                          className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-[10px] text-zinc-700 tabular-nums"
                        >
                          {sr.supplierName}: <strong>{formatINR(sr.rate)}</strong>
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    {r.hikePct > 0 ? (
                      <span className="inline-flex items-center gap-0.5 rounded bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 tabular-nums">
                        <ArrowUpRight className="h-3 w-3" />+{r.hikePct}% vs best
                      </span>
                    ) : (
                      <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        Best Rate
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
