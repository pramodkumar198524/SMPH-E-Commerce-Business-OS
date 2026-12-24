import {
  Product,
  ServiceOffering,
  SmartPopupConfig,
  SmartPopupItem,
  SmartPopupItemKind,
  SmartPopupPosition,
} from '../types/commerce';

export const DEFAULT_SMART_POPUP_SCHEDULE = ['09:00', '13:00', '17:00', '20:00'];

export const DEFAULT_SMART_POPUP_CONFIG: SmartPopupConfig = {
  enabled: true,
  trackInterest: true,
  position: 'bottom-left',
  delaySeconds: 3,
  backgroundAlertsEnabled: true,
  maxPerDay: 4,
  scheduleTimes: [...DEFAULT_SMART_POPUP_SCHEDULE],
};

const INTEREST_STORAGE_KEY = 'vyaparbazaar_interest_v1';
const DAILY_STORAGE_KEY = 'vyaparbazaar_popup_daily_v1';
const SW_DB_NAME = 'vyaparbazaar_smart_popup_db';
const SW_STORE_NAME = 'state';
const SW_STATE_KEY = 'latest';
const SW_DAILY_KEY = 'daily';
export const SW_PERIODIC_TAG = 'vb-smart-popup-reminder';

interface InterestRecord {
  key: string; // "product:<id>" | "service:<id>"
  kind: 'product' | 'service';
  id: string;
  views: number;
  dwellSec: number;
  lastSeenAt: number;
}

export interface DailyPopupState {
  dateKey: string; // YYYY-MM-DD (local)
  count: number;
  firedSlots: string[];
  lastShownAt: number;
}

export interface SmartPopupAlertCandidate {
  key: string;
  title: string;
  message: string;
  icon?: string;
  url: string;
}

function getLocalDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function readInterestMap(): Record<string, InterestRecord> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(INTEREST_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, InterestRecord>) : {};
  } catch {
    return {};
  }
}

function writeInterestMap(map: Record<string, InterestRecord>): void {
  if (typeof window === 'undefined') return;
  try {
    // Keep only top 40 most recent items
    const entries = Object.values(map)
      .sort((a, b) => b.lastSeenAt - a.lastSeenAt)
      .slice(0, 40);
    const trimmed: Record<string, InterestRecord> = {};
    for (const item of entries) trimmed[item.key] = item;
    window.localStorage.setItem(INTEREST_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

export function recordInterestView(kind: 'product' | 'service', id: string): void {
  if (!id) return;
  const map = readInterestMap();
  const key = `${kind}:${id}`;
  const existing = map[key];
  map[key] = {
    key,
    kind,
    id,
    views: (existing?.views || 0) + 1,
    dwellSec: existing?.dwellSec || 0,
    lastSeenAt: Date.now(),
  };
  writeInterestMap(map);
}

export function recordInterestDwell(kind: 'product' | 'service', id: string, seconds: number): void {
  if (!id || seconds <= 0) return;
  const map = readInterestMap();
  const key = `${kind}:${id}`;
  const existing = map[key];
  map[key] = {
    key,
    kind,
    id,
    views: existing?.views || 1,
    dwellSec: (existing?.dwellSec || 0) + Math.min(seconds, 600),
    lastSeenAt: Date.now(),
  };
  writeInterestMap(map);
}

export interface TopInterestMatch {
  kind: 'product' | 'service';
  id: string;
  views: number;
  dwellSec: number;
  product?: Product;
  service?: ServiceOffering;
}

export function getTopInterestedItem(
  products: Product[],
  services: ServiceOffering[],
  excludeProductId?: string | null,
): TopInterestMatch | null {
  const map = readInterestMap();
  const now = Date.now();
  const records = Object.values(map);
  if (records.length === 0) return null;

  const ranked = records
    .map((rec) => {
      if (rec.kind === 'product' && rec.id === excludeProductId) return null;
      const product =
        rec.kind === 'product'
          ? products.find((p) => p.id === rec.id && p.isPublished)
          : undefined;
      const service =
        rec.kind === 'service'
          ? services.find((s) => s.id === rec.id && s.isActive)
          : undefined;
      if (!product && !service) return null;

      const ageHours = Math.max(0, (now - rec.lastSeenAt) / 3_600_000);
      const recencyBonus = ageHours < 1 ? 4 : ageHours < 24 ? 2 : ageHours < 168 ? 1 : 0;
      const score = rec.views * 3 + Math.min(rec.dwellSec / 12, 8) + recencyBonus;
      return { rec, product, service, score };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => b.score - a.score);

  if (ranked.length === 0) return null;
  const top = ranked[0];
  return {
    kind: top.rec.kind,
    id: top.rec.id,
    views: top.rec.views,
    dwellSec: top.rec.dwellSec,
    product: top.product,
    service: top.service,
  };
}

export function sanitizeSmartPopupUrl(raw?: string): string {
  const value = (raw || '').trim();
  if (!value) return '';
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

export function sanitizeScheduleTimes(raw?: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_SMART_POPUP_SCHEDULE];
  const unique = new Map<number, string>();
  for (const item of raw) {
    const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(item || '').trim());
    if (!match) continue;
    const hh = Number(match[1]);
    const mm = Number(match[2]);
    const normalized = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    unique.set(hh * 60 + mm, normalized);
  }
  const sorted = Array.from(unique.entries())
    .sort((a, b) => a[0] - b[0])
    .slice(0, 12)
    .map(([, label]) => label);
  return sorted.length > 0 ? sorted : [...DEFAULT_SMART_POPUP_SCHEDULE];
}

export function sanitizeSmartPopupConfig(
  raw?: Partial<SmartPopupConfig> | null,
): SmartPopupConfig {
  const position: SmartPopupPosition =
    raw?.position === 'bottom-right' ? 'bottom-right' : 'bottom-left';
  const delayNum = Number(raw?.delaySeconds);
  const delaySeconds = Number.isFinite(delayNum)
    ? Math.min(30, Math.max(0, Math.round(delayNum)))
    : DEFAULT_SMART_POPUP_CONFIG.delaySeconds;
  const maxNum = Number(raw?.maxPerDay);
  const maxPerDay = Number.isFinite(maxNum)
    ? Math.min(12, Math.max(1, Math.round(maxNum)))
    : 4;
  return {
    enabled: raw?.enabled !== false,
    trackInterest: raw?.trackInterest !== false,
    position,
    delaySeconds,
    backgroundAlertsEnabled: raw?.backgroundAlertsEnabled !== false,
    maxPerDay,
    scheduleTimes: sanitizeScheduleTimes(raw?.scheduleTimes),
  };
}

export function sanitizeSmartPopupPayload(
  raw: Partial<SmartPopupItem> & { id: string; kind: SmartPopupItemKind },
): SmartPopupItem {
  const nowIso = new Date().toISOString();
  const safeKind: SmartPopupItemKind =
    raw.kind === 'service' || raw.kind === 'text' || raw.kind === 'image' ? raw.kind : 'product';
  const cleanImg = sanitizeSmartPopupUrl(raw.imageUrl);
  const cleanLink = sanitizeSmartPopupUrl(raw.linkUrl);
  const cleanBadge = (raw.badgeText || '').trim().slice(0, 32);
  const cleanHighlight = (raw.highlightText || '').trim().slice(0, 48);
  const cleanRefId = (raw.refId || '').trim().slice(0, 100);

  return {
    id: raw.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64),
    kind: safeKind,
    title: (raw.title || 'Featured Pick').trim().slice(0, 100),
    message: (raw.message || '').trim().slice(0, 260),
    ...(cleanBadge ? { badgeText: cleanBadge } : {}),
    ...(cleanHighlight ? { highlightText: cleanHighlight } : {}),
    ...(cleanImg ? { imageUrl: cleanImg } : {}),
    ctaText: (raw.ctaText || 'View').trim().slice(0, 32),
    ...(cleanLink ? { linkUrl: cleanLink } : {}),
    ...(cleanRefId ? { refId: cleanRefId } : {}),
    enabled: raw.enabled !== false,
    createdAtIso: (raw.createdAtIso || nowIso).slice(0, 40),
    updatedAtIso: nowIso.slice(0, 40),
  };
}

export function buildSmartPopupRedirectUrl(target: {
  linkUrl?: string;
  product?: Product;
  service?: ServiceOffering;
}): string {
  const external = sanitizeSmartPopupUrl(target.linkUrl);
  if (external) return external;
  if (target.product?.id) {
    return `/#/shop?o=${encodeURIComponent(`product:${target.product.id}`)}`;
  }
  if (target.service?.id) {
    return `/#/services?o=${encodeURIComponent(`service:${target.service.id}`)}`;
  }
  return '/#/shop';
}

export function getDueScheduleSlot(scheduleTimes?: string[], now = new Date()): string | null {
  const slots = sanitizeScheduleTimes(scheduleTimes);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  let due: string | null = null;
  for (const label of slots) {
    const [hh, mm] = label.split(':').map(Number);
    if (hh * 60 + mm <= nowMinutes) {
      due = label;
    }
  }
  return due;
}

export function getDailyPopupState(now = new Date()): DailyPopupState {
  const today = getLocalDateKey(now);
  if (typeof window === 'undefined') {
    return { dateKey: today, count: 0, firedSlots: [], lastShownAt: 0 };
  }
  try {
    const raw = window.localStorage.getItem(DAILY_STORAGE_KEY);
    if (!raw) return { dateKey: today, count: 0, firedSlots: [], lastShownAt: 0 };
    const parsed = JSON.parse(raw) as Partial<DailyPopupState>;
    if (parsed.dateKey !== today) {
      return { dateKey: today, count: 0, firedSlots: [], lastShownAt: 0 };
    }
    return {
      dateKey: today,
      count: Math.max(0, Number(parsed.count) || 0),
      firedSlots: Array.isArray(parsed.firedSlots) ? parsed.firedSlots.map(String) : [],
      lastShownAt: Number(parsed.lastShownAt) || 0,
    };
  } catch {
    return { dateKey: today, count: 0, firedSlots: [], lastShownAt: 0 };
  }
}

export function recordDailyPopupImpression(slotKey?: string | null, now = new Date()): DailyPopupState {
  const state = getDailyPopupState(now);
  const nextSlots =
    slotKey && !state.firedSlots.includes(slotKey)
      ? [...state.firedSlots, slotKey]
      : state.firedSlots;
  const next: DailyPopupState = {
    dateKey: state.dateKey,
    count: state.count + 1,
    firedSlots: nextSlots,
    lastShownAt: now.getTime(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function clearDailyPopupState(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DAILY_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  void openSwDb()
    .then((db) => {
      const tx = db.transaction(SW_STORE_NAME, 'readwrite');
      tx.objectStore(SW_STORE_NAME).delete(SW_DAILY_KEY);
    })
    .catch(() => {});
}

function openSwDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(SW_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SW_STORE_NAME)) {
        db.createObjectStore(SW_STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function syncSmartPopupStateToSwDb(
  config: SmartPopupConfig,
  candidates: SmartPopupAlertCandidate[],
): Promise<void> {
  try {
    const db = await openSwDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SW_STORE_NAME, 'readwrite');
      tx.objectStore(SW_STORE_NAME).put(
        {
          config: sanitizeSmartPopupConfig(config),
          candidates: candidates.slice(0, 12),
          updatedAt: Date.now(),
        },
        SW_STATE_KEY,
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore IDB errors in restricted contexts
  }
}

export async function syncDailyStateToSwDb(daily: DailyPopupState): Promise<void> {
  try {
    const db = await openSwDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SW_STORE_NAME, 'readwrite');
      tx.objectStore(SW_STORE_NAME).put(
        {
          dateKey: daily.dateKey,
          count: daily.count,
          firedSlots: daily.firedSlots,
          lastIndex: daily.count % 12,
        },
        SW_DAILY_KEY,
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore IDB errors
  }
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function registerSmartPopupPeriodicSync(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
  try {
    const reg = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
      periodicSync?: {
        register: (tag: string, options: { minInterval: number }) => Promise<void>;
      };
    };
    if (!reg.periodicSync?.register) return false;
    await reg.periodicSync.register(SW_PERIODIC_TAG, {
      minInterval: 4 * 60 * 60 * 1000, // 4 hours (~4x/day when supported by OS/browser)
    });
    return true;
  } catch {
    return false;
  }
}

export async function requestSmartPopupNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      void registerSmartPopupPeriodicSync();
    }
    return result;
  } catch {
    return Notification.permission;
  }
}

export async function showSmartNotificationNow(
  candidate: SmartPopupAlertCandidate,
  tag?: string,
): Promise<boolean> {
  if (getNotificationPermission() !== 'granted') return false;
  const options: NotificationOptions = {
    body: candidate.message || 'Tap to view your recommended pick.',
    icon: candidate.icon || '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: tag || `vb-smart-${candidate.key}-${Date.now()}`,
    data: { url: candidate.url || '/#/shop' },
  };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg?.showNotification) {
        await reg.showNotification(candidate.title, options);
        return true;
      }
    }
  } catch {
    // fallback below
  }
  try {
    const notif = new Notification(candidate.title, options);
    notif.onclick = () => {
      notif.close();
      window.focus();
      const target = candidate.url || '/#/shop';
      if (target.startsWith('/')) {
        window.location.assign(target);
      } else {
        window.location.href = target;
      }
    };
    return true;
  } catch {
    return false;
  }
}

export function triggerSwReminderCheck(): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    navigator.serviceWorker.controller?.postMessage({
      type: 'CHECK_SMART_POPUP_REMINDER',
    });
  } catch {
    // ignore
  }
}
