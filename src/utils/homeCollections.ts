import type {
  CollectionAccentTheme,
  CollectionAngleStyle,
  CollectionAspectRatio,
  CollectionCardFocal,
  CollectionCardTargetType,
  CollectionImageFit,
  CollectionLayoutType,
  CollectionPosition,
  HomeCollectionCard,
  HomeCollectionItem,
  HomeCollectionsConfig,
  Product,
  ServiceOffering,
} from '../types/commerce';
import { formatINR } from './commerceCore';

export const MAX_HOME_COLLECTIONS = 12;
export const MAX_CARDS_PER_COLLECTION = 12;
export const MAX_COLLECTION_IMAGE_DATA_LEN = 22000;

export const DEFAULT_HOME_COLLECTIONS_CONFIG: HomeCollectionsConfig = {
  enabled: false,
  position: 'below_hero',
  mobileAutoFit: true,
  desktopAutoFit: true,
  collections: [],
};

export const COLLECTION_LAYOUT_OPTIONS: {
  id: CollectionLayoutType;
  label: string;
  hint: string;
}[] = [
  { id: 'grid', label: 'Smart Grid', hint: 'Clean balanced rows across mobile & desktop' },
  { id: 'carousel', label: 'Swipe Carousel', hint: 'Smooth horizontal strip with arrow controls' },
  { id: 'bento', label: 'Bento Showcase', hint: 'Large hero card paired with side highlights' },
  { id: 'spotlight', label: 'Split Spotlight', hint: 'Big feature image side-by-side with items' },
  { id: 'bubbles', label: 'Story Bubbles', hint: 'Circular quick-browse visual tiles' },
  { id: 'stacked_tilt', label: '3D Tilted Deck', hint: 'Multi-angle layered cards that straighten on hover' },
  { id: 'masonry', label: 'Magazine Masonry', hint: 'Alternating editorial tall & wide photo frames' },
];

export const COLLECTION_ANGLE_OPTIONS: {
  id: CollectionAngleStyle;
  label: string;
  className: string;
}[] = [
  { id: 'flat', label: 'Straight (Flat)', className: '' },
  {
    id: 'tilt_left',
    label: 'Tilt Left (-2.5°)',
    className: '-rotate-2 hover:rotate-0 transition-transform duration-300',
  },
  {
    id: 'tilt_right',
    label: 'Tilt Right (+2.5°)',
    className: 'rotate-2 hover:rotate-0 transition-transform duration-300',
  },
  {
    id: 'perspective_3d',
    label: '3D Perspective',
    className:
      '[transform:perspective(900px)_rotateY(-7deg)_rotateX(3deg)] hover:[transform:perspective(900px)_rotateY(0deg)_rotateX(0deg)] transition-transform duration-500',
  },
  {
    id: 'floating',
    label: 'Floating Lift',
    className: 'shadow-lg hover:-translate-y-1.5 hover:shadow-xl transition-all duration-300',
  },
  {
    id: 'zoom_frame',
    label: 'Dynamic Zoom',
    className: 'group hover:shadow-md transition-shadow duration-300',
  },
];

export const COLLECTION_THEME_MAP: Record<
  CollectionAccentTheme,
  { label: string; wrap: string; badge: string; accent: string; ring: string }
> = {
  emerald: {
    label: 'Emerald',
    wrap: 'bg-emerald-50/40 border-emerald-200/70',
    badge: 'bg-emerald-900 text-white',
    accent: 'text-emerald-900',
    ring: 'ring-emerald-700/30',
  },
  stone: {
    label: 'Stone Dark',
    wrap: 'bg-stone-100/70 border-stone-200',
    badge: 'bg-stone-900 text-white',
    accent: 'text-stone-900',
    ring: 'ring-stone-700/30',
  },
  amber: {
    label: 'Warm Amber',
    wrap: 'bg-amber-50/50 border-amber-200/80',
    badge: 'bg-amber-700 text-white',
    accent: 'text-amber-900',
    ring: 'ring-amber-600/30',
  },
  rose: {
    label: 'Festive Rose',
    wrap: 'bg-rose-50/50 border-rose-200/80',
    badge: 'bg-rose-700 text-white',
    accent: 'text-rose-900',
    ring: 'ring-rose-600/30',
  },
  sky: {
    label: 'Modern Sky',
    wrap: 'bg-sky-50/50 border-sky-200/80',
    badge: 'bg-sky-800 text-white',
    accent: 'text-sky-900',
    ring: 'ring-sky-600/30',
  },
  indigo: {
    label: 'Royal Indigo',
    wrap: 'bg-indigo-50/50 border-indigo-200/80',
    badge: 'bg-indigo-800 text-white',
    accent: 'text-indigo-900',
    ring: 'ring-indigo-600/30',
  },
};

export function getAngleClassName(angle?: CollectionAngleStyle): string {
  return COLLECTION_ANGLE_OPTIONS.find((a) => a.id === angle)?.className || '';
}

export function getFocalObjectPosition(focal?: CollectionCardFocal): string {
  switch (focal) {
    case 'top':
      return 'object-top';
    case 'bottom':
      return 'object-bottom';
    case 'left':
      return 'object-left';
    case 'right':
      return 'object-right';
    default:
      return 'object-center';
  }
}

export function isSafeCollectionImageUrl(raw: string | undefined | null): boolean {
  const val = String(raw || '').trim();
  if (!val) return false;
  if (/^https?:\/\//i.test(val) && val.length <= 1200) return true;
  if (
    val.length <= MAX_COLLECTION_IMAGE_DATA_LEN &&
    /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(val)
  ) {
    return true;
  }
  return false;
}

export function generateCollectionId(prefix = 'col'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

const VALID_LAYOUTS = new Set<CollectionLayoutType>([
  'grid',
  'carousel',
  'bento',
  'spotlight',
  'bubbles',
  'stacked_tilt',
  'masonry',
]);
const VALID_ANGLES = new Set<CollectionAngleStyle>([
  'flat',
  'tilt_left',
  'tilt_right',
  'perspective_3d',
  'floating',
  'zoom_frame',
]);
const VALID_FITS = new Set<CollectionImageFit>(['auto', 'cover', 'contain']);
const VALID_RATIOS = new Set<CollectionAspectRatio>([
  'auto',
  'square',
  'portrait',
  'landscape',
  'wide',
]);
const VALID_THEMES = new Set<CollectionAccentTheme>([
  'emerald',
  'stone',
  'amber',
  'rose',
  'sky',
  'indigo',
]);
const VALID_FOCALS = new Set<CollectionCardFocal>(['center', 'top', 'bottom', 'left', 'right']);
const VALID_TARGETS = new Set<CollectionCardTargetType>([
  'product',
  'service',
  'category',
  'custom',
]);

export function normalizeHomeCollectionCard(
  raw?: Partial<HomeCollectionCard> | null,
): HomeCollectionCard | null {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title || '').trim().slice(0, 80);
  if (!title) return null;
  const id =
    typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{3,48}$/.test(raw.id.trim())
      ? raw.id.trim()
      : generateCollectionId('crd');
  const targetType: CollectionCardTargetType = VALID_TARGETS.has(
    raw.targetType as CollectionCardTargetType,
  )
    ? (raw.targetType as CollectionCardTargetType)
    : 'custom';
  const imageUrl = isSafeCollectionImageUrl(raw.imageUrl) ? String(raw.imageUrl).trim() : '';
  const focalPoint: CollectionCardFocal = VALID_FOCALS.has(raw.focalPoint as CollectionCardFocal)
    ? (raw.focalPoint as CollectionCardFocal)
    : 'center';
  const safeLink = sanitizeSafeRedirectUrl(raw.linkUrl);
  const safeImageLink = sanitizeSafeRedirectUrl(raw.imageLinkUrl);
  const safeTextLink = sanitizeSafeRedirectUrl(raw.textLinkUrl);

  return {
    id,
    targetType,
    ...(raw.targetId ? { targetId: String(raw.targetId).trim().slice(0, 80) } : {}),
    title,
    ...(raw.subtitle ? { subtitle: String(raw.subtitle).trim().slice(0, 120) } : {}),
    ...(raw.badge ? { badge: String(raw.badge).trim().slice(0, 28) } : {}),
    ...(raw.priceLabel ? { priceLabel: String(raw.priceLabel).trim().slice(0, 32) } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    focalPoint,
    ...(raw.angleOverride && VALID_ANGLES.has(raw.angleOverride)
      ? { angleOverride: raw.angleOverride }
      : {}),
    ...(safeLink ? { linkUrl: safeLink } : {}),
    ...(safeImageLink ? { imageLinkUrl: safeImageLink } : {}),
    ...(safeTextLink ? { textLinkUrl: safeTextLink } : {}),
    ...(raw.openInNewTab ? { openInNewTab: true } : {}),
  };
}

export function sanitizeSafeRedirectUrl(raw?: string | null): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (val.length > 350) return '';
  if (/^https?:\/\//i.test(val)) return val;
  if (val.startsWith('#') && val.length >= 2) return val;
  if (val.startsWith('/') && !val.startsWith('//')) return val;
  return '';
}

export function isValidRedirectUrlInput(raw?: string | null): boolean {
  const val = String(raw || '').trim();
  if (!val) return true;
  return Boolean(sanitizeSafeRedirectUrl(val));
}

export function normalizeHomeCollectionItem(
  raw?: Partial<HomeCollectionItem> | null,
  fallbackOrder = 0,
): HomeCollectionItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title || '').trim().slice(0, 80);
  if (!title) return null;
  const id =
    typeof raw.id === 'string' && /^[a-zA-Z0-9_-]{3,48}$/.test(raw.id.trim())
      ? raw.id.trim()
      : generateCollectionId('col');
  const layout: CollectionLayoutType = VALID_LAYOUTS.has(raw.layout as CollectionLayoutType)
    ? (raw.layout as CollectionLayoutType)
    : 'grid';
  const angleStyle: CollectionAngleStyle = VALID_ANGLES.has(raw.angleStyle as CollectionAngleStyle)
    ? (raw.angleStyle as CollectionAngleStyle)
    : 'flat';
  const imageFit: CollectionImageFit = VALID_FITS.has(raw.imageFit as CollectionImageFit)
    ? (raw.imageFit as CollectionImageFit)
    : 'auto';
  const aspectRatio: CollectionAspectRatio = VALID_RATIOS.has(
    raw.aspectRatio as CollectionAspectRatio,
  )
    ? (raw.aspectRatio as CollectionAspectRatio)
    : 'auto';
  const accentTheme: CollectionAccentTheme = VALID_THEMES.has(
    raw.accentTheme as CollectionAccentTheme,
  )
    ? (raw.accentTheme as CollectionAccentTheme)
    : 'emerald';

  const rawColsMobile = Number(raw.mobileCols);
  const mobileCols: 1 | 2 | 3 =
    rawColsMobile === 1 || rawColsMobile === 3 ? rawColsMobile : 2;
  const rawColsDesktop = Number(raw.desktopCols);
  const desktopCols: 2 | 3 | 4 | 5 =
    rawColsDesktop === 2 || rawColsDesktop === 3 || rawColsDesktop === 5
      ? rawColsDesktop
      : 4;

  const cardsRaw = Array.isArray(raw.cards) ? raw.cards : [];
  const cards: HomeCollectionCard[] = [];
  for (const c of cardsRaw) {
    if (cards.length >= MAX_CARDS_PER_COLLECTION) break;
    const normCard = normalizeHomeCollectionCard(c);
    if (normCard) cards.push(normCard);
  }

  return {
    id,
    enabled: raw.enabled !== false,
    title,
    ...(raw.subtitle ? { subtitle: String(raw.subtitle).trim().slice(0, 140) } : {}),
    ...(raw.badge ? { badge: String(raw.badge).trim().slice(0, 32) } : {}),
    layout,
    angleStyle,
    imageFit,
    aspectRatio,
    mobileAutoFit: raw.mobileAutoFit !== false,
    desktopAutoFit: raw.desktopAutoFit !== false,
    mobileCols,
    desktopCols,
    accentTheme,
    ...(raw.ctaLabel ? { ctaLabel: String(raw.ctaLabel).trim().slice(0, 40) } : {}),
    ...(sanitizeSafeRedirectUrl(raw.ctaLinkUrl)
      ? { ctaLinkUrl: sanitizeSafeRedirectUrl(raw.ctaLinkUrl) }
      : {}),
    ...(sanitizeSafeRedirectUrl(raw.headerLinkUrl)
      ? { headerLinkUrl: sanitizeSafeRedirectUrl(raw.headerLinkUrl) }
      : {}),
    ...(raw.linkOpenInNewTab ? { linkOpenInNewTab: true } : {}),
    ...(raw.categoryFilter
      ? { categoryFilter: String(raw.categoryFilter).trim().slice(0, 60) }
      : {}),
    cards,
    order: Number.isFinite(Number(raw.order)) ? Number(raw.order) : fallbackOrder,
    ...(raw.createdAtIso ? { createdAtIso: String(raw.createdAtIso).slice(0, 40) } : {}),
  };
}

export function normalizeHomeCollectionsConfig(
  raw?: Partial<HomeCollectionsConfig> | null,
): HomeCollectionsConfig {
  const position: CollectionPosition =
    raw?.position === 'after_products' ? 'after_products' : 'below_hero';
  const rawList = Array.isArray(raw?.collections) ? raw.collections : [];
  const seen = new Set<string>();
  const collections: HomeCollectionItem[] = [];
  for (let i = 0; i < rawList.length; i++) {
    if (collections.length >= MAX_HOME_COLLECTIONS) break;
    const item = normalizeHomeCollectionItem(rawList[i], i);
    if (!item) continue;
    let uid = item.id;
    if (seen.has(uid)) uid = generateCollectionId('col');
    seen.add(uid);
    collections.push({ ...item, id: uid });
  }
  collections.sort((a, b) => a.order - b.order);

  return {
    enabled: Boolean(raw?.enabled),
    position,
    mobileAutoFit: raw?.mobileAutoFit !== false,
    desktopAutoFit: raw?.desktopAutoFit !== false,
    collections: collections.map((c, idx) => ({ ...c, order: idx })),
    ...(typeof raw?.updatedAtIso === 'string' && raw.updatedAtIso
      ? { updatedAtIso: raw.updatedAtIso.slice(0, 40) }
      : {}),
  };
}

export interface ResolvedCollectionCard extends HomeCollectionCard {
  resolvedImageUrl: string;
  resolvedPrice: string;
  linkedProduct?: Product;
  linkedService?: ServiceOffering;
}

export function resolveCollectionCards(
  collection: HomeCollectionItem,
  products: Product[],
  services: ServiceOffering[],
): ResolvedCollectionCard[] {
  const prodMap = new Map(products.map((p) => [p.id, p]));
  const srvMap = new Map(services.map((s) => [s.id, s]));

  return collection.cards.map((card) => {
    const linkedProduct =
      card.targetType === 'product' && card.targetId ? prodMap.get(card.targetId) : undefined;
    const linkedService =
      card.targetType === 'service' && card.targetId ? srvMap.get(card.targetId) : undefined;

    const resolvedImageUrl =
      card.imageUrl ||
      linkedProduct?.imageUrl ||
      linkedProduct?.galleryUrls?.[0] ||
      '';
    const resolvedPrice =
      card.priceLabel ||
      (linkedProduct ? formatINR(linkedProduct.price) : '') ||
      (linkedService ? formatINR(linkedService.price) : '');

    return {
      ...card,
      resolvedImageUrl,
      resolvedPrice,
      linkedProduct,
      linkedService,
    };
  });
}

export type AutoGeneratorPreset =
  | 'balanced'
  | 'dynamic_3d'
  | 'minimal_editorial'
  | 'mobile_compact';

function cardFromProduct(p: Product, badge?: string): HomeCollectionCard {
  const bestImg = p.imageUrl || p.galleryUrls?.[0] || '';
  return {
    id: generateCollectionId('prd'),
    targetType: 'product',
    targetId: p.id,
    title: p.name.slice(0, 80),
    subtitle: (p.category || '').slice(0, 120),
    badge: badge || (p.mrp > p.price ? `${Math.round(((p.mrp - p.price) / p.mrp) * 100)}% OFF` : undefined),
    priceLabel: formatINR(p.price),
    imageUrl: isSafeCollectionImageUrl(bestImg) ? bestImg : undefined,
    focalPoint: 'center',
  };
}

function cardFromService(s: ServiceOffering): HomeCollectionCard {
  return {
    id: generateCollectionId('srv'),
    targetType: 'service',
    targetId: s.id,
    title: s.name.slice(0, 80),
    subtitle: `${s.category || 'Service'} · ${s.durationMins} mins`.slice(0, 120),
    badge: 'Service',
    priceLabel: formatINR(s.price),
    focalPoint: 'center',
  };
}

export function autoGenerateCollectionsFromCatalog(params: {
  products: Product[];
  services: ServiceOffering[];
  preset: AutoGeneratorPreset;
  startOrder?: number;
}): HomeCollectionItem[] {
  const { products, services, preset, startOrder = 0 } = params;
  const nowIso = new Date().toISOString();
  const activeProducts = products.filter((p) => p.isPublished !== false);
  const activeServices = services.filter((s) => s.isActive !== false);

  const uniqueCategories: string[] = [];
  const byCategory = new Map<string, Product[]>();
  for (const p of activeProducts) {
    const cat = (p.category || 'General').trim();
    if (!byCategory.has(cat)) {
      byCategory.set(cat, []);
      uniqueCategories.push(cat);
    }
    byCategory.get(cat)!.push(p);
  }

  const pickLayout = (slot: number): CollectionLayoutType => {
    if (preset === 'dynamic_3d') {
      return (['stacked_tilt', 'bento', 'carousel', 'spotlight', 'bubbles'] as const)[slot % 5];
    }
    if (preset === 'minimal_editorial') {
      return (['masonry', 'spotlight', 'grid', 'carousel'] as const)[slot % 4];
    }
    if (preset === 'mobile_compact') {
      return (['bubbles', 'carousel', 'grid', 'bento'] as const)[slot % 4];
    }
    return (['bubbles', 'bento', 'carousel', 'stacked_tilt', 'spotlight'] as const)[slot % 5];
  };

  const pickAngle = (slot: number): CollectionAngleStyle => {
    if (preset === 'dynamic_3d') {
      return (['perspective_3d', 'tilt_left', 'tilt_right', 'floating'] as const)[slot % 4];
    }
    if (preset === 'minimal_editorial') {
      return (['flat', 'zoom_frame', 'floating'] as const)[slot % 3];
    }
    if (preset === 'mobile_compact') {
      return (['flat', 'zoom_frame'] as const)[slot % 2];
    }
    return (['flat', 'floating', 'zoom_frame', 'tilt_left', 'perspective_3d'] as const)[slot % 5];
  };

  const generated: HomeCollectionItem[] = [];
  let slot = 0;

  // 1. Category visual bubbles
  if (uniqueCategories.length >= 2) {
    const catCards: HomeCollectionCard[] = uniqueCategories.slice(0, 8).map((cat) => {
      const sample = byCategory.get(cat)?.[0];
      return {
        id: generateCollectionId('cat'),
        targetType: 'category',
        targetId: cat,
        title: cat.slice(0, 80),
        subtitle: `${byCategory.get(cat)?.length || 0} items`,
        imageUrl: sample && isSafeCollectionImageUrl(sample.imageUrl) ? sample.imageUrl : undefined,
        focalPoint: 'center',
      };
    });
    generated.push({
      id: generateCollectionId('col'),
      enabled: true,
      title: 'Explore by Category',
      subtitle: 'Quick visual browsing across every department',
      badge: 'Quick Browse',
      layout: 'bubbles',
      angleStyle: preset === 'dynamic_3d' ? 'floating' : 'flat',
      imageFit: 'auto',
      aspectRatio: 'square',
      mobileAutoFit: true,
      desktopAutoFit: true,
      mobileCols: 3,
      desktopCols: 5,
      accentTheme: 'stone',
      cards: catCards,
      order: startOrder + generated.length,
      createdAtIso: nowIso,
    });
    slot++;
  }

  // 2. Signature Spotlight / Bento Showcase (top picks)
  if (activeProducts.length >= 2) {
    const sorted = [...activeProducts].sort((a, b) => {
      const discA = a.mrp > a.price ? (a.mrp - a.price) / a.mrp : 0;
      const discB = b.mrp > b.price ? (b.mrp - b.price) / b.mrp : 0;
      return discB - discA || (b.stock || 0) - (a.stock || 0);
    });
    generated.push({
      id: generateCollectionId('col'),
      enabled: true,
      title: 'Featured Visual Showcase',
      subtitle: 'Best-value products curated from your live catalog',
      badge: 'Best Picks',
      layout: pickLayout(slot),
      angleStyle: pickAngle(slot),
      imageFit: 'auto',
      aspectRatio: 'auto',
      mobileAutoFit: true,
      desktopAutoFit: true,
      mobileCols: 2,
      desktopCols: 4,
      accentTheme: 'emerald',
      ctaLabel: 'View Product',
      cards: sorted.slice(0, 5).map((p, idx) => cardFromProduct(p, idx === 0 ? 'Hero Pick' : undefined)),
      order: startOrder + generated.length,
      createdAtIso: nowIso,
    });
    slot++;
  }

  // 3. Multi-Angle Product Deck (different visual perspective)
  if (activeProducts.length >= 3) {
    const deckProducts = activeProducts.slice(0, 6);
    generated.push({
      id: generateCollectionId('col'),
      enabled: true,
      title: 'Multi-Angle Lookbook',
      subtitle: 'See popular items highlighted in tilted & 3D angles',
      badge: 'Lookbook',
      layout: preset === 'minimal_editorial' ? 'masonry' : 'stacked_tilt',
      angleStyle: preset === 'mobile_compact' ? 'zoom_frame' : 'tilt_left',
      imageFit: 'auto',
      aspectRatio: 'portrait',
      mobileAutoFit: true,
      desktopAutoFit: true,
      mobileCols: 2,
      desktopCols: 3,
      accentTheme: 'amber',
      cards: deckProducts.map((p, idx) => ({
        ...cardFromProduct(p),
        angleOverride:
          idx % 2 === 0 ? 'tilt_left' : 'tilt_right',
      })),
      order: startOrder + generated.length,
      createdAtIso: nowIso,
    });
    slot++;
  }

  // 4. Services Showcase (if services exist)
  if (activeServices.length > 0) {
    generated.push({
      id: generateCollectionId('col'),
      enabled: true,
      title: 'Book Expert Services',
      subtitle: 'Trusted on-demand & doorstep services',
      badge: 'Services',
      layout: activeServices.length >= 3 ? 'spotlight' : 'grid',
      angleStyle: preset === 'dynamic_3d' ? 'perspective_3d' : 'floating',
      imageFit: 'auto',
      aspectRatio: 'landscape',
      mobileAutoFit: true,
      desktopAutoFit: true,
      mobileCols: 1,
      desktopCols: 3,
      accentTheme: 'indigo',
      ctaLabel: 'Book Now',
      cards: activeServices.slice(0, 6).map(cardFromService),
      order: startOrder + generated.length,
      createdAtIso: nowIso,
    });
    slot++;
  }

  // 5. Carousel from first rich category
  const richCat = uniqueCategories.find((cat) => (byCategory.get(cat)?.length || 0) >= 2);
  if (richCat) {
    const items = byCategory.get(richCat) || [];
    generated.push({
      id: generateCollectionId('col'),
      enabled: true,
      title: `${richCat} Collection`,
      subtitle: `Explore top picks in ${richCat}`,
      badge: 'Trending',
      layout: 'carousel',
      angleStyle: pickAngle(slot),
      imageFit: 'auto',
      aspectRatio: 'square',
      mobileAutoFit: true,
      desktopAutoFit: true,
      mobileCols: 2,
      desktopCols: 4,
      accentTheme: 'rose',
      categoryFilter: richCat,
      cards: items.slice(0, 8).map((p) => cardFromProduct(p)),
      order: startOrder + generated.length,
      createdAtIso: nowIso,
    });
  }

  return generated.slice(0, MAX_HOME_COLLECTIONS);
}
