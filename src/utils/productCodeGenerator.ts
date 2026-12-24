import { Product } from '../types/commerce';
import { sanitizeId } from './commerceHelpers';

export interface ProductCodePrefs {
  skuPrefix: string;
  idPrefix: string;
  includeCategoryInSku: boolean;
  autoGenerateOnSave: boolean;
}

export const DEFAULT_PRODUCT_CODE_PREFS: ProductCodePrefs = {
  skuPrefix: 'VB',
  idPrefix: 'prod',
  includeCategoryInSku: true,
  autoGenerateOnSave: true,
};

const STORAGE_KEY = 'vb_product_code_prefs_v1';
const ASIN_ALPHABET = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // excludes ambiguous I and O

export function loadProductCodePrefs(): ProductCodePrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_PRODUCT_CODE_PREFS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PRODUCT_CODE_PREFS };
    const parsed = JSON.parse(raw) as Partial<ProductCodePrefs>;
    return {
      skuPrefix: cleanPrefix(parsed.skuPrefix, 'VB', 6, true),
      idPrefix: cleanPrefix(parsed.idPrefix, 'prod', 10, false),
      includeCategoryInSku: parsed.includeCategoryInSku !== false,
      autoGenerateOnSave: parsed.autoGenerateOnSave !== false,
    };
  } catch {
    return { ...DEFAULT_PRODUCT_CODE_PREFS };
  }
}

export function saveProductCodePrefs(prefs: ProductCodePrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

function cleanPrefix(raw: unknown, fallback: string, maxLen: number, upper: boolean): string {
  const cleaned = String(raw ?? '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, maxLen);
  if (!cleaned) return fallback;
  return upper ? cleaned.toUpperCase() : cleaned.toLowerCase();
}

function getCategoryToken(category?: string): string {
  const alpha = String(category || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase();
  if (!alpha) return 'GEN';
  return alpha.slice(0, 3).padEnd(3, 'X');
}

function randomChars(length: number, alphabet: string): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

/**
 * Generates a unique 10-character Amazon-style ASIN (e.g. B0K7M4P9X2)
 */
export function generateAsin(existingCodes: Set<string>): string {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const candidate = `B0${randomChars(8, ASIN_ALPHABET)}`;
    if (!existingCodes.has(candidate.toUpperCase())) {
      return candidate;
    }
  }
  return `B0${Date.now().toString(36).toUpperCase().slice(-8).padStart(8, '0')}`;
}

/**
 * Generates a unique sequential SKU (e.g. VB-KIT-014)
 */
export function generateSku(
  existingSkus: Set<string>,
  options?: {
    category?: string;
    prefs?: ProductCodePrefs;
  },
): string {
  const prefs = options?.prefs ?? DEFAULT_PRODUCT_CODE_PREFS;
  const prefix = cleanPrefix(prefs.skuPrefix, 'VB', 6, true);
  const catToken = getCategoryToken(options?.category);
  const base = prefs.includeCategoryInSku ? `${prefix}-${catToken}` : prefix;
  const escBase = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matcher = new RegExp(`^${escBase}-(\\d+)$`, 'i');

  let maxNum = 0;
  existingSkus.forEach((sku) => {
    const m = sku.trim().match(matcher);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  });

  for (let next = maxNum + 1; next < maxNum + 500; next += 1) {
    const numStr = String(next).padStart(3, '0');
    const candidate = `${base}-${numStr}`.slice(0, 40);
    if (!existingSkus.has(candidate.toUpperCase())) {
      return candidate;
    }
  }

  return `${base}-${randomChars(4, ASIN_ALPHABET)}`.slice(0, 40);
}

/**
 * Generates a unique Firestore-safe Product ID (e.g. prod_vb-kit-014 or prod_kit_8f42)
 */
export function generateProductId(
  existingIds: Set<string>,
  options?: {
    sku?: string;
    category?: string;
    prefs?: ProductCodePrefs;
  },
): string {
  const prefs = options?.prefs ?? DEFAULT_PRODUCT_CODE_PREFS;
  const idPrefix = cleanPrefix(prefs.idPrefix, 'prod', 10, false);

  if (options?.sku && options.sku.trim().length >= 2) {
    const fromSku = sanitizeId(`${idPrefix}_${options.sku.trim().toLowerCase()}`);
    if (fromSku && !existingIds.has(fromSku)) {
      return fromSku;
    }
  }

  const catPart = getCategoryToken(options?.category).toLowerCase();
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const rand = randomChars(5, '0123456789abcdefghijklmnopqrstuvwxyz');
    const candidate = sanitizeId(`${idPrefix}_${catPart}_${rand}`);
    if (candidate && !existingIds.has(candidate)) {
      return candidate;
    }
  }

  return sanitizeId(`${idPrefix}_${Date.now().toString(36)}`);
}

export function buildExistingCodeSets(products: Product[]): {
  ids: Set<string>;
  skus: Set<string>;
  asins: Set<string>;
} {
  const ids = new Set<string>();
  const skus = new Set<string>();
  const asins = new Set<string>();

  products.forEach((p) => {
    if (p.id) ids.add(p.id.trim());
    if (p.sku) skus.add(p.sku.trim().toUpperCase());
    if (p.esinCode) asins.add(p.esinCode.trim().toUpperCase());
  });

  return { ids, skus, asins };
}

export function generateFullCodeBundle(
  products: Product[],
  options?: {
    category?: string;
    prefs?: ProductCodePrefs;
    currentSku?: string;
    currentId?: string;
    currentAsin?: string;
    overwriteAll?: boolean;
  },
): { id: string; sku: string; asin: string } {
  const prefs = options?.prefs ?? DEFAULT_PRODUCT_CODE_PREFS;
  const sets = buildExistingCodeSets(products);

  const sku =
    !options?.overwriteAll && options?.currentSku?.trim()
      ? options.currentSku.trim().toUpperCase()
      : generateSku(sets.skus, { category: options?.category, prefs });
  sets.skus.add(sku.toUpperCase());

  const id =
    !options?.overwriteAll && options?.currentId?.trim()
      ? sanitizeId(options.currentId.trim())
      : generateProductId(sets.ids, { sku, category: options?.category, prefs });
  sets.ids.add(id);

  const asin =
    !options?.overwriteAll && options?.currentAsin?.trim()
      ? options.currentAsin.trim().toUpperCase()
      : generateAsin(sets.asins);
  sets.asins.add(asin.toUpperCase());

  return { id, sku, asin };
}

export function fillMissingCodesForProducts<
  T extends Omit<Product, 'createdAt' | 'updatedAt'>,
>(
  items: T[],
  existingProducts: Product[],
  prefs: ProductCodePrefs = DEFAULT_PRODUCT_CODE_PREFS,
): {
  updated: T[];
  changedItems: T[];
  counts: { id: number; sku: number; asin: number };
} {
  const sets = buildExistingCodeSets(existingProducts);
  items.forEach((item) => {
    if (item.id?.trim()) sets.ids.add(item.id.trim());
    if (item.sku?.trim()) sets.skus.add(item.sku.trim().toUpperCase());
    if (item.esinCode?.trim()) sets.asins.add(item.esinCode.trim().toUpperCase());
  });

  const counts = { id: 0, sku: 0, asin: 0 };
  const changedItems: T[] = [];

  const updated = items.map((item) => {
    let changed = false;
    let nextSku = (item.sku || '').trim();
    let nextId = (item.id || '').trim();
    let nextAsin = (item.esinCode || '').trim();

    if (nextSku.length < 2) {
      nextSku = generateSku(sets.skus, { category: item.category, prefs });
      sets.skus.add(nextSku.toUpperCase());
      counts.sku += 1;
      changed = true;
    }

    if (nextId.length < 3 || !/^[a-zA-Z0-9_-]+$/.test(nextId)) {
      nextId = generateProductId(sets.ids, { sku: nextSku, category: item.category, prefs });
      sets.ids.add(nextId);
      counts.id += 1;
      changed = true;
    }

    if (nextAsin.length < 2) {
      nextAsin = generateAsin(sets.asins);
      sets.asins.add(nextAsin.toUpperCase());
      counts.asin += 1;
      changed = true;
    }

    const nextItem = changed
      ? ({ ...item, id: nextId, sku: nextSku.toUpperCase(), esinCode: nextAsin.toUpperCase() } as T)
      : item;
    if (changed) changedItems.push(nextItem);
    return nextItem;
  });

  return { updated, changedItems, counts };
}
