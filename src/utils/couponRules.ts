import { CartLine, Coupon, Customer, Order, Product } from '../types/commerce';
import { formatINR } from './commerceHelpers';

export interface CouponEvaluationContext {
  cart: CartLine[];
  pincode: string;
  stateName: string;
  distanceKm: number;
  userUid?: string | null;
  customerPhone?: string;
  matchedCustomer?: Customer | null;
  allOrders: Order[];
  now?: Date;
}

export interface CouponEvaluationResult {
  valid: boolean;
  reason?: string;
  discountAmount: number;
  eligibleSubtotal: number;
  eligibleQty: number;
}

export function normalizePhone10(raw?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export function parsePositiveIntList(raw: string, maxItems = 50): number[] {
  const seen = new Set<number>();
  raw
    .split(/[\s,;]+/)
    .map((part) => Math.floor(Number(part.trim())))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 10000)
    .forEach((n) => {
      if (seen.size < maxItems) seen.add(n);
    });
  return Array.from(seen).sort((a, b) => a - b);
}

export function parsePincodeList(raw: string, maxItems = 200): string[] {
  const seen = new Set<string>();
  raw
    .split(/[\s,;]+/)
    .map((p) => p.replace(/\D/g, ''))
    .filter((p) => p.length === 6)
    .forEach((p) => {
      if (seen.size < maxItems) seen.add(p);
    });
  return Array.from(seen);
}

export function isCouponExpired(validUntil?: string, now: Date = new Date()): boolean {
  const raw = (validUntil || '').trim();
  if (!raw) return false;
  // Treat YYYY-MM-DD as valid through the end of that day in local time
  const datePart = raw.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    const [y, m, d] = datePart.split('-').map(Number);
    const endOfDay = new Date(y, m - 1, d, 23, 59, 59, 999);
    return now.getTime() > endOfDay.getTime();
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return false;
  return now.getTime() > parsed.getTime();
}

export function getOrdinalLabel(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

export function countCouponRedemptions(couponCode: string, allOrders: Order[]): number {
  const target = couponCode.trim().toUpperCase();
  if (!target) return 0;
  return allOrders.filter(
    (o) =>
      o.status !== 'cancelled' &&
      (o.couponCode || '').trim().toUpperCase() === target,
  ).length;
}

export function countBuyerOrders(
  allOrders: Order[],
  userUid?: string | null,
  customerPhone?: string,
): number {
  const phone10 = normalizePhone10(customerPhone);
  return allOrders.filter((o) => {
    if (o.status === 'cancelled') return false;
    if (userUid && o.customerId === userUid) return true;
    if (phone10.length === 10 && normalizePhone10(o.customerPhone) === phone10) return true;
    return false;
  }).length;
}

export function evaluateCouponEligibility(
  coupon: Coupon,
  ctx: CouponEvaluationContext,
): CouponEvaluationResult {
  const now = ctx.now || new Date();

  if (!coupon.isActive) {
    return {
      valid: false,
      reason: 'This coupon is currently paused or inactive.',
      discountAmount: 0,
      eligibleSubtotal: 0,
      eligibleQty: 0,
    };
  }

  if (isCouponExpired(coupon.validUntil, now)) {
    return {
      valid: false,
      reason: `Coupon expired on ${coupon.validUntil}.`,
      discountAmount: 0,
      eligibleSubtotal: 0,
      eligibleQty: 0,
    };
  }

  if (coupon.maxTotalUses && coupon.maxTotalUses > 0) {
    const usedCount = countCouponRedemptions(coupon.code, ctx.allOrders);
    if (usedCount >= coupon.maxTotalUses) {
      return {
        valid: false,
        reason: `Coupon redemption limit reached (${coupon.maxTotalUses} customers max).`,
        discountAmount: 0,
        eligibleSubtotal: 0,
        eligibleQty: 0,
      };
    }
  }

  // Filter cart lines by selected products (if specified)
  const productFilter = coupon.applicableProductIds?.filter(Boolean) || [];
  const matchingLines =
    productFilter.length > 0
      ? ctx.cart.filter((line) => productFilter.includes(line.product.id))
      : ctx.cart;

  if (productFilter.length > 0 && matchingLines.length === 0) {
    return {
      valid: false,
      reason: 'This coupon only applies to selected products not currently in your bag.',
      discountAmount: 0,
      eligibleSubtotal: 0,
      eligibleQty: 0,
    };
  }

  const eligibleQty = matchingLines.reduce((sum, line) => sum + line.qty, 0);
  const eligibleSubtotal = matchingLines.reduce((sum, line) => {
    const variantPrice =
      line.variantLabel && line.product.variants?.length
        ? line.product.variants.find((v) => v.label === line.variantLabel)?.price
        : undefined;
    const unitPrice = typeof variantPrice === 'number' && variantPrice > 0 ? variantPrice : line.product.price;
    return sum + unitPrice * line.qty;
  }, 0);

  // Quantity checks
  if (coupon.minQuantity && coupon.minQuantity > 0 && eligibleQty < coupon.minQuantity) {
    return {
      valid: false,
      reason:
        productFilter.length > 0
          ? `Add at least ${coupon.minQuantity} qty of eligible product(s) to use this coupon.`
          : `Minimum quantity of ${coupon.minQuantity} items required.`,
      discountAmount: 0,
      eligibleSubtotal,
      eligibleQty,
    };
  }

  const allowedQtyList = coupon.allowedQuantities?.filter((n) => n > 0) || [];
  if (allowedQtyList.length > 0 && !allowedQtyList.includes(eligibleQty)) {
    return {
      valid: false,
      reason:
        productFilter.length > 0
          ? `Valid only when eligible product quantity is ${allowedQtyList.join(', ')} (currently ${eligibleQty}).`
          : `Valid only for quantity ${allowedQtyList.join(', ')} (currently ${eligibleQty}).`,
      discountAmount: 0,
      eligibleSubtotal,
      eligibleQty,
    };
  }

  // Min order amount check (on eligible items when product-scoped)
  if (coupon.minOrderAmount > 0 && eligibleSubtotal < coupon.minOrderAmount) {
    return {
      valid: false,
      reason:
        productFilter.length > 0
          ? `Eligible products subtotal must be at least ${formatINR(coupon.minOrderAmount)}.`
          : `Minimum order of ${formatINR(coupon.minOrderAmount)} required.`,
      discountAmount: 0,
      eligibleSubtotal,
      eligibleQty,
    };
  }

  // Pincode check
  const allowedPins = coupon.allowedPincodes?.filter(Boolean) || [];
  const buyerPin = (ctx.pincode || '').replace(/\D/g, '');
  if (allowedPins.length > 0) {
    if (!buyerPin || !allowedPins.includes(buyerPin)) {
      return {
        valid: false,
        reason: `Coupon valid only for selected pincodes (${allowedPins.slice(0, 4).join(', ')}${allowedPins.length > 4 ? '…' : ''}).`,
        discountAmount: 0,
        eligibleSubtotal,
        eligibleQty,
      };
    }
  }

  // State check
  const allowedStates = coupon.allowedStates?.filter(Boolean) || [];
  const buyerState = (ctx.stateName || '').trim().toLowerCase();
  if (allowedStates.length > 0) {
    const matched = allowedStates.some((st) => st.trim().toLowerCase() === buyerState);
    if (!matched) {
      return {
        valid: false,
        reason: `Coupon valid only in ${allowedStates.slice(0, 3).join(', ')}${allowedStates.length > 3 ? ` +${allowedStates.length - 3} more` : ''}.`,
        discountAmount: 0,
        eligibleSubtotal,
        eligibleQty,
      };
    }
  }

  // Distance check
  const dist = Number.isFinite(ctx.distanceKm) ? ctx.distanceKm : 0;
  if (typeof coupon.minDistanceKm === 'number' && coupon.minDistanceKm > 0 && dist < coupon.minDistanceKm) {
    return {
      valid: false,
      reason: `Coupon applies for deliveries ${coupon.minDistanceKm} km or farther (current: ${dist} km).`,
      discountAmount: 0,
      eligibleSubtotal,
      eligibleQty,
    };
  }
  if (typeof coupon.maxDistanceKm === 'number' && coupon.maxDistanceKm > 0 && dist > coupon.maxDistanceKm) {
    return {
      valid: false,
      reason: `Coupon applies only within ${coupon.maxDistanceKm} km radius (current: ${dist} km).`,
      discountAmount: 0,
      eligibleSubtotal,
      eligibleQty,
    };
  }

  // Specific customer targeting
  const allowedCustIds = coupon.allowedCustomerIds?.filter(Boolean) || [];
  if (allowedCustIds.length > 0) {
    const buyerPhone10 = normalizePhone10(ctx.customerPhone || ctx.matchedCustomer?.phone);
    const matchesCustomer = allowedCustIds.some((entry) => {
      if (ctx.matchedCustomer?.id && entry === ctx.matchedCustomer.id) return true;
      if (ctx.userUid && entry === ctx.userUid) return true;
      const entryPhone10 = normalizePhone10(entry);
      return entryPhone10.length === 10 && entryPhone10 === buyerPhone10;
    });
    if (!matchesCustomer) {
      return {
        valid: false,
        reason: 'This coupon is reserved for selected customers only.',
        discountAmount: 0,
        eligibleSubtotal,
        eligibleQty,
      };
    }
  }

  // Customer order-count targeting (1st, 2nd, 3rd, 4th, 5th, 6th, repeat)
  const orderMode = coupon.customerOrderMode || 'all';
  if (orderMode !== 'all') {
    const priorOrders = countBuyerOrders(ctx.allOrders, ctx.userUid, ctx.customerPhone);
    const nextOrderNum = priorOrders + 1;

    if (orderMode === 'first_order' && nextOrderNum !== 1) {
      return {
        valid: false,
        reason: 'Valid only for first-time customers (1st order).',
        discountAmount: 0,
        eligibleSubtotal,
        eligibleQty,
      };
    }

    if (orderMode === 'repeat') {
      const minPrev = Math.max(1, coupon.minCustomerOrders || 1);
      if (priorOrders < minPrev) {
        return {
          valid: false,
          reason: `Valid for repeat customers with at least ${minPrev} previous order(s).`,
          discountAmount: 0,
          eligibleSubtotal,
          eligibleQty,
        };
      }
    }

    if (orderMode === 'exact_orders') {
      const allowedNums = coupon.allowedOrderNumbers?.filter((n) => n >= 1) || [];
      if (allowedNums.length > 0 && !allowedNums.includes(nextOrderNum)) {
        const labels = allowedNums.map(getOrdinalLabel).join(', ');
        return {
          valid: false,
          reason: `Valid only on your ${labels} order (this is your ${getOrdinalLabel(nextOrderNum)} order).`,
          discountAmount: 0,
          eligibleSubtotal,
          eligibleQty,
        };
      }
    }
  }

  // Compute discount on eligible subtotal
  let discountAmount = 0;
  if (coupon.discountType === 'flat') {
    discountAmount = Math.min(coupon.discountValue, eligibleSubtotal);
  } else {
    const pct = (eligibleSubtotal * coupon.discountValue) / 100;
    const cap = coupon.maxDiscount > 0 ? coupon.maxDiscount : eligibleSubtotal;
    discountAmount = Math.round(Math.min(pct, cap));
  }

  return {
    valid: true,
    discountAmount: Math.max(0, Math.round(discountAmount * 100) / 100),
    eligibleSubtotal,
    eligibleQty,
  };
}

export function summarizeCouponRules(coupon: Coupon, products: Product[] = []): string[] {
  const tags: string[] = [];
  if (isCouponExpired(coupon.validUntil)) {
    tags.push('Expired');
  }
  if (coupon.allowedQuantities && coupon.allowedQuantities.length > 0) {
    tags.push(`Qty: ${coupon.allowedQuantities.join(', ')}`);
  } else if (coupon.minQuantity && coupon.minQuantity > 0) {
    tags.push(`Min Qty: ${coupon.minQuantity}`);
  }
  if (coupon.applicableProductIds && coupon.applicableProductIds.length > 0) {
    if (coupon.applicableProductIds.length === 1 && products.length > 0) {
      const prod = products.find((p) => p.id === coupon.applicableProductIds?.[0]);
      tags.push(prod ? `Product: ${prod.name.slice(0, 22)}` : '1 Product');
    } else {
      tags.push(`${coupon.applicableProductIds.length} Products`);
    }
  }
  if (coupon.allowedPincodes && coupon.allowedPincodes.length > 0) {
    tags.push(`Pin: ${coupon.allowedPincodes.slice(0, 2).join(', ')}${coupon.allowedPincodes.length > 2 ? ` +${coupon.allowedPincodes.length - 2}` : ''}`);
  }
  if (coupon.allowedStates && coupon.allowedStates.length > 0) {
    tags.push(`State: ${coupon.allowedStates.slice(0, 2).join(', ')}${coupon.allowedStates.length > 2 ? ` +${coupon.allowedStates.length - 2}` : ''}`);
  }
  if (
    (typeof coupon.minDistanceKm === 'number' && coupon.minDistanceKm > 0) ||
    (typeof coupon.maxDistanceKm === 'number' && coupon.maxDistanceKm > 0)
  ) {
    const minD = coupon.minDistanceKm || 0;
    const maxD = coupon.maxDistanceKm && coupon.maxDistanceKm > 0 ? `${coupon.maxDistanceKm}` : '∞';
    tags.push(`Dist: ${minD}–${maxD} km`);
  }
  if (coupon.customerOrderMode === 'first_order') {
    tags.push('1st Order Only');
  } else if (coupon.customerOrderMode === 'repeat') {
    tags.push(`Repeat (${coupon.minCustomerOrders || 1}+ prev)`);
  } else if (coupon.customerOrderMode === 'exact_orders' && coupon.allowedOrderNumbers?.length) {
    tags.push(`Order #: ${coupon.allowedOrderNumbers.map(getOrdinalLabel).join(', ')}`);
  }
  if (coupon.allowedCustomerIds && coupon.allowedCustomerIds.length > 0) {
    tags.push(`${coupon.allowedCustomerIds.length} Selected Customer${coupon.allowedCustomerIds.length > 1 ? 's' : ''}`);
  }
  if (coupon.maxTotalUses && coupon.maxTotalUses > 0) {
    tags.push(`Limit: ${coupon.maxTotalUses} uses`);
  }
  return tags;
}

export function stripUndefinedFields<T extends Record<string, unknown>>(obj: T): T {
  const out = {} as T;
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) {
      (out as Record<string, unknown>)[k] = v;
    }
  });
  return out;
}
