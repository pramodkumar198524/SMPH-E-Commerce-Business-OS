import { Product, PublicStoreSettings } from '../types/commerce';
import { estimateDistanceKm, formatINR } from './commerceCore';

export interface DistanceChargeSlab {
  id: string;
  minKm: number;
  maxKm: number;
  flatCharge: number;
  perKmRate: number;
}

export interface PincodeChargeRule {
  id: string;
  pincodeOrPrefix: string; // 3 to 6 digits (exact 6-digit overrides prefix)
  charge: number;
  label?: string;
}

export interface StateChargeRule {
  id: string;
  state: string;
  charge: number;
}

export interface WeightChargeSlab {
  id: string;
  minKg: number;
  maxKg: number;
  charge: number;
}

export interface DimensionChargeRule {
  id: string;
  minVolumetricKg: number;
  maxVolumetricKg: number;
  surcharge: number;
}

export interface DeliveryChargeRules {
  enabled: boolean;
  useFreeAboveWithRules: boolean;
  freeAboveSubtotal: number;
  baseCharge: number;
  volumetricDivisor: number; // Standard Indian courier formula: (L * W * H cm) / 5000 = kg
  defaultItemWeightKg: number;
  defaultLengthCm: number;
  defaultWidthCm: number;
  defaultHeightCm: number;
  perExtraKgRate: number;
  distanceSlabs: DistanceChargeSlab[];
  pincodeRules: PincodeChargeRule[];
  stateRules: StateChargeRule[];
  weightSlabs: WeightChargeSlab[];
  dimensionRules: DimensionChargeRule[];
}

export interface DeliveryChargeItemInput {
  productId?: string;
  qty: number;
  weightKg?: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
}

export interface DeliveryChargeInput {
  settings: PublicStoreSettings;
  rules: DeliveryChargeRules;
  pincode: string;
  state: string;
  subtotal: number;
  explicitDistanceKm?: number;
  items?: DeliveryChargeItemInput[];
  productsCatalog?: Product[];
  actualWeightKgOverride?: number;
  lengthCmOverride?: number;
  widthCmOverride?: number;
  heightCmOverride?: number;
}

export interface DeliveryChargeBreakdown {
  totalFee: number;
  freeShippingApplied: boolean;
  distanceKm: number;
  actualWeightKg: number;
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  baseComponent: number;
  zoneComponent: number;
  distanceComponent: number;
  weightComponent: number;
  dimensionComponent: number;
  matchedLabels: string[];
  breakdownLines: string[];
}

const STORAGE_KEY = 'vb_delivery_charge_rules_v1';
export const DELIVERY_RULES_EVENT = 'vb-delivery-charge-rules-updated';

export const DEFAULT_DELIVERY_CHARGE_RULES: DeliveryChargeRules = {
  enabled: true,
  useFreeAboveWithRules: false,
  freeAboveSubtotal: 999,
  baseCharge: 40,
  volumetricDivisor: 5000,
  defaultItemWeightKg: 0.5,
  defaultLengthCm: 15,
  defaultWidthCm: 12,
  defaultHeightCm: 8,
  perExtraKgRate: 25,
  distanceSlabs: [
    { id: 'dist_local', minKm: 0, maxKm: 15, flatCharge: 0, perKmRate: 0 },
    { id: 'dist_city', minKm: 15, maxKm: 100, flatCharge: 25, perKmRate: 0 },
    { id: 'dist_region', minKm: 100, maxKm: 500, flatCharge: 50, perKmRate: 0 },
    { id: 'dist_national', minKm: 500, maxKm: 3000, flatCharge: 90, perKmRate: 0 },
  ],
  pincodeRules: [],
  stateRules: [],
  weightSlabs: [
    { id: 'wt_05', minKg: 0, maxKg: 1, charge: 0 },
    { id: 'wt_1_3', minKg: 1, maxKg: 3, charge: 30 },
    { id: 'wt_3_5', minKg: 3, maxKg: 5, charge: 60 },
    { id: 'wt_5_10', minKg: 5, maxKg: 10, charge: 110 },
  ],
  dimensionRules: [
    { id: 'dim_std', minVolumetricKg: 0, maxVolumetricKg: 2, surcharge: 0 },
    { id: 'dim_bulky', minVolumetricKg: 2, maxVolumetricKg: 5, surcharge: 40 },
    { id: 'dim_oversize', minVolumetricKg: 5, maxVolumetricKg: 20, surcharge: 90 },
  ],
};

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function normalizeDeliveryChargeRules(raw: unknown): DeliveryChargeRules {
  if (!raw || typeof raw !== 'object') return DEFAULT_DELIVERY_CHARGE_RULES;
  const parsed = raw as Partial<DeliveryChargeRules>;
  return {
    enabled: parsed.enabled ?? DEFAULT_DELIVERY_CHARGE_RULES.enabled,
    useFreeAboveWithRules: Boolean(parsed.useFreeAboveWithRules),
    freeAboveSubtotal: Math.max(
      0,
      Number(parsed.freeAboveSubtotal ?? DEFAULT_DELIVERY_CHARGE_RULES.freeAboveSubtotal) || 0,
    ),
    baseCharge: Math.max(
      0,
      Number(parsed.baseCharge ?? DEFAULT_DELIVERY_CHARGE_RULES.baseCharge) || 0,
    ),
    volumetricDivisor: Math.max(
      500,
      Number(parsed.volumetricDivisor ?? DEFAULT_DELIVERY_CHARGE_RULES.volumetricDivisor) || 5000,
    ),
    defaultItemWeightKg: Math.max(
      0.05,
      Number(parsed.defaultItemWeightKg ?? DEFAULT_DELIVERY_CHARGE_RULES.defaultItemWeightKg) || 0.5,
    ),
    defaultLengthCm: Math.max(
      1,
      Number(parsed.defaultLengthCm ?? DEFAULT_DELIVERY_CHARGE_RULES.defaultLengthCm) || 15,
    ),
    defaultWidthCm: Math.max(
      1,
      Number(parsed.defaultWidthCm ?? DEFAULT_DELIVERY_CHARGE_RULES.defaultWidthCm) || 12,
    ),
    defaultHeightCm: Math.max(
      1,
      Number(parsed.defaultHeightCm ?? DEFAULT_DELIVERY_CHARGE_RULES.defaultHeightCm) || 8,
    ),
    perExtraKgRate: Math.max(
      0,
      Number(parsed.perExtraKgRate ?? DEFAULT_DELIVERY_CHARGE_RULES.perExtraKgRate) || 0,
    ),
    distanceSlabs: Array.isArray(parsed.distanceSlabs)
      ? parsed.distanceSlabs
          .filter((s) => s && typeof s.id === 'string')
          .map((s) => ({
            id: String(s.id),
            minKm: Math.max(0, Number(s.minKm) || 0),
            maxKm: Math.max(0, Number(s.maxKm) || 0),
            flatCharge: Math.max(0, Number(s.flatCharge) || 0),
            perKmRate: Math.max(0, Number(s.perKmRate) || 0),
          }))
      : DEFAULT_DELIVERY_CHARGE_RULES.distanceSlabs,
    pincodeRules: Array.isArray(parsed.pincodeRules)
      ? parsed.pincodeRules
          .filter((p) => p && typeof p.id === 'string' && typeof p.pincodeOrPrefix === 'string')
          .map((p) => ({
            id: String(p.id),
            pincodeOrPrefix: String(p.pincodeOrPrefix).replace(/\D/g, '').slice(0, 6),
            charge: Math.max(0, Number(p.charge) || 0),
            ...(p.label ? { label: String(p.label).slice(0, 60) } : {}),
          }))
      : [],
    stateRules: Array.isArray(parsed.stateRules)
      ? parsed.stateRules
          .filter((s) => s && typeof s.id === 'string' && typeof s.state === 'string')
          .map((s) => ({
            id: String(s.id),
            state: String(s.state).trim(),
            charge: Math.max(0, Number(s.charge) || 0),
          }))
      : [],
    weightSlabs: Array.isArray(parsed.weightSlabs)
      ? parsed.weightSlabs
          .filter((w) => w && typeof w.id === 'string')
          .map((w) => ({
            id: String(w.id),
            minKg: Math.max(0, Number(w.minKg) || 0),
            maxKg: Math.max(0, Number(w.maxKg) || 0),
            charge: Math.max(0, Number(w.charge) || 0),
          }))
      : DEFAULT_DELIVERY_CHARGE_RULES.weightSlabs,
    dimensionRules: Array.isArray(parsed.dimensionRules)
      ? parsed.dimensionRules
          .filter((d) => d && typeof d.id === 'string')
          .map((d) => ({
            id: String(d.id),
            minVolumetricKg: Math.max(0, Number(d.minVolumetricKg) || 0),
            maxVolumetricKg: Math.max(0, Number(d.maxVolumetricKg) || 0),
            surcharge: Math.max(0, Number(d.surcharge) || 0),
          }))
      : DEFAULT_DELIVERY_CHARGE_RULES.dimensionRules,
  };
}

export function loadDeliveryChargeRules(): DeliveryChargeRules {
  if (typeof window === 'undefined') return DEFAULT_DELIVERY_CHARGE_RULES;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DELIVERY_CHARGE_RULES;
    return normalizeDeliveryChargeRules(JSON.parse(raw));
  } catch {
    return DEFAULT_DELIVERY_CHARGE_RULES;
  }
}

export function saveDeliveryChargeRules(rules: DeliveryChargeRules): DeliveryChargeRules {
  const normalized = normalizeDeliveryChargeRules(rules);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent(DELIVERY_RULES_EVENT));
    } catch {
      // ignore storage errors
    }
  }
  return normalized;
}

export function hydrateDeliveryChargeRules(raw: unknown): DeliveryChargeRules | null {
  if (!raw || typeof raw !== 'object') return null;
  return saveDeliveryChargeRules(raw as DeliveryChargeRules);
}

export function estimateParcelMetrics(
  rules: DeliveryChargeRules,
  items?: DeliveryChargeItemInput[],
  productsCatalog?: Product[],
): { actualWeightKg: number; volumetricWeightKg: number; lengthCm: number; widthCm: number; heightCm: number } {
  const safeItems = Array.isArray(items) && items.length > 0 ? items : [];
  if (safeItems.length === 0) {
    const vol = (rules.defaultLengthCm * rules.defaultWidthCm * rules.defaultHeightCm) / rules.volumetricDivisor;
    return {
      actualWeightKg: round2(rules.defaultItemWeightKg),
      volumetricWeightKg: round2(vol),
      lengthCm: rules.defaultLengthCm,
      widthCm: rules.defaultWidthCm,
      heightCm: rules.defaultHeightCm,
    };
  }

  let totalWeight = 0;
  let totalVolumeCm3 = 0;
  let maxL = rules.defaultLengthCm;
  let maxW = rules.defaultWidthCm;
  let stackedH = 0;

  for (const item of safeItems) {
    const qty = Math.max(1, Number(item.qty) || 1);
    const catalogProd =
      item.productId && productsCatalog
        ? productsCatalog.find((p) => p.id === item.productId)
        : undefined;
    const wt = Math.max(0.05, Number(item.weightKg ?? catalogProd?.weightKg ?? rules.defaultItemWeightKg) || rules.defaultItemWeightKg);
    const l = Math.max(1, Number(item.lengthCm ?? catalogProd?.lengthCm ?? rules.defaultLengthCm) || rules.defaultLengthCm);
    const w = Math.max(1, Number(item.widthCm ?? catalogProd?.widthCm ?? rules.defaultWidthCm) || rules.defaultWidthCm);
    const h = Math.max(1, Number(item.heightCm ?? catalogProd?.heightCm ?? rules.defaultHeightCm) || rules.defaultHeightCm);

    totalWeight += wt * qty;
    totalVolumeCm3 += l * w * h * qty;
    maxL = Math.max(maxL, l);
    maxW = Math.max(maxW, w);
    stackedH += h * Math.min(qty, 5);
  }

  return {
    actualWeightKg: round2(totalWeight),
    volumetricWeightKg: round2(totalVolumeCm3 / rules.volumetricDivisor),
    lengthCm: Math.round(maxL),
    widthCm: Math.round(maxW),
    heightCm: Math.max(1, Math.round(stackedH)),
  };
}

export function calculateDeliveryCharge(input: DeliveryChargeInput): DeliveryChargeBreakdown {
  const { settings, rules, pincode, state, subtotal, explicitDistanceKm } = input;
  const cleanPin = (pincode || '').replace(/\D/g, '').slice(0, 6);
  const distanceKm =
    typeof explicitDistanceKm === 'number' && explicitDistanceKm > 0
      ? round2(explicitDistanceKm)
      : /^[0-9]{6}$/.test(cleanPin)
        ? estimateDistanceKm(settings.storePincode, cleanPin)
        : 0;

  const estimated = estimateParcelMetrics(rules, input.items, input.productsCatalog);
  const actualWeightKg =
    typeof input.actualWeightKgOverride === 'number' && input.actualWeightKgOverride > 0
      ? round2(input.actualWeightKgOverride)
      : estimated.actualWeightKg;

  const hasManualDims =
    typeof input.lengthCmOverride === 'number' &&
    input.lengthCmOverride > 0 &&
    typeof input.widthCmOverride === 'number' &&
    input.widthCmOverride > 0 &&
    typeof input.heightCmOverride === 'number' &&
    input.heightCmOverride > 0;

  const volumetricWeightKg = hasManualDims
    ? round2(
        ((input.lengthCmOverride as number) *
          (input.widthCmOverride as number) *
          (input.heightCmOverride as number)) /
          rules.volumetricDivisor,
      )
    : estimated.volumetricWeightKg;

  const chargeableWeightKg = round2(Math.max(actualWeightKg, volumetricWeightKg));

  // If custom delivery rules are disabled, fall back to store settings default calculation
  if (!rules.enabled) {
    const free = subtotal >= settings.freeShippingAbove;
    const distSur = distanceKm > 500 ? 60 : distanceKm > 100 ? 30 : 0;
    const total = free ? 0 : round2(settings.baseShippingFee + distSur);
    return {
      totalFee: total,
      freeShippingApplied: free,
      distanceKm,
      actualWeightKg,
      volumetricWeightKg,
      chargeableWeightKg,
      baseComponent: free ? 0 : settings.baseShippingFee,
      zoneComponent: 0,
      distanceComponent: free ? 0 : distSur,
      weightComponent: 0,
      dimensionComponent: 0,
      matchedLabels: free ? ['Free Shipping'] : ['Store Default Rate'],
      breakdownLines: free
        ? [`Free delivery above ${formatINR(settings.freeShippingAbove)}`]
        : [
            `Base charge: ${formatINR(settings.baseShippingFee)}`,
            ...(distSur > 0 ? [`Distance (${distanceKm} km): ${formatINR(distSur)}`] : []),
          ],
    };
  }

  // Optional Free Delivery Above threshold
  const freeThreshold = rules.freeAboveSubtotal > 0 ? rules.freeAboveSubtotal : settings.freeShippingAbove;
  if (rules.useFreeAboveWithRules && subtotal >= freeThreshold) {
    return {
      totalFee: 0,
      freeShippingApplied: true,
      distanceKm,
      actualWeightKg,
      volumetricWeightKg,
      chargeableWeightKg,
      baseComponent: 0,
      zoneComponent: 0,
      distanceComponent: 0,
      weightComponent: 0,
      dimensionComponent: 0,
      matchedLabels: [`Free Delivery (≥ ${formatINR(freeThreshold)})`],
      breakdownLines: [`Free delivery unlocked for order ≥ ${formatINR(freeThreshold)}`],
    };
  }

  const matchedLabels: string[] = [];
  const breakdownLines: string[] = [];

  // 1. Pincode or State zone charge (exact pincode > prefix pincode > state > base charge)
  let baseComponent = rules.baseCharge;
  let zoneComponent = 0;

  const exactPinRule =
    cleanPin.length === 6
      ? rules.pincodeRules.find((p) => p.pincodeOrPrefix === cleanPin)
      : undefined;
  const prefixPinRule = !exactPinRule
    ? [...rules.pincodeRules]
        .filter((p) => p.pincodeOrPrefix.length >= 3 && p.pincodeOrPrefix.length < 6 && cleanPin.startsWith(p.pincodeOrPrefix))
        .sort((a, b) => b.pincodeOrPrefix.length - a.pincodeOrPrefix.length)[0]
    : undefined;
  const matchedPinRule = exactPinRule || prefixPinRule;
  const matchedStateRule =
    !matchedPinRule && state
      ? rules.stateRules.find((s) => s.state.toLowerCase() === state.trim().toLowerCase())
      : undefined;

  if (matchedPinRule) {
    baseComponent = 0;
    zoneComponent = round2(matchedPinRule.charge);
    const label = matchedPinRule.label ? ` (${matchedPinRule.label})` : '';
    matchedLabels.push(`Pincode ${matchedPinRule.pincodeOrPrefix}`);
    breakdownLines.push(`Pincode ${matchedPinRule.pincodeOrPrefix}${label}: ${formatINR(zoneComponent)}`);
  } else if (matchedStateRule) {
    baseComponent = 0;
    zoneComponent = round2(matchedStateRule.charge);
    matchedLabels.push(`State: ${matchedStateRule.state}`);
    breakdownLines.push(`State (${matchedStateRule.state}): ${formatINR(zoneComponent)}`);
  } else {
    baseComponent = round2(rules.baseCharge);
    if (baseComponent > 0) {
      matchedLabels.push('Base Charge');
      breakdownLines.push(`Base delivery charge: ${formatINR(baseComponent)}`);
    }
  }

  // 2. Distance slab charge
  let distanceComponent = 0;
  if (distanceKm > 0 && rules.distanceSlabs.length > 0) {
    const sortedDist = [...rules.distanceSlabs].sort((a, b) => a.minKm - b.minKm);
    const matchedSlab =
      sortedDist.find((s) => distanceKm >= s.minKm && distanceKm <= s.maxKm) ||
      sortedDist.find((s) => distanceKm > s.maxKm && s === sortedDist[sortedDist.length - 1]);
    if (matchedSlab) {
      const extraKm = matchedSlab.perKmRate > 0 ? Math.max(0, distanceKm - matchedSlab.minKm) : 0;
      distanceComponent = round2(matchedSlab.flatCharge + extraKm * matchedSlab.perKmRate);
      if (distanceComponent > 0) {
        matchedLabels.push(`Distance ${distanceKm} km`);
        breakdownLines.push(
          `Distance (${distanceKm} km · ${matchedSlab.minKm}-${matchedSlab.maxKm} km slab): ${formatINR(distanceComponent)}`,
        );
      }
    }
  }

  // 3. Weight slab charge (uses chargeableWeightKg = max(actual, volumetric))
  let weightComponent = 0;
  if (rules.weightSlabs.length > 0) {
    const sortedWt = [...rules.weightSlabs].sort((a, b) => a.minKg - b.minKg);
    const matchedWt = sortedWt.find(
      (w) => chargeableWeightKg >= w.minKg && chargeableWeightKg <= w.maxKg,
    );
    if (matchedWt) {
      weightComponent = round2(matchedWt.charge);
      if (weightComponent > 0) {
        matchedLabels.push(`Weight ${chargeableWeightKg} kg`);
        breakdownLines.push(
          `Weight (${chargeableWeightKg} kg chargeable · ${matchedWt.minKg}-${matchedWt.maxKg} kg): ${formatINR(weightComponent)}`,
        );
      }
    } else {
      const highest = sortedWt[sortedWt.length - 1];
      if (chargeableWeightKg > highest.maxKg) {
        const extraKg = Math.ceil(chargeableWeightKg - highest.maxKg);
        weightComponent = round2(highest.charge + extraKg * rules.perExtraKgRate);
        matchedLabels.push(`Weight ${chargeableWeightKg} kg`);
        breakdownLines.push(
          `Weight (${chargeableWeightKg} kg · +${extraKg} extra kg @ ${formatINR(rules.perExtraKgRate)}): ${formatINR(weightComponent)}`,
        );
      }
    }
  }

  // 4. Dimension / volumetric surcharge
  let dimensionComponent = 0;
  if (volumetricWeightKg > 0 && rules.dimensionRules.length > 0) {
    const sortedDim = [...rules.dimensionRules].sort((a, b) => a.minVolumetricKg - b.minVolumetricKg);
    const matchedDim =
      sortedDim.find(
        (d) => volumetricWeightKg >= d.minVolumetricKg && volumetricWeightKg <= d.maxVolumetricKg,
      ) ||
      (volumetricWeightKg > sortedDim[sortedDim.length - 1].maxVolumetricKg
        ? sortedDim[sortedDim.length - 1]
        : undefined);
    if (matchedDim && matchedDim.surcharge > 0) {
      dimensionComponent = round2(matchedDim.surcharge);
      matchedLabels.push(`Volumetric ${volumetricWeightKg} kg`);
      breakdownLines.push(
        `Dimensions / Volumetric (${volumetricWeightKg} vol. kg): ${formatINR(dimensionComponent)}`,
      );
    }
  }

  const totalFee = round2(
    baseComponent + zoneComponent + distanceComponent + weightComponent + dimensionComponent,
  );

  return {
    totalFee,
    freeShippingApplied: false,
    distanceKm,
    actualWeightKg,
    volumetricWeightKg,
    chargeableWeightKg,
    baseComponent,
    zoneComponent,
    distanceComponent,
    weightComponent,
    dimensionComponent,
    matchedLabels,
    breakdownLines,
  };
}
