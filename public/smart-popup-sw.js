/* eslint-disable no-restricted-globals */
// Smart Popup & Interest Reminder Service Worker extension (loaded by Workbox importScripts)
// Handles:
//  1) notificationclick -> redirects straight to the product, service, or external link
//  2) periodicsync      -> displays up to maxPerDay (default 4) scheduled reminders even when tabs are closed
//  3) push              -> displays incoming push notification with safe URL redirect
//  4) message           -> allows the app to request an immediate schedule check

const VB_SW_DB_NAME = 'vyaparbazaar_smart_popup_db';
const VB_SW_STORE_NAME = 'state';
const VB_SW_STATE_KEY = 'latest';
const VB_SW_DAILY_KEY = 'daily';
const VB_SW_PERIODIC_TAG = 'vb-smart-popup-reminder';

function vbOpenDb() {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(VB_SW_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(VB_SW_STORE_NAME)) {
          db.createObjectStore(VB_SW_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

function vbIdbGet(key) {
  return vbOpenDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(VB_SW_STORE_NAME, 'readonly');
        const store = tx.objectStore(VB_SW_STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      }),
  );
}

function vbIdbSet(key, value) {
  return vbOpenDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(VB_SW_STORE_NAME, 'readwrite');
        const store = tx.objectStore(VB_SW_STORE_NAME);
        const req = store.put(value, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      }),
  );
}

function vbSanitizeRedirectUrl(raw) {
  if (!raw || typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed) return '/';
  if (trimmed.startsWith('/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed, self.location.origin);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // fallback to home
  }
  return '/';
}

function vbGetLocalDateKey(now) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function vbGetDueSlot(scheduleTimes, now) {
  if (!Array.isArray(scheduleTimes) || scheduleTimes.length === 0) return null;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const valid = scheduleTimes
    .map((t) => {
      const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(t || '').trim());
      if (!m) return null;
      return {
        label: `${String(m[1]).padStart(2, '0')}:${m[2]}`,
        minutes: Number(m[1]) * 60 + Number(m[2]),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.minutes - b.minutes);

  let due = null;
  for (const slot of valid) {
    if (slot.minutes <= nowMinutes) {
      due = slot.label;
    }
  }
  return due;
}

async function vbCheckAndShowScheduledReminder() {
  if (!self.registration || !self.registration.showNotification) return;
  const state = await vbIdbGet(VB_SW_STATE_KEY).catch(() => null);
  if (!state || !state.config) return;
  const cfg = state.config;
  if (!cfg.enabled || !cfg.backgroundAlertsEnabled) return;

  const candidates = Array.isArray(state.candidates) ? state.candidates : [];
  if (candidates.length === 0) return;

  const maxPerDay = Math.min(12, Math.max(1, Number(cfg.maxPerDay) || 4));
  const now = new Date();
  const dateKey = vbGetLocalDateKey(now);
  const dueSlot = vbGetDueSlot(cfg.scheduleTimes, now);
  if (!dueSlot) return;

  const prevDaily = (await vbIdbGet(VB_SW_DAILY_KEY).catch(() => null)) || {};
  const daily =
    prevDaily.dateKey === dateKey
      ? {
          dateKey,
          count: Number(prevDaily.count) || 0,
          firedSlots: Array.isArray(prevDaily.firedSlots) ? prevDaily.firedSlots : [],
          lastIndex: Number(prevDaily.lastIndex) || 0,
        }
      : { dateKey, count: 0, firedSlots: [], lastIndex: 0 };

  if (daily.count >= maxPerDay) return;
  if (daily.firedSlots.includes(dueSlot)) return;

  const chosen = candidates[daily.lastIndex % candidates.length];
  if (!chosen || !chosen.title) return;

  const targetUrl = vbSanitizeRedirectUrl(chosen.url);
  await self.registration.showNotification(chosen.title, {
    body: chosen.message || 'Tap to view your recommended pick.',
    icon: chosen.icon || '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: `vb-smart-${dateKey}-${dueSlot}`,
    renotify: true,
    requireInteraction: false,
    data: { url: targetUrl },
  });

  daily.count += 1;
  daily.firedSlots = [...daily.firedSlots, dueSlot];
  daily.lastIndex = (daily.lastIndex + 1) % Math.max(1, candidates.length);
  await vbIdbSet(VB_SW_DAILY_KEY, daily).catch(() => {});
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification && event.notification.data ? event.notification.data.url : '/';
  const targetUrl = vbSanitizeRedirectUrl(rawUrl);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      const isExternal = /^https?:\/\//i.test(targetUrl) && !targetUrl.startsWith(self.location.origin);
      if (!isExternal) {
        const resolved = new URL(targetUrl, self.location.origin).toString();
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && 'focus' in client) {
            if ('navigate' in client) {
              return client.navigate(resolved).then(() => client.focus()).catch(() => client.focus());
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(resolved);
        }
      } else if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});

self.addEventListener('periodicsync', (event) => {
  if (event.tag === VB_SW_PERIODIC_TAG) {
    event.waitUntil(vbCheckAndShowScheduledReminder());
  }
});

self.addEventListener('push', (event) => {
  if (!event.data) return;
  event.waitUntil(
    (async () => {
      let payload = {};
      try {
        payload = event.data.json();
      } catch {
        payload = { title: 'VyaparBazaar', body: event.data.text() };
      }
      const title = String(payload.title || 'VyaparBazaar').slice(0, 100);
      const body = String(payload.body || payload.message || 'Tap to view offer').slice(0, 220);
      const targetUrl = vbSanitizeRedirectUrl(payload.url || '/');
      await self.registration.showNotification(title, {
        body,
        icon: vbSanitizeRedirectUrl(payload.icon || '/pwa-192x192.png'),
        badge: '/pwa-192x192.png',
        tag: payload.tag || `vb-push-${Date.now()}`,
        renotify: true,
        data: { url: targetUrl },
      });
    })(),
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (data && data.type === 'CHECK_SMART_POPUP_REMINDER') {
    event.waitUntil(vbCheckAndShowScheduledReminder());
  }
});
