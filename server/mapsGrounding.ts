import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export interface MapsGroundingPlace {
  name?: string;
  url: string;
  reviewSnippets?: string[];
}

export interface MapsGroundingResponse {
  text: string;
  places: MapsGroundingPlace[];
}

function extractReviewSnippets(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const snippets = raw
    .map((item) => {
      if (typeof item === 'string') return item.trim();
      if (item && typeof item === 'object') {
        const obj = item as { text?: unknown; snippet?: unknown };
        if (typeof obj.text === 'string') return obj.text.trim();
        if (typeof obj.snippet === 'string') return obj.snippet.trim();
      }
      return '';
    })
    .filter(Boolean)
    .slice(0, 3);
  return snippets.length > 0 ? snippets : undefined;
}

export async function queryMapsGrounding(params: {
  query: string;
  latitude?: number;
  longitude?: number;
  systemPrompt?: string;
}): Promise<MapsGroundingResponse> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }

  const cleanQuery = String(params.query || '').trim().slice(0, 400);
  if (!cleanQuery) {
    throw new Error('Enter a place, market, supplier, or courier question.');
  }

  const hasCoords =
    typeof params.latitude === 'number' &&
    typeof params.longitude === 'number' &&
    Number.isFinite(params.latitude) &&
    Number.isFinite(params.longitude) &&
    params.latitude >= -90 &&
    params.latitude <= 90 &&
    params.longitude >= -180 &&
    params.longitude <= 180;

  const mapsTool: {
    type: 'google_maps';
    latitude?: number;
    longitude?: number;
  } = {
    type: 'google_maps',
    ...(hasCoords ? { latitude: params.latitude, longitude: params.longitude } : {}),
  };

  const cleanSystemPrompt = String(params.systemPrompt || '').trim().slice(0, 500);

  // Never set JSON response_format / response_mime_type when using google_maps
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: cleanQuery,
    system_instruction:
      cleanSystemPrompt ||
      'You are a helpful local business and logistics guide inside VyaparBazaar. Give concise, practical answers grounded in real Google Maps places (wholesale markets, courier hubs, packaging suppliers, banks, landmarks).',
    tools: [mapsTool],
    store: false,
  });

  const placesByUrl = new Map<string, MapsGroundingPlace>();

  for (const step of (interaction.steps ?? []) as Array<Record<string, unknown>>) {
    if (step.type === 'google_maps_result') {
      const results = Array.isArray(step.result) ? step.result : [];
      for (const res of results as Array<Record<string, unknown>>) {
        const places = Array.isArray(res?.places) ? res.places : [];
        for (const place of places as Array<Record<string, unknown>>) {
          const url = typeof place?.url === 'string' ? place.url : '';
          if (url && /^https?:\/\//i.test(url)) {
            placesByUrl.set(url, {
              name: typeof place?.name === 'string' ? place.name : undefined,
              url,
              reviewSnippets: extractReviewSnippets(place?.review_snippets),
            });
          }
        }
      }
    } else if (step.type === 'model_output') {
      const content = Array.isArray(step.content) ? step.content : [];
      for (const block of content as Array<Record<string, unknown>>) {
        if (block.type === 'text') {
          const annotations = Array.isArray(block.annotations) ? block.annotations : [];
          for (const ann of annotations as Array<Record<string, unknown>>) {
            const url = typeof ann?.url === 'string' ? ann.url : '';
            if (!url || !/^https?:\/\//i.test(url) || placesByUrl.has(url)) continue;
            if (ann.type === 'place_citation') {
              placesByUrl.set(url, {
                name: typeof ann.name === 'string' ? ann.name : undefined,
                url,
                reviewSnippets: extractReviewSnippets(ann.review_snippets),
              });
            } else if (ann.type === 'url_citation') {
              placesByUrl.set(url, {
                name: typeof ann.title === 'string' ? ann.title : undefined,
                url,
              });
            }
          }
        }
      }
    }
  }

  return {
    text: interaction.output_text || 'No place details were returned for that query.',
    places: Array.from(placesByUrl.values()),
  };
}
