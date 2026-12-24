import {
  Coupon,
  Product,
  ProductBundle,
  ProductQuestion,
  ProductReview,
  PublicStoreSettings,
  ServiceOffering,
} from '../types/commerce';

const CACHE_KEY = 'vb_fast_catalog_v1';
const CACHE_VERSION = 1;
const MAX_CACHE_BYTES = 1_800_000;

export interface FastCatalogSnapshot {
  version: number;
  updatedAt: number;
  products: Product[];
  services: ServiceOffering[];
  coupons: Coupon[];
  publicSettings?: Partial<PublicStoreSettings>;
  productReviews?: ProductReview[];
  productQuestions?: ProductQuestion[];
  productBundles?: ProductBundle[];
}

export function readFastCatalogCache(): FastCatalogSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FastCatalogSnapshot>;
    if (parsed.version !== CACHE_VERSION || !Array.isArray(parsed.products)) {
      return null;
    }
    return {
      version: CACHE_VERSION,
      updatedAt: Number(parsed.updatedAt) || 0,
      products: parsed.products,
      services: Array.isArray(parsed.services) ? parsed.services : [],
      coupons: Array.isArray(parsed.coupons) ? parsed.coupons : [],
      publicSettings: parsed.publicSettings,
      productReviews: Array.isArray(parsed.productReviews) ? parsed.productReviews : [],
      productQuestions: Array.isArray(parsed.productQuestions) ? parsed.productQuestions : [],
      productBundles: Array.isArray(parsed.productBundles) ? parsed.productBundles : [],
    };
  } catch {
    return null;
  }
}

export function writeFastCatalogCache(
  snapshot: Omit<FastCatalogSnapshot, 'version' | 'updatedAt'>,
): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: FastCatalogSnapshot = {
      version: CACHE_VERSION,
      updatedAt: Date.now(),
      ...snapshot,
    };
    const serialized = JSON.stringify(payload);
    if (serialized.length <= MAX_CACHE_BYTES) {
      window.localStorage.setItem(CACHE_KEY, serialized);
      return;
    }
    // Trim reviews/questions first if cache nears browser localStorage limits
    const compact: FastCatalogSnapshot = {
      version: CACHE_VERSION,
      updatedAt: Date.now(),
      products: snapshot.products,
      services: snapshot.services,
      coupons: snapshot.coupons,
      publicSettings: snapshot.publicSettings,
      productBundles: snapshot.productBundles,
    };
    const compactSerialized = JSON.stringify(compact);
    if (compactSerialized.length <= MAX_CACHE_BYTES) {
      window.localStorage.setItem(CACHE_KEY, compactSerialized);
    }
  } catch {
    // Ignore storage quota or private-mode errors gracefully
  }
}
