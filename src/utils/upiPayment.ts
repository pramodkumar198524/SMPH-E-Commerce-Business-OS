import type { UpiPaymentConfig } from '../types/commerce';

export const DEFAULT_UPI_PAYMENT_CONFIG: UpiPaymentConfig = {
  enabled: false,
  upiId: '',
  payeeName: '',
  qrMode: 'dynamic',
  qrImageUrl: '',
  instructions:
    'किसी भी UPI ऐप (PhonePe, Google Pay, Paytm, BHIM) से QR स्कैन करके पेमेंट करें और 12 अंकों का UTR / Ref नंबर दर्ज करें।',
  requireUtrConfirmation: true,
  autoAcceptOnPayment: true,
};

export const UPI_QR_IMAGE_MAX_LEN = 38000;

export function isValidUpiId(raw: string | undefined | null): boolean {
  const val = String(raw || '').trim();
  if (!val || val.length > 80) return false;
  return /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/.test(val);
}

export function isValidUtrNumber(raw: string | undefined | null): boolean {
  const cleaned = String(raw || '').replace(/\D/g, '');
  return /^\d{12}$/.test(cleaned);
}

export function cleanUtrInput(raw: string): string {
  return String(raw || '').replace(/\D/g, '').slice(0, 12);
}

export function isSafeQrImageUrl(raw: string | undefined | null): boolean {
  const val = String(raw || '').trim();
  if (!val) return false;
  if (val.length > UPI_QR_IMAGE_MAX_LEN) return false;
  if (/^https?:\/\//i.test(val)) return true;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(val)) return true;
  return false;
}

export function normalizeUpiPaymentConfig(
  raw?: Partial<UpiPaymentConfig> | null,
  fallbackStoreName?: string,
): UpiPaymentConfig {
  const upiId = typeof raw?.upiId === 'string' ? raw.upiId.trim().slice(0, 80) : '';
  const payeeName =
    typeof raw?.payeeName === 'string' && raw.payeeName.trim()
      ? raw.payeeName.trim().slice(0, 80)
      : String(fallbackStoreName || '').trim().slice(0, 80);
  const qrMode = raw?.qrMode === 'custom_image' ? 'custom_image' : 'dynamic';
  const qrImageUrl =
    typeof raw?.qrImageUrl === 'string' && isSafeQrImageUrl(raw.qrImageUrl)
      ? raw.qrImageUrl.trim()
      : '';
  const instructions =
    typeof raw?.instructions === 'string'
      ? raw.instructions.trim().slice(0, 300)
      : DEFAULT_UPI_PAYMENT_CONFIG.instructions;

  return {
    enabled: Boolean(raw?.enabled),
    upiId,
    payeeName,
    qrMode,
    qrImageUrl,
    instructions,
    requireUtrConfirmation:
      typeof raw?.requireUtrConfirmation === 'boolean'
        ? raw.requireUtrConfirmation
        : DEFAULT_UPI_PAYMENT_CONFIG.requireUtrConfirmation,
    autoAcceptOnPayment:
      typeof raw?.autoAcceptOnPayment === 'boolean'
        ? raw.autoAcceptOnPayment
        : DEFAULT_UPI_PAYMENT_CONFIG.autoAcceptOnPayment,
    ...(typeof raw?.updatedAtIso === 'string' && raw.updatedAtIso
      ? { updatedAtIso: raw.updatedAtIso.slice(0, 40) }
      : {}),
  };
}

export function buildUpiPayUri(params: {
  upiId: string;
  payeeName?: string;
  amount?: number;
  note?: string;
}): string {
  const pa = params.upiId.trim();
  const pn = (params.payeeName || 'Merchant').trim().slice(0, 60);
  const query = new URLSearchParams();
  query.set('pa', pa);
  query.set('pn', pn);
  if (typeof params.amount === 'number' && Number.isFinite(params.amount) && params.amount > 0) {
    query.set('am', params.amount.toFixed(2));
  }
  query.set('cu', 'INR');
  if (params.note && params.note.trim()) {
    query.set('tn', params.note.trim().slice(0, 50));
  }
  return `upi://pay?${query.toString()}`;
}

export function isUpiQrActive(cfg?: Partial<UpiPaymentConfig> | null): boolean {
  if (!cfg?.enabled) return false;
  if (cfg.qrMode === 'custom_image' && isSafeQrImageUrl(cfg.qrImageUrl)) return true;
  return isValidUpiId(cfg.upiId);
}

export function formatUpiDeliveryNote(utr: string, existingNote?: string): string {
  const cleanedUtr = cleanUtrInput(utr);
  const prefix = isValidUtrNumber(cleanedUtr)
    ? `UPI UTR: ${cleanedUtr} (Pending Verification)`
    : '';
  const extra = String(existingNote || '').trim();
  if (prefix && extra) return `${prefix} | ${extra}`.slice(0, 240);
  return (prefix || extra).slice(0, 240);
}
