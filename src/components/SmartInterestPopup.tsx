import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import {
  Product,
  ServiceOffering,
  SmartPopupConfig,
  SmartPopupItem,
} from '../types/commerce';
import { formatINR } from '../utils/commerceCore';
import { useAppLang } from '../utils/i18n';
import {
  buildSmartPopupRedirectUrl,
  getDailyPopupState,
  getDueScheduleSlot,
  getNotificationPermission,
  getTopInterestedItem,
  recordDailyPopupImpression,
  registerSmartPopupPeriodicSync,
  requestSmartPopupNotificationPermission,
  sanitizeSmartPopupConfig,
  sanitizeSmartPopupUrl,
  showSmartNotificationNow,
  SmartPopupAlertCandidate,
  syncDailyStateToSwDb,
  syncSmartPopupStateToSwDb,
} from '../utils/smartPopup';

interface SmartInterestPopupProps {
  config?: SmartPopupConfig | null;
  customPopups: SmartPopupItem[];
  products: Product[];
  services: ServiceOffering[];
  excludeProductId?: string | null;
  interestVersion: number;
  onOpenProduct: (product: Product) => void;
  onAddProduct: (product: Product) => void;
  onOpenService: (service: ServiceOffering) => void;
}

interface SlideEntry {
  key: string;
  source: 'interest' | 'custom';
  badge: string;
  title: string;
  message: string;
  highlight?: string;
  imageUrl?: string;
  ctaText: string;
  linkUrl?: string;
  redirectUrl: string;
  product?: Product;
  service?: ServiceOffering;
}

/**
 * Compact floating corner popup recommending the customer's most-viewed
 * product/service and cycling through admin-enabled custom promo cards.
 * - Click anywhere on the card body to redirect straight to the product, service, or link.
 * - Syncs preferences + 4x/day schedule to Service Worker IndexedDB so reminders work
 *   even after the customer closes the site (with notification permission).
 */
export const SmartInterestPopup: React.FC<SmartInterestPopupProps> = ({
  config,
  customPopups,
  products,
  services,
  excludeProductId,
  interestVersion,
  onOpenProduct,
  onAddProduct,
  onOpenService,
}) => {
  const [lang] = useAppLang();
  const hi = lang === 'hi';
  const cfg = useMemo(() => sanitizeSmartPopupConfig(config), [config]);
  const maxPerDay = cfg.maxPerDay || 4;

  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission(),
  );
  const [requestingPerm, setRequestingPerm] = useState(false);
  const countedVisitRef = useRef(false);

  const slides: SlideEntry[] = useMemo(() => {
    if (!cfg.enabled) return [];
    const list: SlideEntry[] = [];

    if (cfg.trackInterest) {
      const top = getTopInterestedItem(products, services, excludeProductId);
      if (top?.product) {
        const p = top.product;
        const savePct =
          p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0;
        list.push({
          key: `int_prod_${p.id}`,
          source: 'interest',
          badge: hi ? 'आपकी पसंद' : 'Picked For You',
          title: p.name,
          message:
            top.views > 1
              ? hi
                ? `आपने इसे ${top.views} बार देखा है — देखने के लिए क्लिक करें`
                : `Viewed ${top.views} times — tap to open`
              : hi
                ? 'आपके हाल में देखे गए प्रोडक्ट पर आधारित'
                : 'Based on your recent browsing',
          highlight: `${formatINR(p.price)}${savePct > 0 ? ` · ${savePct}% OFF` : ''}`,
          imageUrl: p.imageUrl,
          ctaText: hi ? 'अभी देखें' : 'View',
          redirectUrl: buildSmartPopupRedirectUrl({ product: p }),
          product: p,
        });
      } else if (top?.service) {
        const s = top.service;
        list.push({
          key: `int_srv_${s.id}`,
          source: 'interest',
          badge: hi ? 'आपकी पसंद' : 'Recommended',
          title: s.name,
          message:
            top.views > 1
              ? hi
                ? `आपने यह सर्विस ${top.views} बार देखी है`
                : `You checked this service ${top.views} times`
              : hi
                ? 'त्वरित बुकिंग के लिए उपलब्ध'
                : 'Available for quick booking',
          highlight: `${formatINR(s.price)} · ${s.durationMins}m`,
          ctaText: hi ? 'बुक करें' : 'Book Now',
          redirectUrl: buildSmartPopupRedirectUrl({ service: s }),
          service: s,
        });
      }
    }

    for (const item of customPopups) {
      if (!item.enabled) continue;
      const linkedProduct =
        item.kind === 'product' && item.refId
          ? products.find((p) => p.id === item.refId && p.isPublished)
          : undefined;
      const linkedService =
        item.kind === 'service' && item.refId
          ? services.find((s) => s.id === item.refId && s.isActive)
          : undefined;
      const safeExternal = sanitizeSmartPopupUrl(item.linkUrl);
      list.push({
        key: `cust_${item.id}`,
        source: 'custom',
        badge:
          item.badgeText ||
          (item.kind === 'product'
            ? hi ? 'खास प्रोडक्ट' : 'Featured'
            : item.kind === 'service'
              ? hi ? 'सर्विस' : 'Service'
              : item.kind === 'image'
                ? hi ? 'हाइलाइट' : 'Spotlight'
                : hi ? 'सूचना' : 'Offer'),
        title: item.title,
        message: item.message,
        highlight: item.highlightText,
        imageUrl: sanitizeSmartPopupUrl(item.imageUrl || linkedProduct?.imageUrl),
        ctaText: item.ctaText || (hi ? 'देखें' : 'View'),
        linkUrl: safeExternal || undefined,
        redirectUrl: buildSmartPopupRedirectUrl({
          linkUrl: safeExternal,
          product: linkedProduct,
          service: linkedService,
        }),
        product: linkedProduct,
        service: linkedService,
      });
    }

    return list;
  }, [cfg.enabled, cfg.trackInterest, customPopups, products, services, excludeProductId, interestVersion, hi]);

  // Build compact candidates for Service Worker (IndexedDB) so reminders work even after tab is closed
  const swCandidates: SmartPopupAlertCandidate[] = useMemo(
    () =>
      slides.map((s) => ({
        key: s.key,
        title: s.title,
        message: s.highlight ? `${s.highlight} · ${s.message}` : s.message,
        icon: s.imageUrl || '/pwa-192x192.png',
        url: s.redirectUrl,
      })),
    [slides],
  );

  // Sync config + customer interests into Service Worker IndexedDB
  useEffect(() => {
    void syncSmartPopupStateToSwDb(cfg, swCandidates);
    if (notifPerm === 'granted' && cfg.enabled && cfg.backgroundAlertsEnabled) {
      void registerSmartPopupPeriodicSync();
    }
  }, [cfg, swCandidates, notifPerm]);

  // Check scheduled 4x/day notification slots when app is open/backgrounded
  useEffect(() => {
    if (!cfg.enabled || !cfg.backgroundAlertsEnabled || notifPerm !== 'granted') return;
    if (swCandidates.length === 0) return;

    const checkSchedule = async () => {
      const now = new Date();
      const dueSlot = getDueScheduleSlot(cfg.scheduleTimes, now);
      if (!dueSlot) return;
      const daily = getDailyPopupState(now);
      if (daily.count >= maxPerDay) return;
      if (daily.firedSlots.includes(dueSlot)) return;

      const candidate = swCandidates[daily.count % swCandidates.length];
      if (!candidate) return;

      const sent = await showSmartNotificationNow(
        candidate,
        `vb-smart-${daily.dateKey}-${dueSlot}`,
      );
      if (sent) {
        const updated = recordDailyPopupImpression(dueSlot, now);
        void syncDailyStateToSwDb(updated);
      }
    };

    void checkSchedule();
    const timer = window.setInterval(() => {
      void checkSchedule();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [cfg.enabled, cfg.backgroundAlertsEnabled, cfg.scheduleTimes, maxPerDay, notifPerm, swCandidates]);

  // Show floating popup after delay, respecting daily limit (maxPerDay)
  useEffect(() => {
    if (!cfg.enabled || dismissed || slides.length === 0) {
      setVisible(false);
      return;
    }
    const daily = getDailyPopupState();
    if (!countedVisitRef.current && daily.count >= maxPerDay) {
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setVisible(true);
      if (!countedVisitRef.current) {
        countedVisitRef.current = true;
        const dueSlot = getDueScheduleSlot(cfg.scheduleTimes);
        const updated = recordDailyPopupImpression(dueSlot);
        void syncDailyStateToSwDb(updated);
      }
    }, Math.max(0, cfg.delaySeconds) * 1000);
    return () => window.clearTimeout(timer);
  }, [cfg.enabled, cfg.delaySeconds, cfg.scheduleTimes, maxPerDay, dismissed, slides.length]);

  useEffect(() => {
    if (activeIdx >= slides.length) {
      setActiveIdx(0);
    }
  }, [activeIdx, slides.length]);

  // Subtle rotation every 9 seconds when multiple slides exist
  useEffect(() => {
    if (!visible || slides.length <= 1) return;
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % slides.length);
    }, 9000);
    return () => window.clearInterval(id);
  }, [visible, slides.length]);

  const handleRedirect = useCallback(
    (slide: SlideEntry) => {
      if (slide.linkUrl) {
        const anchor = document.createElement('a');
        anchor.href = slide.linkUrl;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        return;
      }
      if (slide.product) {
        onOpenProduct(slide.product);
        return;
      }
      if (slide.service) {
        onOpenService(slide.service);
      }
    },
    [onOpenProduct, onOpenService],
  );

  const handleEnableBackgroundAlerts = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (requestingPerm) return;
    setRequestingPerm(true);
    try {
      const result = await requestSmartPopupNotificationPermission();
      setNotifPerm(result);
      if (result === 'granted') {
        await syncSmartPopupStateToSwDb(cfg, swCandidates);
        if (swCandidates[0]) {
          const sent = await showSmartNotificationNow(swCandidates[0], 'vb-smart-welcome');
          if (sent) {
            const updated = recordDailyPopupImpression(null);
            void syncDailyStateToSwDb(updated);
          }
        }
      }
    } finally {
      setRequestingPerm(false);
    }
  };

  if (!visible || dismissed || slides.length === 0) return null;

  const current = slides[activeIdx % slides.length];
  const sideClass = cfg.position === 'bottom-right' ? 'right-3 sm:right-5' : 'left-3 sm:left-5';
  const showAlertOptIn =
    Boolean(cfg.backgroundAlertsEnabled) && notifPerm === 'default';
  const isClickable = Boolean(current.linkUrl || current.product || current.service);

  return (
    <aside
      aria-label={hi ? 'आपके लिए सुझाव' : 'Recommended popup'}
      className={`fixed bottom-16 sm:bottom-5 ${sideClass} z-40 w-[276px] sm:w-[312px] rounded-2xl bg-white border border-stone-200 shadow-2xl overflow-hidden transition-all`}
    >
      {/* Top Accent Bar */}
      <div className="px-3 py-1.5 bg-gradient-to-r from-emerald-950 to-emerald-800 text-white flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide truncate">
          <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
          {current.badge}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {slides.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous popup"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIdx((prev) => (prev - 1 + slides.length) % slides.length);
                }}
                className="p-0.5 rounded hover:bg-white/15"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10px] font-mono opacity-85">
                {(activeIdx % slides.length) + 1}/{slides.length}
              </span>
              <button
                type="button"
                aria-label="Next popup"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIdx((prev) => (prev + 1) % slides.length);
                }}
                className="p-0.5 rounded hover:bg-white/15"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            aria-label="Close popup"
            onClick={(e) => {
              e.stopPropagation();
              setDismissed(true);
            }}
            className="p-0.5 rounded hover:bg-white/20 ml-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Clickable Body (redirects straight to the product, service, or external site) */}
      <div
        role={isClickable ? 'button' : undefined}
        tabIndex={isClickable ? 0 : undefined}
        onClick={() => {
          if (isClickable) handleRedirect(current);
        }}
        onKeyDown={(e) => {
          if (!isClickable) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleRedirect(current);
          }
        }}
        className={`p-3 space-y-2.5 ${isClickable ? 'cursor-pointer hover:bg-stone-50/70 transition-colors' : ''}`}
      >
        <div className="flex items-start gap-2.5">
          {current.imageUrl && (
            <img
              src={current.imageUrl}
              alt={current.title}
              className="w-16 h-16 rounded-xl object-contain bg-stone-50 border border-stone-200 p-1 shrink-0"
            />
          )}
          <div className="min-w-0 flex-1 space-y-0.5">
            <h4 className="text-xs font-bold text-stone-900 leading-snug line-clamp-2">
              {current.title}
            </h4>
            {current.message && (
              <p className="text-[11px] text-stone-600 leading-snug line-clamp-2">
                {current.message}
              </p>
            )}
            {current.highlight && (
              <p className="text-[11px] font-mono font-bold text-emerald-900 pt-0.5">
                {current.highlight}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {current.linkUrl ? (
            <a
              href={current.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-[11px] font-bold hover:bg-emerald-950"
            >
              <ExternalLink className="w-3 h-3" />
              {current.ctaText}
            </a>
          ) : current.product ? (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenProduct(current.product!);
                }}
                className="flex-1 px-3 py-1.5 rounded-lg border border-stone-300 text-stone-800 text-[11px] font-semibold hover:bg-stone-50"
              >
                {current.ctaText}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAddProduct(current.product!);
                }}
                disabled={current.product.stock <= 0}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-[11px] font-bold hover:bg-emerald-950 disabled:opacity-40"
              >
                <ShoppingBag className="w-3 h-3" />
                {hi ? 'जोड़ें' : 'Add'}
              </button>
            </>
          ) : current.service ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenService(current.service!);
              }}
              className="flex-1 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-[11px] font-bold hover:bg-emerald-950"
            >
              {current.ctaText}
            </button>
          ) : null}
        </div>
      </div>

      {/* Closed-site reminder opt-in (only when browser supports notifications & not yet decided) */}
      {showAlertOptIn && (
        <div className="px-3 py-2 bg-amber-50 border-t border-amber-200/80 flex items-center justify-between gap-2">
          <span className="text-[10px] font-medium text-amber-950 leading-tight">
            {hi
              ? `साइट बंद पर भी पसंदीदा अलर्ट पाएं (${maxPerDay} बार/दिन)`
              : `Alerts even when site is closed (${maxPerDay}/day)`}
          </span>
          <button
            type="button"
            disabled={requestingPerm}
            onClick={handleEnableBackgroundAlerts}
            className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-600 text-white text-[10px] font-bold hover:bg-amber-700 disabled:opacity-50"
          >
            <Bell className="w-2.5 h-2.5" />
            {hi ? 'चालू करें' : 'Allow'}
          </button>
        </div>
      )}
    </aside>
  );
};
