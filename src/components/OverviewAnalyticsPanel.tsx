import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FileSpreadsheet, TrendingUp } from 'lucide-react';
import { Order, PublicStoreSettings } from '../types/commerce';
import {
  exportGstr1Excel,
  formatINR,
  parseOrderDate,
} from '../utils/commerceHelpers';

type AnalyticsRange = '7d' | '30d' | 'all';

interface OverviewAnalyticsPanelProps {
  orders: Order[];
  settings: PublicStoreSettings;
}

const PAYMENT_COLORS: Record<string, string> = {
  online: '#065f46',
  cod: '#b45309',
  partial: '#1d4ed8',
  khata: '#7c2d12',
};

const PAYMENT_LABELS: Record<string, string> = {
  online: 'Online / UPI',
  cod: 'COD',
  partial: 'Partial Paid',
  khata: 'Khata',
};

export function OverviewAnalyticsPanel({
  orders,
  settings,
}: OverviewAnalyticsPanelProps) {
  const [range, setRange] = useState<AnalyticsRange>('30d');

  const scopedOrders = useMemo(() => {
    if (range === 'all') return orders;
    const days = range === '7d' ? 7 : 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return orders.filter((o) => parseOrderDate(o.createdAt).getTime() >= cutoff);
  }, [orders, range]);

  const activeOrders = useMemo(
    () =>
      scopedOrders.filter(
        (o) =>
          o.status !== 'cancelled' &&
          o.status !== 'returned' &&
          o.status !== 'refunded',
      ),
    [scopedOrders],
  );

  const revenueTrendData = useMemo(() => {
    const bucket = new Map<string, { label: string; sortKey: number; revenue: number; orders: number }>();
    activeOrders.forEach((o) => {
      const dt = parseOrderDate(o.createdAt);
      const dayKey = dt.toISOString().slice(0, 10);
      const label = dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      const cur = bucket.get(dayKey) || { label, sortKey: new Date(dayKey).getTime(), revenue: 0, orders: 0 };
      cur.revenue += o.grandTotal;
      cur.orders += 1;
      bucket.set(dayKey, cur);
    });
    return Array.from(bucket.values())
      .sort((a, b) => a.sortKey - b.sortKey)
      .slice(-10)
      .map((item) => ({
        date: item.label,
        revenue: Math.round(item.revenue),
        orders: item.orders,
      }));
  }, [activeOrders]);

  const paymentSplitData = useMemo(() => {
    const map = new Map<string, number>();
    activeOrders.forEach((o) => {
      map.set(o.paymentMethod, (map.get(o.paymentMethod) || 0) + o.grandTotal);
    });
    return Array.from(map.entries()).map(([method, value]) => ({
      method,
      name: PAYMENT_LABELS[method] || method.toUpperCase(),
      value: Math.round(value),
      color: PAYMENT_COLORS[method] || '#57534e',
    }));
  }, [activeOrders]);

  const gstAndTopProducts = useMemo(() => {
    let totalGst = 0;
    let totalTaxable = 0;
    const prodMap = new Map<string, { name: string; qty: number; sales: number }>();
    const slabMap = new Map<number, { rate: number; gst: number; sales: number }>();

    activeOrders.forEach((o) => {
      totalGst += o.gstTotal || 0;
      totalTaxable += o.subtotal || 0;
      o.items.forEach((it) => {
        const cur = prodMap.get(it.sku) || { name: it.name, qty: 0, sales: 0 };
        cur.qty += it.qty;
        cur.sales += it.lineTotal;
        prodMap.set(it.sku, cur);

        const slab = slabMap.get(it.gstRate) || { rate: it.gstRate, gst: 0, sales: 0 };
        const tax = it.lineTotal - it.lineTotal / (1 + it.gstRate / 100);
        slab.gst += tax;
        slab.sales += it.lineTotal;
        slabMap.set(it.gstRate, slab);
      });
    });

    const topProducts = Array.from(prodMap.values())
      .sort((a, b) => b.sales - a.sales)
      .slice(0, 4);

    const slabs = Array.from(slabMap.values()).sort((a, b) => a.rate - b.rate);

    const returnCount = scopedOrders.filter(
      (o) =>
        o.status === 'return_requested' ||
        o.status === 'returned' ||
        o.status === 'refunded',
    ).length;

    return { totalGst, totalTaxable, topProducts, slabs, returnCount };
  }, [activeOrders, scopedOrders]);

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-emerald-800 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-stone-900">
              Compact Sales &amp; GST Analytics
            </h3>
            <p className="text-[11px] text-stone-500 tabular-nums">
              {activeOrders.length} active bills · Taxable {formatINR(gstAndTopProducts.totalTaxable)} · GST {formatINR(gstAndTopProducts.totalGst)}
              {gstAndTopProducts.returnCount > 0 ? ` · ${gstAndTopProducts.returnCount} return/refund` : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-0.5 bg-stone-100 rounded-lg text-[11px]">
            {(['7d', '30d', 'all'] as AnalyticsRange[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                  range === r ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                }`}
              >
                {r === 'all' ? 'All Time' : r.toUpperCase()}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => exportGstr1Excel(scopedOrders, settings, range.toUpperCase())}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export GSTR-1 (.xlsx)
          </button>
        </div>
      </div>

      {activeOrders.length === 0 ? (
        <div className="py-8 text-center text-xs text-stone-400 border border-dashed border-stone-200 rounded-lg">
          No completed sales in this period yet. Place a Storefront or POS bill to populate live charts.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Revenue Trend */}
          <div className="lg:col-span-7 border border-stone-100 bg-stone-50/50 rounded-lg p-3.5">
            <p className="text-xs font-semibold text-stone-800 mb-2">Daily Revenue Trend (₹)</p>
            <div className="h-[190px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueTrendData} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#78716c' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10, fill: '#78716c' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    formatter={(val) => [formatINR(Number(val) || 0), 'Revenue']}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '8px',
                      borderColor: '#e7e5e4',
                    }}
                  />
                  <Bar dataKey="revenue" fill="#065f46" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Payment Split */}
          <div className="lg:col-span-5 border border-stone-100 bg-stone-50/50 rounded-lg p-3.5 flex flex-col">
            <p className="text-xs font-semibold text-stone-800 mb-2">Payment Mode Split</p>
            <div className="h-[140px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paymentSplitData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={38}
                    outerRadius={60}
                    paddingAngle={2}
                  >
                    {paymentSplitData.map((entry) => (
                      <Cell key={entry.method} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => formatINR(Number(val) || 0)}
                    contentStyle={{ fontSize: '12px', borderRadius: '8px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-2 gap-1.5 mt-1 text-[11px] tabular-nums">
              {paymentSplitData.map((p) => (
                <div key={p.method} className="flex items-center justify-between gap-1.5 px-2 py-1 bg-white rounded border border-stone-200/70">
                  <span className="inline-flex items-center gap-1.5 truncate text-stone-700">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                    {p.name}
                  </span>
                  <span className="font-semibold text-stone-900 shrink-0">{formatINR(p.value)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Top Products & GST Slabs */}
          <div className="lg:col-span-7 border border-stone-100 rounded-lg p-3.5">
            <p className="text-xs font-semibold text-stone-800 mb-2">Top Selling Products</p>
            <div className="space-y-1.5 text-xs tabular-nums">
              {gstAndTopProducts.topProducts.map((p, idx) => (
                <div key={`${p.name}-${idx}`} className="flex items-center justify-between gap-3 py-1 border-b border-stone-100 last:border-b-0">
                  <span className="truncate text-stone-800">
                    <span className="text-stone-400 font-mono mr-1.5">{idx + 1}.</span>
                    {p.name}
                  </span>
                  <span className="shrink-0 text-stone-500">
                    {p.qty} qty · <strong className="text-stone-900">{formatINR(p.sales)}</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 border border-stone-100 rounded-lg p-3.5">
            <p className="text-xs font-semibold text-stone-800 mb-2">GST Rate Breakdown</p>
            <div className="space-y-1.5 text-xs tabular-nums">
              {gstAndTopProducts.slabs.map((s) => (
                <div key={s.rate} className="flex items-center justify-between gap-2 py-1 border-b border-stone-100 last:border-b-0">
                  <span className="font-mono font-semibold text-stone-700">{s.rate}% GST</span>
                  <span className="text-stone-500">
                    Tax <strong className="text-emerald-900">{formatINR(s.gst)}</strong> on {formatINR(s.sales)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
