import { Product } from '../types/commerce';
import { isCouponExpired } from './couponRules';

export type BogoRewardType = 'free_item' | 'free_gift_value';

export interface BogoOffer {
  id: string;
  title: string;
  isActive: boolean;
  buyProductId: string; // empty string = any product in cart
  buyQty: number;
  rewardType: BogoRewardType;
  rewardProductId: string;
  rewardQty: number;
  rewardGiftName: string;
  rewardValue: number; // INR value used for free_gift_value or fallback
  validUntil: string;
}

export interface OfferCartItem {
  product: Product;
  qty: number;
  unitPrice?: number;
}

export interface BogoEvaluation {
  offer: BogoOffer | null;
  discountAmount: number;
  setsEarned: number;
  freeQty: number;
  giftLabel: string;
}

export interface BestDiscountResult {
  source: 'coupon' | 'wholesale' | 'bogo' | 'none';
  amount: number;
  label: string;
  skippedOffers: string[];
}

const STORAGE_KEY = 'vb_bogo_offers_v1';
export const BOGO_OFFERS_EVENT = 'vb-bogo-offers-updated';

export const DEFAULT_BOGO_OFFERS: BogoOffer[] = [];

export function loadBogoOffers(): BogoOffer[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_BOGO_OFFERS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_BOGO_OFFERS;
    return parsed
      .filter((item) => item && typeof item.id === 'string' && typeof item.title === 'string')
      .map((item) => ({
        id: String(item.id).slice(0, 48),
        title: String(item.title).slice(0, 100),
        isActive: Boolean(item.isActive),
        buyProductId: String(item.buyProductId || ''),
        buyQty: Math.max(1, Math.floor(Number(item.buyQty) || 1)),
        rewardType: item.rewardType === 'free_gift_value' ? 'free_gift_value' : 'free_item',
        rewardProductId: String(item.rewardProductId || ''),
        rewardQty: Math.max(1, Math.floor(Number(item.rewardQty) || 1)),
        rewardGiftName: String(item.rewardGiftName || '').slice(0, 80),
        rewardValue: Math.max(0, Number(item.rewardValue) || 0),
        validUntil: String(item.validUntil || ''),
      }));
  } catch {
    return DEFAULT_BOGO_OFFERS;
  }
}

export function saveBogoOffers(offers: BogoOffer[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(offers));
    window.dispatchEvent(new CustomEvent(BOGO_OFFERS_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function evaluateBestBogoOffer(
  offers: BogoOffer[],
  cartItems: OfferCartItem[],
  allProducts: Product[],
): BogoEvaluation {
  const empty: BogoEvaluation = {
    offer: null,
    discountAmount: 0,
    setsEarned: 0,
    freeQty: 0,
    giftLabel: '',
  };
  if (offers.length === 0 || cartItems.length === 0) return empty;

  const cartGross = cartItems.reduce(
    (sum, item) => sum + (item.unitPrice ?? item.product.price) * item.qty,
    0,
  );
  if (cartGross <= 0) return empty;

  let best = empty;

  for (const offer of offers) {
    if (!offer.isActive) continue;
    if (offer.validUntil && isCouponExpired(offer.validUntil)) continue;

    const matchingLines = offer.buyProductId
      ? cartItems.filter((i) => i.product.id === offer.buyProductId)
      : cartItems;
    const totalQualifyingQty = matchingLines.reduce((sum, i) => sum + i.qty, 0);
    if (totalQualifyingQty < offer.buyQty) continue;

    const setsEarned = Math.floor(totalQualifyingQty / offer.buyQty);
    if (setsEarned <= 0) continue;

    let discountAmount = 0;
    let freeQty = 0;
    let giftLabel = '';

    if (offer.rewardType === 'free_item') {
      const rewardProd = offer.rewardProductId
        ? allProducts.find((p) => p.id === offer.rewardProductId)
        : matchingLines[0]?.product;
      const unitVal = rewardProd
        ? rewardProd.price
        : matchingLines.reduce((min, l) => Math.min(min, l.unitPrice ?? l.product.price), Infinity);
      const safeUnitVal = Number.isFinite(unitVal) && unitVal > 0 ? unitVal : 0;
      freeQty = offer.rewardQty * setsEarned;
      discountAmount = Math.min(cartGross, Math.round(safeUnitVal * freeQty * 100) / 100);
      giftLabel = rewardProd
        ? `${freeQty}x ${rewardProd.name} Free`
        : `${freeQty} Free Item(s)`;
    } else {
      freeQty = setsEarned;
      discountAmount = Math.min(cartGross, Math.round(offer.rewardValue * setsEarned * 100) / 100);
      giftLabel = offer.rewardGiftName
        ? `${offer.rewardGiftName} (₹${offer.rewardValue})`
        : `Free Gift ₹${discountAmount}`;
    }

    if (discountAmount > best.discountAmount) {
      best = {
        offer,
        discountAmount,
        setsEarned,
        freeQty,
        giftLabel,
      };
    }
  }

  return best;
}

export function pickBestSingleDiscount(params: {
  couponDiscount: number;
  couponLabel?: string;
  wholesaleDiscount: number;
  wholesaleLabel?: string;
  bogoDiscount: number;
  bogoLabel?: string;
}): BestDiscountResult {
  const candidates: { source: 'coupon' | 'wholesale' | 'bogo'; amount: number; label: string }[] = (
    [
      {
        source: 'coupon' as const,
        amount: Math.max(0, Math.round((params.couponDiscount || 0) * 100) / 100),
        label: params.couponLabel || 'Coupon Offer',
      },
      {
        source: 'wholesale' as const,
        amount: Math.max(0, Math.round((params.wholesaleDiscount || 0) * 100) / 100),
        label: params.wholesaleLabel || 'Wholesale Slab',
      },
      {
        source: 'bogo' as const,
        amount: Math.max(0, Math.round((params.bogoDiscount || 0) * 100) / 100),
        label: params.bogoLabel || 'Buy X Get Y / Gift',
      },
    ]
  ).filter((c) => c.amount > 0);

  if (candidates.length === 0) {
    return { source: 'none', amount: 0, label: '', skippedOffers: [] };
  }

  candidates.sort((a, b) => b.amount - a.amount);
  const winner = candidates[0];
  const skippedOffers = candidates.slice(1).map((c) => `${c.label} (₹${c.amount})`);
  return {
    source: winner.source,
    amount: winner.amount,
    label: winner.label,
    skippedOffers,
  };
}
