import type {
  OrderAlertRecipient,
  OrderAutoAlertConfig,
  OrderItem,
} from '../types/commerce';
import { formatINR } from './commerceCore';
import { authFetch } from './authFetch';
import { persistAlertLog } from './alertLogsStore';

export const DEFAULT_ORDER_ALERT_TEMPLATE =
  'नया ऑर्डर अलर्ट ({statusLabel}) | {storeName}\nऑर्डर नं.: {orderNumber}\nग्राहक: {customerName} ({customerPhone})\nराशि: {amount} ({paymentMethod})\nपता: {address}\nआइटम: {items}';

export const DEFAULT_ORDER_AUTO_ALERT_CONFIG: OrderAutoAlertConfig = {
  autoAcceptEnabled: true,
  autoAcceptSeconds: 60,
  emailAlertsEnabled: true,
  smsAlertsEnabled: true,
  sendOnNewOrder: true,
  sendOnAutoAccept: true,
  messageTemplate: DEFAULT_ORDER_ALERT_TEMPLATE,
  recipients: [],
};

export const MAX_ALERT_RECIPIENTS = 20;
const ALERT_LOG_STORAGE_KEY = 'vb_order_alert_logs_v1';

export interface OrderAlertHistoryEntry {
  id: string;
  orderNumber: string;
  trigger: 'new_order' | 'auto_accepted' | 'test';
  atIso: string;
  messageText: string;
  emailStatus: string;
  smsStatus: string;
}

export function isValidAlertEmail(raw: string): boolean {
  const s = raw.trim();
  return s.length >= 5 && s.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

export function isValidAlertPhone(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function normalizeOrderAutoAlertConfig(
  raw?: Partial<OrderAutoAlertConfig> | null,
): OrderAutoAlertConfig {
  const secRaw = Number(raw?.autoAcceptSeconds);
  const autoAcceptSeconds = Number.isFinite(secRaw)
    ? Math.max(10, Math.min(300, Math.round(secRaw)))
    : DEFAULT_ORDER_AUTO_ALERT_CONFIG.autoAcceptSeconds;

  const templateRaw = typeof raw?.messageTemplate === 'string' ? raw.messageTemplate.trim() : '';
  const messageTemplate = templateRaw
    ? templateRaw.slice(0, 600)
    : DEFAULT_ORDER_AUTO_ALERT_CONFIG.messageTemplate;

  const recipients: OrderAlertRecipient[] = [];
  const seen = new Set<string>();
  for (const r of Array.isArray(raw?.recipients) ? raw.recipients : []) {
    if (recipients.length >= MAX_ALERT_RECIPIENTS) break;
    if (!r || typeof r !== 'object') continue;
    const channel = r.channel === 'email' ? 'email' : r.channel === 'sms' ? 'sms' : null;
    if (!channel) continue;
    const value = String(r.value || '').trim().slice(0, 120);
    if (!value) continue;
    const dedupeKey = `${channel}:${value.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const safeId =
      String(r.id || '')
        .trim()
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 64) || `rcp_${Date.now()}_${recipients.length}`;

    const label = String(r.label || '').trim().slice(0, 60);
    recipients.push({
      id: safeId,
      ...(label ? { label } : {}),
      channel,
      value,
      enabled: r.enabled !== false,
    });
  }

  return {
    autoAcceptEnabled:
      typeof raw?.autoAcceptEnabled === 'boolean'
        ? raw.autoAcceptEnabled
        : DEFAULT_ORDER_AUTO_ALERT_CONFIG.autoAcceptEnabled,
    autoAcceptSeconds,
    emailAlertsEnabled:
      typeof raw?.emailAlertsEnabled === 'boolean'
        ? raw.emailAlertsEnabled
        : DEFAULT_ORDER_AUTO_ALERT_CONFIG.emailAlertsEnabled,
    smsAlertsEnabled:
      typeof raw?.smsAlertsEnabled === 'boolean'
        ? raw.smsAlertsEnabled
        : DEFAULT_ORDER_AUTO_ALERT_CONFIG.smsAlertsEnabled,
    sendOnNewOrder:
      typeof raw?.sendOnNewOrder === 'boolean'
        ? raw.sendOnNewOrder
        : DEFAULT_ORDER_AUTO_ALERT_CONFIG.sendOnNewOrder,
    sendOnAutoAccept:
      typeof raw?.sendOnAutoAccept === 'boolean'
        ? raw.sendOnAutoAccept
        : DEFAULT_ORDER_AUTO_ALERT_CONFIG.sendOnAutoAccept,
    messageTemplate,
    recipients,
    ...(typeof raw?.updatedAtIso === 'string' && raw.updatedAtIso.trim()
      ? { updatedAtIso: raw.updatedAtIso.trim().slice(0, 40) }
      : {}),
  };
}

export interface OrderAlertMessageInput {
  orderNumber: string;
  customerName: string;
  customerPhone?: string;
  address?: string;
  pincode?: string;
  paymentMethod?: string;
  grandTotal: number;
  items?: OrderItem[];
  storeName?: string;
  trigger: 'new_order' | 'auto_accepted' | 'test';
}

export function formatOrderAlertTextMessage(
  template: string,
  input: OrderAlertMessageInput,
): string {
  const statusLabel =
    input.trigger === 'auto_accepted'
      ? 'ऑटो-स्वीकार हुआ'
      : input.trigger === 'test'
        ? 'टेस्ट अलर्ट'
        : 'नया ऑर्डर';
  const itemsText =
    input.items && input.items.length > 0
      ? input.items
          .slice(0, 5)
          .map((it) => `${it.name} x${it.qty}`)
          .join(', ') + (input.items.length > 5 ? ` +${input.items.length - 5}` : '')
      : 'Order items';
  const addrText = [input.address, input.pincode].filter(Boolean).join(' - ') || '—';

  const base = (template || DEFAULT_ORDER_ALERT_TEMPLATE).trim();
  return base
    .replace(/\{statusLabel\}/g, statusLabel)
    .replace(/\{storeName\}/g, input.storeName || 'Store')
    .replace(/\{orderNumber\}/g, input.orderNumber || '—')
    .replace(/\{customerName\}/g, input.customerName || 'Customer')
    .replace(/\{customerPhone\}/g, input.customerPhone || '—')
    .replace(/\{amount\}/g, formatINR(input.grandTotal || 0))
    .replace(/\{paymentMethod\}/g, (input.paymentMethod || 'cod').toUpperCase())
    .replace(/\{address\}/g, addrText)
    .replace(/\{items\}/g, itemsText)
    .slice(0, 900);
}

export interface DispatchOrderAlertResponse {
  ok: boolean;
  email: {
    configured: boolean;
    sentCount: number;
    failedCount: number;
    provider: 'resend' | 'webhook' | 'none';
    details: string;
  };
  sms: {
    configured: boolean;
    sentCount: number;
    failedCount: number;
    provider: 'twilio' | 'webhook' | 'none';
    details: string;
  };
  messageText: string;
  dispatchedAtIso: string;
  error?: string;
}

export function loadOrderAlertLogs(): OrderAlertHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(ALERT_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

export function appendOrderAlertLog(entry: OrderAlertHistoryEntry): OrderAlertHistoryEntry[] {
  const next = [entry, ...loadOrderAlertLogs()].slice(0, 12);
  try {
    window.localStorage.setItem(ALERT_LOG_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function clearOrderAlertLogs(): void {
  try {
    window.localStorage.removeItem(ALERT_LOG_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function dispatchOrderAlertNotifications(params: {
  config: OrderAutoAlertConfig;
  order: OrderAlertMessageInput;
  subject?: string;
  authToken?: string;
}): Promise<DispatchOrderAlertResponse> {
  const cfg = normalizeOrderAutoAlertConfig(params.config);
  const emailTargets = cfg.emailAlertsEnabled
    ? cfg.recipients
        .filter((r) => r.enabled && r.channel === 'email' && isValidAlertEmail(r.value))
        .map((r) => r.value)
    : [];
  const smsTargets = cfg.smsAlertsEnabled
    ? cfg.recipients
        .filter((r) => r.enabled && r.channel === 'sms' && isValidAlertPhone(r.value))
        .map((r) => r.value)
    : [];

  const messageText = formatOrderAlertTextMessage(cfg.messageTemplate, params.order);
  const subject =
    params.subject ||
    `${params.order.trigger === 'auto_accepted' ? 'ऑटो-स्वीकार' : params.order.trigger === 'test' ? 'टेस्ट' : 'नया'} ऑर्डर अलर्ट: ${params.order.orderNumber}`;

  try {
    const resp = await authFetch('/api/alerts/order-notify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(params.authToken ? { Authorization: `Bearer ${params.authToken}` } : {}),
      },
      body: JSON.stringify({
        orderNumber: params.order.orderNumber,
        trigger: params.order.trigger,
        subject,
        messageText,
        emails: emailTargets,
        phones: smsTargets,
      }),
    });

    const data = (await resp.json().catch(() => null)) as DispatchOrderAlertResponse | null;
    if (!resp.ok || !data) {
      return {
        ok: false,
        email: {
          configured: false,
          sentCount: 0,
          failedCount: emailTargets.length,
          provider: 'none',
          details: 'सर्वर से कनेक्ट नहीं हो सका।',
        },
        sms: {
          configured: false,
          sentCount: 0,
          failedCount: smsTargets.length,
          provider: 'none',
          details: 'सर्वर से कनेक्ट नहीं हो सका।',
        },
        messageText,
        dispatchedAtIso: new Date().toISOString(),
        error: data?.error || 'Unable to dispatch alerts.',
      };
    }

    appendOrderAlertLog({
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      orderNumber: params.order.orderNumber,
      trigger: params.order.trigger,
      atIso: data.dispatchedAtIso || new Date().toISOString(),
      messageText,
      emailStatus:
        emailTargets.length === 0
          ? 'Off / No Email'
          : data.email.sentCount > 0
            ? `Sent (${data.email.sentCount})`
            : data.email.provider === 'none'
              ? 'Not configured'
              : `Failed (${data.email.failedCount})`,
      smsStatus:
        smsTargets.length === 0
          ? 'Off / No Mobile'
          : data.sms.sentCount > 0
            ? `Sent (${data.sms.sentCount})`
            : data.sms.provider === 'none'
              ? 'Not configured'
              : `Failed (${data.sms.failedCount})`,
    });

    const atIso = data.dispatchedAtIso || new Date().toISOString();
    if (emailTargets.length > 0) {
      void persistAlertLog({
        channel: 'email',
        status: data.email.sentCount > 0 ? `Sent (${data.email.sentCount})` : data.email.provider === 'none' ? 'Not configured' : 'Failed',
        reference: params.order.orderNumber,
        summary: messageText,
        source: 'client',
        atIso,
      });
    }
    if (smsTargets.length > 0) {
      void persistAlertLog({
        channel: 'sms',
        status: data.sms.sentCount > 0 ? `Sent (${data.sms.sentCount})` : data.sms.provider === 'none' ? 'Not configured' : 'Failed',
        reference: params.order.orderNumber,
        summary: messageText,
        source: 'client',
        atIso,
      });
    }

    return data;
  } catch {
    return {
      ok: false,
      email: {
        configured: false,
        sentCount: 0,
        failedCount: emailTargets.length,
        provider: 'none',
        details: 'नेटवर्क समस्या के कारण ईमेल अलर्ट नहीं गया।',
      },
      sms: {
        configured: false,
        sentCount: 0,
        failedCount: smsTargets.length,
        provider: 'none',
        details: 'नेटवर्क समस्या के कारण SMS अलर्ट नहीं गया।',
      },
      messageText,
      dispatchedAtIso: new Date().toISOString(),
    };
  }
}

export function buildMailtoAlertLink(emails: string[], subject: string, body: string): string {
  const to = emails
    .filter((e) => isValidAlertEmail(e))
    .map((e) => e.trim())
    .join(',');
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildSmsAlertLink(phone: string, body: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  return `sms:${digits}?body=${encodeURIComponent(body)}`;
}
