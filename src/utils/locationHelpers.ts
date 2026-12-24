export interface BrowserGeoPoint {
  lat: number;
  lng: number;
  accuracyMeters?: number;
}

export interface ResolvedOrderLocation {
  lat: number;
  lng: number;
  formattedAddress: string;
  area?: string;
  city?: string;
  state?: string;
  pincode?: string;
  source: 'browser_gps' | 'geocoded_address' | 'pincode_fallback';
  correctedFromManual?: boolean;
}

export function isValidLatLng(lat?: number | null, lng?: number | null): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180 &&
    !(lat === 0 && lng === 0)
  );
}

export function calcDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export async function captureBrowserLocation(
  timeoutMs = 7000,
): Promise<BrowserGeoPoint | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return null;
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (pt: BrowserGeoPoint | null) => {
      if (settled) return;
      settled = true;
      resolve(pt);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs + 400);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        window.clearTimeout(timer);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        if (isValidLatLng(lat, lng)) {
          finish({
            lat,
            lng,
            accuracyMeters: Math.round(pos.coords.accuracy || 0),
          });
        } else {
          finish(null);
        }
      },
      () => {
        window.clearTimeout(timer);
        finish(null);
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 30000,
      },
    );
  });
}

export async function resolveOrderOrBookingLocation(params: {
  addressText?: string;
  area?: string;
  city?: string;
  state?: string;
  pincode?: string;
  preferBrowserGps?: boolean;
  knownBrowserCoords?: BrowserGeoPoint | null;
  mode?: 'drop' | 'pickup';
}): Promise<ResolvedOrderLocation | null> {
  try {
    let browserPoint = params.knownBrowserCoords || null;
    if (!browserPoint && params.preferBrowserGps !== false) {
      browserPoint = await captureBrowserLocation(6000);
    }

    const resp = await fetch('/api/location/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        addressText: params.addressText || '',
        area: params.area || '',
        city: params.city || '',
        state: params.state || '',
        pincode: params.pincode || '',
        browserLat: browserPoint?.lat,
        browserLng: browserPoint?.lng,
        mode: params.mode || 'drop',
      }),
    });

    const data = (await resp.json().catch(() => null)) as
      | (ResolvedOrderLocation & { quotaExceeded?: boolean })
      | null;

    if (resp.status === 429 || data?.quotaExceeded) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }

    if (resp.ok && data && isValidLatLng(data.lat, data.lng)) {
      return data;
    }

    if (browserPoint && isValidLatLng(browserPoint.lat, browserPoint.lng)) {
      return {
        lat: browserPoint.lat,
        lng: browserPoint.lng,
        formattedAddress:
          [params.addressText, params.city, params.state, params.pincode]
            .filter(Boolean)
            .join(', ') || `${browserPoint.lat.toFixed(5)}, ${browserPoint.lng.toFixed(5)}`,
        source: 'browser_gps',
      };
    }

    return null;
  } catch {
    if (params.knownBrowserCoords && isValidLatLng(params.knownBrowserCoords.lat, params.knownBrowserCoords.lng)) {
      return {
        lat: params.knownBrowserCoords.lat,
        lng: params.knownBrowserCoords.lng,
        formattedAddress:
          [params.addressText, params.city, params.state, params.pincode]
            .filter(Boolean)
            .join(', ') ||
          `${params.knownBrowserCoords.lat.toFixed(5)}, ${params.knownBrowserCoords.lng.toFixed(5)}`,
        source: 'browser_gps',
      };
    }
    return null;
  }
}

export function buildGoogleMapsPinUrl(input: {
  lat?: number | null;
  lng?: number | null;
  address?: string;
}): string {
  if (isValidLatLng(input.lat, input.lng)) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${Number(input.lat).toFixed(6)},${Number(input.lng).toFixed(6)}`,
    )}`;
  }
  const clean = (input.address || 'India').trim();
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clean)}`;
}

export function buildGoogleMapsDirectionsUrl(input: {
  lat?: number | null;
  lng?: number | null;
  address?: string;
  originLat?: number | null;
  originLng?: number | null;
  originAddress?: string;
}): string {
  const destValue = isValidLatLng(input.lat, input.lng)
    ? `${Number(input.lat).toFixed(6)},${Number(input.lng).toFixed(6)}`
    : (input.address || 'India').trim();
  const originValue = isValidLatLng(input.originLat, input.originLng)
    ? `${Number(input.originLat).toFixed(6)},${Number(input.originLng).toFixed(6)}`
    : (input.originAddress || '').trim();

  const originParam = originValue ? `&origin=${encodeURIComponent(originValue)}` : '';
  return `https://www.google.com/maps/dir/?api=1${originParam}&destination=${encodeURIComponent(destValue)}`;
}

export const MAX_STORE_LOCATIONS = 25;

export function sanitizeSafeHttpUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function sanitizeStoreLocations<
  T extends {
    id: string;
    name: string;
    address: string;
    area?: string;
    city: string;
    state: string;
    pincode: string;
    phone?: string;
    openingHours?: string;
    googleMapsUrl?: string;
    lat?: number;
    lng?: number;
    isActive: boolean;
    isPrimary: boolean;
    source?: 'auto_gps' | 'auto_address' | 'manual';
    updatedAtIso?: string;
  },
>(input: T[]): T[] {
  const cleaned: T[] = [];
  const seenIds = new Set<string>();
  const nowIso = new Date().toISOString();

  for (const raw of Array.isArray(input) ? input : []) {
    if (cleaned.length >= MAX_STORE_LOCATIONS) break;
    if (!raw || typeof raw !== 'object') continue;
    const rawId = String(raw.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
    const id = rawId && !seenIds.has(rawId) ? rawId.slice(0, 64) : `loc_${Date.now()}_${cleaned.length}`;
    seenIds.add(id);

    const name = String(raw.name || '').trim().slice(0, 100);
    const address = String(raw.address || '').trim().slice(0, 320);
    const city = String(raw.city || '').trim().slice(0, 80);
    const state = String(raw.state || '').trim().slice(0, 80);
    const pincode = String(raw.pincode || '').replace(/\D/g, '').slice(0, 6);
    if (!name && !address) continue;

    const item: Record<string, unknown> = {
      id,
      name: name || 'Main Store',
      address: address || [city, state, pincode].filter(Boolean).join(', '),
      city,
      state,
      pincode,
      isActive: raw.isActive !== false,
      isPrimary: Boolean(raw.isPrimary),
      source:
        raw.source === 'auto_gps' || raw.source === 'auto_address' || raw.source === 'manual'
          ? raw.source
          : 'manual',
      updatedAtIso:
        typeof raw.updatedAtIso === 'string' && raw.updatedAtIso.trim()
          ? raw.updatedAtIso.trim().slice(0, 40)
          : nowIso,
    };

    const area = typeof raw.area === 'string' ? raw.area.trim().slice(0, 120) : '';
    if (area) item.area = area;

    const phone = typeof raw.phone === 'string' ? raw.phone.trim().slice(0, 24) : '';
    if (phone) item.phone = phone;

    const openingHours =
      typeof raw.openingHours === 'string' ? raw.openingHours.trim().slice(0, 120) : '';
    if (openingHours) item.openingHours = openingHours;

    if (isValidLatLng(raw.lat, raw.lng)) {
      item.lat = Number(Number(raw.lat).toFixed(6));
      item.lng = Number(Number(raw.lng).toFixed(6));
    }

    const safeMapsUrl = sanitizeSafeHttpUrl(raw.googleMapsUrl);
    if (safeMapsUrl) {
      item.googleMapsUrl = safeMapsUrl;
    }

    cleaned.push(item as T);
  }

  // Ensure at most one primary location (prefer active primary, fallback first active or first item)
  let primaryIdx = cleaned.findIndex((x) => x.isPrimary && x.isActive);
  if (primaryIdx === -1) primaryIdx = cleaned.findIndex((x) => x.isPrimary);
  if (primaryIdx === -1 && cleaned.length > 0) {
    primaryIdx = cleaned.findIndex((x) => x.isActive);
    if (primaryIdx === -1) primaryIdx = 0;
  }

  return cleaned.map((item, idx) => ({
    ...item,
    isPrimary: idx === primaryIdx,
  }));
}

export function getStoreLocationMapsUrl(loc: {
  lat?: number | null;
  lng?: number | null;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  googleMapsUrl?: string;
}): string {
  const safeCustom = sanitizeSafeHttpUrl(loc.googleMapsUrl);
  if (safeCustom) return safeCustom;
  const fullAddr = [loc.address, loc.city, loc.state, loc.pincode].filter(Boolean).join(', ');
  return buildGoogleMapsDirectionsUrl({
    lat: loc.lat,
    lng: loc.lng,
    address: fullAddr || 'India',
  });
}

export interface PincodeLookupData {
  found: boolean;
  pincode: string;
  city: string;
  district: string;
  state: string;
  area: string;
  areas: string[];
  source: 'india_post' | 'google_geocoding' | 'nominatim';
}

const CLIENT_STATE_ALIASES: Record<string, string> = {
  'nct of delhi': 'Delhi',
  'new delhi': 'Delhi',
  orissa: 'Odisha',
  pondicherry: 'Puducherry',
  uttaranchal: 'Uttarakhand',
  'jammu & kashmir': 'Jammu and Kashmir',
  'andaman & nicobar islands': 'Andaman and Nicobar Islands',
  'andaman and nicobar': 'Andaman and Nicobar Islands',
  'daman and diu': 'Dadra and Nagar Haveli and Daman and Diu',
  'dadra and nagar haveli': 'Dadra and Nagar Haveli and Daman and Diu',
  'dadra & nagar haveli and daman & diu': 'Dadra and Nagar Haveli and Daman and Diu',
  'the dadra and nagar haveli and daman and diu': 'Dadra and Nagar Haveli and Daman and Diu',
  telengana: 'Telangana',
  chhatisgarh: 'Chhattisgarh',
};

export function normalizeIndianState(raw: string | undefined, validStates: string[]): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const key = trimmed.toLowerCase().replace(/\s+/g, ' ');
  const aliased = CLIENT_STATE_ALIASES[key] || trimmed;
  const exact = validStates.find((s) => s.toLowerCase() === aliased.toLowerCase());
  return exact || '';
}

const clientPincodeCache = new Map<string, PincodeLookupData | null>();

export async function lookupIndianPincode(
  rawPincode: string,
  signal?: AbortSignal,
): Promise<PincodeLookupData | null> {
  const pin = String(rawPincode || '').replace(/\D/g, '').slice(0, 6);
  if (!/^[1-9][0-9]{5}$/.test(pin)) return null;

  if (clientPincodeCache.has(pin)) {
    return clientPincodeCache.get(pin) ?? null;
  }

  try {
    const resp = await fetch(`/api/location/pincode/${encodeURIComponent(pin)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    });
    if (resp.status === 404 || resp.status === 400) {
      clientPincodeCache.set(pin, null);
      return null;
    }
    if (!resp.ok) return null;
    const data = (await resp.json().catch(() => null)) as PincodeLookupData | null;
    if (data && data.found && data.city && data.state) {
      clientPincodeCache.set(pin, data);
      return data;
    }
    return null;
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') {
      throw err;
    }
    return null;
  }
}


