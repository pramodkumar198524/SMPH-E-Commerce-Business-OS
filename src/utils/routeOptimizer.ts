import type { Order } from '../types/commerce';
import { calcDistanceMeters, isValidLatLng } from './locationHelpers';

export interface RouteStopResult {
  order: Order;
  stopNumber: number;
  hasGps: boolean;
  lat?: number;
  lng?: number;
  legDistanceKm: number;
  cumulativeDistanceKm: number;
  etaMinutesFromPrev: number;
  dropLabel: string;
}

export interface MultiStopRouteOptimization {
  stops: RouteStopResult[];
  baselineKm: number;
  optimizedKm: number;
  savedKm: number;
  savedMinutes: number;
  totalMinutes: number;
  gpsStopsCount: number;
  nonGpsStopsCount: number;
  googleMapsUrl: string;
  usedOriginCoords: { lat: number; lng: number } | null;
}

const ROAD_DETOUR_FACTOR = 1.28;
const AVG_RIDER_SPEED_KMH = 24;

function getOrderDropCoords(order: Order): { lat: number; lng: number } | null {
  if (
    order.status !== 'delivered' &&
    order.status !== 'cancelled' &&
    isValidLatLng(order.customerLiveLat, order.customerLiveLng)
  ) {
    return { lat: order.customerLiveLat!, lng: order.customerLiveLng! };
  }
  if (isValidLatLng(order.dropLat, order.dropLng)) {
    return { lat: order.dropLat!, lng: order.dropLng! };
  }
  return null;
}

function getDropLabel(order: Order): string {
  return (
    order.dropFormattedAddress?.trim() ||
    [order.address, order.area, order.city, order.state, order.pincode].filter(Boolean).join(', ')
  );
}

function distKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  return (calcDistanceMeters(a, b) / 1000) * ROAD_DETOUR_FACTOR;
}

function totalPathKm(
  origin: { lat: number; lng: number },
  points: { lat: number; lng: number }[],
): number {
  if (points.length === 0) return 0;
  let total = distKm(origin, points[0]);
  for (let i = 1; i < points.length; i += 1) {
    total += distKm(points[i - 1], points[i]);
  }
  return total;
}

/**
 * Nearest-neighbor + 2-opt open-path TSP optimizer starting from rider/store origin.
 */
function solveOpenPathTsp<T extends { coords: { lat: number; lng: number } }>(
  origin: { lat: number; lng: number },
  items: T[],
): T[] {
  if (items.length <= 1) return [...items];

  // Step 1: Greedy nearest-neighbor initial tour
  const remaining = [...items];
  const tour: T[] = [];
  let cursor = origin;
  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < remaining.length; i += 1) {
      const d = distKm(cursor, remaining[i].coords);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    const [picked] = remaining.splice(bestIdx, 1);
    tour.push(picked);
    cursor = picked.coords;
  }

  // Step 2: 2-opt local refinement for open path (fixed origin, variable end)
  const n = tour.length;
  if (n >= 3) {
    let improved = true;
    let passes = 0;
    while (improved && passes < 40) {
      improved = false;
      passes += 1;
      for (let i = 0; i < n - 1; i += 1) {
        for (let k = i + 1; k < n; k += 1) {
          const prevPoint = i === 0 ? origin : tour[i - 1].coords;
          const a = tour[i].coords;
          const b = tour[k].coords;
          const nextPoint = k + 1 < n ? tour[k + 1].coords : null;

          const currentCost =
            distKm(prevPoint, a) + (nextPoint ? distKm(b, nextPoint) : 0);
          const swappedCost =
            distKm(prevPoint, b) + (nextPoint ? distKm(a, nextPoint) : 0);

          if (swappedCost + 0.001 < currentCost) {
            const reversed = tour.slice(i, k + 1).reverse();
            tour.splice(i, k - i + 1, ...reversed);
            improved = true;
          }
        }
      }
    }
  }

  return tour;
}

export function buildMultiStopGoogleMapsUrl(params: {
  origin: { lat: number; lng: number } | null;
  originAddress?: string;
  stops: RouteStopResult[];
}): string {
  const { origin, originAddress, stops } = params;
  if (stops.length === 0) return '';

  const formatStop = (s: RouteStopResult) =>
    s.hasGps && s.lat != null && s.lng != null ? `${s.lat},${s.lng}` : s.dropLabel;

  const destinationStop = stops[stops.length - 1];
  const waypointStops = stops.slice(0, Math.min(stops.length - 1, 9));

  const qs = new URLSearchParams();
  qs.set('api', '1');
  if (origin && isValidLatLng(origin.lat, origin.lng)) {
    qs.set('origin', `${origin.lat},${origin.lng}`);
  } else if (originAddress?.trim()) {
    qs.set('origin', originAddress.trim());
  }
  qs.set('destination', formatStop(destinationStop));
  if (waypointStops.length > 0) {
    qs.set('waypoints', waypointStops.map(formatStop).filter(Boolean).join('|'));
  }
  qs.set('travelmode', 'driving');
  return `https://www.google.com/maps/dir/?${qs.toString()}`;
}

export function optimizeDeliveryStops(params: {
  orders: Order[];
  originCoords: { lat: number; lng: number } | null;
  originAddress?: string;
}): MultiStopRouteOptimization {
  const { orders, originCoords, originAddress } = params;
  const active = orders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled');

  // Determine best origin coordinates
  let resolvedOrigin: { lat: number; lng: number } | null =
    originCoords && isValidLatLng(originCoords.lat, originCoords.lng) ? originCoords : null;
  if (!resolvedOrigin) {
    for (const o of active) {
      if (isValidLatLng(o.pickupLat, o.pickupLng)) {
        resolvedOrigin = { lat: o.pickupLat!, lng: o.pickupLng! };
        break;
      }
    }
  }

  const withGps: { order: Order; coords: { lat: number; lng: number } }[] = [];
  const withoutGps: Order[] = [];

  for (const o of active) {
    const c = getOrderDropCoords(o);
    if (c) withGps.push({ order: o, coords: c });
    else withoutGps.push(o);
  }

  // Fallback sort for non-GPS orders by pincode/area so nearby neighborhoods stay grouped
  withoutGps.sort((a, b) => {
    const pinCmp = (a.pincode || '').localeCompare(b.pincode || '');
    if (pinCmp !== 0) return pinCmp;
    return (a.area || a.city || '').localeCompare(b.area || b.city || '');
  });

  const anchor = resolvedOrigin || withGps[0]?.coords || null;
  const baselineKm =
    anchor && withGps.length > 0
      ? totalPathKm(
          anchor,
          withGps.map((x) => x.coords),
        )
      : 0;

  const optimizedGps = anchor ? solveOpenPathTsp(anchor, withGps) : withGps;

  const stops: RouteStopResult[] = [];
  let cursor = anchor;
  let cumulative = 0;

  for (const entry of optimizedGps) {
    const leg = cursor ? distKm(cursor, entry.coords) : 0;
    cumulative += leg;
    stops.push({
      order: entry.order,
      stopNumber: stops.length + 1,
      hasGps: true,
      lat: entry.coords.lat,
      lng: entry.coords.lng,
      legDistanceKm: Number(leg.toFixed(1)),
      cumulativeDistanceKm: Number(cumulative.toFixed(1)),
      etaMinutesFromPrev: Math.max(2, Math.round((leg / AVG_RIDER_SPEED_KMH) * 60) + 2),
      dropLabel: getDropLabel(entry.order),
    });
    cursor = entry.coords;
  }

  for (const order of withoutGps) {
    stops.push({
      order,
      stopNumber: stops.length + 1,
      hasGps: false,
      legDistanceKm: 0,
      cumulativeDistanceKm: Number(cumulative.toFixed(1)),
      etaMinutesFromPrev: 0,
      dropLabel: getDropLabel(order),
    });
  }

  const optimizedKm = Number(cumulative.toFixed(1));
  const roundedBaseline = Number(baselineKm.toFixed(1));
  const savedKm = Math.max(0, Number((roundedBaseline - optimizedKm).toFixed(1)));
  const totalMinutes =
    stops.filter((s) => s.hasGps).reduce((sum, s) => sum + s.etaMinutesFromPrev, 0) +
    withoutGps.length * 8;
  const savedMinutes =
    savedKm > 0 ? Math.max(1, Math.round((savedKm / AVG_RIDER_SPEED_KMH) * 60)) : 0;

  return {
    stops,
    baselineKm: roundedBaseline,
    optimizedKm,
    savedKm,
    savedMinutes,
    totalMinutes,
    gpsStopsCount: withGps.length,
    nonGpsStopsCount: withoutGps.length,
    googleMapsUrl: buildMultiStopGoogleMapsUrl({
      origin: resolvedOrigin,
      originAddress,
      stops,
    }),
    usedOriginCoords: resolvedOrigin,
  };
}
