import type { Order } from '../types/commerce';
import { buildWhatsAppLink } from './commerceHelpers';
import {
  appendOrderAlertLog,
  buildSmsAlertLink,
  isValidAlertPhone,
  type DispatchOrderAlertResponse,
} from './orderAutoAlert';
import { authFetch } from './authFetch';
import { persistAlertLog } from './alertLogsStore';

export const GEOFENCE_ALERT_RADIUS_METERS = 500;

export function computeGeofenceDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function isWithinGeofenceRadius(
  distanceMeters: number,
  radiusMeters: number = GEOFENCE_ALERT_RADIUS_METERS,
): boolean {
  return Number.isFinite(distanceMeters) && distanceMeters >= 0 && distanceMeters <= radiusMeters;
}

export function formatDistanceCompact(distanceMeters?: number | null): string {
  if (typeof distanceMeters !== 'number' || !Number.isFinite(distanceMeters) || distanceMeters < 0) {
    return '';
  }
  if (distanceMeters < 1000) {
    return `${Math.round(distanceMeters)} m`;
  }
  return `${(distanceMeters / 1000).toFixed(1)} km`;
}

export function formatGeofenceAlertMessage(params: {
  order: Pick<
    Order,
    'orderNumber' | 'customerName' | 'deliveryBoyName' | 'deliveryOtp'
  >;
  distanceMeters: number;
  storeName?: string;
}): string {
  const { order, distanceMeters, storeName } = params;
  const distText = formatDistanceCompact(distanceMeters) || '500 m';
  const riderText = order.deliveryBoyName ? ` (${order.deliveryBoyName})` : '';
  const otpText = order.deliveryOtp ? ` OTP: ${order.deliveryOtp}.` : '';
  return [
    `📍 ${storeName || 'Delivery'} Alert: Your rider${riderText} is within ${distText} of your delivery location for Order ${order.orderNumber}!`,
    `Please be ready to receive your order.${otpText}`,
  ]
    .join(' ')
    .slice(0, 420);
}

export function playGeofenceProximitySound(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const tones = [
      { freq: 659.25, start: 0, dur: 0.14 },
      { freq: 880, start: 0.16, dur: 0.22 },
    ];
    for (const t of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(t.freq, now + t.start);
      gain.gain.setValueAtTime(0.0001, now + t.start);
      gain.gain.exponentialRampToValueAtTime(0.14, now + t.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t.start + t.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + t.start);
      osc.stop(now + t.start + t.dur + 0.02);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 650);
  } catch {
    // Ignore autoplay restriction errors silently
  }
}

export function buildGeofenceSmsLink(phone: string, text: string): string {
  return buildSmsAlertLink(phone, text);
}

export function buildGeofenceWhatsAppLink(phone: string, text: string): string {
  return buildWhatsAppLink(phone, text);
}

export async function dispatchGeofenceCustomerSms(params: {
  orderNumber: string;
  customerPhone?: string;
  messageText: string;
  authToken?: string;
}): Promise<DispatchOrderAlertResponse | null> {
  const phone = (params.customerPhone || '').trim();
  if (!phone || !isValidAlertPhone(phone)) return null;

  try {
    const resp = await authFetch('/api/alerts/order-notify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(params.authToken ? { Authorization: `Bearer ${params.authToken}` } : {}),
      },
      body: JSON.stringify({
        orderNumber: params.orderNumber,
        trigger: 'auto_accepted',
        subject: `Rider Within 500m · Order ${params.orderNumber}`,
        messageText: params.messageText,
        emails: [],
        phones: [phone],
      }),
    });

    const data = (await resp.json().catch(() => null)) as DispatchOrderAlertResponse | null;
    if (!resp.ok || !data) return null;

    appendOrderAlertLog({
      id: `geo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      orderNumber: params.orderNumber,
      trigger: 'auto_accepted',
      atIso: data.dispatchedAtIso || new Date().toISOString(),
      messageText: params.messageText,
      emailStatus: 'Skipped (Geofence)',
      smsStatus:
        data.sms.sentCount > 0
          ? `Sent (${data.sms.sentCount})`
          : data.sms.provider === 'none'
            ? 'Not configured'
            : `Failed (${data.sms.failedCount})`,
    });
    void persistAlertLog({
      channel: 'sms',
      status: data.sms.sentCount > 0 ? `Sent (${data.sms.sentCount})` : data.sms.provider === 'none' ? 'Not configured' : 'Failed',
      reference: params.orderNumber,
      summary: params.messageText,
      source: 'client',
      atIso: data.dispatchedAtIso || new Date().toISOString(),
    });
    return data;
  } catch {
    return null;
  }
}
