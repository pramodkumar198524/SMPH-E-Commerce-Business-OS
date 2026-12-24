import React, { useMemo } from 'react';
import { Award, MessageCircle } from 'lucide-react';
import { Customer, Order, PublicStoreSettings } from '../types/commerce';
import {
  buildWhatsAppLink,
  computeVipTier,
  formatINR,
} from '../utils/commerceHelpers';

interface VipTiersCardProps {
  customers: Customer[];
  orders: Order[];
  settings: PublicStoreSettings;
}

export const VipTiersCard: React.FC<VipTiersCardProps> = ({
  customers,
  orders,
  settings,
}) => {
  const ranked = useMemo(() => {
    const spendByPhone = new Map<string, number>();
    const spendByUid = new Map<string, number>();
    orders.forEach((o) => {
      if (o.status === 'cancelled' || o.status === 'refunded') return;
      const amt = Number(o.grandTotal || 0);
      if (o.customerPhone) {
        spendByPhone.set(o.customerPhone, (spendByPhone.get(o.customerPhone) || 0) + amt);
      }
      if (o.customerId) {
        spendByUid.set(o.customerId, (spendByUid.get(o.customerId) || 0) + amt);
      }
    });
    return customers
      .map((c) => {
        const orderSpend = Math.max(
          spendByPhone.get(c.phone) || 0,
          c.ownerUid ? spendByUid.get(c.ownerUid) || 0 : 0,
          Number(c.totalSpent || 0),
        );
        const tierInfo = computeVipTier(orderSpend);
        return { customer: c, spend: orderSpend, tierInfo };
      })
      .sort((a, b) => b.spend - a.spend);
  }, [customers, orders]);

  const counts = useMemo(() => {
    return {
      Platinum: ranked.filter((r) => r.tierInfo.tier === 'Platinum').length,
      Gold: ranked.filter((r) => r.tierInfo.tier === 'Gold').length,
      Silver: ranked.filter((r) => r.tierInfo.tier === 'Silver').length,
    };
  }, [ranked]);

  const topVips = ranked.filter((r) => r.tierInfo.tier !== 'Regular').slice(0, 12);

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-500 text-stone-950 flex items-center justify-center shrink-0">
            <Award className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              Automatic VIP Customer Tiers &amp; Perks
            </h3>
            <p className="text-[11px] text-stone-500">
              Silver ₹7.5k+ (1% off) · Gold ₹20k+ (3% off + free delivery) · Platinum ₹50k+ (5% off + free delivery)
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold tabular-nums">
          <span className="px-2 py-0.5 rounded-full border bg-slate-900 text-amber-300 border-slate-700">
            Platinum: {counts.Platinum}
          </span>
          <span className="px-2 py-0.5 rounded-full border bg-amber-50 text-amber-900 border-amber-300">
            Gold: {counts.Gold}
          </span>
          <span className="px-2 py-0.5 rounded-full border bg-stone-100 text-stone-800 border-stone-300">
            Silver: {counts.Silver}
          </span>
        </div>
      </div>

      {topVips.length === 0 ? (
        <p className="p-6 text-center text-xs text-stone-500">
          Customers automatically unlock Silver, Gold, and Platinum badges as their order spend crosses tier thresholds.
        </p>
      ) : (
        <div className="divide-y divide-stone-100">
          {topVips.map(({ customer, spend, tierInfo }) => {
            const waText = `Namaste ${customer.name}! You are a ${tierInfo.tier} VIP member at ${settings.storeName} (Lifetime spend: ${formatINR(spend)}). Enjoy ${tierInfo.discountPct}% extra perk${tierInfo.freeDelivery ? ' + free delivery' : ''} on your next order!`;
            return (
              <div key={customer.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${tierInfo.badgeCls}`}>
                    {tierInfo.tier}
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-900 truncate">{customer.name}</p>
                    <p className="text-[11px] text-stone-500">
                      {customer.phone} · {tierInfo.discountPct}% perk
                      {tierInfo.freeDelivery ? ' + Free Delivery' : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 tabular-nums">
                  <span className="font-mono font-bold text-emerald-900">{formatINR(spend)}</span>
                  <a
                    href={buildWhatsAppLink(customer.phone, waText)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 text-[11px] font-semibold hover:bg-emerald-100 whitespace-nowrap"
                  >
                    <MessageCircle className="w-3 h-3" /> Send Perk
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
