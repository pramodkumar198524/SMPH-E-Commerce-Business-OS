import React, { useEffect, useState } from 'react';
import { Check, Gift, Save } from 'lucide-react';
import {
  PrivateIntegrationSettings,
  PublicStoreSettings,
  ReferralRecord,
} from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

interface ReferralsAdminCardProps {
  settings: PublicStoreSettings;
  privateSettings: PrivateIntegrationSettings;
  referrals: ReferralRecord[];
  onSaveSettings: (
    pub: PublicStoreSettings,
    priv: PrivateIntegrationSettings,
  ) => Promise<void>;
}

export function ReferralsAdminCard({
  settings,
  privateSettings,
  referrals,
  onSaveSettings,
}: ReferralsAdminCardProps) {
  const [enabled, setEnabled] = useState(settings.referralEnabled !== false);
  const [rewardAmount, setRewardAmount] = useState(String(settings.referralRewardAmount ?? 100));
  const [minOrderAmount, setMinOrderAmount] = useState(
    String(settings.referralMinOrderAmount ?? 499),
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setEnabled(settings.referralEnabled !== false);
    setRewardAmount(String(settings.referralRewardAmount ?? 100));
    setMinOrderAmount(String(settings.referralMinOrderAmount ?? 499));
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      await onSaveSettings(
        {
          ...settings,
          referralEnabled: enabled,
          referralRewardAmount: Math.max(0, Math.min(5000, Number(rewardAmount) || 0)),
          referralMinOrderAmount: Math.max(0, Math.min(100000, Number(minOrderAmount) || 0)),
        },
        privateSettings,
      );
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center">
          <Gift className="w-4 h-4 text-amber-800" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-stone-900">Referral Program (One-Time Reward Coupons)</h3>
          <p className="text-[11px] text-stone-500">
            When an order with a buyer&apos;s referral code is marked Delivered, a one-time coupon is auto-issued to the referrer.
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end text-xs">
        <label className="flex items-center gap-2 py-2">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="rounded border-stone-300"
          />
          <span className="font-semibold text-stone-800">Enable Referral Program</span>
        </label>
        <label className="space-y-1">
          <span className="font-semibold text-stone-700">Reward Coupon Value (₹)</span>
          <input
            type="number"
            min={0}
            max={5000}
            value={rewardAmount}
            onChange={(e) => setRewardAmount(e.target.value)}
            className="w-full px-3 py-2 border border-stone-200 rounded-lg tabular-nums"
          />
        </label>
        <label className="space-y-1">
          <span className="font-semibold text-stone-700">Min Order to Redeem (₹)</span>
          <input
            type="number"
            min={0}
            max={100000}
            value={minOrderAmount}
            onChange={(e) => setMinOrderAmount(e.target.value)}
            className="w-full px-3 py-2 border border-stone-200 rounded-lg tabular-nums"
          />
        </label>
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
        >
          {saved ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
          {saved ? 'Saved' : saving ? 'Saving...' : 'Save Rules'}
        </button>
      </form>

      {referrals.length > 0 && (
        <div className="overflow-x-auto border border-stone-200 rounded-lg">
          <table className="w-full text-xs">
            <thead className="bg-stone-50 text-stone-600 border-b border-stone-200">
              <tr>
                <th className="text-left px-3 py-2 font-semibold">Code</th>
                <th className="text-left px-3 py-2 font-semibold">Referrer</th>
                <th className="text-left px-3 py-2 font-semibold">Friend / Order</th>
                <th className="text-left px-3 py-2 font-semibold">Reward Coupon</th>
                <th className="text-right px-3 py-2 font-semibold">Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {referrals.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2 font-mono font-semibold">{r.referralCode}</td>
                  <td className="px-3 py-2">{r.referrerName}</td>
                  <td className="px-3 py-2">
                    {r.refereeName} {r.orderNumber ? `· ${r.orderNumber}` : ''}
                  </td>
                  <td className="px-3 py-2 font-mono text-emerald-900 font-semibold">
                    {r.rewardCouponCode || 'Pending'}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">{formatINR(r.rewardAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
