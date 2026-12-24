import React, { useMemo, useState } from 'react';
import { Bike, Download, Fuel } from 'lucide-react';
import { DeliveryBoy, Order } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

interface RiderFuelIncentiveCardProps {
  deliveryBoys: DeliveryBoy[];
  orders: Order[];
}

export function RiderFuelIncentiveCard({
  deliveryBoys,
  orders,
}: RiderFuelIncentiveCardProps) {
  const [fuelPricePerL, setFuelPricePerL] = useState('102');
  const [mileageKmPerL, setMileageKmPerL] = useState('45');
  const [avgKmPerOrder, setAvgKmPerOrder] = useState('6');
  const [bonusPerOrder, setBonusPerOrder] = useState('25');
  const [latePenalty, setLatePenalty] = useState('15');
  const [manualKmMap, setManualKmMap] = useState<Record<string, string>>({});
  const [lateCountMap, setLateCountMap] = useState<Record<string, string>>({});

  const fuelRate = Math.max(0, Number(fuelPricePerL) || 0);
  const mileage = Math.max(1, Number(mileageKmPerL) || 45);
  const perKmFuelCost = Math.round((fuelRate / mileage) * 100) / 100;

  const rows = useMemo(() => {
    const names = new Map<string, { id: string; name: string; phone: string }>();
    for (const b of deliveryBoys) {
      names.set(b.id, { id: b.id, name: b.name, phone: b.phone });
    }
    for (const o of orders) {
      if (o.deliveryBoyId && !names.has(o.deliveryBoyId)) {
        names.set(o.deliveryBoyId, {
          id: o.deliveryBoyId,
          name: o.deliveryBoyName || 'Rider',
          phone: o.deliveryBoyPhone || '',
        });
      }
    }

    return Array.from(names.values()).map((r) => {
      const delivered = orders.filter(
        (o) =>
          o.status === 'delivered' &&
          (o.deliveryBoyId === r.id ||
            (o.deliveryBoyName || '').trim().toLowerCase() === r.name.trim().toLowerCase()),
      ).length;
      const estimatedKm =
        manualKmMap[r.id] !== undefined && manualKmMap[r.id] !== ''
          ? Math.max(0, Number(manualKmMap[r.id]) || 0)
          : delivered * Math.max(0, Number(avgKmPerOrder) || 0);
      const fuelAllowance = Math.round(estimatedKm * perKmFuelCost * 100) / 100;
      const incentive = Math.round(delivered * Math.max(0, Number(bonusPerOrder) || 0) * 100) / 100;
      const lateCount = Math.max(0, Math.floor(Number(lateCountMap[r.id]) || 0));
      const penalty = Math.round(lateCount * Math.max(0, Number(latePenalty) || 0) * 100) / 100;
      const netPayout = Math.max(0, Math.round((fuelAllowance + incentive - penalty) * 100) / 100);

      return { ...r, delivered, estimatedKm, fuelAllowance, incentive, lateCount, penalty, netPayout };
    });
  }, [deliveryBoys, orders, avgKmPerOrder, perKmFuelCost, bonusPerOrder, latePenalty, manualKmMap, lateCountMap]);

  const totalPayout = rows.reduce((s, r) => s + r.netPayout, 0);

  const handleExportCsv = () => {
    const header = ['Rider', 'Phone', 'Delivered Orders', 'Total km', 'Fuel Reimbursement', 'Order Incentive', 'Late Deductions', 'Net Payout'];
    const lines = rows.map((r) => [
      `"${r.name.replace(/"/g, '""')}"`,
      r.phone,
      r.delivered,
      r.estimatedKm,
      r.fuelAllowance.toFixed(2),
      r.incentive.toFixed(2),
      r.penalty.toFixed(2),
      r.netPayout.toFixed(2),
    ]);
    const csv = [header.join(','), ...lines.map((l) => l.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rider-fuel-incentives-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
            <Fuel className="w-4 h-4 text-sky-700" />
            Rider Fuel, Mileage &amp; Incentive Calculator
          </h3>
          <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
            Effective fuel rate: <strong>₹{perKmFuelCost.toFixed(2)}/km</strong> · Total payout:{' '}
            <strong className="text-emerald-800">{formatINR(totalPayout)}</strong>
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          disabled={rows.length === 0}
          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Export Slip CSV
        </button>
      </div>

      <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
        <label className="text-[10px] font-semibold text-stone-600">
          Petrol (₹/L)
          <input
            type="number"
            min={0}
            value={fuelPricePerL}
            onChange={(e) => setFuelPricePerL(e.target.value)}
            className="mt-1 w-full rounded border border-stone-200 bg-white px-2 py-1 tabular-nums"
          />
        </label>
        <label className="text-[10px] font-semibold text-stone-600">
          Mileage (km/L)
          <input
            type="number"
            min={1}
            value={mileageKmPerL}
            onChange={(e) => setMileageKmPerL(e.target.value)}
            className="mt-1 w-full rounded border border-stone-200 bg-white px-2 py-1 tabular-nums"
          />
        </label>
        <label className="text-[10px] font-semibold text-stone-600">
          Avg km / Order
          <input
            type="number"
            min={0}
            value={avgKmPerOrder}
            onChange={(e) => setAvgKmPerOrder(e.target.value)}
            className="mt-1 w-full rounded border border-stone-200 bg-white px-2 py-1 tabular-nums"
          />
        </label>
        <label className="text-[10px] font-semibold text-stone-600">
          Bonus / Order (₹)
          <input
            type="number"
            min={0}
            value={bonusPerOrder}
            onChange={(e) => setBonusPerOrder(e.target.value)}
            className="mt-1 w-full rounded border border-stone-200 bg-white px-2 py-1 tabular-nums"
          />
        </label>
        <label className="text-[10px] font-semibold text-stone-600 col-span-2 sm:col-span-1">
          Late Penalty (₹)
          <input
            type="number"
            min={0}
            value={latePenalty}
            onChange={(e) => setLatePenalty(e.target.value)}
            className="mt-1 w-full rounded border border-stone-200 bg-white px-2 py-1 tabular-nums"
          />
        </label>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-6 text-center text-xs text-stone-500">
          Add delivery riders to calculate fuel reimbursement and order incentives.
        </div>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.id} className="rounded-xl border border-stone-200 bg-white p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Bike className="w-4 h-4 text-sky-700 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-900 truncate">{r.name}</p>
                    <p className="text-[10px] text-stone-500 tabular-nums">
                      {r.delivered} delivered orders
                    </p>
                  </div>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  <p className="text-sm font-bold text-emerald-800">{formatINR(r.netPayout)}</p>
                  <p className="text-[10px] text-stone-500">
                    Fuel {formatINR(r.fuelAllowance)} + Bonus {formatINR(r.incentive)}
                    {r.penalty > 0 ? ` − ${formatINR(r.penalty)}` : ''}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-stone-100">
                <label className="text-[10px] text-stone-600 flex items-center justify-between gap-2">
                  Total km (override)
                  <input
                    type="number"
                    min={0}
                    placeholder={String(r.estimatedKm)}
                    value={manualKmMap[r.id] ?? ''}
                    onChange={(e) => setManualKmMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    className="w-20 rounded border border-stone-200 px-1.5 py-0.5 text-right tabular-nums"
                  />
                </label>
                <label className="text-[10px] text-stone-600 flex items-center justify-between gap-2">
                  Late deliveries
                  <input
                    type="number"
                    min={0}
                    value={lateCountMap[r.id] ?? '0'}
                    onChange={(e) => setLateCountMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    className="w-16 rounded border border-stone-200 px-1.5 py-0.5 text-right tabular-nums"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
