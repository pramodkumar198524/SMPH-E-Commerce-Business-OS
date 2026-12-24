import React, { useMemo } from 'react';
import { Star, Truck } from 'lucide-react';
import { DebitNote, PurchaseOrder, StockInGrn, Supplier } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

interface SupplierScorecardCardProps {
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  grns: StockInGrn[];
  debitNotes: DebitNote[];
}

export function SupplierScorecardCard({
  suppliers,
  purchaseOrders,
  grns,
  debitNotes,
}: SupplierScorecardCardProps) {
  const rows = useMemo(() => {
    return suppliers
      .map((s) => {
        const key = s.name.trim().toLowerCase();
        const pos = purchaseOrders.filter(
          (po) => po.supplierId === s.id || po.supplierName.trim().toLowerCase() === key,
        );
        const receivedPos = pos.filter((po) => po.status === 'received');
        const supplierGrns = grns.filter((g) => (g.supplierName || '').trim().toLowerCase() === key);
        const supplierNotes = debitNotes.filter(
          (dn) => dn.supplierId === s.id || dn.supplierName.trim().toLowerCase() === key,
        );

        const totalPoValue = pos.reduce((sum, p) => sum + p.totalAmount, 0);
        const totalDebitValue = supplierNotes.reduce((sum, d) => sum + d.totalAmount, 0);

        const fillRate =
          pos.length > 0 ? Math.min(100, Math.round((receivedPos.length / pos.length) * 100)) : supplierGrns.length > 0 ? 100 : 0;

        const onTimeCount = receivedPos.filter((po) => {
          if (!po.expectedDate) return true;
          const actualDate =
            typeof po.updatedAt === 'string' ? po.updatedAt.slice(0, 10) : po.dateStr;
          return actualDate <= po.expectedDate;
        }).length;
        const onTimePct = receivedPos.length > 0 ? Math.round((onTimeCount / receivedPos.length) * 100) : supplierGrns.length > 0 ? 100 : 0;

        const defectPct =
          totalPoValue > 0 ? Math.min(100, Math.round((totalDebitValue / totalPoValue) * 100)) : 0;

        const hasData = pos.length > 0 || supplierGrns.length > 0 || supplierNotes.length > 0;
        const score = hasData
          ? Math.max(
              1,
              Math.min(5, Math.round(((fillRate * 0.4 + onTimePct * 0.4 + (100 - defectPct) * 0.2) / 20) * 10) / 10),
            )
          : 0;

        return {
          supplier: s,
          poCount: pos.length,
          grnCount: supplierGrns.length,
          debitCount: supplierNotes.length,
          fillRate,
          onTimePct,
          defectPct,
          totalPoValue,
          score,
          hasData,
        };
      })
      .sort((a, b) => b.score - a.score || b.poCount - a.poCount);
  }, [suppliers, purchaseOrders, grns, debitNotes]);

  return (
    <div className="space-y-4">
      <div>
        <h4 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
          <Truck className="w-4 h-4 text-sky-700" />
          Supplier Rating &amp; On-Time Delivery Scorecard
        </h4>
        <p className="text-xs text-stone-500 mt-0.5">
          Composite 5-star vendor rating derived from PO fill rate (40%), on-time receipt (40%), and low debit returns (20%).
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-6 text-center text-xs text-stone-500">
          Add suppliers in the Suppliers tab to track vendor reliability scores.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-stone-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 text-[11px] font-semibold text-stone-600 border-b border-stone-200">
              <tr>
                <th className="px-3 py-2">Supplier</th>
                <th className="px-3 py-2 text-right">PO / GRN</th>
                <th className="px-3 py-2 text-right">Fill Rate</th>
                <th className="px-3 py-2 text-right">On-Time</th>
                <th className="px-3 py-2 text-right">Returns</th>
                <th className="px-3 py-2 text-right">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 bg-white tabular-nums">
              {rows.map((r) => (
                <tr key={r.supplier.id}>
                  <td className="px-3 py-2.5">
                    <p className="font-semibold text-stone-900">{r.supplier.name}</p>
                    <p className="text-[10px] text-stone-500">
                      {r.supplier.phone} · PO Value {formatINR(r.totalPoValue)}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-right">{r.poCount} / {r.grnCount}</td>
                  <td className="px-3 py-2.5 text-right">{r.hasData ? `${r.fillRate}%` : '—'}</td>
                  <td className="px-3 py-2.5 text-right">{r.hasData ? `${r.onTimePct}%` : '—'}</td>
                  <td className="px-3 py-2.5 text-right">{r.debitCount > 0 ? `${r.defectPct}%` : '0%'}</td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    {r.hasData ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-bold ${
                          r.score >= 4
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : r.score >= 3
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : 'border-rose-200 bg-rose-50 text-rose-800'
                        }`}
                      >
                        <Star className="w-3 h-3 fill-current" />
                        {r.score.toFixed(1)}
                      </span>
                    ) : (
                      <span className="text-[10px] text-stone-400">No POs</span>
                    )}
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
