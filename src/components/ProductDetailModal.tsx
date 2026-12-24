import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageCircle,
  MessageSquareText,
  Minus,
  Plus,
  RotateCcw,
  Share2,
  ShoppingBag,
  Star,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Order,
  Product,
  ProductQuestion,
  ProductReview,
  PublicStoreSettings,
  SubscriptionFrequency,
} from '../types/commerce';
import {
  buildWhatsAppLink,
  formatINR,
  getEffectiveUnitPrice,
  SUBSCRIPTION_FREQUENCY_LABELS,
} from '../utils/commerceCore';
import { STORE_COPY, StoreLang } from '../utils/i18n';
import {
  getProductFieldLabel,
  isProductFieldEnabled,
  loadProductPageConfig,
  PRODUCT_PAGE_FIELDS_EVENT,
  PRODUCT_PAGE_FIELDS_STORAGE_KEY,
  ProductPageConfig,
} from '../utils/productPageFields';
import { getProductRating } from './AnimatedProductSearchBar';
import { ProductImage } from './ProductImage';

interface ProductDetailModalProps {
  product: Product | null;
  allProducts: Product[];
  orders: Order[];
  settings: PublicStoreSettings;
  productRatings: Record<string, number>;
  cartQty: number;
  isWishlisted: boolean;
  lang?: StoreLang;
  initialVariantLabel?: string;
  onClose: () => void;
  onAddToCart: (
    product: Product,
    qty: number,
    variantLabel?: string,
    unitPriceOverride?: number,
  ) => void;
  onBuyNow: (
    product: Product,
    qty: number,
    variantLabel?: string,
    unitPriceOverride?: number,
  ) => void;
  onToggleWishlist: (productId: string) => void;
  onSelectProduct: (product: Product) => void;
  currentUserUid?: string | null;
  currentUserName?: string;
  currentUserPhone?: string;
  productReviews?: ProductReview[];
  onSubmitReview?: (payload: {
    productId: string;
    orderId: string;
    orderNumber: string;
    rating: number;
    title: string;
    comment: string;
  }) => Promise<boolean>;
  onJoinWaitlist?: (payload: {
    product: Product;
    customerName: string;
    customerPhone: string;
  }) => Promise<boolean>;
  productQuestions?: ProductQuestion[];
  onAskQuestion?: (payload: { product: Product; question: string }) => Promise<boolean>;
  onCreateSubscription?: (payload: {
    product: Product;
    variantLabel?: string;
    unitPrice: number;
    qty: number;
    frequency: SubscriptionFrequency;
    startDate: string;
  }) => Promise<boolean>;
  onSignIn?: () => void;
}

export function ProductDetailModal({
  product,
  allProducts,
  orders,
  settings,
  productRatings,
  cartQty,
  isWishlisted,
  lang = 'en',
  initialVariantLabel,
  onClose,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  onSelectProduct,
  currentUserUid,
  currentUserName = '',
  currentUserPhone = '',
  productReviews = [],
  onSubmitReview,
  onJoinWaitlist,
  productQuestions = [],
  onAskQuestion,
  onCreateSubscription,
  onSignIn,
}: ProductDetailModalProps) {
  const t = STORE_COPY[lang];
  const [selectedVariantLabel, setSelectedVariantLabel] = useState<string>('');
  const [qty, setQty] = useState(1);
  const [zoom, setZoom] = useState<1 | 1.8 | 2.4>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 50, y: 50 });
  const [shareCopied, setShareCopied] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [submittingRev, setSubmittingRev] = useState(false);
  const [revDone, setRevDone] = useState(false);
  const [waitName, setWaitName] = useState(currentUserName);
  const [waitPhone, setWaitPhone] = useState(currentUserPhone);
  const [joiningWait, setJoiningWait] = useState(false);
  const [waitDone, setWaitDone] = useState(false);
  const [questionDraft, setQuestionDraft] = useState('');
  const [askingQ, setAskingQ] = useState(false);
  const [askedDone, setAskedDone] = useState(false);
  const [subOpen, setSubOpen] = useState(false);
  const [subFreq, setSubFreq] = useState<SubscriptionFrequency>('weekly');
  const [subStartDate, setSubStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [creatingSub, setCreatingSub] = useState(false);
  const [subDone, setSubDone] = useState(false);
  const [pageCfg, setPageCfg] = useState<ProductPageConfig>(() => loadProductPageConfig());
  const imageStageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const syncConfig = () => setPageCfg(loadProductPageConfig());
    const handleStorage = (e: StorageEvent) => {
      if (!e.key || e.key === PRODUCT_PAGE_FIELDS_STORAGE_KEY) syncConfig();
    };
    window.addEventListener(PRODUCT_PAGE_FIELDS_EVENT, syncConfig);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(PRODUCT_PAGE_FIELDS_EVENT, syncConfig);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  useEffect(() => {
    setQty(1);
    setZoom(1);
    setPan({ x: 50, y: 50 });
    setShareCopied(false);
    setJustAdded(false);
    setActiveImgIdx(0);
    setRevDone(false);
    setRevTitle('');
    setRevComment('');
    setWaitDone(false);
    setQuestionDraft('');
    setAskedDone(false);
    if (!waitName && currentUserName) setWaitName(currentUserName);
    if (!waitPhone && currentUserPhone) setWaitPhone(currentUserPhone);
    const defaultVar =
      initialVariantLabel && product?.variants?.some((v) => v.label === initialVariantLabel)
        ? initialVariantLabel
        : product?.variants?.[0]?.label || '';
    setSelectedVariantLabel(defaultVar);
  }, [product?.id, initialVariantLabel]);

  useEffect(() => {
    if (!product) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [product, onClose]);

  const qualifyingOrder = useMemo(() => {
    if (!product || !currentUserUid) return null;
    return (
      orders.find(
        (o) =>
          o.customerId === currentUserUid &&
          o.status !== 'cancelled' &&
          o.status !== 'refunded' &&
          o.items.some((it) => it.productId === product.id),
      ) || null
    );
  }, [orders, product, currentUserUid]);

  const reviews = useMemo(() => {
    if (!product) return [];
    const list: {
      id: string;
      customerName: string;
      rating: number;
      title?: string;
      feedback: string;
      orderNumber: string;
    }[] = [];

    productReviews
      .filter((r) => r.productId === product.id)
      .forEach((r) => {
        list.push({
          id: r.id,
          customerName: r.reviewerName || 'Verified Buyer',
          rating: r.rating,
          title: r.title,
          feedback: r.comment,
          orderNumber: r.orderNumber,
        });
      });

    orders.forEach((o) => {
      if (
        o.status === 'delivered' &&
        typeof o.customerRating === 'number' &&
        o.customerRating >= 1 &&
        o.items.some((it) => it.productId === product.id) &&
        !list.some((x) => x.orderNumber === o.orderNumber)
      ) {
        list.push({
          id: o.id,
          customerName: o.customerName || 'Verified Buyer',
          rating: o.customerRating,
          feedback:
            o.customerFeedback?.trim() || 'Verified order delivered successfully.',
          orderNumber: o.orderNumber,
        });
      }
    });
    return list.slice(0, 12);
  }, [orders, product, productReviews]);

  const averageReviewRating = useMemo(() => {
    if (reviews.length === 0) return null;
    const sum = reviews.reduce((s, r) => s + r.rating, 0);
    return Number((sum / reviews.length).toFixed(1));
  }, [reviews]);

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    return allProducts
      .filter((p) => p.isPublished && p.id !== product.id && p.category === product.category)
      .slice(0, 4);
  }, [allProducts, product]);

  const itemQuestions = useMemo(() => {
    if (!product) return [];
    return productQuestions.filter((q) => q.productId === product.id).slice(0, 15);
  }, [productQuestions, product]);

  if (!product) return null;

  const galleryImages = Array.from(
    new Set(
      [product.imageUrl, ...(Array.isArray(product.galleryUrls) ? product.galleryUrls : [])]
        .map((u) => (u || '').trim())
        .filter(Boolean),
    ),
  );
  const safeImgIdx = activeImgIdx < galleryImages.length ? activeImgIdx : 0;
  const activeImageSrc = galleryImages[safeImgIdx] || product.imageUrl;

  const effectivePriceInfo = getEffectiveUnitPrice(
    product,
    qty,
    selectedVariantLabel || undefined,
  );
  const effectiveUnitPrice = effectivePriceInfo.unitPrice;
  const effectiveMrp = effectivePriceInfo.mrp;
  const rating = averageReviewRating ?? getProductRating(product, productRatings);
  const discountPct =
    effectiveMrp > effectiveUnitPrice
      ? Math.round(((effectiveMrp - effectiveUnitPrice) / effectiveMrp) * 100)
      : 0;
  const maxAllowed = Math.max(1, product.stock);
  const waText = `Namaste ${settings.storeName}, I want to know more about ${product.name}${selectedVariantLabel ? ` (${selectedVariantLabel})` : ''} (SKU: ${product.sku}) priced at ${formatINR(effectiveUnitPrice)}.`;

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (zoom === 1 || !imageStageRef.current) return;
    const rect = imageStageRef.current.getBoundingClientRect();
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    setPan({ x, y });
  };

  const handleToggleZoom = () => {
    setZoom((prev) => {
      if (prev === 1) return 1.8;
      if (prev === 1.8) return 2.4;
      setPan({ x: 50, y: 50 });
      return 1;
    });
  };

  const handleShare = async () => {
    const shareText = `${product.name} — ${formatINR(product.price)} on ${settings.storeName}`;
    const shareUrl = `${window.location.origin}${window.location.pathname}#catalog-product-${product.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: product.name, text: shareText, url: shareUrl });
        return;
      }
      await navigator.clipboard.writeText(`${shareText} (${shareUrl})`);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2200);
    } catch {
      // Ignore user cancel
    }
  };

  const handleAdd = () => {
    if (product.stock <= 0) return;
    onAddToCart(product, qty, selectedVariantLabel || undefined, effectiveUnitPrice);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1800);
  };

  const handleBuy = () => {
    if (product.stock <= 0) return;
    onBuyNow(product, qty, selectedVariantLabel || undefined, effectiveUnitPrice);
  };

  const show = (k: Parameters<typeof isProductFieldEnabled>[1]) =>
    isProductFieldEnabled(pageCfg, k);
  const lbl = (k: Parameters<typeof getProductFieldLabel>[1], fallback: string) =>
    getProductFieldLabel(pageCfg, k, fallback);

  const showHeaderCat = show('headerCategory');
  const showHeaderSku = show('headerSku');
  const showHeaderMerchant = show('headerMerchant') && Boolean(product.merchantName);
  const headerItems: React.ReactNode[] = [];
  if (showHeaderCat) {
    headerItems.push(
      <span key="cat" className="font-semibold text-stone-800">
        {product.category}
      </span>,
    );
  }
  if (showHeaderSku) {
    headerItems.push(
      <span key="sku" className="font-mono">
        {lbl('headerSku', 'SKU')} {product.sku}
      </span>,
    );
  }
  if (showHeaderMerchant) {
    headerItems.push(
      <span key="merch" className="truncate">
        {lbl('headerMerchant', 'Sold by')} {product.merchantName}
      </span>,
    );
  }

  const showProductTitle = show('productTitle');
  const showRating = show('rating');
  const showStockStatus = show('stockStatus');
  const showSellingPrice = show('sellingPrice');
  const showMrpAndDiscount = show('mrpAndDiscount') && effectiveMrp > effectiveUnitPrice;
  const showBulkApplied =
    show('bulkAppliedBadge') && Boolean(effectivePriceInfo.appliedSlabMinQty);
  const showGstNote = show('gstNote');
  const showPriceBlock =
    showSellingPrice || showMrpAndDiscount || showBulkApplied || showGstNote;
  const showCustomBanner =
    pageCfg.customBannerEnabled && pageCfg.customBannerText.trim().length > 0;

  const showSpecCat = show('specCategory');
  const showSpecHsn = show('specHsnCode');
  const showSpecGst = show('specGstRate');
  const showSpecUnit = show('specUnit');
  const showSpecEsin = show('specEsinCode') && Boolean(product.esinCode);
  const hasAnySpecRow =
    showSpecCat || showSpecHsn || showSpecGst || showSpecUnit || showSpecEsin;
  const showSpecsTable = show('specsTable') && hasAnySpecRow;

  const customGstNote = pageCfg.fields.gstNote?.label?.trim() || '';
  const customDescHeading = pageCfg.fields.description?.label?.trim() || '';
  const customSpecsHeading = pageCfg.fields.specsTable?.label?.trim() || '';
  const customZoomHint = pageCfg.fields.zoomControls?.label?.trim() || '';
  const customShareLabel = lbl('shareButton', 'Share');
  const customStockLabel = lbl('stockStatus', 'In Stock');
  const customDiscountJoin = lbl('mrpAndDiscount', 'off · Save');
  const customBulkBadge = lbl('bulkAppliedBadge', t.bulkDiscountApplied);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={showProductTitle ? 'pdp-modal-title' : undefined}
      aria-label={!showProductTitle ? product.name : undefined}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-black/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] bg-white border border-stone-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-stone-200 flex items-center justify-between gap-3 bg-stone-50/80 shrink-0">
          <div className="min-w-0 flex items-center gap-2 text-xs text-stone-500 truncate">
            {headerItems.map((node, idx) => (
              <React.Fragment key={idx}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                {node}
              </React.Fragment>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {show('wishlistButton') && (
              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-pressed={isWishlisted}
                aria-label={isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                className={`inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-colors ${
                  isWishlisted
                    ? 'bg-rose-50 border-rose-200 text-rose-600'
                    : 'bg-white border-stone-200 text-stone-600 hover:text-rose-600 hover:border-rose-200'
                }`}
              >
                <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-rose-500' : ''}`} />
              </button>
            )}
            {show('shareButton') && (
              <button
                type="button"
                onClick={handleShare}
                aria-label={customShareLabel}
                className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors whitespace-nowrap"
              >
                {shareCopied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                    <span className="text-emerald-800">Copied</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{customShareLabel}</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close product details"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-stone-200 bg-white text-stone-600 hover:text-stone-900 hover:bg-stone-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div className="overflow-y-auto flex-1">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-4 sm:p-6">
            {/* Left: Zoomable Product Image Stage */}
            <div className="lg:col-span-6 space-y-2.5">
              <div
                ref={imageStageRef}
                onMouseMove={handlePointerMove}
                onMouseLeave={() => {
                  if (zoom === 1) return;
                  setPan({ x: 50, y: 50 });
                }}
                onClick={show('zoomControls') ? handleToggleZoom : undefined}
                role={show('zoomControls') ? 'button' : undefined}
                tabIndex={show('zoomControls') ? 0 : undefined}
                onKeyDown={
                  show('zoomControls')
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleToggleZoom();
                        }
                      }
                    : undefined
                }
                aria-label={`Product image — click to ${zoom >= 2.4 ? 'reset' : 'zoom in'}`}
                className={`relative aspect-[4/3] bg-stone-100 border border-stone-200 rounded-xl overflow-hidden select-none ${
                  zoom > 1 ? 'cursor-zoom-out' : 'cursor-zoom-in'
                }`}
              >
                <div
                  className="w-full h-full transition-transform duration-200 ease-out"
                  style={{
                    transform: `scale(${zoom})`,
                    transformOrigin: `${pan.x}% ${pan.y}%`,
                  }}
                >
                  <ProductImage
                    src={activeImageSrc}
                    alt={`${product.name}${galleryImages.length > 1 ? ` — view ${safeImgIdx + 1}` : ''}`}
                    category={product.category}
                    className="w-full h-full object-cover"
                  />
                </div>
                {show('galleryThumbnails') && galleryImages.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setZoom(1);
                        setPan({ x: 50, y: 50 });
                        setActiveImgIdx((i) => (i - 1 + galleryImages.length) % galleryImages.length);
                      }}
                      aria-label="Previous product image"
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 border border-stone-200 text-stone-800 shadow-sm flex items-center justify-center hover:bg-white transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setZoom(1);
                        setPan({ x: 50, y: 50 });
                        setActiveImgIdx((i) => (i + 1) % galleryImages.length);
                      }}
                      aria-label="Next product image"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 border border-stone-200 text-stone-800 shadow-sm flex items-center justify-center hover:bg-white transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-full bg-stone-900/75 text-white text-[10px] font-mono tabular-nums">
                      {safeImgIdx + 1} / {galleryImages.length}
                    </span>
                  </>
                )}
              </div>

              {show('galleryThumbnails') && galleryImages.length > 1 && (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {galleryImages.map((imgUrl, idx) => {
                    const isActive = idx === safeImgIdx;
                    return (
                      <button
                        key={`${imgUrl}-${idx}`}
                        type="button"
                        onClick={() => {
                          setZoom(1);
                          setPan({ x: 50, y: 50 });
                          setActiveImgIdx(idx);
                        }}
                        aria-label={`View image ${idx + 1}`}
                        className={`relative w-14 h-14 rounded-lg overflow-hidden border-2 shrink-0 transition-colors bg-stone-100 ${
                          isActive
                            ? 'border-emerald-900'
                            : 'border-stone-200 opacity-75 hover:opacity-100 hover:border-stone-400'
                        }`}
                      >
                        <ProductImage
                          src={imgUrl}
                          alt={`${product.name} thumbnail ${idx + 1}`}
                          category={product.category}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              {show('zoomControls') && (
                <div className="flex items-center justify-between gap-2 text-xs text-stone-500">
                  <span>
                    {customZoomHint ||
                      `Click image to zoom (${zoom.toFixed(1)}×) · Move cursor to inspect`}
                  </span>
                  <div className="inline-flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={zoom <= 1}
                      onClick={() =>
                        setZoom((prev) => (prev === 2.4 ? 1.8 : 1))
                      }
                      aria-label="Zoom out"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={zoom >= 2.4}
                      onClick={() =>
                        setZoom((prev) => (prev === 1 ? 1.8 : 2.4))
                      }
                      aria-label="Zoom in"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    {zoom > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setZoom(1);
                          setPan({ x: 50, y: 50 });
                        }}
                        aria-label="Reset zoom"
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Right: Pricing, Specs & Actions */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                {(showProductTitle || showRating || showStockStatus) && (
                  <div>
                    {showProductTitle && (
                      <h2
                        id="pdp-modal-title"
                        className="text-xl sm:text-2xl font-bold tracking-tight text-stone-900 leading-snug text-balance"
                      >
                        {product.name}
                      </h2>
                    )}
                    {(showRating || showStockStatus) && (
                      <div
                        className={`${showProductTitle ? 'mt-2' : ''} flex flex-wrap items-center gap-2 text-xs text-stone-600 tabular-nums`}
                      >
                        {showRating && (
                          <>
                            <span className="inline-flex items-center gap-1 font-semibold text-stone-900">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                              {rating.toFixed(1)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {reviews.length > 0
                                ? `${reviews.length} verified ${reviews.length === 1 ? 'review' : 'reviews'}`
                                : lbl('rating', 'Top-rated catalogue pick')}
                            </span>
                          </>
                        )}
                        {showRating && showStockStatus && <span aria-hidden="true">·</span>}
                        {showStockStatus && (
                          <span
                            className={
                              product.stock === 0
                                ? 'font-semibold text-rose-700'
                                : product.stock <= 5
                                  ? 'font-semibold text-amber-700'
                                  : 'font-semibold text-emerald-800'
                            }
                          >
                            {product.stock === 0
                              ? 'Out of Stock'
                              : product.stock <= 5
                                ? `Only ${product.stock} left`
                                : `${customStockLabel} (${product.stock} ${product.unit || 'units'})`}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Price Block */}
                {showPriceBlock && (
                  <div className="py-3.5 border-y border-stone-200 flex flex-wrap items-baseline gap-2.5 tabular-nums">
                    {showSellingPrice && (
                      <span className="text-2xl sm:text-3xl font-bold text-stone-900">
                        {formatINR(effectiveUnitPrice)}
                      </span>
                    )}
                    {showMrpAndDiscount && (
                      <>
                        <span className="text-sm text-stone-400 line-through">
                          {formatINR(effectiveMrp)}
                        </span>
                        <span className="text-xs font-semibold text-emerald-800">
                          {discountPct}% {customDiscountJoin}{' '}
                          {formatINR(effectiveMrp - effectiveUnitPrice)}
                        </span>
                      </>
                    )}
                    {showBulkApplied && (
                      <span className="text-[11px] font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                        {customBulkBadge} ({effectivePriceInfo.appliedSlabMinQty}+)
                      </span>
                    )}
                    {showGstNote && (
                      <p className="w-full text-[11px] text-stone-500 mt-0.5">
                        {customGstNote ||
                          `Inclusive of ${product.gstRate}% ${t.gstInclusive} · Instant GST invoice generated at checkout`}
                      </p>
                    )}
                  </div>
                )}

                {/* Optional Custom Info / Offer Banner */}
                {showCustomBanner && (
                  <div className="px-3 py-2 rounded-xl border border-amber-200 bg-amber-50/70 text-xs font-semibold text-amber-950">
                    {pageCfg.customBannerText.trim()}
                  </div>
                )}

                {/* Variant Selector */}
                {show('variants') && Array.isArray(product.variants) && product.variants.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-stone-800">
                      {lbl('variants', t.selectVariant)}:{' '}
                      <span className="font-normal text-stone-500">{selectedVariantLabel}</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {product.variants.map((v) => {
                        const active = v.label === selectedVariantLabel;
                        return (
                          <button
                            key={v.label}
                            type="button"
                            onClick={() => setSelectedVariantLabel(v.label)}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors tabular-nums ${
                              active
                                ? 'bg-emerald-900 text-white border-emerald-900'
                                : 'bg-white text-stone-800 border-stone-300 hover:border-emerald-800'
                            }`}
                          >
                            {v.label} · {formatINR(v.price)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Wholesale Slab Pricing */}
                {show('wholesaleSlabs') &&
                  Array.isArray(product.wholesaleSlabs) &&
                  product.wholesaleSlabs.length > 0 && (
                    <div className="border border-emerald-200/80 bg-emerald-50/40 rounded-xl p-3 space-y-1.5">
                      <p className="text-xs font-semibold text-emerald-950">
                        {lbl('wholesaleSlabs', t.bulkPricingTitle)}
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {[...product.wholesaleSlabs]
                          .sort((a, b) => a.minQty - b.minQty)
                          .map((s) => {
                            const isActive = effectivePriceInfo.appliedSlabMinQty === s.minQty;
                            return (
                              <button
                                key={s.minQty}
                                type="button"
                                onClick={() => setQty(Math.min(maxAllowed, s.minQty))}
                                className={`text-left px-2.5 py-1.5 rounded-lg border text-[11px] transition-colors tabular-nums ${
                                  isActive
                                    ? 'bg-emerald-900 text-white border-emerald-900'
                                    : 'bg-white text-stone-800 border-emerald-200 hover:border-emerald-700'
                                }`}
                              >
                                <p className="font-semibold">
                                  {s.minQty}+ {t.qtyAndAbove}
                                </p>
                                <p className="font-mono font-bold">
                                  {formatINR(s.price)} / {product.unit || t.unitSuffix}
                                </p>
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}

                {/* Description */}
                {show('description') && product.description && (
                  <div className="space-y-1">
                    {customDescHeading && (
                      <p className="text-xs font-semibold text-stone-900">{customDescHeading}</p>
                    )}
                    <p className="text-sm text-stone-700 leading-relaxed">
                      {product.description}
                    </p>
                  </div>
                )}

                {/* Structured Specifications Table */}
                {showSpecsTable && (
                  <div className="space-y-1.5 pt-1">
                    {customSpecsHeading && (
                      <p className="text-xs font-semibold text-stone-900">{customSpecsHeading}</p>
                    )}
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                      {showSpecCat && (
                        <div className="border-b border-stone-100 pb-2">
                          <dt className="text-stone-500">{lbl('specCategory', 'Category')}</dt>
                          <dd className="font-semibold text-stone-900 mt-0.5">{product.category}</dd>
                        </div>
                      )}
                      {showSpecHsn && (
                        <div className="border-b border-stone-100 pb-2">
                          <dt className="text-stone-500">{lbl('specHsnCode', 'HSN Code')}</dt>
                          <dd className="font-mono font-semibold text-stone-900 mt-0.5">
                            {product.hsnCode || '—'}
                          </dd>
                        </div>
                      )}
                      {showSpecGst && (
                        <div className="border-b border-stone-100 pb-2">
                          <dt className="text-stone-500">{lbl('specGstRate', 'GST Rate')}</dt>
                          <dd className="font-mono font-semibold text-stone-900 mt-0.5 tabular-nums">
                            {product.gstRate}%
                          </dd>
                        </div>
                      )}
                      {showSpecUnit && (
                        <div className="border-b border-stone-100 pb-2">
                          <dt className="text-stone-500">{lbl('specUnit', 'Packaging Unit')}</dt>
                          <dd className="font-semibold text-stone-900 mt-0.5">
                            {product.unit || '1 Unit'}
                          </dd>
                        </div>
                      )}
                      {showSpecEsin && (
                        <div className="border-b border-stone-100 pb-2 col-span-2">
                          <dt className="text-stone-500">
                            {lbl('specEsinCode', 'Product Code (ESIN)')}
                          </dt>
                          <dd className="font-mono font-semibold text-stone-900 mt-0.5">
                            {product.esinCode}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>
                )}
              </div>

              {/* Quantity & Purchase Actions */}
              <div className="space-y-3 pt-2">
                {(show('qtySelector') || show('addToBagButton')) && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    {show('qtySelector') && (
                      <div className="inline-flex items-center justify-between border border-stone-200 rounded-xl bg-stone-50 px-1.5 h-11 shrink-0">
                        <button
                          type="button"
                          disabled={qty <= 1}
                          onClick={() => setQty((q) => Math.max(1, q - 1))}
                          aria-label="Decrease quantity"
                          className="w-8 h-8 flex items-center justify-center rounded-lg text-stone-700 hover:bg-white disabled:opacity-40"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-9 text-center text-sm font-semibold text-stone-900 tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          disabled={product.stock <= 0 || qty >= maxAllowed}
                          onClick={() => setQty((q) => Math.min(maxAllowed, q + 1))}
                          aria-label="Increase quantity"
                          className="w-8 h-8 flex items-center justify-center rounded-lg text-stone-700 hover:bg-white disabled:opacity-40"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {show('addToBagButton') && (
                      <button
                        type="button"
                        disabled={product.stock <= 0}
                        onClick={handleAdd}
                        className="flex-1 h-11 inline-flex items-center justify-center gap-2 px-4 border border-stone-300 bg-white text-stone-900 text-sm font-semibold rounded-xl hover:bg-stone-100 disabled:opacity-40 transition-colors whitespace-nowrap"
                      >
                        {justAdded ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-700" />
                            <span>
                              {t.added} ({cartQty})
                            </span>
                          </>
                        ) : (
                          <>
                            <ShoppingBag className="w-4 h-4" />
                            <span>
                              {product.stock <= 0
                                ? t.outOfStock
                                : lbl('addToBagButton', t.addToBag)}
                            </span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                )}

                {show('buyNowButton') && (
                  <button
                    type="button"
                    disabled={product.stock <= 0}
                    onClick={handleBuy}
                    className="w-full h-11 inline-flex items-center justify-center gap-2 px-5 bg-emerald-900 text-white text-sm font-semibold rounded-xl hover:bg-emerald-950 disabled:opacity-40 transition-colors whitespace-nowrap"
                  >
                    <Zap className="w-4 h-4" />
                    <span>
                      {product.stock <= 0
                        ? t.outOfStock
                        : `${lbl('buyNowButton', t.buyNow)} · ${formatINR(effectiveUnitPrice * qty)}`}
                    </span>
                  </button>
                )}

                {show('whatsappButton') && (
                  <a
                    href={buildWhatsAppLink(settings.whatsappNumber, waText)}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full h-10 inline-flex items-center justify-center gap-2 px-4 border border-stone-300 text-stone-800 text-xs font-semibold rounded-xl hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-950 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-700" />
                    {lbl('whatsappButton', t.askWhatsApp)}
                  </a>
                )}

                {show('restockWaitlist') && product.stock <= 0 && (
                  <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/60 space-y-2 text-xs">
                    <p className="font-semibold text-amber-950 flex items-center gap-1.5">
                      <BellRing className="w-3.5 h-3.5 text-amber-700" />
                      {lbl('restockWaitlist', 'Notify Me When Back in Stock')}
                    </p>
                    {waitDone ? (
                      <p className="text-emerald-900 font-medium flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5" />
                        You&apos;re on the waitlist! We&apos;ll send a WhatsApp alert when restocked.
                      </p>
                    ) : !currentUserUid ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-stone-600">Sign in to receive a WhatsApp restock alert.</span>
                        {onSignIn && (
                          <button
                            type="button"
                            onClick={onSignIn}
                            className="px-3 py-1.5 bg-amber-700 text-white font-semibold rounded-lg hover:bg-amber-800 whitespace-nowrap"
                          >
                            Sign In
                          </button>
                        )}
                      </div>
                    ) : onJoinWaitlist ? (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!waitName.trim() || waitPhone.trim().length < 10) return;
                          setJoiningWait(true);
                          try {
                            const ok = await onJoinWaitlist({
                              product,
                              customerName: waitName.trim(),
                              customerPhone: waitPhone.trim(),
                            });
                            if (ok) setWaitDone(true);
                          } finally {
                            setJoiningWait(false);
                          }
                        }}
                        className="flex flex-col sm:flex-row gap-2"
                      >
                        <input
                          required
                          value={waitName}
                          onChange={(e) => setWaitName(e.target.value)}
                          placeholder="Your name"
                          className="flex-1 px-2.5 py-1.5 border border-amber-300 rounded-lg bg-white"
                        />
                        <input
                          required
                          value={waitPhone}
                          onChange={(e) => setWaitPhone(e.target.value)}
                          placeholder="WhatsApp number"
                          className="flex-1 px-2.5 py-1.5 border border-amber-300 rounded-lg bg-white font-mono"
                        />
                        <button
                          type="submit"
                          disabled={joiningWait}
                          className="px-3 py-1.5 bg-amber-700 text-white font-semibold rounded-lg hover:bg-amber-800 disabled:opacity-50 whitespace-nowrap"
                        >
                          {joiningWait ? 'Saving...' : 'Notify Me'}
                        </button>
                      </form>
                    ) : null}
                  </div>
                )}

                {/* Subscribe & Repeat Delivery */}
                {show('subscription') && onCreateSubscription && product.stock > 0 && (
                  <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-950">
                        <CalendarClock className="w-3.5 h-3.5 text-emerald-800" />
                        {lbl('subscription', 'Subscribe & Repeat Delivery')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentUserUid && onSignIn) {
                            onSignIn();
                            return;
                          }
                          setSubOpen((v) => !v);
                          setSubDone(false);
                        }}
                        className="text-[11px] font-semibold text-emerald-900 underline whitespace-nowrap"
                      >
                        {subOpen ? 'Close' : 'Set Schedule'}
                      </button>
                    </div>
                    {subDone && (
                      <p className="text-emerald-800 font-semibold flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        Subscription started! Manage it anytime in Track Order.
                      </p>
                    )}
                    {subOpen && !subDone && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          setCreatingSub(true);
                          try {
                            const ok = await onCreateSubscription({
                              product,
                              variantLabel: selectedVariantLabel || undefined,
                              unitPrice: effectiveUnitPrice,
                              qty,
                              frequency: subFreq,
                              startDate: subStartDate,
                            });
                            if (ok) {
                              setSubDone(true);
                              setSubOpen(false);
                            }
                          } finally {
                            setCreatingSub(false);
                          }
                        }}
                        className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1"
                      >
                        <select
                          value={subFreq}
                          onChange={(e) => setSubFreq(e.target.value as SubscriptionFrequency)}
                          aria-label="Delivery frequency"
                          className="px-2.5 py-1.5 border border-stone-200 rounded-lg bg-white text-stone-800"
                        >
                          {(Object.keys(SUBSCRIPTION_FREQUENCY_LABELS) as SubscriptionFrequency[]).map((f) => (
                            <option key={f} value={f}>
                              {SUBSCRIPTION_FREQUENCY_LABELS[f]}
                            </option>
                          ))}
                        </select>
                        <input
                          type="date"
                          required
                          value={subStartDate}
                          min={new Date().toISOString().slice(0, 10)}
                          onChange={(e) => setSubStartDate(e.target.value)}
                          aria-label="First delivery date"
                          className="px-2.5 py-1.5 border border-stone-200 rounded-lg bg-white text-stone-800"
                        />
                        <button
                          type="submit"
                          disabled={creatingSub}
                          className="px-3 py-1.5 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
                        >
                          {creatingSub ? 'Starting...' : `Subscribe (${qty} qty)`}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Customer Reviews Section */}
          {show('reviews') && (
            <div className="px-4 sm:px-6 py-5 border-t border-stone-200 bg-stone-50/50">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-sm font-bold text-stone-900">
                  {lbl('reviews', 'Customer Reviews')}
                </h3>
                <span className="text-xs text-stone-600 tabular-nums inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  {rating.toFixed(1)} average rating
                </span>
              </div>

            {qualifyingOrder && onSubmitReview && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (revComment.trim().length < 2) return;
                  setSubmittingRev(true);
                  try {
                    const ok = await onSubmitReview({
                      productId: product.id,
                      orderId: qualifyingOrder.id,
                      orderNumber: qualifyingOrder.orderNumber,
                      rating: revRating,
                      title: revTitle.trim(),
                      comment: revComment.trim(),
                    });
                    if (ok) {
                      setRevDone(true);
                      setRevTitle('');
                      setRevComment('');
                    }
                  } finally {
                    setSubmittingRev(false);
                  }
                }}
                className="mb-4 bg-white border border-emerald-200 rounded-xl p-4 space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-emerald-950">
                    Write a Verified Review{' '}
                    <span className="font-mono font-normal text-stone-500">
                      (Order {qualifyingOrder.orderNumber})
                    </span>
                  </p>
                  <div className="inline-flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRevRating(star)}
                        aria-label={`Rate ${star} stars`}
                        className="p-0.5"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            star <= revRating
                              ? 'fill-amber-400 text-amber-500'
                              : 'text-stone-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    value={revTitle}
                    onChange={(e) => setRevTitle(e.target.value)}
                    placeholder="Short headline (optional)"
                    className="px-2.5 py-1.5 border border-stone-200 rounded-lg"
                  />
                  <input
                    required
                    value={revComment}
                    onChange={(e) => setRevComment(e.target.value)}
                    placeholder="Share how you liked this product..."
                    className="sm:col-span-2 px-2.5 py-1.5 border border-stone-200 rounded-lg"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  {revDone ? (
                    <span className="text-emerald-800 font-medium inline-flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      Thank you! Your verified review is published.
                    </span>
                  ) : (
                    <span className="text-stone-500">Only buyers who ordered this item can review it.</span>
                  )}
                  <button
                    type="submit"
                    disabled={submittingRev}
                    className="px-3.5 py-1.5 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
                  >
                    {submittingRev ? 'Posting...' : 'Post Review'}
                  </button>
                </div>
              </form>
            )}

            {reviews.length === 0 ? (
              <p className="text-xs text-stone-500">
                No written reviews yet for this item. Buyers who purchase this product can post a verified review here.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="bg-white border border-stone-200 rounded-xl p-3.5 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-stone-900 truncate">
                        {rev.customerName}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-stone-800 font-semibold tabular-nums shrink-0">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                        {rev.rating.toFixed(1)}
                      </span>
                    </div>
                    {rev.title && (
                      <p className="font-semibold text-stone-800">{rev.title}</p>
                    )}
                    <p className="text-stone-600 leading-relaxed">{rev.feedback}</p>
                    <p className="text-[11px] text-emerald-800 font-mono">
                      Verified Purchase · {rev.orderNumber}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
          )}

          {/* Product Q&A Section */}
          {show('qa') && (
          <div className="px-4 sm:px-6 py-5 border-t border-stone-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                <MessageSquareText className="w-4 h-4 text-emerald-800" />
                {lbl('qa', 'Questions & Answers')}
              </h3>
              <span className="text-xs text-stone-500 tabular-nums">
                {itemQuestions.length} {itemQuestions.length === 1 ? 'question' : 'questions'}
              </span>
            </div>

            {onAskQuestion && (
              <div className="bg-stone-50 border border-stone-200 rounded-xl p-3 text-xs">
                {!currentUserUid ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-stone-600">
                      Have a question about size, warranty, or bulk rates? Sign in to ask the seller.
                    </span>
                    {onSignIn && (
                      <button
                        type="button"
                        onClick={onSignIn}
                        className="px-3 py-1.5 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
                      >
                        Sign In to Ask
                      </button>
                    )}
                  </div>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const clean = questionDraft.trim();
                      if (clean.length < 4) return;
                      setAskingQ(true);
                      try {
                        const ok = await onAskQuestion({ product, question: clean });
                        if (ok) {
                          setQuestionDraft('');
                          setAskedDone(true);
                        }
                      } finally {
                        setAskingQ(false);
                      }
                    }}
                    className="flex flex-col sm:flex-row gap-2"
                  >
                    <input
                      required
                      minLength={4}
                      value={questionDraft}
                      onChange={(e) => {
                        setQuestionDraft(e.target.value);
                        if (askedDone) setAskedDone(false);
                      }}
                      placeholder="Ask the seller about this product..."
                      className="flex-1 px-3 py-2 border border-stone-300 rounded-lg bg-white text-stone-900"
                    />
                    <button
                      type="submit"
                      disabled={askingQ || questionDraft.trim().length < 4}
                      className="px-3.5 py-2 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
                    >
                      {askingQ ? 'Sending...' : 'Ask Question'}
                    </button>
                  </form>
                )}
                {askedDone && (
                  <p className="mt-2 text-emerald-800 font-medium inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    Your question has been sent to the seller.
                  </p>
                )}
              </div>
            )}

            {itemQuestions.length === 0 ? (
              <p className="text-xs text-stone-500">
                No questions yet. Be the first to ask about this product.
              </p>
            ) : (
              <div className="space-y-2.5">
                {itemQuestions.map((q) => (
                  <div
                    key={q.id}
                    className="border border-stone-200 rounded-xl p-3 text-xs space-y-1.5 bg-white"
                  >
                    <p className="text-stone-900">
                      <span className="font-bold text-stone-700 mr-1">Q:</span>
                      {q.question}
                    </p>
                    {q.answer ? (
                      <p className="text-emerald-950 bg-emerald-50/70 border border-emerald-100 rounded-lg px-2.5 py-1.5">
                        <span className="font-bold text-emerald-900 mr-1">A:</span>
                        {q.answer}
                        <span className="text-[11px] text-emerald-800/80 ml-1.5">
                          — {q.answeredByName || settings.storeName}
                        </span>
                      </p>
                    ) : (
                      <p className="text-[11px] text-stone-500 italic">
                        Waiting for seller reply · Asked by {q.askerName || 'Buyer'}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          )}

          {/* Related Products in Same Category */}
          {show('relatedProducts') && relatedProducts.length > 0 && (
            <div className="px-4 sm:px-6 py-5 border-t border-stone-200">
              <h3 className="text-sm font-bold text-stone-900 mb-3">
                {lbl('relatedProducts', 'More in')} {product.category}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {relatedProducts.map((rel) => (
                  <div
                    key={rel.id}
                    className="group bg-white border border-stone-200 rounded-xl overflow-hidden flex flex-col justify-between hover:border-emerald-800/60 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProduct(rel)}
                      className="text-left block w-full"
                    >
                      <div className="aspect-[4/3] bg-stone-100 overflow-hidden">
                        <ProductImage
                          src={rel.imageUrl}
                          alt={rel.name}
                          category={rel.category}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                        />
                      </div>
                      <div className="p-2.5 pb-1.5">
                        <p className="text-xs font-semibold text-stone-900 line-clamp-1">
                          {rel.name}
                        </p>
                        <p className="text-xs font-bold text-emerald-900 tabular-nums mt-0.5">
                          {formatINR(rel.price)}
                        </p>
                      </div>
                    </button>
                    <div className="px-2.5 pb-2.5 pt-1">
                      <button
                        type="button"
                        disabled={rel.stock <= 0}
                        onClick={() => onBuyNow(rel, 1)}
                        className="w-full py-1.5 px-2 bg-emerald-900 text-white text-[11px] font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-40 transition-colors whitespace-nowrap"
                      >
                        {rel.stock <= 0 ? 'Out of Stock' : 'Buy Now'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
