import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  BatteryCharging,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  BatteryWarning,
  BellRing,
  Bike,
  Camera,
  CheckCircle2,
  Cloud,
  CloudDrizzle,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Compass,
  Crosshair,
  Download,
  Drone,
  Droplets,
  ExternalLink,
  FileText,
  Gauge,
  Globe,
  History,
  LocateFixed,
  MapPin,
  MessageCircle,
  MessageSquare,
  Navigation,
  Pause,
  PenLine,
  Phone,
  Play,
  PlugZap,
  Plus,
  QrCode,
  Radio,
  RotateCcw,
  Route,
  Send,
  Share2,
  SlidersHorizontal,
  Star,
  Store,
  Sun,
  Truck,
  Volume2,
  VolumeX,
  WifiOff,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import {
  DeliveryBoy,
  DeliveryGpsMarkerIcon,
  Order,
  OrderAutoAlertConfig,
  OrderStatus,
  RiderOrderAcceptPopupConfig,
  ServiceBooking,
} from '../types/commerce';
import {
  ServiceBookingUpdateExtra,
  TechnicianServiceJobsSection,
} from './TechnicianServiceJobsSection';
import { RiderEarningsBatchPodCard } from './RiderEarningsBatchPodCard';
import { auth } from '../firebase';
import { buildWhatsAppLink, formatINR } from '../utils/commerceHelpers';
import {
  type MultiStopRouteOptimization,
  optimizeDeliveryStops,
  type RouteStopResult,
} from '../utils/routeOptimizer';
import {
  buildDeliveryReceiptSmsLink,
  buildDeliveryReceiptWhatsAppLink,
  collectRegisteredReceiptRecipients,
  formatDeliveryReceiptMessage,
  sendDeliveryReceiptSmsAuto,
  type ReceiptRecipient,
} from '../utils/deliveryReceiptAlerts';
import {
  buildGeofenceSmsLink,
  buildGeofenceWhatsAppLink,
  computeGeofenceDistanceMeters,
  formatDistanceCompact,
  formatGeofenceAlertMessage,
  GEOFENCE_ALERT_RADIUS_METERS,
  isWithinGeofenceRadius,
} from '../utils/geofenceAlerts';
import { triggerOutForDeliveryWhatsAppTemplate } from '../utils/whatsappCloudAlerts';
import type { OrderSoundConfig } from '../utils/orderSoundConfig';
import {
  getActiveRiders,
  isActiveRider,
  isOrderOpenForRiderAccept,
  markOrderRejectedLocally,
  normalizeRiderAcceptPopupConfig,
  readLocallyRejectedOrderKeys,
  stopRiderPopupRingtone,
} from '../utils/riderAcceptPopup';
import { RiderOrderAcceptPopup } from './RiderOrderAcceptPopup';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPinUrl,
  calcDistanceMeters,
  isValidLatLng,
} from '../utils/locationHelpers';
import { DeliveryAppDownloadModal } from './DeliveryAppDownloadModal';
import {
  ExternalDeliveryOrderInput,
  ExternalWebsiteDeliveryModal,
} from './ExternalWebsiteDeliveryModal';
import { PodProofPayload, PodSignatureModal } from './PodSignatureModal';
import {
  ParsedScanResult,
  QrBarcodeScannerModal,
  ScannerMode,
} from './QrBarcodeScannerModal';
import { RiderBatteryHistoryModal } from './RiderBatteryHistoryModal';

const GOOGLE_MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

const RATING_LABELS: Record<number, string> = {
  1: 'Needs Attention',
  2: 'Below Average',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

const QUICK_FEEDBACK_PRESETS = [
  'On-time delivery',
  'Polite rider',
  'Safe packaging',
  'Smooth COD handover',
];

interface DeliveryBoyAppProps {
  deliveryBoys: DeliveryBoy[];
  orders: Order[];
  isAdmin: boolean;
  storeName?: string;
  storeHubAddress?: string;
  merchantWhatsapp?: string;
  activeCouriers?: string[];
  defaultCustomerName?: string;
  defaultCustomerPhone?: string;
  gpsMarkerIcon?: DeliveryGpsMarkerIcon;
  onChangeGpsMarkerIcon?: (icon: DeliveryGpsMarkerIcon) => Promise<void> | void;
  onAddDeliveryBoy: (payload: {
    name: string;
    phone: string;
    vehicleNo: string;
    zone: string;
  }) => Promise<void>;
  onUpdateBoyStatus: (boy: DeliveryBoy, status: DeliveryBoy['status']) => Promise<void>;
  onProgressOrderDelivery: (
    order: Order,
    nextStatus: OrderStatus,
    collectCod: boolean,
    note?: string,
  ) => Promise<void>;
  onSaveDeliveryFeedback: (
    order: Order,
    rating: number,
    feedback: string,
  ) => Promise<void>;
  onCreateExternalDeliveryOrder?: (
    payload: ExternalDeliveryOrderInput,
  ) => Promise<Order | null>;
  onSyncRiderLiveLocation?: (
    order: Order,
    pos: { lat: number; lng: number },
  ) => Promise<void> | void;
  onTriggerRiderArrival?: (
    order: Order,
    pos?: { lat: number; lng: number } | null,
  ) => Promise<void> | void;
  onTriggerGeofenceAlert?: (
    order: Order,
    distanceMeters: number,
    pos?: { lat: number; lng: number } | null,
  ) => Promise<void> | void;
  onSavePodSignature?: (order: Order, payload: PodProofPayload) => Promise<void>;
  riderOrderAcceptConfig?: RiderOrderAcceptPopupConfig;
  orderSoundConfig?: OrderSoundConfig;
  orderAutoAlertConfig?: OrderAutoAlertConfig;
  onAcceptOrderBroadcast?: (order: Order, rider: DeliveryBoy) => Promise<void>;
  onRejectOrderBroadcast?: (order: Order, rider: DeliveryBoy | null) => Promise<void>;
  serviceBookings?: ServiceBooking[];
  canManageServices?: boolean;
  storeLat?: number;
  storeLng?: number;
  onUpdateServiceBooking?: (
    booking: ServiceBooking,
    status: ServiceBooking['status'],
    assignedTech?: string,
    extra?: ServiceBookingUpdateExtra,
  ) => Promise<void>;
}

const GPS_MARKER_STORAGE_KEY = 'vb_delivery_gps_marker_icon';
const RIDER_OFFLINE_QUEUE_KEY = 'vb_rider_offline_queue_v1';

type QueuedRiderAction =
  | {
      id: string;
      kind: 'progress';
      orderId: string;
      orderSnapshot: Order;
      nextStatus: OrderStatus;
      collectCod: boolean;
      note?: string;
      createdAtIso: string;
    }
  | {
      id: string;
      kind: 'pod';
      orderId: string;
      orderSnapshot: Order;
      payload: PodProofPayload;
      createdAtIso: string;
    };

function isValidGpsMarkerIcon(val: unknown): val is DeliveryGpsMarkerIcon {
  return val === 'bike' || val === 'scooter' || val === 'drone';
}

function ScooterIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="5.5" cy="17" r="2.5" />
      <circle cx="18.5" cy="17" r="2.5" />
      <path d="M5 11.5h4" />
      <path d="M4 13.5h4.5a2 2 0 0 1 1.8 1.1L11.5 17h4l1-5.5" />
      <path d="M13 6h2.5l2.5 9" />
    </svg>
  );
}

const GPS_MARKER_OPTIONS: {
  id: DeliveryGpsMarkerIcon;
  label: string;
  badgeText: string;
  modeNote: string;
}[] = [
  {
    id: 'bike',
    label: 'Bike',
    badgeText: 'Delivery Bike',
    modeNote: 'All-road express fleet',
  },
  {
    id: 'scooter',
    label: 'Scooter',
    badgeText: 'City Scooter / EV',
    modeNote: 'Urban hyperlocal drop',
  },
  {
    id: 'drone',
    label: 'Drone',
    badgeText: 'Delivery Drone',
    modeNote: 'Aerial rapid dispatch',
  },
];

function renderGpsVehicleIcon(icon: DeliveryGpsMarkerIcon, className = 'w-4 h-4') {
  if (icon === 'scooter') return <ScooterIcon className={className} />;
  if (icon === 'drone') return <Drone className={className} />;
  return <Bike className={className} />;
}

interface WeatherAlertItem {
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

interface RouteWeatherData {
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
  alerts: WeatherAlertItem[];
  fetchedAt: string;
}

function renderWeatherBadgeIcon(weather: RouteWeatherData, className = 'w-3.5 h-3.5') {
  const upper = weather.conditionType.toUpperCase();
  if (upper.includes('THUNDER') || upper.includes('STORM')) {
    return <CloudLightning className={className} />;
  }
  if (upper.includes('SNOW') || upper.includes('SLEET') || upper.includes('HAIL')) {
    return <CloudSnow className={className} />;
  }
  if (upper.includes('DRIZZLE')) {
    return <CloudDrizzle className={className} />;
  }
  if (upper.includes('RAIN') || upper.includes('SHOWER')) {
    return <CloudRain className={className} />;
  }
  if (upper.includes('PARTLY')) {
    return <CloudSun className={className} />;
  }
  if (upper.includes('CLOUD') || upper.includes('FOG')) {
    return <Cloud className={className} />;
  }
  if (upper.includes('WIND')) {
    return <Wind className={className} />;
  }
  return <Sun className={className} />;
}

interface ComputedRouteData {
  path: google.maps.LatLngLiteral[];
  cumulativeMeters: number[];
  distanceMeters: number;
  durationMillis: number;
}

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

function haversineMeters(a: google.maps.LatLngLiteral, b: google.maps.LatLngLiteral): number {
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

function computeBearingDeg(a: google.maps.LatLngLiteral, b: google.maps.LatLngLiteral): number {
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function compassDirection(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

function toLatLngLiteral(
  pt: google.maps.LatLng | google.maps.LatLngLiteral,
): google.maps.LatLngLiteral {
  if (typeof (pt as google.maps.LatLng).lat === 'function') {
    const ll = pt as google.maps.LatLng;
    return { lat: ll.lat(), lng: ll.lng() };
  }
  const lit = pt as google.maps.LatLngLiteral;
  return { lat: Number(lit.lat), lng: Number(lit.lng) };
}

function interpolateAlongPath(
  route: ComputedRouteData,
  progress: number,
): { position: google.maps.LatLngLiteral; heading: number } {
  const clamped = Math.max(0, Math.min(1, progress));
  const { path, cumulativeMeters } = route;
  if (path.length === 0) {
    return { position: { lat: 0, lng: 0 }, heading: 0 };
  }
  if (path.length === 1 || clamped <= 0) {
    const heading = path.length > 1 ? computeBearingDeg(path[0], path[1]) : 0;
    return { position: path[0], heading };
  }
  const totalDist = cumulativeMeters[cumulativeMeters.length - 1] || 1;
  if (clamped >= 1) {
    const heading = computeBearingDeg(path[path.length - 2], path[path.length - 1]);
    return { position: path[path.length - 1], heading };
  }

  const targetDist = clamped * totalDist;
  let segIdx = 0;
  for (let i = 1; i < cumulativeMeters.length; i++) {
    if (cumulativeMeters[i] >= targetDist) {
      segIdx = i - 1;
      break;
    }
  }
  const segStart = cumulativeMeters[segIdx];
  const segEnd = cumulativeMeters[segIdx + 1] ?? totalDist;
  const segLen = Math.max(segEnd - segStart, 0.0001);
  const t = Math.max(0, Math.min(1, (targetDist - segStart) / segLen));
  const p1 = path[segIdx];
  const p2 = path[segIdx + 1] ?? p1;
  return {
    position: {
      lat: p1.lat + (p2.lat - p1.lat) * t,
      lng: p1.lng + (p2.lng - p1.lng) * t,
    },
    heading: computeBearingDeg(p1, p2),
  };
}

function isQuotaError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null
        ? JSON.stringify(err)
        : String(err);
  const upper = msg.toUpperCase();
  return (
    upper.includes('429') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('OVER_QUERY_LIMIT') ||
    upper.includes('OVERQUOTAMAPERROR') ||
    upper.includes('QUOTA')
  );
}

let sharedBatteryAudioCtx: AudioContext | null = null;

function getOrUnlockBatteryAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedBatteryAudioCtx) {
    sharedBatteryAudioCtx = new AudioCtx();
  }
  if (sharedBatteryAudioCtx.state === 'suspended') {
    void sharedBatteryAudioCtx.resume().catch(() => {});
  }
  return sharedBatteryAudioCtx;
}

function playLowBatteryChime(): boolean {
  const ctx = getOrUnlockBatteryAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
    return false;
  }

  const now = ctx.currentTime;
  const notes = [
    { freq: 880, offset: 0, duration: 0.14 },
    { freq: 659.25, offset: 0.14, duration: 0.16 },
    { freq: 523.25, offset: 0.3, duration: 0.24 },
  ];

  notes.forEach(({ freq, offset, duration }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + offset);

    gain.gain.setValueAtTime(0.0001, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.14, now + offset + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + duration + 0.02);
  });

  return true;
}

function playHighVoltageSparkSound(): void {
  const ctx = getOrUnlockBatteryAudioContext();
  if (!ctx || ctx.state === 'suspended') return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(1480, now);
  osc.frequency.exponentialRampToValueAtTime(320, now + 0.14);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.1, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.17);
}

type SpeedProfileKey = 'city' | 'expressway';

const SPEED_PROFILES: Record<
  SpeedProfileKey,
  { label: string; speedKmh: number }
> = {
  city: { label: 'City Traffic', speedKmh: 25 },
  expressway: { label: 'Expressway', speedKmh: 60 },
};

function computeSimulatedBatteryPercent(
  markerIcon: DeliveryGpsMarkerIcon,
  progress: number,
  totalKmNum: number,
  chargeBoost: number,
  isHubCharging: boolean,
): number {
  const baseBatteryPct = markerIcon === 'drone' ? 68 : markerIcon === 'scooter' ? 74 : 78;
  const drainFactor = markerIcon === 'drone' ? 3.2 : markerIcon === 'scooter' ? 2.2 : 1.6;
  const tripDrain =
    progress * (markerIcon === 'drone' ? 28 : markerIcon === 'scooter' ? 22 : 18) +
    Math.min(34, totalKmNum * progress * drainFactor);
  return Math.max(
    12,
    Math.min(isHubCharging ? 100 : 98, Math.round(baseBatteryPct - tripDrain + chargeBoost)),
  );
}

function buildLowBatteryWhatsAppMessage(params: {
  storeLabel: string;
  riderName: string;
  riderPhone?: string;
  riderVehicle?: string;
  batteryPercent: number;
  orderNumber?: string;
  position?: { lat: number; lng: number } | null;
  remainingKm?: string | number | null;
  etaMins?: number | null;
}): string {
  const {
    storeLabel,
    riderName,
    riderPhone,
    riderVehicle,
    batteryPercent,
    orderNumber,
    position,
    remainingKm,
    etaMins,
  } = params;
  const coordsText = position
    ? `${position.lat.toFixed(5)}, ${position.lng.toFixed(5)} (https://maps.google.com/?q=${position.lat.toFixed(5)},${position.lng.toFixed(5)})`
    : 'Live GPS acquiring';
  const routeProgressText =
    remainingKm !== undefined && remainingKm !== null
      ? `Remaining: ${typeof remainingKm === 'number' ? remainingKm.toFixed(2) : remainingKm} km · ETA ${
          etaMins === 0 ? 'Arrived' : `${etaMins ?? '—'} mins`
        }`
      : 'En route';
  return [
    `⚠️ LOW BATTERY ALERT (<20%) — ${storeLabel}`,
    `Rider: ${riderName}${riderPhone ? ` (${riderPhone})` : ''}${riderVehicle ? ` · ${riderVehicle}` : ''}`,
    `Battery Level: ${batteryPercent}% remaining`,
    `Active Order: ${orderNumber || 'Active Dispatch'}`,
    `GPS Location: ${coordsText}`,
    routeProgressText,
    'Please arrange backup rider or hub recharge after delivery.',
  ].join('\n');
}

interface LiveRouteSceneProps {
  originAddress: string;
  destinationAddress: string;
  originCoords?: { lat: number; lng: number } | null;
  destinationCoords?: { lat: number; lng: number } | null;
  customerLiveCoords?: { lat: number; lng: number } | null;
  customerLiveUpdatedAt?: string;
  riderName: string;
  riderPhone?: string;
  riderVehicle: string;
  markerIcon: DeliveryGpsMarkerIcon;
  storeLabel: string;
  merchantWhatsapp: string;
  orderNumber?: string;
  destinationLabel: string;
  destinationSubtext: string;
  progress: number;
  isSimulating: boolean;
  isHubCharging: boolean;
  chargeBoost: number;
  chargeSpeedMultiplier: number;
  isSparkBursting: boolean;
  sparkBurstNonce: number;
  soundAlertsEnabled: boolean;
  speedProfile: SpeedProfileKey;
  simSpeed: 1 | 2 | 4;
  followRider: boolean;
  recenterSignal: number;
  lowBatteryWaNotifiedAt: string | null;
  onMarkMerchantNotified: () => void;
  onToggleHubCharging: () => void;
  onChangeChargeSpeed: (multiplier: number) => void;
  onTriggerSparkBurst: () => void;
  onOpenBatteryHistory: () => void;
  onRouteResolved: (data: ComputedRouteData | null, errorMsg: string | null) => void;
  onLoadingChange: (loading: boolean) => void;
}

/**
 * Computes road route via modern Maps JS Routes library (Route.computeRoutes),
 * draws polylines in useRef, and renders animated AdvancedMarker pins.
 */
function LiveRouteScene({
  originAddress,
  destinationAddress,
  originCoords,
  destinationCoords,
  customerLiveCoords,
  customerLiveUpdatedAt,
  riderName,
  riderPhone,
  riderVehicle,
  markerIcon,
  storeLabel,
  merchantWhatsapp,
  orderNumber,
  destinationLabel,
  destinationSubtext,
  progress,
  isSimulating,
  isHubCharging,
  chargeBoost,
  chargeSpeedMultiplier,
  isSparkBursting,
  sparkBurstNonce,
  soundAlertsEnabled,
  speedProfile,
  simSpeed,
  followRider,
  recenterSignal,
  lowBatteryWaNotifiedAt,
  onMarkMerchantNotified,
  onToggleHubCharging,
  onChangeChargeSpeed,
  onTriggerSparkBurst,
  onOpenBatteryHistory,
  onRouteResolved,
  onLoadingChange,
}: LiveRouteSceneProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const viewportRef = useRef<google.maps.LatLngBounds | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const onRouteResolvedRef = useRef(onRouteResolved);
  const onLoadingChangeRef = useRef(onLoadingChange);
  const prevLowBatteryRef = useRef<boolean>(false);
  const pendingLowBatteryChimeRef = useRef<boolean>(false);
  const lastChimeAtRef = useRef<number>(0);

  const [routeData, setRouteData] = useState<ComputedRouteData | null>(null);
  const [activeInfo, setActiveInfo] = useState<'hub' | 'rider' | 'dest' | 'customer_live' | null>('rider');

  const [hubMarkerRef, hubMarker] = useAdvancedMarkerRef();
  const [riderMarkerRef, riderMarker] = useAdvancedMarkerRef();
  const [destMarkerRef, destMarker] = useAdvancedMarkerRef();
  const [custLiveMarkerRef, custLiveMarker] = useAdvancedMarkerRef();

  useEffect(() => {
    onRouteResolvedRef.current = onRouteResolved;
    onLoadingChangeRef.current = onLoadingChange;
  });

  const originLatKey = originCoords && isValidLatLng(originCoords.lat, originCoords.lng) ? originCoords.lat.toFixed(5) : '';
  const originLngKey = originCoords && isValidLatLng(originCoords.lat, originCoords.lng) ? originCoords.lng.toFixed(5) : '';
  const destLatKey = destinationCoords && isValidLatLng(destinationCoords.lat, destinationCoords.lng) ? destinationCoords.lat.toFixed(5) : '';
  const destLngKey = destinationCoords && isValidLatLng(destinationCoords.lat, destinationCoords.lng) ? destinationCoords.lng.toFixed(5) : '';

  // Compute route once per primitive (origin, destination) key (prefers exact pickup/drop coords)
  useEffect(() => {
    const cleanOrigin = originAddress.trim();
    const cleanDest = destinationAddress.trim();
    const hasOriginCoords = Boolean(originLatKey && originLngKey);
    const hasDestCoords = Boolean(destLatKey && destLngKey);
    if ((!cleanOrigin && !hasOriginCoords) || (!cleanDest && !hasDestCoords) || !routesLib || !map) {
      return;
    }

    const originKey = hasOriginCoords ? `${originLatKey},${originLngKey}` : cleanOrigin;
    const destKey = hasDestCoords ? `${destLatKey},${destLngKey}` : cleanDest;
    const requestKey = `${originKey}=>${destKey}:DRIVING`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      onLoadingChangeRef.current(false);
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      // Modern Routes API via Maps JS SDK wrapper (replaces legacy DirectionsService)
      // Doc: https://developers.google.com/maps/documentation/javascript/routes?utm_campaign=gmp_mcp_codeassist_v1_aistudio
      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: hasOriginCoords ? { lat: Number(originLatKey), lng: Number(originLngKey) } : cleanOrigin,
        destination: hasDestCoords ? { lat: Number(destLatKey), lng: Number(destLngKey) } : cleanDest,
        travelMode: 'DRIVING',
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onLoadingChangeRef.current(true);

    activePromise
      .then((response) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingChangeRef.current(false);

        const primaryRoute = response?.routes?.[0];
        if (!primaryRoute || !primaryRoute.path || primaryRoute.path.length < 2) {
          setRouteData(null);
          onRouteResolvedRef.current(null, 'No drivable route found between store hub and destination.');
          return;
        }

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#065f46',
            strokeOpacity: 0.88,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        const pathLiterals = primaryRoute.path.map(toLatLngLiteral);
        const cumulativeMeters: number[] = [0];
        for (let i = 1; i < pathLiterals.length; i++) {
          cumulativeMeters.push(
            cumulativeMeters[i - 1] + haversineMeters(pathLiterals[i - 1], pathLiterals[i]),
          );
        }

        const totalComputedMeters =
          primaryRoute.distanceMeters && primaryRoute.distanceMeters > 0
            ? primaryRoute.distanceMeters
            : cumulativeMeters[cumulativeMeters.length - 1];

        const resolved: ComputedRouteData = {
          path: pathLiterals,
          cumulativeMeters,
          distanceMeters: totalComputedMeters,
          durationMillis: primaryRoute.durationMillis ?? Math.round((totalComputedMeters / 7.5) * 1000),
        };

        if (primaryRoute.viewport) {
          viewportRef.current = primaryRoute.viewport;
          map.fitBounds(primaryRoute.viewport, 48);
        }

        setRouteData(resolved);
        onRouteResolvedRef.current(resolved, null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        // Latch failed requestKey to prevent infinite retry loops
        lastFetchedKeyRef.current = requestKey;
        onLoadingChangeRef.current(false);
        setRouteData(null);

        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onRouteResolvedRef.current(
          null,
          err instanceof Error
            ? `Route lookup failed: ${err.message}`
            : 'Unable to compute delivery route right now.',
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originAddress, destinationAddress, originLatKey, originLngKey, destLatKey, destLngKey]);

  // Clean up imperative polylines on unmount
  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  // Re-fit bounds when user clicks Recenter Route
  useEffect(() => {
    if (recenterSignal > 0 && map && viewportRef.current) {
      map.fitBounds(viewportRef.current, 48);
    }
  }, [recenterSignal, map]);

  const headingRingRef = useRef<HTMLDivElement | null>(null);
  const visualProgressRef = useRef<number>(progress);
  const targetProgressRef = useRef<number>(progress);
  const visualHeadingRef = useRef<number>(0);
  const isSimulatingRef = useRef<boolean>(isSimulating);
  const routeDataRef = useRef<ComputedRouteData | null>(null);
  const riderMarkerInstanceRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);

  const riderState = useMemo(() => {
    if (!routeData) return null;
    return interpolateAlongPath(routeData, progress);
  }, [routeData, progress]);

  // Keep a stable initial position prop so React prop binding never fights the 60fps RAF position loop
  const initialRiderPos = useMemo(() => {
    if (!routeData || routeData.path.length === 0) return { lat: 0, lng: 0 };
    return routeData.path[0];
  }, [routeData]);

  const applyVisualMarkerFrame = useCallback((vp: number, headingDeg: number) => {
    const rd = routeDataRef.current;
    const marker = riderMarkerInstanceRef.current;
    if (!rd || rd.path.length < 2) return;
    const { position } = interpolateAlongPath(rd, vp);
    if (marker) {
      marker.position = position;
    }
    if (headingRingRef.current) {
      headingRingRef.current.style.transform = `rotate(${headingDeg.toFixed(1)}deg)`;
    }
  }, []);

  const stopAnimationLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    lastFrameTimeRef.current = null;
  }, []);

  const startAnimationLoop = useCallback(() => {
    if (rafIdRef.current !== null) return;

    const tick = (now: number) => {
      const rd = routeDataRef.current;
      if (!rd || rd.path.length < 2) {
        stopAnimationLoop();
        return;
      }

      const prevNow = lastFrameTimeRef.current ?? now;
      lastFrameTimeRef.current = now;
      const dtSec = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));

      const targetP = targetProgressRef.current;
      const currentP = visualProgressRef.current;
      const diffP = targetP - currentP;

      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      let nextP = targetP;
      if (!reducedMotion && Math.abs(diffP) > 0.00005) {
        const smoothRate = isSimulatingRef.current ? 12 : 14;
        const alpha = 1 - Math.exp(-smoothRate * dtSec);
        nextP = currentP + diffP * alpha;
      }
      visualProgressRef.current = nextP;

      const targetHeading = interpolateAlongPath(rd, nextP).heading;
      const curHeading = visualHeadingRef.current;
      const angleDiff = ((targetHeading - curHeading + 540) % 360) - 180;

      let nextHeading = targetHeading;
      if (!reducedMotion && Math.abs(angleDiff) > 0.15) {
        const headingAlpha = 1 - Math.exp(-10 * dtSec);
        nextHeading = (curHeading + angleDiff * headingAlpha + 360) % 360;
      }
      visualHeadingRef.current = nextHeading;

      applyVisualMarkerFrame(nextP, nextHeading);

      const settled =
        !isSimulatingRef.current &&
        Math.abs(targetP - nextP) <= 0.00005 &&
        Math.abs(angleDiff) <= 0.15;

      if (settled) {
        visualProgressRef.current = targetP;
        visualHeadingRef.current = targetHeading;
        applyVisualMarkerFrame(targetP, targetHeading);
        stopAnimationLoop();
        return;
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [applyVisualMarkerFrame, stopAnimationLoop]);

  // Reset interpolation anchors cleanly when a new route resolves or marker mounts
  useEffect(() => {
    routeDataRef.current = routeData;
    riderMarkerInstanceRef.current = riderMarker;

    if (!routeData || routeData.path.length < 2) {
      stopAnimationLoop();
      return;
    }

    const startState = interpolateAlongPath(routeData, targetProgressRef.current);
    visualProgressRef.current = targetProgressRef.current;
    visualHeadingRef.current = startState.heading;
    applyVisualMarkerFrame(targetProgressRef.current, startState.heading);
  }, [routeData, riderMarker, applyVisualMarkerFrame, stopAnimationLoop]);

  // Drive smooth 60fps position & heading transitions across simulation ticks and scrubbing
  useEffect(() => {
    targetProgressRef.current = progress;
    isSimulatingRef.current = isSimulating;

    const rd = routeDataRef.current;
    if (!rd || rd.path.length < 2) return;

    const delta = progress - visualProgressRef.current;
    // Snap immediately on full route restarts (e.g. Replay / Restart jumping from 100% to 0%)
    if (delta < -0.15 || Math.abs(delta) > 0.5) {
      const snapped = interpolateAlongPath(rd, progress);
      visualProgressRef.current = progress;
      visualHeadingRef.current = snapped.heading;
      applyVisualMarkerFrame(progress, snapped.heading);
    }

    startAnimationLoop();
  }, [progress, isSimulating, applyVisualMarkerFrame, startAnimationLoop]);

  useEffect(() => stopAnimationLoop, [stopAnimationLoop]);

  // Optionally follow rider camera while simulation runs
  useEffect(() => {
    if (followRider && isSimulating && map && riderState) {
      map.panTo(riderState.position);
    }
  }, [followRider, isSimulating, map, riderState]);

  // Precompute battery percentage before early return so audio chime hook order stays constant
  const totalKmNum = routeData ? routeData.distanceMeters / 1000 : 0;
  const batteryPercent = computeSimulatedBatteryPercent(
    markerIcon,
    progress,
    totalKmNum,
    chargeBoost,
    isHubCharging,
  );
  const isLowBatteryAlert = Boolean(routeData && !isHubCharging && batteryPercent < 20);

  // Unlock browser Web Audio on user interaction and flush any queued low-battery chime
  useEffect(() => {
    const unlockAndFlush = () => {
      const ctx = getOrUnlockBatteryAudioContext();
      if (
        ctx &&
        pendingLowBatteryChimeRef.current &&
        isLowBatteryAlert &&
        soundAlertsEnabled
      ) {
        if (ctx.state === 'running' && playLowBatteryChime()) {
          pendingLowBatteryChimeRef.current = false;
          lastChimeAtRef.current = Date.now();
        }
      }
    };
    window.addEventListener('pointerdown', unlockAndFlush, { passive: true });
    window.addEventListener('keydown', unlockAndFlush, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAndFlush);
      window.removeEventListener('keydown', unlockAndFlush);
    };
  }, [isLowBatteryAlert, soundAlertsEnabled]);

  // Play low-battery chime once whenever the rider battery crosses below 20%
  useEffect(() => {
    if (!soundAlertsEnabled) {
      pendingLowBatteryChimeRef.current = false;
      prevLowBatteryRef.current = isLowBatteryAlert;
      return;
    }

    if (!isLowBatteryAlert) {
      pendingLowBatteryChimeRef.current = false;
      prevLowBatteryRef.current = false;
      return;
    }

    if (!prevLowBatteryRef.current) {
      prevLowBatteryRef.current = true;
      const now = Date.now();
      if (now - lastChimeAtRef.current >= 1200) {
        if (playLowBatteryChime()) {
          lastChimeAtRef.current = now;
          pendingLowBatteryChimeRef.current = false;
        } else {
          pendingLowBatteryChimeRef.current = true;
        }
      }
    }
  }, [isLowBatteryAlert, soundAlertsEnabled]);

  if (!routeData || routeData.path.length < 2 || !riderState) {
    return null;
  }

  const hubPos = routeData.path[0];
  const destPos = routeData.path[routeData.path.length - 1];
  const profileConfig = SPEED_PROFILES[speedProfile];
  const remainingKmNum = (routeData.distanceMeters * (1 - progress)) / 1000;
  const remainingKm = remainingKmNum.toFixed(2);
  const batteryToneClass = isHubCharging
    ? 'text-emerald-400'
    : isLowBatteryAlert
      ? 'text-rose-400'
      : batteryPercent <= 49
        ? 'text-amber-400'
        : 'text-emerald-400';
  const etaMins =
    progress >= 0.99
      ? 0
      : Math.max(1, Math.ceil((remainingKmNum / profileConfig.speedKmh) * 60));
  const hasArrived = progress >= 0.99;
  const speedVariance = speedProfile === 'city' ? 3 : 4;
  const riderSpeedKmh =
    isHubCharging || hasArrived || !isSimulating
      ? 0
      : Math.round(profileConfig.speedKmh + Math.sin(progress * 28) * speedVariance);
  const isHighSimSpeed = simSpeed > 2;

  return (
    <>
      {/* Store Hub Origin / Charging Station Marker */}
      <AdvancedMarker
        ref={hubMarkerRef}
        position={hubPos}
        title={isHubCharging ? `${storeLabel} · Charging Station Active` : storeLabel}
        onClick={() => setActiveInfo('hub')}
      >
        <div className="relative flex items-center justify-center">
          {isHubCharging && (
            <span className="absolute -inset-2 rounded-full bg-emerald-400/35 animate-ping pointer-events-none" />
          )}

          {/* High-Voltage Spark Burst Effect directly on the Delivery Hub Charging Terminal */}
          {isSparkBursting && (
            <div
              key={sparkBurstNonce}
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center pointer-events-none z-20"
            >
              <span className="absolute -inset-3 rounded-full border-2 border-yellow-300 bg-yellow-200/25 shadow-[0_0_18px_rgba(253,224,71,0.95)] animate-hub-shockwave" />
              <span className="absolute -inset-2 rounded-full border border-cyan-300 bg-emerald-300/20 animate-hub-shockwave-delayed" />
              <span className="absolute w-7 h-7 rounded-full bg-yellow-200/90 blur-[2px] shadow-[0_0_24px_rgba(254,240,138,1)] animate-hub-flash" />
              <svg
                viewBox="0 0 64 64"
                className="absolute -inset-5 w-[72px] h-[72px] overflow-visible pointer-events-none animate-hub-flash"
              >
                <path
                  d="M32 32 L36 18 L31 15 L37 4 M32 32 L45 24 L48 27 L58 14 M32 32 L46 37 L44 41 L58 46 M32 32 L26 45 L30 48 L22 59 M32 32 L18 39 L15 35 L5 45 M32 32 L17 26 L20 22 L7 15"
                  fill="none"
                  stroke="#fef08a"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M32 32 L28 19 L34 11 M32 32 L47 31 L56 32 M32 32 L16 32 L7 31"
                  fill="none"
                  stroke="#67e8f9"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
              <span className="absolute w-1.5 h-1.5 rounded-full bg-yellow-200 shadow-[0_0_8px_rgba(254,240,138,1)] animate-hub-ray-1" />
              <span className="absolute w-1.5 h-1.5 rounded-full bg-cyan-300 shadow-[0_0_8px_rgba(103,232,249,1)] animate-hub-ray-2" />
              <span className="absolute w-1.5 h-1.5 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,1)] animate-hub-ray-3" />
              <span className="absolute w-1 h-1 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,1)] animate-hub-ray-4" />
              <span className="absolute w-1.5 h-1.5 rounded-full bg-yellow-300 shadow-[0_0_8px_rgba(253,224,71,1)] animate-hub-ray-5" />
              <span className="absolute w-1.5 h-1.5 rounded-full bg-emerald-300 shadow-[0_0_8px_rgba(110,231,183,1)] animate-hub-ray-6" />
              <span className="absolute w-1.5 h-1.5 rounded-full bg-cyan-200 shadow-[0_0_8px_rgba(165,243,252,1)] animate-hub-ray-7" />
              <span className="absolute w-1.5 h-1.5 rounded-full bg-amber-200 shadow-[0_0_8px_rgba(253,230,138,1)] animate-hub-ray-8" />
            </div>
          )}

          <Pin
            background={isSparkBursting ? '#ca8a04' : isHubCharging ? '#065f46' : '#1c1917'}
            borderColor={isSparkBursting ? '#fef08a' : isHubCharging ? '#047857' : '#0c0a09'}
            glyphColor="#ffffff"
            scale={1.05}
          />
        </div>
      </AdvancedMarker>

      {activeInfo === 'hub' && hubMarker && (
        <InfoWindow anchor={hubMarker} onCloseClick={() => setActiveInfo(null)} maxWidth={265}>
          <div className="p-0.5 text-xs text-stone-800 space-y-1.5">
            <p className="font-semibold text-stone-900 flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5 text-emerald-800" />
              {storeLabel}
            </p>
            <p className="text-[11px] text-stone-600">{originAddress}</p>
            <p className="text-[11px] font-mono text-stone-500">
              {hubPos.lat.toFixed(5)}, {hubPos.lng.toFixed(5)}
            </p>
            <div className="pt-1 border-t border-stone-200 flex flex-wrap items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-900">
                <Zap
                  className={`w-3 h-3 ${
                    isSparkBursting
                      ? 'text-yellow-500 fill-yellow-400 animate-gps-bolt'
                      : isHubCharging
                        ? 'text-amber-500 fill-amber-400 animate-gps-bolt'
                        : 'text-emerald-700'
                  }`}
                />
                {isHubCharging ? `Charging (${batteryPercent}%)` : 'Hub Charging Dock'}
              </span>
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={onTriggerSparkBurst}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                    isSparkBursting
                      ? 'bg-amber-400 text-stone-950 border-amber-500'
                      : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                  }`}
                >
                  <Zap className="w-2.5 h-2.5 fill-amber-500 text-amber-600" />
                  Spark Burst
                </button>
                <button
                  type="button"
                  onClick={onToggleHubCharging}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                    isHubCharging
                      ? 'bg-stone-900 text-white border-stone-900 hover:bg-stone-800'
                      : 'bg-emerald-900 text-white border-emerald-900 hover:bg-emerald-950'
                  }`}
                >
                  {isHubCharging ? 'Unplug' : 'Plug In Rider'}
                </button>
              </div>
            </div>
            {isHubCharging && (
              <div className="pt-0.5 space-y-1.5">
                <div className="flex items-center justify-between text-[10px] font-semibold text-emerald-950">
                  <span>Charging Progress · {chargeSpeedMultiplier}x</span>
                  <span className="font-mono tabular-nums">
                    {batteryPercent >= 100 ? '100% · Full' : `${batteryPercent}%`}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Delivery hub charging progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={batteryPercent}
                  className="w-full h-2 rounded-full bg-emerald-100 overflow-hidden border border-emerald-200"
                >
                  <svg
                    viewBox="0 0 100 8"
                    preserveAspectRatio="none"
                    className="w-full h-full block"
                  >
                    <rect
                      x={0}
                      y={0}
                      width={batteryPercent}
                      height={8}
                      rx={4}
                      className="fill-emerald-600 transition-all duration-500 ease-out"
                    />
                  </svg>
                </div>
                <label className="flex items-center justify-between gap-2 pt-0.5 text-[10px] font-semibold text-emerald-950">
                  <span className="text-stone-600 whitespace-nowrap">Charge Rate</span>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    step={1}
                    value={chargeSpeedMultiplier}
                    onChange={(e) => onChangeChargeSpeed(Number(e.target.value))}
                    aria-label="Hub charging speed multiplier"
                    className="flex-1 h-1.5 accent-emerald-800 cursor-pointer"
                  />
                  <span className="font-mono tabular-nums text-emerald-900 w-5 text-right">
                    {chargeSpeedMultiplier}x
                  </span>
                </label>
              </div>
            )}
          </div>
        </InfoWindow>
      )}

      {/* Customer Drop-off Marker */}
      <AdvancedMarker
        ref={destMarkerRef}
        position={destPos}
        title={destinationLabel}
        onClick={() => setActiveInfo('dest')}
      >
        <Pin background="#b45309" borderColor="#78350f" glyphColor="#ffffff" scale={1.05} />
      </AdvancedMarker>

      {activeInfo === 'dest' && destMarker && (
        <InfoWindow anchor={destMarker} onCloseClick={() => setActiveInfo(null)} maxWidth={240}>
          <div className="p-0.5 text-xs text-stone-800 space-y-1">
            <p className="font-semibold text-stone-900">{destinationLabel}</p>
            <p className="text-[11px] text-stone-600">{destinationSubtext}</p>
            <p className="text-[11px] font-mono text-stone-500">
              {destPos.lat.toFixed(5)}, {destPos.lng.toFixed(5)}
            </p>
          </div>
        </InfoWindow>
      )}

      {/* Live Customer Browser GPS Pin (Visible Until Handover) */}
      {customerLiveCoords && isValidLatLng(customerLiveCoords.lat, customerLiveCoords.lng) && (
        <>
          <AdvancedMarker
            ref={custLiveMarkerRef}
            position={customerLiveCoords}
            title="Live Customer Browser GPS"
            onClick={() => setActiveInfo('customer_live')}
          >
            <div className="relative flex items-center justify-center w-8 h-8">
              <span className="absolute inset-0 rounded-full bg-sky-400/45 animate-ping pointer-events-none" />
              <span className="relative w-5 h-5 rounded-full bg-sky-600 border-2 border-white shadow-md flex items-center justify-center text-white">
                <LocateFixed className="w-3 h-3" />
              </span>
            </div>
          </AdvancedMarker>
          {activeInfo === 'customer_live' && custLiveMarker && (
            <InfoWindow anchor={custLiveMarker} onCloseClick={() => setActiveInfo(null)} maxWidth={240}>
              <div className="p-0.5 text-xs text-stone-800 space-y-1">
                <p className="font-semibold text-sky-900 flex items-center gap-1">
                  <LocateFixed className="w-3.5 h-3.5 text-sky-600" />
                  Customer Live GPS
                </p>
                <p className="text-[11px] font-mono text-stone-600">
                  {customerLiveCoords.lat.toFixed(5)}, {customerLiveCoords.lng.toFixed(5)}
                </p>
                {customerLiveUpdatedAt && (
                  <p className="text-[10px] text-stone-500">
                    Updated: {new Date(customerLiveUpdatedAt).toLocaleTimeString('en-IN')}
                  </p>
                )}
              </div>
            </InfoWindow>
          )}
        </>
      )}

      {/* Live Animated Delivery Boy GPS Marker (60fps RAF movement + pulse rings) */}
      <AdvancedMarker
        ref={riderMarkerRef}
        position={initialRiderPos}
        zIndex={100}
        title={`${riderName} (${riderVehicle})`}
        onClick={() => setActiveInfo('rider')}
      >
        <div className="group relative w-11 h-11 flex items-center justify-center translate-y-1/2 cursor-pointer select-none">
          {/* Concentric Radar Pulse Rings centered directly on the GPS coordinate */}
          {isLowBatteryAlert ? (
            <>
              <span className="absolute -inset-0.5 rounded-full bg-red-600/55 border-2 border-red-400 animate-gps-critical-radar pointer-events-none" />
              <span className="absolute -inset-0.5 rounded-full bg-rose-500/45 border border-red-500 animate-gps-critical-radar-delayed pointer-events-none" />
              <span className="absolute inset-0 rounded-full bg-red-500/35 border-2 border-red-500 animate-gps-critical-ring pointer-events-none" />
            </>
          ) : isHubCharging ? (
            <>
              <span className="absolute inset-0 rounded-full bg-emerald-400/45 animate-gps-radar pointer-events-none" />
              <span className="absolute inset-0 rounded-full bg-amber-300/30 animate-gps-idle pointer-events-none" />
            </>
          ) : isSimulating && !hasArrived ? (
            <>
              <span className="absolute inset-0 rounded-full bg-emerald-500/45 animate-gps-radar pointer-events-none" />
              <span className="absolute inset-0 rounded-full bg-emerald-400/35 animate-gps-radar-delayed pointer-events-none" />
            </>
          ) : hasArrived ? (
            <span className="absolute inset-0 rounded-full bg-emerald-500/30 animate-gps-idle pointer-events-none" />
          ) : (
            <span className="absolute inset-0 rounded-full bg-amber-400/35 animate-gps-idle pointer-events-none" />
          )}

          {/* Soft Breathing Beacon Halo */}
          <span
            className={`absolute inset-0.5 rounded-full pointer-events-none transition-colors duration-300 animate-gps-breathe ${
              isLowBatteryAlert
                ? 'bg-red-500/35'
                : isHubCharging || hasArrived || isSimulating
                  ? 'bg-emerald-500/25'
                  : 'bg-amber-400/25'
            }`}
          />

          {/* Rotating Compass / Road Heading Pointer */}
          <div
            ref={headingRingRef}
            className="absolute -inset-1.5 pointer-events-none will-change-transform"
          >
            <span
              className={`absolute -top-0.5 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[5px] border-r-[5px] border-b-[7px] border-l-transparent border-r-transparent transition-colors duration-300 ${
                isLowBatteryAlert
                  ? 'border-b-red-600'
                  : isHubCharging || hasArrived
                    ? 'border-b-emerald-600'
                    : isSimulating
                      ? 'border-b-emerald-500'
                      : 'border-b-amber-500'
              }`}
            />
          </div>

          {/* Core Rider GPS Badge */}
          <div
            className={`relative z-10 flex items-center justify-center w-9 h-9 rounded-full border-2 border-white shadow-lg transition-all duration-300 ease-out group-hover:scale-110 ${
              isLowBatteryAlert
                ? 'bg-red-700 text-white ring-2 ring-red-400/90'
                : isHubCharging
                  ? 'bg-emerald-900 text-white ring-2 ring-emerald-300/80'
                  : hasArrived
                    ? 'bg-emerald-600 text-white ring-2 ring-emerald-300/70'
                    : isSimulating
                      ? 'bg-emerald-800 text-white ring-2 ring-emerald-400/60 scale-105'
                      : 'bg-stone-800 text-white ring-2 ring-amber-400/50'
            }`}
          >
            {renderGpsVehicleIcon(
              markerIcon,
              `w-4 h-4 transition-transform duration-300 ease-out group-hover:scale-110 ${
                markerIcon === 'drone' && isSimulating && !hasArrived ? 'animate-pulse' : ''
              }`,
            )}
          </div>

          {/* Low Battery (<20%) Alert Notification Badge */}
          {isLowBatteryAlert && (
            <span
              role="status"
              aria-label={`Low battery notification: ${batteryPercent}% remaining`}
              title={`Low Battery Alert: ${batteryPercent}% remaining`}
              className="absolute -top-2 -left-2 z-30 flex items-center justify-center pointer-events-none"
            >
              <span className="absolute inset-0 rounded-full bg-rose-500/75 animate-ping" />
              <span className="relative inline-flex items-center gap-0.5 h-[18px] px-1 rounded-full bg-rose-600 text-white border-2 border-white shadow-md text-[9px] font-bold leading-none">
                <BellRing className="w-2.5 h-2.5 shrink-0" />
                <span>!</span>
              </span>
            </span>
          )}

          {/* Dynamic Electric Arc SVG & Particle Streams connecting Hub Charging Dock to Battery Indicator */}
          {isHubCharging && (
            <svg
              aria-hidden="true"
              viewBox="0 0 84 68"
              className="absolute -top-8 -left-2 w-[84px] h-[68px] overflow-visible pointer-events-none z-[15]"
            >
              <defs>
                <linearGradient id="vb-hub-arc-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#34d399" />
                  <stop offset="55%" stopColor="#fde047" />
                  <stop offset="100%" stopColor="#fef08a" />
                </linearGradient>
                <filter id="vb-hub-arc-glow" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="1.6" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Soft outer arc aura from Hub Dock (30,10) to Battery Indicator (58,29) */}
              <path
                d="M 30 10 Q 48 9 58 29"
                fill="none"
                stroke="#34d399"
                strokeWidth="3.2"
                strokeLinecap="round"
                opacity="0.35"
                filter="url(#vb-hub-arc-glow)"
              />

              {/* Primary jagged electric lightning arc */}
              <path
                d="M 30 10 L 38 15 L 35 19 L 44 22 L 42 26 L 49 30"
                fill="none"
                stroke="url(#vb-hub-arc-grad)"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="10 4 6 4"
                filter="url(#vb-hub-arc-glow)"
                className="animate-gps-arc-flicker"
              />

              {/* Secondary high-voltage filament arcing into the neon bolt */}
              <path
                d="M 31 11 L 43 12 L 41 16 L 54 19 L 52 24 L 66 29"
                fill="none"
                stroke="#fde047"
                strokeWidth="1.25"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="8 5 4 5"
                filter="url(#vb-hub-arc-glow)"
                className="animate-gps-arc-flicker-alt"
              />

              {/* Animated SVG Particle Stream dashes flowing Dock -> Battery Indicator */}
              <path
                d="M 30 10 Q 48 9 58 29"
                fill="none"
                stroke="#fef08a"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray="1.5 10.5"
                filter="url(#vb-hub-arc-glow)"
                className="animate-gps-particle-stream"
              />
              <path
                d="M 30 14 Q 39 24 47 30"
                fill="none"
                stroke="#6ee7b7"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeDasharray="1.5 12"
                filter="url(#vb-hub-arc-glow)"
                className="animate-gps-particle-stream-slow"
              />

              {/* Glowing traveling plasma particle orbs along arc trajectories */}
              <circle
                cx="0"
                cy="0"
                r="2.1"
                fill="#fef08a"
                filter="url(#vb-hub-arc-glow)"
                className="animate-gps-orb-1"
              />
              <circle
                cx="0"
                cy="0"
                r="1.8"
                fill="#34d399"
                filter="url(#vb-hub-arc-glow)"
                className="animate-gps-orb-2"
              />
              <circle
                cx="0"
                cy="0"
                r="1.6"
                fill="#ffffff"
                filter="url(#vb-hub-arc-glow)"
                className="animate-gps-orb-3"
              />

              {/* Hub Dock & Battery Terminal Arc Contact Nodes */}
              <circle
                cx="30"
                cy="10"
                r="2.4"
                fill="#6ee7b7"
                filter="url(#vb-hub-arc-glow)"
                className="animate-gps-neon-aura"
              />
              <circle
                cx="50"
                cy="29"
                r="2"
                fill="#fde047"
                filter="url(#vb-hub-arc-glow)"
                className="animate-gps-neon-aura"
              />
            </svg>
          )}

          {/* Simulated Rider Device / Fleet Battery Indicator Chip + Neon Charging Bolt & Sparks */}
          <span
            title={
              isHubCharging
                ? `Charging at Delivery Hub Station: ${batteryPercent}%`
                : `Simulated battery: ${batteryPercent}%`
            }
            className={`absolute -top-1.5 z-20 inline-flex items-center gap-0.5 px-1 py-0.5 rounded border shadow-sm text-[9px] font-mono font-bold leading-none tabular-nums pointer-events-none transition-all duration-300 ease-out group-hover:scale-105 ${
              isHubCharging
                ? '-right-7 bg-emerald-950 text-emerald-50 border-emerald-300 ring-1 ring-emerald-400/75 shadow-[0_0_12px_rgba(52,211,153,0.65)]'
                : isLowBatteryAlert
                  ? '-right-5 bg-rose-950 text-rose-100 border-rose-300'
                  : '-right-5 bg-stone-900/95 text-white border-white/25'
            }`}
          >
            {isHubCharging ? (
              <BatteryCharging className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
            ) : isLowBatteryAlert ? (
              <BatteryWarning className={`w-2.5 h-2.5 ${batteryToneClass} animate-pulse`} />
            ) : batteryPercent <= 45 ? (
              <BatteryLow className={`w-2.5 h-2.5 ${batteryToneClass}`} />
            ) : batteryPercent <= 75 ? (
              <BatteryMedium className={`w-2.5 h-2.5 ${batteryToneClass}`} />
            ) : (
              <BatteryFull className={`w-2.5 h-2.5 ${batteryToneClass}`} />
            )}
            <span>{batteryPercent}%</span>
            {isHubCharging && (
              <span className="relative inline-flex items-center justify-center shrink-0 ml-0.5">
                <span className="absolute -inset-1 rounded-full bg-yellow-300/65 blur-[2px] animate-gps-neon-aura pointer-events-none" />
                <span className="absolute -top-0.5 left-0 w-1 h-1 rounded-full bg-yellow-200 shadow-[0_0_6px_rgba(253,224,71,0.95)] animate-gps-spark-1 pointer-events-none" />
                <span className="absolute -top-0.5 right-0 w-1 h-1 rounded-full bg-emerald-300 shadow-[0_0_6px_rgba(52,211,153,0.95)] animate-gps-spark-2 pointer-events-none" />
                <span className="absolute top-0 left-1/2 -translate-x-1/2 w-[3px] h-[3px] rounded-full bg-amber-100 shadow-[0_0_5px_rgba(255,255,255,0.95)] animate-gps-spark-3 pointer-events-none" />
                <Zap
                  aria-label="Charging"
                  className="relative z-10 w-2.5 h-2.5 text-yellow-300 fill-yellow-300 animate-gps-bolt shrink-0"
                />
              </span>
            )}
          </span>

          {/* Floating Rider + Live ETA / Speed Badge Strip anchored cleanly below the GPS circle */}
          <div className="absolute top-full mt-1.5 left-1/2 -translate-x-1/2 flex items-center gap-1 transition-all duration-300 ease-out group-hover:translate-y-0.5">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-semibold bg-stone-900/95 text-white rounded shadow-md border border-white/15 whitespace-nowrap">
              <span
                className={`w-1.5 h-1.5 rounded-full transition-colors duration-300 ${
                  isHubCharging
                    ? 'bg-emerald-400 animate-pulse'
                    : hasArrived
                      ? 'bg-emerald-400'
                      : isSimulating
                        ? 'bg-emerald-400 animate-pulse'
                        : 'bg-amber-400'
                }`}
              />
              {isHubCharging
                ? `${riderName} · Charging ${batteryPercent}%`
                : `${riderName} · ${etaMins === 0 ? 'Arrived' : `${etaMins}m`}`}
            </span>
            <span
              data-testid="rider-speed-badge"
              title={
                isHighSimSpeed
                  ? `High simulation speed (${simSpeed}x) · ${riderSpeedKmh} km/h`
                  : `Simulation speed ${simSpeed}x · ${riderSpeedKmh} km/h`
              }
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-bold rounded border shadow-md whitespace-nowrap tabular-nums transition-colors duration-300 ${
                isHighSimSpeed
                  ? 'bg-amber-500/95 text-stone-950 border-amber-200 animate-speed-badge-pulse'
                  : 'bg-stone-900/95 text-emerald-200 border-white/15'
              }`}
            >
              <Gauge className={`w-2.5 h-2.5 shrink-0 ${isHighSimSpeed ? 'text-stone-950' : 'text-emerald-400'}`} />
              <span>{riderSpeedKmh} km/h</span>
              <span className={isHighSimSpeed ? 'text-stone-900/80' : 'text-white/60'}>
                {simSpeed}x
              </span>
            </span>
          </div>
        </div>
      </AdvancedMarker>

      {activeInfo === 'rider' && riderMarker && (
        <InfoWindow anchor={riderMarker} onCloseClick={() => setActiveInfo(null)} maxWidth={250}>
          <div className="p-0.5 text-xs text-stone-800 space-y-1 tabular-nums">
            <p className="font-semibold text-stone-900 inline-flex items-center gap-1.5">
              {renderGpsVehicleIcon(markerIcon, 'w-3.5 h-3.5 text-emerald-800 shrink-0')}
              <span>
                {riderName} · {riderVehicle || GPS_MARKER_OPTIONS.find((o) => o.id === markerIcon)?.badgeText}
              </span>
            </p>
            <p className="text-[11px] text-emerald-900 font-medium">
              {isHubCharging
                ? 'Plugged into Delivery Hub Charging Station'
                : progress >= 0.99
                  ? 'Arrived at Drop-off Location'
                  : isSimulating
                    ? `Live GPS Moving · ${remainingKm} km left`
                    : `GPS Paused · ${remainingKm} km left`}
            </p>
            <p className="text-[11px] font-mono text-stone-500">
              GPS: {riderState.position.lat.toFixed(5)}, {riderState.position.lng.toFixed(5)}
            </p>
            <p className="text-[11px] text-stone-500">
              {profileConfig.label} ({profileConfig.speedKmh} km/h) · Heading{' '}
              {compassDirection(riderState.heading)} ({Math.round(riderState.heading)}°) · ETA{' '}
              {etaMins === 0 ? 'Now' : `${etaMins} min`}
            </p>
            <p className="text-[11px] text-stone-600 inline-flex items-center gap-1">
              {isHubCharging ? (
                <BatteryCharging className="w-3.5 h-3.5 text-emerald-700" />
              ) : isLowBatteryAlert ? (
                <BatteryWarning className="w-3.5 h-3.5 text-rose-600" />
              ) : batteryPercent <= 45 ? (
                <BatteryLow className="w-3.5 h-3.5 text-amber-600" />
              ) : batteryPercent <= 75 ? (
                <BatteryMedium className="w-3.5 h-3.5 text-emerald-700" />
              ) : (
                <BatteryFull className="w-3.5 h-3.5 text-emerald-700" />
              )}
              <span>
                Simulated Battery: <strong className="text-stone-900">{batteryPercent}%</strong>
                {isHubCharging
                  ? batteryPercent >= 100
                    ? ' (Fully Charged)'
                    : ' (Charging at Hub)'
                  : isLowBatteryAlert
                    ? ' (Critical Low)'
                    : batteryPercent <= 45
                      ? ' (Moderate)'
                      : ' (Healthy)'}
              </span>
              {isHubCharging && (
                <Zap className="w-3 h-3 text-amber-500 fill-amber-400 animate-gps-bolt shrink-0" />
              )}
            </p>
            {isHubCharging && (
              <div className="bg-emerald-50/90 border border-emerald-200 rounded-md px-2 py-1.5 space-y-1">
                <div className="flex items-center justify-between text-[10px] font-semibold text-emerald-950">
                  <span className="inline-flex items-center gap-1">
                    <Zap className="w-2.5 h-2.5 text-amber-500 fill-amber-400 animate-gps-bolt" />
                    Hub Charge · {chargeSpeedMultiplier}x
                  </span>
                  <span className="font-mono tabular-nums">
                    {batteryPercent >= 100 ? '100% · Full' : `${batteryPercent}%`}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Rider hub charging progress"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={batteryPercent}
                  className="w-full h-2 rounded-full bg-emerald-100 overflow-hidden border border-emerald-200"
                >
                  <svg
                    viewBox="0 0 100 8"
                    preserveAspectRatio="none"
                    className="w-full h-full block"
                  >
                    <rect
                      x={0}
                      y={0}
                      width={batteryPercent}
                      height={8}
                      rx={4}
                      className="fill-emerald-600 transition-all duration-500 ease-out"
                    />
                  </svg>
                </div>
              </div>
            )}
            {isLowBatteryAlert && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded px-1.5 py-1 flex items-center gap-1">
                  <BellRing className="w-3 h-3 shrink-0" />
                  Low battery (&lt; 20%): Recharge or swap unit after delivery.
                </p>
                <a
                  href={buildWhatsAppLink(
                    merchantWhatsapp,
                    buildLowBatteryWhatsAppMessage({
                      storeLabel,
                      riderName,
                      riderPhone,
                      riderVehicle,
                      batteryPercent,
                      orderNumber,
                      position: riderState.position,
                      remainingKm,
                      etaMins,
                    }),
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onMarkMerchantNotified}
                  className="relative w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-bold bg-[#25D366] hover:bg-[#1ebe5d] text-stone-950 shadow-sm transition-colors animate-wa-low-battery-pulse"
                >
                  <span className="relative inline-flex items-center justify-center shrink-0">
                    <span className="absolute -inset-1 rounded-full bg-white/60 animate-ping" />
                    <MessageCircle className="relative w-3.5 h-3.5 shrink-0" />
                  </span>
                  <span>
                    {lowBatteryWaNotifiedAt
                      ? `WhatsApp Sent (${lowBatteryWaNotifiedAt}) · Resend`
                      : 'Notify Merchant on WhatsApp'}
                  </span>
                </a>
              </div>
            )}
            <div className="pt-1 border-t border-stone-200">
              <button
                type="button"
                onClick={onOpenBatteryHistory}
                className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-stone-900 text-white hover:bg-stone-800 transition-colors"
              >
                <History className="w-3 h-3 text-emerald-300" />
                View 24h Battery Chart
              </button>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function DeliveryBoyApp({
  deliveryBoys,
  orders,
  isAdmin,
  storeName = 'VyaparBazaar Dispatch Hub',
  storeHubAddress = 'Connaught Place, New Delhi, Delhi 110001, India',
  merchantWhatsapp = '919810045678',
  activeCouriers = [],
  defaultCustomerName = '',
  defaultCustomerPhone = '',
  gpsMarkerIcon,
  onChangeGpsMarkerIcon,
  onAddDeliveryBoy,
  onUpdateBoyStatus,
  onProgressOrderDelivery,
  onSaveDeliveryFeedback,
  onCreateExternalDeliveryOrder,
  onSyncRiderLiveLocation,
  onTriggerRiderArrival,
  onTriggerGeofenceAlert,
  onSavePodSignature,
  riderOrderAcceptConfig,
  orderSoundConfig,
  orderAutoAlertConfig,
  onAcceptOrderBroadcast,
  onRejectOrderBroadcast,
  serviceBookings,
  canManageServices,
  storeLat,
  storeLng,
  onUpdateServiceBooking,
}: DeliveryBoyAppProps) {
  const [acceptedReceipt, setAcceptedReceipt] = useState<{
    orderId: string;
    orderNumber: string;
    riderName: string;
    receiptText: string;
    recipients: ReceiptRecipient[];
    smsSending: boolean;
    smsStatus: string;
    smsSentOk: boolean;
    showPreview: boolean;
  } | null>(null);
  const receiptBannerRef = useRef<HTMLDivElement | null>(null);
  const [expandedReceiptOrderId, setExpandedReceiptOrderId] = useState<string | null>(null);
  const [cardSmsStatusMap, setCardSmsStatusMap] = useState<
    Record<string, { sending: boolean; text: string; ok: boolean }>
  >({});
  const [copiedReceiptOrderId, setCopiedReceiptOrderId] = useState<string | null>(null);
  const [waTemplateStatusMap, setWaTemplateStatusMap] = useState<
    Record<
      string,
      {
        sending: boolean;
        sent: boolean;
        configured: boolean;
        text: string;
        messageId?: string;
        templateName?: string;
        fallbackWaUrl?: string;
      }
    >
  >({});
  const [selectedBoyId, setSelectedBoyId] = useState<string>('all');
  const [podOrder, setPodOrder] = useState<Order | null>(null);
  const [podOpenCamera, setPodOpenCamera] = useState(false);
  const [trackedOrderId, setTrackedOrderId] = useState<string>('');
  const [customDestDraft, setCustomDestDraft] = useState<string>('');
  const [customDestSubmitted, setCustomDestSubmitted] = useState<string>('');
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [otpErrors, setOtpErrors] = useState<Record<string, string>>({});
  const [ratingDrafts, setRatingDrafts] = useState<Record<string, number>>({});
  const [hoverRatings, setHoverRatings] = useState<Record<string, number>>({});
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [editingFeedback, setEditingFeedback] = useState<Record<string, boolean>>({});
  const [savingFeedbackId, setSavingFeedbackId] = useState<string | null>(null);
  const [downloadModalOpen, setDownloadModalOpen] = useState<boolean>(false);
  const [externalModalOpen, setExternalModalOpen] = useState<boolean>(false);
  const [scannerState, setScannerState] = useState<{
    open: boolean;
    mode: ScannerMode;
    targetOrderId?: string;
  }>({ open: false, mode: 'auto' });
  const [scannerNotice, setScannerNotice] = useState<string>('');
  const [lowBatteryWaNotifiedAt, setLowBatteryWaNotifiedAt] = useState<string | null>(null);
  const [customizePanelOpen, setCustomizePanelOpen] = useState<boolean>(false);
  const [savingMarkerIcon, setSavingMarkerIcon] = useState<boolean>(false);
  const [markerSavedNotice, setMarkerSavedNotice] = useState<string>('');
  const [selectedMarkerIcon, setSelectedMarkerIcon] = useState<DeliveryGpsMarkerIcon>(() => {
    if (isValidGpsMarkerIcon(gpsMarkerIcon)) return gpsMarkerIcon;
    try {
      const saved = window.localStorage.getItem(GPS_MARKER_STORAGE_KEY);
      if (isValidGpsMarkerIcon(saved)) return saved;
    } catch {
      // Ignore storage failures
    }
    return 'bike';
  });

  useEffect(() => {
    if (isValidGpsMarkerIcon(gpsMarkerIcon)) {
      setSelectedMarkerIcon(gpsMarkerIcon);
    }
  }, [gpsMarkerIcon]);

  const activeMarkerMeta = useMemo(
    () => GPS_MARKER_OPTIONS.find((opt) => opt.id === selectedMarkerIcon) || GPS_MARKER_OPTIONS[0],
    [selectedMarkerIcon],
  );

  const handleSelectMarkerIcon = async (nextIcon: DeliveryGpsMarkerIcon) => {
    setSelectedMarkerIcon(nextIcon);
    setMarkerSavedNotice('');
    try {
      window.localStorage.setItem(GPS_MARKER_STORAGE_KEY, nextIcon);
    } catch {
      // Ignore storage failures
    }

    if (onChangeGpsMarkerIcon && isAdmin && nextIcon !== gpsMarkerIcon) {
      setSavingMarkerIcon(true);
      try {
        await onChangeGpsMarkerIcon(nextIcon);
        setMarkerSavedNotice('Store default saved');
      } finally {
        setSavingMarkerIcon(false);
      }
    } else {
      setMarkerSavedNotice(isAdmin ? 'Store default active' : 'Live map preview updated');
    }
  };

  // Network connectivity & offline action queue state
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [offlineQueue, setOfflineQueue] = useState<QueuedRiderAction[]>(() => {
    try {
      const raw = localStorage.getItem(RIDER_OFFLINE_QUEUE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [syncToast, setSyncToast] = useState<string | null>(null);
  const syncToastTimerRef = useRef<number | null>(null);
  const flushingQueueRef = useRef<boolean>(false);

  const showSyncToast = (msg: string) => {
    setSyncToast(msg);
    if (syncToastTimerRef.current) window.clearTimeout(syncToastTimerRef.current);
    syncToastTimerRef.current = window.setTimeout(() => setSyncToast(null), 3800);
  };

  useEffect(() => {
    try {
      localStorage.setItem(RIDER_OFFLINE_QUEUE_KEY, JSON.stringify(offlineQueue));
    } catch {
      // ignore storage quota errors
    }
  }, [offlineQueue]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (syncToastTimerRef.current) window.clearTimeout(syncToastTimerRef.current);
    };
  }, []);

  const handleSendOutForDeliveryWaTemplate = async (
    order: Order,
    riderOverride?: DeliveryBoy | null,
  ) => {
    const matchedRider =
      riderOverride ||
      deliveryBoys.find((b) => b.id === order.deliveryBoyId) ||
      null;
    setWaTemplateStatusMap((prev) => ({
      ...prev,
      [order.id]: {
        sending: true,
        sent: false,
        configured: prev[order.id]?.configured ?? false,
        text: 'Sending WhatsApp Cloud API out_for_delivery template…',
      },
    }));
    const authToken = await auth.currentUser?.getIdToken().catch(() => undefined);
    const res = await triggerOutForDeliveryWhatsAppTemplate({
      order,
      rider: matchedRider,
      storeName,
      authToken,
    });
    setWaTemplateStatusMap((prev) => ({
      ...prev,
      [order.id]: {
        sending: false,
        sent: res.sent,
        configured: res.configured,
        templateName: res.templateName,
        ...(res.messageId ? { messageId: res.messageId } : {}),
        fallbackWaUrl: res.fallbackWaUrl,
        text: res.sent
          ? `WhatsApp template "${res.templateName}" sent${res.messageId ? ` (${res.messageId.slice(-8)})` : ''}.`
          : !res.configured
            ? 'WhatsApp Cloud API not configured on server — tap WhatsApp below to send directly.'
            : res.details || 'Failed to send WhatsApp template.',
      },
    }));
    if (res.sent) {
      showSyncToast(`WhatsApp template sent for ${order.orderNumber} (Out for Delivery).`);
    }
  };

  const dispatchProgressOrderDelivery = async (
    order: Order,
    nextStatus: OrderStatus,
    collectCod: boolean,
    note?: string,
  ) => {
    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      const item: QueuedRiderAction = {
        id: `rq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'progress',
        orderId: order.id,
        orderSnapshot: order,
        nextStatus,
        collectCod,
        note,
        createdAtIso: new Date().toISOString(),
      };
      setOfflineQueue((prev) => [...prev, item]);
      showSyncToast(`Saved offline for ${order.orderNumber} — will sync automatically.`);
      return;
    }
    try {
      await onProgressOrderDelivery(order, nextStatus, collectCod, note);
      if (nextStatus === 'out_for_delivery' && order.status !== 'out_for_delivery') {
        void handleSendOutForDeliveryWaTemplate({
          ...order,
          status: 'out_for_delivery',
        });
      }
    } catch {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const item: QueuedRiderAction = {
          id: `rq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: 'progress',
          orderId: order.id,
          orderSnapshot: order,
          nextStatus,
          collectCod,
          note,
          createdAtIso: new Date().toISOString(),
        };
        setOfflineQueue((prev) => [...prev, item]);
        showSyncToast(`Queued offline for ${order.orderNumber} — will sync automatically.`);
      }
    }
  };

  const dispatchSavePodSignature = async (order: Order, payload: PodProofPayload) => {
    if (!onSavePodSignature) return;
    if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      const item: QueuedRiderAction = {
        id: `rq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        kind: 'pod',
        orderId: order.id,
        orderSnapshot: order,
        payload,
        createdAtIso: new Date().toISOString(),
      };
      setOfflineQueue((prev) => [...prev, item]);
      showSyncToast(`Signature queued offline for ${order.orderNumber} — will sync automatically.`);
      return;
    }
    try {
      await onSavePodSignature(order, payload);
    } catch {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const item: QueuedRiderAction = {
          id: `rq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          kind: 'pod',
          orderId: order.id,
          orderSnapshot: order,
          payload,
          createdAtIso: new Date().toISOString(),
        };
        setOfflineQueue((prev) => [...prev, item]);
        showSyncToast(`Signature queued offline for ${order.orderNumber} — will sync automatically.`);
      }
    }
  };

  // Auto-sync queued actions silently when back online
  useEffect(() => {
    if (!isOnline || offlineQueue.length === 0 || flushingQueueRef.current) return;
    flushingQueueRef.current = true;
    const toFlush = [...offlineQueue];

    void (async () => {
      const succeededIds = new Set<string>();
      for (const action of toFlush) {
        const latestOrder =
          orders.find((o) => o.id === action.orderId) || action.orderSnapshot;
        try {
          if (action.kind === 'progress') {
            await onProgressOrderDelivery(
              latestOrder,
              action.nextStatus,
              action.collectCod,
              action.note,
            );
            succeededIds.add(action.id);
          } else if (action.kind === 'pod' && onSavePodSignature) {
            await onSavePodSignature(latestOrder, action.payload);
            succeededIds.add(action.id);
          }
        } catch {
          // leave failed items in queue for next reconnect
        }
      }
      if (succeededIds.size > 0) {
        setOfflineQueue((prev) => prev.filter((item) => !succeededIds.has(item.id)));
        showSyncToast(
          `Synced ${succeededIds.size} queued delivery update${succeededIds.size > 1 ? 's' : ''}.`,
        );
      }
      flushingQueueRef.current = false;
    })();
  }, [isOnline, offlineQueue, orders, onProgressOrderDelivery, onSavePodSignature]);

  // Live GPS simulation state
  const [routeData, setRouteData] = useState<ComputedRouteData | null>(null);
  const [routeLoading, setRouteLoading] = useState<boolean>(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeWeather, setRouteWeather] = useState<RouteWeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [isHubCharging, setIsHubCharging] = useState<boolean>(false);
  const [chargeBoost, setChargeBoost] = useState<number>(0);
  const [chargeSpeedMultiplier, setChargeSpeedMultiplier] = useState<number>(1);
  const [isSparkBursting, setIsSparkBursting] = useState<boolean>(false);
  const [sparkBurstNonce, setSparkBurstNonce] = useState<number>(0);
  const sparkTimerRef = useRef<number | null>(null);
  const [soundAlertsEnabled, setSoundAlertsEnabled] = useState<boolean>(true);
  const [batteryHistoryOpen, setBatteryHistoryOpen] = useState<boolean>(false);
  const [speedProfile, setSpeedProfile] = useState<SpeedProfileKey>('city');
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 4>(2);
  const [followRider, setFollowRider] = useState<boolean>(false);
  const [recenterSignal, setRecenterSignal] = useState<number>(0);

  // Add Delivery Boy form
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [zone, setZone] = useState('');

  const assignedOrders = useMemo(() => {
    return orders.filter((o) => {
      const hasAssignment = Boolean(o.deliveryBoyId || o.deliveryBoyName);
      const isExternalOrder = Boolean(o.externalProductUrl || o.pickupSourceName);
      if (selectedBoyId === 'all') {
        return (hasAssignment || isExternalOrder) && o.status !== 'cancelled';
      }
      return o.deliveryBoyId === selectedBoyId && o.status !== 'cancelled';
    });
  }, [orders, selectedBoyId]);

  const [optimizedRoute, setOptimizedRoute] = useState<MultiStopRouteOptimization | null>(null);
  const activeAssignedOrdersCount = useMemo(
    () => assignedOrders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled').length,
    [assignedOrders],
  );
  const optimizedStopMap = useMemo(() => {
    const map = new Map<string, RouteStopResult>();
    if (optimizedRoute) {
      optimizedRoute.stops.forEach((s) => map.set(s.order.id, s));
    }
    return map;
  }, [optimizedRoute]);
  const displayAssignedOrders = useMemo(() => {
    if (!optimizedRoute || optimizedStopMap.size === 0) return assignedOrders;
    return [...assignedOrders].sort((a, b) => {
      const sa = optimizedStopMap.get(a.id)?.stopNumber;
      const sb = optimizedStopMap.get(b.id)?.stopNumber;
      if (sa != null && sb != null) return sa - sb;
      if (sa != null) return -1;
      if (sb != null) return 1;
      return 0;
    });
  }, [assignedOrders, optimizedRoute, optimizedStopMap]);

  const effectiveAcceptConfig = useMemo(
    () => normalizeRiderAcceptPopupConfig(riderOrderAcceptConfig),
    [riderOrderAcceptConfig],
  );
  const activeRidersList = useMemo(() => getActiveRiders(deliveryBoys), [deliveryBoys]);
  const selectedBoyRecord = useMemo(
    () => (selectedBoyId === 'all' ? null : deliveryBoys.find((b) => b.id === selectedBoyId) || null),
    [deliveryBoys, selectedBoyId],
  );
  const viewerScopeKey = selectedBoyId === 'all' ? 'fleet_all' : selectedBoyId;

  const [sessionDismissedOrderIds, setSessionDismissedOrderIds] = useState<string[]>([]);
  const [rejectedLocalKeys, setRejectedLocalKeys] = useState<Set<string>>(() =>
    readLocallyRejectedOrderKeys(),
  );
  const [manualOpenOfferId, setManualOpenOfferId] = useState<string | null>(null);
  const [acceptPopupError, setAcceptPopupError] = useState<string>('');

  const unassignedOpenOrders = useMemo(() => {
    return orders.filter((o) => isOrderOpenForRiderAccept(o));
  }, [orders]);

  const viewerIsActiveEligible =
    selectedBoyId === 'all'
      ? activeRidersList.length > 0
      : isActiveRider(selectedBoyRecord);

  // Automatic broadcast popup for active riders on new unassigned orders
  const liveBroadcastOrder = useMemo(() => {
    if (!effectiveAcceptConfig.enabled) return null;
    if (manualOpenOfferId) {
      const explicit = unassignedOpenOrders.find((o) => o.id === manualOpenOfferId);
      if (explicit) return explicit;
    }
    if (!effectiveAcceptConfig.autoBroadcastNewOrders) return null;
    if (!viewerIsActiveEligible) return null;

    return (
      unassignedOpenOrders.find((o) => {
        if (sessionDismissedOrderIds.includes(o.id)) return false;
        if (rejectedLocalKeys.has(`${o.id}::${viewerScopeKey}`)) return false;
        if (
          selectedBoyId !== 'all' &&
          Array.isArray(o.rejectedRiderIds) &&
          o.rejectedRiderIds.includes(selectedBoyId)
        ) {
          return false;
        }
        return true;
      }) || null
    );
  }, [
    effectiveAcceptConfig.enabled,
    effectiveAcceptConfig.autoBroadcastNewOrders,
    manualOpenOfferId,
    unassignedOpenOrders,
    viewerIsActiveEligible,
    sessionDismissedOrderIds,
    rejectedLocalKeys,
    viewerScopeKey,
    selectedBoyId,
  ]);

  // If the currently shown broadcast order gets accepted by ANY rider via Firestore sync, close & silence immediately
  useEffect(() => {
    if (manualOpenOfferId && !unassignedOpenOrders.some((o) => o.id === manualOpenOfferId)) {
      stopRiderPopupRingtone();
      setManualOpenOfferId(null);
      setAcceptPopupError('');
    }
  }, [manualOpenOfferId, unassignedOpenOrders]);

  useEffect(() => {
    if (!liveBroadcastOrder) {
      stopRiderPopupRingtone();
    }
  }, [liveBroadcastOrder]);

  const handleAcceptBroadcastOrder = async (order: Order, chosenRider: DeliveryBoy | null) => {
    setAcceptPopupError('');
    const targetRider = chosenRider || selectedBoyRecord || activeRidersList[0];
    if (!targetRider) {
      setAcceptPopupError('कृपया पहले कम से कम एक एक्टिव राइडर चुनें या जोड़ें।');
      return;
    }
    try {
      if (onAcceptOrderBroadcast) {
        await onAcceptOrderBroadcast(order, targetRider);
      } else {
        await onProgressOrderDelivery(
          order,
          order.status === 'pending' ? 'confirmed' : order.status,
          false,
          `Accepted by ${targetRider.name}`,
        );
      }
      stopRiderPopupRingtone();
      setManualOpenOfferId(null);
      setTrackedOrderId(order.id);
      showSyncToast(`ऑर्डर ${order.orderNumber} "${targetRider.name}" को स्वीकार हो गया।`);

      const pickupAddress =
        order.pickupAddress?.trim() || storeHubAddress.trim() || 'Store Hub';
      const dropAddress =
        order.dropFormattedAddress?.trim() ||
        [order.address, order.area, order.city, order.state, order.pincode]
          .filter(Boolean)
          .join(', ') ||
        'Customer address';
      const receiptText = formatDeliveryReceiptMessage({
        order: {
          ...order,
          deliveryBoyId: targetRider.id,
          deliveryBoyName: targetRider.name,
        },
        rider: targetRider,
        storeName,
        pickupAddress,
        dropAddress,
        acceptedAtIso: new Date().toISOString(),
      });
      const recipients = collectRegisteredReceiptRecipients({
        order: {
          ...order,
          deliveryBoyId: targetRider.id,
          deliveryBoyName: targetRider.name,
        },
        rider: targetRider,
        merchantWhatsapp,
        orderAutoAlertConfig,
      });
      const shouldAutoSms =
        orderAutoAlertConfig?.smsAlertsEnabled !== false && recipients.length > 0;

      setAcceptedReceipt({
        orderId: order.id,
        orderNumber: order.orderNumber,
        riderName: targetRider.name,
        receiptText,
        recipients,
        smsSending: shouldAutoSms,
        smsStatus: shouldAutoSms
          ? 'रजिस्टर्ड मोबाइल नंबरों पर डिलीवरी रसीद SMS भेजा जा रहा है…'
          : recipients.length === 0
            ? 'कोई वैध रजिस्टर्ड मोबाइल नंबर नहीं मिला।'
            : 'ऑटो SMS बंद है — नीचे SMS / WhatsApp बटन से सीधे भेजें।',
        smsSentOk: false,
        showPreview: false,
      });
      window.setTimeout(() => {
        receiptBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 120);

      if (shouldAutoSms) {
        const authToken = await auth.currentUser?.getIdToken().catch(() => undefined);
        void sendDeliveryReceiptSmsAuto({
          orderNumber: order.orderNumber,
          subject: `Delivery Receipt: ${order.orderNumber}`,
          messageText: receiptText,
          phones: recipients.map((r) => r.phone),
          authToken,
        }).then((res) => {
          setAcceptedReceipt((prev) => {
            if (!prev || prev.orderId !== order.id) return prev;
            if (res.sms.sentCount > 0) {
              return {
                ...prev,
                smsSending: false,
                smsSentOk: true,
                smsStatus: `${res.sms.sentCount} रजिस्टर्ड नंबर पर डिलीवरी रसीद SMS भेजा गया।`,
              };
            }
            return {
              ...prev,
              smsSending: false,
              smsSentOk: false,
              smsStatus: !res.sms.configured
                ? 'सर्वर SMS प्रदाता सेट नहीं है — नीचे 1-क्लिक SMS या WhatsApp बटन से रसीद तुरंत भेजें।'
                : res.sms.details || 'SMS भेजने में समस्या — नीचे 1-क्लिक बटन से भेजें।',
            };
          });
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ऑर्डर स्वीकार करने में समस्या आई।';
      setAcceptPopupError(msg);
      if (msg.includes('पहले ही')) {
        stopRiderPopupRingtone();
        setSessionDismissedOrderIds((prev) => (prev.includes(order.id) ? prev : [...prev, order.id]));
        setManualOpenOfferId(null);
        showSyncToast(msg);
      }
    }
  };

  const handleRetryAcceptedReceiptSms = async () => {
    if (!acceptedReceipt || acceptedReceipt.smsSending || acceptedReceipt.recipients.length === 0) {
      return;
    }
    const snapshot = acceptedReceipt;
    setAcceptedReceipt((prev) =>
      prev && prev.orderId === snapshot.orderId
        ? {
            ...prev,
            smsSending: true,
            smsStatus: 'रजिस्टर्ड नंबरों पर SMS दोबारा भेजा जा रहा है…',
          }
        : prev,
    );
    const authToken = await auth.currentUser?.getIdToken().catch(() => undefined);
    const res = await sendDeliveryReceiptSmsAuto({
      orderNumber: snapshot.orderNumber,
      subject: `Delivery Receipt: ${snapshot.orderNumber}`,
      messageText: snapshot.receiptText,
      phones: snapshot.recipients.map((r) => r.phone),
      authToken,
    });
    setAcceptedReceipt((prev) => {
      if (!prev || prev.orderId !== snapshot.orderId) return prev;
      if (res.sms.sentCount > 0) {
        return {
          ...prev,
          smsSending: false,
          smsSentOk: true,
          smsStatus: `${res.sms.sentCount} रजिस्टर्ड नंबर पर डिलीवरी रसीद SMS भेजा गया।`,
        };
      }
      return {
        ...prev,
        smsSending: false,
        smsSentOk: false,
        smsStatus: !res.sms.configured
          ? 'सर्वर SMS प्रदाता सेट नहीं है — नीचे 1-क्लिक SMS या WhatsApp बटन से रसीद तुरंत भेजें।'
          : res.sms.details || 'SMS भेजने में समस्या — नीचे 1-क्लिक बटन से भेजें।',
      };
    });
  };

  const handleDispatchCardReceiptSms = async (
    order: Order,
    receiptText: string,
    recipients: ReceiptRecipient[],
  ) => {
    if (recipients.length === 0) {
      setCardSmsStatusMap((prev) => ({
        ...prev,
        [order.id]: {
          sending: false,
          ok: false,
          text: 'कोई वैध रजिस्टर्ड मोबाइल नंबर नहीं मिला।',
        },
      }));
      return;
    }
    setCardSmsStatusMap((prev) => ({
      ...prev,
      [order.id]: {
        sending: true,
        ok: false,
        text: 'रजिस्टर्ड मोबाइल नंबरों पर SMS भेजा जा रहा है…',
      },
    }));
    const authToken = await auth.currentUser?.getIdToken().catch(() => undefined);
    const res = await sendDeliveryReceiptSmsAuto({
      orderNumber: order.orderNumber,
      subject: `Delivery Receipt: ${order.orderNumber}`,
      messageText: receiptText,
      phones: recipients.map((r) => r.phone),
      authToken,
    });
    setCardSmsStatusMap((prev) => ({
      ...prev,
      [order.id]:
        res.sms.sentCount > 0
          ? {
              sending: false,
              ok: true,
              text: `${res.sms.sentCount} रजिस्टर्ड नंबर पर डिलीवरी रसीद SMS भेजा गया।`,
            }
          : {
              sending: false,
              ok: false,
              text: !res.sms.configured
                ? 'सर्वर SMS प्रदाता सेट नहीं है — नीचे 1-क्लिक SMS या WhatsApp बटन से भेजें।'
                : res.sms.details || 'SMS भेजने में समस्या आई।',
            },
    }));
  };

  const handleCopyReceiptText = async (orderId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReceiptOrderId(orderId);
      window.setTimeout(() => {
        setCopiedReceiptOrderId((prev) => (prev === orderId ? null : prev));
      }, 2000);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  const handleRejectBroadcastOrder = async (order: Order, chosenRider: DeliveryBoy | null) => {
    stopRiderPopupRingtone();
    markOrderRejectedLocally(order.id, viewerScopeKey);
    setRejectedLocalKeys(readLocallyRejectedOrderKeys());
    setSessionDismissedOrderIds((prev) => (prev.includes(order.id) ? prev : [...prev, order.id]));
    setManualOpenOfferId(null);
    setAcceptPopupError('');
    try {
      await onRejectOrderBroadcast?.(order, chosenRider || selectedBoyRecord);
    } catch {
      // Non-fatal: already dismissed for this rider locally
    }
    showSyncToast(`ऑर्डर ${order.orderNumber} आपके लिए अस्वीकार किया गया।`);
  };

  const handleTimeoutBroadcastOrder = useCallback((order: Order) => {
    stopRiderPopupRingtone();
    setSessionDismissedOrderIds((prev) => (prev.includes(order.id) ? prev : [...prev, order.id]));
    setManualOpenOfferId(null);
    setAcceptPopupError('');
  }, []);

  // Active order being simulated on the GPS map (falls back to first active assigned order)
  const trackedOrder = useMemo(() => {
    if (trackedOrderId) {
      const exact = assignedOrders.find((o) => o.id === trackedOrderId);
      if (exact) return exact;
    }
    return (
      assignedOrders.find((o) => o.status === 'out_for_delivery') ||
      assignedOrders.find((o) => o.status !== 'delivered') ||
      assignedOrders[0] ||
      null
    );
  }, [assignedOrders, trackedOrderId]);

  const activeRider = useMemo(() => {
    if (trackedOrder?.deliveryBoyId) {
      const matched = deliveryBoys.find((b) => b.id === trackedOrder.deliveryBoyId);
      if (matched) return matched;
    }
    if (selectedBoyId !== 'all') {
      const matched = deliveryBoys.find((b) => b.id === selectedBoyId);
      if (matched) return matched;
    }
    return deliveryBoys[0] || null;
  }, [trackedOrder, selectedBoyId, deliveryBoys]);

  // Build origin & destination strings + exact resolved coordinates
  const originAddress =
    trackedOrder?.pickupAddress?.trim() ||
    storeHubAddress.trim() ||
    'New Delhi, Delhi 110001, India';

  const destinationAddress = useMemo(() => {
    if (customDestSubmitted.trim()) {
      return customDestSubmitted.trim();
    }
    if (trackedOrder) {
      if (trackedOrder.dropFormattedAddress?.trim()) {
        return trackedOrder.dropFormattedAddress.trim();
      }
      return [
        trackedOrder.address,
        trackedOrder.area,
        trackedOrder.city,
        trackedOrder.state,
        trackedOrder.pincode,
        'India',
      ]
        .filter(Boolean)
        .join(', ');
    }
    if (activeRider?.zone) {
      return `${activeRider.zone}, India`;
    }
    return '';
  }, [customDestSubmitted, trackedOrder, activeRider]);

  const routeOriginCoords = useMemo(() => {
    if (trackedOrder && isValidLatLng(trackedOrder.pickupLat, trackedOrder.pickupLng)) {
      return { lat: trackedOrder.pickupLat!, lng: trackedOrder.pickupLng! };
    }
    return null;
  }, [trackedOrder]);

  const routeDestCoords = useMemo(() => {
    if (customDestSubmitted.trim()) return null;
    if (trackedOrder && isValidLatLng(trackedOrder.dropLat, trackedOrder.dropLng)) {
      return { lat: trackedOrder.dropLat!, lng: trackedOrder.dropLng! };
    }
    return null;
  }, [customDestSubmitted, trackedOrder]);

  const trackedCustomerLiveCoords = useMemo(() => {
    if (customDestSubmitted.trim() || !trackedOrder) return null;
    if (trackedOrder.status === 'delivered' || trackedOrder.status === 'cancelled') return null;
    if (isValidLatLng(trackedOrder.customerLiveLat, trackedOrder.customerLiveLng)) {
      return { lat: trackedOrder.customerLiveLat!, lng: trackedOrder.customerLiveLng! };
    }
    return null;
  }, [customDestSubmitted, trackedOrder]);

  const trackedPickupMapsUrl = useMemo(
    () =>
      buildGoogleMapsPinUrl({
        lat: routeOriginCoords?.lat,
        lng: routeOriginCoords?.lng,
        address: originAddress,
      }),
    [routeOriginCoords, originAddress],
  );

  const trackedDropMapsUrl = useMemo(() => {
    const dropLat = trackedCustomerLiveCoords?.lat ?? routeDestCoords?.lat;
    const dropLng = trackedCustomerLiveCoords?.lng ?? routeDestCoords?.lng;
    return buildGoogleMapsDirectionsUrl({
      originLat: routeOriginCoords?.lat,
      originLng: routeOriginCoords?.lng,
      originAddress,
      lat: dropLat,
      lng: dropLng,
      address: destinationAddress,
    });
  }, [trackedCustomerLiveCoords, routeDestCoords, routeOriginCoords, originAddress, destinationAddress]);

  const destinationLabel = customDestSubmitted
    ? 'Custom Simulation Drop-off'
    : trackedOrder
      ? `${trackedOrder.customerName} (${trackedOrder.orderNumber})`
      : activeRider
        ? `${activeRider.zone} Dispatch Zone`
        : 'Delivery Destination';

  const destinationSubtext = customDestSubmitted
    ? customDestSubmitted
    : trackedOrder
      ? `${trackedOrder.dropFormattedAddress || `${trackedOrder.address}, ${trackedOrder.city || ''} ${trackedOrder.pincode}`} · ${
          trackedOrder.balanceDue > 0 ? `COD ${formatINR(trackedOrder.balanceDue)}` : 'Prepaid'
        }`
      : activeRider
        ? `Assigned zone for ${activeRider.name}`
        : '';

  const handleRouteResolved = useCallback(
    (data: ComputedRouteData | null, errorMsg: string | null) => {
      setRouteData(data);
      setRouteError(errorMsg);
      setProgress(0);
      setIsHubCharging(false);
      setChargeBoost(0);
      setIsSimulating(Boolean(data));
    },
    [],
  );

  const handleToggleHubCharging = useCallback(() => {
    setIsHubCharging((prev) => {
      if (prev) return false;
      setIsSimulating(false);
      setProgress(0);
      return true;
    });
  }, []);

  const handleTriggerSparkBurst = useCallback(() => {
    getOrUnlockBatteryAudioContext();
    if (soundAlertsEnabled) {
      playHighVoltageSparkSound();
    }
    setSparkBurstNonce((n) => n + 1);
    setIsSparkBursting(true);
    if (isHubCharging) {
      setChargeBoost((prev) => Math.min(90, prev + 4));
    }
    if (sparkTimerRef.current !== null) {
      window.clearTimeout(sparkTimerRef.current);
    }
    sparkTimerRef.current = window.setTimeout(() => {
      setIsSparkBursting(false);
      sparkTimerRef.current = null;
    }, 900);
  }, [isHubCharging, soundAlertsEnabled]);

  useEffect(() => {
    return () => {
      if (sparkTimerRef.current !== null) {
        window.clearTimeout(sparkTimerRef.current);
      }
    };
  }, []);

  // Fetch live weather & precipitation conditions once per resolved route midpoint
  const routeMidpointKey = useMemo(() => {
    if (!routeData || routeData.path.length === 0) return '';
    const mid = routeData.path[Math.floor(routeData.path.length / 2)];
    return `${mid.lat.toFixed(3)},${mid.lng.toFixed(3)}`;
  }, [routeData]);

  useEffect(() => {
    if (!routeMidpointKey) {
      setRouteWeather(null);
      setWeatherLoading(false);
      return;
    }

    const [latStr, lngStr] = routeMidpointKey.split(',');
    const controller = new AbortController();
    setWeatherLoading(true);

    fetch(`/api/weather/route-conditions?lat=${encodeURIComponent(latStr)}&lng=${encodeURIComponent(lngStr)}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const payload = (await res.json().catch(() => null)) as
          | (RouteWeatherData & { quotaExceeded?: boolean; error?: string })
          | null;
        if (res.status === 429 || payload?.quotaExceeded) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (!res.ok || !payload || !payload.conditionText) {
          return null;
        }
        return payload as RouteWeatherData;
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          setRouteWeather(data);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRouteWeather(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setWeatherLoading(false);
        }
      });

    return () => controller.abort();
  }, [routeMidpointKey]);

  // Client-side GPS movement loop along fetched Google Maps route path (zero extra API calls)
  useEffect(() => {
    if (!isSimulating || !routeData) return;

    const tickMs = 100;
    const profileSpeedKmh = SPEED_PROFILES[speedProfile].speedKmh;
    // Scale simulated motion directly by selected speed profile (25 km/h City Traffic vs 60 km/h Expressway)
    // At 1x playback, City Traffic (25 km/h) completes the route in ~36s; Expressway (60 km/h) is 2.4x faster (~15s).
    const baseTripMs = 36000 * (25 / profileSpeedKmh);
    const stepPerTick = (tickMs / baseTripMs) * simSpeed;

    const timer = window.setInterval(() => {
      setProgress((prev) => {
        const next = prev + stepPerTick;
        if (next >= 1) {
          setIsSimulating(false);
          return 1;
        }
        return next;
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [isSimulating, routeData, speedProfile, simSpeed]);

  // Simulate battery charging smoothly up toward 100% scaled by 1x–5x multiplier while docked at the Delivery Hub
  useEffect(() => {
    if (!isHubCharging) return;
    const chargeTimer = window.setInterval(() => {
      setChargeBoost((prev) => Math.min(90, prev + chargeSpeedMultiplier));
    }, 250);
    return () => window.clearInterval(chargeTimer);
  }, [isHubCharging, chargeSpeedMultiplier]);

  const liveTelemetry = useMemo(() => {
    if (!routeData) return null;
    const { position, heading } = interpolateAlongPath(routeData, progress);
    const totalKm = routeData.distanceMeters / 1000;
    const remainingKm = Math.max(0, totalKm * (1 - progress));
    const profileConfig = SPEED_PROFILES[speedProfile];
    const etaMins =
      progress >= 0.99
        ? 0
        : Math.max(1, Math.ceil((remainingKm / profileConfig.speedKmh) * 60));
    const variance = speedProfile === 'city' ? 3 : 4;
    const currentSpeedKmh =
      !isSimulating || progress >= 1
        ? 0
        : Math.round(profileConfig.speedKmh + Math.sin(progress * 28) * variance);

    let stage = 'Ready at Store Hub';
    if (isHubCharging) stage = 'Charging at Hub Station';
    else if (progress >= 0.99) stage = 'Arrived at Drop-off';
    else if (progress >= 0.85) stage = 'Approaching Customer';
    else if (progress > 0.02) stage = `En Route · ${profileConfig.label}`;

    return {
      position,
      heading,
      totalKm,
      remainingKm,
      etaMins,
      currentSpeedKmh,
      stage,
    };
  }, [routeData, progress, isSimulating, isHubCharging, speedProfile]);

  const lastRiderSyncRef = useRef<{ orderId: string; lat: number; lng: number; time: number } | null>(null);
  const geofenceTriggeredRef = useRef<Set<string>>(new Set());
  const arrivalTriggeredRef = useRef<Set<string>>(new Set());

  // Throttled sync of rider live GPS coordinates to Firestore while order is active
  useEffect(() => {
    if (
      !onSyncRiderLiveLocation ||
      !trackedOrder ||
      !liveTelemetry ||
      customDestSubmitted.trim() ||
      trackedOrder.status === 'delivered' ||
      trackedOrder.status === 'cancelled'
    ) {
      return;
    }
    const now = Date.now();
    const prev = lastRiderSyncRef.current;
    const elapsedMs = prev && prev.orderId === trackedOrder.id ? now - prev.time : Infinity;
    const movedMeters =
      prev && prev.orderId === trackedOrder.id
        ? calcDistanceMeters({ lat: prev.lat, lng: prev.lng }, liveTelemetry.position)
        : Infinity;

    if (elapsedMs >= 12000 || movedMeters >= 100) {
      lastRiderSyncRef.current = {
        orderId: trackedOrder.id,
        lat: liveTelemetry.position.lat,
        lng: liveTelemetry.position.lng,
        time: now,
      };
      onSyncRiderLiveLocation(trackedOrder, liveTelemetry.position);
    }
  }, [onSyncRiderLiveLocation, trackedOrder, liveTelemetry, customDestSubmitted]);

  // Automated 500m geofence radius alert -> notify customer when rider is within 500 meters
  useEffect(() => {
    if (
      !onTriggerGeofenceAlert ||
      !trackedOrder ||
      customDestSubmitted.trim() ||
      trackedOrder.status === 'delivered' ||
      trackedOrder.status === 'cancelled' ||
      trackedOrder.riderArrivedAtDrop ||
      trackedOrder.geofenceAlertSent
    ) {
      return;
    }
    if (geofenceTriggeredRef.current.has(trackedOrder.id)) return;
    if (!liveTelemetry || !routeDestCoords) return;

    const distMeters = computeGeofenceDistanceMeters(
      liveTelemetry.position,
      routeDestCoords,
    );
    if (isWithinGeofenceRadius(distMeters, GEOFENCE_ALERT_RADIUS_METERS)) {
      geofenceTriggeredRef.current.add(trackedOrder.id);
      void onTriggerGeofenceAlert(trackedOrder, distMeters, liveTelemetry.position);
      showSyncToast(
        `500m Geofence Alert: ${trackedOrder.orderNumber} (~${Math.round(distMeters)}m दूर) — ग्राहक को सूचित किया गया।`,
      );
    }
  }, [onTriggerGeofenceAlert, trackedOrder, liveTelemetry, routeDestCoords, customDestSubmitted]);

  // Automatically trigger buyer doorbell + OTP popup when rider reaches exact drop location
  useEffect(() => {
    if (
      !onTriggerRiderArrival ||
      !trackedOrder ||
      customDestSubmitted.trim() ||
      trackedOrder.status === 'delivered' ||
      trackedOrder.status === 'cancelled' ||
      trackedOrder.riderArrivedAtDrop
    ) {
      return;
    }
    if (arrivalTriggeredRef.current.has(trackedOrder.id)) return;

    const nearDropByMeters =
      liveTelemetry && routeDestCoords
        ? calcDistanceMeters(liveTelemetry.position, routeDestCoords) <= 120
        : false;
    if (progress >= 0.98 || nearDropByMeters) {
      arrivalTriggeredRef.current.add(trackedOrder.id);
      onTriggerRiderArrival(trackedOrder, liveTelemetry?.position ?? null);
    }
  }, [onTriggerRiderArrival, trackedOrder, progress, liveTelemetry, routeDestCoords, customDestSubmitted]);

  const riderBatteryPercent = useMemo(
    () =>
      computeSimulatedBatteryPercent(
        selectedMarkerIcon,
        progress,
        routeData ? routeData.distanceMeters / 1000 : 0,
        chargeBoost,
        isHubCharging,
      ),
    [selectedMarkerIcon, progress, routeData, chargeBoost, isHubCharging],
  );
  const isRiderLowBatteryAlert = Boolean(
    routeData && !isHubCharging && riderBatteryPercent < 20,
  );

  const resolvedMerchantWhatsapp = useMemo(
    () => (merchantWhatsapp || '').trim() || '919810045678',
    [merchantWhatsapp],
  );

  const handleMarkMerchantNotified = useCallback(() => {
    const timeLabel = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setLowBatteryWaNotifiedAt(timeLabel);
  }, []);

  const lowBatteryWhatsappHref = useMemo(
    () =>
      buildWhatsAppLink(
        resolvedMerchantWhatsapp,
        buildLowBatteryWhatsAppMessage({
          storeLabel: storeName,
          riderName: activeRider?.name || 'Delivery Rider',
          riderPhone: activeRider?.phone || '',
          riderVehicle: activeRider?.vehicleNo || activeMarkerMeta.badgeText,
          batteryPercent: riderBatteryPercent,
          orderNumber: trackedOrder?.orderNumber,
          position: liveTelemetry?.position ?? null,
          remainingKm: liveTelemetry?.remainingKm ?? null,
          etaMins: liveTelemetry?.etaMins ?? null,
        }),
      ),
    [
      resolvedMerchantWhatsapp,
      storeName,
      activeRider,
      activeMarkerMeta.badgeText,
      riderBatteryPercent,
      trackedOrder?.orderNumber,
      liveTelemetry,
    ],
  );

  const cashInHand = useMemo(
    () =>
      assignedOrders
        .filter(
          (o) =>
            o.status === 'delivered' &&
            (o.paymentMethod === 'cod' || o.paymentMethod === 'partial'),
        )
        .reduce(
          (sum, o) =>
            sum +
            (o.paymentMethod === 'cod' ? o.grandTotal : o.grandTotal - o.amountPaid + o.balanceDue),
          0,
        ),
    [assignedOrders],
  );

  const pendingToCollect = useMemo(
    () =>
      assignedOrders
        .filter((o) => o.status !== 'delivered' && o.balanceDue > 0)
        .reduce((sum, o) => sum + o.balanceDue, 0),
    [assignedOrders],
  );

  const ratingSummary = useMemo(() => {
    const rated = assignedOrders.filter(
      (o) => o.status === 'delivered' && typeof o.customerRating === 'number' && o.customerRating >= 1,
    );
    if (rated.length === 0) return { avg: 0, count: 0 };
    const total = rated.reduce((sum, o) => sum + (o.customerRating || 0), 0);
    return { avg: total / rated.length, count: rated.length };
  }, [assignedOrders]);

  const riderRatingStats = useMemo(() => {
    const acc: Record<string, { sum: number; count: number }> = {};
    orders.forEach((o) => {
      if (
        o.status === 'delivered' &&
        o.deliveryBoyId &&
        typeof o.customerRating === 'number' &&
        o.customerRating >= 1
      ) {
        const cur = acc[o.deliveryBoyId] || { sum: 0, count: 0 };
        acc[o.deliveryBoyId] = { sum: cur.sum + o.customerRating, count: cur.count + 1 };
      }
    });
    const result: Record<string, { avg: number; count: number }> = {};
    Object.keys(acc).forEach((boyId) => {
      result[boyId] = { avg: acc[boyId].sum / acc[boyId].count, count: acc[boyId].count };
    });
    return result;
  }, [orders]);

  const handleSaveRating = async (order: Order) => {
    const score = ratingDrafts[order.id] ?? order.customerRating ?? 5;
    const comment = (feedbackDrafts[order.id] ?? order.customerFeedback ?? '').trim();
    if (score < 1 || score > 5) return;
    setSavingFeedbackId(order.id);
    try {
      await onSaveDeliveryFeedback(order, score, comment);
      setEditingFeedback((prev) => ({ ...prev, [order.id]: false }));
    } finally {
      setSavingFeedbackId(null);
    }
  };

  const handleDeliverWithOtp = async (order: Order, otpOverride?: string) => {
    const entered = (otpOverride ?? otpInputs[order.id] ?? '').trim();
    if (order.deliveryOtp && entered !== order.deliveryOtp) {
      setOtpErrors((prev) => ({
        ...prev,
        [order.id]: 'OTP mismatch. Ask the customer for their 4-digit delivery OTP and try again.',
      }));
      return;
    }
    if (onSavePodSignature && !order.podPhotoDataUrl && !order.podSignatureDataUrl) {
      setOtpErrors((prev) => ({
        ...prev,
        [order.id]: 'Delivery proof required: capture a photo proof or recipient signature before marking delivered.',
      }));
      setPodOpenCamera(true);
      setPodOrder(order);
      return;
    }
    setOtpErrors((prev) => ({ ...prev, [order.id]: '' }));
    await dispatchProgressOrderDelivery(
      order,
      'delivered',
      order.balanceDue > 0,
      `Delivered & verified with OTP`,
    );
  };

  const handleQrScanResult = (
    result: ParsedScanResult,
  ): { ok: boolean; message: string } => {
    const normalize = (v?: string) => (v || '').trim().replace(/\s+/g, '').toUpperCase();

    // 1. Targeted order OTP scan
    if (scannerState.targetOrderId) {
      const target = assignedOrders.find((o) => o.id === scannerState.targetOrderId);
      if (!target) {
        return { ok: false, message: 'Target order not found in active deliveries.' };
      }
      if (result.kind === 'otp' && result.otp) {
        setOtpInputs((prev) => ({ ...prev, [target.id]: result.otp! }));
        if (target.deliveryOtp && result.otp !== target.deliveryOtp) {
          setOtpErrors((prev) => ({
            ...prev,
            [target.id]: `Scanned OTP ${result.otp} does not match order ${target.orderNumber}.`,
          }));
          return {
            ok: false,
            message: `Scanned OTP ${result.otp} does not match ${target.orderNumber}.`,
          };
        }
        setOtpErrors((prev) => ({ ...prev, [target.id]: '' }));
        setScannerNotice(`Verified OTP ${result.otp} scanned for Order ${target.orderNumber}. Marked delivered.`);
        void handleDeliverWithOtp(target, result.otp);
        return { ok: true, message: `OTP ${result.otp} verified for ${target.orderNumber}!` };
      }
      const scannedNorm = normalize(result.code || result.raw);
      if (
        normalize(target.awbNumber) === scannedNorm ||
        normalize(target.orderNumber) === scannedNorm
      ) {
        setScannerNotice(`Waybill matched Order ${target.orderNumber}.`);
        return { ok: true, message: `Waybill confirmed for ${target.orderNumber}!` };
      }
      return { ok: false, message: `Scanned code does not match ${target.orderNumber}.` };
    }

    // 2. Global OTP scan (e.g., from buyer's QR popup: VYAPAR_OTP:VB-101:4821)
    if (result.kind === 'otp' && result.otp) {
      const matchedOrder =
        (result.orderNumber
          ? assignedOrders.find(
              (o) => normalize(o.orderNumber) === normalize(result.orderNumber),
            )
          : undefined) ||
        assignedOrders.find(
          (o) =>
            o.status !== 'delivered' &&
            o.status !== 'cancelled' &&
            o.deliveryOtp === result.otp,
        );

      if (!matchedOrder) {
        return {
          ok: false,
          message: `No active order matches OTP ${result.otp}. Check order assignment or try Waybill mode.`,
        };
      }

      setTrackedOrderId(matchedOrder.id);
      setOtpInputs((prev) => ({ ...prev, [matchedOrder.id]: result.otp! }));
      setOtpErrors((prev) => ({ ...prev, [matchedOrder.id]: '' }));
      setScannerNotice(`OTP ${result.otp} matched Order ${matchedOrder.orderNumber}!`);
      window.setTimeout(() => {
        document
          .getElementById(`rider-order-${matchedOrder.id}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
      return { ok: true, message: `Matched Order ${matchedOrder.orderNumber} with OTP ${result.otp}!` };
    }

    // 3. Global Waybill / AWB barcode or Order # scan
    const codeNorm = normalize(result.code || result.raw);
    const matchedByWaybill = assignedOrders.find(
      (o) =>
        (o.awbNumber && normalize(o.awbNumber) === codeNorm) ||
        normalize(o.orderNumber) === codeNorm ||
        (o.awbNumber && normalize(o.awbNumber).includes(codeNorm)) ||
        (codeNorm.length >= 4 && normalize(o.orderNumber).includes(codeNorm)),
    );

    if (!matchedByWaybill) {
      return {
        ok: false,
        message: `No assigned order found for Waybill / Order # "${result.code || result.raw}".`,
      };
    }

    setTrackedOrderId(matchedByWaybill.id);
    setScannerNotice(
      `Waybill matched Order ${matchedByWaybill.orderNumber}${matchedByWaybill.awbNumber ? ` (AWB ${matchedByWaybill.awbNumber})` : ''}.`,
    );
    window.setTimeout(() => {
      document
        .getElementById(`rider-order-${matchedByWaybill.id}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
    return {
      ok: true,
      message: `Opened Order ${matchedByWaybill.orderNumber}!`,
    };
  };

  const handleCreateBoy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || phone.trim().length < 10) return;
    await onAddDeliveryBoy({
      name: name.trim(),
      phone: phone.trim(),
      vehicleNo: vehicleNo.trim(),
      zone: zone.trim() || 'Local Zone',
    });
    setName('');
    setPhone('');
    setVehicleNo('');
    setZone('');
  };

  const handleSimulateCustomAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customDestDraft.trim()) return;
    setCustomDestSubmitted(customDestDraft.trim());
  };

  return (
    <div className="space-y-6">
      {syncToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-4 z-50 rounded-xl border border-emerald-700 bg-emerald-950 px-4 py-2.5 text-xs font-semibold text-white shadow-lg"
        >
          {syncToast}
        </div>
      )}

      {/* Unassigned Broadcast Orders Strip for Active Riders */}
      {effectiveAcceptConfig.enabled && unassignedOpenOrders.length > 0 && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4 animate-pulse" />
            </div>
            <div className="min-w-0">
              <p className="font-bold text-emerald-950">
                {unassignedOpenOrders.length} New Order{unassignedOpenOrders.length === 1 ? '' : 's'} Available to Accept
              </p>
              <p className="text-[11px] text-emerald-800">
                {activeRidersList.length} active rider{activeRidersList.length === 1 ? '' : 's'} · Popup closes for others as soon as one rider accepts
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {unassignedOpenOrders.slice(0, 2).map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  setAcceptPopupError('');
                  setManualOpenOfferId(o.id);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-900 whitespace-nowrap"
              >
                <BellRing className="w-3.5 h-3.5" />
                Open {o.orderNumber}
              </button>
            ))}
          </div>
        </div>
      )}

      {!isOnline && (
        <div
          role="status"
          aria-live="polite"
          data-testid="delivery-offline-banner"
          className="flex items-center gap-3 px-4 py-3 rounded-xl border border-rose-300 bg-rose-50 text-rose-950"
        >
          <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
            <WifiOff className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold leading-snug">
              You are offline — No internet connection
              {offlineQueue.length > 0 ? ` (${offlineQueue.length} queued)` : ''}
            </p>
            <p className="text-[11px] text-rose-800 mt-0.5">
              Status updates and POD signatures are saved on this device and will auto-sync silently once you are back online.
            </p>
          </div>
        </div>
      )}

      {serviceBookings && onUpdateServiceBooking && (canManageServices || serviceBookings.length > 0) && (
        <TechnicianServiceJobsSection
          bookings={serviceBookings}
          deliveryBoys={deliveryBoys}
          storeName={storeName || 'Store'}
          storeLat={storeLat}
          storeLng={storeLng}
          storeHubAddress={storeHubAddress}
          canManageServices={Boolean(canManageServices)}
          onUpdateBooking={onUpdateServiceBooking}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-stone-900">Delivery Boy App &amp; Live GPS Tracking</h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Live rider GPS tracking, install &amp; share on mobile/tablet/desktop, and deliver products from any website.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onCreateExternalDeliveryOrder && (
            <button
              type="button"
              onClick={() => setExternalModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-stone-900 text-white rounded-lg hover:bg-stone-800 whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-300" />
              Deliver Any Website Product
            </button>
          )}

          <button
            type="button"
            onClick={() => setDownloadModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-900 text-white rounded-lg hover:bg-emerald-950 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Install &amp; Share App</span>
            <Share2 className="w-3.5 h-3.5" />
          </button>

          <select
            value={selectedBoyId}
            onChange={(e) => {
              setSelectedBoyId(e.target.value);
              setCustomDestSubmitted('');
            }}
            className="px-3.5 py-2 text-xs font-medium bg-white border border-stone-200 rounded-lg"
          >
            <option value="all">All Delivery Boys ({deliveryBoys.length})</option>
            {deliveryBoys.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} — {b.zone}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Rider KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500">Assigned Shipments</p>
          <p className="text-2xl font-bold text-stone-900 mt-1">{assignedOrders.length}</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500">Pending COD / Balance to Collect</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">{formatINR(pendingToCollect)}</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500">Delivered Orders Collected</p>
          <p className="text-2xl font-bold text-emerald-900 mt-1">{formatINR(cashInHand)}</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500">Customer Rating Score</p>
          <div className="flex items-baseline gap-2 mt-1">
            <p className="text-2xl font-bold text-stone-900 inline-flex items-center gap-1.5">
              <Star className="w-5 h-5 fill-amber-400 text-amber-500 shrink-0" />
              {ratingSummary.count > 0 ? `${ratingSummary.avg.toFixed(1)} / 5` : '—'}
            </p>
            <span className="text-[11px] text-stone-400">
              {ratingSummary.count > 0
                ? `${ratingSummary.count} rated`
                : 'No ratings yet'}
            </span>
          </div>
        </div>
      </div>

      {/* Live GPS Map Tracking Simulation Console */}
      <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-900 text-white flex items-center justify-center shrink-0">
              <Navigation className="w-4 h-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-stone-900">
                  Live Rider GPS Route Simulation
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                  <Radio className={`w-3 h-3 ${isSimulating ? 'animate-pulse' : ''}`} />
                  {liveTelemetry ? liveTelemetry.stage : routeLoading ? 'Computing Route…' : 'Idle'}
                </span>

                {/* Live Weather Condition Badge */}
                {weatherLoading && !routeWeather ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-stone-200 bg-stone-50 text-[11px] font-medium text-stone-500">
                    <Cloud className="w-3 h-3 animate-pulse" />
                    Checking weather…
                  </span>
                ) : routeWeather ? (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg border text-[11px] font-semibold tabular-nums ${
                      routeWeather.precipitationRisk === 'severe'
                        ? 'border-rose-200 bg-rose-50 text-rose-900'
                        : routeWeather.hasPrecipitationWarning
                          ? 'border-amber-200 bg-amber-50 text-amber-900'
                          : 'border-stone-200 bg-stone-50 text-stone-800'
                    }`}
                    title={`Feels like ${routeWeather.feelsLikeC ?? routeWeather.temperatureC ?? '--'}°C · Humidity ${routeWeather.humidity ?? '--'}% · Wind ${routeWeather.windKmh ?? '--'} km/h`}
                  >
                    {routeWeather.iconUri ? (
                      <img
                        src={routeWeather.iconUri}
                        alt={routeWeather.conditionText}
                        className="w-3.5 h-3.5 object-contain shrink-0"
                      />
                    ) : (
                      renderWeatherBadgeIcon(routeWeather, 'w-3.5 h-3.5 shrink-0')
                    )}
                    <span>
                      {routeWeather.temperatureC !== null ? `${routeWeather.temperatureC}°C · ` : ''}
                      {routeWeather.conditionText}
                    </span>
                    {routeWeather.precipProbabilityPercent > 0 && (
                      <span className="opacity-80">
                        ({routeWeather.precipProbabilityPercent}% {routeWeather.precipType.toLowerCase()})
                      </span>
                    )}
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-stone-500 mt-0.5">
                {activeRider ? `${activeRider.name} (${activeRider.vehicleNo || activeMarkerMeta.badgeText})` : 'Rider'} ·{' '}
                {destinationLabel}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {assignedOrders.length > 0 && (
              <select
                value={customDestSubmitted ? '__custom__' : trackedOrder?.id || ''}
                onChange={(e) => {
                  if (e.target.value === '__custom__') return;
                  setCustomDestSubmitted('');
                  setTrackedOrderId(e.target.value);
                }}
                className="px-3 py-1.5 text-xs bg-stone-50 border border-stone-200 rounded-lg text-stone-800"
              >
                {assignedOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderNumber} · {o.customerName} ({o.pincode})
                  </option>
                ))}
                {customDestSubmitted && <option value="__custom__">Custom Drop-off Address</option>}
              </select>
            )}

            <button
              type="button"
              disabled={!routeData}
              onClick={() => {
                getOrUnlockBatteryAudioContext();
                setIsHubCharging(false);
                if (progress >= 0.99) setProgress(0);
                setIsSimulating((s) => !s);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-900 text-white rounded-lg hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
            >
              {isSimulating ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {isSimulating ? 'Pause GPS' : progress >= 0.99 ? 'Play Again' : 'Start GPS'}
            </button>

            <button
              type="button"
              disabled={!routeData}
              data-testid="replay-route-btn"
              onClick={() => {
                getOrUnlockBatteryAudioContext();
                setIsHubCharging(false);
                setChargeBoost(0);
                setProgress(0);
                setIsSimulating(true);
              }}
              title="Restart the simulated GPS route animation from the beginning"
              aria-label="Replay Route"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold border border-emerald-200 bg-emerald-50 text-emerald-900 rounded-lg hover:bg-emerald-100 disabled:opacity-40 whitespace-nowrap transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Replay Route
            </button>

            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={!routeData}
                onClick={handleToggleHubCharging}
                title={
                  isHubCharging
                    ? 'Unplug rider from Delivery Hub Charging Station'
                    : 'Dock & plug rider into Delivery Hub Charging Station'
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold border rounded-lg whitespace-nowrap transition-colors disabled:opacity-40 ${
                  isHubCharging
                    ? 'border-emerald-800 bg-emerald-900 text-white shadow-sm'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                {isHubCharging ? (
                  <Zap className="w-3.5 h-3.5 text-amber-300 fill-amber-300 animate-gps-bolt" />
                ) : (
                  <PlugZap className="w-3.5 h-3.5 text-emerald-800" />
                )}
                <span>{isHubCharging ? 'Charging at Hub' : 'Hub Charger'}</span>
              </button>

              {isHubCharging && (
                <label
                  title="Adjust hub battery charging speed multiplier (1x to 5x)"
                  className="inline-flex items-center gap-2 px-2.5 py-1 border border-emerald-200 bg-emerald-50/90 rounded-lg text-[11px] font-semibold text-emerald-950 whitespace-nowrap"
                >
                  <span className="text-emerald-800">Charge Speed</span>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    step={1}
                    value={chargeSpeedMultiplier}
                    onChange={(e) => setChargeSpeedMultiplier(Number(e.target.value))}
                    aria-label="Battery charging speed multiplier"
                    className="w-16 sm:w-20 accent-emerald-800 cursor-pointer"
                  />
                  <span className="font-mono tabular-nums text-emerald-900 w-5 text-right">
                    {chargeSpeedMultiplier}x
                  </span>
                </label>
              )}

              <button
                type="button"
                disabled={!routeData}
                onClick={handleTriggerSparkBurst}
                title="Trigger high-voltage spark burst directly on the delivery hub charging terminal"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold border rounded-lg whitespace-nowrap transition-all disabled:opacity-40 ${
                  isSparkBursting
                    ? 'border-amber-500 bg-amber-400 text-stone-950 shadow-[0_0_12px_rgba(251,191,36,0.8)] scale-105'
                    : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                }`}
              >
                <Zap
                  className={`w-3.5 h-3.5 ${
                    isSparkBursting
                      ? 'text-stone-950 fill-stone-950 animate-gps-bolt'
                      : 'text-amber-600 fill-amber-400'
                  }`}
                />
                <span>Spark Burst</span>
              </button>

              <button
                type="button"
                onClick={() => setScannerState({ open: true, mode: 'auto' })}
                title="Scan customer Delivery OTP QR or Waybill barcode with camera"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold border border-emerald-700 bg-emerald-900 text-white hover:bg-emerald-950 rounded-lg whitespace-nowrap transition-colors"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>Scan OTP / Waybill</span>
              </button>

              <button
                type="button"
                onClick={() => setBatteryHistoryOpen(true)}
                title="View 24-hour battery discharge and charging history chart"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold border border-stone-200 bg-white text-stone-700 hover:bg-stone-50 rounded-lg whitespace-nowrap transition-colors"
              >
                <History className="w-3.5 h-3.5 text-emerald-800" />
                <span>24h Battery</span>
              </button>

              {isRiderLowBatteryAlert && (
                <a
                  href={lowBatteryWhatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleMarkMerchantNotified}
                  title="Send instant low-battery (<20%) WhatsApp alert to merchant"
                  className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-stone-950 shadow-sm whitespace-nowrap transition-colors animate-wa-low-battery-pulse"
                >
                  <span className="relative inline-flex items-center justify-center shrink-0">
                    <span className="absolute -inset-1 rounded-full bg-white/60 animate-ping" />
                    <MessageCircle className="relative w-3.5 h-3.5 shrink-0" />
                  </span>
                  <span>
                    {lowBatteryWaNotifiedAt
                      ? `Notified (${lowBatteryWaNotifiedAt})`
                      : 'WhatsApp Merchant'}
                  </span>
                </a>
              )}
            </div>

            {/* Speed Profile Selector: City Traffic (25 km/h) vs Expressway (60 km/h) */}
            <div
              className="inline-flex items-center border border-stone-200 rounded-lg overflow-hidden text-xs"
              role="group"
              aria-label="Speed profile"
            >
              {(['city', 'expressway'] as const).map((key) => {
                const prof = SPEED_PROFILES[key];
                const active = speedProfile === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSpeedProfile(key)}
                    className={`px-2.5 py-1.5 font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-emerald-900 text-white'
                        : 'bg-white text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    {prof.label} ({prof.speedKmh} km/h)
                  </button>
                );
              })}
            </div>

            <div className="inline-flex items-center border border-stone-200 rounded-lg overflow-hidden text-xs">
              {([1, 2, 4] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setSimSpeed(spd)}
                  className={`px-2 py-1.5 font-mono font-semibold ${
                    simSpeed === spd
                      ? 'bg-stone-900 text-white'
                      : 'bg-white text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setFollowRider((f) => !f)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border rounded-lg whitespace-nowrap ${
                followRider
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                  : 'border-stone-200 text-stone-700 hover:bg-stone-50'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              Follow
            </button>

            <button
              type="button"
              disabled={!routeData}
              onClick={() => setRecenterSignal((c) => c + 1)}
              className="px-2.5 py-1.5 text-xs font-medium border border-stone-200 rounded-lg text-stone-700 hover:bg-stone-50 disabled:opacity-40 whitespace-nowrap"
            >
              Fit Route
            </button>

            <button
              type="button"
              onClick={() => setCustomizePanelOpen((open) => !open)}
              aria-expanded={customizePanelOpen}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold border rounded-lg whitespace-nowrap transition-colors ${
                customizePanelOpen
                  ? 'border-emerald-800 bg-emerald-900 text-white'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Marker: {activeMarkerMeta.label}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                getOrUnlockBatteryAudioContext();
                setSoundAlertsEnabled((prev) => !prev);
              }}
              aria-pressed={soundAlertsEnabled}
              title={
                soundAlertsEnabled
                  ? 'Low-battery audio alert chime enabled (click to mute)'
                  : 'Low-battery audio alert chime muted (click to enable)'
              }
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border rounded-lg whitespace-nowrap transition-colors ${
                soundAlertsEnabled
                  ? 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                  : 'border-stone-200 bg-stone-100 text-stone-500 hover:bg-stone-200/70'
              }`}
            >
              {soundAlertsEnabled ? (
                <Volume2 className="w-3.5 h-3.5 text-emerald-800" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-stone-500" />
              )}
              <span>{soundAlertsEnabled ? 'Chime On' : 'Chime Muted'}</span>
            </button>
          </div>
        </div>

        {/* Merchant Live GPS Marker Customization Panel */}
        {customizePanelOpen && (
          <div className="px-5 py-4 bg-stone-50/80 border-b border-stone-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-stone-900">
                  Live GPS Marker Customization
                </h4>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Switch the live map vehicle icon between Bike, Scooter, and Drone for your fleet tracker.
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-medium">
                {savingMarkerIcon ? (
                  <span className="text-emerald-800">Saving store default…</span>
                ) : markerSavedNotice ? (
                  <span className="inline-flex items-center gap-1 text-emerald-800">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {markerSavedNotice}
                  </span>
                ) : (
                  <span className="text-stone-500">
                    {isAdmin ? 'Syncs across store & rider sessions' : 'Instant map preview'}
                  </span>
                )}
              </div>
            </div>

            <div
              className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
              role="radiogroup"
              aria-label="Live GPS marker vehicle icon"
            >
              {GPS_MARKER_OPTIONS.map((option) => {
                const selected = selectedMarkerIcon === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => void handleSelectMarkerIcon(option.id)}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-all duration-200 ${
                      selected
                        ? 'border-emerald-800 bg-white ring-2 ring-emerald-900/10 shadow-sm'
                        : 'border-stone-200 bg-white/80 hover:border-stone-300 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`relative flex items-center justify-center w-9 h-9 rounded-full border-2 border-white shadow-sm shrink-0 transition-colors ${
                          selected
                            ? 'bg-emerald-900 text-white ring-2 ring-emerald-400/50'
                            : 'bg-stone-100 text-stone-700'
                        }`}
                      >
                        {renderGpsVehicleIcon(option.id, 'w-4 h-4')}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-stone-900 truncate">
                          {option.label}
                        </p>
                        <p className="text-[11px] text-stone-500 truncate">
                          {option.modeNote}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded border shrink-0 ${
                        selected
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                          : 'bg-stone-50 text-stone-500 border-stone-200'
                      }`}
                    >
                      {selected ? 'Active' : 'Select'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Custom Test Drop-off Address Bar (Form Submit Only — Quota Safe) */}
        <form
          onSubmit={handleSimulateCustomAddress}
          className="px-5 py-2.5 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center gap-2"
        >
          <span className="text-[11px] font-medium text-stone-500 whitespace-nowrap">
            Hub: <strong className="text-stone-800">{storeName}</strong>
          </span>
          <span className="text-stone-300 hidden sm:inline">·</span>
          <input
            type="text"
            value={customDestDraft}
            onChange={(e) => setCustomDestDraft(e.target.value)}
            placeholder="Test any delivery address or pincode (e.g. Saket, New Delhi 110017)"
            className="flex-1 min-w-[220px] px-3 py-1.5 text-xs bg-white border border-stone-200 rounded-lg"
          />
          <button
            type="submit"
            disabled={!customDestDraft.trim() || routeLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-stone-900 text-white rounded-lg hover:bg-stone-800 disabled:opacity-40 whitespace-nowrap"
          >
            <Send className="w-3 h-3" />
            Simulate Route
          </button>
          {customDestSubmitted && (
            <button
              type="button"
              onClick={() => {
                setCustomDestSubmitted('');
                setCustomDestDraft('');
              }}
              className="text-xs text-stone-600 underline underline-offset-2 whitespace-nowrap"
            >
              Reset to Active Order
            </button>
          )}
        </form>

        {/* Live Precipitation Warning Banner / Clear Route Weather Strip */}
        {routeWeather && (
          routeWeather.hasPrecipitationWarning ? (
            <div
              role="alert"
              className={`px-5 py-3 border-b flex flex-wrap items-start justify-between gap-3 ${
                routeWeather.precipitationRisk === 'severe'
                  ? 'bg-rose-50 border-rose-200 text-rose-950'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                    routeWeather.precipitationRisk === 'severe'
                      ? 'bg-rose-100 text-rose-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {routeWeather.precipitationRisk === 'severe' ? (
                    <CloudLightning className="w-4 h-4" />
                  ) : (
                    <CloudRain className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/80 border border-current/20">
                      <AlertTriangle className="w-3 h-3" />
                      Live Precipitation Warning
                    </span>
                    <p className="text-xs font-bold">{routeWeather.warningTitle}</p>
                  </div>
                  <p className="text-xs leading-relaxed opacity-90">
                    {routeWeather.warningMessage}
                    {selectedMarkerIcon === 'drone' &&
                      ' Drone dispatch caution: avoid aerial flight during active rain or high gusts.'}
                  </p>
                  {routeWeather.alerts.length > 0 && (
                    <p className="text-[11px] opacity-80 pt-0.5">
                      Source:{' '}
                      <a
                        href={routeWeather.alerts[0].dataSource.authorityUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="underline font-semibold"
                      >
                        {routeWeather.alerts[0].dataSource.name}
                      </a>
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold tabular-nums shrink-0 pt-0.5">
                <span className="inline-flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5" />
                  {routeWeather.precipProbabilityPercent}% chance
                </span>
                <span>{routeWeather.precipMm.toFixed(1)} mm</span>
                {routeWeather.windKmh !== null && (
                  <span className="inline-flex items-center gap-1">
                    <Wind className="w-3.5 h-3.5" />
                    {routeWeather.windKmh} km/h
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="px-5 py-2 border-b border-emerald-100 bg-emerald-50/40 text-emerald-950 flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Droplets className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>
                  <strong className="font-semibold">Live Precipitation Monitor:</strong>{' '}
                  {routeWeather.warningMessage}
                </span>
              </span>
              <span className="text-emerald-900/75 font-medium">
                {routeWeather.windKmh !== null ? `Wind ${routeWeather.windKmh} km/h` : ''}
                {routeWeather.windKmh !== null && routeWeather.humidity !== null ? ' · ' : ''}
                {routeWeather.humidity !== null ? `Humidity ${routeWeather.humidity}%` : ''}
              </span>
            </div>
          )
        )}

        {/* Interactive Google Map Container (explicit height required per CF2) */}
        <div className="relative h-[420px] w-full bg-stone-100">
          {!GOOGLE_MAPS_API_KEY ? (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center text-stone-600 space-y-2">
              <MapPin className="w-7 h-7 text-stone-400" />
              <p className="text-sm font-semibold text-stone-900">Google Maps API Key Not Configured</p>
              <p className="text-xs text-stone-500 max-w-md">
                Configure <code className="font-mono">VITE_GOOGLE_MAPS_API_KEY</code> in your AI Studio
                Secrets to activate live Google Maps GPS route simulation.
              </p>
            </div>
          ) : (
            <APIProvider
              apiKey={GOOGLE_MAPS_API_KEY}
              language="en"
              region="IN"
              libraries={['marker', 'routes']}
            >
              <GoogleMap
                mapId="DEMO_MAP_ID"
                defaultCenter={{ lat: 0, lng: 0 }}
                defaultZoom={2}
                gestureHandling="greedy"
                streetViewControl={false}
                mapTypeControl={false}
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                className="w-full h-full"
              >
                <LiveRouteScene
                  originAddress={originAddress}
                  destinationAddress={destinationAddress}
                  originCoords={routeOriginCoords}
                  destinationCoords={routeDestCoords}
                  customerLiveCoords={trackedCustomerLiveCoords}
                  customerLiveUpdatedAt={trackedOrder?.customerLiveUpdatedAt}
                  riderName={activeRider?.name || 'Delivery Rider'}
                  riderPhone={activeRider?.phone || ''}
                  riderVehicle={activeRider?.vehicleNo || activeMarkerMeta.badgeText}
                  markerIcon={selectedMarkerIcon}
                  storeLabel={storeName}
                  merchantWhatsapp={resolvedMerchantWhatsapp}
                  orderNumber={trackedOrder?.orderNumber}
                  destinationLabel={destinationLabel}
                  destinationSubtext={destinationSubtext}
                  progress={progress}
                  isSimulating={isSimulating}
                  isHubCharging={isHubCharging}
                  chargeBoost={chargeBoost}
                  chargeSpeedMultiplier={chargeSpeedMultiplier}
                  isSparkBursting={isSparkBursting}
                  sparkBurstNonce={sparkBurstNonce}
                  soundAlertsEnabled={soundAlertsEnabled}
                  speedProfile={speedProfile}
                  simSpeed={simSpeed}
                  followRider={followRider}
                  recenterSignal={recenterSignal}
                  lowBatteryWaNotifiedAt={lowBatteryWaNotifiedAt}
                  onMarkMerchantNotified={handleMarkMerchantNotified}
                  onToggleHubCharging={handleToggleHubCharging}
                  onChangeChargeSpeed={setChargeSpeedMultiplier}
                  onTriggerSparkBurst={handleTriggerSparkBurst}
                  onOpenBatteryHistory={() => setBatteryHistoryOpen(true)}
                  onRouteResolved={handleRouteResolved}
                  onLoadingChange={setRouteLoading}
                />
              </GoogleMap>
            </APIProvider>
          )}

          {isRiderLowBatteryAlert && !routeLoading && !routeError && (
            <div
              role="alert"
              aria-live="assertive"
              className="absolute top-3 left-3 right-3 z-20 flex justify-center pointer-events-none"
            >
              <div className="pointer-events-auto max-w-2xl w-full rounded-xl border-2 bg-gradient-to-r from-red-700 via-rose-600 to-red-700 text-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 animate-gps-warning-banner backdrop-blur-sm">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="relative flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 border border-white/30 shrink-0">
                    <span className="absolute inset-0 rounded-lg bg-red-300/40 animate-ping" />
                    <BatteryWarning className="relative w-4 h-4 text-yellow-200 shrink-0" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold tracking-wide uppercase flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-yellow-200 shrink-0" />
                      <span>
                        Low Battery Warning · {activeRider?.name || 'Delivery Rider'} ({riderBatteryPercent}%)
                      </span>
                    </p>
                    <p className="text-[11px] text-rose-100 truncate">
                      GPS marker battery dropped below 20%. Plug into Delivery Hub charging dock immediately.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <a
                    href={lowBatteryWhatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleMarkMerchantNotified}
                    className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1ebe5d] text-stone-950 text-[11px] font-bold shadow-sm transition-colors animate-wa-low-battery-pulse"
                  >
                    <span className="relative inline-flex items-center justify-center shrink-0">
                      <span className="absolute -inset-1 rounded-full bg-white/60 animate-ping" />
                      <MessageCircle className="relative w-3.5 h-3.5 shrink-0" />
                    </span>
                    <span>
                      {lowBatteryWaNotifiedAt
                        ? `Alert Sent (${lowBatteryWaNotifiedAt}) · Resend`
                        : 'Notify Merchant (WhatsApp)'}
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={handleToggleHubCharging}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white text-red-700 hover:bg-rose-50 text-[11px] font-bold shadow-sm transition-colors"
                  >
                    <PlugZap className="w-3.5 h-3.5 shrink-0" />
                    <span>Plug In at Hub</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setBatteryHistoryOpen(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-950/80 border border-white/30 text-white text-[11px] font-semibold transition-colors"
                  >
                    <History className="w-3.5 h-3.5 shrink-0" />
                    <span>24h Chart</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {routeLoading && (
            <div className="absolute top-3 left-3 bg-white/95 backdrop-blur border border-stone-200 rounded-lg px-3 py-1.5 text-xs font-medium text-stone-800 shadow-sm">
              Calculating live road route…
            </div>
          )}

          {routeError && (
            <div className="absolute top-3 left-3 right-3 max-w-md bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-900 shadow-sm">
              {routeError}
            </div>
          )}
        </div>

        {/* Live Telemetry & Trip Progress Scrubber */}
        <div className="px-5 py-4 border-t border-stone-200 space-y-3 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-stone-600">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-800" />
                GPS:{' '}
                <strong className="font-mono text-stone-900">
                  {liveTelemetry
                    ? `${liveTelemetry.position.lat.toFixed(5)}, ${liveTelemetry.position.lng.toFixed(5)}`
                    : '—'}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-stone-500" />
                Speed:{' '}
                <strong
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono transition-colors ${
                    simSpeed > 2
                      ? 'bg-amber-100 text-amber-950 border border-amber-300 animate-speed-badge-pulse'
                      : 'text-stone-900'
                  }`}
                >
                  {liveTelemetry ? `${liveTelemetry.currentSpeedKmh} km/h` : '—'}
                  {simSpeed > 2 && <span className="text-[10px] font-bold">· {simSpeed}x</span>}
                </strong>
                <span className="text-stone-400">
                  ({SPEED_PROFILES[speedProfile].label})
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-stone-500" />
                Heading:{' '}
                <strong className="text-stone-900">
                  {liveTelemetry
                    ? `${compassDirection(liveTelemetry.heading)} (${Math.round(liveTelemetry.heading)}°)`
                    : '—'}
                </strong>
              </span>
              <span>
                Remaining:{' '}
                <strong className="text-stone-900">
                  {liveTelemetry
                    ? `${liveTelemetry.remainingKm.toFixed(2)} / ${liveTelemetry.totalKm.toFixed(2)} km`
                    : '—'}
                </strong>
              </span>
              <span>
                Live ETA:{' '}
                <strong className="text-emerald-900">
                  {liveTelemetry
                    ? liveTelemetry.etaMins === 0
                      ? 'Arrived'
                      : `${liveTelemetry.etaMins} mins`
                    : '—'}
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {trackedOrder && (
                <>
                  <a
                    href={trackedPickupMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-900 text-white rounded-lg text-xs font-semibold hover:bg-stone-800 whitespace-nowrap"
                  >
                    <Store className="w-3.5 h-3.5 text-emerald-300" />
                    Pickup Location (Google Maps)
                  </a>
                  <a
                    href={trackedDropMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 whitespace-nowrap"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Drop Location (Google Maps)
                  </a>
                  {onTriggerRiderArrival && trackedOrder.status !== 'delivered' && trackedOrder.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => onTriggerRiderArrival(trackedOrder, liveTelemetry?.position ?? null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-semibold hover:bg-amber-700 whitespace-nowrap"
                    >
                      <BellRing className="w-3.5 h-3.5" />
                      {trackedOrder.riderArrivedAtDrop ? 'Ring Doorbell Again' : 'Arrived · Ring Bell & OTP'}
                    </button>
                  )}
                  {trackedOrder.status !== 'delivered' &&
                    trackedOrder.status !== 'cancelled' &&
                    liveTelemetry &&
                    routeDestCoords && (() => {
                      const liveDistM = computeGeofenceDistanceMeters(
                        liveTelemetry.position,
                        routeDestCoords,
                      );
                      const inZone = isWithinGeofenceRadius(
                        liveDistM,
                        GEOFENCE_ALERT_RADIUS_METERS,
                      );
                      const alertMsg = formatGeofenceAlertMessage({
                        order: trackedOrder,
                        distanceMeters: liveDistM,
                        storeName,
                      });
                      return (
                        <div
                          className={`inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap ${
                            trackedOrder.geofenceAlertSent || inZone
                              ? 'bg-sky-50 border-sky-300 text-sky-950'
                              : 'bg-stone-50 border-stone-200 text-stone-700'
                          }`}
                        >
                          <Radio className={`w-3.5 h-3.5 ${inZone ? 'text-sky-600' : 'text-stone-500'}`} />
                          <span>
                            {trackedOrder.geofenceAlertSent
                              ? `500m Alert Sent (${formatDistanceCompact(trackedOrder.geofenceDistanceMeters ?? liveDistM)})`
                              : inZone
                                ? `Within 500m (${formatDistanceCompact(liveDistM)})`
                                : `500m Geofence · ${formatDistanceCompact(liveDistM)} away`}
                          </span>
                          {(inZone || trackedOrder.geofenceAlertSent) && trackedOrder.customerPhone && (
                            <>
                              <a
                                href={buildGeofenceSmsLink(trackedOrder.customerPhone, alertMsg)}
                                className="px-1.5 py-0.5 rounded bg-blue-600 text-white hover:bg-blue-700"
                              >
                                SMS
                              </a>
                              <a
                                href={buildGeofenceWhatsAppLink(trackedOrder.customerPhone, alertMsg)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-1.5 py-0.5 rounded bg-emerald-700 text-white hover:bg-emerald-800"
                              >
                                WA
                              </a>
                            </>
                          )}
                        </div>
                      );
                    })()}
                </>
              )}
              {trackedOrder && liveTelemetry && (
                <a
                  href={buildWhatsAppLink(
                    trackedOrder.customerPhone,
                    `Namaste ${trackedOrder.customerName}, your order ${trackedOrder.orderNumber} is ${
                      liveTelemetry.etaMins === 0
                        ? 'at your doorstep'
                        : `about ${liveTelemetry.etaMins} mins away (${liveTelemetry.remainingKm.toFixed(1)} km)`
                    }. Rider ${activeRider?.name || trackedOrder.deliveryBoyName} live pin: https://maps.google.com/?q=${liveTelemetry.position.lat.toFixed(5)},${liveTelemetry.position.lng.toFixed(5)}`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-emerald-200 text-emerald-900 rounded-lg text-xs font-medium hover:bg-emerald-50 whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  Share Live Pin on WhatsApp
                </a>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-[11px] font-medium text-stone-500 whitespace-nowrap">
              Route Progress
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              disabled={!routeData}
              value={Math.round(progress * 100)}
              onChange={(e) => {
                const next = Number(e.target.value) / 100;
                if (next > 0.01) {
                  setIsHubCharging(false);
                }
                setProgress(next);
              }}
              className="flex-1 accent-emerald-900 cursor-pointer disabled:opacity-40"
            />
            <span className="text-xs font-mono font-semibold text-stone-900 w-10 text-right tabular-nums">
              {Math.round(progress * 100)}%
            </span>
          </div>

          <p className="text-[11px] text-stone-400">
            Simulated rider GPS coordinates move along the road route computed via Google Maps Platform. In production, real-time rider location sharing requires explicit, revocable rider consent.
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Live Assigned Deliveries */}
        <div className="delivery-boy-app-orders lg:col-span-8 space-y-4">
          {acceptedReceipt && (
            <div
              ref={receiptBannerRef}
              className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 space-y-3"
              role="status"
              aria-live="polite"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-950">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      Order {acceptedReceipt.orderNumber} Accepted
                    </span>
                    <span className="text-[11px] font-semibold text-emerald-900 bg-white border border-emerald-200 px-2 py-0.5 rounded-full">
                      Rider: {acceptedReceipt.riderName}
                    </span>
                  </div>
                  <p
                    className={`mt-1 text-xs ${
                      acceptedReceipt.smsSentOk ? 'text-emerald-800 font-medium' : 'text-stone-700'
                    }`}
                  >
                    {acceptedReceipt.smsStatus}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setAcceptedReceipt((prev) =>
                        prev ? { ...prev, showPreview: !prev.showPreview } : prev,
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 bg-white border border-emerald-200 rounded-lg hover:bg-emerald-100"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    {acceptedReceipt.showPreview ? 'Hide Receipt' : 'View Receipt'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAcceptedReceipt(null)}
                    aria-label="Close delivery receipt bar"
                    className="p-1 text-stone-500 hover:text-stone-900 hover:bg-white rounded-lg"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {acceptedReceipt.showPreview && (
                <pre className="whitespace-pre-wrap text-[11px] font-mono leading-relaxed bg-white border border-emerald-200 rounded-lg p-3 text-stone-800 max-h-48 overflow-y-auto">
                  {acceptedReceipt.receiptText}
                </pre>
              )}

              {acceptedReceipt.recipients.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-emerald-950">
                      Direct Delivery Receipt Triggers (Registered Contact Numbers):
                    </span>
                    <button
                      type="button"
                      disabled={acceptedReceipt.smsSending}
                      onClick={() => void handleRetryAcceptedReceiptSms()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-stone-900 text-white rounded-lg hover:bg-stone-800 disabled:opacity-50"
                    >
                      <Send className="w-3 h-3" />
                      {acceptedReceipt.smsSending ? 'Sending…' : 'Auto-Send SMS All'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {acceptedReceipt.recipients.map((rcp) => (
                      <div
                        key={`${rcp.role}-${rcp.phone}`}
                        className="flex items-center justify-between gap-2 bg-white border border-emerald-200 rounded-lg px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-stone-900 truncate">{rcp.label}</p>
                          <p className="text-[11px] font-mono text-stone-500 truncate">
                            {rcp.phone}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={buildDeliveryReceiptSmsLink(
                              rcp.phone,
                              acceptedReceipt.receiptText,
                            )}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-600 text-white rounded-md text-[11px] font-semibold hover:bg-blue-700"
                          >
                            <MessageSquare className="w-3 h-3" />
                            SMS
                          </a>
                          <a
                            href={buildDeliveryReceiptWhatsAppLink(
                              rcp.phone,
                              acceptedReceipt.receiptText,
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-700 text-white rounded-md text-[11px] font-semibold hover:bg-emerald-800"
                          >
                            <MessageCircle className="w-3 h-3" />
                            WhatsApp
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {unassignedOpenOrders.length > 0 && (
            <div className="bg-amber-50/70 border border-amber-300 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                  <BellRing className="w-4 h-4 text-amber-700" />
                  <span>
                    {unassignedOpenOrders.length} Pending Order
                    {unassignedOpenOrders.length > 1 ? 's' : ''} Waiting for Acceptance
                  </span>
                </div>
                <span className="text-[11px] font-medium text-amber-900">
                  Accepting triggers SMS &amp; WhatsApp receipt links for all registered numbers
                </span>
              </div>
              <div className="space-y-2">
                {unassignedOpenOrders.slice(0, 4).map((pendingOrd) => {
                  const pendingTargetRider = selectedBoyRecord || activeRidersList[0] || null;
                  const pendingPickup =
                    pendingOrd.pickupAddress?.trim() || storeHubAddress.trim() || 'Store Hub';
                  const pendingDropZone =
                    [pendingOrd.area, pendingOrd.city, pendingOrd.state, pendingOrd.pincode]
                      .filter(Boolean)
                      .join(', ') || 'Delivery zone';
                  return (
                    <div
                      key={pendingOrd.id}
                      className="bg-white border border-amber-200 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-semibold text-stone-900">
                          <span className="font-mono">{pendingOrd.orderNumber}</span> ·{' '}
                          <span className="text-stone-700">{pendingOrd.items?.length || 0} item{(pendingOrd.items?.length || 0) === 1 ? '' : 's'}</span>{' '}
                          <span className="font-normal text-stone-500">
                            (Phone &amp; full address revealed after accept)
                          </span>
                        </p>
                        <p className="text-[11px] text-stone-600 truncate">
                          {pendingPickup} → {pendingDropZone}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleAcceptBroadcastOrder(pendingOrd, pendingTargetRider)
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-800 text-white rounded-lg text-[11px] font-semibold hover:bg-emerald-900 whitespace-nowrap shrink-0"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Accept &amp; Send Receipt
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {assignedOrders.length > 0 && (
            <RiderEarningsBatchPodCard
              assignedOrders={assignedOrders}
              riderLabel={selectedBoyRecord?.name || activeRider?.name || 'Rider'}
              onMarkOrderDelivered={dispatchProgressOrderDelivery}
            />
          )}

          {assignedOrders.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-800 shrink-0">
                    <Route className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-stone-900">
                      Multi-Stop Delivery Queue ({activeAssignedOrdersCount} active)
                    </p>
                    <p className="text-[11px] text-stone-500">
                      {optimizedRoute
                        ? `Fastest sequence active · ${optimizedRoute.optimizedKm} km · ~${optimizedRoute.totalMinutes} min`
                        : activeAssignedOrdersCount >= 2
                          ? 'Calculate the fastest drop-off sequence across all stops'
                          : 'Assign 2+ active packages to optimize stop order'}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {optimizedRoute && (
                    <button
                      type="button"
                      onClick={() => setOptimizedRoute(null)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-stone-700 text-xs font-semibold hover:bg-stone-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={activeAssignedOrdersCount < 2}
                    onClick={() => {
                      const result = optimizeDeliveryStops({
                        orders: assignedOrders,
                        originCoords: routeOriginCoords,
                        originAddress: storeHubAddress,
                      });
                      setOptimizedRoute(result);
                      if (result.stops[0]) {
                        setCustomDestSubmitted('');
                        setTrackedOrderId(result.stops[0].order.id);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold disabled:opacity-40 whitespace-nowrap"
                  >
                    <Route className="w-3.5 h-3.5" />
                    {optimizedRoute ? 'Re-Optimize Route' : 'Optimize Multi-Stop Route'}
                  </button>
                </div>
              </div>

              {optimizedRoute && (
                <div className="p-3 rounded-lg bg-emerald-50/80 border border-emerald-200 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-emerald-950 tabular-nums">
                    <span>
                      <strong>{optimizedRoute.stops.length}</strong> stops ({optimizedRoute.gpsStopsCount} GPS
                      {optimizedRoute.nonGpsStopsCount > 0
                        ? ` · ${optimizedRoute.nonGpsStopsCount} pincode-sorted`
                        : ''}
                      )
                    </span>
                    <span className="font-mono font-bold">
                      {optimizedRoute.optimizedKm} km · ~{optimizedRoute.totalMinutes} min
                    </span>
                    {optimizedRoute.savedKm > 0 && (
                      <span className="px-2 py-0.5 rounded bg-emerald-800 text-white text-[11px] font-bold">
                        Saved {optimizedRoute.savedKm} km (~{optimizedRoute.savedMinutes} min)
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {optimizedRoute.stops[0] && (
                      <button
                        type="button"
                        onClick={() => {
                          setCustomDestSubmitted('');
                          setTrackedOrderId(optimizedRoute.stops[0].order.id);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-emerald-300 text-emerald-900 font-semibold hover:bg-emerald-100"
                      >
                        <Navigation className="w-3 h-3" />
                        Track Stop #1
                      </button>
                    )}
                    {optimizedRoute.googleMapsUrl && (
                      <a
                        href={optimizedRoute.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-stone-900 text-white font-semibold hover:bg-stone-800"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Open Route in Google Maps
                      </a>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {assignedOrders.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-xl p-10 text-center text-sm text-stone-500">
              No orders assigned to a delivery boy yet. Open <strong>Orders &amp; Couriers</strong> to assign a rider, or test any drop-off address in the GPS simulator above.
            </div>
          ) : (
            displayAssignedOrders.map((order) => {
              const optimizedStop = optimizedStopMap.get(order.id) || null;
              const isTracked = !customDestSubmitted && trackedOrder?.id === order.id;
              const isOrderActive = order.status !== 'delivered' && order.status !== 'cancelled';
              const hasCustomerLive =
                isOrderActive && isValidLatLng(order.customerLiveLat, order.customerLiveLng);
              const orderPickupAddress =
                order.pickupAddress?.trim() || storeHubAddress.trim() || 'Store Hub';
              const orderDropAddress =
                order.dropFormattedAddress?.trim() ||
                [order.address, order.area, order.city, order.state, order.pincode]
                  .filter(Boolean)
                  .join(', ');
              const cardPickupUrl = buildGoogleMapsPinUrl({
                lat: order.pickupLat,
                lng: order.pickupLng,
                address: orderPickupAddress,
              });
              const cardDropUrl = buildGoogleMapsDirectionsUrl({
                originLat: order.pickupLat,
                originLng: order.pickupLng,
                originAddress: orderPickupAddress,
                lat: hasCustomerLive ? order.customerLiveLat : order.dropLat,
                lng: hasCustomerLive ? order.customerLiveLng : order.dropLng,
                address: orderDropAddress,
              });
              const cardMatchedRider =
                deliveryBoys.find((b) => b.id === order.deliveryBoyId) || null;
              const cardReceiptText = formatDeliveryReceiptMessage({
                order,
                rider: cardMatchedRider,
                storeName,
                pickupAddress: orderPickupAddress,
                dropAddress: orderDropAddress,
              });
              const cardRecipients = collectRegisteredReceiptRecipients({
                order,
                rider: cardMatchedRider,
                merchantWhatsapp,
                orderAutoAlertConfig,
              });
              const merchantRecipient = cardRecipients.find((r) => r.role === 'merchant') || null;

              return (
                <div
                  key={order.id}
                  id={`rider-order-${order.id}`}
                  className={`bg-white border rounded-xl p-5 space-y-4 ${
                    isTracked ? 'border-emerald-700 ring-1 ring-emerald-700/15' : 'border-stone-200'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-stone-100">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                        {optimizedStop && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-800 text-white font-bold text-[11px] tabular-nums">
                            STOP #{optimizedStop.stopNumber}
                            {optimizedStop.hasGps
                              ? ` · +${optimizedStop.legDistanceKm} km (~${optimizedStop.etaMinutesFromPrev}m)`
                              : ' · Pin Group'}
                          </span>
                        )}
                        <span className="font-mono font-semibold text-stone-900">
                          {order.orderNumber}
                        </span>
                        <span>·</span>
                        <span>Rider: {order.deliveryBoyName || 'Unassigned Dispatch'}</span>
                        <span>·</span>
                        <span className="uppercase font-semibold text-emerald-900">
                          {order.status.replace(/_/g, ' ')}
                        </span>
                        {(order.externalProductUrl || order.pickupSourceName) && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-50 border border-amber-200 text-amber-900 rounded font-semibold text-[11px]">
                            <Globe className="w-3 h-3" />
                            {order.pickupSourceName || 'Website Delivery'}
                          </span>
                        )}
                        {hasCustomerLive && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-sky-50 border border-sky-200 text-sky-900 rounded font-semibold text-[11px]">
                            <LocateFixed className="w-3 h-3" />
                            Customer Live GPS
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-semibold text-stone-900 mt-1">
                        {order.customerName}
                      </h3>
                      {order.items[0]?.name && (
                        <p className="text-xs font-medium text-stone-700 mt-0.5">
                          Item: {order.items.map((it) => `${it.name} × ${it.qty}`).join(', ')}
                        </p>
                      )}
                      <p className="text-xs text-stone-500 mt-0.5">
                        Pickup: <strong className="text-stone-700">{orderPickupAddress}</strong>
                      </p>
                      <p className="text-xs text-stone-600 flex items-center gap-1.5 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                        <span>
                          Drop: <strong className="text-stone-800">{orderDropAddress}</strong>
                          {order.locationSource ? ` (${order.locationSource.replace(/_/g, ' ')})` : ''}
                        </span>
                      </p>
                    </div>

                    <div className="text-right tabular-nums">
                      <p className="text-xs text-stone-500">
                        {order.balanceDue > 0 ? 'Collect Cash / UPI' : 'Prepaid Online'}
                      </p>
                      <p
                        className={`text-lg font-bold ${
                          order.balanceDue > 0 ? 'text-amber-700' : 'text-emerald-800'
                        }`}
                      >
                        {order.balanceDue > 0 ? formatINR(order.balanceDue) : '₹0 Due'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={cardPickupUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-stone-900 text-white rounded-lg text-xs font-semibold hover:bg-stone-800 whitespace-nowrap"
                      >
                        <Store className="w-3.5 h-3.5 text-emerald-300" />
                        Pickup Location
                      </a>
                      <a
                        href={cardDropUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 whitespace-nowrap"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        Drop Location
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomDestSubmitted('');
                          setTrackedOrderId(order.id);
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 border rounded-lg text-xs font-semibold whitespace-nowrap ${
                          isTracked
                            ? 'border-emerald-800 bg-emerald-900 text-white'
                            : 'border-stone-200 text-stone-800 hover:bg-stone-50'
                        }`}
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        {isTracked ? 'Tracking on GPS Map' : 'Track on Map'}
                      </button>
                      {order.externalProductUrl && (
                        <a
                          href={order.externalProductUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-stone-200 rounded-lg text-xs font-medium text-stone-800 hover:bg-stone-50"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-emerald-800" />
                          Website Product Link
                        </a>
                      )}
                      <a
                        href={`tel:${order.customerPhone}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-stone-200 rounded-lg text-xs font-medium text-stone-800 hover:bg-stone-50"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        Call {order.customerPhone}
                      </a>
                      {order.customerPhone && (
                        <>
                          <a
                            href={buildDeliveryReceiptSmsLink(order.customerPhone, cardReceiptText)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-blue-200 bg-blue-50 text-blue-900 rounded-lg text-xs font-semibold hover:bg-blue-100 whitespace-nowrap"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            Receipt SMS
                          </a>
                          <a
                            href={buildDeliveryReceiptWhatsAppLink(
                              order.customerPhone,
                              cardReceiptText,
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-emerald-200 bg-emerald-50 text-emerald-900 rounded-lg text-xs font-semibold hover:bg-emerald-100 whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Receipt WhatsApp
                          </a>
                        </>
                      )}
                      {merchantRecipient && (
                        <>
                          <a
                            href={buildDeliveryReceiptSmsLink(
                              merchantRecipient.phone,
                              cardReceiptText,
                            )}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-stone-200 text-stone-800 rounded-lg text-xs font-medium hover:bg-stone-50 whitespace-nowrap"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-blue-700" />
                            Store SMS
                          </a>
                          <a
                            href={buildDeliveryReceiptWhatsAppLink(
                              merchantRecipient.phone,
                              cardReceiptText,
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-stone-200 text-stone-800 rounded-lg text-xs font-medium hover:bg-stone-50 whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
                            Store WA
                          </a>
                        </>
                      )}
                      {cardRecipients.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedReceiptOrderId((prev) =>
                              prev === order.id ? null : order.id,
                            )
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap ${
                            expandedReceiptOrderId === order.id
                              ? 'bg-emerald-900 text-white border-emerald-900'
                              : 'bg-white border-emerald-300 text-emerald-950 hover:bg-emerald-50'
                          }`}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          All Receipt Contacts ({cardRecipients.length})
                        </button>
                      )}
                    </div>

                    {expandedReceiptOrderId === order.id && (
                      <div className="w-full bg-stone-50 border border-stone-200 rounded-xl p-3.5 space-y-3 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-bold text-stone-900">
                              Delivery Receipt · {order.orderNumber}
                            </p>
                            {cardSmsStatusMap[order.id]?.text && (
                              <p
                                className={`text-[11px] mt-0.5 ${
                                  cardSmsStatusMap[order.id].ok
                                    ? 'text-emerald-800 font-semibold'
                                    : 'text-stone-600'
                                }`}
                              >
                                {cardSmsStatusMap[order.id].text}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleCopyReceiptText(order.id, cardReceiptText)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-stone-300 text-stone-800 rounded-md text-[11px] font-semibold hover:bg-stone-100"
                            >
                              <FileText className="w-3 h-3" />
                              {copiedReceiptOrderId === order.id ? 'Copied!' : 'Copy Receipt'}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(cardSmsStatusMap[order.id]?.sending)}
                              onClick={() =>
                                void handleDispatchCardReceiptSms(
                                  order,
                                  cardReceiptText,
                                  cardRecipients,
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-stone-900 text-white rounded-md text-[11px] font-semibold hover:bg-stone-800 disabled:opacity-50"
                            >
                              <Send className="w-3 h-3" />
                              {cardSmsStatusMap[order.id]?.sending
                                ? 'Sending…'
                                : 'Auto-Send SMS All'}
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {cardRecipients.map((rcp) => (
                            <div
                              key={`${order.id}-${rcp.role}-${rcp.phone}`}
                              className="bg-white border border-stone-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-stone-900 truncate">{rcp.label}</p>
                                <p className="text-[11px] font-mono text-stone-500 truncate">
                                  {rcp.phone}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <a
                                  href={buildDeliveryReceiptSmsLink(rcp.phone, cardReceiptText)}
                                  className="inline-flex items-center gap-1 px-2 py-1 bg-blue-600 text-white rounded text-[11px] font-semibold hover:bg-blue-700"
                                >
                                  <MessageSquare className="w-3 h-3" />
                                  SMS
                                </a>
                                <a
                                  href={buildDeliveryReceiptWhatsAppLink(
                                    rcp.phone,
                                    cardReceiptText,
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-700 text-white rounded text-[11px] font-semibold hover:bg-emerald-800"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  WhatsApp
                                </a>
                              </div>
                            </div>
                          ))}
                        </div>
                        <pre className="whitespace-pre-wrap text-[11px] font-mono leading-relaxed bg-white border border-stone-200 rounded-lg p-2.5 text-stone-700 max-h-40 overflow-y-auto">
                          {cardReceiptText}
                        </pre>
                      </div>
                    )}

                    {order.status !== 'delivered' ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {onTriggerRiderArrival && (
                          <button
                            type="button"
                            onClick={() => onTriggerRiderArrival(order, isTracked ? liveTelemetry?.position ?? null : null)}
                            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg ${
                              order.riderArrivedAtDrop
                                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                : 'bg-amber-600 text-white hover:bg-amber-700'
                            }`}
                          >
                            <BellRing className="w-3.5 h-3.5" />
                            {order.riderArrivedAtDrop ? 'Bell Rung · OTP Active' : 'Reached Drop · Ring Bell'}
                          </button>
                        )}
                        {order.status !== 'out_for_delivery' ? (
                          <button
                            onClick={() =>
                              dispatchProgressOrderDelivery(
                                order,
                                'out_for_delivery',
                                false,
                                'Rider out for delivery',
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-stone-900 text-white text-xs font-semibold rounded-lg hover:bg-stone-800"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            Start Out for Delivery
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(waTemplateStatusMap[order.id]?.sending)}
                            onClick={() =>
                              void handleSendOutForDeliveryWaTemplate(order, cardMatchedRider)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 text-white text-xs font-semibold rounded-lg hover:bg-emerald-800 disabled:opacity-50 whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            {waTemplateStatusMap[order.id]?.sending
                              ? 'Sending WA…'
                              : waTemplateStatusMap[order.id]?.sent
                                ? 'Resend WA Template'
                                : 'Send WA Template'}
                          </button>
                        )}
                        <input
                          maxLength={6}
                          value={otpInputs[order.id] || ''}
                          onChange={(e) =>
                            setOtpInputs((prev) => ({
                              ...prev,
                              [order.id]: e.target.value.replace(/\D/g, ''),
                            }))
                          }
                          placeholder="4-digit OTP"
                          aria-label={`4-digit delivery OTP for order ${order.orderNumber}`}
                          className="w-full sm:w-28 px-2.5 py-2 text-xs font-mono border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                        />
                        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={() =>
                              setScannerState({
                                open: true,
                                mode: 'otp',
                                targetOrderId: order.id,
                              })
                            }
                            title={`Scan Delivery OTP QR for Order ${order.orderNumber}`}
                            aria-label={`Scan Delivery OTP QR for Order ${order.orderNumber}`}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-2 bg-stone-100 text-stone-800 border border-stone-300 text-xs font-semibold rounded-lg hover:bg-emerald-50 hover:border-emerald-400 hover:text-emerald-950 whitespace-nowrap"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span>Scan OTP</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeliverWithOtp(order)}
                            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-white text-xs font-semibold rounded-lg whitespace-nowrap ${
                              !onSavePodSignature || order.podPhotoDataUrl || order.podSignatureDataUrl
                                ? 'bg-emerald-900 hover:bg-emerald-950'
                                : 'bg-amber-700 hover:bg-amber-800'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Verify &amp; Deliver
                          </button>
                          {onSavePodSignature && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setPodOpenCamera(true);
                                  setPodOrder(order);
                                }}
                                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border whitespace-nowrap ${
                                  order.podPhotoDataUrl
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                    : 'bg-white border-stone-300 text-stone-800 hover:bg-stone-50'
                                }`}
                              >
                                <Camera className="w-3.5 h-3.5" />
                                {order.podPhotoDataUrl ? 'Photo Saved' : 'Photo Proof'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setPodOpenCamera(false);
                                  setPodOrder(order);
                                }}
                                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border whitespace-nowrap ${
                                  order.podSignatureDataUrl
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                                    : 'bg-white border-stone-300 text-stone-800 hover:bg-stone-50'
                                }`}
                              >
                                <PenLine className="w-3.5 h-3.5" />
                                {order.podSignatureDataUrl ? 'Signature Saved' : 'POD Signature'}
                              </button>
                            </>
                          )}
                        </div>
                        {onSavePodSignature &&
                          !order.podPhotoDataUrl &&
                          !order.podSignatureDataUrl && (
                            <p className="w-full text-[10px] font-medium text-amber-800">
                              Proof required: attach a delivery photo or customer signature to complete this order.
                            </p>
                          )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-emerald-800">
                          Delivered · {order.deliveryNote || 'Completed'}
                        </span>
                        {(order.podSignatureDataUrl || order.podPhotoDataUrl) && (
                          <button
                            type="button"
                            onClick={() => {
                              setPodOpenCamera(false);
                              setPodOrder(order);
                            }}
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold bg-emerald-50 border border-emerald-200 text-emerald-900 rounded"
                          >
                            {order.podPhotoDataUrl ? (
                              <Camera className="w-3 h-3" />
                            ) : (
                              <PenLine className="w-3 h-3" />
                            )}
                            {order.podSignatureDataUrl && order.podPhotoDataUrl
                              ? `POD + Photo · ${order.podRecipientName || order.customerName}`
                              : order.podPhotoDataUrl
                                ? `Photo Saved · ${order.podRecipientName || order.customerName}`
                                : `Signed by ${order.podRecipientName || order.customerName}`}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {waTemplateStatusMap[order.id] && (
                    <div
                      className={`rounded-lg border px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                        waTemplateStatusMap[order.id].sent
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                          : !waTemplateStatusMap[order.id].configured
                            ? 'bg-amber-50 border-amber-200 text-amber-950'
                            : 'bg-rose-50 border-rose-200 text-rose-950'
                      }`}
                    >
                      <span className="font-medium flex items-center gap-1.5">
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                        {waTemplateStatusMap[order.id].text}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {waTemplateStatusMap[order.id].fallbackWaUrl && (
                          <a
                            href={waTemplateStatusMap[order.id].fallbackWaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2 py-1 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800"
                          >
                            Open WhatsApp
                          </a>
                        )}
                        {!waTemplateStatusMap[order.id].sending && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleSendOutForDeliveryWaTemplate(order, cardMatchedRider)
                            }
                            className="px-2 py-1 rounded bg-white border border-stone-300 text-stone-800 font-semibold hover:bg-stone-50"
                          >
                            Retry
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {otpErrors[order.id] && (
                    <p className="text-xs text-red-700">{otpErrors[order.id]}</p>
                  )}

                  {/* Customer Rating & Feedback Score Section (Completed Deliveries Only) */}
                  {order.status === 'delivered' && (() => {
                    const hasSavedRating =
                      typeof order.customerRating === 'number' && order.customerRating >= 1;
                    const isEditing = !hasSavedRating || Boolean(editingFeedback[order.id]);
                    const selectedScore =
                      ratingDrafts[order.id] ?? order.customerRating ?? 5;
                    const displayScore = hoverRatings[order.id] || selectedScore;
                    const draftComment =
                      feedbackDrafts[order.id] ?? order.customerFeedback ?? '';
                    const isSaving = savingFeedbackId === order.id;

                    return (
                      <div className="pt-4 border-t border-stone-100">
                        <div className="bg-stone-50/80 border border-stone-200/80 rounded-lg p-3.5 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs font-semibold text-stone-900">
                              <MessageSquare className="w-3.5 h-3.5 text-emerald-800" />
                              Customer Rating &amp; Feedback Score
                            </div>

                            {hasSavedRating && !isEditing && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRatingDrafts((prev) => ({
                                    ...prev,
                                    [order.id]: order.customerRating || 5,
                                  }));
                                  setFeedbackDrafts((prev) => ({
                                    ...prev,
                                    [order.id]: order.customerFeedback || '',
                                  }));
                                  setEditingFeedback((prev) => ({ ...prev, [order.id]: true }));
                                }}
                                className="text-[11px] font-medium text-stone-600 underline underline-offset-2 hover:text-stone-900"
                              >
                                Edit Feedback
                              </button>
                            )}
                          </div>

                          {!isEditing && hasSavedRating ? (
                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
                                <div className="flex items-center gap-0.5" aria-label={`Rated ${order.customerRating} out of 5`}>
                                  {[1, 2, 3, 4, 5].map((star) => (
                                    <Star
                                      key={star}
                                      className={`w-4 h-4 ${
                                        star <= (order.customerRating || 0)
                                          ? 'fill-amber-400 text-amber-500'
                                          : 'text-stone-300'
                                      }`}
                                    />
                                  ))}
                                </div>
                                <span className="text-sm font-bold text-stone-900">
                                  {(order.customerRating || 0).toFixed(1)} / 5.0
                                </span>
                                <span className="text-stone-300">·</span>
                                <span className="text-xs font-semibold text-emerald-900">
                                  {RATING_LABELS[order.customerRating || 5]}
                                </span>
                              </div>
                              {order.customerFeedback ? (
                                <p className="text-xs text-stone-700 leading-relaxed">
                                  “{order.customerFeedback}”
                                </p>
                              ) : (
                                <p className="text-[11px] text-stone-400">
                                  Customer rated this delivery with no written comment.
                                </p>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              <div className="flex flex-wrap items-center gap-3 tabular-nums">
                                <div
                                  className="flex items-center gap-1"
                                  onMouseLeave={() =>
                                    setHoverRatings((prev) => ({ ...prev, [order.id]: 0 }))
                                  }
                                >
                                  {[1, 2, 3, 4, 5].map((star) => (
                                    <button
                                      key={star}
                                      type="button"
                                      onMouseEnter={() =>
                                        setHoverRatings((prev) => ({ ...prev, [order.id]: star }))
                                      }
                                      onClick={() =>
                                        setRatingDrafts((prev) => ({ ...prev, [order.id]: star }))
                                      }
                                      aria-label={`Rate ${star} out of 5`}
                                      className="p-0.5 transition-transform hover:scale-110"
                                    >
                                      <Star
                                        className={`w-5 h-5 ${
                                          star <= displayScore
                                            ? 'fill-amber-400 text-amber-500'
                                            : 'text-stone-300'
                                        }`}
                                      />
                                    </button>
                                  ))}
                                </div>
                                <span className="text-xs font-semibold text-stone-800">
                                  {displayScore}.0 / 5 · {RATING_LABELS[displayScore]}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {QUICK_FEEDBACK_PRESETS.map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() =>
                                      setFeedbackDrafts((prev) => {
                                        const cur = (prev[order.id] ?? order.customerFeedback ?? '').trim();
                                        if (cur.includes(preset)) return prev;
                                        return {
                                          ...prev,
                                          [order.id]: cur ? `${cur}, ${preset}` : preset,
                                        };
                                      })
                                    }
                                    className="px-2 py-1 text-[11px] font-medium bg-white border border-stone-200 rounded text-stone-700 hover:border-emerald-700 hover:text-emerald-900"
                                  >
                                    + {preset}
                                  </button>
                                ))}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  maxLength={300}
                                  value={draftComment}
                                  onChange={(e) =>
                                    setFeedbackDrafts((prev) => ({
                                      ...prev,
                                      [order.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Record customer feedback or delivery remarks..."
                                  className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-white border border-stone-200 rounded-lg"
                                />
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() => handleSaveRating(order)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
                                >
                                  <Star className="w-3.5 h-3.5" />
                                  {isSaving ? 'Saving…' : 'Save Rating'}
                                </button>
                                {hasSavedRating && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingFeedback((prev) => ({
                                        ...prev,
                                        [order.id]: false,
                                      }))
                                    }
                                    className="px-2.5 py-1.5 text-xs text-stone-600 hover:text-stone-900"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })
          )}
        </div>

        {/* Right: Delivery Boys Fleet Roster */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white border border-stone-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-stone-900 mb-3 flex items-center gap-2">
              <Bike className="w-4 h-4 text-emerald-800" />
              Active Riders Roster
            </h3>
            <div className="divide-y divide-stone-100">
              {deliveryBoys.map((boy) => {
                const stats = riderRatingStats[boy.id];
                const riderAppLink =
                  typeof window !== 'undefined' && window.location?.origin
                    ? `${window.location.origin}/?app=delivery-boy`
                    : 'https://vyaparbazaar.in/?app=delivery-boy';
                return (
                  <div key={boy.id} className="py-3 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="font-semibold text-stone-900 truncate">{boy.name}</p>
                        {stats && (
                          <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-amber-700 tabular-nums shrink-0">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {stats.avg.toFixed(1)} ({stats.count})
                          </span>
                        )}
                      </div>
                      <p className="text-stone-500 truncate">
                        {boy.phone} · {boy.vehicleNo || 'Bike'}
                      </p>
                      <p className="text-[11px] text-stone-400 truncate">{boy.zone}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={buildWhatsAppLink(
                          boy.phone,
                          `Namaste ${boy.name}, install our ${storeName} Delivery Boy App (${boy.zone}): ${riderAppLink}`,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Send Rider App Link on WhatsApp"
                        className="p-1.5 border border-emerald-200 bg-emerald-50 text-emerald-900 rounded hover:bg-emerald-100"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </a>
                      <select
                        value={boy.status}
                        onChange={(e) =>
                          onUpdateBoyStatus(boy, e.target.value as DeliveryBoy['status'])
                        }
                        className="px-2 py-1 text-[11px] border border-stone-200 rounded bg-white"
                      >
                        <option value="available">Available</option>
                        <option value="on_delivery">On Delivery</option>
                        <option value="offline">Offline</option>
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {isAdmin && (
            <form
              onSubmit={handleCreateBoy}
              className="bg-white border border-stone-200 rounded-xl p-5 space-y-3"
            >
              <h3 className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5 text-emerald-800" />
                Add Delivery Boy
              </h3>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Rider Full Name *"
                className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg"
              />
              <input
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="10-digit Phone *"
                className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg"
              />
              <input
                value={vehicleNo}
                onChange={(e) => setVehicleNo(e.target.value.toUpperCase())}
                placeholder="Vehicle No (e.g. DL-03-SC-4421)"
                className="w-full px-3 py-2 text-xs font-mono border border-stone-200 rounded-lg"
              />
              <input
                required
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                placeholder="Zone / Pincodes (e.g. South Delhi)"
                className="w-full px-3 py-2 text-xs border border-stone-200 rounded-lg"
              />
              <button
                type="submit"
                className="w-full py-2 bg-stone-900 text-white text-xs font-semibold rounded-lg hover:bg-stone-800"
              >
                Add Rider
              </button>
            </form>
          )}
        </div>
      </div>

      {downloadModalOpen && (
        <DeliveryAppDownloadModal
          storeName={storeName}
          storeHubAddress={originAddress}
          orders={assignedOrders}
          deliveryBoys={deliveryBoys}
          activeRiderName={activeRider?.name}
          onClose={() => setDownloadModalOpen(false)}
        />
      )}

      {externalModalOpen && onCreateExternalDeliveryOrder && (
        <ExternalWebsiteDeliveryModal
          isAdmin={isAdmin}
          defaultPickupAddress={storeHubAddress}
          defaultCustomerName={defaultCustomerName}
          defaultCustomerPhone={defaultCustomerPhone}
          deliveryBoys={deliveryBoys}
          activeCouriers={activeCouriers}
          onCreateExternalDeliveryOrder={onCreateExternalDeliveryOrder}
          onClose={() => setExternalModalOpen(false)}
        />
      )}

      {batteryHistoryOpen && (
        <RiderBatteryHistoryModal
          riderId={activeRider?.id || 'default-rider'}
          riderName={activeRider?.name || 'Delivery Rider'}
          riderVehicle={activeRider?.vehicleNo || activeMarkerMeta.badgeText}
          markerIcon={selectedMarkerIcon}
          currentBatteryPercent={computeSimulatedBatteryPercent(
            selectedMarkerIcon,
            progress,
            routeData ? routeData.distanceMeters / 1000 : 0,
            chargeBoost,
            isHubCharging,
          )}
          isHubCharging={isHubCharging}
          chargeSpeedMultiplier={chargeSpeedMultiplier}
          onClose={() => setBatteryHistoryOpen(false)}
        />
      )}

      {scannerNotice && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[65] max-w-md w-[calc(100%-2rem)] bg-emerald-900 text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center justify-between gap-3 text-xs">
          <span className="font-medium">{scannerNotice}</span>
          <button
            type="button"
            onClick={() => setScannerNotice('')}
            className="text-emerald-200 hover:text-white font-semibold shrink-0"
          >
            OK
          </button>
        </div>
      )}

      <QrBarcodeScannerModal
        isOpen={scannerState.open}
        initialMode={scannerState.mode}
        expectedOrderNumber={
          scannerState.targetOrderId
            ? assignedOrders.find((o) => o.id === scannerState.targetOrderId)?.orderNumber
            : undefined
        }
        onClose={() => setScannerState((prev) => ({ ...prev, open: false }))}
        onScan={handleQrScanResult}
      />

      {onSavePodSignature && (
        <PodSignatureModal
          order={podOrder}
          initialOpenCamera={podOpenCamera}
          onClose={() => {
            setPodOpenCamera(false);
            setPodOrder(null);
          }}
          onSavePod={dispatchSavePodSignature}
        />
      )}

      {liveBroadcastOrder && (
        <RiderOrderAcceptPopup
          order={liveBroadcastOrder}
          config={effectiveAcceptConfig}
          orderSoundConfig={orderSoundConfig}
          storeName={storeName}
          storeHubAddress={storeHubAddress}
          activeRiders={activeRidersList}
          selectedRiderId={selectedBoyId !== 'all' ? selectedBoyId : undefined}
          mode="modal"
          externalError={acceptPopupError}
          onAccept={handleAcceptBroadcastOrder}
          onReject={handleRejectBroadcastOrder}
          onTimeout={handleTimeoutBroadcastOrder}
        />
      )}
    </div>
  );
}
