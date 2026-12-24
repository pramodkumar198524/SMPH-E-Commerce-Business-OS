export interface ResolveLocationInput {
  addressText?: string;
  area?: string;
  city?: string;
  state?: string;
  pincode?: string;
  browserLat?: number;
  browserLng?: number;
  mode?: 'drop' | 'pickup';
}

export interface ResolvedLocationResult {
  lat: number;
  lng: number;
  formattedAddress: string;
  area?: string;
  city?: string;
  state?: string;
  pincode?: string;
  source: 'browser_gps' | 'geocoded_address' | 'pincode_fallback';
  correctedFromManual?: boolean;
  provider: 'google_geocoding' | 'nominatim' | 'fallback';
}

interface GoogleAddressComponent {
  long_name: string;
  short_name: string;
  types: string[];
}

interface GoogleGeocodeResponse {
  status: string;
  error_message?: string;
  results?: Array<{
    formatted_address?: string;
    geometry?: {
      location?: { lat: number; lng: number };
      location_type?: string;
    };
    address_components?: GoogleAddressComponent[];
  }>;
}

const PIN_REGION_ANCHORS: Record<string, { lat: number; lng: number; city: string; state: string }> = {
  '1': { lat: 28.6139, lng: 77.209, city: 'New Delhi', state: 'Delhi' },
  '2': { lat: 26.8467, lng: 80.9462, city: 'Lucknow', state: 'Uttar Pradesh' },
  '3': { lat: 26.9124, lng: 75.7873, city: 'Jaipur', state: 'Rajasthan' },
  '4': { lat: 19.076, lng: 72.8777, city: 'Mumbai', state: 'Maharashtra' },
  '5': { lat: 12.9716, lng: 77.5946, city: 'Bengaluru', state: 'Karnataka' },
  '6': { lat: 13.0827, lng: 80.2707, city: 'Chennai', state: 'Tamil Nadu' },
  '7': { lat: 22.5726, lng: 88.3639, city: 'Kolkata', state: 'West Bengal' },
  '8': { lat: 25.5941, lng: 85.1376, city: 'Patna', state: 'Bihar' },
};

function isValidCoord(lat: unknown, lng: unknown): lat is number {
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

function extractComponents(components: GoogleAddressComponent[] = []) {
  const findByType = (t: string) => components.find((c) => c.types.includes(t))?.long_name || '';
  const area =
    findByType('sublocality_level_1') ||
    findByType('sublocality') ||
    findByType('neighborhood') ||
    '';
  const city =
    findByType('locality') ||
    findByType('administrative_area_level_2') ||
    '';
  const state = findByType('administrative_area_level_1') || '';
  const pincode = findByType('postal_code') || '';
  return { area, city, state, pincode };
}

class QuotaError extends Error {
  statusCode = 429;
  constructor(msg: string) {
    super(msg);
  }
}

async function googleGeocode(params: URLSearchParams): Promise<GoogleGeocodeResponse> {
  const resp = await fetch(`https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`, {
    signal: AbortSignal.timeout(6500),
  });
  const data = (await resp.json().catch(() => ({ status: 'UNKNOWN_ERROR' }))) as GoogleGeocodeResponse;
  if (resp.status === 429 || data.status === 'OVER_QUERY_LIMIT' || data.status === 'OVER_DAILY_LIMIT') {
    throw new QuotaError(data.error_message || 'Google Maps Geocoding quota exceeded.');
  }
  return data;
}

async function nominatimReverse(lat: number, lng: number): Promise<ResolvedLocationResult | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      String(lat),
    )}&lon=${encodeURIComponent(String(lng))}&addressdetails=1`;
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'VyaparBazaar-CommerceOS/1.0',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5500),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      display_name?: string;
      address?: Record<string, string>;
    };
    const addr = data.address || {};
    return {
      lat,
      lng,
      formattedAddress: (data.display_name || `${lat.toFixed(5)}, ${lng.toFixed(5)}`).slice(0, 280),
      area: (addr.suburb || addr.neighbourhood || addr.road || '').slice(0, 100),
      city: (addr.city || addr.town || addr.village || addr.state_district || '').slice(0, 80),
      state: (addr.state || '').slice(0, 60),
      pincode: (addr.postcode || '').replace(/\D/g, '').slice(0, 6),
      source: 'browser_gps',
      provider: 'nominatim',
    };
  } catch {
    return null;
  }
}

async function nominatimForward(queryText: string): Promise<ResolvedLocationResult | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=in&addressdetails=1&q=${encodeURIComponent(
      queryText,
    )}`;
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'VyaparBazaar-CommerceOS/1.0',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5500),
    });
    if (!resp.ok) return null;
    const list = (await resp.json()) as Array<{
      lat: string;
      lon: string;
      display_name?: string;
      address?: Record<string, string>;
    }>;
    const hit = list[0];
    if (!hit) return null;
    const lat = Number(hit.lat);
    const lng = Number(hit.lon);
    if (!isValidCoord(lat, lng)) return null;
    const addr = hit.address || {};
    return {
      lat,
      lng,
      formattedAddress: (hit.display_name || queryText).slice(0, 280),
      area: (addr.suburb || addr.neighbourhood || '').slice(0, 100),
      city: (addr.city || addr.town || addr.village || addr.state_district || '').slice(0, 80),
      state: (addr.state || '').slice(0, 60),
      pincode: (addr.postcode || '').replace(/\D/g, '').slice(0, 6),
      source: 'geocoded_address',
      provider: 'nominatim',
    };
  } catch {
    return null;
  }
}

export async function resolveExactLocation(
  input: ResolveLocationInput,
): Promise<ResolvedLocationResult> {
  const mapsKey = (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();

  const rawAddress = (input.addressText || '').trim();
  const rawArea = (input.area || '').trim();
  const rawCity = (input.city || '').trim();
  const rawState = (input.state || '').trim();
  const rawPin = (input.pincode || '').replace(/\D/g, '').slice(0, 6);

  // 1. Browser high-accuracy GPS takes priority so wrong manual input never misroutes the rider
  const rawBLat = input.browserLat;
  const rawBLng = input.browserLng;
  if (typeof rawBLat === 'number' && typeof rawBLng === 'number' && isValidCoord(rawBLat, rawBLng)) {
    const lat = Number(rawBLat.toFixed(6));
    const lng = Number(rawBLng.toFixed(6));

    if (mapsKey) {
      try {
        const params = new URLSearchParams({
          latlng: `${lat},${lng}`,
          key: mapsKey,
        });
        const gData = await googleGeocode(params);
        const best = gData.results?.[0];
        if (gData.status === 'OK' && best) {
          const parsed = extractComponents(best.address_components);
          return {
            lat,
            lng,
            formattedAddress: (best.formatted_address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`).slice(0, 280),
            area: parsed.area.slice(0, 100),
            city: parsed.city.slice(0, 80),
            state: parsed.state.slice(0, 60),
            pincode: parsed.pincode.slice(0, 6),
            source: 'browser_gps',
            correctedFromManual: Boolean(rawAddress || rawPin),
            provider: 'google_geocoding',
          };
        }
      } catch (err) {
        if (err instanceof QuotaError) throw err;
      }
    }

    const nom = await nominatimReverse(lat, lng);
    if (nom) {
      return {
        ...nom,
        correctedFromManual: Boolean(rawAddress || rawPin),
      };
    }

    return {
      lat,
      lng,
      formattedAddress:
        [rawAddress, rawArea, rawCity, rawState, rawPin].filter(Boolean).join(', ') ||
        `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      area: rawArea,
      city: rawCity,
      state: rawState,
      pincode: rawPin,
      source: 'browser_gps',
      correctedFromManual: Boolean(rawAddress || rawPin),
      provider: 'fallback',
    };
  }

  // 2. Forward Geocoding fallback when browser GPS permission is blocked/unavailable
  const candidates = [
    [rawAddress, rawArea, rawCity, rawState, rawPin, 'India'].filter(Boolean).join(', '),
    [rawArea, rawCity, rawState, rawPin, 'India'].filter(Boolean).join(', '),
    rawPin ? `${rawPin}, ${rawState || 'India'}` : '',
    [rawCity, rawState, 'India'].filter(Boolean).join(', '),
  ].filter((q, idx, arr) => q.length >= 3 && arr.indexOf(q) === idx);

  if (mapsKey && candidates.length > 0) {
    for (const candidate of candidates) {
      try {
        const params = new URLSearchParams({
          address: candidate,
          region: 'in',
          components: rawPin ? `country:IN|postal_code:${rawPin}` : 'country:IN',
          key: mapsKey,
        });
        const gData = await googleGeocode(params);
        const best = gData.results?.[0];
        const loc = best?.geometry?.location;
        if (gData.status === 'OK' && best && loc && isValidCoord(loc.lat, loc.lng)) {
          const parsed = extractComponents(best.address_components);
          return {
            lat: Number(loc.lat.toFixed(6)),
            lng: Number(loc.lng.toFixed(6)),
            formattedAddress: (best.formatted_address || candidate).slice(0, 280),
            area: (parsed.area || rawArea).slice(0, 100),
            city: (parsed.city || rawCity).slice(0, 80),
            state: (parsed.state || rawState).slice(0, 60),
            pincode: (parsed.pincode || rawPin).slice(0, 6),
            source: 'geocoded_address',
            correctedFromManual: candidate !== candidates[0],
            provider: 'google_geocoding',
          };
        }
      } catch (err) {
        if (err instanceof QuotaError) throw err;
      }
    }
  }

  for (const candidate of candidates) {
    const nom = await nominatimForward(candidate);
    if (nom) {
      return {
        ...nom,
        correctedFromManual: candidate !== candidates[0],
      };
    }
  }

  // 3. Deterministic Pincode Regional Anchor Fallback
  const anchor = PIN_REGION_ANCHORS[rawPin[0] || '1'] || PIN_REGION_ANCHORS['1'];
  return {
    lat: anchor.lat,
    lng: anchor.lng,
    formattedAddress:
      [rawAddress, rawCity || anchor.city, rawState || anchor.state, rawPin].filter(Boolean).join(', ') ||
      `${anchor.city}, ${anchor.state}, India`,
    area: rawArea,
    city: rawCity || anchor.city,
    state: rawState || anchor.state,
    pincode: rawPin,
    source: 'pincode_fallback',
    correctedFromManual: false,
    provider: 'fallback',
  };
}

export interface PincodeLookupResult {
  found: boolean;
  pincode: string;
  city: string;
  district: string;
  state: string;
  area: string;
  areas: string[];
  source: 'india_post' | 'google_geocoding' | 'nominatim';
}

const INDIAN_STATE_ALIASES: Record<string, string> = {
  'nct of delhi': 'Delhi',
  'new delhi': 'Delhi',
  delhi: 'Delhi',
  orissa: 'Odisha',
  pondicherry: 'Puducherry',
  uttaranchal: 'Uttarakhand',
  'jammu & kashmir': 'Jammu and Kashmir',
  'jammu and kashmir': 'Jammu and Kashmir',
  'andaman & nicobar islands': 'Andaman and Nicobar Islands',
  'andaman and nicobar': 'Andaman and Nicobar Islands',
  'daman and diu': 'Dadra and Nagar Haveli and Daman and Diu',
  'dadra and nagar haveli': 'Dadra and Nagar Haveli and Daman and Diu',
  'dadra & nagar haveli and daman & diu': 'Dadra and Nagar Haveli and Daman and Diu',
  'the dadra and nagar haveli and daman and diu': 'Dadra and Nagar Haveli and Daman and Diu',
  'telengana': 'Telangana',
  'west bengal': 'West Bengal',
  'chhatisgarh': 'Chhattisgarh',
};

const CANONICAL_STATES = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

function normalizeIndianStateName(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const key = trimmed.toLowerCase().replace(/\s+/g, ' ');
  if (INDIAN_STATE_ALIASES[key]) return INDIAN_STATE_ALIASES[key];
  const exact = CANONICAL_STATES.find((s) => s.toLowerCase() === key);
  return exact || trimmed;
}

const PINCODE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const PINCODE_CACHE_MAX = 2000;
const pincodeCache = new Map<string, { data: PincodeLookupResult; expiresAt: number }>();

function writePincodeCache(pin: string, data: PincodeLookupResult) {
  if (pincodeCache.size >= PINCODE_CACHE_MAX) {
    const firstKey = pincodeCache.keys().next().value;
    if (firstKey) pincodeCache.delete(firstKey);
  }
  pincodeCache.set(pin, { data, expiresAt: Date.now() + PINCODE_CACHE_TTL_MS });
}

interface IndiaPostOffice {
  Name?: string;
  District?: string;
  State?: string;
  Division?: string;
  Region?: string;
  Block?: string;
}

interface IndiaPostResponseItem {
  Status?: string;
  PostOffice?: IndiaPostOffice[] | null;
}

function cleanIndiaPostText(raw?: string): string {
  const t = (raw || '').trim();
  if (!t || t.toUpperCase() === 'NA' || t === '-') return '';
  return t;
}

function pickBestCityFromPostOffices(offices: IndiaPostOffice[]): string {
  const first = offices[0];
  if (!first) return '';
  const district = cleanIndiaPostText(first.District);
  const block = cleanIndiaPostText(first.Block);
  const division = cleanIndiaPostText(first.Division)
    .replace(/\s*(North|South|East|West|Central)\s*Division$/i, '')
    .replace(/\s*Division$/i, '')
    .trim();
  const region = cleanIndiaPostText(first.Region);
  return (district || block || division || region || '').slice(0, 80);
}

export async function lookupIndianPincodeServer(
  rawPincode: string,
): Promise<PincodeLookupResult | null> {
  const pin = String(rawPincode || '').replace(/\D/g, '').slice(0, 6);
  if (!/^[1-9][0-9]{5}$/.test(pin)) {
    return null;
  }

  const cached = pincodeCache.get(pin);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  // 1. Primary: Official India Post Pincode API (free, accurate district/state/post office localities)
  try {
    const resp = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'VyaparBazaar-CommerceOS/1.0',
      },
      signal: AbortSignal.timeout(5500),
    });
    if (resp.ok) {
      const payload = (await resp.json().catch(() => null)) as IndiaPostResponseItem[] | null;
      const item = Array.isArray(payload) ? payload[0] : null;
      const offices =
        item?.Status === 'Success' && Array.isArray(item.PostOffice) ? item.PostOffice : [];

      if (offices.length > 0) {
        const first = offices[0];
        const district = cleanIndiaPostText(first.District).slice(0, 80);
        const city = pickBestCityFromPostOffices(offices);
        const state = normalizeIndianStateName(first.State).slice(0, 80);
        const uniqueAreas: string[] = [];
        const seen = new Set<string>();
        for (const office of offices) {
          const name = cleanIndiaPostText(office.Name)
            .replace(/\s+(S\.O|B\.O|H\.O|SO|BO|HO)$/i, '')
            .trim()
            .slice(0, 100);
          if (!name) continue;
          const lower = name.toLowerCase();
          if (seen.has(lower)) continue;
          seen.add(lower);
          uniqueAreas.push(name);
          if (uniqueAreas.length >= 15) break;
        }

        if (city && state) {
          const result: PincodeLookupResult = {
            found: true,
            pincode: pin,
            city,
            district: district || city,
            state,
            area: uniqueAreas[0] || '',
            areas: uniqueAreas,
            source: 'india_post',
          };
          writePincodeCache(pin, result);
          return result;
        }
      }
    }
  } catch {
    // Fall through to geocoding fallbacks
  }

  // 2. Fallback: Google Geocoding if server key is configured
  const mapsKey = (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();
  if (mapsKey) {
    try {
      const params = new URLSearchParams({
        address: `${pin}, India`,
        region: 'in',
        components: `country:IN|postal_code:${pin}`,
        key: mapsKey,
      });
      const gData = await googleGeocode(params);
      const best = gData.results?.[0];
      if (gData.status === 'OK' && best) {
        const parsed = extractComponents(best.address_components);
        const city = (parsed.city || '').slice(0, 80);
        const state = normalizeIndianStateName(parsed.state).slice(0, 80);
        const area = (parsed.area || '').slice(0, 100);
        if (city && state) {
          const result: PincodeLookupResult = {
            found: true,
            pincode: pin,
            city,
            district: city,
            state,
            area,
            areas: area ? [area] : [],
            source: 'google_geocoding',
          };
          writePincodeCache(pin, result);
          return result;
        }
      }
    } catch {
      // Fall through to Nominatim
    }
  }

  // 3. Fallback: OpenStreetMap Nominatim postalcode search
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=in&addressdetails=1&postalcode=${encodeURIComponent(
      pin,
    )}`;
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'VyaparBazaar-CommerceOS/1.0',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5500),
    });
    if (resp.ok) {
      const list = (await resp.json().catch(() => [])) as Array<{
        address?: Record<string, string>;
      }>;
      const addr = list[0]?.address;
      if (addr) {
        const district = (addr.state_district || addr.county || '').slice(0, 80);
        const city = (
          addr.city ||
          addr.town ||
          addr.village ||
          addr.municipality ||
          district ||
          ''
        ).slice(0, 80);
        const state = normalizeIndianStateName(addr.state).slice(0, 80);
        const area = (addr.suburb || addr.neighbourhood || addr.road || '').slice(0, 100);
        if (city && state) {
          const result: PincodeLookupResult = {
            found: true,
            pincode: pin,
            city,
            district: district || city,
            state,
            area,
            areas: area ? [area] : [],
            source: 'nominatim',
          };
          writePincodeCache(pin, result);
          return result;
        }
      }
    }
  } catch {
    // Return null below
  }

  return null;
}

