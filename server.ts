import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import http from 'http';
import crypto from 'crypto';
import {
  generateInventoryWithGemini,
  isPublicHttpUrl,
  lookupProductWithGemini,
  type ProductLookupRequest,
} from './server/productLookup.ts';
import { fetchRouteWeather } from './server/routeWeather.ts';
import {
  generateBrandLogoWithGemini,
  type LogoGenerationRequest,
} from './server/logoGenerator.ts';
import {
  lookupIndianPincodeServer,
  resolveExactLocation,
  type ResolveLocationInput,
} from './server/locationResolver.ts';
import {
  allowAlertRequest,
  sendOrderAlertNotifications,
  type OrderNotifyRequest,
} from './server/orderAlertNotifier.ts';
import {
  sendOutForDeliveryWhatsAppCloudTemplate,
  type OutForDeliveryTemplateInput,
} from './server/whatsappCloudApi.ts';
import {
  clearServerEvents,
  createRazorpayOrder,
  getAlertProvidersStatus,
  getPaymentGatewayStatus,
  getServerEvents,
  recordServerEvent,
  verifyCashfreeWebhookSignature,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from './server/paymentGateways.ts';
import { attachGeminiLiveWebSockets } from './server/geminiLive.ts';
import { queryMapsGrounding } from './server/mapsGrounding.ts';
import { extractInventoryFromLink, fetchSafeExternalImage } from './server/linkExtractor.ts';
import {
  fetchOrderForCaller,
  requireAdminUser,
  requireFirebaseAuth,
  type AuthedRequest,
} from './server/firebaseAuth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function createApp() {
  const app = express();
  app.use(
    express.json({
      limit: '12mb',
      verify: (req, _res, buf) => {
        if (req.url && req.url.startsWith('/api/payments/webhook/')) {
          (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
        }
      },
    }),
  );

  const uploadsDir = path.resolve(__dirname, 'public', 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use('/uploads', express.static(uploadsDir));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const packageName = process.env.ANDROID_PACKAGE_ID || 'in.vyaparbazaar.app';
    const fingerprints = (process.env.ANDROID_SHA256_FINGERPRINT || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    res.setHeader('Content-Type', 'application/json');
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: packageName,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ]);
  });

  app.get('/api/weather/route-conditions', async (req, res) => {
    try {
      const lat = Number(req.query.lat);
      const lng = Number(req.query.lng);
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
        return;
      }

      const weather = await fetchRouteWeather(lat, lng);
      res.setHeader('Cache-Control', 'private, max-age=180');
      res.json(weather);
    } catch (error: unknown) {
      const statusCode = (error as Error & { statusCode?: number }).statusCode;
      const message =
        error instanceof Error ? error.message : 'Unable to fetch route weather right now.';
      res.status(statusCode === 429 ? 429 : 502).json({
        error: message,
        quotaExceeded: statusCode === 429,
      });
    }
  });

  app.post('/api/location/resolve', async (req, res) => {
    try {
      const body = (req.body || {}) as ResolveLocationInput;
      const result = await resolveExactLocation({
        addressText: body.addressText ? String(body.addressText).slice(0, 300) : '',
        area: body.area ? String(body.area).slice(0, 100) : '',
        city: body.city ? String(body.city).slice(0, 80) : '',
        state: body.state ? String(body.state).slice(0, 60) : '',
        pincode: body.pincode ? String(body.pincode).slice(0, 10) : '',
        browserLat: typeof body.browserLat === 'number' ? body.browserLat : undefined,
        browserLng: typeof body.browserLng === 'number' ? body.browserLng : undefined,
        mode: body.mode === 'pickup' ? 'pickup' : 'drop',
      });
      res.json(result);
    } catch (error: unknown) {
      const statusCode = (error as Error & { statusCode?: number }).statusCode;
      const message =
        error instanceof Error ? error.message : 'Unable to resolve exact location right now.';
      res.status(statusCode === 429 ? 429 : 502).json({
        error: message,
        quotaExceeded: statusCode === 429,
      });
    }
  });

  app.get('/api/location/pincode/:pincode', async (req, res) => {
    const rawPin = String(req.params.pincode || '').replace(/\D/g, '');
    if (!/^[1-9][0-9]{5}$/.test(rawPin)) {
      res.status(400).json({
        found: false,
        pincode: rawPin.slice(0, 6),
        error: 'Please enter a valid 6-digit Indian pincode.',
      });
      return;
    }
    try {
      const result = await lookupIndianPincodeServer(rawPin);
      if (!result) {
        res.status(404).json({
          found: false,
          pincode: rawPin,
          error: 'No city or state found for this pincode.',
        });
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.json(result);
    } catch {
      res.status(502).json({
        found: false,
        pincode: rawPin,
        error: 'Unable to fetch pincode details right now.',
      });
    }
  });

  app.post('/api/alerts/order-notify', requireFirebaseAuth, async (req, res) => {
    const ipKey = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
      .split(',')[0]
      .trim();
    if (!allowAlertRequest(ipKey)) {
      res.status(429).json({
        ok: false,
        error: 'Too many alert requests. Please wait a minute.',
      });
      return;
    }
    try {
      const body = (req.body || {}) as OrderNotifyRequest;
      const result = await sendOrderAlertNotifications({
        orderNumber: body.orderNumber,
        trigger: body.trigger,
        subject: body.subject,
        messageText: body.messageText,
        emails: body.emails,
        phones: body.phones,
      });
      res.json(result);
      recordServerEvent({
        channel: 'email',
        status:
          (result.email?.sentCount || 0) > 0
            ? 'sent'
            : !result.email?.configured
              ? 'unconfigured'
              : 'failed',
        reference: String(body.orderNumber || 'ORDER').slice(0, 40),
        summary: String(result.email?.details || 'Email alert processed').slice(0, 160),
      });
      recordServerEvent({
        channel: 'sms',
        status:
          (result.sms?.sentCount || 0) > 0
            ? 'sent'
            : !result.sms?.configured
              ? 'unconfigured'
              : 'failed',
        reference: String(body.orderNumber || 'ORDER').slice(0, 40),
        summary: String(result.sms?.details || 'SMS alert processed').slice(0, 160),
      });
    } catch {
      res.status(502).json({
        ok: false,
        error: 'Unable to process order alert notification right now.',
      });
    }
  });

  app.post('/api/whatsapp/out-for-delivery', requireFirebaseAuth, async (req, res) => {
    const ipKey = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
      .split(',')[0]
      .trim();
    if (!allowAlertRequest(ipKey)) {
      res.status(429).json({
        ok: false,
        configured: false,
        sent: false,
        provider: 'none',
        templateName: 'order_out_for_delivery',
        languageCode: 'en',
        details: 'Too many WhatsApp requests. Please wait a minute.',
        dispatchedAtIso: new Date().toISOString(),
      });
      return;
    }
    try {
      const body = (req.body || {}) as OutForDeliveryTemplateInput;
      const result = await sendOutForDeliveryWhatsAppCloudTemplate(body);
      res.json(result);
      recordServerEvent({
        channel: 'whatsapp',
        status: result.sent ? 'sent' : !result.configured ? 'unconfigured' : 'failed',
        reference: String(body.orderNumber || 'ORDER').slice(0, 40),
        summary: String(result.details || 'WhatsApp template processed').slice(0, 160),
      });
    } catch {
      res.status(502).json({
        ok: false,
        configured: false,
        sent: false,
        provider: 'none',
        templateName: 'order_out_for_delivery',
        languageCode: 'en',
        details: 'Unable to process WhatsApp Cloud API request right now.',
        dispatchedAtIso: new Date().toISOString(),
      });
    }
  });

  app.get('/api/alerts/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      providers: getAlertProvidersStatus(),
      gateways: getPaymentGatewayStatus(),
    });
  });

  app.get('/api/alerts/events', requireFirebaseAuth, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, events: getServerEvents() });
  });

  app.delete('/api/alerts/events', requireAdminUser, (_req, res) => {
    clearServerEvents();
    res.json({ ok: true });
  });

  app.get('/api/payments/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, ...getPaymentGatewayStatus() });
  });

  app.post('/api/payments/razorpay/create-order', requireFirebaseAuth, async (req: AuthedRequest, res) => {
    const ipKey = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
      .split(',')[0]
      .trim();
    if (!allowAlertRequest(`rzp_${ipKey}`)) {
      res.status(429).json({ ok: false, configured: true, error: 'Too many requests. Wait a moment.' });
      return;
    }
    try {
      const body = (req.body || {}) as {
        amountInr?: number;
        receipt?: string;
        orderId?: string;
        orderNumber?: string;
      };
      const rawOrderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
      let authoritativeAmount = Number(body.amountInr);
      let resolvedOrderNumber = String(body.orderNumber || '').slice(0, 40);

      if (rawOrderId && req.firebaseUser?.idToken) {
        const storedOrder = await fetchOrderForCaller(rawOrderId, req.firebaseUser.idToken);
        if (!storedOrder) {
          res.status(404).json({ ok: false, configured: true, error: 'Order not found or not accessible.' });
          return;
        }
        if (storedOrder.paymentStatus === 'paid') {
          res.status(400).json({ ok: false, configured: true, error: 'Order is already marked paid.' });
          return;
        }
        const expectedAmount = storedOrder.balanceDue > 0 ? storedOrder.balanceDue : storedOrder.grandTotal;
        if (
          Number.isFinite(authoritativeAmount) &&
          authoritativeAmount > 0 &&
          Math.abs(authoritativeAmount - expectedAmount) > 1
        ) {
          res.status(400).json({
            ok: false,
            configured: true,
            error: 'Requested payment amount does not match the stored order total.',
          });
          return;
        }
        authoritativeAmount = expectedAmount;
        resolvedOrderNumber = storedOrder.orderNumber || resolvedOrderNumber;
      }

      if (!Number.isFinite(authoritativeAmount) || authoritativeAmount < 1 || authoritativeAmount > 500000) {
        res.status(400).json({ ok: false, configured: true, error: 'Valid payment amount between ₹1 and ₹5,00,000 is required.' });
        return;
      }

      const result = await createRazorpayOrder({
        amountInr: authoritativeAmount,
        receipt: String(body.receipt || resolvedOrderNumber || `ord_${Date.now()}`).slice(0, 40),
        notes: {
          ...(resolvedOrderNumber ? { orderNumber: resolvedOrderNumber } : {}),
          ...(rawOrderId ? { orderId: rawOrderId.slice(0, 64) } : {}),
        },
      });
      res.status(result.ok ? 200 : result.configured ? 400 : 503).json(result);
    } catch {
      res.status(502).json({ ok: false, configured: true, error: 'Unable to create payment order.' });
    }
  });

  app.post('/api/payments/razorpay/verify', requireFirebaseAuth, (req, res) => {
    const body = (req.body || {}) as {
      razorpayOrderId?: string;
      razorpayPaymentId?: string;
      razorpaySignature?: string;
      orderNumber?: string;
    };
    const result = verifyRazorpayPaymentSignature({
      razorpayOrderId: String(body.razorpayOrderId || ''),
      razorpayPaymentId: String(body.razorpayPaymentId || ''),
      razorpaySignature: String(body.razorpaySignature || ''),
    });
    recordServerEvent({
      channel: 'webhook_razorpay',
      status: result.verified ? 'verified' : !result.configured ? 'unconfigured' : 'failed',
      reference: String(body.orderNumber || body.razorpayOrderId || 'RZP').slice(0, 40),
      summary: result.verified
        ? `Payment signature verified (${String(body.razorpayPaymentId || '').slice(0, 24)})`
        : result.error || 'Razorpay signature verification failed',
    });
    res.status(result.verified ? 200 : result.configured ? 400 : 503).json(result);
  });

  app.post('/api/payments/webhook/razorpay', (req, res) => {
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody || Buffer.from('');
    const sigHeader = String(req.headers['x-razorpay-signature'] || '');
    const check = verifyRazorpayWebhookSignature(rawBody, sigHeader);
    const eventName = String((req.body as { event?: string })?.event || 'webhook').slice(0, 48);
    const paymentEntity = (req.body as {
      payload?: { payment?: { entity?: { id?: string; amount?: number; notes?: { orderNumber?: string } } } };
    })?.payload?.payment?.entity;
    const ref = String(paymentEntity?.notes?.orderNumber || paymentEntity?.id || eventName).slice(0, 40);

    recordServerEvent({
      channel: 'webhook_razorpay',
      status: check.verified ? 'verified' : !check.configured ? 'unconfigured' : 'failed',
      reference: ref,
      summary: check.verified
        ? `Verified Razorpay webhook: ${eventName}`
        : !check.configured
          ? 'RAZORPAY_WEBHOOK_SECRET not configured'
          : `Rejected invalid Razorpay webhook signature (${eventName})`,
    });

    if (!check.configured) {
      res.status(503).json({ ok: false, error: 'Razorpay webhook secret not configured.' });
      return;
    }
    if (!check.verified) {
      res.status(401).json({ ok: false, error: 'Invalid webhook signature.' });
      return;
    }
    res.json({ ok: true, verified: true, event: eventName });
  });

  app.post('/api/payments/webhook/cashfree', (req, res) => {
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody || Buffer.from('');
    const tsHeader = String(req.headers['x-webhook-timestamp'] || '');
    const sigHeader = String(req.headers['x-webhook-signature'] || '');
    const check = verifyCashfreeWebhookSignature(rawBody, tsHeader, sigHeader);
    const eventType = String((req.body as { type?: string })?.type || 'webhook').slice(0, 48);
    const orderId = String(
      (req.body as { data?: { order?: { order_id?: string } } })?.data?.order?.order_id || eventType,
    ).slice(0, 40);

    recordServerEvent({
      channel: 'webhook_cashfree',
      status: check.verified ? 'verified' : !check.configured ? 'unconfigured' : 'failed',
      reference: orderId,
      summary: check.verified
        ? `Verified Cashfree webhook: ${eventType}`
        : !check.configured
          ? 'CASHFREE_WEBHOOK_SECRET not configured'
          : `Rejected invalid Cashfree webhook signature (${eventType})`,
    });

    if (!check.configured) {
      res.status(503).json({ ok: false, error: 'Cashfree webhook secret not configured.' });
      return;
    }
    if (!check.verified) {
      res.status(401).json({ ok: false, error: 'Invalid webhook signature.' });
      return;
    }
    res.json({ ok: true, verified: true, type: eventType });
  });

  const handleGeminiError = (res: express.Response, error: unknown, fallbackMsg: string) => {
    const message = error instanceof Error ? error.message : fallbackMsg;
    const lower = message.toLowerCase();
    const status =
      message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')
        ? 403
        : message.includes('429') ||
            message.includes('RESOURCE_EXHAUSTED') ||
            lower.includes('quota') ||
            lower.includes('rate limit')
          ? 429
          : message.includes('503')
            ? 503
            : message.includes('valid') ||
                message.includes('Enter') ||
                message.includes('Describe') ||
                message.includes('upload')
              ? 400
              : 500;
    res.status(status).json({ error: message });
  };

  app.post('/api/products/lookup', async (req, res) => {
    try {
      const body = (req.body || {}) as Partial<ProductLookupRequest>;
      if (body.mode !== 'url' && body.mode !== 'image' && body.mode !== 'search') {
        res.status(400).json({ error: 'Invalid lookup mode. Use url, image, or search.' });
        return;
      }

      const result = await lookupProductWithGemini({
        mode: body.mode,
        url: body.url,
        query: body.query,
        imageBase64: body.imageBase64,
        mimeType: body.mimeType,
        imageUrl: body.imageUrl,
        hint: body.hint,
      });

      res.json(result);
    } catch (error: unknown) {
      handleGeminiError(res, error, 'Could not fetch product details right now.');
    }
  });

  const linkExtractHits = new Map<string, { count: number; resetAt: number }>();
  app.post('/api/inventory/extract-link', async (req, res) => {
    try {
      const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'anon').split(',')[0].trim();
      const now = Date.now();
      const bucket = linkExtractHits.get(ip);
      if (!bucket || now > bucket.resetAt) {
        linkExtractHits.set(ip, { count: 1, resetAt: now + 60_000 });
      } else if (bucket.count >= 25) {
        res.status(429).json({ error: 'कृपया एक मिनट प्रतीक्षा करें, बहुत अधिक लिंक स्कैन अनुरोध आए हैं।' });
        return;
      } else {
        bucket.count += 1;
      }

      const body = (req.body || {}) as {
        url?: unknown;
        categoryHint?: unknown;
        keywords?: unknown;
        hint?: unknown;
      };
      const rawUrl = typeof body.url === 'string' ? body.url.trim().slice(0, 600) : '';
      if (!rawUrl) {
        res.status(400).json({ error: 'कृपया वेबसाइट या पेज का लिंक दर्ज करें।' });
        return;
      }
      const keywords = Array.isArray(body.keywords)
        ? body.keywords
            .filter((k): k is string => typeof k === 'string')
            .map((k) => k.trim().slice(0, 40))
            .filter(Boolean)
            .slice(0, 20)
        : [];
      const result = await extractInventoryFromLink({
        url: rawUrl,
        categoryHint: typeof body.categoryHint === 'string' ? body.categoryHint.trim().slice(0, 60) : '',
        keywords,
        hint: typeof body.hint === 'string' ? body.hint.trim().slice(0, 200) : '',
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json(result);
    } catch (error: unknown) {
      handleGeminiError(res, error, 'लिंक से डेटा निकालने में समस्या आई।');
    }
  });

  const imageProxyHits = new Map<string, { count: number; resetAt: number }>();
  app.get('/api/inventory/image-proxy', async (req, res) => {
    try {
      const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'anon').split(',')[0].trim();
      const now = Date.now();
      const bucket = imageProxyHits.get(ip);
      if (!bucket || now > bucket.resetAt) {
        imageProxyHits.set(ip, { count: 1, resetAt: now + 60_000 });
      } else if (bucket.count >= 120) {
        res.status(429).end();
        return;
      } else {
        bucket.count += 1;
      }

      const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim().slice(0, 1000) : '';
      const rawRef = typeof req.query.ref === 'string' ? req.query.ref.trim().slice(0, 600) : '';
      if (!rawUrl) {
        res.status(400).end();
        return;
      }

      const fetched = await fetchSafeExternalImage(rawUrl, rawRef || undefined);
      if (!fetched) {
        res.status(404).end();
        return;
      }

      res.setHeader('Content-Type', fetched.contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.setHeader('Cache-Control', 'private, max-age=1800');
      res.send(fetched.buffer);
    } catch {
      res.status(502).end();
    }
  });

  app.post('/api/products/generate-inventory', async (req, res) => {
    try {
      const body = (req.body || {}) as { prompt?: string; count?: number; categoryHint?: string };
      const result = await generateInventoryWithGemini({
        prompt: String(body.prompt || ''),
        count: body.count,
        categoryHint: body.categoryHint,
      });
      res.json(result);
    } catch (error: unknown) {
      handleGeminiError(res, error, 'Could not generate AI inventory items right now.');
    }
  });

  app.post('/api/logo/generate', async (req, res) => {
    try {
      const body = (req.body || {}) as Partial<LogoGenerationRequest>;
      const result = await generateBrandLogoWithGemini({
        storeName: String(body.storeName || 'VyaparBazaar'),
        themeHint: body.themeHint ? String(body.themeHint) : undefined,
        shape:
          body.shape === 'wide' || body.shape === 'circle' || body.shape === 'square'
            ? body.shape
            : 'square',
      });
      res.json(result);
    } catch (error: unknown) {
      handleGeminiError(res, error, 'Could not auto-generate a brand logo right now.');
    }
  });

  app.post('/api/maps/grounding', async (req, res) => {
    try {
      const body = (req.body || {}) as {
        query?: string;
        latitude?: number;
        longitude?: number;
        systemPrompt?: string;
      };
      const result = await queryMapsGrounding({
        query: String(body.query || ''),
        latitude: typeof body.latitude === 'number' ? body.latitude : undefined,
        longitude: typeof body.longitude === 'number' ? body.longitude : undefined,
        systemPrompt: typeof body.systemPrompt === 'string' ? body.systemPrompt : undefined,
      });
      res.json(result);
    } catch (error: unknown) {
      handleGeminiError(res, error, 'Could not search Google Maps data right now.');
    }
  });

  app.post('/api/media/upload', requireFirebaseAuth, (req, res) => {
    try {
      const body = (req.body || {}) as { imageDataUrl?: string; filenamePrefix?: string };
      const dataUrl = String(body.imageDataUrl || '').trim();
      const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i);
      if (!match) {
        res.status(400).json({ error: 'Please provide a valid PNG, JPEG, or WebP image.' });
        return;
      }

      const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
      const buf = Buffer.from(match[2], 'base64');
      if (buf.byteLength === 0 || buf.byteLength > 6 * 1024 * 1024) {
        res.status(400).json({ error: 'Edited image must be under 6 MB.' });
        return;
      }

      const safePrefix = String(body.filenamePrefix || 'product')
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 24) || 'product';
      const filename = `${safePrefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const targetPath = path.join(uploadsDir, filename);
      fs.writeFileSync(targetPath, buf);

      res.json({ url: `/uploads/${filename}` });
    } catch (error: unknown) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to save edited product photo.',
      });
    }
  });

  app.get('/api/media/proxy', async (req, res) => {
    try {
      const rawUrl = String(req.query.url || '').trim();
      const parsed = isPublicHttpUrl(rawUrl);
      if (!parsed) {
        res.status(400).json({ error: 'Invalid public image URL.' });
        return;
      }

      const upstream = await fetch(parsed.toString(), {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'image/*,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(7000),
      });

      if (!upstream.ok) {
        res.status(400).json({ error: 'Could not load that image URL for editing.' });
        return;
      }

      const contentType = (upstream.headers.get('content-type') || '').split(';')[0].trim();
      if (!contentType.startsWith('image/')) {
        res.status(400).json({ error: 'URL did not return an image.' });
        return;
      }

      const arrayBuf = await upstream.arrayBuffer();
      if (arrayBuf.byteLength > 8 * 1024 * 1024) {
        res.status(400).json({ error: 'Image is too large to load in editor (max 8 MB).' });
        return;
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store');
      res.send(Buffer.from(arrayBuf));
    } catch {
      res.status(400).json({ error: 'Unable to load remote image for editing.' });
    }
  });

  const escapeHtml = (input: unknown): string =>
    String(input ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeHttpOrRelative = (raw: unknown, origin: string): string => {
    const value = String(raw ?? '').trim();
    if (!value) return '';
    if (value.startsWith('/uploads/') || value.startsWith('/apple-touch-icon.png') || value.startsWith('/icon')) {
      return `${origin}${value}`;
    }
    try {
      const parsed = new URL(value);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString().slice(0, 500);
      }
    } catch {
      return '';
    }
    return '';
  };

  let cachedFirebaseMeta: { projectId: string; firestoreDatabaseId: string } | null = null;
  const readFirebaseMeta = () => {
    if (cachedFirebaseMeta) return cachedFirebaseMeta;
    try {
      const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf-8');
      const parsed = JSON.parse(raw) as { projectId?: string; firestoreDatabaseId?: string };
      if (parsed.projectId && parsed.firestoreDatabaseId) {
        cachedFirebaseMeta = {
          projectId: parsed.projectId,
          firestoreDatabaseId: parsed.firestoreDatabaseId,
        };
        return cachedFirebaseMeta;
      }
    } catch {
      // ignore missing config
    }
    return null;
  };

  const firestoreStringField = (fields: Record<string, any> | undefined, key: string): string => {
    const v = fields?.[key];
    return typeof v?.stringValue === 'string' ? v.stringValue : '';
  };

  const firestoreBoolField = (fields: Record<string, any> | undefined, key: string): boolean => {
    const v = fields?.[key];
    return typeof v?.booleanValue === 'boolean' ? v.booleanValue : false;
  };

  app.get('/share/greeting/:cardId', async (req, res) => {
    const rawId = String(req.params.cardId || '').trim();
    const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0].trim();
    const origin = `${protoHeader === 'http' ? 'http' : 'https'}://${hostHeader}`;

    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(rawId)) {
      res.redirect(302, '/');
      return;
    }

    const meta = readFirebaseMeta();
    let title = 'VyaparBazaar — Special Offer';
    let subtitle = 'Tap to view this offer or product on our store.';
    let badgeText = '';
    let highlightText = '';
    let storeName = 'VyaparBazaar';
    let imageUrl = `${origin}/apple-touch-icon.png`;
    let targetUrl = `${origin}/`;

    if (meta) {
      const baseRest = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        meta.projectId,
      )}/databases/${encodeURIComponent(meta.firestoreDatabaseId)}/documents`;
      try {
        const [cardResp, storeResp] = await Promise.all([
          fetch(`${baseRest}/greetingCards/${encodeURIComponent(rawId)}`, {
            signal: AbortSignal.timeout(4000),
          }),
          fetch(`${baseRest}/storeSettings/public`, {
            signal: AbortSignal.timeout(4000),
          }),
        ]);

        let customDomain = '';
        if (storeResp.ok) {
          const sDoc = (await storeResp.json()) as { fields?: Record<string, any> };
          storeName = firestoreStringField(sDoc.fields, 'storeName') || storeName;
          customDomain = firestoreStringField(sDoc.fields, 'customDomain')
            .replace(/^https?:\/\//i, '')
            .replace(/\/+$/, '');
          const logo = safeHttpOrRelative(firestoreStringField(sDoc.fields, 'storeLogoUrl'), origin);
          if (logo) imageUrl = logo;
        }

        const publicBase = customDomain ? `https://${customDomain}` : origin;
        targetUrl = publicBase;

        if (cardResp.ok) {
          const cDoc = (await cardResp.json()) as { fields?: Record<string, any> };
          const isEnabled = firestoreBoolField(cDoc.fields, 'enabled');
          if (isEnabled && cDoc.fields) {
            const cTitle = firestoreStringField(cDoc.fields, 'title');
            const cSub = firestoreStringField(cDoc.fields, 'subtitle');
            const cBadge = firestoreStringField(cDoc.fields, 'badgeText');
            const cHigh = firestoreStringField(cDoc.fields, 'highlightText');
            const cKind = firestoreStringField(cDoc.fields, 'kind');
            const cRefId = firestoreStringField(cDoc.fields, 'refId');
            const cCtaUrl = safeHttpOrRelative(firestoreStringField(cDoc.fields, 'ctaUrl'), publicBase);
            const cImg = safeHttpOrRelative(firestoreStringField(cDoc.fields, 'imageUrl'), origin);

            if (cTitle) title = `${cTitle} | ${storeName}`;
            if (cSub) subtitle = cSub;
            badgeText = cBadge;
            highlightText = cHigh;
            if (cImg) imageUrl = cImg;

            if (cCtaUrl) {
              targetUrl = cCtaUrl;
            } else if (cKind === 'product' && cRefId) {
              targetUrl = `${publicBase}/?product=${encodeURIComponent(cRefId)}`;
            } else if (cKind === 'service' && cRefId) {
              targetUrl = `${publicBase}/?service=${encodeURIComponent(cRefId)}`;
            } else {
              targetUrl = `${publicBase}/?greeting=${encodeURIComponent(rawId)}`;
            }
          }
        }
      } catch {
        // Fall through with safe storefront defaults
      }
    }

    const shareSelfUrl = `${origin}/share/greeting/${encodeURIComponent(rawId)}`;
    const eTitle = escapeHtml(title);
    const eDesc = escapeHtml(
      [badgeText, highlightText, subtitle].filter(Boolean).join(' · ').slice(0, 260),
    );
    const eImg = escapeHtml(imageUrl);
    const eShareUrl = escapeHtml(shareSelfUrl);
    const eTarget = escapeHtml(targetUrl);
    const eStore = escapeHtml(storeName);

    // Safe JSON serialization for inline redirect (escape '<' to prevent script breakouts)
    const safeJsTarget = JSON.stringify(targetUrl).replace(/</g, '\\u003c');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.send(`<!doctype html>
<html lang="hi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${eTitle}</title>
  <meta name="description" content="${eDesc}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="${eStore}" />
  <meta property="og:title" content="${eTitle}" />
  <meta property="og:description" content="${eDesc}" />
  <meta property="og:image" content="${eImg}" />
  <meta property="og:url" content="${eShareUrl}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${eTitle}" />
  <meta name="twitter:description" content="${eDesc}" />
  <meta name="twitter:image" content="${eImg}" />
  <meta http-equiv="refresh" content="1;url=${eTarget}" />
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #022c22; color: #fff; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
    .card { max-width: 420px; width: 100%; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.2); border-radius: 20px; padding: 24px; text-align: center; }
    .img-wrap { background: #fff; border-radius: 16px; padding: 12px; margin: 16px auto; max-width: 240px; }
    .img-wrap img { width: 100%; height: auto; max-height: 220px; object-fit: contain; display: block; border-radius: 8px; }
    h1 { font-size: 20px; margin: 8px 0; }
    p { font-size: 13px; color: #d1fae5; margin: 6px 0 18px; }
    a.btn { display: inline-block; background: #6ee7b7; color: #022c22; font-weight: 800; padding: 12px 24px; border-radius: 12px; text-decoration: none; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <div style="font-size:11px;font-weight:700;letter-spacing:0.1em;opacity:0.85;text-transform:uppercase">${eStore}</div>
    <a href="${eTarget}" class="img-wrap" style="display:block"><img src="${eImg}" alt="${eTitle}" /></a>
    <h1>${eTitle}</h1>
    <p>${eDesc}</p>
    <a href="${eTarget}" class="btn">अभी देखें / खोलें &rarr;</a>
  </div>
  <script>
    (function () {
      var ua = (navigator.userAgent || '').toLowerCase();
      var isBot = /whatsapp|facebookexternalhit|twitterbot|telegrambot|slackbot|discordbot|linkedinbot/.test(ua);
      if (!isBot) {
        setTimeout(function () {
          window.location.replace(${safeJsTarget});
        }, 120);
      }
    })();
  </script>
</body>
</html>`);
  });

  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    // Vite 8 injects <script type="module" src="/@vite/client"> even when hmr: false,
    // and its built-in client still attempts new WebSocket(...:24678). Serve a clean
    // no-WebSocket client shim that preserves style injection and @react-refresh helpers.
    const noWsViteClient = `
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => {
        lastInsertedStyle = undefined;
      }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document
      .querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]')
      .forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
class ErrorOverlay {}
export { ErrorOverlay, createHotContext, injectQuery, removeStyle, updateStyle };
`.trimStart();

    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(noWsViteClient);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  const httpServer = http.createServer(app);
  attachGeminiLiveWebSockets(httpServer);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
