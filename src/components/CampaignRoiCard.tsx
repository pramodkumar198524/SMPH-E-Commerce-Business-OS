import React, { useMemo, useState } from 'react';
import { Download, TrendingUp } from 'lucide-react';
import { Coupon, ExpenseEntry, Order } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

interface CampaignRoiCardProps {
  orders: Order[];
  coupons: Coupon[];
  expenses: ExpenseEntry[];
}

export function CampaignRoiCard({ orders, coupons, expenses }: CampaignRoiCardProps) {
  const [marginPct, setMarginPct] = useState('25');
  const marginRate = Math.max(0, Math.min(95, Number(marginPct) || 25)) / 100;

  const summary = useMemo(() => {
    const map = new Map<
      string,
      { code: string; title: string; ordersCount: number; grossSales: number; discountCost: number }
    >();

    for (const c of coupons) {
      map.set(c.code.toUpperCase(), {
        code: c.code.toUpperCase(),
        title: c.title,
        ordersCount: 0,
        grossSales: 0,
        discountCost: 0,
      });
    }

    for (const o of orders) {
      if (o.status === 'cancelled') continue;
      const code = (o.couponCode || '').trim().toUpperCase();
      if (!code && !(o.discountTotal > 0)) continue;
      const key = code || 'OTHER_PROMO';
      const existing = map.get(key) || {
        code: key,
        title: key === 'OTHER_PROMO' ? 'Manual / Bulk / Tier Discounts' : 'Campaign Coupon',
        ordersCount: 0,
        grossSales: 0,
        discountCost: 0,
      };
      existing.ordersCount += 1;
      existing.grossSales += o.grandTotal + (o.discountTotal || 0);
      existing.discountCost += o.discountTotal || 0;
      map.set(key, existing);
    }

    const totalMarketingExpense = expenses
      .filter((e) => /ad|ads|promo|banner|festival|market/i.test(`${e.title || ''} ${e.note || ''}`))
      .reduce((s, e) => s + e.amount, 0);

    const rows = Array.from(map.values())
      .map((r) => {
        const netSales = Math.max(0, r.grossSales - r.discountCost);
        const estProfit = Math.round((netSales * marginRate - r.discountCost) * 100) / 100;
        const roiPct = r.discountCost > 0 ? Math.round((estProfit / r.discountCost) * 100) : 0;
        return { ...r, netSales, estProfit, roiPct };
      })
      .sort((a, b) => b.netSales - a.netSales || b.ordersCount - a.ordersCount);

    const totals = rows.reduce(
      (acc, r) => ({
        ordersCount: acc.ordersCount + r.ordersCount,
        netSales: acc.netSales + r.netSales,
        discountCost: acc.discountCost + r.discountCost,
        estProfit: acc.estProfit + r.estProfit,
      }),
      { ordersCount: 0, netSales: 0, discountCost: 0, estProfit: 0 },
    );

    return { rows, totals, totalMarketingExpense };
  }, [orders, coupons, expenses, marginRate]);

  const handleExportCsv = () => {
    const header = ['Campaign Code', 'Title', 'Orders', 'Gross Sales', 'Discount Cost', 'Net Sales', 'Est Profit', 'ROI %'];
    const lines = summary.rows.map((r) => [
      r.code,
      `"${r.title.replace(/"/g, '""')}"`,
      r.ordersCount,
      r.grossSales.toFixed(2),
      r.discountCost.toFixed(2),
      r.netSales.toFixed(2),
      r.estProfit.toFixed(2),
      r.roiPct,
    ]);
    const csv = [header.join(','), ...lines.map((l) => l.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campaign-roi-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
            <TrendingUp className="w-4 h-4 text-emerald-800" />
            Festival Campaign ROI &amp; P&amp;L Tracker
          </h4>
          <p className="text-xs text-stone-500 mt-0.5">
            Compare coupon &amp; festival discount cost against net sales and estimated profit lift.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1 text-[11px] text-stone-600">
            Est. Margin %
            <input
              type="number"
              min={1}
              max={95}
              value={marginPct}
              onChange={(e) => setMarginPct(e.target.value)}
              className="w-14 rounded border border-stone-200 px-1.5 py-1 text-right tabular-nums text-xs"
            />
          </label>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={summary.rows.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
          <p className="text-[10px] font-medium text-stone-600">Promo Orders</p>
          <p className="text-base font-bold text-stone-900 tabular-nums mt-0.5">{summary.totals.ordersCount}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
          <p className="text-[10px] font-medium text-emerald-800">Net Campaign Sales</p>
          <p className="text-sm font-bold text-emerald-950 tabular-nums mt-0.5">{formatINR(summary.totals.netSales)}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
          <p className="text-[10px] font-medium text-amber-800">Discount + Ad Spend</p>
          <p className="text-sm font-bold text-amber-950 tabular-nums mt-0.5">
            {formatINR(summary.totals.discountCost + summary.totalMarketingExpense)}
          </p>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white p-3">
          <p className="text-[10px] font-medium text-stone-600">Est. Campaign P&amp;L</p>
          <p
            className={`text-sm font-bold tabular-nums mt-0.5 ${
              summary.totals.estProfit >= 0 ? 'text-emerald-800' : 'text-rose-700'
            }`}
          >
            {formatINR(summary.totals.estProfit)}
          </p>
        </div>
      </div>

      {summary.rows.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-6 text-center text-xs text-stone-500">
          No coupons or discounted orders recorded yet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-stone-200">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 text-[11px] font-semibold text-stone-600 border-b border-stone-200">
              <tr>
                <th className="px-3 py-2">Campaign</th>
                <th className="px-3 py-2 text-right">Orders</th>
                <th className="px-3 py-2 text-right">Discount</th>
                <th className="px-3 py-2 text-right">Net Sales</th>
                <th className="px-3 py-2 text-right">Est. Profit / ROI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 bg-white tabular-nums">
              {summary.rows.map((r) => (
                <tr key={r.code}>
                  <td className="px-3 py-2">
                    <p className="font-mono font-semibold text-stone-900">{r.code}</p>
                    <p className="text-[10px] text-stone-500">{r.title}</p>
                  </td>
                  <td className="px-3 py-2 text-right">{r.ordersCount}</td>
                  <td className="px-3 py-2 text-right text-amber-800">{formatINR(r.discountCost)}</td>
                  <td className="px-3 py-2 text-right font-semibold">{formatINR(r.netSales)}</td>
                  <td className="px-3 py-2 text-right">
                    <span className={r.estProfit >= 0 ? 'font-semibold text-emerald-800' : 'font-semibold text-rose-700'}>
                      {formatINR(r.estProfit)}
                    </span>
                    <span className="ml-1.5 text-[10px] text-stone-500">({r.roiPct}%)</span>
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
