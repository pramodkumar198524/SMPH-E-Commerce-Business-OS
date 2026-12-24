import crypto from 'crypto';

export interface ServerAlertEvent {
  id: string;
  channel: 'email' | 'sms' | 'whatsapp' | 'webhook_razorpay' | 'webhook_cashfree';
  status: 'sent' | 'verified' | 'unconfigured' | 'failed';
  reference: string;
  summary: string;
  atIso: string;
}

const MAX_SERVER_EVENTS = 120;
const serverEvents: ServerAlertEvent[] = [];

export function recordServerEvent(entry: Omit<ServerAlertEvent, 'id' | 'atIso'>) {
  serverEvents.unshift({
    id: `srv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    atIso: new Date().toISOString(),
    ...entry,
  });
  if (serverEvents.length > MAX_SERVER_EVENTS) {
    serverEvents.length = MAX_SERVER_EVENTS;
  }
}

export function getServerEvents(): ServerAlertEvent[] {
  return serverEvents.slice(0, 80);
}

export function clearServerEvents() {
  serverEvents.length = 0;
}

function safeTimingEqualHexOrText(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function getPaymentGatewayStatus() {
  const razorpayKeyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
  const razorpayKeySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
  const razorpayWebhookSecret = String(process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const cashfreeAppId = String(process.env.CASHFREE_APP_ID || '').trim();
  const cashfreeSecretKey = String(process.env.CASHFREE_SECRET_KEY || '').trim();
  const cashfreeWebhookSecret = String(process.env.CASHFREE_WEBHOOK_SECRET || '').trim();
  const cashfreeEnv =
    String(process.env.CASHFREE_ENV || 'sandbox').trim().toLowerCase() === 'production'
      ? 'production'
      : 'sandbox';

  return {
    razorpay: {
      configured: Boolean(razorpayKeyId && razorpayKeySecret),
      webhookConfigured: Boolean(razorpayWebhookSecret),
      publicKeyId: razorpayKeyId && razorpayKeySecret ? razorpayKeyId : '',
    },
    cashfree: {
      configured: Boolean(cashfreeAppId && cashfreeSecretKey),
      webhookConfigured: Boolean(cashfreeWebhookSecret),
      env: cashfreeEnv,
    },
  };
}

export function getAlertProvidersStatus() {
  const resendConfigured = Boolean(
    String(process.env.RESEND_API_KEY || '').trim() &&
      String(process.env.ALERT_EMAIL_FROM || '').trim(),
  );
  const emailWebhookConfigured = Boolean(String(process.env.EMAIL_WEBHOOK_URL || '').trim());
  const twilioConfigured = Boolean(
    String(process.env.TWILIO_ACCOUNT_SID || '').trim() &&
      String(process.env.TWILIO_AUTH_TOKEN || '').trim() &&
      String(process.env.TWILIO_FROM_NUMBER || '').trim(),
  );
  const smsWebhookConfigured = Boolean(String(process.env.SMS_WEBHOOK_URL || '').trim());
  const waConfigured = Boolean(
    String(process.env.WHATSAPP_CLOUD_ACCESS_TOKEN || '').trim() &&
      String(process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID || '').trim(),
  );

  return {
    email: {
      configured: resendConfigured || emailWebhookConfigured,
      provider: resendConfigured ? 'resend' : emailWebhookConfigured ? 'webhook' : 'none',
    },
    sms: {
      configured: twilioConfigured || smsWebhookConfigured,
      provider: twilioConfigured ? 'twilio' : smsWebhookConfigured ? 'webhook' : 'none',
    },
    whatsapp: {
      configured: waConfigured,
      provider: waConfigured ? 'meta_cloud_api' : 'none',
      templateName:
        String(process.env.WHATSAPP_CLOUD_TEMPLATE_OUT_FOR_DELIVERY || 'order_out_for_delivery').trim() ||
        'order_out_for_delivery',
    },
  };
}

export async function createRazorpayOrder(params: {
  amountInr: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<{
  ok: boolean;
  configured: boolean;
  orderId?: string;
  amountPaise?: number;
  currency?: string;
  keyId?: string;
  error?: string;
}> {
  const keyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret) {
    return {
      ok: false,
      configured: false,
      error: 'Razorpay credentials are not configured on the server.',
    };
  }

  const amountPaise = Math.round(Number(params.amountInr) * 100);
  if (!Number.isFinite(amountPaise) || amountPaise < 100 || amountPaise > 1000000000) {
    return {
      ok: false,
      configured: true,
      error: 'Amount must be at least ₹1.00.',
    };
  }

  const receipt = String(params.receipt || `ord_${Date.now()}`).trim().slice(0, 40);
  const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  const resp = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: amountPaise,
      currency: 'INR',
      receipt,
      notes: params.notes || {},
    }),
  });

  const data = (await resp.json().catch(() => null)) as {
    id?: string;
    amount?: number;
    currency?: string;
    error?: { description?: string };
  } | null;

  if (!resp.ok || !data?.id) {
    return {
      ok: false,
      configured: true,
      error: data?.error?.description || 'Failed to create Razorpay order.',
    };
  }

  return {
    ok: true,
    configured: true,
    orderId: data.id,
    amountPaise: data.amount || amountPaise,
    currency: data.currency || 'INR',
    keyId,
  };
}

export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): { ok: boolean; configured: boolean; verified: boolean; error?: string } {
  const keySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keySecret) {
    return {
      ok: false,
      configured: false,
      verified: false,
      error: 'Razorpay key secret is not configured on the server.',
    };
  }
  const orderId = String(params.razorpayOrderId || '').trim();
  const paymentId = String(params.razorpayPaymentId || '').trim();
  const sig = String(params.razorpaySignature || '').trim().toLowerCase();
  if (!orderId || !paymentId || !sig) {
    return { ok: false, configured: true, verified: false, error: 'Missing payment verification fields.' };
  }
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex')
    .toLowerCase();
  const verified = safeTimingEqualHexOrText(expected, sig);
  return {
    ok: verified,
    configured: true,
    verified,
    ...(verified ? {} : { error: 'Invalid payment signature.' }),
  };
}

export function verifyRazorpayWebhookSignature(rawBody: Buffer, signatureHeader: string): {
  configured: boolean;
  verified: boolean;
} {
  const webhookSecret = String(process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  if (!webhookSecret) return { configured: false, verified: false };
  const sig = String(signatureHeader || '').trim().toLowerCase();
  if (!sig) return { configured: true, verified: false };
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex').toLowerCase();
  return { configured: true, verified: safeTimingEqualHexOrText(expected, sig) };
}

export function verifyCashfreeWebhookSignature(
  rawBody: Buffer,
  timestampHeader: string,
  signatureHeader: string,
): { configured: boolean; verified: boolean } {
  const secret =
    String(process.env.CASHFREE_WEBHOOK_SECRET || '').trim() ||
    String(process.env.CASHFREE_SECRET_KEY || '').trim();
  if (!secret) return { configured: false, verified: false };
  const ts = String(timestampHeader || '').trim();
  const sig = String(signatureHeader || '').trim();
  if (!ts || !sig) return { configured: true, verified: false };
  const payload = Buffer.concat([Buffer.from(ts, 'utf8'), rawBody]);
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64');
  return { configured: true, verified: safeTimingEqualHexOrText(expected, sig) };
}
