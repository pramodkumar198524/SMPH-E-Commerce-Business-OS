import React from 'react';
import { Clock, MessageCircle, ShoppingBag, Store, X } from 'lucide-react';
import { PublicStoreSettings } from '../types/commerce';
import { buildWhatsAppLink } from '../utils/commerceHelpers';
import { useAppLang } from '../utils/i18n';
import { EvaluatedStoreAvailability } from '../utils/storeAvailability';

interface StorefrontClosedModalProps {
  open: boolean;
  status: EvaluatedStoreAvailability;
  settings: PublicStoreSettings;
  context?: 'order' | 'service';
  onClose: () => void;
}

/**
 * Popup shown to customers when they attempt to place an order or book a service
 * while the store is Offline / Closed. Preserves their bag items.
 */
export const StorefrontClosedModal: React.FC<StorefrontClosedModalProps> = ({
  open,
  status,
  settings,
  context = 'order',
  onClose,
}) => {
  const [lang] = useAppLang();
  const hi = lang === 'hi';

  if (!open) return null;

  const reopenText = hi ? status.reopenLabelHi : status.reopenLabelEn;
  const countdownText = hi ? status.countdownLabelHi : status.countdownLabelEn;
  const bodyMessage = hi ? status.messageHi : status.messageEn;

  const waText = hi
    ? `नमस्ते ${settings.storeName}! मैंने वेबसाइट पर देखा कि स्टोर अभी बंद है। मैं अपना ${context === 'service' ? 'सर्विस बुकिंग' : 'ऑर्डर'} पूछना चाहता हूँ।`
    : `Hi ${settings.storeName}, I saw the store is currently offline. I'd like to inquire about my ${context === 'service' ? 'service booking' : 'order'} when you reopen.`;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="store-closed-title"
        className="w-full max-w-md bg-white rounded-2xl overflow-hidden shadow-2xl border border-rose-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-rose-900 via-rose-800 to-amber-800 text-white p-5 relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close popup"
            className="absolute top-3 right-3 p-1.5 rounded-full bg-black/20 hover:bg-black/35 text-white"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-3 pr-8">
            <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Store className="w-5 h-5 text-amber-200" />
            </div>
            <div>
              <span className="inline-block px-2 py-0.5 rounded bg-amber-300 text-rose-950 text-[10px] font-extrabold uppercase tracking-wide mb-1">
                {hi ? 'स्टोर अभी बंद है' : 'Store Closed'}
              </span>
              <h3 id="store-closed-title" className="text-lg font-extrabold leading-snug">
                {hi
                  ? `${settings.storeName} अभी ऑफलाइन है`
                  : `${settings.storeName} is Currently Offline`}
              </h3>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-center">
          <p className="text-sm text-stone-700 leading-relaxed">{bodyMessage}</p>

          {reopenText && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 flex items-center justify-center gap-2.5 text-emerald-950">
              <Clock className="w-5 h-5 text-emerald-700 shrink-0" />
              <div className="text-left">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                  {hi ? 'स्टोर पुनः खुलने का समय' : 'Store Reopens'}
                </p>
                <p className="text-sm font-extrabold">
                  {reopenText}
                  {countdownText ? (
                    <span className="ml-1.5 text-xs font-semibold text-emerald-700">
                      ({countdownText})
                    </span>
                  ) : null}
                </p>
              </div>
            </div>
          )}

          {context === 'order' && (
            <p className="text-xs text-stone-500 flex items-center justify-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
              {hi
                ? 'आपके चुने गए सभी प्रोडक्ट्स बैग में सुरक्षित हैं।'
                : 'Your cart items stay safely saved in your bag.'}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {settings.whatsappNumber && (
              <a
                href={buildWhatsAppLink(settings.whatsappNumber, waText)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800 text-white text-xs font-bold hover:bg-emerald-900"
              >
                <MessageCircle className="w-4 h-4" />
                {hi ? 'WhatsApp पर पूछें' : 'Ask on WhatsApp'}
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-stone-900 text-white text-xs font-bold hover:bg-stone-800"
            >
              {hi ? 'स्टोर देखना जारी रखें' : 'Continue Browsing'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
