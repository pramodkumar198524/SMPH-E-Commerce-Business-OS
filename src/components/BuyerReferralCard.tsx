import React, { useState } from 'react';
import { Check, Copy, Gift, Share2 } from 'lucide-react';
import { PublicStoreSettings, ReferralRecord } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceCore';

interface BuyerReferralCardProps {
  referralCode: string;
  referrals: ReferralRecord[];
  settings: PublicStoreSettings;
}

export function BuyerReferralCard({
  referralCode,
  referrals,
  settings,
}: BuyerReferralCardProps) {
  const [copied, setCopied] = useState(false);

  if (settings.referralEnabled === false) return null;

  const rewardAmt = settings.referralRewardAmount ?? 100;
  const shareText = `Shop at ${settings.storeName} and use my referral code ${referralCode} at checkout! Once your first order is delivered, I earn a ${formatINR(rewardAmt)} one-time discount coupon.`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(referralCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center">
            <Gift className="w-4 h-4 text-amber-800" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">Refer &amp; Earn Coupons</h3>
            <p className="text-[11px] text-stone-500">
              Share your code. Earn a one-time {formatINR(rewardAmt)} coupon after your friend&apos;s first delivery.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-lg bg-stone-100 border border-stone-200 font-mono text-xs font-bold text-stone-900 tracking-wider">
            {referralCode}
          </span>
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <a
            href={buildWhatsAppLink('', shareText)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-950 whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5" />
            Share
          </a>
        </div>
      </div>

      {referrals.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-stone-100">
          <p className="text-[11px] font-semibold text-stone-600 uppercase tracking-wide">
            Your Referral Rewards
          </p>
          {referrals.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-stone-50 border border-stone-200 text-xs"
            >
              <span className="text-stone-700">
                Referred <strong>{r.refereeName}</strong>
                {r.orderNumber ? ` (Order ${r.orderNumber})` : ''}
              </span>
              {r.status === 'rewarded' && r.rewardCouponCode ? (
                <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 font-mono font-bold text-[11px]">
                  Coupon: {r.rewardCouponCode} ({formatINR(r.rewardAmount)})
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-semibold text-[11px]">
                  Pending Delivery
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
