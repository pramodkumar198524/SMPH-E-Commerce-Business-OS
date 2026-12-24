import { Product } from '../types/commerce';

export type LinkMatchMode = 'product' | 'category' | 'keyword' | 'manual' | 'all_smart';
export type PriceAdjustmentType = 'exact' | 'percent_markup' | 'flat_add';

export interface ExtractedLinkItem {
  title: string;
  price: number | null;
  mrp: number | null;
  stock: number | null;
  inStock: boolean | null;
  sku: string;
  category: string;
  imageUrl: string;
  availabilityText: string;
  itemUrl: string;
  updatedHint: string;
}

export interface LinkExtractionResponse {
  sourceUrl: string;
  pageTitle: string;
  pageDescription: string;
  pageModifiedHint: string;
  extractedAtIso: string;
  extractionMethod: 'structured_html' | 'gemini_url_context' | 'hybrid';
  summary: string;
  items: ExtractedLinkItem[];
}

export interface LinkWatcherRule {
  id: string;
  label: string;
  url: string;
  enabled: boolean;
  matchMode: LinkMatchMode;
  targetCategories: string[];
  targetProductIds: string[];
  keywords: string[];
  updatePrice: boolean;
  updateMrp: boolean;
  updateStock: boolean;
  priceAdjustmentType: PriceAdjustmentType;
  priceAdjustmentValue: number;
  autoSyncEnabled: boolean;
  autoSyncMinutes: number;
  autoImportNewProducts?: boolean;
  lastCheckedAt?: string;
  lastChangedAt?: string;
  lastExtractedPrice?: number;
  lastExtractedStock?: number;
  lastExtractedTitle?: string;
  lastExtractedSummary?: string;
  lastMatchedCount?: number;
  lastStatus: 'idle' | 'ok' | 'changed' | 'error';
  lastError?: string;
}

export interface LinkSyncChangeItem {
  productId: string;
  productName: string;
  sku: string;
  category: string;
  matchReason: string;
  oldPrice: number;
  newPrice: number;
  oldMrp: number;
  newMrp: number;
  oldStock: number;
  newStock: number;
  sourceLabel: string;
  sourceUrl: string;
  changeType?: 'updated' | 'imported';
}

export interface LinkSyncActivityLog {
  id: string;
  watcherId: string;
  watcherLabel: string;
  sourceUrl: string;
  mode: 'auto' | 'manual';
  changes: LinkSyncChangeItem[];
  summary: string;
  isRead: boolean;
  createdAtIso: string;
}

export interface LinkSyncPopupConfig {
  enabled: boolean;
  title: string;
  showOldVsNewPrice: boolean;
  showStockChanges: boolean;
  showMatchReason: boolean;
  showSourceLink: boolean;
  showTimestamp: boolean;
  autoSound: boolean;
}

export const DEFAULT_LINK_SYNC_POPUP_CONFIG: LinkSyncPopupConfig = {
  enabled: true,
  title: 'ऑटो-अपडेट सूचना: प्राइस/स्टॉक परिवर्तन',
  showOldVsNewPrice: true,
  showStockChanges: true,
  showMatchReason: true,
  showSourceLink: true,
  showTimestamp: true,
  autoSound: true,
};

export const MATCH_MODE_LABELS: Record<LinkMatchMode, string> = {
  all_smart: 'स्मार्ट ऑल (प्रोडक्ट + कैटेगरी + कीवर्ड)',
  product: 'प्रोडक्ट के हिसाब से',
  category: 'कैटेगरी के हिसाब से',
  keyword: 'कीवर्ड / मिलता-जुलता टाइटल',
  manual: 'केवल मैन्युअल सेलेक्ट',
};

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'pack', 'pcs', 'piece', 'set', 'new', 'best',
  'buy', 'online', 'india', 'price', 'original', 'quality', 'genuine', 'of', 'in', 'to', 'a', 'an',
]);

export function normalizeTokens(text: string): string[] {
  return Array.from(
    new Set(
      (text || '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2 && !STOP_WORDS.has(t)),
    ),
  );
}

export function computeTitleSimilarity(a: string, b: string): number {
  const ta = normalizeTokens(a);
  const tb = normalizeTokens(b);
  if (ta.length === 0 || tb.length === 0) return 0;

  const setB = new Set(tb);
  let overlap = 0;
  for (const tok of ta) {
    if (setB.has(tok) || tb.some((x) => x.length >= 4 && (x.includes(tok) || tok.includes(x)))) {
      overlap += 1;
    }
  }
  const union = new Set([...ta, ...tb]).size;
  return union > 0 ? overlap / union : 0;
}

export function computeAdjustedPrice(
  basePrice: number,
  adjustmentType: PriceAdjustmentType,
  adjustmentValue: number,
): number {
  const safeBase = Math.max(0, Number(basePrice) || 0);
  const val = Number(adjustmentValue) || 0;
  if (adjustmentType === 'percent_markup') {
    return Math.max(0, Math.round(safeBase * (1 + val / 100)));
  }
  if (adjustmentType === 'flat_add') {
    return Math.max(0, Math.round(safeBase + val));
  }
  return Math.max(0, Math.round(safeBase));
}

export interface ProductMatchCandidate {
  product: Product;
  extractedItem: ExtractedLinkItem;
  matchReason: string;
  score: number;
  proposedPrice: number;
  proposedMrp: number;
  proposedStock: number;
  hasChange: boolean;
}

export function matchProductsForRule(
  rule: Pick<
    LinkWatcherRule,
    | 'matchMode'
    | 'targetCategories'
    | 'targetProductIds'
    | 'keywords'
    | 'updatePrice'
    | 'updateMrp'
    | 'updateStock'
    | 'priceAdjustmentType'
    | 'priceAdjustmentValue'
  >,
  extractedItems: ExtractedLinkItem[],
  products: Product[],
  manualOverrideProductIds?: string[],
): ProductMatchCandidate[] {
  const items = extractedItems.length > 0 ? extractedItems : [];
  if (items.length === 0 || products.length === 0) return [];

  const targetProdSet = new Set(
    manualOverrideProductIds && manualOverrideProductIds.length > 0
      ? manualOverrideProductIds
      : rule.targetProductIds || [],
  );
  const targetCatSet = new Set((rule.targetCategories || []).map((c) => c.trim().toLowerCase()));
  const kwList = (rule.keywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean);
  const bestByProduct = new Map<string, ProductMatchCandidate>();

  const consider = (product: Product, item: ExtractedLinkItem, reason: string, score: number) => {
    const newPrice =
      rule.updatePrice && item.price !== null && item.price > 0
        ? computeAdjustedPrice(item.price, rule.priceAdjustmentType, rule.priceAdjustmentValue)
        : product.price;
    const rawMrp =
      item.mrp !== null && item.mrp > 0
        ? computeAdjustedPrice(item.mrp, rule.priceAdjustmentType, rule.priceAdjustmentValue)
        : product.mrp;
    const newMrp =
      rule.updateMrp && rawMrp > 0 ? Math.max(rawMrp, newPrice) : Math.max(product.mrp, newPrice);

    let newStock = product.stock;
    if (rule.updateStock) {
      if (item.stock !== null && item.stock >= 0) {
        newStock = Math.round(item.stock);
      } else if (item.inStock === false) {
        newStock = 0;
      } else if (item.inStock === true && product.stock === 0) {
        newStock = 10;
      }
    }

    const hasChange =
      Math.round(newPrice) !== Math.round(product.price) ||
      Math.round(newMrp) !== Math.round(product.mrp) ||
      Math.round(newStock) !== Math.round(product.stock);

    const existing = bestByProduct.get(product.id);
    if (!existing || score > existing.score) {
      bestByProduct.set(product.id, {
        product,
        extractedItem: item,
        matchReason: reason,
        score,
        proposedPrice: Math.round(newPrice),
        proposedMrp: Math.round(newMrp),
        proposedStock: Math.round(newStock),
        hasChange,
      });
    }
  };

  for (const product of products) {
    const prodCatLower = (product.category || '').trim().toLowerCase();
    const prodTitleLower = (product.name || '').trim().toLowerCase();
    const prodSkuLower = (product.sku || '').trim().toLowerCase();

    for (const item of items) {
      const itemSkuLower = (item.sku || '').trim().toLowerCase();
      const itemCatLower = (item.category || '').trim().toLowerCase();
      const itemUrlNorm = (item.itemUrl || '').trim().toLowerCase();
      const prodUrlNorm = (product.sourceUrl || '').trim().toLowerCase();
      const titleSim = computeTitleSimilarity(product.name, item.title);

      if (manualOverrideProductIds && manualOverrideProductIds.length > 0) {
        if (targetProdSet.has(product.id)) {
          consider(product, item, 'मैन्युअल', 1.0 + titleSim);
        }
        continue;
      }

      if (prodUrlNorm && itemUrlNorm && prodUrlNorm === itemUrlNorm) {
        consider(product, item, 'लिंक्ड पेज', 1.5 + titleSim);
        continue;
      }

      if (rule.matchMode === 'manual') {
        if (targetProdSet.has(product.id)) {
          consider(product, item, 'मैन्युअल', 1.0 + titleSim);
        }
        continue;
      }

      if (rule.matchMode === 'product') {
        if (targetProdSet.has(product.id) || (itemSkuLower && prodSkuLower && itemSkuLower === prodSkuLower)) {
          consider(product, item, 'प्रोडक्ट', 1.0 + titleSim);
        }
        continue;
      }

      if (rule.matchMode === 'category') {
        if (
          targetCatSet.has(prodCatLower) ||
          (targetCatSet.size === 0 && itemCatLower && prodCatLower === itemCatLower)
        ) {
          consider(product, item, 'कैटेगरी', 0.8 + titleSim);
        }
        continue;
      }

      if (rule.matchMode === 'keyword') {
        const kwHit = kwList.some(
          (kw) => prodTitleLower.includes(kw) || (item.title || '').toLowerCase().includes(kw) && titleSim >= 0.15,
        );
        if (kwHit || titleSim >= 0.3) {
          consider(product, item, 'कीवर्ड/टाइटल', Math.max(titleSim, kwHit ? 0.55 : 0));
        }
        continue;
      }

      // all_smart
      if (targetProdSet.has(product.id)) {
        consider(product, item, 'प्रोडक्ट', 1.2 + titleSim);
      } else if (itemSkuLower && prodSkuLower && itemSkuLower === prodSkuLower) {
        consider(product, item, 'प्रोडक्ट (SKU)', 1.15);
      } else if (targetCatSet.has(prodCatLower)) {
        consider(product, item, 'कैटेगरी', 0.85 + titleSim);
      } else {
        const kwHit = kwList.some((kw) => prodTitleLower.includes(kw));
        if (kwHit || titleSim >= 0.32) {
          consider(product, item, 'कीवर्ड/टाइटल', Math.max(titleSim, kwHit ? 0.6 : 0));
        }
      }
    }
  }

  return Array.from(bestByProduct.values()).sort((a, b) => b.score - a.score);
}

export function sanitizeLinkWatcher(raw: LinkWatcherRule): Record<string, unknown> {
  return {
    id: raw.id,
    label: raw.label.slice(0, 120),
    url: raw.url.slice(0, 500),
    enabled: Boolean(raw.enabled),
    matchMode: raw.matchMode,
    targetCategories: (raw.targetCategories || []).slice(0, 30),
    targetProductIds: (raw.targetProductIds || []).slice(0, 100),
    keywords: (raw.keywords || []).slice(0, 30),
    updatePrice: Boolean(raw.updatePrice),
    updateMrp: Boolean(raw.updateMrp),
    updateStock: Boolean(raw.updateStock),
    priceAdjustmentType: raw.priceAdjustmentType,
    priceAdjustmentValue: Number.isFinite(Number(raw.priceAdjustmentValue))
      ? Number(raw.priceAdjustmentValue)
      : 0,
    autoSyncEnabled: Boolean(raw.autoSyncEnabled),
    autoSyncMinutes: Math.min(1440, Math.max(5, Math.round(Number(raw.autoSyncMinutes) || 60))),
    autoImportNewProducts: Boolean(raw.autoImportNewProducts),
    lastCheckedAt: raw.lastCheckedAt || '',
    lastChangedAt: raw.lastChangedAt || '',
    ...(typeof raw.lastExtractedPrice === 'number' && Number.isFinite(raw.lastExtractedPrice)
      ? { lastExtractedPrice: raw.lastExtractedPrice }
      : {}),
    ...(typeof raw.lastExtractedStock === 'number' && Number.isFinite(raw.lastExtractedStock)
      ? { lastExtractedStock: raw.lastExtractedStock }
      : {}),
    lastExtractedTitle: (raw.lastExtractedTitle || '').slice(0, 160),
    lastExtractedSummary: (raw.lastExtractedSummary || '').slice(0, 280),
    ...(typeof raw.lastMatchedCount === 'number' && Number.isFinite(raw.lastMatchedCount)
      ? { lastMatchedCount: Math.max(0, Math.round(raw.lastMatchedCount)) }
      : {}),
    lastStatus: raw.lastStatus || 'idle',
    lastError: (raw.lastError || '').slice(0, 240),
  };
}

function stableSlug(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
}

function simpleHash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) {
    h = (h * 33) ^ text.charCodeAt(i);
  }
  return (h >>> 0).toString(36).slice(0, 7);
}

export function makeProductIdFromExtracted(item: ExtractedLinkItem, sourceUrl: string): string {
  const key = (item.sku || item.itemUrl || `${sourceUrl}|${item.title}`).trim().toLowerCase();
  const slug = stableSlug(item.sku || item.title) || 'item';
  return `prod_lk_${slug}_${simpleHash(key)}`.slice(0, 60);
}

export function makeSkuFromExtracted(item: ExtractedLinkItem, index = 0): string {
  const clean = (item.sku || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '-').slice(0, 32);
  if (clean.length >= 2) return clean;
  const slug = (item.title || 'ITEM').toUpperCase().replace(/[^A-Z0-9]+/g, '').slice(0, 8) || 'ITEM';
  return `LK-${slug}-${simpleHash(`${item.title}|${index}`).toUpperCase().slice(0, 5)}`.slice(0, 32);
}

export function findExistingProductForExtractedItem(
  item: ExtractedLinkItem,
  products: Product[],
): Product | undefined {
  const itemUrl = (item.itemUrl || '').trim().toLowerCase();
  const itemSku = (item.sku || '').trim().toLowerCase();
  if (itemUrl) {
    const byUrl = products.find((p) => (p.sourceUrl || '').trim().toLowerCase() === itemUrl);
    if (byUrl) return byUrl;
  }
  if (itemSku) {
    const bySku = products.find((p) => (p.sku || '').trim().toLowerCase() === itemSku);
    if (bySku) return bySku;
  }
  let best: Product | undefined;
  let bestScore = 0;
  for (const p of products) {
    const score = computeTitleSimilarity(p.name, item.title);
    if (score >= 0.78 && score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}
