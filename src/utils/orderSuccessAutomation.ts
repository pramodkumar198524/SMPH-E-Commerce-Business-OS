import type { Order } from '../types/commerce';
import { formatINR } from './commerceCore';

export type OrderStatusPopupStage = 'confirmed' | 'shipped' | 'delivered';

export interface OrderSuccessPopupPreset {
  id: string;
  name: string;
  title: string;
  message: string;
  buttonLabel: string;
  pdfFooterNote: string;
  enabled: boolean;
}

export interface OrderStatusStagePopupConfig {
  enabled: boolean;
  title: string;
  message: string;
  buttonLabel: string;
}

export interface OrderSuccessAutomationConfig {
  enabled: boolean;
  autoGeneratePdf: boolean;
  autoDownloadPdf: boolean;
  autoOpenPdfPreview: boolean;
  showProductPhotosInPdf: boolean;
  showQrCodeInPdf: boolean;
  showTrackingLinkInPdf: boolean;
  popupTitle: string;
  popupMessage: string;
  checkOrderButtonLabel: string;
  pdfFooterNote: string;
  activePresetId?: string;
  presets: OrderSuccessPopupPreset[];
  statusPopupsEnabled: boolean;
  playChimeOnStatusPopup: boolean;
  acceptedPopup: OrderStatusStagePopupConfig;
  shippedPopup: OrderStatusStagePopupConfig;
  deliveredPopup: OrderStatusStagePopupConfig;
  updatedAtIso?: string;
}

export const DEFAULT_ORDER_SUCCESS_AUTOMATION_CONFIG: OrderSuccessAutomationConfig = {
  enabled: true,
  autoGeneratePdf: true,
  autoDownloadPdf: true,
  autoOpenPdfPreview: true,
  showProductPhotosInPdf: true,
  showQrCodeInPdf: true,
  showTrackingLinkInPdf: true,
  popupTitle: 'Order Placed Successfully!',
  popupMessage:
    'Thank you {customerName}! Your order {orderNumber} of {total} is confirmed. Your PDF receipt with product photos, tracking link, and QR code is ready.',
  checkOrderButtonLabel: 'Check & Track Order',
  pdfFooterNote: 'Scan the QR code or click the link above anytime to track your order live.',
  activePresetId: 'default_en',
  presets: [
    {
      id: 'default_en',
      name: 'Standard English',
      title: 'Order Placed Successfully!',
      message:
        'Thank you {customerName}! Your order {orderNumber} of {total} is confirmed. Your PDF receipt with product photos, tracking link, and QR code is ready.',
      buttonLabel: 'Check & Track Order',
      pdfFooterNote: 'Scan the QR code or click the link above anytime to track your order live.',
      enabled: true,
    },
    {
      id: 'default_hi',
      name: 'Hindi Welcome (हिन्दी)',
      title: 'ऑर्डर सफलतापूर्वक दर्ज हो गया!',
      message:
        'धन्यवाद {customerName}! आपका ऑर्डर {orderNumber} ({total}) सफलतापूर्वक हो गया है। फोटो, लिंक और QR कोड वाली PDF रसीद तैयार है।',
      buttonLabel: 'ऑर्डर चेक / ट्रैक करें',
      pdfFooterNote: 'किसी भी समय अपना ऑर्डर ट्रैक करने के लिए QR कोड स्कैन करें या ऊपर दिए गए लिंक पर क्लिक करें।',
      enabled: true,
    },
  ],
  statusPopupsEnabled: true,
  playChimeOnStatusPopup: true,
  acceptedPopup: {
    enabled: true,
    title: 'Seller Accepted Your Order!',
    message:
      'Great news {customerName}! {storeName} has accepted order {orderNumber} ({total}) and started preparing your items.',
    buttonLabel: 'View Order Status',
  },
  shippedPopup: {
    enabled: true,
    title: 'Your Order Is On The Way!',
    message:
      'Your order {orderNumber} from {storeName} has been dispatched. Track live delivery updates anytime using the button below.',
    buttonLabel: 'Track Shipment',
  },
  deliveredPopup: {
    enabled: true,
    title: 'Order Delivered Successfully!',
    message:
      'Thank you for shopping with {storeName}! Order {orderNumber} ({total}) has been successfully delivered.',
    buttonLabel: 'View Order & Receipt',
  },
};

function cleanText(val: unknown, fallback: string, maxLen: number): string {
  if (typeof val !== 'string') return fallback;
  const t = val.trim();
  return t ? t.slice(0, maxLen) : fallback;
}

function normalizeStage(
  raw: Partial<OrderStatusStagePopupConfig> | undefined,
  fallback: OrderStatusStagePopupConfig,
): OrderStatusStagePopupConfig {
  return {
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : fallback.enabled,
    title: cleanText(raw?.title, fallback.title, 90),
    message: cleanText(raw?.message, fallback.message, 320),
    buttonLabel: cleanText(raw?.buttonLabel, fallback.buttonLabel, 48),
  };
}

export function normalizeOrderSuccessAutomationConfig(
  raw?: Partial<OrderSuccessAutomationConfig> | null,
): OrderSuccessAutomationConfig {
  const def = DEFAULT_ORDER_SUCCESS_AUTOMATION_CONFIG;
  const rawPresets = Array.isArray(raw?.presets) ? raw!.presets : def.presets;
  const presets: OrderSuccessPopupPreset[] = [];
  const seenIds = new Set<string>();

  for (const p of rawPresets) {
    if (presets.length >= 10) break;
    if (!p || typeof p !== 'object') continue;
    const id =
      String(p.id || '')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 48) || `preset_${presets.length + 1}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    presets.push({
      id,
      name: cleanText(p.name, `Preset ${presets.length + 1}`, 48),
      title: cleanText(p.title, def.popupTitle, 90),
      message: cleanText(p.message, def.popupMessage, 320),
      buttonLabel: cleanText(p.buttonLabel, def.checkOrderButtonLabel, 48),
      pdfFooterNote: cleanText(p.pdfFooterNote, def.pdfFooterNote, 200),
      enabled: p.enabled !== false,
    });
  }

  return {
    enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : def.enabled,
    autoGeneratePdf:
      typeof raw?.autoGeneratePdf === 'boolean' ? raw.autoGeneratePdf : def.autoGeneratePdf,
    autoDownloadPdf:
      typeof raw?.autoDownloadPdf === 'boolean' ? raw.autoDownloadPdf : def.autoDownloadPdf,
    autoOpenPdfPreview:
      typeof raw?.autoOpenPdfPreview === 'boolean'
        ? raw.autoOpenPdfPreview
        : def.autoOpenPdfPreview,
    showProductPhotosInPdf:
      typeof raw?.showProductPhotosInPdf === 'boolean'
        ? raw.showProductPhotosInPdf
        : def.showProductPhotosInPdf,
    showQrCodeInPdf:
      typeof raw?.showQrCodeInPdf === 'boolean' ? raw.showQrCodeInPdf : def.showQrCodeInPdf,
    showTrackingLinkInPdf:
      typeof raw?.showTrackingLinkInPdf === 'boolean'
        ? raw.showTrackingLinkInPdf
        : def.showTrackingLinkInPdf,
    popupTitle: cleanText(raw?.popupTitle, def.popupTitle, 90),
    popupMessage: cleanText(raw?.popupMessage, def.popupMessage, 320),
    checkOrderButtonLabel: cleanText(
      raw?.checkOrderButtonLabel,
      def.checkOrderButtonLabel,
      48,
    ),
    pdfFooterNote: cleanText(raw?.pdfFooterNote, def.pdfFooterNote, 200),
    ...(typeof raw?.activePresetId === 'string' && raw.activePresetId.trim()
      ? { activePresetId: raw.activePresetId.trim().slice(0, 48) }
      : {}),
    presets,
    statusPopupsEnabled:
      typeof raw?.statusPopupsEnabled === 'boolean'
        ? raw.statusPopupsEnabled
        : def.statusPopupsEnabled,
    playChimeOnStatusPopup:
      typeof raw?.playChimeOnStatusPopup === 'boolean'
        ? raw.playChimeOnStatusPopup
        : def.playChimeOnStatusPopup,
    acceptedPopup: normalizeStage(raw?.acceptedPopup, def.acceptedPopup),
    shippedPopup: normalizeStage(raw?.shippedPopup, def.shippedPopup),
    deliveredPopup: normalizeStage(raw?.deliveredPopup, def.deliveredPopup),
    ...(typeof raw?.updatedAtIso === 'string' && raw.updatedAtIso.trim()
      ? { updatedAtIso: raw.updatedAtIso.trim().slice(0, 40) }
      : {}),
  };
}

export function resolveOrderTemplateText(
  template: string,
  order: Pick<Order, 'orderNumber' | 'customerName' | 'grandTotal'>,
  storeName: string,
): string {
  return String(template || '')
    .replace(/\{orderNumber\}/g, order.orderNumber || 'ORDER')
    .replace(/\{customerName\}/g, order.customerName || 'Customer')
    .replace(/\{storeName\}/g, storeName || 'Store')
    .replace(/\{total\}/g, formatINR(order.grandTotal || 0));
}

export function buildOrderTrackUrl(orderNumber: string): string {
  const safeNum = encodeURIComponent(String(orderNumber || '').trim());
  if (typeof window === 'undefined') {
    return `/?trackOrder=${safeNum}`;
  }
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?trackOrder=${safeNum}#track=${safeNum}`;
}

export function playSoftStatusChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    const now = ctx.currentTime;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      gain.gain.setValueAtTime(0.001, now + i * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.3);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 900);
  } catch {
    // ignore audio restrictions
  }
}
