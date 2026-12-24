export interface OutForDeliveryTemplateInput {
  to?: string;
  orderNumber?: string;
  customerName?: string;
  riderName?: string;
  riderPhone?: string;
  amountText?: string;
  otp?: string;
  storeName?: string;
  templateName?: string;
  languageCode?: string;
}

export interface WhatsAppTemplateDispatchResult {
  ok: boolean;
  configured: boolean;
  sent: boolean;
  provider: 'meta_cloud_api' | 'none';
  templateName: string;
  languageCode: string;
  messageId?: string;
  recipient?: string;
  details: string;
  dispatchedAtIso: string;
}

function normalizeWhatsAppDigits(raw?: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function sanitizeTemplateParam(raw: unknown, fallback = '-'): string {
  const cleaned = String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 160);
  return cleaned || fallback;
}

function sanitizeTemplateName(raw: string | undefined, envDefault: string): string {
  const candidate = String(raw || envDefault || 'order_out_for_delivery')
    .trim()
    .toLowerCase();
  return /^[a-z0-9_]{1,128}$/.test(candidate) ? candidate : 'order_out_for_delivery';
}

function sanitizeLanguageCode(raw: string | undefined, envDefault: string): string {
  const candidate = String(raw || envDefault || 'en').trim();
  return /^[a-z]{2}(_[A-Z]{2})?$/.test(candidate) ? candidate : 'en';
}

export async function sendOutForDeliveryWhatsAppCloudTemplate(
  input: OutForDeliveryTemplateInput,
): Promise<WhatsAppTemplateDispatchResult> {
  const dispatchedAtIso = new Date().toISOString();
  const accessToken = (process.env.WHATSAPP_CLOUD_ACCESS_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID || '').trim();
  const envTemplateName = (
    process.env.WHATSAPP_CLOUD_TEMPLATE_OUT_FOR_DELIVERY || 'order_out_for_delivery'
  ).trim();
  const envLangCode = (process.env.WHATSAPP_CLOUD_TEMPLATE_LANG || 'en').trim();
  const rawApiVersion = (process.env.WHATSAPP_CLOUD_API_VERSION || 'v21.0').trim();
  const apiVersion = /^v\d+\.\d+$/.test(rawApiVersion) ? rawApiVersion : 'v21.0';

  const templateName = sanitizeTemplateName(input.templateName, envTemplateName);
  const languageCode = sanitizeLanguageCode(input.languageCode, envLangCode);
  const to = normalizeWhatsAppDigits(input.to);

  if (!to) {
    return {
      ok: false,
      configured: Boolean(accessToken && phoneNumberId),
      sent: false,
      provider: accessToken && phoneNumberId ? 'meta_cloud_api' : 'none',
      templateName,
      languageCode,
      details: 'Valid customer WhatsApp mobile number is required.',
      dispatchedAtIso,
    };
  }

  if (!accessToken || !phoneNumberId) {
    return {
      ok: true,
      configured: false,
      sent: false,
      provider: 'none',
      templateName,
      languageCode,
      recipient: to,
      details:
        'WhatsApp Cloud API credentials (WHATSAPP_CLOUD_ACCESS_TOKEN, WHATSAPP_CLOUD_PHONE_NUMBER_ID) are not configured on the server. Use the direct WhatsApp button to send manually.',
      dispatchedAtIso,
    };
  }

  const bodyParams = [
    sanitizeTemplateParam(input.customerName, 'Customer'),
    sanitizeTemplateParam(input.orderNumber, 'ORDER'),
    sanitizeTemplateParam(input.riderName, 'Assigned Rider'),
    sanitizeTemplateParam(input.riderPhone, 'Available in app'),
    sanitizeTemplateParam(input.amountText, 'Prepaid'),
    sanitizeTemplateParam(input.otp, 'Check app'),
  ].map((text) => ({ type: 'text', text }));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  try {
    const endpoint = `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(phoneNumberId)}/messages`;
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'template',
        template: {
          name: templateName,
          language: { code: languageCode },
          components: [
            {
              type: 'body',
              parameters: bodyParams,
            },
          ],
        },
      }),
      signal: controller.signal,
    });

    const data = (await resp.json().catch(() => null)) as {
      messages?: { id?: string }[];
      error?: { message?: string; code?: number };
    } | null;

    if (!resp.ok) {
      return {
        ok: false,
        configured: true,
        sent: false,
        provider: 'meta_cloud_api',
        templateName,
        languageCode,
        recipient: to,
        details:
          data?.error?.message ||
          `WhatsApp Cloud API responded with HTTP ${resp.status}.`,
        dispatchedAtIso,
      };
    }

    const messageId = data?.messages?.[0]?.id;
    return {
      ok: true,
      configured: true,
      sent: true,
      provider: 'meta_cloud_api',
      templateName,
      languageCode,
      recipient: to,
      ...(messageId ? { messageId } : {}),
      details: `WhatsApp template "${templateName}" sent via Cloud API.`,
      dispatchedAtIso,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      configured: true,
      sent: false,
      provider: 'meta_cloud_api',
      templateName,
      languageCode,
      recipient: to,
      details: isAbort
        ? 'WhatsApp Cloud API request timed out.'
        : 'Unable to reach WhatsApp Cloud API right now.',
      dispatchedAtIso,
    };
  } finally {
    clearTimeout(timer);
  }
}
