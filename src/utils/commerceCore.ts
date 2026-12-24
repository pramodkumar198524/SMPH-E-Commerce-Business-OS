import {
  Customer,
  ExpenseEntry,
  Order,
  OrderItem,
  PaymentCustomizationRules,
  PaymentVisibilityPolicy,
  Product,
  PublicStoreSettings,
  StockLocation,
  SubscriptionFrequency,
} from '../types/commerce';
import {
  loadLocalOrderSoundConfig,
  OrderSoundConfig,
  startOrderAlertPlayback,
} from './orderSoundConfig';

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || `id_${Date.now()}`;
}

export function generateOrderNumber(): string {
  const randomPart = Math.floor(1000 + Math.random() * 9000);
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `VB-${yy}${mm}${dd}-${randomPart}`;
}

export function generateAwbNumber(courier: string): string {
  const prefix = courier.replace(/[^A-Z]/gi, '').slice(0, 3).toUpperCase() || 'AWB';
  const digits = Math.floor(100000000 + Math.random() * 900000000);
  return `${prefix}${digits}`;
}

/**
 * Plays the configured order-received alert ringtone (custom synth, URL, or uploaded audio)
 * with timer duration, loop, and volume settings.
 */
export function playOrderAlertSound(configOverride?: Partial<OrderSoundConfig> | null): void {
  try {
    const cfg = configOverride || loadLocalOrderSoundConfig();
    void startOrderAlertPlayback(cfg, { isPreview: false });
  } catch {
    // Ignore autoplay blocks gracefully
  }
}

/**
 * Synthesizes a clear 2-cycle doorstep ding-dong bell chime via Web Audio API when rider reaches drop location
 */
export function playDoorbellArrivalSound(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const chimes = [
      { freq: 987.77, delay: 0, duration: 0.45 }, // B5 Ding
      { freq: 783.99, delay: 0.24, duration: 0.6 }, // G5 Dong
      { freq: 987.77, delay: 0.72, duration: 0.45 }, // B5 Ding
      { freq: 783.99, delay: 0.96, duration: 0.75 }, // G5 Dong
    ];
    chimes.forEach((c) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(c.freq, ctx.currentTime + c.delay);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + c.delay);
      gain.gain.exponentialRampToValueAtTime(0.28, ctx.currentTime + c.delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + c.delay + c.duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + c.delay);
      osc.stop(ctx.currentTime + c.delay + c.duration + 0.04);
    });
  } catch {
    // Ignore autoplay blocks gracefully
  }
}

/**
 * Estimates delivery distance from store pincode to customer pincode (deterministic Indian postal zone math)
 */
export function estimateDistanceKm(originPincode: string, destPincode: string): number {
  const p1 = parseInt(originPincode.slice(0, 6), 10);
  const p2 = parseInt(destPincode.slice(0, 6), 10);
  if (!Number.isFinite(p1) || !Number.isFinite(p2)) return 15;
  if (p1 === p2) return 4;
  if (originPincode.slice(0, 3) === destPincode.slice(0, 3)) {
    return Math.max(5, Math.min(35, Math.abs(p1 - p2)));
  }
  if (originPincode[0] === destPincode[0]) {
    return Math.min(320, 45 + Math.round(Math.abs(p1 - p2) / 180));
  }
  const regionDelta = Math.abs(parseInt(originPincode[0], 10) - parseInt(destPincode[0], 10));
  return Math.min(2400, 350 + regionDelta * 290 + (Math.abs(p1 - p2) % 180));
}

export interface ZoneCheckResult {
  serviceable: boolean;
  distanceKm: number;
  shippingFee: number;
  reason: string;
}

export function checkDeliveryEligibility(
  settings: PublicStoreSettings,
  pincode: string,
  state: string,
  subtotal: number,
  explicitDistanceKm?: number,
): ZoneCheckResult {
  const cleanPin = pincode.trim();
  if (!/^[0-9]{6}$/.test(cleanPin)) {
    return {
      serviceable: false,
      distanceKm: 0,
      shippingFee: settings.baseShippingFee,
      reason: 'Enter a valid 6-digit Indian pincode.',
    };
  }

  const distanceKm =
    typeof explicitDistanceKm === 'number' && explicitDistanceKm > 0
      ? explicitDistanceKm
      : estimateDistanceKm(settings.storePincode, cleanPin);

  const pinExplicitlyAllowed =
    settings.allowedPincodes.length === 0 || settings.allowedPincodes.includes(cleanPin);
  const stateAllowed =
    settings.allowedStates.length === 0 ||
    settings.allowedStates.some((s) => s.toLowerCase() === state.trim().toLowerCase());

  if (!stateAllowed && !pinExplicitlyAllowed) {
    return {
      serviceable: false,
      distanceKm,
      shippingFee: settings.baseShippingFee,
      reason: `Delivery is currently not enabled for ${state || 'this state'} (${cleanPin}).`,
    };
  }

  if (distanceKm > settings.maxDeliveryRadiusKm) {
    return {
      serviceable: false,
      distanceKm,
      shippingFee: settings.baseShippingFee,
      reason: `Estimated distance (${distanceKm} km) exceeds store delivery limit of ${settings.maxDeliveryRadiusKm} km.`,
    };
  }

  const freeShipping = subtotal >= settings.freeShippingAbove;
  const distanceSurcharge = distanceKm > 500 ? 60 : distanceKm > 100 ? 30 : 0;
  const shippingFee = freeShipping ? 0 : settings.baseShippingFee + distanceSurcharge;

  return {
    serviceable: true,
    distanceKm,
    shippingFee,
    reason: freeShipping
      ? `Serviceable (${distanceKm} km from ${settings.storeCity}) · Free shipping unlocked`
      : `Serviceable (${distanceKm} km from ${settings.storeCity}) · Delivery charge ${formatINR(shippingFee)}`,
  };
}

export function normalizePaymentRules(
  rules?: Partial<PaymentCustomizationRules>,
): PaymentCustomizationRules {
  return {
    categoryPolicies: rules?.categoryPolicies || {},
    pincodePolicies: rules?.pincodePolicies || {},
    codMaxDistanceKm: Math.max(0, Number(rules?.codMaxDistanceKm) || 0),
    onlineMinDistanceKm: Math.max(0, Number(rules?.onlineMinDistanceKm) || 0),
    onlineMaxDistanceKm: Math.max(0, Number(rules?.onlineMaxDistanceKm) || 0),
    buyerPolicies: {
      guest: rules?.buyerPolicies?.guest || 'both',
      newBuyer: rules?.buyerPolicies?.newBuyer || 'both',
      repeatBuyer: rules?.buyerPolicies?.repeatBuyer || 'both',
      vipBuyer: rules?.buyerPolicies?.vipBuyer || 'both',
      vipMinSpend: Math.max(0, Number(rules?.buyerPolicies?.vipMinSpend ?? 5000) || 0),
    },
  };
}

export type BuyerTierKey = 'guest' | 'newBuyer' | 'repeatBuyer' | 'vipBuyer' | 'custom';

export interface PaymentEligibilityContext {
  categories: string[];
  pincode: string;
  distanceKm: number;
  isSignedIn: boolean;
  previousOrdersCount: number;
  lifetimeSpend: number;
  matchedCustomer?: Customer | null;
  buyerTierOverride?: 'guest' | 'newBuyer' | 'repeatBuyer' | 'vipBuyer';
}

export interface PaymentEligibilityResult {
  allowCod: boolean;
  allowOnline: boolean;
  allowPartial: boolean;
  buyerTier: BuyerTierKey;
  buyerTierLabel: string;
  reasons: string[];
}

export function evaluatePaymentOptions(
  settings: PublicStoreSettings,
  ctx: PaymentEligibilityContext,
): PaymentEligibilityResult {
  const rules = normalizePaymentRules(settings.paymentRules);
  let allowCod = Boolean(settings.codEnabled);
  let allowOnline = Boolean(settings.onlinePaymentEnabled);
  const reasons: string[] = [];

  if (!settings.codEnabled) {
    reasons.push('COD is disabled globally in store settings.');
  }
  if (!settings.onlinePaymentEnabled) {
    reasons.push('Online payment is disabled globally in store settings.');
  }

  const applyPolicy = (policy: PaymentVisibilityPolicy, label: string) => {
    if (policy === 'online_only') {
      if (allowCod) {
        allowCod = false;
        reasons.push(`${label}: Online Payment only (COD hidden).`);
      }
    } else if (policy === 'cod_only') {
      if (allowOnline) {
        allowOnline = false;
        reasons.push(`${label}: COD only (Online Payment hidden).`);
      }
    }
  };

  // 1. Determine Buyer Tier & Individual Buyer Override
  let buyerTier: BuyerTierKey = 'guest';
  let buyerTierLabel = 'Guest Buyer';

  const customPolicy = ctx.matchedCustomer?.paymentPolicy;
  if (customPolicy && customPolicy !== 'default') {
    buyerTier = 'custom';
    buyerTierLabel = `Custom Buyer (${ctx.matchedCustomer?.name || 'CRM'})`;
    if (customPolicy === 'both') {
      reasons.push(
        `Custom buyer override for ${ctx.matchedCustomer?.name || 'this customer'}: Both COD & Online enabled.`,
      );
      return {
        allowCod: Boolean(settings.codEnabled),
        allowOnline: Boolean(settings.onlinePaymentEnabled),
        allowPartial:
          Boolean(settings.partialPaymentEnabled) &&
          Boolean(settings.codEnabled) &&
          Boolean(settings.onlinePaymentEnabled),
        buyerTier,
        buyerTierLabel,
        reasons,
      };
    }
    applyPolicy(customPolicy, `Buyer rule (${ctx.matchedCustomer?.name || 'CRM'})`);
  } else {
    if (ctx.buyerTierOverride) {
      buyerTier = ctx.buyerTierOverride;
    } else if (!ctx.isSignedIn) {
      buyerTier = 'guest';
    } else if (ctx.lifetimeSpend >= rules.buyerPolicies.vipMinSpend && rules.buyerPolicies.vipMinSpend > 0) {
      buyerTier = 'vipBuyer';
    } else if (ctx.previousOrdersCount > 0) {
      buyerTier = 'repeatBuyer';
    } else {
      buyerTier = 'newBuyer';
    }

    const tierLabels: Record<'guest' | 'newBuyer' | 'repeatBuyer' | 'vipBuyer', string> = {
      guest: 'Guest Buyer',
      newBuyer: 'First-Time Buyer',
      repeatBuyer: 'Repeat Buyer',
      vipBuyer: `VIP Buyer (≥ ${formatINR(rules.buyerPolicies.vipMinSpend)})`,
    };
    buyerTierLabel = tierLabels[buyerTier];
    const buyerPolicy = rules.buyerPolicies[buyerTier];
    applyPolicy(buyerPolicy, `Buyer tier (${buyerTierLabel})`);
  }

  // 2. Category Rules
  const uniqueCategories = Array.from(new Set(ctx.categories.filter(Boolean)));
  uniqueCategories.forEach((cat) => {
    const catPolicy = rules.categoryPolicies[cat];
    if (catPolicy && catPolicy !== 'both') {
      applyPolicy(catPolicy, `Category "${cat}"`);
    }
  });

  // 3. Pincode Rules
  const cleanPin = ctx.pincode.trim();
  if (/^[0-9]{6}$/.test(cleanPin)) {
    const pinPolicy = rules.pincodePolicies[cleanPin];
    if (pinPolicy && pinPolicy !== 'both') {
      applyPolicy(pinPolicy, `Pincode ${cleanPin}`);
    }
  }

  // 4. Distance Rules
  if (ctx.distanceKm > 0) {
    if (rules.codMaxDistanceKm > 0 && ctx.distanceKm > rules.codMaxDistanceKm && allowCod) {
      allowCod = false;
      reasons.push(
        `Distance (${ctx.distanceKm} km) exceeds COD limit of ${rules.codMaxDistanceKm} km.`,
      );
    }
    if (rules.onlineMinDistanceKm > 0 && ctx.distanceKm < rules.onlineMinDistanceKm && allowOnline) {
      allowOnline = false;
      reasons.push(
        `Online payment starts from ${rules.onlineMinDistanceKm} km (current: ${ctx.distanceKm} km).`,
      );
    }
    if (rules.onlineMaxDistanceKm > 0 && ctx.distanceKm > rules.onlineMaxDistanceKm && allowOnline) {
      allowOnline = false;
      reasons.push(
        `Distance (${ctx.distanceKm} km) exceeds Online payment limit of ${rules.onlineMaxDistanceKm} km.`,
      );
    }
  }

  const allowPartial = Boolean(settings.partialPaymentEnabled) && allowCod && allowOnline;

  return {
    allowCod,
    allowOnline,
    allowPartial,
    buyerTier,
    buyerTierLabel,
    reasons,
  };
}

export function calculateCartGst(
  items: { price: number; qty: number; gstRate: number }[],
  discountTotal: number,
) {
  const grossTotal = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  let taxableSubtotal = 0;
  let gstTotal = 0;

  items.forEach((item) => {
    const lineGross = item.price * item.qty;
    const shareOfDiscount = grossTotal > 0 ? (lineGross / grossTotal) * discountTotal : 0;
    const discountedGross = Math.max(0, lineGross - shareOfDiscount);
    const divisor = 1 + item.gstRate / 100;
    const taxable = discountedGross / divisor;
    taxableSubtotal += taxable;
    gstTotal += discountedGross - taxable;
  });

  return {
    grossTotal: Math.round(grossTotal * 100) / 100,
    taxableSubtotal: Math.round(taxableSubtotal * 100) / 100,
    gstTotal: Math.round(gstTotal * 100) / 100,
  };
}

export function buildWhatsAppLink(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, '');
  const formatted = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${formatted}?text=${encodeURIComponent(text)}`;
}

export function buildWhatsAppOrderText(
  storeName: string,
  items: OrderItem[],
  grandTotal: number,
  customerName: string,
  address: string,
  pincode: string,
  paymentMethod: string,
): string {
  const lines = items
    .map((i, idx) => `${idx + 1}. ${i.name} x${i.qty} — Rs.${i.lineTotal.toFixed(0)}`)
    .join('\n');
  return [
    `Namaste ${storeName}! I would like to place an order:`,
    '',
    lines,
    '',
    `Total Payable: Rs.${grandTotal.toFixed(2)} (Incl. GST)`,
    `Payment Mode: ${paymentMethod.toUpperCase()}`,
    `Customer: ${customerName || 'Store Visitor'}`,
    `Address: ${address || 'Will share location'}, Pincode: ${pincode || '-'}`,
  ].join('\n');
}


export interface DeliveryEtaResult {
  minDays: number;
  maxDays: number;
  label: string;
  dateRangeText: string;
}

/**
 * Estimates delivery day range from distance in km for storefront pincode checks
 */
export function estimateDeliveryDays(distanceKm: number): DeliveryEtaResult {
  let minDays = 1;
  let maxDays = 2;
  let label = 'Express Local';

  if (distanceKm <= 25) {
    minDays = 0;
    maxDays = 1;
    label = 'Same / Next Day';
  } else if (distanceKm <= 120) {
    minDays = 1;
    maxDays = 2;
    label = 'Fast Regional';
  } else if (distanceKm <= 500) {
    minDays = 2;
    maxDays = 4;
    label = 'Standard Surface';
  } else if (distanceKm <= 1200) {
    minDays = 4;
    maxDays = 6;
    label = 'Inter-State Air/Surface';
  } else {
    minDays = 5;
    maxDays = 8;
    label = 'Pan-India Courier';
  }

  const fmt = (daysAhead: number) => {
    const d = new Date();
    d.setDate(d.getDate() + daysAhead);
    return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  };

  const dateRangeText = minDays === 0 ? `Today – ${fmt(maxDays)}` : `${fmt(minDays)} – ${fmt(maxDays)}`;

  return { minDays, maxDays, label, dateRangeText };
}

/**
 * Safely parses a Firestore Timestamp, Date, or ISO string into a JS Date
 */
export function parseOrderDate(value: Order['createdAt']): Date {
  if (!value) return new Date();
  if (value instanceof Date) return value;
  if (typeof value === 'string') {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }
  if (typeof value === 'object' && 'toDate' in value && typeof value.toDate === 'function') {
    return value.toDate();
  }
  return new Date();
}


export function getEffectiveUnitPrice(
  product: Product,
  qty: number,
  variantLabel?: string,
): { unitPrice: number; mrp: number; appliedSlabMinQty?: number; variantLabel?: string } {
  const variant =
    variantLabel && Array.isArray(product.variants)
      ? product.variants.find((v) => v.label === variantLabel)
      : undefined;

  let basePrice = variant ? Number(variant.price) || product.price : product.price;
  const baseMrp = variant && variant.mrp ? Number(variant.mrp) : product.mrp;
  let appliedSlabMinQty: number | undefined;

  if (!variant && Array.isArray(product.wholesaleSlabs) && product.wholesaleSlabs.length > 0) {
    const matched = product.wholesaleSlabs
      .filter((s) => Number.isFinite(s.minQty) && Number.isFinite(s.price) && s.minQty > 0 && qty >= s.minQty)
      .sort((a, b) => b.minQty - a.minQty)[0];
    if (matched && matched.price > 0 && matched.price < basePrice) {
      basePrice = Number(matched.price);
      appliedSlabMinQty = matched.minQty;
    }
  } else if (variant && Array.isArray(product.wholesaleSlabs) && product.wholesaleSlabs.length > 0) {
    // Apply proportional slab discount if wholesale slabs exist below base retail price
    const matched = product.wholesaleSlabs
      .filter((s) => Number.isFinite(s.minQty) && Number.isFinite(s.price) && s.minQty > 0 && qty >= s.minQty)
      .sort((a, b) => b.minQty - a.minQty)[0];
    if (matched && product.price > 0 && matched.price < product.price) {
      const ratio = matched.price / product.price;
      basePrice = Math.round(basePrice * ratio * 100) / 100;
      appliedSlabMinQty = matched.minQty;
    }
  }

  return {
    unitPrice: Math.max(0, Number(basePrice.toFixed(2))),
    mrp: Math.max(basePrice, Number(baseMrp.toFixed(2))),
    appliedSlabMinQty,
    variantLabel: variant?.label,
  };
}


export const EXPENSE_CATEGORY_LABELS: Record<ExpenseEntry['category'], string> = {
  purchase_bill: 'Purchase Bill',
  rent: 'Shop Rent',
  electricity: 'Electricity / Utility',
  salary: 'Staff Salary',
  packaging: 'Packaging',
  transport: 'Transport / Freight',
  other: 'Other Expense',
};

export const DEFAULT_DELIVERY_TIME_SLOTS = [
  'Morning (9 AM – 12 PM)',
  'Afternoon (12 PM – 4 PM)',
  'Evening (4 PM – 8 PM)',
];


export function makeReferralCode(uid: string): string {
  const clean = (uid || 'STORE').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const suffix = clean.slice(0, 6).padEnd(6, 'X');
  return `REF-${suffix}`;
}

export const SUBSCRIPTION_FREQUENCY_LABELS: Record<SubscriptionFrequency, string> = {
  daily: 'Daily',
  alternate_days: 'Every 2 Days',
  weekly: 'Weekly',
  biweekly: 'Every 2 Weeks',
  monthly: 'Monthly',
};

export function computeNextDeliveryDate(
  baseDateStr: string,
  frequency: SubscriptionFrequency,
): string {
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(baseDateStr)
    ? new Date(`${baseDateStr}T12:00:00`)
    : new Date();
  if (Number.isNaN(parsed.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + 1);
    return fallback.toISOString().slice(0, 10);
  }
  if (frequency === 'daily') parsed.setDate(parsed.getDate() + 1);
  else if (frequency === 'alternate_days') parsed.setDate(parsed.getDate() + 2);
  else if (frequency === 'weekly') parsed.setDate(parsed.getDate() + 7);
  else if (frequency === 'biweekly') parsed.setDate(parsed.getDate() + 14);
  else parsed.setMonth(parsed.getMonth() + 1);
  return parsed.toISOString().slice(0, 10);
}

export function computeWarrantyExpiry(baseDate: Order['createdAt'] | string | Date, months: number): string {
  const safeMonths = Math.max(0, Math.round(Number(months) || 0));
  if (safeMonths <= 0) return '';
  const dt = baseDate instanceof Date
    ? new Date(baseDate.getTime())
    : typeof baseDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(baseDate)
      ? new Date(`${baseDate.slice(0, 10)}T00:00:00`)
      : parseOrderDate(baseDate as Order['createdAt']);
  if (Number.isNaN(dt.getTime())) return '';
  dt.setMonth(dt.getMonth() + safeMonths);
  return dt.toISOString().slice(0, 10);
}

export function getStockLocationLabel(loc: StockLocation): string {
  return loc === 'godown' ? 'Godown' : 'Main Shop';
}

export function getProductSplitStock(product: Product): { shopStock: number; godownStock: number } {
  const hasExplicit =
    typeof product.shopStock === 'number' && Number.isFinite(product.shopStock) ||
    typeof product.godownStock === 'number' && Number.isFinite(product.godownStock);
  if (!hasExplicit) {
    return { shopStock: Math.max(0, Math.round(product.stock || 0)), godownStock: 0 };
  }
  const shop = Math.max(0, Math.round(product.shopStock ?? 0));
  const godown = Math.max(0, Math.round(product.godownStock ?? 0));
  return { shopStock: shop, godownStock: godown };
}

export interface VipTierInfo {
  tier: 'Platinum' | 'Gold' | 'Silver' | 'Regular';
  discountPct: number;
  freeDelivery: boolean;
  badgeCls: string;
}

export function computeVipTier(lifetimeSpend: number): VipTierInfo {
  if (lifetimeSpend >= 50000) {
    return {
      tier: 'Platinum',
      discountPct: 5,
      freeDelivery: true,
      badgeCls: 'bg-slate-900 text-amber-300 border-slate-700',
    };
  }
  if (lifetimeSpend >= 20000) {
    return {
      tier: 'Gold',
      discountPct: 3,
      freeDelivery: true,
      badgeCls: 'bg-amber-50 text-amber-900 border-amber-300',
    };
  }
  if (lifetimeSpend >= 7500) {
    return {
      tier: 'Silver',
      discountPct: 1,
      freeDelivery: false,
      badgeCls: 'bg-stone-100 text-stone-800 border-stone-300',
    };
  }
  return {
    tier: 'Regular',
    discountPct: 0,
    freeDelivery: false,
    badgeCls: 'bg-white text-stone-500 border-stone-200',
  };
}
