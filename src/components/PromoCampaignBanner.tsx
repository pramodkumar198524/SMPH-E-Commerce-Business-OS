import React, { useEffect, useState } from 'react';
import { Check, Copy, Sparkles, Timer, X } from 'lucide-react';
import { PromoCampaign } from '../types/commerce';

interface PromoCampaignBannerProps {
  campaign?: PromoCampaign;
}

function getCountdownParts(endsAtIso?: string) {
  if (!endsAtIso) return null;
  const target = new Date(endsAtIso).getTime();
  if (!Number.isFinite(target)) return null;
  const diff = target - Date.now();
  if (diff <= 0) return { expired: true, days: 0, hours: 0, mins: 0, secs: 0 };
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);
  const secs = Math.floor((diff / 1000) % 60);
  return { expired: false, days, hours, mins, secs };
}

const ACCENT_CLASSES: Record<'emerald' | 'amber' | 'rose', string> = {
  emerald: 'bg-emerald-950 text-emerald-50 border-emerald-800/70',
  amber: 'bg-amber-950 text-amber-50 border-amber-800/70',
  rose: 'bg-rose-950 text-rose-50 border-rose-800/70',
};

export function PromoCampaignBanner({ campaign }: PromoCampaignBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [countdown, setCountdown] = useState(() => getCountdownParts(campaign?.endsAtIso));

  useEffect(() => {
    setDismissed(false);
    setCountdown(getCountdownParts(campaign?.endsAtIso));
    if (!campaign?.enabled || !campaign?.endsAtIso) return;
    const id = window.setInterval(() => {
      setCountdown(getCountdownParts(campaign.endsAtIso));
    }, 1000);
    return () => window.clearInterval(id);
  }, [campaign?.enabled, campaign?.endsAtIso, campaign?.title]);

  if (!campaign?.enabled || !campaign.title.trim() || dismissed) return null;
  if (countdown?.expired) return null;

  const accentClass = ACCENT_CLASSES[campaign.accent || 'emerald'];
  const couponCode = (campaign.couponCode || '').trim().toUpperCase();

  const handleCopy = async () => {
    if (!couponCode) return;
    try {
      await navigator.clipboard.writeText(couponCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard denials
    }
  };

  return (
    <div className={`border-b ${accentClass} px-4 py-2 text-xs`}>
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="font-semibold truncate">{campaign.title}</span>
          {campaign.subtitle && (
            <span className="hidden md:inline opacity-85 truncate">· {campaign.subtitle}</span>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {countdown && !countdown.expired && (
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] bg-white/10 px-2 py-0.5 rounded tabular-nums">
              <Timer className="w-3 h-3 text-amber-300" />
              {countdown.days > 0 ? `${countdown.days}d ` : ''}
              {String(countdown.hours).padStart(2, '0')}h:
              {String(countdown.mins).padStart(2, '0')}m:
              {String(countdown.secs).padStart(2, '0')}s
            </span>
          )}
          {couponCode && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2 py-0.5 bg-white text-stone-900 font-mono text-[11px] font-bold rounded hover:bg-stone-100 whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3 text-emerald-700" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  {couponCode}
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss offer banner"
            className="opacity-70 hover:opacity-100 p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
