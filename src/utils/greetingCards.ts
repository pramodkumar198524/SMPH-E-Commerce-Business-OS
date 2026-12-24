import {
  Coupon,
  GreetingCardItem,
  GreetingCardKind,
  GreetingCardTheme,
  GreetingCardTone,
  GreetingSliderConfig,
  GreetingSliderPosition,
  GreetingSliderSizePreset,
  Product,
  PublicStoreSettings,
  ServiceOffering,
  StoreStatusMode,
} from '../types/commerce';
import { formatINR } from './commerceCore';

export interface GreetingThemeSpec {
  id: GreetingCardTheme;
  label: string;
  labelHi: string;
  gradientClass: string;
  bannerClass: string;
  badgeClass: string;
  buttonClass: string;
  accentTextClass: string;
  canvasBgStart: string;
  canvasBgEnd: string;
  canvasAccent: string;
  canvasAccentText: string;
  canvasText: string;
  canvasSubtext: string;
  swatchHex: string;
}

export const GREETING_THEMES: Record<GreetingCardTheme, GreetingThemeSpec> = {
  emerald: {
    id: 'emerald',
    label: 'Emerald',
    labelHi: 'हरा (Emerald)',
    gradientClass: 'from-emerald-950 via-emerald-900 to-teal-800',
    bannerClass: 'bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-800 text-white',
    badgeClass: 'bg-emerald-300 text-emerald-950',
    buttonClass: 'bg-white text-emerald-950 hover:bg-emerald-50',
    accentTextClass: 'text-emerald-200',
    canvasBgStart: '#022c22',
    canvasBgEnd: '#115e59',
    canvasAccent: '#6ee7b7',
    canvasAccentText: '#022c22',
    canvasText: '#ffffff',
    canvasSubtext: '#d1fae5',
    swatchHex: '#065f46',
  },
  amber: {
    id: 'amber',
    label: 'Gold Amber',
    labelHi: 'गोल्डन (Amber)',
    gradientClass: 'from-amber-950 via-amber-800 to-orange-700',
    bannerClass: 'bg-gradient-to-r from-amber-900 via-amber-800 to-orange-700 text-white',
    badgeClass: 'bg-amber-200 text-amber-950',
    buttonClass: 'bg-white text-amber-950 hover:bg-amber-50',
    accentTextClass: 'text-amber-100',
    canvasBgStart: '#451a03',
    canvasBgEnd: '#c2410c',
    canvasAccent: '#fde68a',
    canvasAccentText: '#451a03',
    canvasText: '#ffffff',
    canvasSubtext: '#fef3c7',
    swatchHex: '#b45309',
  },
  rose: {
    id: 'rose',
    label: 'Rose Sale',
    labelHi: 'रोज़ सेल (Rose)',
    gradientClass: 'from-rose-950 via-rose-800 to-pink-700',
    bannerClass: 'bg-gradient-to-r from-rose-900 via-rose-800 to-pink-700 text-white',
    badgeClass: 'bg-yellow-300 text-rose-950',
    buttonClass: 'bg-white text-rose-950 hover:bg-rose-50',
    accentTextClass: 'text-rose-100',
    canvasBgStart: '#4c0519',
    canvasBgEnd: '#be185d',
    canvasAccent: '#fde047',
    canvasAccentText: '#4c0519',
    canvasText: '#ffffff',
    canvasSubtext: '#ffe4e6',
    swatchHex: '#be123c',
  },
  royal: {
    id: 'royal',
    label: 'Royal Indigo',
    labelHi: 'रॉयल नीला (Royal)',
    gradientClass: 'from-slate-950 via-indigo-950 to-blue-900',
    bannerClass: 'bg-gradient-to-r from-slate-950 via-indigo-950 to-blue-900 text-white',
    badgeClass: 'bg-sky-300 text-slate-950',
    buttonClass: 'bg-white text-indigo-950 hover:bg-sky-50',
    accentTextClass: 'text-sky-200',
    canvasBgStart: '#0f172a',
    canvasBgEnd: '#1e3a8a',
    canvasAccent: '#7dd3fc',
    canvasAccentText: '#0f172a',
    canvasText: '#ffffff',
    canvasSubtext: '#e0f2fe',
    swatchHex: '#3730a3',
  },
  midnight: {
    id: 'midnight',
    label: 'Midnight Slate',
    labelHi: 'डार्क (Midnight)',
    gradientClass: 'from-stone-950 via-zinc-900 to-stone-800',
    bannerClass: 'bg-gradient-to-r from-stone-950 via-zinc-900 to-stone-800 text-white',
    badgeClass: 'bg-emerald-400 text-stone-950',
    buttonClass: 'bg-white text-stone-950 hover:bg-stone-100',
    accentTextClass: 'text-stone-300',
    canvasBgStart: '#0c0a09',
    canvasBgEnd: '#27272a',
    canvasAccent: '#34d399',
    canvasAccentText: '#0c0a09',
    canvasText: '#ffffff',
    canvasSubtext: '#d6d3d1',
    swatchHex: '#1c1917',
  },
  festival: {
    id: 'festival',
    label: 'Festival Glow',
    labelHi: 'फेस्टिवल (Festival)',
    gradientClass: 'from-purple-950 via-fuchsia-900 to-amber-700',
    bannerClass: 'bg-gradient-to-r from-purple-950 via-fuchsia-900 to-amber-700 text-white',
    badgeClass: 'bg-amber-300 text-purple-950',
    buttonClass: 'bg-amber-300 text-purple-950 hover:bg-amber-200',
    accentTextClass: 'text-amber-100',
    canvasBgStart: '#3b0764',
    canvasBgEnd: '#b45309',
    canvasAccent: '#fcd34d',
    canvasAccentText: '#3b0764',
    canvasText: '#ffffff',
    canvasSubtext: '#fae8ff',
    swatchHex: '#86198f',
  },
};

export interface GreetingKindMeta {
  id: GreetingCardKind;
  label: string;
  labelHi: string;
  shortLabel: string;
  shortLabelHi: string;
  defaultTheme: GreetingCardTheme;
  defaultPlacement: 'top_strip' | 'hero_card';
}

export const GREETING_KINDS: GreetingKindMeta[] = [
  {
    id: 'product',
    label: 'Product Card',
    labelHi: 'प्रोडक्ट कार्ड',
    shortLabel: 'Product',
    shortLabelHi: 'प्रोडक्ट',
    defaultTheme: 'emerald',
    defaultPlacement: 'hero_card',
  },
  {
    id: 'service',
    label: 'Service Card',
    labelHi: 'सर्विस कार्ड',
    shortLabel: 'Service',
    shortLabelHi: 'सर्विस',
    defaultTheme: 'royal',
    defaultPlacement: 'hero_card',
  },
  {
    id: 'offer',
    label: 'Special Offer',
    labelHi: 'ऑफर कार्ड',
    shortLabel: 'Offer',
    shortLabelHi: 'ऑफर',
    defaultTheme: 'festival',
    defaultPlacement: 'top_strip',
  },
  {
    id: 'coupon',
    label: 'Coupon Code',
    labelHi: 'कूपन कोड',
    shortLabel: 'Coupon',
    shortLabelHi: 'कूपन',
    defaultTheme: 'amber',
    defaultPlacement: 'top_strip',
  },
  {
    id: 'flash_sale',
    label: 'Flash Sale',
    labelHi: 'फ्लैश सेल',
    shortLabel: 'Flash Sale',
    shortLabelHi: 'फ्लैश सेल',
    defaultTheme: 'rose',
    defaultPlacement: 'top_strip',
  },
  {
    id: 'store_product',
    label: 'Store Product Showcase',
    labelHi: 'स्टोर प्रोडक्ट शोकेस',
    shortLabel: 'Store Products',
    shortLabelHi: 'स्टोर प्रोडक्ट',
    defaultTheme: 'midnight',
    defaultPlacement: 'hero_card',
  },
  {
    id: 'store_status',
    label: 'Store Open / Closed',
    labelHi: 'स्टोर चालू / बंद',
    shortLabel: 'Open / Closed',
    shortLabelHi: 'चालू / बंद',
    defaultTheme: 'emerald',
    defaultPlacement: 'top_strip',
  },
];

export function getGreetingKindMeta(kind: GreetingCardKind): GreetingKindMeta {
  return GREETING_KINDS.find((k) => k.id === kind) || GREETING_KINDS[0];
}

export const DEFAULT_GREETING_SLIDER_CONFIG: GreetingSliderConfig = {
  enabled: true,
  displayMode: 'slider',
  autoPlay: true,
  autoPlayIntervalSec: 4,
  pauseOnHover: true,
  showArrows: true,
  showDots: true,
  position: 'above_header',
  desktopVisibleCount: 3,
  mobileVisibleCount: 1,
  autoResize: true,
  sizePreset: 'auto',
  imageFit: 'contain',
  orderedCardIds: [],
};

export const GREETING_SLIDER_POSITIONS: Array<{
  id: GreetingSliderPosition;
  labelEn: string;
  labelHi: string;
  descEn: string;
  descHi: string;
}> = [
  {
    id: 'above_header',
    labelEn: 'Top of Page (Above Header)',
    labelHi: 'सबसे ऊपर (हेडर से पहले)',
    descEn: 'First thing visitors see at the very top',
    descHi: 'वेबसाइट खुलते ही सबसे ऊपर दिखेगा',
  },
  {
    id: 'below_header',
    labelEn: 'Below Navbar Header',
    labelHi: 'हेडर के ठीक नीचे',
    descEn: 'Right under logo & menu, above search',
    descHi: 'लोगो व मेनू के नीचे, सर्च बार से ऊपर',
  },
  {
    id: 'below_search',
    labelEn: 'Below Search Bar',
    labelHi: 'सर्च बार के नीचे',
    descEn: 'Directly under search bar, before hero',
    descHi: 'सर्च बार के ठीक नीचे, हीरो बैनर से ऊपर',
  },
  {
    id: 'below_hero',
    labelEn: 'Below Hero Banner',
    labelHi: 'हीरो बैनर के नीचे',
    descEn: 'High-impact slot right above products',
    descHi: 'हीरो बैनर के नीचे और प्रोडक्ट्स से ऊपर',
  },
  {
    id: 'after_products',
    labelEn: 'Below Products Grid',
    labelHi: 'प्रोडक्ट लिस्ट के नीचे',
    descEn: 'Great for coupons, services & status',
    descHi: 'सभी प्रोडक्ट्स के बाद नीचे दिखाने के लिए',
  },
  {
    id: 'before_footer',
    labelEn: 'Above Footer (All Pages)',
    labelHi: 'फ़ूटर से ठीक ऊपर (सभी पेज)',
    descEn: 'Visible at bottom of shop, services & track',
    descHi: 'शॉप, सर्विस और ट्रैक हर पेज के नीचे दिखेगा',
  },
];

export const GREETING_SLIDER_SIZE_PRESETS: Array<{
  id: GreetingSliderSizePreset;
  labelEn: string;
  labelHi: string;
  minHeightDesktop: number;
  minHeightMobile: number;
}> = [
  { id: 'auto', labelEn: 'Auto Fit', labelHi: 'ऑटो री-साइज़', minHeightDesktop: 120, minHeightMobile: 108 },
  { id: 'compact', labelEn: 'Compact', labelHi: 'छोटा (Compact)', minHeightDesktop: 96, minHeightMobile: 88 },
  { id: 'standard', labelEn: 'Standard', labelHi: 'स्टैंडर्ड', minHeightDesktop: 148, minHeightMobile: 128 },
  { id: 'tall', labelEn: 'Large Banner', labelHi: 'बड़ा बैनर', minHeightDesktop: 196, minHeightMobile: 162 },
];

const VALID_POSITIONS = new Set<GreetingSliderPosition>([
  'above_header',
  'below_header',
  'below_search',
  'below_hero',
  'after_products',
  'before_footer',
]);

const VALID_SIZE_PRESETS = new Set<GreetingSliderSizePreset>([
  'auto',
  'compact',
  'standard',
  'tall',
]);

export function normalizeGreetingSliderConfig(
  raw?: Partial<GreetingSliderConfig> | null,
): GreetingSliderConfig {
  const def = DEFAULT_GREETING_SLIDER_CONFIG;
  if (!raw || typeof raw !== 'object') {
    return { ...def, orderedCardIds: [] };
  }
  const position: GreetingSliderPosition =
    typeof raw.position === 'string' && VALID_POSITIONS.has(raw.position as GreetingSliderPosition)
      ? (raw.position as GreetingSliderPosition)
      : def.position;
  const sizePreset: GreetingSliderSizePreset =
    typeof raw.sizePreset === 'string' && VALID_SIZE_PRESETS.has(raw.sizePreset as GreetingSliderSizePreset)
      ? (raw.sizePreset as GreetingSliderSizePreset)
      : def.sizePreset;
  const intervalRaw = Number(raw.autoPlayIntervalSec);
  const autoPlayIntervalSec = Number.isFinite(intervalRaw)
    ? Math.min(15, Math.max(2, Math.round(intervalRaw)))
    : def.autoPlayIntervalSec;
  const desktopRaw = Number(raw.desktopVisibleCount);
  const desktopVisibleCount = Number.isFinite(desktopRaw)
    ? Math.min(4, Math.max(1, Math.round(desktopRaw)))
    : def.desktopVisibleCount;
  const mobileRaw = Number(raw.mobileVisibleCount);
  const mobileVisibleCount = Number.isFinite(mobileRaw)
    ? Math.min(2, Math.max(1, Math.round(mobileRaw)))
    : def.mobileVisibleCount;
  const orderedCardIds = Array.isArray(raw.orderedCardIds)
    ? Array.from(
        new Set(
          raw.orderedCardIds
            .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
            .map((id) => id.trim().slice(0, 64)),
        ),
      ).slice(0, 40)
    : [];

  return {
    enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : def.enabled,
    displayMode: raw.displayMode === 'grid' ? 'grid' : 'slider',
    autoPlay: raw.autoPlay !== undefined ? Boolean(raw.autoPlay) : def.autoPlay,
    autoPlayIntervalSec,
    pauseOnHover: raw.pauseOnHover !== undefined ? Boolean(raw.pauseOnHover) : def.pauseOnHover,
    showArrows: raw.showArrows !== undefined ? Boolean(raw.showArrows) : def.showArrows,
    showDots: raw.showDots !== undefined ? Boolean(raw.showDots) : def.showDots,
    position,
    desktopVisibleCount,
    mobileVisibleCount,
    autoResize: raw.autoResize !== undefined ? Boolean(raw.autoResize) : def.autoResize,
    sizePreset,
    imageFit: raw.imageFit === 'cover' ? 'cover' : 'contain',
    orderedCardIds,
  };
}

export function orderGreetingCards<T extends { id: string }>(
  cards: T[],
  orderedCardIds?: string[],
): T[] {
  if (!orderedCardIds || orderedCardIds.length === 0) return cards;
  const rank = new Map<string, number>();
  orderedCardIds.forEach((id, idx) => rank.set(id, idx));
  return [...cards].sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id)! : 9999;
    const rb = rank.has(b.id) ? rank.get(b.id)! : 9999;
    return ra - rb;
  });
}

export function sanitizeGreetingUrl(raw?: string): string {
  const value = (raw || '').trim();
  if (!value) return '';
  if (value.startsWith('/uploads/') || value.startsWith('/api/')) {
    return value.slice(0, 500);
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

export function getStorePublicBaseUrl(settings: PublicStoreSettings): string {
  const dom = (settings.customDomain || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  if (dom) return `https://${dom}`;
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
  return '';
}

/**
 * Resolves the exact redirect destination when a customer clicks a greeting
 * image/card: explicit custom URL, linked product page, linked service tab,
 * or the main storefront.
 */
export function resolveGreetingTargetUrl(
  card: Pick<GreetingCardItem, 'id' | 'kind' | 'ctaUrl' | 'refId'>,
  settings: PublicStoreSettings,
  originOverride?: string,
): string {
  const explicit = sanitizeGreetingUrl(card.ctaUrl);
  if (explicit) {
    if (explicit.startsWith('/')) {
      const base = originOverride || getStorePublicBaseUrl(settings);
      return base ? `${base.replace(/\/+$/, '')}${explicit}` : explicit;
    }
    return explicit;
  }
  const base = (originOverride || getStorePublicBaseUrl(settings)).replace(/\/+$/, '');
  if (!base) return '';
  if (card.kind === 'product' && card.refId) {
    return `${base}/?product=${encodeURIComponent(card.refId)}`;
  }
  if (card.kind === 'service' && card.refId) {
    return `${base}/?service=${encodeURIComponent(card.refId)}`;
  }
  if (card.id && card.id !== 'preview_draft') {
    return `${base}/?greeting=${encodeURIComponent(card.id)}`;
  }
  return base;
}

/**
 * Builds the shareable server-side Open Graph link for WhatsApp so the
 * recipient sees a clickable image preview card that redirects directly to the
 * product or website on tap.
 */
export function buildGreetingShareUrl(
  card: Pick<GreetingCardItem, 'id' | 'kind' | 'ctaUrl' | 'refId'>,
  settings: PublicStoreSettings,
): string {
  const appOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(/\/+$/, '')
      : '';
  const isSaved = Boolean(card.id && card.id !== 'preview_draft');
  if (isSaved && appOrigin) {
    return `${appOrigin}/share/greeting/${encodeURIComponent(card.id)}`;
  }
  return resolveGreetingTargetUrl(card, settings, appOrigin || undefined);
}

export function sanitizeGreetingCardPayload(
  card: Partial<GreetingCardItem> & { id: string; kind: GreetingCardKind },
): Omit<GreetingCardItem, 'createdAtIso' | 'updatedAtIso'> & {
  createdAtIso: string;
  updatedAtIso: string;
} {
  const nowIso = new Date().toISOString();
  const safeTheme: GreetingCardTheme =
    card.theme && card.theme in GREETING_THEMES ? card.theme : getGreetingKindMeta(card.kind).defaultTheme;
  const safeTone: GreetingCardTone =
    card.tone === 'friendly' || card.tone === 'festive' || card.tone === 'urgent' || card.tone === 'premium'
      ? card.tone
      : 'friendly';
  const safeLang: 'en' | 'hi' = card.language === 'hi' ? 'hi' : 'en';
  const safePlacement: 'top_strip' | 'hero_card' =
    card.placement === 'top_strip' || card.placement === 'hero_card'
      ? card.placement
      : getGreetingKindMeta(card.kind).defaultPlacement;
  const safeStoreStatus: StoreStatusMode = card.storeStatus === 'closed' ? 'closed' : 'open';

  const cleanCtaUrl = sanitizeGreetingUrl(card.ctaUrl);
  const cleanImageUrl = sanitizeGreetingUrl(card.imageUrl);
  const cleanCoupon = (card.couponCode || '').trim().toUpperCase().slice(0, 30);
  const cleanRefId = (card.refId || '').trim().slice(0, 100);
  const cleanRefName = (card.refName || '').trim().slice(0, 120);
  const cleanHours = (card.storeHoursText || '').trim().slice(0, 100);

  return {
    id: card.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64),
    kind: card.kind,
    title: (card.title || 'Special Update').trim().slice(0, 100),
    subtitle: (card.subtitle || '').trim().slice(0, 180),
    badgeText: (card.badgeText || '').trim().slice(0, 36),
    highlightText: (card.highlightText || '').trim().slice(0, 60),
    messageText: (card.messageText || '').trim().slice(0, 600),
    ctaText: (card.ctaText || (safeLang === 'hi' ? 'अभी देखें' : 'Shop Now')).trim().slice(0, 36),
    ...(cleanCtaUrl ? { ctaUrl: cleanCtaUrl } : {}),
    ...(cleanImageUrl ? { imageUrl: cleanImageUrl } : {}),
    ...(cleanCoupon ? { couponCode: cleanCoupon } : {}),
    ...(cleanRefId ? { refId: cleanRefId } : {}),
    ...(cleanRefName ? { refName: cleanRefName } : {}),
    ...(card.kind === 'store_status' ? { storeStatus: safeStoreStatus } : {}),
    ...(cleanHours ? { storeHoursText: cleanHours } : {}),
    theme: safeTheme,
    tone: safeTone,
    language: safeLang,
    placement: safePlacement,
    enabled: card.enabled !== false,
    showOnStorefront: card.showOnStorefront !== false,
    createdAtIso: (card.createdAtIso || nowIso).slice(0, 40),
    updatedAtIso: nowIso.slice(0, 40),
  };
}

export interface AutoGenerateGreetingOptions {
  kind: GreetingCardKind;
  language: 'en' | 'hi';
  tone: GreetingCardTone;
  settings: PublicStoreSettings;
  products: Product[];
  services: ServiceOffering[];
  coupons: Coupon[];
  productId?: string;
  serviceId?: string;
  couponId?: string;
  storeStatus?: StoreStatusMode;
  storeHoursText?: string;
  variantIndex?: number;
}

function pickVariant<T>(list: T[], idx: number): T {
  return list[Math.abs(idx) % list.length];
}

function storeBaseUrl(settings: PublicStoreSettings): string {
  const dom = (settings.customDomain || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  if (dom) return `https://${dom}`;
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
  return '';
}

export function autoGenerateGreetingCard(opts: AutoGenerateGreetingOptions): Omit<GreetingCardItem, 'id' | 'createdAtIso' | 'updatedAtIso'> {
  const {
    kind,
    language,
    tone,
    settings,
    products,
    services,
    coupons,
    variantIndex = Math.floor(Math.random() * 100),
  } = opts;
  const hi = language === 'hi';
  const storeName = settings.storeName || 'VyaparBazaar';
  const city = settings.storeCity || '';
  const url = storeBaseUrl(settings);
  const waDigits = (settings.whatsappNumber || '').replace(/\D/g, '');
  const ctaLine = url ? (hi ? `\nऑर्डर लिंक: ${url}` : `\nOrder now: ${url}`) : '';
  const waLine = waDigits ? (hi ? `\nWhatsApp: +${waDigits}` : `\nWhatsApp: +${waDigits}`) : '';
  const toneEmoji = tone === 'festive' ? '🎉' : tone === 'urgent' ? '⚡' : tone === 'premium' ? '✨' : '👋';

  if (kind === 'product') {
    const product =
      products.find((p) => p.id === opts.productId) ||
      products.find((p) => p.isPublished && p.stock > 0) ||
      products[0];
    const pName = product?.name || (hi ? 'हमारा बेस्टसेलर प्रोडक्ट' : 'Our Bestseller Product');
    const price = product ? formatINR(product.price) : '₹999';
    const mrp = product && product.mrp > product.price ? formatINR(product.mrp) : '';
    const savePct =
      product && product.mrp > product.price
        ? Math.round(((product.mrp - product.price) / product.mrp) * 100)
        : 0;
    const badgeOptions = hi
      ? ['बेस्ट डील', 'नया आगमन', savePct > 0 ? `${savePct}% बचत` : 'पसंदीदा प्रोडक्ट']
      : ['HOT PICK', 'NEW ARRIVAL', savePct > 0 ? `SAVE ${savePct}%` : 'TOP SELLER'];
    const subOptions = hi
      ? [
          `${storeName} से असली क्वालिटी और तेज़ डिलीवरी।`,
          mrp ? `MRP ${mrp} की जगह अब सिर्फ़ ${price} में!` : `स्टॉक सीमित है — आज ही अपना ऑर्डर बुक करें।`,
          `GST बिल और भरोसेमंद वारंटी के साथ उपलब्ध।`,
        ]
      : [
          `Genuine quality with fast delivery from ${storeName}.`,
          mrp ? `Grab it at ${price} instead of MRP ${mrp}!` : `Limited stock available — book yours today.`,
          `Includes GST invoice and trusted local store support.`,
        ];
    const highlight = savePct > 0 ? `${price} · ${savePct}% OFF` : price;
    const productUrl = product && url ? `${url.replace(/\/+$/, '')}/?product=${encodeURIComponent(product.id)}` : url;
    const productCtaLine = productUrl
      ? hi
        ? `\nप्रोडक्ट लिंक (क्लिक करें): ${productUrl}`
        : `\nView / Buy: ${productUrl}`
      : '';
    return {
      kind,
      title: pName.slice(0, 100),
      subtitle: pickVariant(subOptions, variantIndex).slice(0, 180),
      badgeText: pickVariant(badgeOptions, variantIndex).slice(0, 36),
      highlightText: highlight.slice(0, 60),
      ctaText: hi ? 'अभी खरीदें' : 'Buy Now',
      ctaUrl: productUrl || undefined,
      imageUrl: product?.imageUrl || undefined,
      refId: product?.id,
      refName: product?.name,
      theme: tone === 'festive' ? 'festival' : tone === 'urgent' ? 'rose' : tone === 'premium' ? 'midnight' : 'emerald',
      tone,
      language,
      placement: 'hero_card',
      enabled: true,
      showOnStorefront: true,
      messageText: hi
        ? `${toneEmoji} नमस्ते! ${storeName} पर खास पेशकश:\n*${pName}*\nकीमत: *${price}*${mrp ? ` (MRP ${mrp}, ${savePct}% छूट)` : ''}\n${product?.stock && product.stock > 0 ? 'तुरंत स्टॉक में उपलब्ध!' : 'सीमित स्टॉक!'}${productCtaLine}${waLine}`
        : `${toneEmoji} Hello from *${storeName}*!\nFeatured Product: *${pName}*\nSpecial Price: *${price}*${mrp ? ` (MRP ${mrp} · Save ${savePct}%)` : ''}\nFast delivery & GST bill included.${productCtaLine}${waLine}`,
    };
  }

  if (kind === 'service') {
    const service =
      services.find((s) => s.id === opts.serviceId) ||
      services.find((s) => s.isActive) ||
      services[0];
    const sName = service?.name || (hi ? 'एक्सपर्ट होम सर्विस' : 'Expert Home Service');
    const sPrice = service ? formatINR(service.price) : '₹499';
    const dur = service?.durationMins ? `${service.durationMins} mins` : 'Same Day';
    const serviceUrl = service && url ? `${url.replace(/\/+$/, '')}/?service=${encodeURIComponent(service.id)}` : url;
    const serviceCtaLine = serviceUrl
      ? hi
        ? `\nसर्विस लिंक: ${serviceUrl}`
        : `\nBook online: ${serviceUrl}`
      : '';
    return {
      kind,
      title: sName.slice(0, 100),
      subtitle: hi
        ? `अनुभवी टीम द्वारा ${city || 'आपके शहर'} में भरोसेमंद सेवा (${dur})।`
        : `Trusted doorstep service by our trained team in ${city || 'your area'} (${dur}).`,
      badgeText: hi ? 'सर्विस बुकिंग चालू' : 'BOOK SERVICE',
      highlightText: `${sPrice} · ${dur}`.slice(0, 60),
      ctaText: hi ? 'बुक करें' : 'Book Now',
      ctaUrl: serviceUrl || undefined,
      refId: service?.id,
      refName: service?.name,
      theme: tone === 'premium' ? 'midnight' : tone === 'festive' ? 'festival' : 'royal',
      tone,
      language,
      placement: 'hero_card',
      enabled: true,
      showOnStorefront: true,
      messageText: hi
        ? `${toneEmoji} *${storeName}* — सर्विस बुकिंग अब चालू है!\nसेवा: *${sName}*\nशुल्क: *${sPrice}* (${dur})\nआज ही अपना स्लॉट बुक करें।${serviceCtaLine}${waLine}`
        : `${toneEmoji} Book *${sName}* with *${storeName}*!\nStarting at *${sPrice}* · Approx. ${dur}.\nVerified professionals & GST billing.${serviceCtaLine}${waLine}`,
    };
  }

  if (kind === 'coupon') {
    const coupon =
      coupons.find((c) => c.id === opts.couponId) ||
      coupons.find((c) => c.isActive) ||
      coupons[0];
    const code = coupon?.code || 'SAVE10';
    const offLabel = coupon
      ? coupon.discountType === 'percent'
        ? `${coupon.discountValue}% OFF`
        : `${formatINR(coupon.discountValue)} OFF`
      : '10% OFF';
    const minText = coupon?.minOrderAmount
      ? hi
        ? `न्यूनतम ऑर्डर ${formatINR(coupon.minOrderAmount)}`
        : `Min order ${formatINR(coupon.minOrderAmount)}`
      : hi
        ? 'सभी ऑर्डर पर मान्य'
        : 'Valid on orders';
    const validText = coupon?.validUntil
      ? hi
        ? `अंतिम तिथि: ${coupon.validUntil}`
        : `Valid till ${coupon.validUntil}`
      : hi
        ? 'सीमित समय के लिए'
        : 'Limited time offer';
    return {
      kind,
      title: hi ? `कूपन कोड से पाएँ ${offLabel}!` : `Unlock ${offLabel} with Code ${code}`,
      subtitle: `${minText} · ${validText}`.slice(0, 180),
      badgeText: hi ? 'एक्सक्लूसिव कूपन' : 'COUPON CODE',
      highlightText: `${code} · ${offLabel}`.slice(0, 60),
      couponCode: code,
      ctaText: hi ? 'कोड कॉपी करें' : 'Use Code',
      ctaUrl: url || undefined,
      refId: coupon?.id,
      refName: coupon?.title,
      theme: tone === 'urgent' ? 'rose' : tone === 'festive' ? 'festival' : 'amber',
      tone,
      language,
      placement: 'top_strip',
      enabled: true,
      showOnStorefront: true,
      messageText: hi
        ? `${toneEmoji} *${storeName}* गिफ्ट कूपन!\nचेकआउट पर कोड *${code}* लगाएँ और तुरंत *${offLabel}* छूट पाएँ।\n${minText} | ${validText}${ctaLine}${waLine}`
        : `${toneEmoji} Special Coupon from *${storeName}*!\nUse code *${code}* at checkout to get *${offLabel}*.\n${minText} · ${validText}.${ctaLine}${waLine}`,
    };
  }

  if (kind === 'flash_sale') {
    const pct = settings.flashSaleDiscountPercent || 15;
    const fTitle =
      settings.flashSaleTitle?.trim() ||
      (hi ? `फ़्लैश सेल — ${pct}% तक तुरंत छूट!` : `Flash Sale — Flat ${pct}% Off Now!`);
    return {
      kind,
      title: fTitle.slice(0, 100),
      subtitle: hi
        ? `सिर्फ़ कुछ घंटों के लिए ${storeName} पर धमाकेदार बचत। स्टॉक खत्म होने से पहले खरीदें!`
        : `Limited-hour markdowns live on ${storeName}. Grab your favourites before stock runs out!`,
      badgeText: hi ? '⚡ फ्लैश सेल लाइव' : '⚡ FLASH SALE',
      highlightText: hi ? `${pct}% तक की छूट` : `UP TO ${pct}% OFF`,
      ctaText: hi ? 'सेल देखें' : 'Shop Sale',
      ctaUrl: url || undefined,
      theme: 'rose',
      tone: 'urgent',
      language,
      placement: 'top_strip',
      enabled: true,
      showOnStorefront: true,
      messageText: hi
        ? `⚡ *${storeName} फ्लैश सेल लाइव!*\n${fTitle}\n*${pct}% तक की भारी छूट* — सिर्फ़ सीमित समय के लिए! अभी ऑर्डर करें।${ctaLine}${waLine}`
        : `⚡ *FLASH SALE IS LIVE at ${storeName}!*\n${fTitle}\nSave up to *${pct}%* for a limited window only. Hurry before stock sells out!${ctaLine}${waLine}`,
    };
  }

  if (kind === 'offer') {
    const offersHi = [
      {
        title: `त्योहारी स्पेशल ऑफर — ${storeName}`,
        subtitle: `हर ऑर्डर पर मुफ़्त डिलीवरी (${formatINR(settings.freeShippingAbove)}+) और अतिरिक्त लॉयल्टी पॉइंट्स!`,
        badge: 'विशेष ऑफर',
        highlight: 'बंपर बचत',
      },
      {
        title: `वीकेंड मेगा डील लाइव है!`,
        subtitle: `परिवार और थोक खरीदारी पर शानदार छूट — GST बिल और तेज़ डिलीवरी।`,
        badge: 'मेगा डील',
        highlight: 'खास छूट',
      },
    ];
    const offersEn = [
      {
        title: `Special Store Offer at ${storeName}`,
        subtitle: `Free delivery above ${formatINR(settings.freeShippingAbove)} plus bonus loyalty points on every order!`,
        badge: 'SPECIAL OFFER',
        highlight: 'LIMITED DEAL',
      },
      {
        title: `Weekend Mega Savings Are Live!`,
        subtitle: `Big value on retail & wholesale orders with GST billing and quick doorstep delivery.`,
        badge: 'MEGA OFFER',
        highlight: 'SHOP & SAVE',
      },
    ];
    const pick = pickVariant(hi ? offersHi : offersEn, variantIndex);
    return {
      kind,
      title: pick.title.slice(0, 100),
      subtitle: pick.subtitle.slice(0, 180),
      badgeText: pick.badge,
      highlightText: pick.highlight,
      ctaText: hi ? 'ऑफर देखें' : 'Claim Offer',
      ctaUrl: url || undefined,
      theme: tone === 'friendly' ? 'amber' : tone === 'urgent' ? 'rose' : 'festival',
      tone,
      language,
      placement: 'top_strip',
      enabled: true,
      showOnStorefront: true,
      messageText: hi
        ? `${toneEmoji} *${pick.title}*\n${pick.subtitle}\nआज ही लाभ उठाएँ और अपने दोस्तों के साथ भी शेयर करें!${ctaLine}${waLine}`
        : `${toneEmoji} *${pick.title}*\n${pick.subtitle}\nDon't miss out — share with friends & family too!${ctaLine}${waLine}`,
    };
  }

  if (kind === 'store_product') {
    const published = products.filter((p) => p.isPublished).slice(0, 3);
    const names = published.map((p) => p.name.split(' ').slice(0, 3).join(' ')).join(' · ');
    return {
      kind,
      title: hi
        ? `${storeName} — पूरा कलेक्शन अब ऑनलाइन`
        : `${storeName} — Full Product Catalog`,
      subtitle: (
        names ||
        (hi
          ? `${products.length || 20}+ चुनिंदा प्रोडक्ट्स, आसान ऑर्डर और तेज़ डिलीवरी।`
          : `${products.length || 20}+ curated products ready for quick dispatch & GST billing.`)
      ).slice(0, 180),
      badgeText: hi ? 'स्टोर प्रोडक्ट्स' : 'STORE SHOWCASE',
      highlightText: hi
        ? `${published.length > 0 ? products.filter((p) => p.isPublished).length : products.length}+ प्रोडक्ट्स`
        : `${products.length || 20}+ ITEMS`,
      ctaText: hi ? 'कैटलॉग देखें' : 'Browse Store',
      ctaUrl: url || undefined,
      imageUrl: published[0]?.imageUrl || undefined,
      theme: tone === 'friendly' ? 'emerald' : tone === 'festive' ? 'royal' : 'midnight',
      tone,
      language,
      placement: 'hero_card',
      enabled: true,
      showOnStorefront: true,
      messageText: hi
        ? `${toneEmoji} *${storeName}* के सभी प्रोडक्ट्स अब एक क्लिक में!\n${published.length > 0 ? `लोकप्रिय आइटम:\n${published.map((p) => `• ${p.name} — ${formatINR(p.price)}`).join('\n')}\n` : ''}आसान ऑनलाइन और WhatsApp ऑर्डर सुविधा।${ctaLine}${waLine}`
        : `${toneEmoji} Explore the full catalog at *${storeName}*!\n${published.length > 0 ? `Popular picks:\n${published.map((p) => `• ${p.name} — ${formatINR(p.price)}`).join('\n')}\n` : ''}Order online or directly on WhatsApp with GST billing.${ctaLine}${waLine}`,
    };
  }

  // store_status (Open / Closed)
  const status: StoreStatusMode = opts.storeStatus === 'closed' ? 'closed' : 'open';
  const hours =
    (opts.storeHoursText || '').trim() ||
    (status === 'open'
      ? hi
        ? 'सुबह 9:00 से रात 9:00 बजे तक'
        : '9:00 AM – 9:00 PM'
      : hi
        ? 'कल सुबह 9:00 बजे फिर खुलेगा'
        : 'Reopens tomorrow at 9:00 AM');

  if (status === 'open') {
    return {
      kind: 'store_status',
      storeStatus: 'open',
      storeHoursText: hours,
      title: hi
        ? `🟢 शुभ स्वागतम्! ${storeName} अभी चालू है`
        : `🟢 We're OPEN! Welcome to ${storeName}`,
      subtitle: hi
        ? `आज का समय: ${hours} · ऑनलाइन व दुकान दोनों से ऑर्डर जारी हैं।`
        : `Open today: ${hours} · Walk-in, online & WhatsApp orders are live.`,
      badgeText: hi ? 'स्टोर चालू है (OPEN)' : 'STORE OPEN',
      highlightText: hours.slice(0, 60),
      ctaText: hi ? 'अभी ऑर्डर करें' : 'Order Now',
      ctaUrl: url || undefined,
      theme: 'emerald',
      tone,
      language,
      placement: 'top_strip',
      enabled: true,
      showOnStorefront: true,
      messageText: hi
        ? `🟢 *सुप्रभात / नमस्ते!* *${storeName}* अभी **चालू (OPEN)** है।\nसमय: ${hours}\n${city ? `पता: ${city}\n` : ''}आप दुकान पर पधार सकते हैं या WhatsApp से तुरंत ऑर्डर भेज सकते हैं!${ctaLine}${waLine}`
        : `🟢 *Hello!* *${storeName}* is now **OPEN** for business!\nHours: ${hours}\n${city ? `Location: ${city}\n` : ''}Visit us in-store or place your order online / via WhatsApp.${ctaLine}${waLine}`,
    };
  }

  return {
    kind: 'store_status',
    storeStatus: 'closed',
    storeHoursText: hours,
    title: hi
      ? `🔴 सूचना: ${storeName} अभी बंद है`
      : `🔴 Notice: ${storeName} is Currently Closed`,
    subtitle: hi
      ? `${hours} · ऑनलाइन ऑर्डर सुरक्षित हैं, खुलते ही सबसे पहले डिस्पैच होंगे।`
      : `${hours} · You can still browse & place orders for priority dispatch when we reopen.`,
    badgeText: hi ? 'स्टोर बंद है (CLOSED)' : 'STORE CLOSED',
    highlightText: hours.slice(0, 60),
    ctaText: hi ? 'WhatsApp संदेश' : 'Message Us',
    ctaUrl: url || undefined,
    theme: 'midnight',
    tone: 'friendly',
    language,
    placement: 'top_strip',
    enabled: true,
    showOnStorefront: true,
    messageText: hi
      ? `🔴 *आवश्यक सूचना:* *${storeName}* अभी **बंद (CLOSED)** है।\nपुनः खुलने का समय: ${hours}\nआप अपना ऑर्डर या मैसेज WhatsApp पर छोड़ सकते हैं — खुलते ही सबसे पहले संपर्क किया जाएगा। धन्यवाद!`
      : `🔴 *Store Notice:* *${storeName}* is currently **CLOSED**.\n${hours}\nLeave your order or inquiry on WhatsApp and we will prioritize it as soon as we reopen. Thank you for your support!`,
  };
}

export function autoGenerateGreetingPack(
  opts: Omit<AutoGenerateGreetingOptions, 'kind' | 'storeStatus' | 'variantIndex'>,
): GreetingCardItem[] {
  const nowIso = new Date().toISOString();
  const baseTs = Date.now().toString(36);
  const specs: Array<{
    kind: GreetingCardKind;
    storeStatus?: StoreStatusMode;
    enabled: boolean;
  }> = [
    { kind: 'store_status', storeStatus: 'open', enabled: true },
    { kind: 'store_status', storeStatus: 'closed', enabled: false },
    { kind: 'product', enabled: true },
    { kind: 'service', enabled: true },
    { kind: 'coupon', enabled: true },
    { kind: 'flash_sale', enabled: false },
    { kind: 'offer', enabled: true },
    { kind: 'store_product', enabled: true },
  ];

  return specs.map((spec, idx) => {
    const generated = autoGenerateGreetingCard({
      ...opts,
      kind: spec.kind,
      storeStatus: spec.storeStatus,
      variantIndex: idx,
    });
    return {
      ...generated,
      id: `grt_${spec.kind}_${spec.storeStatus || 'std'}_${baseTs}_${idx}`,
      enabled: spec.enabled,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let line = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const test = `${line} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      lines.push(line);
      line = words[i];
      if (lines.length >= maxLines - 1) break;
    }
  }
  lines.push(line);
  return lines.slice(0, maxLines);
}

function tryLoadImage(src: string, useCors: boolean): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (useCors) img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 5000);
    img.onload = () => {
      window.clearTimeout(timer);
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve(img);
      } else {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

async function loadCanvasSafeImage(src?: string): Promise<HTMLImageElement | null> {
  const safe = sanitizeGreetingUrl(src);
  if (!safe) return null;

  const isRelative = safe.startsWith('/');
  const sameOrigin =
    isRelative ||
    (typeof window !== 'undefined' &&
      safe.startsWith(`${window.location.origin}/`));

  // Same-origin uploads load cleanly without tainting the canvas.
  if (sameOrigin) {
    return tryLoadImage(safe, false);
  }

  // Prefer the SSRF-safe same-origin proxy first so external product photos
  // never taint the canvas or fail CORS during PNG export.
  const proxyUrl = `/api/inventory/image-proxy?url=${encodeURIComponent(safe)}`;
  const proxied = await tryLoadImage(proxyUrl, false);
  if (proxied) return proxied;

  // Fallback to direct anonymous CORS image load if proxy cannot reach host.
  return tryLoadImage(safe, true);
}

function buildSafeFilename(card: GreetingCardItem, format: 'card' | 'banner'): string {
  const safeBase = `${card.kind}_${card.title || 'greeting'}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  return `${safeBase || 'greeting_card'}_${format}.png`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Keep object URL alive briefly so mobile & iframe downloads finish cleanly
  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 15_000);
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (blob && blob.size > 0) {
            resolve(blob);
          } else {
            reject(new Error('PNG export produced an empty image.'));
          }
        },
        'image/png',
        1.0,
      );
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Canvas export failed.'));
    }
  });
}

function drawClippedLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
) {
  let out = (text || '').trim();
  if (!out) return;
  if (ctx.measureText(out).width <= maxWidth) {
    ctx.fillText(out, x, y);
    return;
  }
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  ctx.fillText(`${out}…`, x, y);
}

export async function renderGreetingCardPngBlob(
  card: GreetingCardItem,
  settings: PublicStoreSettings,
  format: 'card' | 'banner' = 'card',
): Promise<Blob> {
  // Wait for custom & Devanagari webfonts so Hindi text renders cleanly
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((r) => window.setTimeout(r, 1500)),
      ]);
    } catch {
      // ignore font wait failures
    }
  }

  const theme = GREETING_THEMES[card.theme] || GREETING_THEMES.emerald;
  const isBanner = format === 'banner';
  const width = isBanner ? 1200 : 1080;
  const height = isBanner ? 440 : 1080;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize image renderer.');
  }

  const bodyFont = '"Noto Sans Devanagari", "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';
  const displayFont = '"Noto Sans Devanagari", "Outfit", "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif';

  // Gradient background
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.canvasBgStart);
  grad.addColorStop(1, theme.canvasBgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative circles
  ctx.save();
  ctx.globalAlpha = 0.09;
  ctx.fillStyle = theme.canvasAccent;
  ctx.beginPath();
  ctx.arc(width - 90, 90, isBanner ? 210 : 280, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(80, height - 60, isBanner ? 150 : 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Inner subtle border frame
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 28, 28, width - 56, height - 56, 28);
  ctx.stroke();
  ctx.restore();

  const img = await loadCanvasSafeImage(card.imageUrl);
  const padX = isBanner ? 64 : 72;

  // Store name header
  ctx.fillStyle = theme.canvasSubtext;
  ctx.font = `700 ${isBanner ? 22 : 28}px ${bodyFont}`;
  drawClippedLine(
    ctx,
    (settings.storeName || 'VyaparBazaar').toUpperCase(),
    padX,
    isBanner ? 84 : 102,
    width - padX * 2,
  );

  // Badge pill
  if (card.badgeText) {
    const badgeLabel = card.badgeText.trim();
    ctx.font = `800 ${isBanner ? 20 : 24}px ${bodyFont}`;
    const maxBadgeW = width - padX * 2 - 44;
    let displayBadge = badgeLabel;
    while (displayBadge.length > 2 && ctx.measureText(displayBadge).width > maxBadgeW) {
      displayBadge = displayBadge.slice(0, -1);
    }
    const bw = ctx.measureText(displayBadge).width + 44;
    const bh = isBanner ? 42 : 52;
    const bx = padX;
    const by = isBanner ? 108 : 138;
    ctx.fillStyle = theme.canvasAccent;
    drawRoundedRect(ctx, bx, by, bw, bh, 999);
    ctx.fill();
    ctx.fillStyle = theme.canvasAccentText;
    ctx.fillText(displayBadge, bx + 22, by + (isBanner ? 28 : 35));
  }

  const textAreaWidth = img ? (isBanner ? width - 480 : width - padX * 2) : width - padX * 2;

  // Optional Product Image
  if (img) {
    const imgSize = isBanner ? 290 : 350;
    const ix = isBanner ? width - imgSize - 70 : width / 2 - imgSize / 2;
    const iy = isBanner ? height / 2 - imgSize / 2 : 218;
    ctx.save();
    drawRoundedRect(ctx, ix, iy, imgSize, imgSize, 26);
    ctx.fillStyle = 'rgba(255,255,255,0.97)';
    ctx.fill();
    ctx.clip();
    const scale = Math.min((imgSize - 24) / img.naturalWidth, (imgSize - 24) / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, ix + (imgSize - dw) / 2, iy + (imgSize - dh) / 2, dw, dh);
    ctx.restore();
  }

  // Title
  const titleY = isBanner ? 208 : img ? 654 : 330;
  ctx.fillStyle = theme.canvasText;
  ctx.font = `800 ${isBanner ? 44 : 56}px ${displayFont}`;
  const titleLines = wrapCanvasText(
    ctx,
    (card.title || '').replace(/\s+/g, ' '),
    textAreaWidth,
    isBanner ? 2 : 2,
  );
  let curY = titleY;
  for (const line of titleLines) {
    drawClippedLine(ctx, line, padX, curY, textAreaWidth);
    curY += isBanner ? 54 : 74;
  }

  // Subtitle
  if (card.subtitle) {
    ctx.fillStyle = theme.canvasSubtext;
    ctx.font = `500 ${isBanner ? 22 : 28}px ${bodyFont}`;
    const subLines = wrapCanvasText(
      ctx,
      card.subtitle.replace(/\s+/g, ' '),
      textAreaWidth,
      isBanner ? 2 : 3,
    );
    curY += isBanner ? 4 : 12;
    for (const line of subLines) {
      drawClippedLine(ctx, line, padX, curY, textAreaWidth);
      curY += isBanner ? 30 : 42;
    }
  }

  // Highlight Box (price / coupon / hours)
  if (card.highlightText || card.couponCode) {
    const label = card.couponCode
      ? `CODE: ${card.couponCode}${card.highlightText && !card.highlightText.includes(card.couponCode) ? ` · ${card.highlightText}` : ''}`
      : card.highlightText;
    ctx.font = `800 ${isBanner ? 24 : 34}px ${bodyFont}`;
    const maxBoxW = textAreaWidth;
    const lw = Math.min(maxBoxW, ctx.measureText(label).width + 56);
    const lh = isBanner ? 54 : 74;
    const lx = padX;
    const ly = isBanner ? height - 110 : Math.min(height - 230, curY + 20);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    drawRoundedRect(ctx, lx, ly, lw, lh, 18);
    ctx.fill();
    ctx.strokeStyle = theme.canvasAccent;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = theme.canvasAccent;
    drawClippedLine(ctx, label, lx + 28, ly + (isBanner ? 36 : 48), maxBoxW - 56);
  }

  // CTA pill hint in bottom right corner
  if (card.ctaText) {
    ctx.font = `800 ${isBanner ? 18 : 24}px ${bodyFont}`;
    const ctaText = card.ctaText.trim();
    const cw = Math.min(300, ctx.measureText(ctaText).width + 48);
    const ch = isBanner ? 44 : 58;
    const cx = width - padX - cw;
    const cy = height - (isBanner ? 74 : 112);
    ctx.fillStyle = theme.canvasAccent;
    drawRoundedRect(ctx, cx, cy, cw, ch, 14);
    ctx.fill();
    ctx.fillStyle = theme.canvasAccentText;
    drawClippedLine(ctx, ctaText, cx + 24, cy + (isBanner ? 29 : 38), cw - 40);
  }

  // Footer contact / domain line
  const footerParts: string[] = [];
  if (settings.whatsappNumber) footerParts.push(`WhatsApp: ${settings.whatsappNumber}`);
  if (settings.customDomain) footerParts.push(settings.customDomain.replace(/^https?:\/\//i, ''));
  else if (settings.storeCity) footerParts.push(settings.storeCity);
  const footerText = footerParts.join('  ·  ');
  if (footerText) {
    ctx.fillStyle = theme.canvasSubtext;
    ctx.font = `600 ${isBanner ? 18 : 24}px ${bodyFont}`;
    drawClippedLine(
      ctx,
      footerText,
      padX,
      height - (isBanner ? 46 : 74),
      width - padX * 2 - (card.ctaText ? 280 : 0),
    );
  }

  try {
    return await canvasToPngBlob(canvas);
  } catch {
    // If any external image somehow tainted the canvas, retry safely without the image
    ctx.clearRect(0, 0, width, height);
    const fallbackGrad = ctx.createLinearGradient(0, 0, width, height);
    fallbackGrad.addColorStop(0, theme.canvasBgStart);
    fallbackGrad.addColorStop(1, theme.canvasBgEnd);
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = theme.canvasText;
    ctx.font = `800 54px ${displayFont}`;
    drawClippedLine(ctx, settings.storeName || 'VyaparBazaar', padX, 140, width - padX * 2);
    ctx.font = `700 44px ${displayFont}`;
    drawClippedLine(ctx, card.title || 'Special Offer', padX, 260, width - padX * 2);
    if (card.subtitle) {
      ctx.fillStyle = theme.canvasSubtext;
      ctx.font = `500 28px ${bodyFont}`;
      drawClippedLine(ctx, card.subtitle, padX, 340, width - padX * 2);
    }
    return canvasToPngBlob(canvas);
  }
}

export async function downloadGreetingCardPng(
  card: GreetingCardItem,
  settings: PublicStoreSettings,
  format: 'card' | 'banner' = 'card',
): Promise<void> {
  const blob = await renderGreetingCardPngBlob(card, settings, format);
  triggerBlobDownload(blob, buildSafeFilename(card, format));
}

export type GreetingShareOutcome =
  | 'shared_native'
  | 'copied_and_opened'
  | 'downloaded_and_opened'
  | 'cancelled';

/**
 * Shares the greeting card WITH its rendered PNG image and clickable redirect
 * link. Uses native Web Share API (files) on mobile/supported browsers so
 * WhatsApp receives the actual image + caption together; on browsers that do
 * not support sharing image files directly (e.g. desktop/iframe), it copies
 * the crisp PNG to clipboard, downloads a backup PNG, and opens WhatsApp with
 * the message + rich OG clickable link (/share/greeting/:id).
 */
export async function shareGreetingOnWhatsApp(
  card: GreetingCardItem,
  settings: PublicStoreSettings,
  options?: {
    format?: 'card' | 'banner';
    phone?: string;
    preferDirectLink?: boolean;
  },
): Promise<{ outcome: GreetingShareOutcome; shareUrl: string; targetUrl: string }> {
  const format = options?.format || 'card';
  const targetUrl = resolveGreetingTargetUrl(card, settings);
  const shareUrl = buildGreetingShareUrl(card, settings);
  const linkForCaption = options?.preferDirectLink ? targetUrl || shareUrl : shareUrl || targetUrl;

  const baseMsg = (card.messageText || card.title || '').trim();
  const hasLinkAlready =
    Boolean(linkForCaption) && baseMsg.includes(linkForCaption);
  const fullCaption = hasLinkAlready
    ? baseMsg
    : [baseMsg, linkForCaption ? `👉 ${linkForCaption}` : ''].filter(Boolean).join('\n\n');

  const blob = await renderGreetingCardPngBlob(card, settings, format);
  const filename = buildSafeFilename(card, format);
  const file = new File([blob], filename, { type: 'image/png' });

  // 1) Try native OS / mobile share with ACTUAL image file + caption
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  ) {
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: card.title || settings.storeName || 'Greeting Card',
          text: fullCaption,
        });
        return { outcome: 'shared_native', shareUrl, targetUrl };
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return { outcome: 'cancelled', shareUrl, targetUrl };
      }
      // Fall through to desktop/iframe WhatsApp flow
    }
  }

  // 2) Try copying the actual PNG image to clipboard for instant Paste (Ctrl+V) in WhatsApp
  let copiedImage = false;
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.write === 'function' &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      copiedImage = true;
    } catch {
      copiedImage = false;
    }
  }

  // 3) Download valid PNG file as guaranteed backup
  triggerBlobDownload(blob, filename);

  // 4) Open WhatsApp with caption + rich preview link (clicks straight to product / website)
  const digits = (options?.phone || '').replace(/\D/g, '');
  const waUrl = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(fullCaption)}`
    : `https://wa.me/?text=${encodeURIComponent(fullCaption)}`;

  const popup = document.createElement('a');
  popup.href = waUrl;
  popup.target = '_blank';
  popup.rel = 'noopener noreferrer';
  document.body.appendChild(popup);
  popup.click();
  document.body.removeChild(popup);

  return {
    outcome: copiedImage ? 'copied_and_opened' : 'downloaded_and_opened',
    shareUrl,
    targetUrl,
  };
}
