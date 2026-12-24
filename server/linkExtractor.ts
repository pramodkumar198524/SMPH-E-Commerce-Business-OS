import { GoogleGenAI } from '@google/genai';
import { isPublicHttpUrl } from './productLookup.ts';

export interface ExtractedLinkItem {
  title: string;
  price: number | null;
  mrp: number | null;
  stock: number | null;
  inStock: boolean | null;
  sku: string;
  category: string;
  imageUrl: string;
  availabilityText: string;
  itemUrl: string;
  updatedHint: string;
}

export interface LinkExtractionResponse {
  sourceUrl: string;
  pageTitle: string;
  pageDescription: string;
  pageModifiedHint: string;
  extractedAtIso: string;
  extractionMethod: 'structured_html' | 'gemini_url_context' | 'hybrid';
  summary: string;
  items: ExtractedLinkItem[];
}

const PRIMARY_MODEL = 'gemini-3.5-flash-lite';
const MAX_HTML_BYTES = 400_000;
const MAX_REDIRECTS = 3;

const EXTRACT_SCHEMA = {
  type: 'text' as const,
  mime_type: 'application/json',
  schema: {
    type: 'object',
    properties: {
      pageTitle: { type: 'string' },
      pageDescription: { type: 'string' },
      pageModifiedHint: { type: 'string' },
      summary: { type: 'string', description: 'Short Hindi summary of extracted price, stock, and recent updates.' },
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            price: { type: 'number' },
            mrp: { type: 'number' },
            stock: { type: 'number' },
            inStock: { type: 'boolean' },
            sku: { type: 'string' },
            category: { type: 'string' },
            imageUrl: { type: 'string' },
            availabilityText: { type: 'string' },
            itemUrl: { type: 'string' },
            updatedHint: { type: 'string' },
          },
          required: ['title', 'price', 'mrp', 'inStock'],
        },
      },
    },
    required: ['pageTitle', 'summary', 'items'],
  },
};

function isSafePublicUrl(rawUrl: string): URL | null {
  const parsed = isPublicHttpUrl(rawUrl);
  if (!parsed) return null;
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'metadata.google.internal' ||
    host === 'metadata' ||
    host.endsWith('.internal') ||
    host.endsWith('.arpa') ||
    host.startsWith('fc') ||
    host.startsWith('fd') ||
    host.startsWith('fe80')
  ) {
    return null;
  }
  return parsed;
}

function decodeHtml(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x20B9;|&#8377;/gi, '₹')
    .replace(/\s+/g, ' ')
    .trim();
}

function parsePriceNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0 && val < 10_000_000) {
    return Math.round(val * 100) / 100;
  }
  if (typeof val !== 'string') return null;
  const cleaned = val.replace(/[₹$,\s]|rs\.?|inr/gi, '').trim();
  const match = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 0 && num < 10_000_000 ? Math.round(num * 100) / 100 : null;
}

function parseStockAvailability(rawText: string): { inStock: boolean | null; stock: number | null; text: string } {
  const lower = rawText.toLowerCase();
  if (!lower) return { inStock: null, stock: null, text: '' };

  let stock: number | null = null;
  const qtyMatch =
    lower.match(/(?:only\s*)?(\d{1,5})\s*(?:left|available|in stock|units?|pcs?|pieces?|स्टॉक)/i) ||
    lower.match(/stock\s*[:\-]?\s*(\d{1,5})/i);
  if (qtyMatch) {
    const n = Number(qtyMatch[1]);
    if (Number.isFinite(n) && n >= 0 && n <= 100_000) stock = Math.round(n);
  }

  if (/out\s*of\s*stock|outofstock|sold\s*out|unavailable|currently unavailable|स्टॉक\s*खत्म|उपलब्ध\s*नहीं/.test(lower)) {
    return { inStock: false, stock: stock ?? 0, text: 'स्टॉक समाप्त (Out of Stock)' };
  }
  if (/in\s*stock|instock|available|ready to ship|स्टॉक\s*में|उपलब्ध/.test(lower)) {
    return { inStock: true, stock, text: stock !== null ? `स्टॉक में (${stock})` : 'स्टॉक में उपलब्ध' };
  }
  return { inStock: stock !== null ? stock > 0 : null, stock, text: stock !== null ? `${stock} यूनिट` : '' };
}

function safeImageUrl(raw: unknown, baseUrl?: string): string {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    // Ignore inline SVG/placeholder data URLs
    if (/^data:/i.test(trimmed)) return '';
    const candidate = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
    let resolvedStr = candidate;
    if (baseUrl && !/^https?:\/\//i.test(candidate)) {
      try {
        resolvedStr = new URL(candidate, baseUrl).toString();
      } catch {
        return '';
      }
    }
    const u = isSafePublicUrl(resolvedStr);
    return u ? u.toString() : '';
  }
  if (Array.isArray(raw) && raw.length > 0) {
    return safeImageUrl(raw[0], baseUrl);
  }
  if (raw && typeof raw === 'object' && 'url' in raw) {
    return safeImageUrl((raw as { url?: unknown }).url, baseUrl);
  }
  return '';
}

function extractImageFromHtmlBlock(block: string, baseUrl: string): string {
  const attrPatterns = [
    /<source[^>]+srcset=["']([^"',\s]+)[^"']*["']/i,
    /<img[^>]+data-zoom-image=["']([^"']+)["']/i,
    /<img[^>]+data-lazy-src=["']([^"']+)["']/i,
    /<img[^>]+data-original=["']([^"']+)["']/i,
    /<img[^>]+data-image-src=["']([^"']+)["']/i,
    /<img[^>]+data-img=["']([^"']+)["']/i,
    /<img[^>]+data-src=["']([^"']+)["']/i,
    /<img[^>]+srcset=["']([^"',\s]+)[^"']*["']/i,
    /<img[^>]+src=["']([^"']+)["']/i,
    /background-image\s*:\s*url\(\s*["']?([^"')]+)["']?\s*\)/i,
  ];
  for (const pat of attrPatterns) {
    const m = block.match(pat);
    if (m && m[1]) {
      const cleaned = decodeHtml(m[1]);
      if (/placeholder|blank\.gif|1x1|spacer|loading\.gif|spinner|no[-_]?image/i.test(cleaned)) continue;
      const safe = safeImageUrl(cleaned, baseUrl);
      if (safe) return safe;
    }
  }
  return '';
}

function extractPrimaryPageImage(html: string, baseUrl: string): string {
  const metaImg = safeImageUrl(
    extractMetaValue(html, [
      /<meta[^>]+property=["']og:image:secure_url["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
      /<meta[^>]+name=["']twitter:image:src["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i,
      /<link[^>]+rel=["']image_src["'][^>]+href=["']([^"']+)["']/i,
      /<img[^>]+itemprop=["']image["'][^>]+src=["']([^"']+)["']/i,
    ]),
    baseUrl,
  );
  if (metaImg) return metaImg;
  const ldItems = extractFromJsonLd(html, baseUrl);
  const ldImg = ldItems.find((i) => i.imageUrl)?.imageUrl;
  if (ldImg) return ldImg;
  return extractImageFromHtmlBlock(html, baseUrl);
}

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);
const MAX_IMAGE_BYTES = 2_500_000;

export async function fetchSafeExternalImage(
  rawUrl: string,
  refererHint?: string,
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const initial = isSafePublicUrl(rawUrl);
  if (!initial) return null;

  let current = initial;
  const safeRef = refererHint ? isSafePublicUrl(refererHint) : null;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const resp = await fetch(current.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'image/avif,image/webp,image/apng,image/png,image/jpeg,image/*;q=0.8',
        Referer: `${(safeRef || current).origin}/`,
      },
      signal: AbortSignal.timeout(6000),
    });

    if (resp.status >= 300 && resp.status < 400) {
      const loc = resp.headers.get('location');
      if (!loc || hop === MAX_REDIRECTS) return null;
      const next = isSafePublicUrl(new URL(loc, current.toString()).toString());
      if (!next) return null;
      current = next;
      continue;
    }

    if (!resp.ok) return null;
    const ctRaw = (resp.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_IMAGE_MIME.has(ctRaw)) return null;

    const reader = resp.body?.getReader();
    if (!reader) return null;
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > MAX_IMAGE_BYTES) {
          try {
            await reader.cancel();
          } catch {
            // ignore
          }
          return null;
        }
        chunks.push(value);
      }
    }
    if (total === 0) return null;
    return {
      buffer: Buffer.concat(chunks),
      contentType: ctRaw === 'image/jpg' ? 'image/jpeg' : ctRaw,
    };
  }
  return null;
}

function normalizeMatchText(text: string): string {
  return (text || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function backfillImagesFromSource(targetItems: ExtractedLinkItem[], sourceItems: ExtractedLinkItem[]): ExtractedLinkItem[] {
  const withImgs = sourceItems.filter((s) => Boolean(s.imageUrl));
  if (withImgs.length === 0) return targetItems;
  return targetItems.map((item) => {
    if (item.imageUrl) return item;
    const itemUrlNorm = (item.itemUrl || '').trim().toLowerCase();
    const itemSkuNorm = (item.sku || '').trim().toLowerCase();
    const itemTitleNorm = normalizeMatchText(item.title);
    const byUrl = itemUrlNorm
      ? withImgs.find((s) => (s.itemUrl || '').trim().toLowerCase() === itemUrlNorm)
      : undefined;
    if (byUrl) return { ...item, imageUrl: byUrl.imageUrl };
    const bySku = itemSkuNorm
      ? withImgs.find((s) => (s.sku || '').trim().toLowerCase() === itemSkuNorm)
      : undefined;
    if (bySku) return { ...item, imageUrl: bySku.imageUrl };
    const byTitle = itemTitleNorm
      ? withImgs.find((s) => {
          const st = normalizeMatchText(s.title);
          return st && (st === itemTitleNorm || st.includes(itemTitleNorm.slice(0, 20)) || itemTitleNorm.includes(st.slice(0, 20)));
        })
      : undefined;
    if (byTitle) return { ...item, imageUrl: byTitle.imageUrl };
    if (targetItems.length === 1 && withImgs.length === 1) {
      return { ...item, imageUrl: withImgs[0].imageUrl };
    }
    return item;
  });
}

async function enrichMissingItemImages(
  items: ExtractedLinkItem[],
  baseUrl: string,
): Promise<ExtractedLinkItem[]> {
  const baseHost = isSafePublicUrl(baseUrl)?.hostname.toLowerCase() || '';
  const candidates = items
    .map((it, idx) => ({ it, idx }))
    .filter(({ it }) => {
      if (it.imageUrl || !it.itemUrl || it.itemUrl === baseUrl) return false;
      const u = isSafePublicUrl(it.itemUrl);
      return Boolean(u && u.hostname.toLowerCase() === baseHost);
    })
    .slice(0, 8);

  if (candidates.length === 0) return items;

  const updated = [...items];
  await Promise.all(
    candidates.map(async ({ it, idx }) => {
      try {
        const u = isSafePublicUrl(it.itemUrl);
        if (!u) return;
        const page = await fetchPublicHtmlWithRedirects(u);
        if (!page) return;
        const img = extractPrimaryPageImage(page.html, page.finalUrl);
        if (img) {
          updated[idx] = { ...updated[idx], imageUrl: img };
        }
      } catch {
        // ignore individual enrichment failures
      }
    }),
  );
  return updated;
}

function collectJsonLdNodes(node: unknown, out: Record<string, unknown>[]): void {
  if (!node) return;
  if (Array.isArray(node)) {
    for (const child of node) collectJsonLdNodes(child, out);
    return;
  }
  if (typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;
  out.push(obj);
  if (Array.isArray(obj['@graph'])) collectJsonLdNodes(obj['@graph'], out);
  if (Array.isArray(obj.itemListElement)) collectJsonLdNodes(obj.itemListElement, out);
  if (obj.item && typeof obj.item === 'object') collectJsonLdNodes(obj.item, out);
}

function extractFromJsonLd(html: string, baseUrl: string): ExtractedLinkItem[] {
  const items: ExtractedLinkItem[] = [];
  const seen = new Set<string>();
  const matches = html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);

  for (const m of matches) {
    const raw = (m[1] || '').trim();
    if (!raw || raw.length > 80_000) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      continue;
    }

    const nodes: Record<string, unknown>[] = [];
    collectJsonLdNodes(parsed, nodes);

    for (const node of nodes) {
      const typeRaw = Array.isArray(node['@type']) ? node['@type'].join(' ') : String(node['@type'] || '');
      if (!/product/i.test(typeRaw)) continue;

      const title = decodeHtml(String(node.name || '')).slice(0, 160);
      if (!title) continue;

      const offersRaw = node.offers;
      const offerObj = Array.isArray(offersRaw)
        ? (offersRaw[0] as Record<string, unknown> | undefined)
        : (offersRaw as Record<string, unknown> | undefined);

      const price = parsePriceNumber(
        offerObj?.price ?? offerObj?.lowPrice ?? node.price,
      );
      const mrp = parsePriceNumber(offerObj?.highPrice ?? node.mrp) ?? price;
      const availRaw = String(offerObj?.availability || node.availability || '');
      const avail = parseStockAvailability(availRaw);
      const invObj = offerObj?.inventoryLevel as Record<string, unknown> | undefined;
      const invStock = invObj && invObj.value !== undefined ? Number(invObj.value) : null;
      const stock =
        invStock !== null && Number.isFinite(invStock) && invStock >= 0
          ? Math.round(invStock)
          : avail.stock;

      const sku = String(node.sku || node.mpn || '').trim().slice(0, 40);
      const category = decodeHtml(String(node.category || '')).slice(0, 60);
      const imageUrl = safeImageUrl(node.image, baseUrl);
      const rawItemUrl = String(offerObj?.url || node.url || baseUrl);
      const itemUrlParsed = isSafePublicUrl(rawItemUrl);
      const itemUrl = itemUrlParsed ? itemUrlParsed.toString() : baseUrl;
      const updatedHint = String(offerObj?.priceValidUntil || node.releaseDate || '').slice(0, 40);

      const key = `${title.toLowerCase()}|${price ?? ''}|${sku.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);

      items.push({
        title,
        price,
        mrp,
        stock,
        inStock: avail.inStock,
        sku,
        category,
        imageUrl,
        availabilityText: avail.text,
        itemUrl,
        updatedHint,
      });

      if (items.length >= 40) return items;
    }
  }
  return items;
}

function extractProductCardsFromHtml(html: string, baseUrl: string, categoryHint: string): ExtractedLinkItem[] {
  const items: ExtractedLinkItem[] = [];
  const seen = new Set<string>();
  const cardBlocks = html.matchAll(/<(article|li|div)\b[^>]*class=["'][^"']*(?:product|item|card|listing|goods)[^"']*["'][^>]*>([\s\S]{80,2400}?)<\/\1>/gi);

  for (const m of cardBlocks) {
    const block = m[2] || '';
    if (!/(?:₹|Rs\.?|INR)\s*[0-9]/i.test(block)) continue;

    const titleMatch =
      block.match(/<h[2-5][^>]*>([\s\S]*?)<\/h[2-5]>/i) ||
      block.match(/<a[^>]+title=["']([^"']{4,140})["']/i) ||
      block.match(/alt=["']([^"']{4,140})["']/i) ||
      block.match(/<a[^>]+href=["'][^"']+["'][^>]*>([^<]{4,140})<\/a>/i);
    const title = titleMatch ? decodeHtml(stripTagsToText(titleMatch[1])).slice(0, 150) : '';
    if (!title || title.length < 3 || /^(home|cart|menu|login|shop|filter|sort)$/i.test(title)) continue;

    const prices = extractVisiblePrices(stripTagsToText(block));
    if (prices.length === 0) continue;
    const price = prices[0];
    const mrp = prices.find((p) => p > price) ?? price;

    const imageUrl = extractImageFromHtmlBlock(block, baseUrl);

    const hrefMatch = block.match(/<a[^>]+href=["']([^"']+)["']/i);
    let itemUrl = baseUrl;
    if (hrefMatch && hrefMatch[1]) {
      try {
        const resolved = isSafePublicUrl(new URL(hrefMatch[1], baseUrl).toString());
        if (resolved) itemUrl = resolved.toString();
      } catch {
        itemUrl = baseUrl;
      }
    }

    const avail = parseStockAvailability(stripTagsToText(block));
    const key = `${title.toLowerCase().slice(0, 60)}|${price}`;
    if (seen.has(key)) continue;
    seen.add(key);

    items.push({
      title,
      price,
      mrp,
      stock: avail.stock,
      inStock: avail.inStock ?? true,
      sku: '',
      category: categoryHint.slice(0, 60),
      imageUrl,
      availabilityText: avail.text || 'उपलब्ध',
      itemUrl,
      updatedHint: '',
    });

    if (items.length >= 40) break;
  }
  return items;
}

function extractMetaValue(html: string, patterns: RegExp[]): string {
  for (const pat of patterns) {
    const m = html.match(pat);
    if (m && m[1]) return decodeHtml(m[1]);
  }
  return '';
}

function stripTagsToText(html: string): string {
  return decodeHtml(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  );
}

function extractVisiblePrices(text: string): number[] {
  const found: number[] = [];
  const seen = new Set<number>();
  const regex = /(?:₹|Rs\.?|INR)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    const p = parsePriceNumber(m[1]);
    if (p !== null && p >= 1 && !seen.has(p)) {
      seen.add(p);
      found.push(p);
      if (found.length >= 8) break;
    }
  }
  return found;
}

async function fetchPublicHtmlWithRedirects(initialUrl: URL): Promise<{
  finalUrl: string;
  html: string;
  lastModifiedHeader: string;
} | null> {
  let current = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const resp = await fetch(current.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'hi-IN,en-IN;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(7000),
    });

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location');
      if (!location || hop === MAX_REDIRECTS) return null;
      const resolved = new URL(location, current.toString());
      const safeNext = isSafePublicUrl(resolved.toString());
      if (!safeNext) return null;
      current = safeNext;
      continue;
    }

    if (!resp.ok) return null;
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('text/html') && !ct.includes('application/xhtml') && !ct.includes('text/plain')) {
      return null;
    }

    const reader = resp.body?.getReader();
    if (!reader) return null;
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        const remaining = MAX_HTML_BYTES - total;
        if (remaining <= 0) break;
        chunks.push(value.byteLength > remaining ? value.subarray(0, remaining) : value);
        total += Math.min(value.byteLength, remaining);
        if (total >= MAX_HTML_BYTES) break;
      }
    }
    try {
      await reader.cancel();
    } catch {
      // ignore
    }

    const html = new TextDecoder('utf-8', { fatal: false }).decode(Buffer.concat(chunks));
    return {
      finalUrl: current.toString(),
      html,
      lastModifiedHeader: resp.headers.get('last-modified') || '',
    };
  }
  return null;
}

function parseJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const first = candidate.indexOf('{');
  const last = candidate.lastIndexOf('}');
  if (first === -1 || last <= first) return null;
  try {
    return JSON.parse(candidate.slice(first, last + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function extractInventoryFromLink(params: {
  url: string;
  categoryHint?: string;
  keywords?: string[];
  hint?: string;
}): Promise<LinkExtractionResponse> {
  const parsed = isSafePublicUrl(params.url);
  if (!parsed) {
    throw new Error('कृपया http:// या https:// से शुरू होने वाला सही पब्लिक वेबसाइट लिंक दर्ज करें।');
  }

  const extractedAtIso = new Date().toISOString();
  let finalUrl = parsed.toString();
  let pageTitle = '';
  let pageDescription = '';
  let pageModifiedHint = '';
  let textSnippet = '';
  let items: ExtractedLinkItem[] = [];
  let usedStructured = false;

  try {
    const fetched = await fetchPublicHtmlWithRedirects(parsed);
    if (fetched) {
      finalUrl = fetched.finalUrl;
      const html = fetched.html;
      pageTitle =
        extractMetaValue(html, [
          /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i,
          /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i,
          /<title[^>]*>([^<]+)<\/title>/i,
        ]).slice(0, 180) || parsed.hostname;
      pageDescription = extractMetaValue(html, [
        /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i,
        /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i,
      ]).slice(0, 320);
      pageModifiedHint =
        extractMetaValue(html, [
          /<meta[^>]+property=["']article:modified_time["'][^>]+content=["']([^"']+)["']/i,
          /<meta[^>]+property=["']og:updated_time["'][^>]+content=["']([^"']+)["']/i,
        ]) || fetched.lastModifiedHeader;

      items = extractFromJsonLd(html, finalUrl);
      if (items.length < 2) {
        const cardItems = extractProductCardsFromHtml(html, finalUrl, params.categoryHint || '');
        if (cardItems.length > items.length) {
          items = cardItems;
        }
      }
      if (items.some((i) => i.price !== null)) {
        usedStructured = true;
      }

      if (items.length === 0) {
        const metaPrice = parsePriceNumber(
          extractMetaValue(html, [
            /<meta[^>]+property=["']product:price:amount["'][^>]+content=["']([^"']+)["']/i,
            /<meta[^>]+property=["']og:price:amount["'][^>]+content=["']([^"']+)["']/i,
            /<meta[^>]+itemprop=["']price["'][^>]+content=["']([^"']+)["']/i,
          ]),
        );
        const metaAvail = extractMetaValue(html, [
          /<meta[^>]+property=["']product:availability["'][^>]+content=["']([^"']+)["']/i,
          /<meta[^>]+itemprop=["']availability["'][^>]+content=["']([^"']+)["']/i,
        ]);
        const metaImg = extractPrimaryPageImage(html, finalUrl);

        textSnippet = stripTagsToText(html).slice(0, 4500);
        const visiblePrices = extractVisiblePrices(textSnippet);
        const avail = parseStockAvailability(`${metaAvail} ${textSnippet.slice(0, 1200)}`);
        const bestPrice = metaPrice ?? visiblePrices[0] ?? null;
        const bestMrp =
          visiblePrices.find((p) => bestPrice !== null && p > bestPrice) ?? bestPrice;

        if (bestPrice !== null || pageTitle) {
          items.push({
            title: pageTitle,
            price: bestPrice,
            mrp: bestMrp,
            stock: avail.stock,
            inStock: avail.inStock,
            sku: '',
            category: (params.categoryHint || '').slice(0, 60),
            imageUrl: metaImg,
            availabilityText: avail.text,
            itemUrl: finalUrl,
            updatedHint: pageModifiedHint.slice(0, 40),
          });
          if (bestPrice !== null) usedStructured = true;
        }
      } else {
        textSnippet = stripTagsToText(html).slice(0, 2500);
      }
    }
  } catch {
    // Target site may block direct fetch or require JS rendering; Gemini fallback below handles it
  }

  const needsGemini =
    Boolean(process.env.GEMINI_API_KEY) &&
    (!items.some((i) => i.price !== null) || Boolean(params.hint));

  let usedGemini = false;
  if (needsGemini) {
    try {
      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY!,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const kwText = (params.keywords || []).slice(0, 12).join(', ');
      const prompt = `Extract all latest product prices (in INR numbers), MRP, stock availability/quantities, direct HTTPS product imageUrl, and recent update hints from this webpage URL: ${finalUrl}
${params.categoryHint ? `Target Category Hint: ${params.categoryHint.slice(0, 60)}` : ''}
${kwText ? `Focus Keywords: ${kwText}` : ''}
${params.hint ? `Additional Note: ${params.hint.slice(0, 200)}` : ''}
${pageTitle ? `Page Title: ${pageTitle}` : ''}
${pageDescription ? `Description: ${pageDescription}` : ''}
${pageModifiedHint ? `Last Modified Hint: ${pageModifiedHint}` : ''}
${textSnippet ? `Visible Text Extract:\n${textSnippet.slice(0, 3200)}` : ''}

Return strictly valid JSON with a short Hindi "summary" and up to 35 extracted items from this page (include imageUrl when available). Do not invent fake prices or fake image URLs; use 0 if price is unknown.`;

      const interaction = await ai.interactions.create({
        model: PRIMARY_MODEL,
        input: prompt,
        system_instruction:
          'You are an accurate Indian e-commerce link extractor. Read the URL and HTML extract carefully, return INR numbers only, and write the summary in simple Hindi.',
        response_format: EXTRACT_SCHEMA,
        tools: [{ type: 'url_context' }],
        store: false,
      });

      const textParts: string[] = [];
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text' && typeof block.text === 'string') {
              textParts.push(block.text);
            }
          }
        }
      }
      const rawText = textParts.join('\n');

      const parsedJson = parseJsonObject(rawText);
      if (parsedJson) {
        usedGemini = true;
        if (!pageTitle && typeof parsedJson.pageTitle === 'string') {
          pageTitle = parsedJson.pageTitle.slice(0, 180);
        }
        if (!pageDescription && typeof parsedJson.pageDescription === 'string') {
          pageDescription = parsedJson.pageDescription.slice(0, 320);
        }
        if (!pageModifiedHint && typeof parsedJson.pageModifiedHint === 'string') {
          pageModifiedHint = parsedJson.pageModifiedHint.slice(0, 60);
        }

        const aiItemsRaw = Array.isArray(parsedJson.items) ? parsedJson.items : [];
        const aiItems: ExtractedLinkItem[] = [];
        for (const rawItem of aiItemsRaw.slice(0, 35)) {
          if (!rawItem || typeof rawItem !== 'object') continue;
          const r = rawItem as Record<string, unknown>;
          const title = String(r.title || '').trim().slice(0, 160);
          if (!title) continue;
          const price = parsePriceNumber(r.price);
          const mrp = parsePriceNumber(r.mrp) ?? price;
          const stock =
            typeof r.stock === 'number' && Number.isFinite(r.stock) && r.stock >= 0
              ? Math.round(r.stock)
              : null;
          const inStock = typeof r.inStock === 'boolean' ? r.inStock : null;
          const img = safeImageUrl(r.imageUrl, finalUrl);
          const itemUrl = isSafePublicUrl(String(r.itemUrl || ''))?.toString() || finalUrl;
          aiItems.push({
            title,
            price,
            mrp,
            stock,
            inStock,
            sku: String(r.sku || '').trim().slice(0, 40),
            category: String(r.category || params.categoryHint || '').trim().slice(0, 60),
            imageUrl: img,
            availabilityText: String(r.availabilityText || (inStock === false ? 'स्टॉक समाप्त' : inStock === true ? 'उपलब्ध' : '')).slice(0, 60),
            itemUrl,
            updatedHint: String(r.updatedHint || pageModifiedHint || '').slice(0, 40),
          });
        }

        if (aiItems.some((i) => i.price !== null)) {
          items = backfillImagesFromSource(aiItems, items);
        }
        items = await enrichMissingItemImages(items, finalUrl);
        const aiSummary = typeof parsedJson.summary === 'string' ? parsedJson.summary.trim().slice(0, 280) : '';
        if (aiSummary) {
          return {
            sourceUrl: finalUrl,
            pageTitle: pageTitle || parsed.hostname,
            pageDescription,
            pageModifiedHint,
            extractedAtIso,
            extractionMethod: usedStructured ? 'hybrid' : 'gemini_url_context',
            summary: aiSummary,
            items,
          };
        }
      }
    } catch {
      // Keep direct structured extraction result if Gemini call fails or quota hits
    }
  }

  items = await enrichMissingItemImages(items, finalUrl);

  const pricedCount = items.filter((i) => i.price !== null).length;
  const summary =
    pricedCount > 0
      ? `${parsed.hostname} से ${items.length} आइटम (${pricedCount} प्राइस सहित) सफलतापूर्वक निकाले गए।`
      : items.length > 0
        ? `${parsed.hostname} से पेज की जानकारी मिली, लेकिन सीधा प्राइस नहीं मिला। आप मैन्युअल दाम डालकर भी अपडेट कर सकते हैं।`
        : `${parsed.hostname} से अभी सीधा डेटा नहीं निकल पाया (वेबसाइट ने क्रॉलिंग ब्लॉक की हो सकती है)।`;

  return {
    sourceUrl: finalUrl,
    pageTitle: pageTitle || parsed.hostname,
    pageDescription,
    pageModifiedHint,
    extractedAtIso,
    extractionMethod: usedGemini
      ? usedStructured
        ? 'hybrid'
        : 'gemini_url_context'
      : 'structured_html',
    summary,
    items,
  };
}
