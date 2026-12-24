export interface OrderNotifyRequest {
  orderNumber?: string;
  trigger?: 'new_order' | 'auto_accepted' | 'test';
  subject?: string;
  messageText?: string;
  emails?: string[];
  phones?: string[];
}

export interface ChannelDispatchResult {
  configured: boolean;
  sentCount: number;
  failedCount: number;
  provider: 'resend' | 'twilio' | 'webhook' | 'none';
  details: string;
}

export interface OrderNotifyResponse {
  ok: boolean;
  email: ChannelDispatchResult;
  sms: ChannelDispatchResult;
  messageText: string;
  dispatchedAtIso: string;
}

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;
const ipHits = new Map<string, { count: number; resetAt: number }>();

export function allowAlertRequest(ipKey: string): boolean {
  const now = Date.now();
  const cur = ipHits.get(ipKey);
  if (!cur || cur.resetAt <= now) {
    if (ipHits.size > 500) {
      for (const [k, v] of ipHits) {
        if (v.resetAt <= now) ipHits.delete(k);
      }
    }
    ipHits.set(ipKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (cur.count >= RATE_LIMIT_MAX) return false;
  cur.count += 1;
  return true;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanEmailList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const email = item.trim().slice(0, 120);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
    const lower = email.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push(email);
    if (out.length >= 10) break;
  }
  return out;
}

function normalizePhoneE164(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return '';
  if (trimmed.startsWith('+')) return `+${digits}`;
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
}

function cleanPhoneList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const normalized = normalizePhoneE164(item);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(normalized);
    if (out.length >= 10) break;
  }
  return out;
}

function isSafeEnvWebhookUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return '';
  } catch {
    return '';
  }
}

async function sendEmailsServer(
  emails: string[],
  subject: string,
  messageText: string,
  orderNumber: string,
  trigger: string,
): Promise<ChannelDispatchResult> {
  if (emails.length === 0) {
    return {
      configured: true,
      sentCount: 0,
      failedCount: 0,
      provider: 'none',
      details: 'कोई सक्रिय ईमेल पता नहीं चुना गया है।',
    };
  }

  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail = (process.env.ALERT_EMAIL_FROM || 'alerts@resend.dev').trim();
  const webhookUrl = isSafeEnvWebhookUrl(process.env.EMAIL_WEBHOOK_URL);
  const webhookSecret = (process.env.EMAIL_WEBHOOK_SECRET || '').trim();

  if (resendKey) {
    let sentCount = 0;
    let failedCount = 0;
    const htmlBody = `<div style="font-family:sans-serif;line-height:1.5;color:#1c1917;padding:16px;border:1px solid #d6d3d1;border-radius:12px;">${escapeHtml(messageText).replace(/\n/g, '<br/>')}</div>`;
    for (const to of emails) {
      try {
        const resp = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [to],
            subject,
            text: messageText,
            html: htmlBody,
          }),
          signal: AbortSignal.timeout(7000),
        });
        if (resp.ok) sentCount += 1;
        else failedCount += 1;
      } catch {
        failedCount += 1;
      }
    }
    return {
      configured: true,
      sentCount,
      failedCount,
      provider: 'resend',
      details:
        failedCount === 0
          ? `${sentCount} ईमेल सफलतापूर्वक भेजे गए।`
          : `${sentCount} भेजे गए, ${failedCount} विफल।`,
    };
  }

  if (webhookUrl) {
    try {
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(webhookSecret ? { Authorization: `Bearer ${webhookSecret}` } : {}),
        },
        body: JSON.stringify({
          channel: 'email',
          orderNumber,
          trigger,
          subject,
          text: messageText,
          recipients: emails,
          sentAtIso: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(7000),
      });
      return resp.ok
        ? {
            configured: true,
            sentCount: emails.length,
            failedCount: 0,
            provider: 'webhook',
            details: `${emails.length} ईमेल वेबहुक से भेजे गए।`,
          }
        : {
            configured: true,
            sentCount: 0,
            failedCount: emails.length,
            provider: 'webhook',
            details: `ईमेल वेबहुक त्रुटि (HTTP ${resp.status})।`,
          };
    } catch {
      return {
        configured: true,
        sentCount: 0,
        failedCount: emails.length,
        provider: 'webhook',
        details: 'ईमेल वेबहुक से कनेक्ट नहीं हो सका।',
      };
    }
  }

  return {
    configured: false,
    sentCount: 0,
    failedCount: 0,
    provider: 'none',
    details:
      'सर्वर पर ईमेल सेवा (RESEND_API_KEY या EMAIL_WEBHOOK_URL) कॉन्फ़िगर नहीं है। आप नीचे 1-क्लिक Email बटन से तुरंत भेज सकते हैं।',
  };
}

async function sendSmsServer(
  phones: string[],
  messageText: string,
  orderNumber: string,
  trigger: string,
): Promise<ChannelDispatchResult> {
  if (phones.length === 0) {
    return {
      configured: true,
      sentCount: 0,
      failedCount: 0,
      provider: 'none',
      details: 'कोई सक्रिय मोबाइल नंबर नहीं चुना गया है।',
    };
  }

  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_FROM_NUMBER || '').trim();
  const webhookUrl = isSafeEnvWebhookUrl(process.env.SMS_WEBHOOK_URL);
  const webhookSecret = (process.env.SMS_WEBHOOK_SECRET || '').trim();

  if (twilioSid && twilioToken && twilioFrom) {
    const authHeader = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
    let sentCount = 0;
    let failedCount = 0;
    for (const to of phones) {
      try {
        const form = new URLSearchParams({
          To: to,
          From: twilioFrom,
          Body: messageText.slice(0, 800),
        });
        const resp = await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${authHeader}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: form.toString(),
            signal: AbortSignal.timeout(7000),
          },
        );
        if (resp.ok) sentCount += 1;
        else failedCount += 1;
      } catch {
        failedCount += 1;
      }
    }
    return {
      configured: true,
      sentCount,
      failedCount,
      provider: 'twilio',
      details:
        failedCount === 0
          ? `${sentCount} मोबाइल SMS सफलतापूर्वक भेजे गए।`
          : `${sentCount} SMS भेजे गए, ${failedCount} विफल।`,
    };
  }

  if (webhookUrl) {
    try {
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(webhookSecret ? { Authorization: `Bearer ${webhookSecret}` } : {}),
        },
        body: JSON.stringify({
          channel: 'sms',
          orderNumber,
          trigger,
          text: messageText,
          recipients: phones,
          sentAtIso: new Date().toISOString(),
        }),
        signal: AbortSignal.timeout(7000),
      });
      return resp.ok
        ? {
            configured: true,
            sentCount: phones.length,
            failedCount: 0,
            provider: 'webhook',
            details: `${phones.length} SMS वेबहुक से भेजे गए।`,
          }
        : {
            configured: true,
            sentCount: 0,
            failedCount: phones.length,
            provider: 'webhook',
            details: `SMS वेबहुक त्रुटि (HTTP ${resp.status})।`,
          };
    } catch {
      return {
        configured: true,
        sentCount: 0,
        failedCount: phones.length,
        provider: 'webhook',
        details: 'SMS वेबहुक से कनेक्ट नहीं हो सका।',
      };
    }
  }

  return {
    configured: false,
    sentCount: 0,
    failedCount: 0,
    provider: 'none',
    details:
      'सर्वर पर SMS सेवा (TWILIO_* या SMS_WEBHOOK_URL) कॉन्फ़िगर नहीं है। आप नीचे 1-क्लिक SMS / WhatsApp बटन से तुरंत भेज सकते हैं।',
  };
}

export async function sendOrderAlertNotifications(
  input: OrderNotifyRequest,
): Promise<OrderNotifyResponse> {
  const orderNumber = String(input.orderNumber || 'ORDER').trim().slice(0, 60);
  const trigger =
    input.trigger === 'auto_accepted' || input.trigger === 'test' ? input.trigger : 'new_order';
  const subject = String(input.subject || `Order Alert: ${orderNumber}`).trim().slice(0, 140);
  const messageText = String(input.messageText || `Order Alert: ${orderNumber}`)
    .trim()
    .slice(0, 900);
  const emails = cleanEmailList(input.emails);
  const phones = cleanPhoneList(input.phones);

  const [email, sms] = await Promise.all([
    sendEmailsServer(emails, subject, messageText, orderNumber, trigger),
    sendSmsServer(phones, messageText, orderNumber, trigger),
  ]);

  return {
    ok: true,
    email,
    sms,
    messageText,
    dispatchedAtIso: new Date().toISOString(),
  };
}
