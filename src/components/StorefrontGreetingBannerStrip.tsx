import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Link2,
  MessageCircle,
  Pause,
  Play,
  Store,
  X,
} from 'lucide-react';
import {
  GreetingCardItem,
  GreetingSliderConfig,
  Product,
  PublicStoreSettings,
} from '../types/commerce';
import {
  buildGreetingShareUrl,
  downloadGreetingCardPng,
  GREETING_SLIDER_SIZE_PRESETS,
  GREETING_THEMES,
  normalizeGreetingSliderConfig,
  orderGreetingCards,
  resolveGreetingTargetUrl,
  shareGreetingOnWhatsApp,
} from '../utils/greetingCards';

interface StorefrontGreetingBannerStripProps {
  cards: GreetingCardItem[];
  settings: PublicStoreSettings;
  products?: Product[];
  onOpenProduct?: (product: Product) => void;
  onOpenServices?: () => void;
  /** Optional override for live preview inside Greeting Card Studio */
  sliderConfigOverride?: GreetingSliderConfig;
  /** Locks layout calculation to desktop or mobile inside preview frames */
  forcePreviewViewport?: 'desktop' | 'mobile';
  /** Disables opening the full-screen modal when previewing inside Studio */
  previewMode?: boolean;
}

function useIsMobileViewport(forced?: 'desktop' | 'mobile'): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (forced) return forced === 'mobile';
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });

  useEffect(() => {
    if (forced) {
      setIsMobile(forced === 'mobile');
      return;
    }
    const mq = window.matchMedia('(max-width: 767px)');
    const apply = () => setIsMobile(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [forced]);

  return isMobile;
}

/**
 * Live storefront display for Greeting Cards & Banners in Slider (auto-play)
 * or Grid mode with responsive Desktop/Mobile counts, auto-resize presets,
 * clickable product/store redirects, valid PNG export, and WhatsApp image share.
 */
export const StorefrontGreetingBannerStrip: React.FC<StorefrontGreetingBannerStripProps> = ({
  cards,
  settings,
  products = [],
  onOpenProduct,
  onOpenServices,
  sliderConfigOverride,
  forcePreviewViewport,
  previewMode = false,
}) => {
  const sliderCfg = useMemo(
    () => normalizeGreetingSliderConfig(sliderConfigOverride ?? settings.greetingSliderConfig),
    [sliderConfigOverride, settings.greetingSliderConfig],
  );
  const isMobile = useIsMobileViewport(forcePreviewViewport);

  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [activeCard, setActiveCard] = useState<GreetingCardItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sharingId, setSharingId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [slideIndex, setSlideIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? '' : prev)), 3600);
  };

  const navigateForCard = (card: GreetingCardItem): boolean => {
    if (previewMode) return false;
    if (card.kind === 'product' && card.refId && onOpenProduct) {
      const matched = products.find((p) => p.id === card.refId);
      if (matched) {
        setActiveCard(null);
        onOpenProduct(matched);
        return true;
      }
    }
    if (card.kind === 'service' && onOpenServices) {
      setActiveCard(null);
      onOpenServices();
      return true;
    }
    const target = resolveGreetingTargetUrl(card, settings);
    if (target) {
      const sameHostProduct = (() => {
        try {
          const parsed = new URL(target);
          const pid = parsed.searchParams.get('product');
          if (pid && onOpenProduct) {
            return products.find((p) => p.id === pid) || null;
          }
        } catch {
          // ignore
        }
        return null;
      })();
      if (sameHostProduct && onOpenProduct) {
        setActiveCard(null);
        onOpenProduct(sameHostProduct);
        return true;
      }
      const a = document.createElement('a');
      a.href = target;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return true;
    }
    return false;
  };

  const visibleTopStrips = useMemo(
    () =>
      orderGreetingCards(
        cards.filter(
          (c) =>
            c.enabled &&
            c.showOnStorefront &&
            c.placement === 'top_strip' &&
            !dismissedIds.includes(c.id),
        ),
        sliderCfg.orderedCardIds,
      ),
    [cards, dismissedIds, sliderCfg.orderedCardIds],
  );

  const visibleHeroCards = useMemo(
    () =>
      orderGreetingCards(
        cards.filter(
          (c) =>
            c.enabled &&
            c.showOnStorefront &&
            c.placement === 'hero_card' &&
            !dismissedIds.includes(c.id),
        ),
        sliderCfg.orderedCardIds,
      ),
    [cards, dismissedIds, sliderCfg.orderedCardIds],
  );

  // Unified slider items include enabled hero cards + top strips when in slider mode
  const allSliderCards = useMemo(
    () =>
      orderGreetingCards(
        cards.filter(
          (c) =>
            c.enabled &&
            c.showOnStorefront &&
            !dismissedIds.includes(c.id),
        ),
        sliderCfg.orderedCardIds,
      ),
    [cards, dismissedIds, sliderCfg.orderedCardIds],
  );

  const activeItems = sliderCfg.displayMode === 'slider' ? allSliderCards : visibleHeroCards;
  const requestedPerView = isMobile
    ? sliderCfg.mobileVisibleCount
    : sliderCfg.desktopVisibleCount;
  const perView = Math.max(1, Math.min(requestedPerView, Math.max(1, activeItems.length)));
  const maxSlideIndex = Math.max(0, activeItems.length - perView);

  useEffect(() => {
    setSlideIndex((prev) => Math.min(prev, maxSlideIndex));
  }, [maxSlideIndex]);

  useEffect(() => {
    if (
      !sliderCfg.enabled ||
      sliderCfg.displayMode !== 'slider' ||
      !sliderCfg.autoPlay ||
      maxSlideIndex <= 0 ||
      isPaused
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev >= maxSlideIndex ? 0 : prev + 1));
    }, sliderCfg.autoPlayIntervalSec * 1000);
    return () => window.clearInterval(timer);
  }, [
    sliderCfg.enabled,
    sliderCfg.displayMode,
    sliderCfg.autoPlay,
    sliderCfg.autoPlayIntervalSec,
    maxSlideIndex,
    isPaused,
  ]);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  if (!sliderCfg.enabled) return null;
  if (sliderCfg.displayMode === 'slider' && allSliderCards.length === 0) return null;
  if (sliderCfg.displayMode === 'grid' && visibleTopStrips.length === 0 && visibleHeroCards.length === 0) {
    return null;
  }

  const sizePresetSpec =
    GREETING_SLIDER_SIZE_PRESETS.find((s) => s.id === sliderCfg.sizePreset) ||
    GREETING_SLIDER_SIZE_PRESETS[0];

  const cardHeightClass = sliderCfg.autoResize
    ? sliderCfg.sizePreset === 'compact'
      ? isMobile
        ? 'min-h-[86px] p-2.5'
        : 'min-h-[96px] p-3'
      : sliderCfg.sizePreset === 'tall'
        ? isMobile
          ? 'min-h-[158px] p-3.5'
          : 'min-h-[188px] p-5'
        : sliderCfg.sizePreset === 'standard'
          ? isMobile
            ? 'min-h-[124px] p-3'
            : 'min-h-[146px] p-4'
          : isMobile
            ? 'min-h-[104px] p-3'
            : 'min-h-[120px] p-4'
    : 'p-3.5';

  const imgBoxClass =
    sliderCfg.sizePreset === 'compact'
      ? isMobile
        ? 'w-11 h-11'
        : 'w-14 h-14'
      : sliderCfg.sizePreset === 'tall'
        ? isMobile
          ? 'w-16 h-16'
          : 'w-24 h-24'
        : isMobile
          ? 'w-14 h-14'
          : 'w-[72px] h-[72px]';

  const renderCardTile = (card: GreetingCardItem) => {
    const theme = GREETING_THEMES[card.theme] || GREETING_THEMES.emerald;
    const isDense = isMobile && perView >= 2;
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => {
          if (!previewMode) setActiveCard(card);
        }}
        onKeyDown={(e) => {
          if (!previewMode && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setActiveCard(card);
          }
        }}
        style={
          sliderCfg.autoResize
            ? {
                minHeight: isMobile
                  ? `${sizePresetSpec.minHeightMobile}px`
                  : `${sizePresetSpec.minHeightDesktop}px`,
              }
            : undefined
        }
        className={`h-full w-full text-left rounded-xl bg-gradient-to-br ${theme.gradientClass} text-white shadow-sm hover:shadow-md transition-all flex items-center justify-between gap-2.5 cursor-pointer overflow-hidden ${cardHeightClass}`}
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {card.kind === 'store_status' && <Store className="w-3 h-3 shrink-0 opacity-90" />}
            {card.badgeText && (
              <span
                className={`inline-block px-1.5 py-0.5 rounded font-extrabold uppercase tracking-wide ${
                  isDense ? 'text-[8px]' : 'text-[10px]'
                } ${theme.badgeClass}`}
              >
                {card.badgeText}
              </span>
            )}
          </div>
          <p
            className={`font-extrabold leading-snug line-clamp-2 ${
              isDense ? 'text-[11px]' : sliderCfg.sizePreset === 'tall' ? 'text-base' : 'text-sm'
            }`}
          >
            {card.title}
          </p>
          {!isDense && card.subtitle && (
            <p className={`text-[11px] line-clamp-1 ${theme.accentTextClass}`}>{card.subtitle}</p>
          )}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {card.couponCode ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  copyText(card.id, card.couponCode!);
                }}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/15 border border-white/30 font-mono text-[10px] font-bold hover:bg-white/25"
              >
                {copiedId === card.id ? <Check className="w-2.5 h-2.5" /> : <Copy className="w-2.5 h-2.5" />}
                {card.couponCode}
              </button>
            ) : (
              card.highlightText && (
                <span className={`font-mono font-bold opacity-95 ${isDense ? 'text-[9px]' : 'text-[11px]'}`}>
                  {card.highlightText}
                </span>
              )
            )}
            {!isDense && card.ctaText && (
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap ${theme.buttonClass}`}>
                {card.ctaText}
              </span>
            )}
          </div>
        </div>
        {card.imageUrl && (
          <span
            role="link"
            tabIndex={0}
            title="क्लिक करके प्रोडक्ट / वेबसाइट देखें"
            onClick={(e) => {
              e.stopPropagation();
              navigateForCard(card);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                navigateForCard(card);
              }
            }}
            className={`shrink-0 rounded-xl overflow-hidden bg-white/95 hover:scale-105 transition-transform cursor-pointer ${
              sliderCfg.imageFit === 'cover' ? 'p-0' : 'p-1'
            } ${imgBoxClass}`}
          >
            <img
              src={card.imageUrl}
              alt={card.title}
              className={`w-full h-full ${
                sliderCfg.imageFit === 'cover' ? 'object-cover' : 'object-contain'
              }`}
            />
          </span>
        )}
      </div>
    );
  };

  return (
    <>
      {sliderCfg.displayMode === 'slider' ? (
        <section
          className={`w-full ${previewMode ? 'px-2 py-2' : 'max-w-7xl mx-auto px-3 sm:px-6 py-2.5'}`}
          onMouseEnter={() => {
            if (sliderCfg.pauseOnHover) setIsPaused(true);
          }}
          onMouseLeave={() => {
            if (sliderCfg.pauseOnHover) setIsPaused(false);
          }}
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartXRef.current === null || maxSlideIndex <= 0) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
            const delta = endX - touchStartXRef.current;
            touchStartXRef.current = null;
            if (Math.abs(delta) > 40) {
              setSlideIndex((prev) =>
                delta < 0
                  ? prev >= maxSlideIndex
                    ? 0
                    : prev + 1
                  : prev <= 0
                    ? maxSlideIndex
                    : prev - 1,
              );
            }
          }}
        >
          <div className="relative">
            {/* Viewport */}
            <div className="overflow-hidden rounded-xl">
              <div
                className="flex transition-transform duration-500 ease-out"
                style={{
                  transform: `translateX(-${(slideIndex * 100) / perView}%)`,
                }}
              >
                {allSliderCards.map((card) => (
                  <div
                    key={card.id}
                    className="shrink-0 px-1.5 box-border"
                    style={{ width: `${100 / perView}%` }}
                  >
                    {renderCardTile(card)}
                  </div>
                ))}
              </div>
            </div>

            {/* Prev / Next Arrows */}
            {sliderCfg.showArrows && maxSlideIndex > 0 && (
              <>
                <button
                  type="button"
                  aria-label="Previous greeting banner"
                  onClick={() =>
                    setSlideIndex((prev) => (prev <= 0 ? maxSlideIndex : prev - 1))
                  }
                  className="hidden sm:flex items-center justify-center absolute -left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/95 border border-stone-200 text-stone-800 shadow-md hover:bg-white z-10"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next greeting banner"
                  onClick={() =>
                    setSlideIndex((prev) => (prev >= maxSlideIndex ? 0 : prev + 1))
                  }
                  className="hidden sm:flex items-center justify-center absolute -right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/95 border border-stone-200 text-stone-800 shadow-md hover:bg-white z-10"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            )}
          </div>

          {/* Pagination Dots + Autoplay Indicator */}
          {(sliderCfg.showDots && maxSlideIndex > 0) && (
            <div className="flex items-center justify-center gap-2 mt-2">
              {Array.from({ length: maxSlideIndex + 1 }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  aria-label={`Slide ${idx + 1}`}
                  onClick={() => setSlideIndex(idx)}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === slideIndex
                      ? 'w-6 bg-emerald-800'
                      : 'w-1.5 bg-stone-300 hover:bg-stone-400'
                  }`}
                />
              ))}
              {sliderCfg.autoPlay && (
                <button
                  type="button"
                  onClick={() => setIsPaused((p) => !p)}
                  aria-label={isPaused ? 'Resume auto-play' : 'Pause auto-play'}
                  className="ml-1 inline-flex items-center justify-center w-5 h-5 rounded-full bg-stone-100 border border-stone-200 text-stone-600 hover:text-stone-900"
                >
                  {isPaused ? <Play className="w-2.5 h-2.5" /> : <Pause className="w-2.5 h-2.5" />}
                </button>
              )}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Classic Grid Mode: Top Strips + Hero Cards */}
          {visibleTopStrips.map((card) => {
            const theme = GREETING_THEMES[card.theme] || GREETING_THEMES.emerald;
            return (
              <div key={card.id} className={`${theme.bannerClass} px-4 py-2 text-xs`}>
                <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {card.kind === 'store_status' ? <Store className="w-3.5 h-3.5 shrink-0" /> : null}
                    {card.badgeText && (
                      <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase shrink-0 ${theme.badgeClass}`}>
                        {card.badgeText}
                      </span>
                    )}
                    <span className="font-bold truncate">{card.title}</span>
                    {card.subtitle && (
                      <span className={`hidden md:inline truncate ${theme.accentTextClass}`}>
                        — {card.subtitle}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {card.couponCode && (
                      <button
                        type="button"
                        onClick={() => copyText(card.id, card.couponCode!)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/15 border border-white/30 font-mono text-[11px] font-bold hover:bg-white/25"
                      >
                        {copiedId === card.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {card.couponCode}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (!previewMode) setActiveCard(card);
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold whitespace-nowrap ${theme.buttonClass}`}
                    >
                      {card.ctaText}
                    </button>
                    {!previewMode && (
                      <button
                        type="button"
                        onClick={() => setDismissedIds((prev) => [...prev, card.id])}
                        aria-label="Dismiss banner"
                        className="p-0.5 opacity-75 hover:opacity-100"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {visibleHeroCards.length > 0 && (
            <section className={previewMode ? 'px-2 py-2' : 'max-w-7xl mx-auto px-3 sm:px-6 pt-3 pb-1'}>
              <div
                className="grid gap-3"
                style={{
                  gridTemplateColumns: `repeat(${perView}, minmax(0, 1fr))`,
                }}
              >
                {visibleHeroCards.slice(0, 8).map((card) => (
                  <div key={card.id}>{renderCardTile(card)}</div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Digital Greeting Card Viewer Popup */}
      {!previewMode && activeCard && (() => {
        const theme = GREETING_THEMES[activeCard.theme] || GREETING_THEMES.emerald;
        const targetHref = resolveGreetingTargetUrl(activeCard, settings);
        const shareHref = buildGreetingShareUrl(activeCard, settings) || targetHref;
        const isHi = activeCard.language === 'hi';
        return (
          <div
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setActiveCard(null)}
          >
            <div
              className="w-full max-w-md bg-white rounded-2xl overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className={`relative p-6 bg-gradient-to-br ${theme.gradientClass} text-white space-y-4`}>
                <button
                  type="button"
                  onClick={() => setActiveCard(null)}
                  aria-label="Close card"
                  className="absolute top-3 right-3 p-1.5 rounded-full bg-black/25 hover:bg-black/40 text-white"
                >
                  <X className="w-4 h-4" />
                </button>
                <div className="space-y-1 pr-8">
                  <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                    {settings.storeName}
                  </p>
                  {activeCard.badgeText && (
                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${theme.badgeClass}`}>
                      {activeCard.badgeText}
                    </span>
                  )}
                </div>
                {activeCard.imageUrl && (
                  <div className="flex flex-col items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => navigateForCard(activeCard)}
                      title={isHi ? 'क्लिक करके प्रोडक्ट / वेबसाइट खोलें' : 'Tap to open product / website'}
                      className="group focus:outline-none"
                    >
                      <img
                        src={activeCard.imageUrl}
                        alt={activeCard.title}
                        className="h-36 w-36 rounded-2xl object-contain bg-white/95 p-2 shadow-md transition-transform group-hover:scale-105"
                      />
                    </button>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold opacity-90">
                      <ExternalLink className="w-2.5 h-2.5" />
                      {isHi ? 'इमेज पर क्लिक करके प्रोडक्ट देखें' : 'Tap image to view product / store'}
                    </span>
                  </div>
                )}
                <div className="space-y-1.5">
                  <h3 className="text-xl font-extrabold leading-tight">{activeCard.title}</h3>
                  <p className={`text-xs leading-relaxed ${theme.accentTextClass}`}>
                    {activeCard.subtitle}
                  </p>
                </div>
                {(activeCard.couponCode || activeCard.highlightText) && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/15 border border-white/25 font-mono text-xs font-bold">
                    {activeCard.couponCode || activeCard.highlightText}
                  </div>
                )}
              </div>

              <div className="p-4 space-y-3">
                {toast && (
                  <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 text-[11px] font-semibold">
                    {toast}
                  </div>
                )}
                {activeCard.messageText && (
                  <p className="text-xs text-stone-700 whitespace-pre-wrap bg-stone-50 border border-stone-200 rounded-lg p-3 max-h-28 overflow-y-auto">
                    {activeCard.messageText}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={sharingId === activeCard.id}
                    onClick={async () => {
                      setSharingId(activeCard.id);
                      try {
                        const res = await shareGreetingOnWhatsApp(activeCard, settings, {
                          format: 'card',
                        });
                        if (res.outcome === 'shared_native') {
                          showToast(isHi ? 'इमेज + लिंक शेयर हो गया!' : 'Image + link shared!');
                        } else if (res.outcome === 'copied_and_opened') {
                          showToast(
                            isHi
                              ? 'इमेज कॉपी + डाउनलोड हो गई है। WhatsApp में Paste (Ctrl+V) करें!'
                              : 'Image copied & downloaded. Paste (Ctrl+V) inside WhatsApp!',
                          );
                        } else if (res.outcome === 'downloaded_and_opened') {
                          showToast(
                            isHi
                              ? 'PNG डाउनलोड हो गई है। WhatsApp में Attach करके भेजें!'
                              : 'PNG downloaded. Attach it in WhatsApp to send with link!',
                          );
                        }
                      } catch {
                        showToast(isHi ? 'शेयर करने में दिक्कत आई।' : 'Could not share image.');
                      } finally {
                        setSharingId(null);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 disabled:opacity-60"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    {sharingId === activeCard.id
                      ? isHi ? 'तैयार...' : 'Preparing...'
                      : isHi ? 'WhatsApp (इमेज+लिंक)' : 'WhatsApp (Img+Link)'}
                  </button>
                  <button
                    type="button"
                    disabled={downloadingId === activeCard.id}
                    onClick={async () => {
                      setDownloadingId(activeCard.id);
                      try {
                        await downloadGreetingCardPng(activeCard, settings, 'card');
                        showToast(isHi ? 'PNG डाउनलोड हो गई।' : 'PNG downloaded.');
                      } catch {
                        showToast(isHi ? 'डाउनलोड में दिक्कत आई।' : 'Download failed.');
                      } finally {
                        setDownloadingId(null);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {downloadingId === activeCard.id ? '...' : 'Save PNG'}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(`modal_link_${activeCard.id}`, shareHref)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 text-stone-800 text-xs font-semibold hover:bg-stone-50"
                  >
                    {copiedId === `modal_link_${activeCard.id}` ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5" />
                    )}
                    {isHi ? 'लिंक कॉपी करें' : 'Copy Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateForCard(activeCard)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-semibold hover:bg-emerald-100"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {activeCard.ctaText || (isHi ? 'खोलें' : 'Open')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
};
