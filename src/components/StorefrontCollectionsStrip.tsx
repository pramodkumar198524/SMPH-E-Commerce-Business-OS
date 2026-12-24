import React, { useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ImageIcon,
  Layers,
  Sparkles,
} from 'lucide-react';
import type {
  CollectionAspectRatio,
  CollectionImageFit,
  HomeCollectionItem,
  HomeCollectionsConfig,
  Product,
  ServiceOffering,
} from '../types/commerce';
import {
  COLLECTION_THEME_MAP,
  getAngleClassName,
  getFocalObjectPosition,
  normalizeHomeCollectionsConfig,
  resolveCollectionCards,
  sanitizeSafeRedirectUrl,
  type ResolvedCollectionCard,
} from '../utils/homeCollections';

interface StorefrontCollectionsStripProps {
  config?: HomeCollectionsConfig;
  products: Product[];
  services: ServiceOffering[];
  onOpenProduct?: (product: Product) => void;
  onOpenService?: (service?: ServiceOffering) => void;
  onSelectCategory?: (category: string) => void;
  previewMode?: 'auto' | 'mobile' | 'desktop';
  showEmptyHint?: boolean;
}

function getAspectClass(ratio: CollectionAspectRatio, isMobileView: boolean, mobileAutoFit: boolean): string {
  if (ratio === 'square') return 'aspect-square';
  if (ratio === 'portrait') return isMobileView && mobileAutoFit ? 'aspect-[4/5]' : 'aspect-[3/4]';
  if (ratio === 'landscape') return 'aspect-[4/3]';
  if (ratio === 'wide') return isMobileView && mobileAutoFit ? 'aspect-[16/10]' : 'aspect-[16/9]';
  return isMobileView && mobileAutoFit ? 'aspect-[4/3]' : 'aspect-[4/3]';
}

function getObjectFitClass(fit: CollectionImageFit, targetType: ResolvedCollectionCard['targetType']): string {
  if (fit === 'cover') return 'object-cover';
  if (fit === 'contain') return 'object-contain bg-white p-2';
  // Auto fit: products often have clean studio cutouts -> cover looks crisp on banners/services, contain avoids harsh cropping on varied aspect ratios
  if (targetType === 'service' || targetType === 'custom') return 'object-cover';
  return 'object-cover';
}

function getGridColsClass(
  col: HomeCollectionItem,
  previewMode: 'auto' | 'mobile' | 'desktop',
  globalMobileAuto: boolean,
  globalDesktopAuto: boolean,
): string {
  const mAuto = globalMobileAuto && col.mobileAutoFit;
  const dAuto = globalDesktopAuto && col.desktopAutoFit;
  const mCols = mAuto ? (col.layout === 'bubbles' ? 3 : 2) : col.mobileCols;
  const dCols = dAuto
    ? col.layout === 'bubbles'
      ? 5
      : Math.min(4, Math.max(2, col.cards.length || 3))
    : col.desktopCols;

  const mobileMap: Record<number, string> = {
    1: 'grid-cols-1',
    2: 'grid-cols-2',
    3: 'grid-cols-3',
  };
  const desktopMap: Record<number, string> = {
    2: 'sm:grid-cols-2 lg:grid-cols-2',
    3: 'sm:grid-cols-2 lg:grid-cols-3',
    4: 'sm:grid-cols-2 lg:grid-cols-4',
    5: 'sm:grid-cols-3 lg:grid-cols-5',
  };

  if (previewMode === 'mobile') return mobileMap[mCols] || 'grid-cols-2';
  if (previewMode === 'desktop') {
    const deskOnly: Record<number, string> = {
      2: 'grid-cols-2',
      3: 'grid-cols-3',
      4: 'grid-cols-4',
      5: 'grid-cols-5',
    };
    return deskOnly[dCols] || 'grid-cols-4';
  }
  return `${mobileMap[mCols] || 'grid-cols-2'} ${desktopMap[dCols] || 'sm:grid-cols-2 lg:grid-cols-4'}`;
}

function getCardImageLink(card: ResolvedCollectionCard): string {
  return sanitizeSafeRedirectUrl(card.imageLinkUrl || card.linkUrl);
}

function getCardTextLink(card: ResolvedCollectionCard): string {
  return sanitizeSafeRedirectUrl(card.textLinkUrl || card.linkUrl);
}

function scrollToHashSection(hashUrl: string): void {
  try {
    const el = document.querySelector(hashUrl);
    el?.scrollIntoView({ behavior: 'smooth' });
  } catch {
    // Ignore malformed CSS selector hashes
  }
}

interface InteractiveZoneProps {
  safeUrl: string;
  newTab?: boolean;
  previewMode: 'auto' | 'mobile' | 'desktop';
  onFallbackClick?: () => void;
  className?: string;
  ariaLabel?: string;
  title?: string;
  children: React.ReactNode;
}

function InteractiveZone({
  safeUrl,
  newTab = false,
  previewMode,
  onFallbackClick,
  className = '',
  ariaLabel,
  title,
  children,
}: InteractiveZoneProps) {
  const isPreview = previewMode !== 'auto';
  const isHash = safeUrl.startsWith('#');

  if (isPreview) {
    return (
      <div
        className={className}
        title={safeUrl ? `Link: ${safeUrl}` : title}
      >
        {children}
      </div>
    );
  }

  if (safeUrl) {
    const openExternalNewTab = Boolean(newTab && !isHash);
    return (
      <a
        href={safeUrl}
        target={openExternalNewTab ? '_blank' : undefined}
        rel={openExternalNewTab ? 'noopener noreferrer' : undefined}
        aria-label={ariaLabel}
        title={title || safeUrl}
        className={className}
        onClick={(e) => {
          e.stopPropagation();
          if (isHash) {
            e.preventDefault();
            scrollToHashSection(safeUrl);
          } else if (!openExternalNewTab && safeUrl.startsWith('/')) {
            e.preventDefault();
            window.location.assign(safeUrl);
          }
        }}
      >
        {children}
      </a>
    );
  }

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      title={title}
      onClick={(e) => {
        e.stopPropagation();
        onFallbackClick?.();
      }}
      className={className}
    >
      {children}
    </button>
  );
}

export function StorefrontCollectionsStrip({
  config,
  products,
  services,
  onOpenProduct,
  onOpenService,
  onSelectCategory,
  previewMode = 'auto',
  showEmptyHint = false,
}: StorefrontCollectionsStripProps) {
  const normalized = normalizeHomeCollectionsConfig(config);
  const visibleCollections = normalized.collections.filter(
    (c) => c.enabled && c.cards.length > 0,
  );

  if (!normalized.enabled && previewMode === 'auto') return null;
  if (visibleCollections.length === 0) {
    if (!showEmptyHint) return null;
    return (
      <div className="border border-dashed border-stone-300 rounded-xl p-8 text-center text-xs text-stone-500 space-y-1.5">
        <Layers className="w-7 h-7 mx-auto text-stone-300" />
        <p className="font-semibold text-stone-700">No active collections to preview yet</p>
        <p>Click &ldquo;Auto-Generate Collections&rdquo; or &ldquo;New Collection&rdquo; to see your homepage showcase.</p>
      </div>
    );
  }

  const handleCardClick = (card: ResolvedCollectionCard, col: HomeCollectionItem) => {
    if (previewMode !== 'auto') return;
    if (card.targetType === 'product' && card.linkedProduct && onOpenProduct) {
      onOpenProduct(card.linkedProduct);
      return;
    }
    if (card.targetType === 'service' && onOpenService) {
      onOpenService(card.linkedService);
      return;
    }
    if (card.targetType === 'category' && (card.targetId || col.categoryFilter) && onSelectCategory) {
      onSelectCategory(card.targetId || col.categoryFilter || 'All');
      return;
    }
    const safeLink = sanitizeSafeRedirectUrl(card.linkUrl);
    if (safeLink) {
      if (safeLink.startsWith('#')) {
        scrollToHashSection(safeLink);
      } else {
        window.location.assign(safeLink);
      }
    }
  };

  return (
    <div
      className={
        previewMode === 'mobile'
          ? 'space-y-5 py-2'
          : 'max-w-7xl mx-auto px-3 sm:px-6 space-y-6 py-5'
      }
    >
      {visibleCollections.map((col) => (
        <CollectionSectionBlock
          key={col.id}
          collection={col}
          cards={resolveCollectionCards(col, products, services)}
          globalMobileAuto={normalized.mobileAutoFit}
          globalDesktopAuto={normalized.desktopAutoFit}
          previewMode={previewMode}
          onCardClick={(card) => handleCardClick(card, col)}
          onCategoryCta={() => {
            if (previewMode !== 'auto') return;
            if (col.categoryFilter && onSelectCategory) {
              onSelectCategory(col.categoryFilter);
            } else if (col.cards[0]?.targetType === 'service' && onOpenService) {
              onOpenService();
            } else {
              document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
            }
          }}
        />
      ))}
    </div>
  );
}

interface CollectionSectionBlockProps {
  collection: HomeCollectionItem;
  cards: ResolvedCollectionCard[];
  globalMobileAuto: boolean;
  globalDesktopAuto: boolean;
  previewMode: 'auto' | 'mobile' | 'desktop';
  onCardClick: (card: ResolvedCollectionCard) => void;
  onCategoryCta: () => void;
}

function CollectionSectionBlock({
  collection,
  cards,
  globalMobileAuto,
  globalDesktopAuto,
  previewMode,
  onCardClick,
  onCategoryCta,
}: CollectionSectionBlockProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const theme = COLLECTION_THEME_MAP[collection.accentTheme] || COLLECTION_THEME_MAP.emerald;
  const isMobilePreview = previewMode === 'mobile';
  const mobileAuto = globalMobileAuto && collection.mobileAutoFit;
  const aspectCls = getAspectClass(collection.aspectRatio, isMobilePreview, mobileAuto);
  const gridColsCls = getGridColsClass(collection, previewMode, globalMobileAuto, globalDesktopAuto);

  const headerSafeUrl = sanitizeSafeRedirectUrl(collection.headerLinkUrl);
  const ctaSafeUrl = sanitizeSafeRedirectUrl(collection.ctaLinkUrl);
  const headerNewTab = Boolean(collection.linkOpenInNewTab);

  const scrollCarousel = (dir: -1 | 1) => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({
      left: dir * (isMobilePreview ? 220 : 320),
      behavior: 'smooth',
    });
  };

  const renderLinkChip = (show: boolean, extraClass = '') => {
    if (!show) return null;
    return (
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-2 right-2 inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/55 text-white backdrop-blur-[2px] shadow-xs ${extraClass}`}
      >
        <ExternalLink className="w-3 h-3" />
      </span>
    );
  };

  const renderPicture = (
    card: ResolvedCollectionCard,
    extraAspect?: string,
    extraImgClass?: string,
  ) => {
    const focalCls = getFocalObjectPosition(card.focalPoint);
    const fitCls = getObjectFitClass(collection.imageFit, card.targetType);
    const zoomCls =
      (card.angleOverride || collection.angleStyle) === 'zoom_frame'
        ? 'group-hover/img:scale-105 transition-transform duration-500'
        : 'group-hover/img:scale-[1.03] transition-transform duration-300';
    const imageLink = getCardImageLink(card);

    return (
      <InteractiveZone
        safeUrl={imageLink}
        newTab={card.openInNewTab}
        previewMode={previewMode}
        onFallbackClick={() => onCardClick(card)}
        ariaLabel={imageLink ? `Open link for ${card.title} image` : `Open ${card.title}`}
        className={`group/img relative block overflow-hidden bg-stone-100 w-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset ${theme.ring} ${extraAspect || aspectCls}`}
      >
        {card.resolvedImageUrl ? (
          <img
            src={card.resolvedImageUrl}
            alt={card.title}
            loading="lazy"
            className={`w-full h-full ${fitCls} ${focalCls} ${zoomCls} ${extraImgClass || ''}`}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-stone-300 bg-gradient-to-br from-stone-100 to-stone-200">
            <ImageIcon className="w-8 h-8" />
          </div>
        )}
        {card.badge && (
          <span
            className={`pointer-events-none absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded-full shadow-xs ${theme.badge}`}
          >
            {card.badge}
          </span>
        )}
        {renderLinkChip(Boolean(imageLink))}
      </InteractiveZone>
    );
  };

  const renderStandardCard = (card: ResolvedCollectionCard, idx: number, overrideAspect?: string) => {
    const effectiveAngle = card.angleOverride || collection.angleStyle;
    const angleCls = getAngleClassName(effectiveAngle);
    const textLink = getCardTextLink(card);

    return (
      <div
        key={card.id}
        role="group"
        aria-label={card.title}
        style={{ zIndex: cards.length - idx }}
        className={`group text-left bg-white border border-stone-200/90 rounded-2xl overflow-hidden shadow-xs hover:shadow-md flex flex-col h-full ${angleCls}`}
      >
        {renderPicture(card, overrideAspect)}
        <InteractiveZone
          safeUrl={textLink}
          newTab={card.openInNewTab}
          previewMode={previewMode}
          onFallbackClick={() => onCardClick(card)}
          ariaLabel={textLink ? `Open link for ${card.title}` : `View ${card.title}`}
          className={`${isMobilePreview ? 'p-2.5' : 'p-3'} text-left flex-1 flex flex-col justify-between gap-1 cursor-pointer hover:bg-stone-50/80 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset ${theme.ring}`}
        >
          <div className="min-w-0 w-full">
            <p className="font-bold text-stone-900 text-xs sm:text-sm line-clamp-1 flex items-center gap-1">
              <span className="truncate">{card.title}</span>
              {textLink && (
                <ExternalLink className="w-3 h-3 shrink-0 text-stone-400" aria-hidden="true" />
              )}
            </p>
            {card.subtitle && (
              <p className="text-[11px] text-stone-500 line-clamp-1 mt-0.5">{card.subtitle}</p>
            )}
          </div>
          {card.resolvedPrice && (
            <p className={`font-mono font-bold text-xs sm:text-sm tabular-nums ${theme.accent}`}>
              {card.resolvedPrice}
            </p>
          )}
        </InteractiveZone>
      </div>
    );
  };

  return (
    <section
      className={`rounded-2xl border ${theme.wrap} ${
        isMobilePreview ? 'p-3' : 'p-3.5 sm:p-5'
      } overflow-hidden`}
    >
      {/* Collection Header */}
      <div className="flex items-end justify-between gap-3 mb-3.5">
        <div className="min-w-0">
          {headerSafeUrl ? (
            <InteractiveZone
              safeUrl={headerSafeUrl}
              newTab={headerNewTab}
              previewMode={previewMode}
              ariaLabel={`Open link for ${collection.title}`}
              className="group/hdr block text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-400 rounded-md"
            >
              <div className="flex items-center gap-2 flex-wrap">
                {collection.badge && (
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${theme.badge}`}
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    {collection.badge}
                  </span>
                )}
                <h2
                  className={`font-bold tracking-tight text-stone-900 group-hover/hdr:underline underline-offset-2 inline-flex items-center gap-1.5 ${
                    isMobilePreview ? 'text-base' : 'text-lg sm:text-xl'
                  }`}
                >
                  <span>{collection.title}</span>
                  <ExternalLink className="w-3.5 h-3.5 text-stone-500 shrink-0" aria-hidden="true" />
                </h2>
              </div>
              {collection.subtitle && (
                <p className="text-[11px] sm:text-xs text-stone-600 mt-0.5 line-clamp-2">
                  {collection.subtitle}
                </p>
              )}
            </InteractiveZone>
          ) : (
            <>
              <div className="flex items-center gap-2 flex-wrap">
                {collection.badge && (
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${theme.badge}`}
                  >
                    <Sparkles className="w-2.5 h-2.5" />
                    {collection.badge}
                  </span>
                )}
                <h2
                  className={`font-bold tracking-tight text-stone-900 ${
                    isMobilePreview ? 'text-base' : 'text-lg sm:text-xl'
                  }`}
                >
                  {collection.title}
                </h2>
              </div>
              {collection.subtitle && (
                <p className="text-[11px] sm:text-xs text-stone-600 mt-0.5 line-clamp-2">
                  {collection.subtitle}
                </p>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {collection.layout === 'carousel' && cards.length > 2 && (
            <div className="hidden sm:flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollCarousel(-1)}
                aria-label="Scroll left"
                className="p-1.5 rounded-full border border-stone-300 bg-white hover:bg-stone-100 text-stone-700"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollCarousel(1)}
                aria-label="Scroll right"
                className="p-1.5 rounded-full border border-stone-300 bg-white hover:bg-stone-100 text-stone-700"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
          {collection.ctaLabel && (
            <InteractiveZone
              safeUrl={ctaSafeUrl}
              newTab={headerNewTab}
              previewMode={previewMode}
              onFallbackClick={onCategoryCta}
              ariaLabel={collection.ctaLabel}
              className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-white border border-stone-300 hover:bg-stone-100 text-stone-900 whitespace-nowrap inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{collection.ctaLabel}</span>
              {ctaSafeUrl && <ExternalLink className="w-3 h-3 text-stone-500" aria-hidden="true" />}
            </InteractiveZone>
          )}
        </div>
      </div>

      {/* Layout Renderers */}
      {collection.layout === 'grid' && (
        <div className={`grid ${gridColsCls} ${isMobilePreview ? 'gap-2.5' : 'gap-3 sm:gap-4'}`}>
          {cards.map((card, idx) => renderStandardCard(card, idx))}
        </div>
      )}

      {collection.layout === 'carousel' && (
        <div
          ref={scrollRef}
          className={`flex gap-3 overflow-x-auto pb-2 snap-x snap-mandatory ${
            isMobilePreview ? '-mx-1 px-1' : 'px-0.5'
          }`}
        >
          {cards.map((card, idx) => (
            <div
              key={card.id}
              className={`snap-start shrink-0 ${
                isMobilePreview
                  ? 'w-[170px]'
                  : 'w-[190px] sm:w-[225px] lg:w-[245px]'
              }`}
            >
              {renderStandardCard(card, idx)}
            </div>
          ))}
        </div>
      )}

      {collection.layout === 'bubbles' && (
        <div
          className={`flex sm:grid ${
            previewMode === 'desktop'
              ? 'grid-cols-5 gap-4'
              : previewMode === 'mobile'
                ? 'overflow-x-auto gap-3 pb-1 snap-x'
                : 'overflow-x-auto sm:overflow-visible gap-3 sm:gap-4 pb-1 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8'
          }`}
        >
          {cards.map((card) => {
            const angleCls = getAngleClassName(card.angleOverride || collection.angleStyle);
            const imageLink = getCardImageLink(card);
            const textLink = getCardTextLink(card);

            return (
              <div
                key={card.id}
                role="group"
                aria-label={card.title}
                className={`group flex flex-col items-center gap-1.5 shrink-0 snap-start ${
                  previewMode === 'mobile' ? 'w-[78px]' : 'w-[84px] sm:w-auto'
                }`}
              >
                <div className="relative">
                  <InteractiveZone
                    safeUrl={imageLink}
                    newTab={card.openInNewTab}
                    previewMode={previewMode}
                    onFallbackClick={() => onCardClick(card)}
                    ariaLabel={imageLink ? `Open link for ${card.title} image` : `Open ${card.title}`}
                    className={`group/img block w-[72px] h-[72px] sm:w-[88px] sm:h-[88px] rounded-full p-0.5 ring-2 ${theme.ring} bg-white overflow-hidden shadow-xs cursor-pointer focus:outline-none focus-visible:ring-2 ${angleCls}`}
                  >
                    {card.resolvedImageUrl ? (
                      <img
                        src={card.resolvedImageUrl}
                        alt={card.title}
                        loading="lazy"
                        className={`w-full h-full rounded-full object-cover ${getFocalObjectPosition(card.focalPoint)} group-hover/img:scale-110 transition-transform duration-300`}
                      />
                    ) : (
                      <div className="w-full h-full rounded-full bg-stone-100 flex items-center justify-center text-stone-300">
                        <ImageIcon className="w-6 h-6" />
                      </div>
                    )}
                  </InteractiveZone>
                  {imageLink && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-0.5 -right-0.5 inline-flex items-center justify-center w-5 h-5 rounded-full bg-stone-900 text-white shadow-xs ring-2 ring-white"
                    >
                      <ExternalLink className="w-2.5 h-2.5" />
                    </span>
                  )}
                </div>
                <InteractiveZone
                  safeUrl={textLink}
                  newTab={card.openInNewTab}
                  previewMode={previewMode}
                  onFallbackClick={() => onCardClick(card)}
                  ariaLabel={textLink ? `Open link for ${card.title}` : `View ${card.title}`}
                  className="text-[11px] font-semibold text-stone-800 hover:underline underline-offset-2 text-center line-clamp-2 leading-tight cursor-pointer inline-flex items-center justify-center gap-0.5 max-w-full"
                >
                  <span className="truncate">{card.title}</span>
                  {textLink && (
                    <ExternalLink className="w-2.5 h-2.5 shrink-0 text-stone-400" aria-hidden="true" />
                  )}
                </InteractiveZone>
              </div>
            );
          })}
        </div>
      )}

      {collection.layout === 'bento' && (
        <div
          className={`grid gap-3 ${
            isMobilePreview ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'
          }`}
        >
          {cards.map((card, idx) => {
            const isHero = idx === 0;
            const effectiveAngle = card.angleOverride || collection.angleStyle;
            const angleCls = getAngleClassName(effectiveAngle);
            const imageLink = getCardImageLink(card);
            const textLink = getCardTextLink(card);

            return (
              <div
                key={card.id}
                role="group"
                aria-label={card.title}
                className={`group relative text-left rounded-2xl overflow-hidden border border-stone-200 bg-white shadow-xs hover:shadow-md ${angleCls} ${
                  isHero
                    ? isMobilePreview
                      ? 'col-span-2 aspect-[16/10]'
                      : 'col-span-2 row-span-2 min-h-[260px]'
                    : 'aspect-square'
                }`}
              >
                <InteractiveZone
                  safeUrl={imageLink}
                  newTab={card.openInNewTab}
                  previewMode={previewMode}
                  onFallbackClick={() => onCardClick(card)}
                  ariaLabel={imageLink ? `Open link for ${card.title} banner` : `Open ${card.title}`}
                  className="group/img absolute inset-0 block w-full h-full cursor-pointer focus:outline-none"
                >
                  {card.resolvedImageUrl ? (
                    <img
                      src={card.resolvedImageUrl}
                      alt={card.title}
                      loading="lazy"
                      className={`w-full h-full ${getObjectFitClass(collection.imageFit, card.targetType)} ${getFocalObjectPosition(card.focalPoint)} group-hover/img:scale-105 transition-transform duration-500`}
                    />
                  ) : (
                    <div className="w-full h-full bg-stone-100 flex items-center justify-center text-stone-300">
                      <ImageIcon className="w-10 h-10" />
                    </div>
                  )}
                </InteractiveZone>
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                {card.badge && (
                  <span
                    className={`pointer-events-none absolute top-2.5 left-2.5 text-[10px] font-bold px-2 py-0.5 rounded-full ${theme.badge}`}
                  >
                    {card.badge}
                  </span>
                )}
                {renderLinkChip(Boolean(imageLink), 'top-2.5 right-2.5')}
                <div className="pointer-events-none absolute bottom-0 inset-x-0 p-3">
                  <InteractiveZone
                    safeUrl={textLink}
                    newTab={card.openInNewTab}
                    previewMode={previewMode}
                    onFallbackClick={() => onCardClick(card)}
                    ariaLabel={textLink ? `Open link for ${card.title}` : `View ${card.title}`}
                    className="pointer-events-auto block w-full text-left text-white cursor-pointer group/txt focus:outline-none"
                  >
                    <p
                      className={`font-bold line-clamp-1 flex items-center gap-1.5 group-hover/txt:underline underline-offset-2 ${
                        isHero ? 'text-base sm:text-lg' : 'text-xs sm:text-sm'
                      }`}
                    >
                      <span className="truncate">{card.title}</span>
                      {textLink && (
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 text-white/80" aria-hidden="true" />
                      )}
                    </p>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      {card.subtitle && (
                        <p className="text-[11px] text-white/80 line-clamp-1">{card.subtitle}</p>
                      )}
                      {card.resolvedPrice && (
                        <span className="font-mono font-bold text-xs text-emerald-200 shrink-0 tabular-nums">
                          {card.resolvedPrice}
                        </span>
                      )}
                    </div>
                  </InteractiveZone>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {collection.layout === 'spotlight' && cards[0] && (
        <div
          className={`grid gap-3.5 ${
            isMobilePreview ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
          }`}
        >
          {/* Large Spotlight Hero Card */}
          {(() => {
            const hero = cards[0];
            const heroImageLink = getCardImageLink(hero);
            const heroTextLink = getCardTextLink(hero);
            return (
              <div
                role="group"
                aria-label={hero.title}
                className={`group relative rounded-2xl overflow-hidden border border-stone-200 bg-white shadow-sm text-left ${
                  isMobilePreview ? 'aspect-[16/10]' : 'lg:col-span-5 min-h-[240px]'
                } ${getAngleClassName(hero.angleOverride || collection.angleStyle)}`}
              >
                <InteractiveZone
                  safeUrl={heroImageLink}
                  newTab={hero.openInNewTab}
                  previewMode={previewMode}
                  onFallbackClick={() => onCardClick(hero)}
                  ariaLabel={heroImageLink ? `Open link for ${hero.title} banner` : `Open ${hero.title}`}
                  className="group/img absolute inset-0 block w-full h-full cursor-pointer focus:outline-none"
                >
                  {hero.resolvedImageUrl ? (
                    <img
                      src={hero.resolvedImageUrl}
                      alt={hero.title}
                      loading="lazy"
                      className={`w-full h-full ${getObjectFitClass(collection.imageFit, hero.targetType)} ${getFocalObjectPosition(hero.focalPoint)} group-hover/img:scale-105 transition-transform duration-500`}
                    />
                  ) : (
                    <div className="w-full h-full bg-stone-100 flex items-center justify-center text-stone-300">
                      <ImageIcon className="w-10 h-10" />
                    </div>
                  )}
                </InteractiveZone>
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                {renderLinkChip(Boolean(heroImageLink), 'top-3 right-3')}
                <div className="pointer-events-none absolute bottom-0 inset-x-0 p-4">
                  <InteractiveZone
                    safeUrl={heroTextLink}
                    newTab={hero.openInNewTab}
                    previewMode={previewMode}
                    onFallbackClick={() => onCardClick(hero)}
                    ariaLabel={heroTextLink ? `Open link for ${hero.title}` : `View ${hero.title}`}
                    className="pointer-events-auto block w-full text-left text-white space-y-1 cursor-pointer group/txt focus:outline-none"
                  >
                    {hero.badge && (
                      <span className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${theme.badge}`}>
                        {hero.badge}
                      </span>
                    )}
                    <p className="text-base sm:text-lg font-bold line-clamp-1 flex items-center gap-1.5 group-hover/txt:underline underline-offset-2">
                      <span className="truncate">{hero.title}</span>
                      {heroTextLink && (
                        <ExternalLink className="w-3.5 h-3.5 shrink-0 text-white/80" aria-hidden="true" />
                      )}
                    </p>
                    {hero.resolvedPrice && (
                      <p className="font-mono text-sm font-bold text-emerald-200">
                        {hero.resolvedPrice}
                      </p>
                    )}
                  </InteractiveZone>
                </div>
              </div>
            );
          })()}

          {/* Supporting Highlights */}
          <div
            className={`grid gap-2.5 ${
              isMobilePreview ? 'grid-cols-2' : 'lg:col-span-7 grid-cols-2 sm:grid-cols-3'
            }`}
          >
            {cards.slice(1, 7).map((card, idx) => renderStandardCard(card, idx, 'aspect-[4/3]'))}
          </div>
        </div>
      )}

      {collection.layout === 'stacked_tilt' && (
        <div
          className={`grid ${
            isMobilePreview ? 'grid-cols-2 gap-3.5 py-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5 py-3 px-1'
          }`}
        >
          {cards.map((card, idx) => {
            const fallbackTilt = idx % 2 === 0 ? '-rotate-2' : 'rotate-2';
            const customAngle = card.angleOverride
              ? getAngleClassName(card.angleOverride)
              : `${fallbackTilt} hover:rotate-0 hover:-translate-y-1 transition-all duration-300`;
            const textLink = getCardTextLink(card);

            return (
              <div key={card.id} className="relative pt-1">
                <div
                  className={`absolute inset-1 rounded-2xl border border-stone-300/70 bg-white/60 ${
                    idx % 2 === 0 ? 'rotate-2' : '-rotate-2'
                  }`}
                />
                <div
                  role="group"
                  aria-label={card.title}
                  className={`relative group w-full text-left bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-md ${customAngle}`}
                >
                  {renderPicture(card, aspectCls)}
                  <InteractiveZone
                    safeUrl={textLink}
                    newTab={card.openInNewTab}
                    previewMode={previewMode}
                    onFallbackClick={() => onCardClick(card)}
                    ariaLabel={textLink ? `Open link for ${card.title}` : `View ${card.title}`}
                    className="block w-full text-left p-2.5 hover:bg-stone-50/80 transition-colors cursor-pointer focus:outline-none"
                  >
                    <p className="font-bold text-stone-900 text-xs sm:text-sm line-clamp-1 flex items-center gap-1">
                      <span className="truncate">{card.title}</span>
                      {textLink && (
                        <ExternalLink className="w-3 h-3 shrink-0 text-stone-400" aria-hidden="true" />
                      )}
                    </p>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      {card.subtitle && (
                        <span className="text-[10px] text-stone-500 line-clamp-1">
                          {card.subtitle}
                        </span>
                      )}
                      {card.resolvedPrice && (
                        <span className={`font-mono font-bold text-xs shrink-0 ${theme.accent}`}>
                          {card.resolvedPrice}
                        </span>
                      )}
                    </div>
                  </InteractiveZone>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {collection.layout === 'masonry' && (
        <div
          className={
            isMobilePreview
              ? 'columns-2 gap-2.5 space-y-2.5'
              : 'columns-2 sm:columns-3 lg:columns-4 gap-3.5 space-y-3.5'
          }
        >
          {cards.map((card, idx) => (
            <div key={card.id} className="break-inside-avoid">
              {renderStandardCard(
                card,
                idx,
                idx % 3 === 0 ? 'aspect-[3/4]' : idx % 3 === 1 ? 'aspect-square' : 'aspect-[4/3]',
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
