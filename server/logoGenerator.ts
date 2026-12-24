import { GoogleGenAI } from '@google/genai';

export interface LogoGenerationRequest {
  storeName: string;
  themeHint?: string;
  shape?: 'square' | 'wide' | 'circle';
}

export interface GeneratedLogoGeometry {
  bgColor: string;
  primaryColor: string;
  accentColor: string;
  monogram: string;
  paths: Array<{
    d: string;
    fill: string;
    stroke: string;
    strokeWidth: number;
  }>;
  rationale: string;
}

const LOGO_RESPONSE_FORMAT = {
  type: 'text' as const,
  mime_type: 'application/json',
  schema: {
    type: 'object',
    properties: {
      bgColor: { type: 'string', description: 'Hex background color like #064e3b or #ffffff' },
      primaryColor: { type: 'string', description: 'Primary foreground hex color like #ffffff or #064e3b' },
      accentColor: { type: 'string', description: 'Accent hex color like #f59e0b or #10b981' },
      monogram: { type: 'string', description: '1 to 3 uppercase brand initials' },
      paths: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            d: {
              type: 'string',
              description: 'Clean SVG path d string designed inside a 0 0 120 120 coordinate box',
            },
            fill: { type: 'string', description: 'Hex color or none' },
            stroke: { type: 'string', description: 'Hex color or none' },
            strokeWidth: { type: 'number', description: 'Stroke width from 0 to 8' },
          },
          required: ['d', 'fill', 'stroke', 'strokeWidth'],
        },
        description: '2 to 5 clean geometric SVG path elements inside 0..120 coordinate space',
      },
      rationale: { type: 'string', description: 'Short 1-sentence description of the logo design' },
    },
    required: ['bgColor', 'primaryColor', 'accentColor', 'monogram', 'paths', 'rationale'],
  },
};

function sanitizeHex(val: string, fallback: string): string {
  const cleaned = String(val || '').trim();
  return /^#[0-9a-fA-F]{3,8}$/.test(cleaned) ? cleaned : fallback;
}

function sanitizeColorOrNone(val: string, fallback: string): string {
  const cleaned = String(val || '').trim();
  if (cleaned.toLowerCase() === 'none') return 'none';
  return sanitizeHex(cleaned, fallback);
}

function sanitizeSvgPathD(val: string): string {
  const cleaned = String(val || '').trim();
  if (!cleaned || cleaned.length > 800) return '';
  // Allow only valid SVG path command characters, numbers, spaces, commas, dots, minus/plus
  if (!/^[MmLlHhVvCcSsQqTtAaZz0-9.,+\-\s]+$/.test(cleaned)) {
    return '';
  }
  return cleaned;
}

export async function generateBrandLogoWithGemini(
  req: LogoGenerationRequest,
): Promise<GeneratedLogoGeometry> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server secrets.');
  }

  const cleanStoreName = String(req.storeName || 'VyaparBazaar').trim().slice(0, 80);
  const cleanHint = String(req.themeHint || '').trim().slice(0, 140);
  const shape = req.shape === 'wide' || req.shape === 'circle' ? req.shape : 'square';

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const prompt = [
    `Design a clean, crisp, modern commercial brand emblem SVG for "${cleanStoreName}".`,
    cleanHint ? `Business niche / style hint: ${cleanHint}.` : '',
    `Target container shape: ${shape}.`,
    'Coordinate box is strictly 0 0 120 120 with a 12px safe padding margin (draw shapes inside x:14..106, y:14..106).',
    'Create 2 to 4 bold geometric SVG paths (such as a stylized shopping bag, lotus crest, diamond crown, brass pot, or abstract monogram frame) using high-contrast colors that look sharp at 40x40px in a website top-left header.',
  ]
    .filter(Boolean)
    .join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: prompt,
    system_instruction:
      'You are a senior brand identity designer. Return strictly valid JSON matching the schema with safe geometric SVG path data inside 0 0 120 120.',
    response_format: LOGO_RESPONSE_FORMAT,
    store: false,
  });

  const rawText = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(rawText) as Partial<GeneratedLogoGeometry>;

  const safePaths = Array.isArray(parsed.paths)
    ? parsed.paths
        .slice(0, 6)
        .map((p) => ({
          d: sanitizeSvgPathD(p?.d || ''),
          fill: sanitizeColorOrNone(p?.fill || '', '#ffffff'),
          stroke: sanitizeColorOrNone(p?.stroke || '', 'none'),
          strokeWidth: Math.min(10, Math.max(0, Number(p?.strokeWidth) || 0)),
        }))
        .filter((p) => p.d.length > 0)
    : [];

  const words = cleanStoreName.split(/\s+/).filter(Boolean);
  const fallbackMonogram =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : cleanStoreName.slice(0, 2).toUpperCase() || 'VB';

  return {
    bgColor: sanitizeHex(parsed.bgColor || '', '#064e3b'),
    primaryColor: sanitizeHex(parsed.primaryColor || '', '#ffffff'),
    accentColor: sanitizeHex(parsed.accentColor || '', '#fbbf24'),
    monogram: String(parsed.monogram || fallbackMonogram)
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 3)
      .toUpperCase() || fallbackMonogram,
    paths: safePaths,
    rationale:
      String(parsed.rationale || `Custom geometric brand mark for ${cleanStoreName}.`).slice(0, 180),
  };
}
