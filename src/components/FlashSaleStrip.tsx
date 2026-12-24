import React, { useEffect, useState } from 'react';
import { Flame, Timer } from 'lucide-react';
import { PublicStoreSettings } from '../types/commerce';

interface FlashSaleStripProps {
  settings: PublicStoreSettings;
}

export function isFlashSaleLive(settings: PublicStoreSettings): boolean {
  if (!settings.flashSaleActive || !settings.flashSaleEndsAt) return false;
  if (!settings.flashSaleDiscountPercent || settings.flashSaleDiscountPercent <= 0) return false;
  const endMs = new Date(settings.flashSaleEndsAt).getTime();
  return Number.isFinite(endMs) && endMs > Date.now();
}

export const FlashSaleStrip: React.FC<FlashSaleStripProps> = ({ settings }) => {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!isFlashSaleLive(settings)) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [settings]);

  if (!isFlashSaleLive(settings)) return null;

  const diff = Math.max(0, new Date(settings.flashSaleEndsAt!).getTime() - Date.now());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);
  const secs = Math.floor((diff / 1000) % 60);

  return (
    <div className="bg-amber-400 text-stone-950 border-b border-amber-500/70 px-4 py-1.5 text-xs">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold">
          <Flame className="w-3.5 h-3.5 text-rose-700 shrink-0" />
          <span>{settings.flashSaleTitle || 'Flash Sale Live'}</span>
          <span className="px-1.5 py-0.5 rounded bg-stone-950 text-amber-300 text-[10px] font-mono tabular-nums">
            -{settings.flashSaleDiscountPercent}% OFF
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold bg-stone-950/10 px-2 py-0.5 rounded tabular-nums">
          <Timer className="w-3 h-3" />
          Ends in {days > 0 ? `${days}d ` : ''}
          {String(hours).padStart(2, '0')}h:{String(mins).padStart(2, '0')}m:
          {String(secs).padStart(2, '0')}s
        </span>
      </div>
    </div>
  );
};
