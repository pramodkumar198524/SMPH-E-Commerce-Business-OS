import React, { useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  PackageSearch,
  ShoppingBag,
  ShoppingCart,
  Zap,
} from 'lucide-react';

interface StorefrontQuickBarProps {
  mode: 'storefront';
  lang: 'en' | 'hi';
  cartCount: number;
  whatsappHref: string;
  onOpenBag: () => void;
  onOpenTrack: () => void;
  onOpenRecovery?: () => void;
  hidden?: boolean;
}

interface AdminQuickBarProps {
  mode: 'admin';
  lang: 'en' | 'hi';
  lowStockCount: number;
  pendingCodTotal: string;
  abandonedCartsCount: number;
  pendingOrdersCount: number;
  onOpenLowStock: () => void;
  onOpenCodClosing: () => void;
  onOpenAbandonedCarts: () => void;
  onOpenOrders: () => void;
  latestBillWhatsappHref?: string;
}

type FloatingQuickActionBarProps = StorefrontQuickBarProps | AdminQuickBarProps;

export const FloatingQuickActionBar: React.FC<FloatingQuickActionBarProps> = (props) => {
  const [expanded, setExpanded] = useState(false);
  const hi = props.lang === 'hi';

  if (props.mode === 'storefront' && props.hidden) return null;

  const badgeCount =
    props.mode === 'storefront'
      ? props.cartCount
      : props.lowStockCount + props.abandonedCartsCount + props.pendingOrdersCount;

  return (
    <div className="fixed left-3 bottom-16 sm:bottom-5 z-40 flex flex-col items-start gap-2">
      {expanded && (
        <div className="p-2 rounded-2xl bg-zinc-950/95 border border-stone-700/80 shadow-2xl backdrop-blur-md flex flex-col gap-1.5 min-w-[200px] animate-in slide-in-from-bottom-2 duration-150">
          {props.mode === 'storefront' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  props.onOpenBag();
                }}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
              >
                <span className="inline-flex items-center gap-2">
                  <ShoppingBag className="w-3.5 h-3.5" />
                  {hi ? 'तेज़ 1-स्क्रीन चेकआउट' : 'Fast 1-Screen Checkout'}
                </span>
                {props.cartCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white text-emerald-900 text-[10px] font-extrabold">
                    {props.cartCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  props.onOpenTrack();
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition"
              >
                <PackageSearch className="w-3.5 h-3.5 text-sky-300" />
                {hi ? 'ऑर्डर ट्रैक / बिल' : 'Track Order / Bill'}
              </button>
              {props.cartCount > 0 && props.onOpenRecovery && (
                <button
                  type="button"
                  onClick={() => {
                    setExpanded(false);
                    props.onOpenRecovery?.();
                  }}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-xs font-semibold transition"
                >
                  <ShoppingCart className="w-3.5 h-3.5" />
                  {hi ? 'बैग रिमाइंडर देखें' : 'Bag Reminder'}
                </button>
              )}
              <a
                href={props.whatsappHref}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-emerald-300 text-xs font-semibold transition"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                {hi ? 'WhatsApp सहायता' : 'WhatsApp Support'}
              </a>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  props.onOpenLowStock();
                }}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-600/25 hover:bg-rose-600/40 text-rose-100 text-xs font-bold transition"
              >
                <span className="inline-flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-300" />
                  {hi ? 'लो-स्टॉक और PO' : 'Low-Stock & PO'}
                </span>
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold tabular-nums">
                  {props.lowStockCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  props.onOpenCodClosing();
                }}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-100 text-xs font-bold transition"
              >
                <span className="inline-flex items-center gap-2">
                  <Banknote className="w-3.5 h-3.5 text-emerald-300" />
                  {hi ? 'COD क्लोजिंग स्लिप' : 'COD Closing Slip'}
                </span>
                <span className="text-[10px] font-mono text-emerald-200">{props.pendingCodTotal}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  props.onOpenAbandonedCarts();
                }}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 text-amber-100 text-xs font-bold transition"
              >
                <span className="inline-flex items-center gap-2">
                  <ShoppingCart className="w-3.5 h-3.5 text-amber-300" />
                  {hi ? 'छूटे हुए कार्ट्स' : 'Abandoned Carts'}
                </span>
                <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-stone-950 text-[10px] font-extrabold tabular-nums">
                  {props.abandonedCartsCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setExpanded(false);
                  props.onOpenOrders();
                }}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition"
              >
                <span className="inline-flex items-center gap-2">
                  <PackageSearch className="w-3.5 h-3.5 text-sky-300" />
                  {hi ? 'पेंडिंग ऑर्डर्स' : 'Pending Orders'}
                </span>
                <span className="text-[10px] font-bold text-sky-200 tabular-nums">
                  {props.pendingOrdersCount}
                </span>
              </button>
              {props.latestBillWhatsappHref && (
                <a
                  href={props.latestBillWhatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  {hi ? 'ताज़ा बिल WhatsApp करें' : 'Share Latest Bill'}
                </a>
              )}
            </>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-zinc-950 hover:bg-zinc-900 border border-amber-400/50 text-white text-xs font-bold shadow-xl transition"
      >
        <Zap className="w-3.5 h-3.5 text-amber-400" />
        <span>{hi ? 'क्विक एक्शन' : 'Quick Actions'}</span>
        {badgeCount > 0 && (
          <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-zinc-950 text-[10px] font-extrabold tabular-nums">
            {badgeCount}
          </span>
        )}
        {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
};
