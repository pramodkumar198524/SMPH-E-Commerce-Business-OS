import { WholesaleTier } from '../types/commerce';

const STORAGE_KEY = 'vb_wholesale_tiers_v1';
export const WHOLESALE_TIERS_EVENT = 'vb-wholesale-tiers-updated';

export const DEFAULT_WHOLESALE_TIERS: WholesaleTier[] = [
  {
    id: 'retail',
    name: 'Retail',
    minTotalQty: 1,
    discountPercent: 0,
    description: 'Standard MRP / selling price for single-unit orders',
  },
  {
    id: 'silver',
    name: 'Silver Wholesale',
    minTotalQty: 5,
    discountPercent: 8,
    description: '8% bulk slab on 5+ total units across cart or POS bill',
  },
  {
    id: 'gold',
    name: 'Gold Distributor',
    minTotalQty: 12,
    discountPercent: 15,
    description: '15% distributor slab on 12+ total units across cart or POS bill',
  },
];

export function loadWholesaleTiers(): WholesaleTier[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WHOLESALE_TIERS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_WHOLESALE_TIERS;
    const cleaned: WholesaleTier[] = parsed
      .filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string')
      .map((t) => ({
        id: String(t.id).slice(0, 32),
        name: String(t.name).slice(0, 48),
        minTotalQty: Math.max(1, Math.floor(Number(t.minTotalQty) || 1)),
        discountPercent: Math.max(0, Math.min(60, Number(t.discountPercent) || 0)),
        description: String(t.description || '').slice(0, 140),
      }))
      .sort((a, b) => a.minTotalQty - b.minTotalQty);
    return cleaned.length > 0 ? cleaned : DEFAULT_WHOLESALE_TIERS;
  } catch {
    return DEFAULT_WHOLESALE_TIERS;
  }
}

export function saveWholesaleTiers(tiers: WholesaleTier[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tiers));
    window.dispatchEvent(new CustomEvent(WHOLESALE_TIERS_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function resolveWholesaleTier(
  totalQty: number,
  tiers: WholesaleTier[],
  forcedTierId?: string | 'auto',
): WholesaleTier | null {
  if (!tiers.length || totalQty <= 0) return null;
  if (forcedTierId && forcedTierId !== 'auto') {
    const match = tiers.find((t) => t.id === forcedTierId);
    return match || null;
  }
  const eligible = tiers
    .filter((t) => totalQty >= t.minTotalQty)
    .sort((a, b) => b.minTotalQty - a.minTotalQty || b.discountPercent - a.discountPercent);
  return eligible[0] || null;
}

export function computeWholesaleDiscount(
  grossSubtotal: number,
  totalQty: number,
  tiers: WholesaleTier[],
  forcedTierId?: string | 'auto',
): { tier: WholesaleTier | null; discountAmount: number } {
  const tier = resolveWholesaleTier(totalQty, tiers, forcedTierId);
  if (!tier || tier.discountPercent <= 0 || grossSubtotal <= 0) {
    return { tier, discountAmount: 0 };
  }
  const discountAmount = Math.round(((grossSubtotal * tier.discountPercent) / 100) * 100) / 100;
  return { tier, discountAmount };
}
