import type {
  DeliveryBoy,
  Order,
  OrderAutoAlertConfig,
} from '../types/commerce';
import { buildWhatsAppLink, formatINR } from './commerceHelpers';
import {
  appendOrderAlertLog,
  buildSmsAlertLink,
  isValidAlertPhone,
  type DispatchOrderAlertResponse,
} from './orderAutoAlert';
import { authFetch } from './authFetch';
import { persistAlertLog } from './alertLogsStore';

export type ReceiptRecipientRole = 'customer' | 'merchant' | 'rider' | 'alert';

export interface ReceiptRecipient {
  role: ReceiptRecipientRole;
  label: string;
  phone: string;
}

function normalizePhoneDedupeKey(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91') && digits.length === 12) {
    return digits.slice(2);
  }
  return digits.slice(-10) || digits;
}

export function formatDeliveryReceiptMessage(params: {
  order: Order;
  rider?: DeliveryBoy | null;
  storeName: string;
  pickupAddress: string;
  dropAddress: string;
  acceptedAtIso?: string;
}): string {
  const { order, rider, storeName, pickupAddress, dropAddress } = params;
  const riderName = rider?.name || order.deliveryBoyName || 'Assigned Rider';
  const riderPhone = rider?.phone || order.deliveryBoyPhone || '';
  const paymentLabel =
    order.paymentMethod?.toLowerCase() === 'cod'
      ? order.paymentStatus === 'paid'
        ? 'COD (Paid)'
        : `COD (Collect ${formatINR(order.balanceDue > 0 ? order.balanceDue : order.grandTotal)})`
      : `${(order.paymentMethod || 'PREPAID').toUpperCase()} (${order.paymentStatus === 'paid' ? 'Paid' : 'Pending'})`;

  const itemsText =
    order.items && order.items.length > 0
      ? order.items
          .slice(0, 5)
          .map((it) => `${it.name} x${it.qty}`)
          .join(', ') + (order.items.length > 5 ? ` +${order.items.length - 5} more` : '')
      : 'Order parcel';

  const acceptedDate = params.acceptedAtIso ? new Date(params.acceptedAtIso) : new Date();
  const timeText = Number.isNaN(acceptedDate.getTime())
    ? new Date().toLocaleString('en-IN')
    : acceptedDate.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });

  const lines = [
    `✅ Delivery Receipt · ${storeName}`,
    `Order: ${order.orderNumber}`,
    `Accepted At: ${timeText}`,
    `Rider: ${riderName}${riderPhone ? ` (${riderPhone})` : ''}`,
    `Customer: ${order.customerName}${order.customerPhone ? ` (${order.customerPhone})` : ''}`,
    `Items: ${itemsText}`,
    `Total: ${formatINR(order.grandTotal)} · ${paymentLabel}`,
    ...(order.deliveryOtp ? [`Delivery OTP: ${order.deliveryOtp}`] : []),
    `Pickup: ${pickupAddress}`,
    `Drop: ${dropAddress}`,
  ];

  return lines.join('\n').slice(0, 900);
}

export function collectRegisteredReceiptRecipients(params: {
  order: Order;
  rider?: DeliveryBoy | null;
  merchantWhatsapp?: string;
  orderAutoAlertConfig?: OrderAutoAlertConfig;
}): ReceiptRecipient[] {
  const { order, rider, merchantWhatsapp, orderAutoAlertConfig } = params;
  const out: ReceiptRecipient[] = [];
  const seen = new Set<string>();

  const pushUnique = (role: ReceiptRecipientRole, label: string, rawPhone?: string) => {
    const cleaned = (rawPhone || '').trim();
    if (!cleaned || !isValidAlertPhone(cleaned)) return;
    const key = normalizePhoneDedupeKey(cleaned);
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push({ role, label, phone: cleaned });
  };

  pushUnique('customer', 'Customer', order.customerPhone);
  pushUnique('merchant', 'Store', merchantWhatsapp);
  pushUnique(
    'rider',
    rider?.name
      ? `Rider (${rider.name})`
      : order.deliveryBoyName
        ? `Rider (${order.deliveryBoyName})`
        : 'Rider',
    rider?.phone || order.deliveryBoyPhone,
  );

  if (orderAutoAlertConfig?.recipients) {
    for (const r of orderAutoAlertConfig.recipients) {
      if (r.enabled && r.channel === 'sms') {
        pushUnique('alert', r.label?.trim() || 'Registered Alert', r.value);
      }
    }
  }

  return out;
}

export function buildDeliveryReceiptSmsLink(phone: string, text: string): string {
  return buildSmsAlertLink(phone, text);
}

export function buildDeliveryReceiptWhatsAppLink(phone: string, text: string): string {
  return buildWhatsAppLink(phone, text);
}

export async function sendDeliveryReceiptSmsAuto(params: {
  orderNumber: string;
  subject: string;
  messageText: string;
  phones: string[];
  authToken?: string;
}): Promise<DispatchOrderAlertResponse> {
  const validPhones = Array.from(
    new Set(params.phones.map((p) => p.trim()).filter((p) => isValidAlertPhone(p))),
  );
  if (validPhones.length === 0) {
    return {
      ok: false,
      email: {
        configured: false,
        sentCount: 0,
        failedCount: 0,
        provider: 'none',
        details: 'No email requested',
      },
      sms: {
        configured: false,
        sentCount: 0,
        failedCount: 0,
        provider: 'none',
        details: 'कोई वैध रजिस्टर्ड मोबाइल नंबर नहीं मिला।',
      },
      messageText: params.messageText,
      dispatchedAtIso: new Date().toISOString(),
    };
  }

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
        subject: params.subject,
        messageText: params.messageText,
        emails: [],
        phones: validPhones,
      }),
    });

    const data = (await resp.json().catch(() => null)) as DispatchOrderAlertResponse | null;
    if (!resp.ok || !data) {
      return {
        ok: false,
        email: {
          configured: false,
          sentCount: 0,
          failedCount: 0,
          provider: 'none',
          details: 'No email requested',
        },
        sms: {
          configured: false,
          sentCount: 0,
          failedCount: validPhones.length,
          provider: 'none',
          details: 'सर्वर से कनेक्ट नहीं हो सका — नीचे SMS/WhatsApp बटन से तुरंत भेजें।',
        },
        messageText: params.messageText,
        dispatchedAtIso: new Date().toISOString(),
      };
    }

    appendOrderAlertLog({
      id: `rcpt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      orderNumber: params.orderNumber,
      trigger: 'auto_accepted',
      atIso: data.dispatchedAtIso || new Date().toISOString(),
      messageText: params.messageText,
      emailStatus: 'Skipped (Receipt SMS)',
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
    return {
      ok: false,
      email: {
        configured: false,
        sentCount: 0,
        failedCount: 0,
        provider: 'none',
        details: 'No email requested',
      },
      sms: {
        configured: false,
        sentCount: 0,
        failedCount: validPhones.length,
        provider: 'none',
        details: 'नेटवर्क समस्या — नीचे SMS/WhatsApp बटन से सीधे भेजें।',
      },
      messageText: params.messageText,
      dispatchedAtIso: new Date().toISOString(),
    };
  }
}
