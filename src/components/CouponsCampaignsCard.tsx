import React, { useEffect, useState } from 'react';
import { Award, Check, Flame, Save } from 'lucide-react';
import {
  Coupon,
  PrivateIntegrationSettings,
  PromoCampaign,
  PublicStoreSettings,
} from '../types/commerce';

interface CouponsCampaignsCardProps {
  settings: PublicStoreSettings;
  privateSettings: PrivateIntegrationSettings;
  coupons: Coupon[];
  onSaveSettings: (
    pub: PublicStoreSettings,
    priv: PrivateIntegrationSettings,
  ) => Promise<void>;
}

function toDatetimeLocal(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CouponsCampaignsCard({
  settings,
  privateSettings,
  coupons,
  onSaveSettings,
}: CouponsCampaignsCardProps) {
  const existing = settings.promoCampaign;
  const [enabled, setEnabled] = useState(Boolean(existing?.enabled));
  const [title, setTitle] = useState(existing?.title || '');
  const [subtitle, setSubtitle] = useState(existing?.subtitle || '');
  const [couponCode, setCouponCode] = useState(existing?.couponCode || '');
  const [endsAtLocal, setEndsAtLocal] = useState(toDatetimeLocal(existing?.endsAtIso));
  const [accent, setAccent] = useState<'emerald' | 'amber' | 'rose'>(
    existing?.accent || 'emerald',
  );

  const [loyaltyEnabled, setLoyaltyEnabled] = useState(
    settings.loyaltyEnabled !== false,
  );
  const [loyaltyPointsPer100, setLoyaltyPointsPer100] = useState(
    String(settings.loyaltyPointsPer100 ?? 5),
  );
  const [flashSaleActive, setFlashSaleActive] = useState(Boolean(settings.flashSaleActive));
  const [flashSaleTitle, setFlashSaleTitle] = useState(settings.flashSaleTitle || '');
  const [flashSaleDiscountPercent, setFlashSaleDiscountPercent] = useState(
    String(settings.flashSaleDiscountPercent ?? 10),
  );
  const [flashSaleEndsAtLocal, setFlashSaleEndsAtLocal] = useState(
    toDatetimeLocal(settings.flashSaleEndsAt),
  );
  const [cartRewardThreshold, setCartRewardThreshold] = useState(
    String(settings.cartRewardThreshold ?? 0),
  );
  const [cartRewardLabel, setCartRewardLabel] = useState(
    settings.cartRewardLabel || 'Free Bonus Gift',
  );

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    setEnabled(Boolean(settings.promoCampaign?.enabled));
    setTitle(settings.promoCampaign?.title || '');
    setSubtitle(settings.promoCampaign?.subtitle || '');
    setCouponCode(settings.promoCampaign?.couponCode || '');
    setEndsAtLocal(toDatetimeLocal(settings.promoCampaign?.endsAtIso));
    setAccent(settings.promoCampaign?.accent || 'emerald');
    setLoyaltyEnabled(settings.loyaltyEnabled !== false);
    setLoyaltyPointsPer100(String(settings.loyaltyPointsPer100 ?? 5));
    setFlashSaleActive(Boolean(settings.flashSaleActive));
    setFlashSaleTitle(settings.flashSaleTitle || '');
    setFlashSaleDiscountPercent(String(settings.flashSaleDiscountPercent ?? 10));
    setFlashSaleEndsAtLocal(toDatetimeLocal(settings.flashSaleEndsAt));
    setCartRewardThreshold(String(settings.cartRewardThreshold ?? 0));
    setCartRewardLabel(settings.cartRewardLabel || 'Free Bonus Gift');
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      const endsAtIso = endsAtLocal
        ? new Date(endsAtLocal).toISOString()
        : '';
      const promoCampaign: PromoCampaign = {
        enabled,
        title: title.trim().slice(0, 100),
        subtitle: subtitle.trim().slice(0, 160),
        couponCode: couponCode.trim().toUpperCase().slice(0, 30),
        endsAtIso,
        accent,
      };
      const ptsPer100 = Math.min(
        100,
        Math.max(0, Math.round(Number(loyaltyPointsPer100) || 0)),
      );
      await onSaveSettings(
        {
          ...settings,
          promoCampaign,
          loyaltyEnabled,
          loyaltyPointsPer100: ptsPer100,
          flashSaleActive,
          flashSaleTitle: flashSaleTitle.trim().slice(0, 80),
          flashSaleDiscountPercent: Math.min(75, Math.max(0, Number(flashSaleDiscountPercent) || 0)),
          flashSaleEndsAt: flashSaleEndsAtLocal ? new Date(flashSaleEndsAtLocal).toISOString() : '',
          cartRewardThreshold: Math.max(0, Number(cartRewardThreshold) || 0),
          cartRewardLabel: cartRewardLabel.trim().slice(0, 80),
        },
        privateSettings,
      );
      setSavedMsg('Campaign banner, flash sale & reward rules saved live.');
      window.setTimeout(() => setSavedMsg(''), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="bg-white border border-stone-200 rounded-xl p-5 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3.5">
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-amber-600 shrink-0" />
          <div>
            <h3 className="text-sm font-semibold text-stone-900">
              Campaigns — Festival Banner, Flash Sale Countdown &amp; Loyalty Points
            </h3>
            <p className="text-[11px] text-stone-500">
              Launch a live countdown banner on the storefront and control buyer loyalty points per ₹100 spent.
            </p>
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
        >
          {savedMsg ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
          {saving ? 'Saving...' : savedMsg ? 'Saved' : 'Save Campaigns'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
        {/* Left: Festival Offer Banner & Flash Sale Countdown */}
        <div className="lg:col-span-8 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-stone-800">Festival Offer Banner &amp; Countdown Timer</span>
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="w-4 h-4 accent-emerald-900 rounded"
              />
              <span className="font-semibold text-stone-700">
                {enabled ? 'Live on Storefront' : 'Hidden'}
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-stone-500 mb-1">Banner Headline</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Diwali Mega Flash Sale — Flat 20% Off!"
                maxLength={100}
                className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Subtitle (Optional)</label>
              <input
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="e.g. Extra festive savings on orders above ₹999"
                maxLength={160}
                className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-stone-500 mb-1">Promo Coupon Code</label>
              <input
                list="campaign-coupon-codes"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="e.g. DIWALI20"
                maxLength={30}
                className="w-full px-3 py-2 font-mono uppercase border border-stone-200 rounded-lg bg-white"
              />
              <datalist id="campaign-coupon-codes">
                {coupons
                  .filter((c) => c.isActive)
                  .map((c) => (
                    <option key={c.id} value={c.code}>
                      {c.title}
                    </option>
                  ))}
              </datalist>
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Countdown Ends At</label>
              <input
                type="datetime-local"
                value={endsAtLocal}
                onChange={(e) => setEndsAtLocal(e.target.value)}
                className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-stone-500 mb-1">Banner Accent Color</label>
              <select
                value={accent}
                onChange={(e) => setAccent(e.target.value as 'emerald' | 'amber' | 'rose')}
                className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
              >
                <option value="emerald">Deep Emerald</option>
                <option value="amber">Festive Amber</option>
                <option value="rose">Flash Sale Rose</option>
              </select>
            </div>
          </div>
        </div>

        {/* Right: Customer Loyalty Points Rules */}
        <div className="lg:col-span-4 border border-stone-200 rounded-xl p-4 bg-stone-50/70 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-stone-900">
              <Award className="w-4 h-4 text-emerald-800" />
              Loyalty Points
            </span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={loyaltyEnabled}
                onChange={(e) => setLoyaltyEnabled(e.target.checked)}
                className="w-4 h-4 accent-emerald-900 rounded"
              />
              <span className="text-[11px] font-semibold text-stone-700">
                {loyaltyEnabled ? 'Enabled' : 'Off'}
              </span>
            </label>
          </div>

          <div>
            <label className="block text-stone-500 mb-1">
              Points earned per ₹100 spent (1 pt = ₹1)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              value={loyaltyPointsPer100}
              onChange={(e) => setLoyaltyPointsPer100(e.target.value)}
              className="w-full px-3 py-2 font-mono border border-stone-300 rounded-lg bg-white"
            />
          </div>
          <p className="text-[11px] text-stone-500 leading-relaxed">
            Signed-in buyers earn fixed points on every delivered order and can redeem their available balance directly at checkout (₹1 discount per point).
          </p>
        </div>
      </div>

      {/* Flash Sale Countdown Pricing & Cart Reward Progress Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs pt-2 border-t border-stone-100">
        <div className="border border-amber-200 bg-amber-50/40 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-amber-950">Flash Sale Countdown Discount</span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={flashSaleActive}
                onChange={(e) => setFlashSaleActive(e.target.checked)}
                className="w-4 h-4 accent-amber-600 rounded"
              />
              <span className="text-[11px] font-semibold text-amber-900">
                {flashSaleActive ? 'Live' : 'Off'}
              </span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              value={flashSaleTitle}
              onChange={(e) => setFlashSaleTitle(e.target.value)}
              placeholder="e.g. Weekend Flash Deal"
              className="px-3 py-2 border border-stone-300 rounded-lg bg-white"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                max={75}
                value={flashSaleDiscountPercent}
                onChange={(e) => setFlashSaleDiscountPercent(e.target.value)}
                className="w-20 px-2.5 py-2 font-mono border border-stone-300 rounded-lg bg-white"
              />
              <span className="text-stone-600">% off badge</span>
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-stone-600 mb-1">Flash Sale Ends At</label>
            <input
              type="datetime-local"
              value={flashSaleEndsAtLocal}
              onChange={(e) => setFlashSaleEndsAtLocal(e.target.value)}
              className="w-full px-3 py-2 font-mono border border-stone-300 rounded-lg bg-white"
            />
          </div>
        </div>

        <div className="border border-emerald-200 bg-emerald-50/40 rounded-xl p-4 space-y-3">
          <span className="block font-semibold text-emerald-950">Cart Reward Milestone Bar</span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-stone-600 mb-1">Min Cart Amount (₹, 0 = off)</label>
              <input
                type="number"
                min={0}
                value={cartRewardThreshold}
                onChange={(e) => setCartRewardThreshold(e.target.value)}
                className="w-full px-3 py-2 font-mono border border-stone-300 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-stone-600 mb-1">Reward Label</label>
              <input
                value={cartRewardLabel}
                onChange={(e) => setCartRewardLabel(e.target.value)}
                placeholder="Free Gift / Extra ₹50 Off"
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              />
            </div>
          </div>
          <p className="text-[11px] text-stone-600">
            Shows a live progress bar in the shopping bag motivating buyers to unlock this milestone.
          </p>
        </div>
      </div>

      {savedMsg && (
        <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
          {savedMsg}
        </p>
      )}
    </form>
  );
}
