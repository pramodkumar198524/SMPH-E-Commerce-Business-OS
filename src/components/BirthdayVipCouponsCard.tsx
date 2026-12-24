import React, { useMemo, useState } from 'react';
import { Cake, Gift, MessageCircle, Sparkles } from 'lucide-react';
import { Coupon, Customer } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceHelpers';

interface BirthdayVipCouponsCardProps {
  customers: Customer[];
  storeName: string;
  onAddCoupon: (coupon: Omit<Coupon, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
}

function daysUntilMonthDay(dateStr?: string): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [, mm, dd] = dateStr.split('-').map(Number);
  const now = new Date();
  const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  let next = new Date(now.getFullYear(), mm - 1, dd).getTime();
  if (next < todayMid) next = new Date(now.getFullYear() + 1, mm - 1, dd).getTime();
  return Math.round((next - todayMid) / 86400000);
}

export function BirthdayVipCouponsCard({
  customers,
  storeName,
  onAddCoupon,
}: BirthdayVipCouponsCardProps) {
  const [discountPct, setDiscountPct] = useState('10');
  const [minOrder, setMinOrder] = useState('500');
  const [validDays, setValidDays] = useState('14');
  const [createdCodes, setCreatedCodes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const candidates = useMemo(() => {
    const out: { customer: Customer; reason: string; badge: 'bday' | 'vip'; sortKey: number }[] = [];
    const seen = new Set<string>();

    for (const c of customers) {
      const dobDays = daysUntilMonthDay(c.dob);
      const annivDays = daysUntilMonthDay(c.anniversary);
      if (dobDays !== null && dobDays <= 30) {
        out.push({
          customer: c,
          reason: dobDays === 0 ? 'Birthday Today!' : `Birthday in ${dobDays}d`,
          badge: 'bday',
          sortKey: dobDays,
        });
        seen.add(c.id);
      } else if (annivDays !== null && annivDays <= 30) {
        out.push({
          customer: c,
          reason: annivDays === 0 ? 'Anniversary Today!' : `Anniversary in ${annivDays}d`,
          badge: 'bday',
          sortKey: annivDays,
        });
        seen.add(c.id);
      }
    }

    const vips = [...customers]
      .filter((c) => !seen.has(c.id) && (c.totalSpent || 0) > 0)
      .sort((a, b) => (b.totalSpent || 0) - (a.totalSpent || 0))
      .slice(0, 8);

    vips.forEach((c, idx) => {
      out.push({
        customer: c,
        reason: `VIP Spend ${formatINR(c.totalSpent || 0)}`,
        badge: 'vip',
        sortKey: 100 + idx,
      });
    });

    return out.sort((a, b) => a.sortKey - b.sortKey);
  }, [customers]);

  const handleGenerate = async (customer: Customer, badge: 'bday' | 'vip') => {
    const prefix = badge === 'bday' ? 'BDAY' : 'VIP';
    const shortName = customer.name.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4) || 'USER';
    const rand = Math.floor(10 + Math.random() * 89);
    const code = `${prefix}${shortName}${rand}`;
    const validUntil = new Date(Date.now() + Math.max(1, Number(validDays) || 14) * 86400000)
      .toISOString()
      .slice(0, 10);
    const pct = Math.max(1, Math.min(50, Number(discountPct) || 10));
    const minOrd = Math.max(0, Number(minOrder) || 0);

    setBusyId(customer.id);
    try {
      await onAddCoupon({
        code,
        title: `${badge === 'bday' ? 'Birthday/Anniv' : 'VIP Reward'} for ${customer.name.slice(0, 24)}`,
        discountType: 'percent',
        discountValue: pct,
        minOrderAmount: minOrd,
        maxDiscount: 2000,
        validUntil,
        isActive: true,
      });
      setCreatedCodes((prev) => ({ ...prev, [customer.id]: code }));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h4 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-amber-600" />
          Birthday &amp; VIP Personalized Coupon Generator
        </h4>
        <p className="text-xs text-stone-500 mt-0.5">
          Create single-customer reward codes straight into your active Coupons list and share on WhatsApp.
        </p>
      </div>

      <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
        <label className="text-[10px] font-semibold text-stone-600">
          Discount %
          <input
            type="number"
            min={1}
            max={50}
            value={discountPct}
            onChange={(e) => setDiscountPct(e.target.value)}
            className="mt-1 w-full rounded border border-stone-200 bg-white px-2 py-1 tabular-nums"
          />
        </label>
        <label className="text-[10px] font-semibold text-stone-600">
          Min Order (₹)
          <input
            type="number"
            min={0}
            value={minOrder}
            onChange={(e) => setMinOrder(e.target.value)}
            className="mt-1 w-full rounded border border-stone-200 bg-white px-2 py-1 tabular-nums"
          />
        </label>
        <label className="text-[10px] font-semibold text-stone-600">
          Valid Days
          <input
            type="number"
            min={1}
            max={180}
            value={validDays}
            onChange={(e) => setValidDays(e.target.value)}
            className="mt-1 w-full rounded border border-stone-200 bg-white px-2 py-1 tabular-nums"
          />
        </label>
      </div>

      {candidates.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-6 text-center text-xs text-stone-500">
          Add customer DOB/anniversary dates or record orders to see personalized coupon candidates.
        </div>
      ) : (
        <div className="space-y-2">
          {candidates.map(({ customer, reason, badge }) => {
            const generatedCode = createdCodes[customer.id];
            const waText = generatedCode
              ? `Hello ${customer.name}! Special gift from ${storeName}: use code ${generatedCode} for ${discountPct}% OFF (min order ${formatINR(Number(minOrder) || 0)}) valid for ${validDays} days!`
              : '';
            return (
              <div
                key={customer.id}
                className="rounded-xl border border-stone-200 bg-white px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {badge === 'bday' ? (
                    <Cake className="w-4 h-4 text-pink-600 shrink-0" />
                  ) : (
                    <Gift className="w-4 h-4 text-amber-600 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-900 truncate">{customer.name}</p>
                    <p className="text-[10px] text-stone-500">{customer.phone} · {reason}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {generatedCode ? (
                    <>
                      <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-1 font-mono text-[11px] font-bold text-emerald-800">
                        {generatedCode}
                      </span>
                      <a
                        href={buildWhatsAppLink(customer.phone, waText)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                      >
                        <MessageCircle className="w-3 h-3" />
                        Share
                      </a>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === customer.id}
                      onClick={() => handleGenerate(customer, badge)}
                      className="rounded-lg bg-stone-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-stone-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      {busyId === customer.id ? 'Creating...' : 'Generate Code'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
