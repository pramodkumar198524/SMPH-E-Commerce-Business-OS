import React from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, MessageCircle, ShoppingBag, Sparkles, X } from 'lucide-react';
import type { CartLine, Product } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceCore';
import { buildWhatsAppCartRecoveryText } from '../utils/quickCommerceOps';

interface AbandonedCartRecoveryPopupProps {
  open: boolean;
  cart: CartLine[];
  products: Product[];
  estimatedTotal: number;
  storeName: string;
  whatsappNumber: string;
  customerName?: string;
  lang: 'en' | 'hi';
  onContinueCheckout: () => void;
  onDismiss: () => void;
}

export const AbandonedCartRecoveryPopup: React.FC<AbandonedCartRecoveryPopupProps> = ({
  open,
  cart,
  products,
  estimatedTotal,
  storeName,
  whatsappNumber,
  customerName,
  lang,
  onContinueCheckout,
  onDismiss,
}) => {
  if (!open || cart.length === 0 || typeof document === 'undefined') return null;
  const hi = lang === 'hi';
  const totalQty = cart.reduce((sum, l) => sum + l.qty, 0);
  const waHref = buildWhatsAppLink(
    whatsappNumber,
    buildWhatsAppCartRecoveryText({
      cart,
      products,
      total: estimatedTotal,
      storeName,
      customerName,
      lang,
    }),
  );

  return createPortal(
    <div
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:w-[370px] z-[88] animate-in slide-in-from-bottom-4 duration-200"
      role="dialog"
      aria-label={hi ? 'बैग में आइटम शेष हैं' : 'Items left in your bag'}
    >
      <div className="rounded-2xl bg-white border-2 border-amber-400 shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 shrink-0" />
            <p className="text-xs font-extrabold truncate">
              {hi
                ? `आपके बैग में ${totalQty} आइटम आपका इंतज़ार कर रहे हैं`
                : `${totalQty} item${totalQty === 1 ? '' : 's'} waiting in your bag`}
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label={hi ? 'बंद करें' : 'Close'}
            className="p-1 rounded-full hover:bg-white/20 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3.5 space-y-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            {cart.slice(0, 4).map((line) => {
              const p = line.product || products.find((prod) => prod.id === line.product?.id);
              const img = p?.imageUrl || p?.galleryUrls?.[0] || '';
              return (
                <div
                  key={`${p?.id || 'item'}-${line.variantLabel || ''}`}
                  className="shrink-0 w-12 h-12 rounded-xl border border-stone-200 bg-stone-50 overflow-hidden relative"
                  title={p?.name}
                >
                  {img ? (
                    <img src={img} alt={p?.name || 'Product'} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-stone-400">
                      <ShoppingBag className="w-4 h-4" />
                    </div>
                  )}
                  <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-stone-900/85 text-white text-[9px] font-bold">
                    ×{line.qty}
                  </span>
                </div>
              );
            })}
            <div className="pl-1 min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">
                {hi ? 'अनुमानित कुल' : 'Est. Total'}
              </p>
              <p className="text-base font-extrabold text-stone-900 tabular-nums">
                {formatINR(estimatedTotal)}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-stone-600 leading-relaxed">
            {hi
              ? 'सेव किए गए पते से 1-स्क्रीन में तुरंत ऑर्डर पूरा करें, या WhatsApp पर मदद लें।'
              : 'Complete checkout in 1 quick screen with your saved address, or finish on WhatsApp.'}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onContinueCheckout}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-emerald-900 hover:bg-emerald-950 text-white text-xs font-bold whitespace-nowrap"
            >
              {hi ? 'तुरंत ऑर्डर पूरा करें' : 'Complete Checkout'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-950 text-xs font-bold whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              WhatsApp
            </a>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
