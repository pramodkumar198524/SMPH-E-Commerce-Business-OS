export interface WeatherAlertSummary {
  alertId: string;
  alertTitle: string;
  eventType: string;
  severity: string;
  description?: string;
  instruction?: string;
  dataSource: {
    name: string;
    authorityUri: string;
  };
}

export interface RouteWeatherReport {
  provider: 'google_weather' | 'open_meteo';
  conditionType: string;
  conditionText: string;
  iconUri: string | null;
  isDaytime: boolean;
  temperatureC: number | null;
  feelsLikeC: number | null;
  humidity: number | null;
  windKmh: number | null;
  gustKmh: number | null;
  precipProbabilityPercent: number;
  precipType: string;
  precipMm: number;
  thunderstormProbability: number;
  hasPrecipitationWarning: boolean;
  precipitationRisk: 'none' | 'moderate' | 'severe';
  warningTitle: string;
  warningMessage: string;
  alerts: WeatherAlertSummary[];
  fetchedAt: string;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const weatherCache = new Map<string, { expiresAt: number; data: RouteWeatherReport }>();

const PRECIPITATION_TYPES = new Set([
  'LIGHT_RAIN',
  'RAIN',
  'HEAVY_RAIN',
  'RAIN_SHOWERS',
  'LIGHT_RAIN_SHOWERS',
  'HEAVY_RAIN_SHOWERS',
  'SCATTERED_SHOWERS',
  'CHANCE_OF_SHOWERS',
  'THUNDERSTORM',
  'THUNDERSHOWER',
  'LIGHT_TO_MODERATE_RAIN',
  'MODERATE_TO_HEAVY_RAIN',
  'DRIZZLE',
  'LIGHT_SNOW',
  'SNOW',
  'HEAVY_SNOW',
  'SNOW_SHOWERS',
  'SLEET',
  'HAIL',
  'RAIN_AND_SNOW',
  'FREEZING_RAIN',
]);

function isPrecipCondition(conditionType: string, conditionText: string): boolean {
  const upperType = conditionType.toUpperCase();
  if (PRECIPITATION_TYPES.has(upperType)) return true;
  const lower = `${upperType} ${conditionText}`.toLowerCase();
  return (
    lower.includes('rain') ||
    lower.includes('drizzle') ||
    lower.includes('shower') ||
    lower.includes('thunder') ||
    lower.includes('storm') ||
    lower.includes('snow') ||
    lower.includes('sleet') ||
    lower.includes('hail')
  );
}

function buildPrecipitationAdvisory(params: {
  conditionType: string;
  conditionText: string;
  precipProbabilityPercent: number;
  precipMm: number;
  thunderstormProbability: number;
  windKmh: number | null;
  alerts: WeatherAlertSummary[];
}): {
  hasPrecipitationWarning: boolean;
  precipitationRisk: 'none' | 'moderate' | 'severe';
  warningTitle: string;
  warningMessage: string;
} {
  const {
    conditionType,
    conditionText,
    precipProbabilityPercent,
    precipMm,
    thunderstormProbability,
    windKmh,
    alerts,
  } = params;

  const hasAlert = alerts.length > 0;
  const severeAlert = alerts.some(
    (a) => a.severity === 'EXTREME' || a.severity === 'SEVERE',
  );
  const precipCond = isPrecipCondition(conditionType, conditionText);
  const hasPrecipitationWarning =
    hasAlert ||
    precipCond ||
    precipProbabilityPercent >= 25 ||
    precipMm > 0 ||
    thunderstormProbability >= 20;

  if (!hasPrecipitationWarning) {
    return {
      hasPrecipitationWarning: false,
      precipitationRisk: 'none',
      warningTitle: 'Clear Route Conditions',
      warningMessage: `No live precipitation along route (${precipProbabilityPercent}% rain chance).`,
    };
  }

  const isSevere =
    severeAlert ||
    thunderstormProbability >= 45 ||
    precipMm >= 4 ||
    precipProbabilityPercent >= 70 ||
    conditionType.toUpperCase().includes('HEAVY') ||
    conditionType.toUpperCase().includes('THUNDER') ||
    conditionType.toUpperCase().includes('HAIL');

  const windNote = windKmh !== null && windKmh >= 25 ? ` Gusty winds (${Math.round(windKmh)} km/h).` : '';
  const leadAlert = alerts[0];
  const warningTitle = leadAlert
    ? leadAlert.alertTitle
    : isSevere
      ? `Severe Weather & Precipitation Warning (${conditionText})`
      : `Live Precipitation Warning (${conditionText})`;

  const warningMessage = leadAlert?.instruction
    ? leadAlert.instruction
    : isSevere
      ? `High precipitation risk (${precipProbabilityPercent}% chance, ${precipMm.toFixed(1)} mm). Use waterproof parcel cover and allow extra braking distance.${windNote}`
      : `Wet road / light precipitation expected (${precipProbabilityPercent}% chance, ${precipMm.toFixed(1)} mm). Keep waterproof cover ready and expect slight ETA variance.${windNote}`;

  return {
    hasPrecipitationWarning: true,
    precipitationRisk: isSevere ? 'severe' : 'moderate',
    warningTitle,
    warningMessage,
  };
}

function mapWmoCode(code: number): { type: string; text: string } {
  if (code === 0) return { type: 'CLEAR', text: 'Clear Sky' };
  if (code === 1) return { type: 'MOSTLY_CLEAR', text: 'Mostly Clear' };
  if (code === 2) return { type: 'PARTLY_CLOUDY', text: 'Partly Cloudy' };
  if (code === 3) return { type: 'CLOUDY', text: 'Overcast' };
  if (code === 45 || code === 48) return { type: 'FOG', text: 'Foggy' };
  if (code >= 51 && code <= 57) return { type: 'DRIZZLE', text: 'Drizzle' };
  if (code >= 61 && code <= 65) {
    return code === 65
      ? { type: 'HEAVY_RAIN', text: 'Heavy Rain' }
      : { type: 'RAIN', text: code === 61 ? 'Light Rain' : 'Moderate Rain' };
  }
  if (code === 66 || code === 67) return { type: 'FREEZING_RAIN', text: 'Freezing Rain' };
  if (code >= 71 && code <= 77) return { type: 'SNOW', text: 'Snowfall' };
  if (code >= 80 && code <= 82) {
    return code === 82
      ? { type: 'HEAVY_RAIN_SHOWERS', text: 'Heavy Showers' }
      : { type: 'RAIN_SHOWERS', text: 'Rain Showers' };
  }
  if (code === 85 || code === 86) return { type: 'SNOW_SHOWERS', text: 'Snow Showers' };
  if (code >= 95) return { type: 'THUNDERSTORM', text: 'Thunderstorm' };
  return { type: 'PARTLY_CLOUDY', text: 'Cloudy' };
}

async function fetchGoogleWeather(
  lat: number,
  lng: number,
  apiKey: string,
): Promise<RouteWeatherReport> {
  const headers = {
    'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
  };

  const currentUrl = new URL('https://weather.googleapis.com/v1/currentConditions:lookup');
  currentUrl.searchParams.set('key', apiKey);
  currentUrl.searchParams.set('location.latitude', String(lat));
  currentUrl.searchParams.set('location.longitude', String(lng));
  currentUrl.searchParams.set('unitsSystem', 'METRIC');

  const alertsUrl = new URL('https://weather.googleapis.com/v1/publicAlerts:lookup');
  alertsUrl.searchParams.set('key', apiKey);
  alertsUrl.searchParams.set('location.latitude', String(lat));
  alertsUrl.searchParams.set('location.longitude', String(lng));
  alertsUrl.searchParams.set('languageCode', 'en');

  const [currentRes, alertsRes] = await Promise.all([
    fetch(currentUrl.toString(), { method: 'GET', headers, signal: AbortSignal.timeout(6000) }),
    fetch(alertsUrl.toString(), { method: 'GET', headers, signal: AbortSignal.timeout(6000) }).catch(
      () => null,
    ),
  ]);

  if (currentRes.status === 429) {
    const err = new Error('Google Maps Weather API quota exceeded (429 RESOURCE_EXHAUSTED).');
    (err as Error & { statusCode?: number }).statusCode = 429;
    throw err;
  }

  if (!currentRes.ok) {
    const err = new Error(`Google Weather API returned ${currentRes.status}`);
    (err as Error & { statusCode?: number }).statusCode = currentRes.status;
    throw err;
  }

  const currentData = (await currentRes.json()) as {
    isDaytime?: boolean;
    weatherCondition?: {
      type?: string;
      iconBaseUri?: string;
      description?: { text?: string };
    };
    temperature?: { degrees?: number };
    feelsLikeTemperature?: { degrees?: number };
    relativeHumidity?: number;
    precipitation?: {
      probability?: { percent?: number; type?: string };
      qpf?: { quantity?: number };
    };
    thunderstormProbability?: number;
    wind?: {
      speed?: { value?: number };
      gust?: { value?: number };
    };
  };

  let alerts: WeatherAlertSummary[] = [];
  if (alertsRes && alertsRes.ok) {
    const alertsPayload = (await alertsRes.json()) as {
      weatherAlerts?: Array<{
        alertId?: string;
        alertTitle?: { text?: string };
        eventType?: string;
        severity?: string;
        description?: string;
        instruction?: string[];
        dataSource?: { name?: string; authorityUri?: string };
      }>;
    };
    if (Array.isArray(alertsPayload.weatherAlerts)) {
      alerts = alertsPayload.weatherAlerts
        .filter((a) => a.dataSource?.name && a.dataSource?.authorityUri)
        .slice(0, 3)
        .map((a) => ({
          alertId: a.alertId || `${a.eventType || 'ALERT'}`,
          alertTitle: a.alertTitle?.text || 'Active Weather Alert',
          eventType: a.eventType || 'WEATHER_ALERT',
          severity: a.severity || 'MODERATE',
          description: a.description,
          instruction: Array.isArray(a.instruction) ? a.instruction[0] : undefined,
          dataSource: {
            name: a.dataSource!.name!,
            authorityUri: a.dataSource!.authorityUri!,
          },
        }));
    }
  }

  const conditionType = currentData.weatherCondition?.type || 'CLEAR';
  const conditionText = currentData.weatherCondition?.description?.text || 'Clear';
  const iconUri = currentData.weatherCondition?.iconBaseUri
    ? `${currentData.weatherCondition.iconBaseUri}.svg`
    : null;
  const precipProbabilityPercent = Math.round(
    currentData.precipitation?.probability?.percent ?? 0,
  );
  const precipMm = Number(currentData.precipitation?.qpf?.quantity ?? 0);
  const thunderstormProbability = Math.round(currentData.thunderstormProbability ?? 0);
  const windKmh =
    typeof currentData.wind?.speed?.value === 'number'
      ? Math.round(currentData.wind.speed.value)
      : null;
  const gustKmh =
    typeof currentData.wind?.gust?.value === 'number'
      ? Math.round(currentData.wind.gust.value)
      : null;

  const advisory = buildPrecipitationAdvisory({
    conditionType,
    conditionText,
    precipProbabilityPercent,
    precipMm,
    thunderstormProbability,
    windKmh,
    alerts,
  });

  return {
    provider: 'google_weather',
    conditionType,
    conditionText,
    iconUri,
    isDaytime: currentData.isDaytime ?? true,
    temperatureC:
      typeof currentData.temperature?.degrees === 'number'
        ? Math.round(currentData.temperature.degrees)
        : null,
    feelsLikeC:
      typeof currentData.feelsLikeTemperature?.degrees === 'number'
        ? Math.round(currentData.feelsLikeTemperature.degrees)
        : null,
    humidity:
      typeof currentData.relativeHumidity === 'number'
        ? Math.round(currentData.relativeHumidity)
        : null,
    windKmh,
    gustKmh,
    precipProbabilityPercent,
    precipType: currentData.precipitation?.probability?.type || 'RAIN',
    precipMm,
    thunderstormProbability,
    alerts,
    fetchedAt: new Date().toISOString(),
    ...advisory,
  };
}

async function fetchOpenMeteoWeather(lat: number, lng: number): Promise<RouteWeatherReport> {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', String(lat));
  url.searchParams.set('longitude', String(lng));
  url.searchParams.set(
    'current',
    'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,rain,showers,snowfall,weather_code,wind_speed_10m,wind_gusts_10m',
  );
  url.searchParams.set('hourly', 'precipitation_probability');
  url.searchParams.set('forecast_hours', '2');
  url.searchParams.set('timezone', 'auto');

  const res = await fetch(url.toString(), { signal: AbortSignal.timeout(6000) });
  if (!res.ok) {
    throw new Error(`Weather lookup failed (${res.status}).`);
  }

  const data = (await res.json()) as {
    current?: {
      temperature_2m?: number;
      apparent_temperature?: number;
      relative_humidity_2m?: number;
      is_day?: number;
      precipitation?: number;
      weather_code?: number;
      wind_speed_10m?: number;
      wind_gusts_10m?: number;
    };
    hourly?: {
      precipitation_probability?: number[];
    };
  };

  const cur = data.current || {};
  const wmo = mapWmoCode(Number(cur.weather_code ?? 0));
  const precipProbabilityPercent = Math.round(
    data.hourly?.precipitation_probability?.[0] ?? (Number(cur.precipitation ?? 0) > 0 ? 80 : 0),
  );
  const precipMm = Number(cur.precipitation ?? 0);
  const thunderstormProbability = wmo.type === 'THUNDERSTORM' ? 75 : 0;
  const windKmh =
    typeof cur.wind_speed_10m === 'number' ? Math.round(cur.wind_speed_10m) : null;
  const gustKmh =
    typeof cur.wind_gusts_10m === 'number' ? Math.round(cur.wind_gusts_10m) : null;

  const advisory = buildPrecipitationAdvisory({
    conditionType: wmo.type,
    conditionText: wmo.text,
    precipProbabilityPercent,
    precipMm,
    thunderstormProbability,
    windKmh,
    alerts: [],
  });

  return {
    provider: 'open_meteo',
    conditionType: wmo.type,
    conditionText: wmo.text,
    iconUri: null,
    isDaytime: cur.is_day !== 0,
    temperatureC: typeof cur.temperature_2m === 'number' ? Math.round(cur.temperature_2m) : null,
    feelsLikeC:
      typeof cur.apparent_temperature === 'number' ? Math.round(cur.apparent_temperature) : null,
    humidity:
      typeof cur.relative_humidity_2m === 'number' ? Math.round(cur.relative_humidity_2m) : null,
    windKmh,
    gustKmh,
    precipProbabilityPercent,
    precipType: wmo.type.includes('SNOW') ? 'SNOW' : 'RAIN',
    precipMm,
    thunderstormProbability,
    alerts: [],
    fetchedAt: new Date().toISOString(),
    ...advisory,
  };
}

export async function fetchRouteWeather(lat: number, lng: number): Promise<RouteWeatherReport> {
  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const mapsApiKey = (
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    ''
  ).trim();

  let report: RouteWeatherReport;
  if (mapsApiKey) {
    try {
      report = await fetchGoogleWeather(lat, lng, mapsApiKey);
    } catch (err: unknown) {
      const statusCode = (err as Error & { statusCode?: number }).statusCode;
      if (statusCode === 429) {
        throw err;
      }
      // Fall back to Open-Meteo if Weather API SKU is not activated on the key (403/400/404)
      report = await fetchOpenMeteoWeather(lat, lng);
    }
  } else {
    report = await fetchOpenMeteoWeather(lat, lng);
  }

  if (weatherCache.size >= 200) {
    const firstKey = weatherCache.keys().next().value;
    if (firstKey) weatherCache.delete(firstKey);
  }
  weatherCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: report });
  return report;
}
