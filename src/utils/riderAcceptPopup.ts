import type { DeliveryBoy, Order, RiderOrderAcceptPopupConfig } from '../types/commerce';
import {
  BUILT_IN_ORDER_TONES,
  OrderSoundConfig,
  OrderToneItem,
  startOrderAlertPlayback,
  stopOrderAlertPlayback,
} from './orderSoundConfig';

export const DEFAULT_RIDER_ACCEPT_POPUP_CONFIG: RiderOrderAcceptPopupConfig = {
  enabled: true,
  autoBroadcastNewOrders: true,
  timerSeconds: 60,
  ringtoneEnabled: true,
  ringtoneToneId: 'urgent_double_bell',
  ringtoneVolume: 0.9,
  title: 'नया डिलीवरी ऑर्डर आया है!',
  subtitle: 'समय पूरा होने से पहले ऑर्डर स्वीकार या अस्वीकार करें',
  acceptButtonLabel: 'ऑर्डर स्वीकार करें',
  rejectButtonLabel: 'ऑर्डर अस्वीकार करें',
  showPickupLocation: true,
  showDropLocation: true,
  showAmountAndCod: true,
  showItemsSummary: true,
  showCustomerPhone: true,
  showDistance: true,
};

export const RIDER_REJECTED_STORAGE_KEY = 'vb_rider_rejected_orders_v1';

export function normalizeRiderAcceptPopupConfig(
  raw?: Partial<RiderOrderAcceptPopupConfig> | null,
): RiderOrderAcceptPopupConfig {
  const timerRaw = Number(raw?.timerSeconds);
  const timerSeconds = Number.isFinite(timerRaw)
    ? Math.max(15, Math.min(300, Math.round(timerRaw)))
    : DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.timerSeconds;

  const volRaw = Number(raw?.ringtoneVolume);
  const ringtoneVolume = Number.isFinite(volRaw)
    ? Math.max(0.1, Math.min(1, Number(volRaw.toFixed(2))))
    : DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.ringtoneVolume;

  const cleanStr = (val: unknown, fallback: string, maxLen: number): string => {
    if (typeof val !== 'string') return fallback;
    const t = val.trim();
    return t ? t.slice(0, maxLen) : fallback;
  };

  return {
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.enabled,
    autoBroadcastNewOrders:
      typeof raw?.autoBroadcastNewOrders === 'boolean'
        ? raw.autoBroadcastNewOrders
        : DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.autoBroadcastNewOrders,
    timerSeconds,
    ringtoneEnabled:
      typeof raw?.ringtoneEnabled === 'boolean'
        ? raw.ringtoneEnabled
        : DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.ringtoneEnabled,
    ringtoneToneId: cleanStr(
      raw?.ringtoneToneId,
      DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.ringtoneToneId,
      64,
    ),
    ringtoneVolume,
    title: cleanStr(raw?.title, DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.title, 80),
    subtitle: cleanStr(raw?.subtitle, DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.subtitle, 160),
    acceptButtonLabel: cleanStr(
      raw?.acceptButtonLabel,
      DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.acceptButtonLabel,
      48,
    ),
    rejectButtonLabel: cleanStr(
      raw?.rejectButtonLabel,
      DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.rejectButtonLabel,
      48,
    ),
    showPickupLocation:
      typeof raw?.showPickupLocation === 'boolean'
        ? raw.showPickupLocation
        : DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.showPickupLocation,
    showDropLocation:
      typeof raw?.showDropLocation === 'boolean'
        ? raw.showDropLocation
        : DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.showDropLocation,
    showAmountAndCod:
      typeof raw?.showAmountAndCod === 'boolean'
        ? raw.showAmountAndCod
        : DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.showAmountAndCod,
    showItemsSummary:
      typeof raw?.showItemsSummary === 'boolean'
        ? raw.showItemsSummary
        : DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.showItemsSummary,
    showCustomerPhone:
      typeof raw?.showCustomerPhone === 'boolean'
        ? raw.showCustomerPhone
        : DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.showCustomerPhone,
    showDistance:
      typeof raw?.showDistance === 'boolean'
        ? raw.showDistance
        : DEFAULT_RIDER_ACCEPT_POPUP_CONFIG.showDistance,
    ...(typeof raw?.updatedAtIso === 'string' && raw.updatedAtIso.trim()
      ? { updatedAtIso: raw.updatedAtIso.trim().slice(0, 40) }
      : {}),
  };
}

export function getAvailableRiderTones(orderSoundConfig?: OrderSoundConfig): OrderToneItem[] {
  const merged = new Map<string, OrderToneItem>();
  for (const tone of BUILT_IN_ORDER_TONES) {
    merged.set(tone.id, tone);
  }
  if (orderSoundConfig?.tones && Array.isArray(orderSoundConfig.tones)) {
    for (const tone of orderSoundConfig.tones) {
      if (tone && tone.id && tone.name) {
        merged.set(tone.id, tone);
      }
    }
  }
  return Array.from(merged.values());
}

export function startRiderPopupRingtone(
  config: RiderOrderAcceptPopupConfig,
  orderSoundConfig?: OrderSoundConfig,
  durationOverrideSec?: number,
): void {
  if (!config.ringtoneEnabled) return;
  const tones = getAvailableRiderTones(orderSoundConfig);
  const activeToneId = tones.some((t) => t.id === config.ringtoneToneId)
    ? config.ringtoneToneId
    : tones[0]?.id || 'urgent_double_bell';

  const durationSeconds = Math.max(
    1,
    Math.min(120, Math.round(durationOverrideSec ?? config.timerSeconds)),
  );

  const syntheticConfig: OrderSoundConfig = {
    enabled: true,
    activeToneId,
    durationSeconds,
    volume: config.ringtoneVolume,
    loop: true,
    repeatGapMs: 900,
    tones,
  };

  const selectedTone = tones.find((t) => t.id === activeToneId) || tones[0];
  void startOrderAlertPlayback(syntheticConfig, {
    toneOverride: selectedTone,
    durationOverrideSec: durationSeconds,
    volumeOverride: config.ringtoneVolume,
    loopOverride: true,
    repeatGapOverrideMs: 900,
    isPreview: false,
  });
}

export function stopRiderPopupRingtone(): void {
  stopOrderAlertPlayback();
}

export function formatCountdownMmSs(secondsLeft: number): string {
  const s = Math.max(0, Math.floor(secondsLeft));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function isActiveRider(boy?: DeliveryBoy | null): boolean {
  if (!boy) return false;
  return boy.status !== 'offline';
}

export function getActiveRiders(deliveryBoys: DeliveryBoy[]): DeliveryBoy[] {
  return deliveryBoys.filter((b) => isActiveRider(b));
}

export function isOrderOpenForRiderAccept(order: Order): boolean {
  if (!order) return false;
  if (order.deliveryBoyId && order.deliveryBoyId.trim()) return false;
  if (order.deliveryBoyName && order.deliveryBoyName.trim()) return false;
  return order.status === 'pending' || order.status === 'confirmed' || order.status === 'packed';
}

export function readLocallyRejectedOrderKeys(): Set<string> {
  try {
    const raw = window.localStorage.getItem(RIDER_REJECTED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === 'string'));
  } catch {
    return new Set();
  }
}

export function markOrderRejectedLocally(orderId: string, riderScopeKey: string): void {
  try {
    const cur = readLocallyRejectedOrderKeys();
    cur.add(`${orderId}::${riderScopeKey}`);
    const trimmed = Array.from(cur).slice(-200);
    window.localStorage.setItem(RIDER_REJECTED_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

export function buildSamplePreviewOrder(storeName?: string, storeHubAddress?: string): Order {
  return {
    id: 'demo_rider_preview',
    orderNumber: 'ORD-DEMO-1024',
    customerId: 'demo_customer',
    customerName: 'राहुल शर्मा (Demo)',
    customerPhone: '9876543210',
    address: 'Flat 302, Green Park Residency, Main Road',
    area: 'Okhla Phase II',
    city: 'New Delhi',
    state: 'Delhi',
    pincode: '110020',
    distanceKm: 4.2,
    channel: 'website',
    paymentMethod: 'cod',
    paymentStatus: 'pending',
    subtotal: 1249,
    gstTotal: 0,
    discountTotal: 0,
    shippingFee: 49,
    grandTotal: 1298,
    amountPaid: 0,
    balanceDue: 1298,
    status: 'confirmed',
    pickupAddress: storeHubAddress || `${storeName || 'Main Store'}, Plot 42, Industrial Area`,
    pickupSourceName: storeName || 'Main Store Hub',
    items: [
      {
        productId: 'demo_p1',
        sku: 'DEMO-01',
        name: 'Sample Combo Pack',
        hsnCode: '0000',
        qty: 2,
        price: 624.5,
        gstRate: 0,
        lineTotal: 1249,
      },
    ],
  };
}
