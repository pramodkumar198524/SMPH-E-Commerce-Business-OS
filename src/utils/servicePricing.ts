import type {
  ServiceAreaChargeMode,
  ServiceAreaMode,
  ServiceAreaRule,
  ServiceAreaRuleType,
  ServiceBillingMode,
  ServiceBooking,
  ServiceOffering,
  ServicePaymentOption,
  UpiPaymentConfig,
} from '../types/commerce';
import { estimateDistanceKm } from './commerceCore';
import { isValidUpiId, normalizeUpiPaymentConfig } from './upiPayment';

export const SERVICE_IMAGE_DATA_MAX_LEN = 32000;
export const MAX_SERVICE_AREA_RULES = 30;

export function sanitizeServiceAreaRules(raw?: unknown): ServiceAreaRule[] {
  if (!Array.isArray(raw)) return [];
  const validTypes: ServiceAreaRuleType[] = ['distance', 'pincode', 'state_city'];
  const validModes: ServiceAreaChargeMode[] = ['flat', 'per_km', 'percent', 'replace_visit'];
  const out: ServiceAreaRule[] = [];

  for (let i = 0; i < raw.length && out.length < MAX_SERVICE_AREA_RULES; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const type: ServiceAreaRuleType = validTypes.includes(r.type as ServiceAreaRuleType)
      ? (r.type as ServiceAreaRuleType)
      : 'pincode';
    const chargeMode: ServiceAreaChargeMode = validModes.includes(r.chargeMode as ServiceAreaChargeMode)
      ? (r.chargeMode as ServiceAreaChargeMode)
      : 'flat';
    const id =
      String(r.id || `ar_${i + 1}`)
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 48) || `ar_${i + 1}`;
    const label = String(r.label || '').trim().slice(0, 80) || (
      type === 'distance' ? 'Distance Zone' : type === 'pincode' ? 'Pincode Zone' : 'State/City Zone'
    );
    const rule: ServiceAreaRule = {
      id,
      label,
      type,
      enabled: r.enabled !== false,
      chargeMode,
      chargeValue: Math.max(0, Math.min(500000, Number(r.chargeValue) || 0)),
      allowCod: r.allowCod !== false,
    };

    if (typeof r.extraPerKm === 'number' && Number.isFinite(r.extraPerKm) && r.extraPerKm > 0) {
      rule.extraPerKm = Math.max(0, Math.min(10000, Math.round(r.extraPerKm * 10) / 10));
    }

    if (type === 'distance') {
      const minKm = Math.max(0, Math.min(5000, Number(r.minKm) || 0));
      const maxKm = Math.max(minKm, Math.min(5000, Number(r.maxKm ?? 10) || 10));
      rule.minKm = Math.round(minKm * 10) / 10;
      rule.maxKm = Math.round(maxKm * 10) / 10;
    } else if (type === 'pincode') {
      const rawPins = Array.isArray(r.pincodes)
        ? r.pincodes
        : typeof r.pincodes === 'string'
          ? String(r.pincodes).split(/[,\s;]+/)
          : [];
      const cleanPins = Array.from(
        new Set(
          rawPins
            .map((p) => String(p || '').trim().toUpperCase().replace(/[^0-9*]/g, '').slice(0, 6))
            .filter((p) => p.length >= 2),
        ),
      ).slice(0, 50);
      rule.pincodes = cleanPins;
    } else if (type === 'state_city') {
      rule.state = String(r.state || '').trim().slice(0, 60);
      const rawCities = Array.isArray(r.cities)
        ? r.cities
        : typeof r.cities === 'string'
          ? String(r.cities).split(/[,;\n]+/)
          : [];
      const cleanCities = Array.from(
        new Set(rawCities.map((c) => String(c || '').trim().slice(0, 60)).filter(Boolean)),
      ).slice(0, 30);
      rule.cities = cleanCities;
    }

    out.push(rule);
  }
  return out;
}

export function normalizeServiceAreaMode(raw?: unknown): ServiceAreaMode {
  const valid: ServiceAreaMode[] = ['all', 'distance', 'pincode', 'state_city', 'any_match'];
  return valid.includes(raw as ServiceAreaMode) ? (raw as ServiceAreaMode) : 'all';
}

export function parsePincodeInputList(raw: string): string[] {
  return Array.from(
    new Set(
      String(raw || '')
        .split(/[,\s;]+/)
        .map((p) => p.trim().replace(/[^0-9*]/g, '').slice(0, 6))
        .filter((p) => p.length >= 2),
    ),
  ).slice(0, 50);
}

export function parseCityInputList(raw: string): string[] {
  return Array.from(
    new Set(
      String(raw || '')
        .split(/[,;\n]+/)
        .map((c) => c.trim().slice(0, 60))
        .filter(Boolean),
    ),
  ).slice(0, 30);
}

export interface ServiceAreaEvaluation {
  serviceable: boolean;
  restricted: boolean;
  areaMode: ServiceAreaMode;
  matchedRule: ServiceAreaRule | null;
  matchedLabel: string;
  matchedType?: ServiceAreaRuleType;
  areaCharge: number;
  visitChargeOverride?: number;
  allowCod: boolean;
  reasonHi: string;
  reasonEn: string;
}

function matchPincodeToken(dropPin: string, token: string): boolean {
  const cleanDrop = dropPin.replace(/\D/g, '');
  if (!cleanDrop) return false;
  const cleanToken = token.trim();
  if (!cleanToken) return false;
  if (cleanToken.includes('*')) {
    const prefix = cleanToken.replace(/\*/g, '');
    return prefix.length > 0 && cleanDrop.startsWith(prefix);
  }
  if (cleanToken.length < 6) {
    return cleanDrop.startsWith(cleanToken);
  }
  return cleanDrop === cleanToken;
}

function computeRuleVariableCharge(
  rule: ServiceAreaRule,
  distanceKm: number,
  baseAmountForPercent: number,
): { areaCharge: number; visitChargeOverride?: number } {
  const val = Math.max(0, Number(rule.chargeValue) || 0);
  const extraPerKm = Math.max(0, Number(rule.extraPerKm) || 0);
  const kmAddon = extraPerKm > 0 && distanceKm > 0 ? Math.round(distanceKm * extraPerKm) : 0;

  if (rule.chargeMode === 'replace_visit') {
    return {
      areaCharge: kmAddon,
      visitChargeOverride: Math.round(val),
    };
  }
  if (rule.chargeMode === 'per_km') {
    return {
      areaCharge: Math.round(Math.max(0, distanceKm) * val) + kmAddon,
    };
  }
  if (rule.chargeMode === 'percent') {
    return {
      areaCharge: Math.round((Math.max(0, baseAmountForPercent) * val) / 100) + kmAddon,
    };
  }
  return {
    areaCharge: Math.round(val) + kmAddon,
  };
}

export function evaluateServiceArea(params: {
  service: ServiceOffering;
  distanceKm: number;
  pincode?: string;
  state?: string;
  city?: string;
  baseAmountForPercent: number;
}): ServiceAreaEvaluation {
  const { service } = params;
  const restricted = Boolean(service.areaRestrictionEnabled);
  const areaMode = normalizeServiceAreaMode(service.areaMode);
  const allRules = sanitizeServiceAreaRules(service.areaRules);
  const activeRules = allRules.filter((r) => r.enabled);

  const eligibleRules =
    areaMode === 'all' || areaMode === 'any_match'
      ? activeRules
      : activeRules.filter((r) => r.type === areaMode);

  if (!restricted && eligibleRules.length === 0) {
    return {
      serviceable: true,
      restricted: false,
      areaMode,
      matchedRule: null,
      matchedLabel: '',
      areaCharge: 0,
      allowCod: service.allowCodPayment !== false,
      reasonHi: 'यह सर्विस सभी क्षेत्रों में उपलब्ध है।',
      reasonEn: 'This service is available in all areas.',
    };
  }

  if (eligibleRules.length === 0) {
    // Restriction enabled but no active rules configured for the chosen mode -> treat as unrestricted safely or warn
    return {
      serviceable: true,
      restricted: false,
      areaMode,
      matchedRule: null,
      matchedLabel: '',
      areaCharge: 0,
      allowCod: service.allowCodPayment !== false,
      reasonHi: 'सभी क्षेत्रों में बुकिंग चालू है।',
      reasonEn: 'Booking is open for all areas.',
    };
  }

  const dropPin = String(params.pincode || '').replace(/\D/g, '');
  const dropState = String(params.state || '').trim().toLowerCase();
  const dropCity = String(params.city || '').trim().toLowerCase();
  const distKm = Math.max(0, Number(params.distanceKm) || 0);

  // Check rules in specificity priority: pincode -> distance -> state_city (or array order inside type)
  const typePriority: ServiceAreaRuleType[] = ['pincode', 'distance', 'state_city'];
  const sortedRules = [...eligibleRules].sort(
    (a, b) => typePriority.indexOf(a.type) - typePriority.indexOf(b.type),
  );

  let matched: ServiceAreaRule | null = null;
  for (const rule of sortedRules) {
    if (rule.type === 'distance') {
      const minKm = Number(rule.minKm) || 0;
      const maxKm = Number(rule.maxKm) || 0;
      if (distKm >= minKm && distKm <= maxKm) {
        matched = rule;
        break;
      }
    } else if (rule.type === 'pincode') {
      const pins = rule.pincodes || [];
      if (dropPin.length >= 2 && pins.some((tk) => matchPincodeToken(dropPin, tk))) {
        matched = rule;
        break;
      }
    } else if (rule.type === 'state_city') {
      const ruleState = String(rule.state || '').trim().toLowerCase();
      const ruleCities = (rule.cities || []).map((c) => c.trim().toLowerCase()).filter(Boolean);
      const stateMatch = !ruleState || ruleState === 'all' || (dropState && dropState === ruleState);
      const cityMatch =
        ruleCities.length === 0 ||
        (dropCity && ruleCities.some((rc) => dropCity === rc || dropCity.includes(rc) || rc.includes(dropCity)));
      if (stateMatch && cityMatch) {
        matched = rule;
        break;
      }
    }
  }

  if (matched) {
    const computed = computeRuleVariableCharge(matched, distKm, params.baseAmountForPercent);
    return {
      serviceable: true,
      restricted,
      areaMode,
      matchedRule: matched,
      matchedLabel: matched.label,
      matchedType: matched.type,
      areaCharge: computed.areaCharge,
      visitChargeOverride: computed.visitChargeOverride,
      allowCod: service.allowCodPayment !== false && matched.allowCod !== false,
      reasonHi: `उपलब्ध एरिया: ${matched.label}`,
      reasonEn: `Available zone: ${matched.label}`,
    };
  }

  if (!restricted || areaMode === 'all') {
    return {
      serviceable: true,
      restricted: false,
      areaMode,
      matchedRule: null,
      matchedLabel: '',
      areaCharge: 0,
      allowCod: service.allowCodPayment !== false,
      reasonHi: 'सामान्य एरिया (कोई अतिरिक्त एरिया चार्ज नहीं)।',
      reasonEn: 'Standard area (no extra area surcharge).',
    };
  }

  const modeHintHi =
    areaMode === 'distance'
      ? `यह सर्विस केवल निर्धारित दूरी (${eligibleRules.map((r) => `${r.minKm ?? 0}-${r.maxKm ?? 0} km`).join(', ')}) में उपलब्ध है।`
      : areaMode === 'pincode'
        ? 'यह सर्विस अभी आपके पिनकोड पर उपलब्ध नहीं है।'
        : areaMode === 'state_city'
          ? 'यह सर्विस अभी आपके चुने हुए राज्य/शहर में उपलब्ध नहीं है।'
          : 'आपका पिनकोड, दूरी या राज्य/शहर किसी भी चालू सर्विस एरिया से मेल नहीं खाता।';

  const modeHintEn =
    areaMode === 'distance'
      ? `Available only within distance ranges: ${eligibleRules.map((r) => `${r.minKm ?? 0}-${r.maxKm ?? 0} km`).join(', ')}.`
      : areaMode === 'pincode'
        ? 'This service is not currently available at your entered pincode.'
        : areaMode === 'state_city'
          ? 'This service is not currently available in your selected state/city.'
          : 'Your distance, pincode, or state/city is outside our active service zones.';

  return {
    serviceable: false,
    restricted: true,
    areaMode,
    matchedRule: null,
    matchedLabel: '',
    areaCharge: 0,
    allowCod: service.allowCodPayment !== false,
    reasonHi: modeHintHi,
    reasonEn: modeHintEn,
  };
}

export function summarizeServiceAreaRules(srv: ServiceOffering, lang: 'hi' | 'en'): string {
  const rules = sanitizeServiceAreaRules(srv.areaRules).filter((r) => r.enabled);
  if (rules.length === 0) return '';
  const mode = normalizeServiceAreaMode(srv.areaMode);
  const relevant =
    mode === 'all' || mode === 'any_match' ? rules : rules.filter((r) => r.type === mode);
  if (relevant.length === 0) return '';
  if (!srv.areaRestrictionEnabled) {
    return lang === 'hi' ? `${relevant.length} एरिया रेट` : `${relevant.length} Zone Rates`;
  }
  if (mode === 'distance') {
    const maxD = Math.max(...relevant.map((r) => Number(r.maxKm) || 0));
    return lang === 'hi' ? `${maxD} km तक` : `Up to ${maxD} km`;
  }
  if (mode === 'pincode') {
    const pinCount = relevant.reduce((sum, r) => sum + (r.pincodes?.length || 0), 0);
    return lang === 'hi' ? `${pinCount} पिनकोड` : `${pinCount} Pincodes`;
  }
  if (mode === 'state_city') {
    return lang === 'hi' ? `${relevant.length} राज्य/शहर` : `${relevant.length} City/State`;
  }
  return lang === 'hi' ? `${relevant.length} सर्विस एरिया` : `${relevant.length} Zones`;
}

export function isSafeServiceImageUrl(raw?: string | null): boolean {
  const val = String(raw || '').trim();
  if (!val || val.length > SERVICE_IMAGE_DATA_MAX_LEN) return false;
  if (/^https?:\/\//i.test(val) && val.length <= 1500) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(val)) return true;
  return false;
}

export function sanitizeServiceImageUrl(raw?: string | null): string {
  const val = String(raw || '').trim();
  return isSafeServiceImageUrl(val) ? val : '';
}

/** Compute Haversine straight-line distance × 1.25 road factor between two GPS points. */
export function computeApproxRoadDistanceKm(
  lat1?: number,
  lng1?: number,
  lat2?: number,
  lng2?: number,
): number {
  if (
    typeof lat1 !== 'number' ||
    typeof lng1 !== 'number' ||
    typeof lat2 !== 'number' ||
    typeof lng2 !== 'number' ||
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return 0;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const roadKm = R * c * 1.25;
  return Math.max(0.5, Math.round(roadKm * 10) / 10);
}

export function resolveServiceDistanceKm(params: {
  storeLat?: number;
  storeLng?: number;
  storePincode?: string;
  dropLat?: number;
  dropLng?: number;
  dropPincode?: string;
  manualDistanceKm?: number;
}): number {
  if (
    typeof params.manualDistanceKm === 'number' &&
    Number.isFinite(params.manualDistanceKm) &&
    params.manualDistanceKm > 0
  ) {
    return Math.min(2000, Math.round(params.manualDistanceKm * 10) / 10);
  }
  const gpsKm = computeApproxRoadDistanceKm(
    params.storeLat,
    params.storeLng,
    params.dropLat,
    params.dropLng,
  );
  if (gpsKm > 0) return Math.min(2000, gpsKm);

  const cleanDropPin = String(params.dropPincode || '').replace(/\D/g, '');
  const cleanStorePin = String(params.storePincode || '').replace(/\D/g, '');
  if (cleanDropPin.length === 6 && cleanStorePin.length === 6) {
    const est = estimateDistanceKm(cleanStorePin, cleanDropPin);
    return Math.max(1, Math.min(2000, Math.round(est * 10) / 10));
  }
  return 0;
}

export interface ServicePriceBreakdown {
  billingMode: ServiceBillingMode;
  distanceKm: number;
  freeKm: number;
  billableKm: number;
  visitCharge: number;
  baseServiceFee: number;
  timeHours: number;
  timeCharge: number;
  daysCount: number;
  dayCharge: number;
  areaCharge: number;
  areaEvaluation: ServiceAreaEvaluation;
  totalEstimate: number;
  visitPayableNow: number;
  balanceAfterVisitPay: number;
  hasVisitCharge: boolean;
  hasTimeCharge: boolean;
  hasDayCharge: boolean;
  availableBillingModes: ServiceBillingMode[];
}

export function getAvailableServiceBillingModes(srv: ServiceOffering): ServiceBillingMode[] {
  const modes: ServiceBillingMode[] = ['standard'];
  if (srv.timeChargeEnabled && (Number(srv.timeRatePerHour) || 0) > 0) {
    modes.push('hourly');
  }
  if (srv.dayChargeEnabled && (Number(srv.dayRate) || 0) > 0) {
    modes.push('daily');
  }
  return modes;
}

export function calculateServiceBookingBreakdown(params: {
  service: ServiceOffering;
  billingMode: ServiceBillingMode;
  distanceKm: number;
  timeHours: number;
  daysCount: number;
  pincode?: string;
  state?: string;
  city?: string;
}): ServicePriceBreakdown {
  const { service } = params;
  const availableBillingModes = getAvailableServiceBillingModes(service);
  const billingMode: ServiceBillingMode = availableBillingModes.includes(params.billingMode)
    ? params.billingMode
    : availableBillingModes[0];

  const hasVisitCharge = Boolean(
    service.visitChargeEnabled &&
      ((Number(service.visitBaseFee) || 0) > 0 || (Number(service.visitPerKmRate) || 0) > 0),
  );
  const hasTimeCharge = Boolean(service.timeChargeEnabled && (Number(service.timeRatePerHour) || 0) > 0);
  const hasDayCharge = Boolean(service.dayChargeEnabled && (Number(service.dayRate) || 0) > 0);

  const distanceKm = Math.max(0, Math.min(2000, Number(params.distanceKm) || 0));
  const freeKm = Math.max(0, Math.min(500, Number(service.visitFreeKm) || 0));
  const billableKm = hasVisitCharge ? Math.max(0, Math.round((distanceKm - freeKm) * 10) / 10) : 0;
  const visitBaseFee = Math.max(0, Number(service.visitBaseFee) || 0);
  const visitPerKmRate = Math.max(0, Number(service.visitPerKmRate) || 0);
  const rawVisitCharge = hasVisitCharge
    ? Math.round(visitBaseFee + billableKm * visitPerKmRate)
    : 0;

  const timeHours = Math.max(0.5, Math.min(720, Number(params.timeHours) || 1));
  const daysCount = Math.max(1, Math.min(365, Math.round(Number(params.daysCount) || 1)));

  let baseServiceFee = 0;
  let timeCharge = 0;
  let dayCharge = 0;

  if (billingMode === 'hourly' && hasTimeCharge) {
    timeCharge = Math.round(timeHours * (Number(service.timeRatePerHour) || 0));
  } else if (billingMode === 'daily' && hasDayCharge) {
    dayCharge = Math.round(daysCount * (Number(service.dayRate) || 0));
  } else {
    baseServiceFee = Math.round(Math.max(0, Number(service.price) || 0));
  }

  const baseForPercent = baseServiceFee + timeCharge + dayCharge;
  const areaEvaluation = evaluateServiceArea({
    service,
    distanceKm,
    pincode: params.pincode,
    state: params.state,
    city: params.city,
    baseAmountForPercent: baseForPercent,
  });

  const visitCharge =
    typeof areaEvaluation.visitChargeOverride === 'number'
      ? areaEvaluation.visitChargeOverride
      : rawVisitCharge;
  const areaCharge = Math.max(0, Math.round(areaEvaluation.areaCharge || 0));
  const effectiveHasVisitCharge = hasVisitCharge || typeof areaEvaluation.visitChargeOverride === 'number';

  const totalEstimate = Math.max(0, visitCharge + baseServiceFee + timeCharge + dayCharge + areaCharge);
  const visitPayableNow =
    effectiveHasVisitCharge && visitCharge > 0 ? Math.min(visitCharge, totalEstimate) : 0;
  const balanceAfterVisitPay = Math.max(0, totalEstimate - visitPayableNow);

  return {
    billingMode,
    distanceKm,
    freeKm,
    billableKm,
    visitCharge,
    baseServiceFee,
    timeHours,
    timeCharge,
    daysCount,
    dayCharge,
    areaCharge,
    areaEvaluation,
    totalEstimate,
    visitPayableNow,
    balanceAfterVisitPay,
    hasVisitCharge: effectiveHasVisitCharge,
    hasTimeCharge,
    hasDayCharge,
    availableBillingModes,
  };
}

export function resolveEffectiveServiceUpiConfig(
  service: ServiceOffering,
  storeUpiConfig?: Partial<UpiPaymentConfig> | null,
  storeName?: string,
): UpiPaymentConfig | null {
  const storeCfg = normalizeUpiPaymentConfig(storeUpiConfig, storeName);
  const customUpi = String(service.serviceUpiId || '').trim();
  if (isValidUpiId(customUpi)) {
    return {
      ...storeCfg,
      enabled: true,
      upiId: customUpi,
      payeeName: service.merchantName || storeCfg.payeeName || storeName || 'Service Provider',
      qrMode: 'dynamic',
    };
  }
  if (storeCfg.upiId && isValidUpiId(storeCfg.upiId)) {
    return { ...storeCfg, enabled: true };
  }
  if (storeCfg.qrMode === 'custom_image' && storeCfg.qrImageUrl) {
    return { ...storeCfg, enabled: true };
  }
  return null;
}

export function getServiceAllowedPaymentOptions(
  service: ServiceOffering,
  hasUpiQr: boolean,
  hasVisitCharge: boolean,
): ServicePaymentOption[] {
  const options: ServicePaymentOption[] = [];
  const allowUpi = service.allowUpiPayment !== false && hasUpiQr;
  const allowVisitFirst = Boolean(
    allowUpi && hasVisitCharge && service.allowUpfrontVisitPay !== false,
  );
  const allowCod = service.allowCodPayment !== false;

  if (allowVisitFirst) options.push('upi_visit_first');
  if (allowUpi) options.push('upi_full');
  if (allowCod) options.push('cod');
  if (options.length === 0) options.push('cod');
  return options;
}

/**
 * Compress an uploaded image file cleanly into a lightweight JPEG data URL
 * strictly under SERVICE_IMAGE_DATA_MAX_LEN so Firestore documents stay compact.
 */
export function compressServiceImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid PNG, JPG, or WebP image file.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode the selected image.'));
      img.onload = () => {
        const attempts = [
          { maxW: 520, q: 0.72 },
          { maxW: 420, q: 0.62 },
          { maxW: 340, q: 0.52 },
          { maxW: 260, q: 0.42 },
        ];
        for (const a of attempts) {
          const scale = Math.min(1, a.maxW / Math.max(img.width, 1));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const url = canvas.toDataURL('image/jpeg', a.q);
          if (url.length <= SERVICE_IMAGE_DATA_MAX_LEN) {
            resolve(url);
            return;
          }
        }
        reject(new Error('Image is too large even after compression. Try a smaller photo or HTTPS URL.'));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

// =========================================================================
// Keyword-Based Auto-Generated Service Artwork (Zero External Network Fail!)
// =========================================================================

interface ServiceThemeSpec {
  id: string;
  keywords: string[];
  bgA: string;
  bgB: string;
  accent: string;
  chip: string;
  label: string;
  iconSvg: string;
}

const SERVICE_THEMES: ServiceThemeSpec[] = [
  {
    id: 'ac_cooling',
    keywords: ['ac', 'air', 'cool', 'fridge', 'refrigerator', 'cooler', 'hvac', 'एसी', 'कूलर', 'फ्रिज'],
    bgA: '#0f172a',
    bgB: '#0369a1',
    accent: '#7dd3fc',
    chip: 'Cooling & HVAC',
    label: 'AC & Cooling',
    iconSvg:
      '<path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" stroke="{accent}" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="12" r="3" fill="{accent}"/>',
  },
  {
    id: 'electrical',
    keywords: ['electric', 'wiring', 'inverter', 'battery', 'solar', 'fan', 'light', 'switch', 'बिजली', 'वायरिंग', 'सोलर'],
    bgA: '#451a03',
    bgB: '#b45309',
    accent: '#fde047',
    chip: 'Electrical',
    label: 'Power & Wiring',
    iconSvg:
      '<path d="M13 2L4.5 13H11l-1 9 8.5-11H12l1-9z" fill="{accent}" stroke="#fff" stroke-width="1.2" stroke-linejoin="round"/>',
  },
  {
    id: 'plumbing',
    keywords: ['plumb', 'pipe', 'tap', 'water', 'ro', 'filter', 'geyser', 'pump', 'motor', 'नल', 'प्लंबर', 'पानी', 'गीज़र'],
    bgA: '#083344',
    bgB: '#0e7490',
    accent: '#67e8f9',
    chip: 'Plumbing & Water',
    label: 'Water & Pipe',
    iconSvg:
      '<path d="M12 2.5S5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 2.5 12 2.5z" fill="{accent}" fill-opacity="0.25" stroke="{accent}" stroke-width="2.2"/><path d="M9.5 15a2.8 2.8 0 0 0 3 2.6" stroke="#fff" stroke-width="2" stroke-linecap="round" fill="none"/>',
  },
  {
    id: 'cleaning',
    keywords: ['clean', 'wash', 'sanitize', 'deep', 'sofa', 'carpet', 'housekeeping', 'pest', 'सफाई', 'क्लीनिंग', 'वॉश'],
    bgA: '#064e3b',
    bgB: '#059669',
    accent: '#a7f3d0',
    chip: 'Deep Cleaning',
    label: 'Clean & Fresh',
    iconSvg:
      '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" fill="{accent}"/><path d="M19 3l.8 2.2L22 6l-2.2.8L19 9l-.8-2.2L16 6l2.2-.8L19 3z" fill="#fff"/>',
  },
  {
    id: 'brass_metal',
    keywords: ['brass', 'kalai', 'copper', 'steel', 'polish', 'cookware', 'utensil', 'peetal', 'tamba', 'कलई', 'पीतल', 'बर्तन'],
    bgA: '#431407',
    bgB: '#9a3412',
    accent: '#fdba74',
    chip: 'Heritage Care',
    label: 'Kalai & Polish',
    iconSvg:
      '<ellipse cx="12" cy="10" rx="8" ry="3" fill="{accent}" fill-opacity="0.3" stroke="{accent}" stroke-width="2"/><path d="M4 10v4c0 2.8 3.6 5 8 5s8-2.2 8-5v-4" stroke="{accent}" stroke-width="2" fill="none"/>',
  },
  {
    id: 'paint_decor',
    keywords: ['paint', 'wall', 'decor', 'interior', 'putty', 'polish', 'wood', 'carpenter', 'furniture', 'पेंट', 'फर्नीचर'],
    bgA: '#3b0764',
    bgB: '#7e22ce',
    accent: '#e9d5ff',
    chip: 'Home Makeover',
    label: 'Paint & Wood',
    iconSvg:
      '<rect x="3" y="4" width="14" height="6" rx="2" fill="{accent}"/><path d="M17 7h2a2 2 0 0 1 2 2v1a2 2 0 0 1-2 2h-7v3" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/><rect x="10" y="15" width="4" height="6" rx="1" fill="{accent}"/>',
  },
  {
    id: 'security_tech',
    keywords: ['cctv', 'camera', 'security', 'computer', 'laptop', 'wifi', 'network', 'tv', 'led', 'mobile', 'कैमरा', 'कंप्यूटर', 'टीवी'],
    bgA: '#1e1b4b',
    bgB: '#3730a3',
    accent: '#a5b4fc',
    chip: 'Tech & Security',
    label: 'Smart Tech',
    iconSvg:
      '<path d="M12 2.5L4 6v5.5c0 5.2 3.4 9.5 8 10.5 4.6-1 8-5.3 8-10.5V6l-8-3.5z" fill="{accent}" fill-opacity="0.25" stroke="{accent}" stroke-width="2"/><circle cx="12" cy="11.5" r="2.8" fill="{accent}"/>',
  },
  {
    id: 'delivery_moving',
    keywords: ['shift', 'move', 'pack', 'transport', 'delivery', 'pickup', 'cargo', 'tempo', 'शिफ्टिंग', 'डिलीवरी', 'ट्रांसपोर्ट'],
    bgA: '#1c1917',
    bgB: '#44403c',
    accent: '#fcd34d',
    chip: 'Logistics',
    label: 'Move & Deliver',
    iconSvg:
      '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" stroke="{accent}" stroke-width="2" fill="{accent}" fill-opacity="0.2" stroke-linejoin="round"/><circle cx="7" cy="17.5" r="2" fill="#fff"/><circle cx="17.5" cy="17.5" r="2" fill="#fff"/>',
  },
  {
    id: 'beauty_care',
    keywords: ['salon', 'spa', 'beauty', 'hair', 'makeup', 'massage', 'mehndi', 'groom', 'सैलून', 'ब्यूटी', 'मसाज'],
    bgA: '#4c0519',
    bgB: '#be123c',
    accent: '#fecdd3',
    chip: 'Care & Wellness',
    label: 'Salon & Spa',
    iconSvg:
      '<path d="M12 20.5s-7-4.5-7-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7 3.3c0 5.7-7 10.2-7 10.2z" fill="{accent}" fill-opacity="0.3" stroke="{accent}" stroke-width="2"/>',
  },
  {
    id: 'default_repair',
    keywords: ['repair', 'install', 'maintenance', 'service', 'amc', 'consult', 'inspect', 'रिपेयर', 'इंस्टॉलेशन', 'सर्विस'],
    bgA: '#064e3b',
    bgB: '#115e59',
    accent: '#6ee7b7',
    chip: 'Expert Service',
    label: 'Pro Service',
    iconSvg:
      '<path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9L3.5 17.5l3 3 5.3-5.3a4.5 4.5 0 0 0 5.9-5.9l-2.6 2.6-2-2 2.6-2.6z" fill="{accent}" fill-opacity="0.3" stroke="{accent}" stroke-width="2" stroke-linejoin="round"/>',
  },
];

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function matchServiceTheme(keywordText: string): ServiceThemeSpec {
  const lower = String(keywordText || '').toLowerCase();
  for (const theme of SERVICE_THEMES) {
    if (theme.id === 'default_repair') continue;
    if (theme.keywords.some((kw) => lower.includes(kw))) {
      return theme;
    }
  }
  return SERVICE_THEMES[SERVICE_THEMES.length - 1];
}

export function buildKeywordServiceImageSvgDataUrl(params: {
  keyword?: string;
  title?: string;
  category?: string;
}): string {
  const rawKeyword = String(params.keyword || '').trim();
  const title = String(params.title || rawKeyword || 'Doorstep Service').trim().slice(0, 38);
  const category = String(params.category || '').trim().slice(0, 26);
  const theme = matchServiceTheme(`${rawKeyword} ${title} ${category}`);
  const displayChip = (rawKeyword || category || theme.chip).slice(0, 24);
  const icon = theme.iconSvg.replace(/\{accent\}/g, theme.accent);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360">
  <defs>
    <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.bgA}"/>
      <stop offset="100%" stop-color="${theme.bgB}"/>
    </linearGradient>
    <radialGradient id="glow" cx="80%" cy="24%" r="55%">
      <stop offset="0%" stop-color="${theme.accent}" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="${theme.accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="640" height="360" fill="url(#g)"/>
  <rect width="640" height="360" fill="url(#glow)"/>
  <circle cx="545" cy="95" r="110" fill="#ffffff" fill-opacity="0.06"/>
  <circle cx="80" cy="320" r="140" fill="#ffffff" fill-opacity="0.05"/>
  <rect x="442" y="96" width="132" height="132" rx="28" fill="#ffffff" fill-opacity="0.12" stroke="${theme.accent}" stroke-opacity="0.45" stroke-width="2"/>
  <g transform="translate(468,122) scale(3.3)">${icon}</g>
  <rect x="42" y="54" width="${Math.min(280, Math.max(120, displayChip.length * 9 + 34))}" height="34" rx="17" fill="#ffffff" fill-opacity="0.16"/>
  <text x="58" y="76" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="14" font-weight="700" fill="${theme.accent}" letter-spacing="0.4">${escapeXml(displayChip.toUpperCase())}</text>
  <text x="42" y="168" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="34" font-weight="800" fill="#ffffff">${escapeXml(title.slice(0, 22))}</text>
  ${
    title.length > 22
      ? `<text x="42" y="212" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="32" font-weight="800" fill="#ffffff" fill-opacity="0.95">${escapeXml(title.slice(22, 44))}</text>`
      : ''
  }
  <text x="42" y="${title.length > 22 ? 260 : 216}" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif" font-size="16" font-weight="600" fill="#ffffff" fill-opacity="0.78">${escapeXml(category || theme.label)} · Verified On-Demand Service</text>
  <rect x="42" y="290" width="164" height="6" rx="3" fill="${theme.accent}"/>
</svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function getServiceDisplayImage(srv: {
  imageUrl?: string;
  imageKeyword?: string;
  name?: string;
  category?: string;
}): { src: string; isAutoGenerated: boolean } {
  const manual = sanitizeServiceImageUrl(srv.imageUrl);
  if (manual) {
    return { src: manual, isAutoGenerated: false };
  }
  return {
    src: buildKeywordServiceImageSvgDataUrl({
      keyword: srv.imageKeyword,
      title: srv.name,
      category: srv.category,
    }),
    isAutoGenerated: true,
  };
}

export function buildServiceBookingWhatsAppText(params: {
  booking: ServiceBooking;
  storeName: string;
  lang: 'en' | 'hi';
}): string {
  const { booking: b, storeName, lang } = params;
  const hi = lang === 'hi';
  const fmt = (n: number) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
  const locationParts = [b.address, b.city, b.state].filter(Boolean).join(', ');
  const lines: string[] = [];

  lines.push(
    hi
      ? `*${storeName} — सर्विस बुकिंग अपडेट*`
      : `*${storeName} — Service Booking Confirmation*`,
  );
  lines.push('');
  lines.push(hi ? `सर्विस: *${b.serviceName}*` : `Service: *${b.serviceName}*`);
  lines.push(hi ? `स्टेटस: *${b.status.toUpperCase()}*` : `Status: *${b.status.toUpperCase()}*`);
  lines.push(hi ? `तारीख व स्लॉट: ${b.preferredDate} | ${b.timeSlot}` : `Date & Slot: ${b.preferredDate} | ${b.timeSlot}`);
  lines.push(hi ? `ग्राहक: ${b.customerName} (${b.customerPhone})` : `Customer: ${b.customerName} (${b.customerPhone})`);
  lines.push(
    hi
      ? `पता: ${locationParts} - ${b.pincode}`
      : `Address: ${locationParts} - ${b.pincode}`,
  );
  if (b.matchedAreaLabel) {
    lines.push(
      hi ? `सर्विस एरिया ज़ोन: ${b.matchedAreaLabel}` : `Service Zone: ${b.matchedAreaLabel}`,
    );
  }

  lines.push('');
  lines.push(hi ? '*चार्ज विवरण:*' : '*Charges Breakdown:*');
  if ((b.baseServiceFee || 0) > 0) {
    lines.push(hi ? `• बेस सर्विस शुल्क: ${fmt(b.baseServiceFee || 0)}` : `• Base Service Fee: ${fmt(b.baseServiceFee || 0)}`);
  }
  if ((b.visitCharge || 0) > 0) {
    lines.push(
      hi
        ? `• विजिट चार्ज: ${fmt(b.visitCharge || 0)}${b.distanceKm ? ` (${b.distanceKm} km)` : ''}`
        : `• Visit Charge: ${fmt(b.visitCharge || 0)}${b.distanceKm ? ` (${b.distanceKm} km)` : ''}`,
    );
  }
  if ((b.timeCharge || 0) > 0) {
    lines.push(
      hi
        ? `• टाइम चार्ज (${b.timeHours || 1} hr): ${fmt(b.timeCharge || 0)}`
        : `• Time Charge (${b.timeHours || 1} hr): ${fmt(b.timeCharge || 0)}`,
    );
  }
  if ((b.dayCharge || 0) > 0) {
    lines.push(
      hi
        ? `• प्रति दिन चार्ज (${b.daysCount || 1} दिन): ${fmt(b.dayCharge || 0)}`
        : `• Day Charge (${b.daysCount || 1} day): ${fmt(b.dayCharge || 0)}`,
    );
  }
  if ((b.areaCharge || 0) > 0) {
    lines.push(hi ? `• एरिया चार्ज: ${fmt(b.areaCharge || 0)}` : `• Area Charge: ${fmt(b.areaCharge || 0)}`);
  }
  lines.push(hi ? `*कुल राशि: ${fmt(b.price)}*` : `*Total Amount: ${fmt(b.price)}*`);

  const payLabel =
    b.paymentOption === 'upi_visit_first'
      ? hi
        ? `पहले विजिट चार्ज (जमा: ${fmt(b.paidUpfrontAmount || 0)}, बाकी: ${fmt(b.balanceDue || 0)})`
        : `Pay Visit First (Upfront: ${fmt(b.paidUpfrontAmount || 0)}, Balance: ${fmt(b.balanceDue || 0)})`
      : b.paymentOption === 'upi_full'
        ? hi
          ? `UPI पूरा भुगतान (${fmt(b.price)})`
          : `UPI Full (${fmt(b.price)})`
        : hi
          ? 'कैश ऑन सर्विस (COD)'
          : 'Cash on Service (COD)';
  lines.push(hi ? `पेमेंट मोड: ${payLabel}` : `Payment Mode: ${payLabel}`);
  if (b.paymentStatus) {
    const statusMap: Record<string, { hi: string; en: string }> = {
      paid: { hi: 'वेरीफाइड (Paid)', en: 'Verified (Paid)' },
      visit_paid: { hi: 'विजिट फीस वेरीफाइड', en: 'Visit Fee Verified' },
      rejected: { hi: 'रिजेक्टेड (कृपया पुनः जांचें)', en: 'Rejected (Please re-verify)' },
      pending: { hi: 'वेरीफिकेशन लंबित', en: 'Pending Verification' },
    };
    const st = statusMap[b.paymentStatus];
    if (st) {
      lines.push(hi ? `पेमेंट स्टेटस: ${st.hi}` : `Payment Status: ${st.en}`);
    }
  }
  if (b.upiUtr) {
    lines.push(`UTR: ${b.upiUtr}`);
  }
  if (b.assignedTech) {
    lines.push(hi ? `टेक्नीशियन: *${b.assignedTech}*` : `Assigned Technician: *${b.assignedTech}*`);
  }
  if (b.customerNote) {
    lines.push(hi ? `नोट: ${b.customerNote}` : `Note: ${b.customerNote}`);
  }

  return lines.join('\n');
}

export function generateServiceCompletionOtp(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function buildServiceStatusWhatsAppText(params: {
  booking: ServiceBooking;
  storeName: string;
  event: 'assigned' | 'completed';
  lang?: 'en' | 'hi';
}): string {
  const { booking: b, storeName, event, lang = 'en' } = params;
  const hi = lang === 'hi';
  const fmt = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
  const slot = [b.preferredDate, b.timeSlot].filter(Boolean).join(' · ');

  if (event === 'assigned') {
    const lines = hi
      ? [
          `*सर्विस स्वीकार की गई — ${storeName}*`,
          `नमस्ते ${b.customerName},`,
          `आपकी *${b.serviceName}* बुकिंग स्वीकार कर ली गई है।`,
          `स्लॉट: ${slot}`,
          ...(b.assignedTech ? [`टेक्नीशियन: *${b.assignedTech}*`] : []),
          ...(b.assignedTechPhone ? [`संपर्क नंबर: ${b.assignedTechPhone}`] : []),
          ...(b.serviceOtp
            ? [`काम पूरा होने पर सत्यापन OTP: *${b.serviceOtp}* (कृपया काम संतोषजनक होने पर ही साझा करें)`]
            : []),
          `पता: ${[b.address, b.pincode].filter(Boolean).join(', ')}`,
          `धन्यवाद!`,
        ]
      : [
          `*Service Booking Accepted — ${storeName}*`,
          `Hello ${b.customerName},`,
          `Your *${b.serviceName}* booking has been accepted and scheduled.`,
          `Slot: ${slot}`,
          ...(b.assignedTech ? [`Technician: *${b.assignedTech}*`] : []),
          ...(b.assignedTechPhone ? [`Technician Phone: ${b.assignedTechPhone}`] : []),
          ...(b.serviceOtp
            ? [`Completion OTP: *${b.serviceOtp}* (share only after work is done)`]
            : []),
          `Address: ${[b.address, b.pincode].filter(Boolean).join(', ')}`,
          `Thank you!`,
        ];
    return lines.join('\n');
  }

  const paidNote =
    b.paymentStatus === 'paid'
      ? hi
        ? 'भुगतान स्थिति: पूरा भुगतान सत्यापित'
        : 'Payment Status: Paid & Verified'
      : b.paymentOption === 'upi_visit_first' && (b.balanceDue || 0) > 0
        ? hi
          ? `बाकी राशि: ${fmt(b.balanceDue || 0)}`
          : `Balance Due: ${fmt(b.balanceDue || 0)}`
        : hi
          ? `कुल राशि: ${fmt(b.price)}`
          : `Total Amount: ${fmt(b.price)}`;

  const lines = hi
    ? [
        `*सर्विस सफलतापूर्वक पूर्ण — ${storeName}*`,
        `नमस्ते ${b.customerName},`,
        `आपकी *${b.serviceName}* सेवा सफलतापूर्वक पूरी हो गई है।`,
        ...(b.serviceOtpVerified ? ['सत्यापन: ग्राहक OTP द्वारा वेरीफाइड'] : []),
        ...(b.assignedTech ? [`टेक्नीशियन: ${b.assignedTech}`] : []),
        paidNote,
        `${storeName} को चुनने के लिए धन्यवाद!`,
      ]
    : [
        `*Service Completed — ${storeName}*`,
        `Hello ${b.customerName},`,
        `Your *${b.serviceName}* service has been completed.`,
        ...(b.serviceOtpVerified ? ['Verification: Confirmed via customer OTP'] : []),
        ...(b.assignedTech ? [`Technician: ${b.assignedTech}`] : []),
        paidNote,
        `Thank you for choosing ${storeName}!`,
      ];
  return lines.join('\n');
}
