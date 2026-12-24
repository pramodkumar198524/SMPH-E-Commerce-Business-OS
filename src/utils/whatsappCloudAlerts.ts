import type { DeliveryBoy, Order } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from './commerceHelpers';
import { appendOrderAlertLog } from './orderAutoAlert';
import { authFetch } from './authFetch';
import { persistAlertLog } from './alertLogsStore';

export interface OutForDeliveryWaResult {
  ok: boolean;
  configured: boolean;
  sent: boolean;
  provider: 'meta_cloud_api' | 'none';
  templateName: string;
  languageCode: string;
  messageId?: string;
  details: string;
  dispatchedAtIso: string;
  fallbackWaUrl: string;
}

export function buildOutForDeliveryFallbackText(params: {
  order: Order;
  rider?: DeliveryBoy | null;
  storeName: string;
}): string {
  const { order, rider, storeName } = params;
  const riderName = rider?.name || order.deliveryBoyName || 'Your rider';
  const riderPhone = rider?.phone || order.deliveryBoyPhone || '';
  const amountText =
    order.balanceDue > 0
      ? `COD Due: ${formatINR(order.balanceDue)}`
      : 'Prepaid (₹0 Due)';
  const otpText = order.deliveryOtp ? ` OTP: ${order.deliveryOtp}.` : '';
  return [
    `🛵 Out for Delivery · ${storeName}`,
    `Namaste ${order.customerName}, your order ${order.orderNumber} is out for delivery!`,
    `Rider: ${riderName}${riderPhone ? ` (${riderPhone})` : ''}.`,
    `${amountText}.${otpText}`,
  ].join(' ');
}

export async function triggerOutForDeliveryWhatsAppTemplate(params: {
  order: Order;
  rider?: DeliveryBoy | null;
  storeName: string;
  authToken?: string;
}): Promise<OutForDeliveryWaResult> {
  const { order, rider, storeName, authToken } = params;
  const fallbackText = buildOutForDeliveryFallbackText({ order, rider, storeName });
  const fallbackWaUrl = order.customerPhone
    ? buildWhatsAppLink(order.customerPhone, fallbackText)
    : '';
  const amountText =
    order.balanceDue > 0 ? `COD ${formatINR(order.balanceDue)}` : 'Prepaid';

  try {
    const resp = await authFetch('/api/whatsapp/out-for-delivery', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({
        to: order.customerPhone,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        riderName: rider?.name || order.deliveryBoyName || 'Assigned Rider',
        riderPhone: rider?.phone || order.deliveryBoyPhone || '',
        amountText,
        otp: order.deliveryOtp || '',
        storeName,
      }),
    });

    const data = (await resp.json().catch(() => null)) as Omit<
      OutForDeliveryWaResult,
      'fallbackWaUrl'
    > | null;

    if (!data) {
      return {
        ok: false,
        configured: false,
        sent: false,
        provider: 'none',
        templateName: 'order_out_for_delivery',
        languageCode: 'en',
        details: 'Unable to reach WhatsApp Cloud API endpoint.',
        dispatchedAtIso: new Date().toISOString(),
        fallbackWaUrl,
      };
    }

    appendOrderAlertLog({
      id: `wa_ofd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      orderNumber: order.orderNumber,
      trigger: 'auto_accepted',
      atIso: data.dispatchedAtIso || new Date().toISOString(),
      messageText: fallbackText,
      emailStatus: 'Skipped (WA Cloud)',
      smsStatus: data.sent
        ? `WA Sent (${data.templateName})`
        : !data.configured
          ? 'WA Not configured'
          : 'WA Failed',
    });

    void persistAlertLog({
      channel: 'whatsapp',
      status: data.sent ? `Sent (${data.templateName})` : !data.configured ? 'Not configured' : 'Failed',
      reference: order.orderNumber,
      summary: fallbackText,
      source: 'client',
      atIso: data.dispatchedAtIso || new Date().toISOString(),
    });

    return {
      ...data,
      fallbackWaUrl,
    };
  } catch {
    return {
      ok: false,
      configured: false,
      sent: false,
      provider: 'none',
      templateName: 'order_out_for_delivery',
      languageCode: 'en',
      details: 'Network error calling WhatsApp Cloud API route.',
      dispatchedAtIso: new Date().toISOString(),
      fallbackWaUrl,
    };
  }
}
