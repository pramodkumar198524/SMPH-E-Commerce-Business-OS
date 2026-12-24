import React, { useMemo, useState } from 'react';
import { BarChart3, Search, Tag } from 'lucide-react';
import { Coupon, Order } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';
import { isCouponExpired } from '../utils/couponRules';

interface CouponAnalyticsCardProps {
  coupons: Coupon[];
  orders: Order[];
}

export const CouponAnalyticsCard: React.FC<CouponAnalyticsCardProps> = ({
  coupons,
  orders,
}) => {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'uses' | 'discount' | 'revenue'>('uses');

  const analytics = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'cancelled');
    const byCode = new Map<
      string,
      {
        code: string;
        title: string;
        uses: number;
        posUses: number;
        onlineUses: number;
        totalDiscount: number;
        totalRevenue: number;
        maxTotalUses?: number;
        validUntil?: string;
        isActive?: boolean;
      }
    >();

    coupons.forEach((c) => {
      const code = c.code.toUpperCase();
      byCode.set(code, {
        code,
        title: c.title,
        uses: 0,
        posUses: 0,
        onlineUses: 0,
        totalDiscount: 0,
        totalRevenue: 0,
        maxTotalUses: c.maxTotalUses,
        validUntil: c.validUntil,
        isActive: c.isActive,
      });
    });

    let totalCouponOrders = 0;
    let totalDiscountGiven = 0;
    let totalRevenueGenerated = 0;

    validOrders.forEach((o) => {
      const code = (o.couponCode || '').trim().toUpperCase();
      if (!code) return;
      totalCouponOrders += 1;
      totalDiscountGiven += Number(o.discountTotal || 0);
      totalRevenueGenerated += Number(o.grandTotal || 0);

      const current = byCode.get(code) || {
        code,
        title: 'Deleted / Legacy Coupon',
        uses: 0,
        posUses: 0,
        onlineUses: 0,
        totalDiscount: 0,
        totalRevenue: 0,
      };
      current.uses += 1;
      if (o.channel === 'pos') current.posUses += 1;
      else current.onlineUses += 1;
      current.totalDiscount += Number(o.discountTotal || 0);
      current.totalRevenue += Number(o.grandTotal || 0);
      byCode.set(code, current);
    });

    const rows = Array.from(byCode.values());
    const maxUses = Math.max(1, ...rows.map((r) => r.uses));

    return {
      rows,
      maxUses,
      totalCouponOrders,
      totalDiscountGiven,
      totalRevenueGenerated,
      avgDiscount: totalCouponOrders > 0 ? totalDiscountGiven / totalCouponOrders : 0,
      orderSharePct:
        validOrders.length > 0 ? Math.round((totalCouponOrders / validOrders.length) * 100) : 0,
    };
  }, [coupons, orders]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = analytics.rows.filter(
      (r) =>
        !q ||
        r.code.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q),
    );
    return [...list].sort((a, b) => {
      if (sortBy === 'discount') return b.totalDiscount - a.totalDiscount;
      if (sortBy === 'revenue') return b.totalRevenue - a.totalRevenue;
      return b.uses - a.uses;
    });
  }, [analytics.rows, search, sortBy]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="bg-stone-50 border border-stone-200 rounded-xl p-3">
          <p className="text-stone-500">Coupon Orders</p>
          <p className="text-lg font-bold text-stone-900 tabular-nums mt-0.5">
            {analytics.totalCouponOrders}
          </p>
          <p className="text-[11px] text-emerald-800">{analytics.orderSharePct}% of total orders</p>
        </div>
        <div className="bg-stone-50 border border-stone-200 rounded-xl p-3">
          <p className="text-stone-500">Total Discount Given</p>
          <p className="text-lg font-bold text-rose-700 tabular-nums mt-0.5">
            {formatINR(analytics.totalDiscountGiven)}
          </p>
          <p className="text-[11px] text-stone-500 tabular-nums">
            Avg {formatINR(analytics.avgDiscount)} / order
          </p>
        </div>
        <div className="bg-stone-50 border border-stone-200 rounded-xl p-3">
          <p className="text-stone-500">Revenue via Coupons</p>
          <p className="text-lg font-bold text-emerald-900 tabular-nums mt-0.5">
            {formatINR(analytics.totalRevenueGenerated)}
          </p>
          <p className="text-[11px] text-stone-500">Storefront + POS bills</p>
        </div>
        <div className="bg-stone-50 border border-stone-200 rounded-xl p-3">
          <p className="text-stone-500">Active Coupons</p>
          <p className="text-lg font-bold text-stone-900 tabular-nums mt-0.5">
            {coupons.filter((c) => c.isActive && !isCouponExpired(c.validUntil)).length}
          </p>
          <p className="text-[11px] text-stone-500">of {coupons.length} total codes</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search coupon code or title..."
            className="w-full pl-8 pr-3 py-2 border border-stone-200 rounded-lg bg-white"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'uses' | 'discount' | 'revenue')}
          className="px-3 py-2 border border-stone-200 rounded-lg bg-white font-medium"
        >
          <option value="uses">Sort: Most Redeemed</option>
          <option value="discount">Sort: Highest Discount</option>
          <option value="revenue">Sort: Highest Revenue</option>
        </select>
      </div>

      <div className="overflow-x-auto border border-stone-200 rounded-xl bg-white">
        <table className="w-full text-xs text-left min-w-[600px]">
          <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
            <tr>
              <th className="py-2.5 px-3 font-semibold">Coupon</th>
              <th className="py-2.5 px-3 font-semibold">Redemptions</th>
              <th className="py-2.5 px-3 font-semibold">POS / Online</th>
              <th className="py-2.5 px-3 font-semibold text-right">Discount</th>
              <th className="py-2.5 px-3 font-semibold text-right">Revenue</th>
              <th className="py-2.5 px-3 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-stone-400">
                  <BarChart3 className="w-5 h-5 mx-auto mb-1 opacity-50" />
                  No coupons found matching your filter.
                </td>
              </tr>
            ) : (
              filteredRows.map((row) => {
                const expired = row.validUntil ? isCouponExpired(row.validUntil) : false;
                const widthPct = Math.round((row.uses / analytics.maxUses) * 100);
                return (
                  <tr key={row.code} className="hover:bg-stone-50/70">
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5 font-mono font-bold text-stone-900">
                        <Tag className="w-3 h-3 text-emerald-700" />
                        {row.code}
                      </div>
                      <p className="text-[11px] text-stone-500 truncate max-w-[180px]">{row.title}</p>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">
                      <div className="font-semibold text-stone-900">
                        {row.uses}
                        {row.maxTotalUses ? ` / ${row.maxTotalUses}` : ''}
                      </div>
                      <div className="w-24 h-1.5 bg-stone-100 rounded-full overflow-hidden mt-1">
                        <div
                          className="h-full bg-emerald-700 rounded-full"
                          style={{ width: `${row.uses > 0 ? Math.max(6, widthPct) : 0}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums text-stone-600">
                      {row.posUses} POS · {row.onlineUses} Web
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-rose-700 tabular-nums">
                      {formatINR(row.totalDiscount)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-emerald-900 tabular-nums">
                      {formatINR(row.totalRevenue)}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold whitespace-nowrap ${
                          expired
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : row.isActive
                              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                              : 'bg-stone-100 text-stone-600 border-stone-200'
                        }`}
                      >
                        {expired ? 'Expired' : row.isActive ? 'Active' : 'Paused'}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
