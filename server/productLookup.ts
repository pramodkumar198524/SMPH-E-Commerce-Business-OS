import { GoogleGenAI } from '@google/genai';

export type ProductLookupMode = 'url' | 'image' | 'search';

export interface ProductLookupRequest {
  mode: ProductLookupMode;
  url?: string;
  query?: string;
  imageBase64?: string;
  mimeType?: string;
  imageUrl?: string;
  hint?: string;
}

export interface ProductLookupResult {
  name: string;
  sku: string;
  esinCode: string;
  category: string;
  description: string;
  price: number;
  mrp: number;
  gstRate: number;
  hsnCode: string;
  stock: number;
  unit: string;
  imageUrl: string;
  sourceUrl: string;
  confidenceNote: string;
}

export interface GroundedSource {
  url: string;
  title?: string;
}

const VALID_GST_RATES = [0, 5, 12, 18, 28];

// Use gemini-3.5-flash-lite with structured JSON schema (high free-tier quota, no 20/day cap)
const PRIMARY_MODEL = 'gemini-3.5-flash-lite';

const PRODUCT_RESPONSE_FORMAT = {
  type: 'text' as const,
  mime_type: 'application/json',
  schema: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Clean concise Indian retail product title (max 140 chars)' },
      sku: { type: 'string', description: 'Uppercase alphanumeric SKU code with hyphens (2-30 chars)' },
      esinCode: { type: 'string', description: 'ASIN, ESIN, EAN, UPC, or barcode number if known, else empty string' },
      category: { type: 'string', description: 'Retail category name' },
      description: { type: 'string', description: 'Concise 1-2 sentence product summary (max 400 chars)' },
      price: { type: 'number', description: 'Realistic Indian selling price in INR (number only)' },
      mrp: { type: 'number', description: 'Realistic Indian MRP in INR (number only, >= price)' },
      gstRate: { type: 'number', description: 'Indian GST slab percentage: 0, 5, 12, 18, or 28' },
      hsnCode: { type: 'string', description: '6 to 8 digit Indian HSN code string' },
      stock: { type: 'number', description: 'Suggested starting stock quantity (integer, e.g. 25)' },
      unit: { type: 'string', description: 'Unit label such as Piece, Pack, Box, Kg, Litre' },
      imageUrl: { type: 'string', description: 'Direct https:// product image URL if observed, else empty string' },
      sourceUrl: { type: 'string', description: 'Canonical product webpage https:// URL if known, else empty string' },
      confidenceNote: { type: 'string', description: 'Short 1-sentence note about extracted fields' },
    },
    required: [
      'name',
      'sku',
      'esinCode',
      'category',
      'description',
      'price',
      'mrp',
      'gstRate',
      'hsnCode',
      'stock',
      'unit',
      'imageUrl',
      'sourceUrl',
      'confidenceNote',
    ],
  },
};

export function isPublicHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function extractAsinFromUrl(rawUrl: string): string {
  const match = rawUrl.match(/(?:\/dp\/|\/gp\/product\/|asin=)([A-Z0-9]{10})/i);
  return match ? match[1].toUpperCase() : '';
}

function extractPidFromUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const pid = u.searchParams.get('pid') || u.searchParams.get('sku') || u.searchParams.get('id');
    return pid ? pid.trim().toUpperCase().slice(0, 40) : '';
  } catch {
    return '';
  }
}

function decodeBasicEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function extractHtmlHints(html: string): {
  title: string;
  description: string;
  imageUrl: string;
  priceHint: string;
  jsonLdSnippet: string;
} {
  const pickMeta = (pattern: RegExp) => {
    const m = html.match(pattern);
    return m && m[1] ? decodeBasicEntities(m[1]) : '';
  };

  const title =
    pickMeta(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    pickMeta(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i) ||
    pickMeta(/<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']+)["']/i) ||
    pickMeta(/<title[^>]*>([^<]+)<\/title>/i);

  const description =
    pickMeta(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
    pickMeta(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);

  const imageUrl =
    pickMeta(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
    pickMeta(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ||
    pickMeta(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i);

  const priceHint =
    pickMeta(/<meta[^>]+property=["']product:price:amount["'][^>]+content=["']([^"']+)["']/i) ||
    pickMeta(/<meta[^>]+property=["']og:price:amount["'][^>]+content=["']([^"']+)["']/i);

  const ldMatches = Array.from(
    html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi),
  )
    .map((m) => m[1]?.trim() || '')
    .filter((block) => /product|offer|sku|gtin|price/i.test(block))
    .slice(0, 2)
    .join('\n')
    .slice(0, 2800);

  return { title, description, imageUrl, priceHint, jsonLdSnippet: ldMatches };
}

async function fetchBarcodeContext(code: string): Promise<{
  textHint: string;
  imageUrl: string;
  sourceUrl: string;
  sourceTitle: string;
} | null> {
  if (!/^\d{8,14}$/.test(code)) return null;

  try {
    const offRes = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json`, {
      headers: { 'User-Agent': 'VyaparBazaarCatalog/1.0' },
      signal: AbortSignal.timeout(3000),
    });
    if (offRes.ok) {
      const data = (await offRes.json()) as {
        status?: number;
        product?: {
          product_name?: string;
          brands?: string;
          categories?: string;
          quantity?: string;
          image_front_url?: string;
          image_url?: string;
        };
      };
      if (data.status === 1 && data.product?.product_name) {
        const p = data.product;
        const img = p.image_front_url || p.image_url || '';
        return {
          textHint: `Verified barcode ${code} record from OpenFoodFacts:\nName: ${p.brands ? `${p.brands} ` : ''}${p.product_name}\nQuantity: ${p.quantity || ''}\nCategories: ${p.categories || ''}\nImage: ${img}`,
          imageUrl: img,
          sourceUrl: `https://world.openfoodfacts.org/product/${code}`,
          sourceTitle: `OpenFoodFacts #${code}`,
        };
      }
    }
  } catch {
    // Ignore barcode lookup timeout
  }

  try {
    const upcRes = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(code)}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3000),
    });
    if (upcRes.ok) {
      const data = (await upcRes.json()) as {
        items?: Array<{
          title?: string;
          brand?: string;
          category?: string;
          description?: string;
          images?: string[];
        }>;
      };
      const item = data.items?.[0];
      if (item?.title) {
        const img = item.images?.[0] || '';
        return {
          textHint: `Verified UPC/EAN ${code} record:\nTitle: ${item.title}\nBrand: ${item.brand || ''}\nCategory: ${item.category || ''}\nDescription: ${(item.description || '').slice(0, 240)}\nImage: ${img}`,
          imageUrl: img,
          sourceUrl: `https://www.upcitemdb.com/upc/${code}`,
          sourceTitle: `UPC Database #${code}`,
        };
      }
    }
  } catch {
    // Ignore barcode lookup timeout
  }

  return null;
}

function parseJsonFromOutput(rawText: string): Record<string, unknown> {
  const cleaned = rawText.trim();
  const fenced = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : cleaned;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('Could not parse structured product details from response.');
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
}

function normalizeProductResult(
  raw: Record<string, unknown>,
  fallback: {
    sourceUrl?: string;
    imageUrl?: string;
    esinCode?: string;
    skuHint?: string;
    query?: string;
  },
): ProductLookupResult {
  const rawName = String(raw.name || fallback.query || 'Imported Product').trim().slice(0, 140);
  const rawEsin = String(raw.esinCode || raw.asin || raw.ean || fallback.esinCode || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .toUpperCase()
    .slice(0, 40);

  const generatedSkuBase = (rawEsin || fallback.skuHint || rawName.replace(/[^a-zA-Z0-9]+/g, '-').slice(0, 12) || 'ITEM')
    .replace(/^-+|-+$/g, '')
    .toUpperCase();
  const rawSku = String(raw.sku || fallback.skuHint || `SKU-${generatedSkuBase}`)
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toUpperCase()
    .slice(0, 40);

  const price = Math.max(0, Math.round((Number(raw.price) || 0) * 100) / 100);
  const mrpCandidate = Math.max(0, Math.round((Number(raw.mrp) || 0) * 100) / 100);
  const mrp = mrpCandidate >= price ? mrpCandidate : price;

  const rawGst = Number(raw.gstRate);
  const gstRate = VALID_GST_RATES.includes(rawGst) ? rawGst : 18;

  const candidateImage = String(raw.imageUrl || fallback.imageUrl || '').trim();
  const safeImageUrl =
    candidateImage.startsWith('http://') || candidateImage.startsWith('https://')
      ? candidateImage.slice(0, 500)
      : '';

  const candidateSource = String(raw.sourceUrl || fallback.sourceUrl || '').trim();
  const safeSourceUrl =
    candidateSource.startsWith('http://') || candidateSource.startsWith('https://')
      ? candidateSource.slice(0, 500)
      : '';

  return {
    name: rawName.length >= 2 ? rawName : 'Imported Product',
    sku: rawSku.length >= 2 ? rawSku : `VB-${Date.now().toString().slice(-6)}`,
    esinCode: rawEsin,
    category: String(raw.category || 'General').trim().slice(0, 60) || 'General',
    description: String(raw.description || '').trim().slice(0, 1000),
    price,
    mrp,
    gstRate,
    hsnCode: String(raw.hsnCode || '85000000').replace(/[^0-9]/g, '').slice(0, 20) || '85000000',
    stock: Math.max(0, Math.round(Number(raw.stock) || 25)),
    unit: String(raw.unit || 'Piece').trim().slice(0, 30) || 'Piece',
    imageUrl: safeImageUrl,
    sourceUrl: safeSourceUrl,
    confidenceNote: String(raw.confidenceNote || 'Review and edit any field before saving to inventory.').trim(),
  };
}

function isQuotaOrTransientError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return msg.includes('429') || msg.includes('503') || msg.includes('resource_exhausted') || msg.includes('rate limit') || msg.includes('quota');
}

async function runInteractionWithFallback(
  ai: GoogleGenAI,
  params: {
    input:
      | string
      | Array<
          | { type: 'text'; text: string }
          | { type: 'image'; mime_type: string; data: string }
        >;
    systemInstruction: string;
    useUrlContext?: boolean;
  },
) {
  const baseRequest = {
    model: PRIMARY_MODEL,
    input: params.input,
    system_instruction: params.systemInstruction,
    response_format: PRODUCT_RESPONSE_FORMAT,
    store: false,
  };

  if (params.useUrlContext) {
    try {
      return await ai.interactions.create({
        ...baseRequest,
        tools: [{ type: 'url_context' }],
      });
    } catch (err) {
      if (isQuotaOrTransientError(err)) {
        await new Promise((resolve) => setTimeout(resolve, 900));
      }
      // Fall back to direct HTML/prompt extraction without url_context if the target URL or tool failed
    }
  }

  try {
    return await ai.interactions.create(baseRequest);
  } catch (err) {
    if (isQuotaOrTransientError(err)) {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      return await ai.interactions.create(baseRequest);
    }
    throw err;
  }
}

export async function lookupProductWithGemini(
  payload: ProductLookupRequest,
): Promise<{ product: ProductLookupResult; sources: GroundedSource[] }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Server Gemini API key is not configured in Settings > Secrets.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const systemInstruction = `You are an Indian E-Commerce Catalog & GST Inventory Specialist.
Extract accurate product catalog fields for an Indian retail store.
Rules:
- Prices ("price" and "mrp") MUST be realistic Indian Rupee (INR) numbers (no currency symbols).
- "gstRate" MUST be one of: 0, 5, 12, 18, 28.
- "hsnCode" should be a valid 6-8 digit Indian HSN code string.
- "sku" should be an uppercase alphanumeric code with hyphens (2-30 chars).
- "esinCode" should capture ASIN / ESIN / EAN / UPC if found or implied by the query/URL, else "".
- Never invent fake imageUrl values; only return a real observed https:// image URL or "".`;

  // Auto-detect if user pasted a URL inside search mode
  let effectiveMode: ProductLookupMode = payload.mode;
  let effectiveUrl = payload.url || '';
  if (effectiveMode === 'search' && payload.query && /^https?:\/\//i.test(payload.query.trim())) {
    effectiveMode = 'url';
    effectiveUrl = payload.query.trim();
  }

  let interactionInput:
    | string
    | Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
      >;
  let useUrlContext = false;
  let fallbackUrl = '';
  let fallbackImageUrl = '';
  let fallbackEsin = '';
  let fallbackSkuHint = '';
  let fallbackQuery = '';
  const extraSources: GroundedSource[] = [];

  if (effectiveMode === 'url') {
    const parsed = isPublicHttpUrl(effectiveUrl);
    if (!parsed) {
      throw new Error('Please enter a valid public website or product URL starting with https:// or http://');
    }
    fallbackUrl = parsed.toString();
    fallbackEsin = extractAsinFromUrl(fallbackUrl);
    fallbackSkuHint = extractPidFromUrl(fallbackUrl);
    extraSources.push({ url: fallbackUrl, title: parsed.hostname });

    let htmlHintText = '';
    try {
      const resp = await fetch(fallbackUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-IN,en;q=0.9',
        },
        signal: AbortSignal.timeout(5000),
      });
      if (resp.ok) {
        const ct = resp.headers.get('content-type') || '';
        if (ct.includes('text/html') || ct.includes('application/xhtml')) {
          const html = (await resp.text()).slice(0, 180000);
          const hints = extractHtmlHints(html);
          if (hints.imageUrl && isPublicHttpUrl(hints.imageUrl)) {
            fallbackImageUrl = hints.imageUrl;
          }
          if (hints.title || hints.description || hints.jsonLdSnippet || hints.priceHint) {
            htmlHintText = `\nExtracted webpage metadata:\nTitle: ${hints.title}\nDescription: ${hints.description}\nPrice hint: ${hints.priceHint}\nImage: ${hints.imageUrl}\nStructured JSON-LD: ${hints.jsonLdSnippet}`;
          }
        }
      }
    } catch {
      // Ignore direct fetch block; url_context + URL slug clues will still work
    }

    useUrlContext = true;
    interactionInput = `Extract complete Indian e-commerce inventory details from this product URL: ${fallbackUrl}${
      fallbackEsin ? `\nDetected ASIN/ESIN from URL: ${fallbackEsin}` : ''
    }${fallbackSkuHint ? `\nDetected SKU/PID from URL: ${fallbackSkuHint}` : ''}${
      payload.hint ? `\nUser hint: ${payload.hint.slice(0, 200)}` : ''
    }${htmlHintText}
If the webpage blocks direct crawling, infer accurate product title, category, INR price/MRP, HSN, and GST from the URL slug, ASIN/SKU, and any extracted metadata above.`;
  } else if (effectiveMode === 'image') {
    let base64Data = (payload.imageBase64 || '').trim();
    let mimeType = (payload.mimeType || 'image/jpeg').trim();

    if (!base64Data && payload.imageUrl) {
      const parsedImg = isPublicHttpUrl(payload.imageUrl);
      if (!parsedImg) {
        throw new Error('Please upload an image file or provide a valid public image URL.');
      }
      fallbackImageUrl = parsedImg.toString();
      extraSources.push({ url: fallbackImageUrl, title: 'Image Source' });
      const imgResp = await fetch(fallbackImageUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'image/*,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!imgResp.ok) {
        throw new Error('Could not fetch the image from that URL. Try uploading the image file directly.');
      }
      const contentType = (imgResp.headers.get('content-type') || '').split(';')[0].trim();
      if (!contentType.startsWith('image/')) {
        throw new Error('The provided link does not point to an image file.');
      }
      const buf = Buffer.from(await imgResp.arrayBuffer());
      if (buf.byteLength > 5 * 1024 * 1024) {
        throw new Error('Image is larger than 5 MB. Please upload a smaller image.');
      }
      mimeType = contentType;
      base64Data = buf.toString('base64');
    }

    if (!base64Data) {
      throw new Error('Please upload a product image or paste an image URL.');
    }

    const stripped = base64Data.replace(/^data:[^;]+;base64,/, '');
    const allowedMime = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(mimeType)
      ? mimeType
      : 'image/jpeg';

    interactionInput = [
      {
        type: 'image',
        mime_type: allowedMime,
        data: stripped,
      },
      {
        type: 'text',
        text: `Identify the exact product shown in this image (read any visible brand, model name, barcode, ASIN/ESIN, weight, MRP, or SKU on packaging) and return complete Indian retail inventory fields.${
          payload.hint ? `\nUser hint / SKU / notes: ${payload.hint.slice(0, 200)}` : ''
        }`,
      },
    ];
  } else {
    const q = (payload.query || '').trim();
    if (q.length < 2) {
      throw new Error('Enter a product name, SKU code, or ASIN / ESIN / barcode number to search.');
    }
    fallbackQuery = q;
    if (/^[A-Z0-9]{8,14}$/i.test(q)) {
      fallbackEsin = q.toUpperCase();
    } else if (/^[A-Z0-9_-]{3,25}$/i.test(q) && /\d/.test(q)) {
      fallbackSkuHint = q.toUpperCase();
    }

    const barcodeContext = await fetchBarcodeContext(q);
    if (barcodeContext) {
      if (barcodeContext.imageUrl && isPublicHttpUrl(barcodeContext.imageUrl)) {
        fallbackImageUrl = barcodeContext.imageUrl;
      }
      extraSources.push({ url: barcodeContext.sourceUrl, title: barcodeContext.sourceTitle });
    }

    interactionInput = `Identify this Indian retail product from the provided Product Name, SKU code, or ASIN / ESIN / Barcode: "${q}".${
      payload.hint ? `\nAdditional note: ${payload.hint.slice(0, 200)}` : ''
    }${barcodeContext ? `\n\n${barcodeContext.textHint}` : ''}
Return accurate Indian retail catalog fields: clean product title, SKU code, ASIN/ESIN/EAN (if applicable), category, concise description, realistic INR selling price & MRP, Indian GST rate (0/5/12/18/28), and HSN code.`;
  }

  const interaction = await runInteractionWithFallback(ai, {
    input: interactionInput,
    systemInstruction,
    useUrlContext,
  });

  const sourcesMap = new Map<string, GroundedSource>();
  for (const s of extraSources) {
    if (s.url && !sourcesMap.has(s.url)) sourcesMap.set(s.url, s);
  }
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && !sourcesMap.has(ann.url)) {
              sourcesMap.set(ann.url, { url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }

  const rawText = interaction.output_text || '';
  const parsedJson = parseJsonFromOutput(rawText);
  const sources = Array.from(sourcesMap.values()).slice(0, 6);
  const product = normalizeProductResult(parsedJson, {
    sourceUrl: fallbackUrl || sources[0]?.url || '',
    imageUrl: fallbackImageUrl,
    esinCode: fallbackEsin,
    skuHint: fallbackSkuHint,
    query: fallbackQuery,
  });

  return { product, sources };
}

const INVENTORY_BATCH_RESPONSE_FORMAT = {
  type: 'text' as const,
  mime_type: 'application/json',
  schema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: PRODUCT_RESPONSE_FORMAT.schema,
      },
    },
    required: ['items'],
  },
};

export async function generateInventoryWithGemini(params: {
  prompt: string;
  count?: number;
  categoryHint?: string;
}): Promise<{ items: ProductLookupResult[] }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Server Gemini API key is not configured in Settings > Secrets.');
  }

  const promptText = (params.prompt || '').trim();
  if (promptText.length < 3) {
    throw new Error('Describe the products or store category you want AI to build (minimum 3 characters).');
  }

  const targetCount = Math.min(10, Math.max(1, Math.round(Number(params.count) || 5)));
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const systemInstruction = `You are an Indian E-Commerce Inventory & GST Catalog Architect.
Generate realistic, sellable Indian retail inventory items matching the merchant's prompt.
Rules:
- Return an object with "items" array of exactly ${targetCount} distinct products.
- Prices ("price" and "mrp") MUST be realistic INR numbers (mrp >= price).
- "gstRate" MUST be one of: 0, 5, 12, 18, 28.
- "hsnCode" MUST be a valid 6-8 digit Indian HSN code string.
- "sku" MUST be unique uppercase alphanumeric with hyphens (2-30 chars).
- Keep "imageUrl" and "sourceUrl" as "" (never invent URLs).`;

  const input = `Build ${targetCount} complete Indian retail inventory items for this request: "${promptText}"${
    params.categoryHint ? `\nPreferred category: ${params.categoryHint.slice(0, 60)}` : ''
  }`;

  const callAi = () =>
    ai.interactions.create({
      model: PRIMARY_MODEL,
      input,
      system_instruction: systemInstruction,
      response_format: INVENTORY_BATCH_RESPONSE_FORMAT,
      store: false,
    });

  let interaction;
  try {
    interaction = await callAi();
  } catch (err) {
    if (isQuotaOrTransientError(err)) {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      interaction = await callAi();
    } else {
      throw err;
    }
  }

  const parsed = parseJsonFromOutput(interaction.output_text || '{"items":[]}');
  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
  if (rawItems.length === 0) {
    throw new Error('Could not generate inventory items from that prompt. Please try a clearer description.');
  }

  const seenSkus = new Set<string>();
  const items = rawItems.slice(0, 10).map((entry, idx) => {
    const normalized = normalizeProductResult(
      (entry && typeof entry === 'object' ? entry : {}) as Record<string, unknown>,
      { query: promptText },
    );
    let uniqueSku = normalized.sku;
    if (seenSkus.has(uniqueSku)) {
      uniqueSku = `${uniqueSku.slice(0, 34)}-${idx + 1}`;
    }
    seenSkus.add(uniqueSku);
    return {
      ...normalized,
      sku: uniqueSku,
      imageUrl: '',
      sourceUrl: '',
    };
  });

  return { items };
}
