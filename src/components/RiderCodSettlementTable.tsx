import React, { useEffect, useMemo, useState } from 'react';
import { Banknote, CheckCircle2, FileSpreadsheet } from 'lucide-react';
import { DeliveryBoy, Order } from '../types/commerce';
import {
  exportRiderCodSettlementCsv,
  formatINR,
  parseOrderDate,
} from '../utils/commerceHelpers';
import {
  COD_SETTLED_EVENT,
  getTodayIsoDate,
  loadSettledCodRiderIds,
  saveSettledCodRiderIds,
} from '../utils/quickCommerceOps';

interface RiderCodSettlementTableProps {
  deliveryBoys: DeliveryBoy[];
  orders: Order[];
}

export function RiderCodSettlementTable({
  deliveryBoys,
  orders,
}: RiderCodSettlementTableProps) {
  const todayStr = getTodayIsoDate();

  const [settledRiderIds, setSettledRiderIds] = useState<string[]>(() =>
    loadSettledCodRiderIds(todayStr),
  );

  useEffect(() => {
    const sync = () => setSettledRiderIds(loadSettledCodRiderIds(todayStr));
    window.addEventListener(COD_SETTLED_EVENT, sync);
    return () => window.removeEventListener(COD_SETTLED_EVENT, sync);
  }, [todayStr]);

  const toggleSettled = (riderId: string) => {
    setSettledRiderIds((prev) => {
      const next = prev.includes(riderId)
        ? prev.filter((id) => id !== riderId)
        : [...prev, riderId];
      saveSettledCodRiderIds(todayStr, next);
      return next;
    });
  };

  const rows = useMemo(() => {
    return deliveryBoys.map((boy) => {
      const assigned = orders.filter(
        (o) =>
          o.deliveryBoyId === boy.id ||
          (boy.name && o.deliveryBoyName === boy.name),
      );
      const activeOrders = assigned.filter(
        (o) =>
          o.status !== 'delivered' &&
          o.status !== 'cancelled' &&
          o.status !== 'returned' &&
          o.status !== 'refunded',
      );
      const deliveredToday = assigned.filter((o) => {
        if (o.status !== 'delivered') return false;
        const d = parseOrderDate(o.updatedAt || o.createdAt).toISOString().slice(0, 10);
        return d === todayStr;
      });
      const codCollectedToday = deliveredToday
        .filter((o) => o.paymentMethod === 'cod' || o.paymentMethod === 'partial')
        .reduce((sum, o) => sum + (o.amountPaid || o.grandTotal || 0), 0);
      const pendingCodDue = activeOrders
        .filter((o) => o.paymentMethod === 'cod' || o.paymentMethod === 'partial')
        .reduce((sum, o) => sum + (o.balanceDue || 0), 0);

      return {
        id: boy.id,
        riderName: boy.name,
        phone: boy.phone,
        zone: boy.zone,
        activeOrders: activeOrders.length,
        deliveredCount: deliveredToday.length,
        codCollectedToday,
        pendingCodDue,
        settled: settledRiderIds.includes(boy.id),
      };
    });
  }, [deliveryBoys, orders, todayStr, settledRiderIds]);

  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, r) => ({
          collected: acc.collected + r.codCollectedToday,
          pending: acc.pending + r.pendingCodDue,
        }),
        { collected: 0, pending: 0 },
      ),
    [rows],
  );

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Banknote className="w-4 h-4 text-emerald-800 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-stone-900">
              Admin Rider Daily COD Cash Settlement ({todayStr})
            </h3>
            <p className="text-[11px] text-stone-500 tabular-nums">
              Collected today: <strong className="text-emerald-900">{formatINR(totals.collected)}</strong> · Pending with riders: <strong className="text-amber-800">{formatINR(totals.pending)}</strong>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => exportRiderCodSettlementCsv(rows, todayStr)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 whitespace-nowrap"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-800" />
          Export Settlement (.xlsx)
        </button>
      </div>

      {rows.length === 0 ? (
        <div className="p-6 text-center text-xs text-stone-400">
          Add delivery riders in the Delivery App tab to track daily COD cash handovers.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 text-stone-500 text-left">
                <th className="py-2.5 px-4 font-medium">Rider / Zone</th>
                <th className="py-2.5 px-3 font-medium text-right">Active</th>
                <th className="py-2.5 px-3 font-medium text-right">Delivered Today</th>
                <th className="py-2.5 px-3 font-medium text-right">COD Collected</th>
                <th className="py-2.5 px-3 font-medium text-right">Pending COD</th>
                <th className="py-2.5 px-4 font-medium text-right">Cash Handover</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-stone-900">{r.riderName}</p>
                    <p className="text-[11px] text-stone-500">
                      {r.zone} · {r.phone}
                    </p>
                  </td>
                  <td className="py-3 px-3 text-right font-mono">{r.activeOrders}</td>
                  <td className="py-3 px-3 text-right font-mono">{r.deliveredCount}</td>
                  <td className="py-3 px-3 text-right font-mono font-semibold text-emerald-900">
                    {formatINR(r.codCollectedToday)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-amber-800">
                    {formatINR(r.pendingCodDue)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSettled(r.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                        r.settled
                          ? 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                          : 'bg-white border border-stone-300 text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {r.settled ? 'Settled' : 'Mark Settled'}
                    </button>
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
