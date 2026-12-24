import { useEffect, useMemo, useState } from 'react';
import { StoreAvailabilityConfig, StoreAvailabilityMode } from '../types/commerce';

export const DEFAULT_STORE_AVAILABILITY: StoreAvailabilityConfig = {
  mode: 'online',
  reopenAtIso: '',
  closedMessage: '',
  autoScheduleEnabled: false,
  openTime: '09:00',
  closeTime: '21:00',
  closedDays: [],
};

export interface EvaluatedStoreAvailability {
  isOnline: boolean;
  reason: 'manual_online' | 'manual_offline' | 'manual_offline_expired' | 'schedule_open' | 'schedule_closed' | 'closed_day';
  reopenDate: Date | null;
  reopenLabelEn: string;
  reopenLabelHi: string;
  messageEn: string;
  messageHi: string;
  shortLabelEn: string;
  shortLabelHi: string;
  isAutoMode: boolean;
  countdownLabelEn: string;
  countdownLabelHi: string;
}

const DAY_NAMES_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_NAMES_HI = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];

export function sanitizeTimeHHMM(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) return trimmed;
  return fallback;
}

export function sanitizeStoreAvailability(
  raw?: Partial<StoreAvailabilityConfig> | null,
): StoreAvailabilityConfig {
  const mode: StoreAvailabilityMode =
    raw?.mode === 'offline' || raw?.mode === 'auto' ? raw.mode : 'online';
  const reopenAtIso =
    typeof raw?.reopenAtIso === 'string' && raw.reopenAtIso.trim()
      ? raw.reopenAtIso.trim().slice(0, 40)
      : '';
  const closedMessage =
    typeof raw?.closedMessage === 'string'
      ? raw.closedMessage.trim().slice(0, 240)
      : '';
  const autoScheduleEnabled = Boolean(raw?.autoScheduleEnabled);
  const openTime = sanitizeTimeHHMM(raw?.openTime, '09:00');
  const closeTime = sanitizeTimeHHMM(raw?.closeTime, '21:00');
  const closedDays = Array.isArray(raw?.closedDays)
    ? Array.from(
        new Set(
          raw.closedDays
            .map((d) => Number(d))
            .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
        ),
      ).slice(0, 7)
    : [];

  return {
    mode,
    reopenAtIso,
    closedMessage,
    autoScheduleEnabled,
    openTime,
    closeTime,
    closedDays,
  };
}

function parseMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  return (Number(hStr) || 0) * 60 + (Number(mStr) || 0);
}

function formatDateTimeForLang(dt: Date, lang: 'en' | 'hi'): string {
  try {
    const now = new Date();
    const isToday =
      dt.getFullYear() === now.getFullYear() &&
      dt.getMonth() === now.getMonth() &&
      dt.getDate() === now.getDate();
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    const isTomorrow =
      dt.getFullYear() === tomorrow.getFullYear() &&
      dt.getMonth() === tomorrow.getMonth() &&
      dt.getDate() === tomorrow.getDate();

    const timeStr = dt.toLocaleTimeString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    if (isToday) {
      return lang === 'hi' ? `आज ${timeStr}` : `Today at ${timeStr}`;
    }
    if (isTomorrow) {
      return lang === 'hi' ? `कल ${timeStr}` : `Tomorrow at ${timeStr}`;
    }
    const dateStr = dt.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    return lang === 'hi' ? `${dateStr}, ${timeStr}` : `${dateStr} at ${timeStr}`;
  } catch {
    return dt.toLocaleString();
  }
}

function formatCountdown(target: Date, now: Date, lang: 'en' | 'hi'): string {
  const diffMs = target.getTime() - now.getTime();
  if (diffMs <= 0) return '';
  const totalMins = Math.ceil(diffMs / 60_000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  if (days > 0) {
    return lang === 'hi' ? `${days} दिन ${hours} घंटे में` : `in ${days}d ${hours}h`;
  }
  if (hours > 0) {
    return lang === 'hi' ? `${hours} घंटे ${mins} मिनट में` : `in ${hours}h ${mins}m`;
  }
  return lang === 'hi' ? `${mins} मिनट में` : `in ${mins}m`;
}

function computeNextScheduledOpen(
  now: Date,
  openTime: string,
  closedDays: number[],
): Date {
  const [oh, om] = openTime.split(':').map((n) => Number(n) || 0);
  for (let offset = 0; offset <= 7; offset += 1) {
    const candidate = new Date(now);
    candidate.setDate(now.getDate() + offset);
    candidate.setHours(oh, om, 0, 0);
    if (closedDays.includes(candidate.getDay())) continue;
    if (candidate.getTime() > now.getTime()) {
      return candidate;
    }
  }
  const fallback = new Date(now);
  fallback.setDate(now.getDate() + 1);
  fallback.setHours(oh, om, 0, 0);
  return fallback;
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr) || 0;
  const m = Number(mStr) || 0;
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

export function formatClosedDaysSummary(closedDays: number[], lang: 'en' | 'hi'): string {
  if (!closedDays.length) return '';
  return closedDays
    .map((d) => (lang === 'hi' ? DAY_NAMES_HI[d] : DAY_NAMES_EN[d]))
    .filter(Boolean)
    .join(', ');
}

export function evaluateStoreAvailability(
  rawConfig?: Partial<StoreAvailabilityConfig> | null,
  now: Date = new Date(),
): EvaluatedStoreAvailability {
  const cfg = sanitizeStoreAvailability(rawConfig);
  const customMsg = cfg.closedMessage || '';

  const buildOpenResult = (
    reason: EvaluatedStoreAvailability['reason'],
    isAutoMode: boolean,
  ): EvaluatedStoreAvailability => ({
    isOnline: true,
    reason,
    reopenDate: null,
    reopenLabelEn: '',
    reopenLabelHi: '',
    messageEn: 'Store is open and accepting orders.',
    messageHi: 'स्टोर चालू है और ऑर्डर स्वीकार किए जा रहे हैं।',
    shortLabelEn: isAutoMode ? 'Auto · Open' : 'Store Online',
    shortLabelHi: isAutoMode ? 'ऑटो · चालू' : 'स्टोर चालू',
    isAutoMode,
    countdownLabelEn: '',
    countdownLabelHi: '',
  });

  const buildClosedResult = (
    reason: EvaluatedStoreAvailability['reason'],
    reopenDate: Date | null,
    isAutoMode: boolean,
  ): EvaluatedStoreAvailability => {
    const reopenLabelEn = reopenDate ? formatDateTimeForLang(reopenDate, 'en') : '';
    const reopenLabelHi = reopenDate ? formatDateTimeForLang(reopenDate, 'hi') : '';
    const countdownLabelEn = reopenDate ? formatCountdown(reopenDate, now, 'en') : '';
    const countdownLabelHi = reopenDate ? formatCountdown(reopenDate, now, 'hi') : '';

    const defaultEn = reopenLabelEn
      ? `Our store is currently closed. We will reopen ${reopenLabelEn}. You can browse products & services now and order once we reopen.`
      : 'Our store is currently closed / offline. You can browse all products & services now and place your order when we reopen.';
    const defaultHi = reopenLabelHi
      ? `हमारा स्टोर अभी बंद है। यह ${reopenLabelHi} को फिर से खुलेगा। आप अभी प्रोडक्ट व सर्विस देख सकते हैं और खुलने पर ऑर्डर कर सकते हैं।`
      : 'हमारा स्टोर अभी बंद / ऑफलाइन है। आप अभी सभी प्रोडक्ट व सर्विस देख सकते हैं और खुलने के बाद ऑर्डर कर सकते हैं।';

    return {
      isOnline: false,
      reason,
      reopenDate,
      reopenLabelEn,
      reopenLabelHi,
      messageEn: customMsg || defaultEn,
      messageHi: customMsg || defaultHi,
      shortLabelEn: isAutoMode ? 'Auto · Closed' : 'Store Offline',
      shortLabelHi: isAutoMode ? 'ऑटो · बंद' : 'स्टोर बंद',
      isAutoMode,
      countdownLabelEn,
      countdownLabelHi,
    };
  };

  // Helper to evaluate daily schedule
  const evaluateSchedule = (): EvaluatedStoreAvailability => {
    const openTime = cfg.openTime || '09:00';
    const closeTime = cfg.closeTime || '21:00';
    const closedDays = cfg.closedDays || [];
    const day = now.getDay();
    const curMin = now.getHours() * 60 + now.getMinutes();
    const openMin = parseMinutes(openTime);
    const closeMin = parseMinutes(closeTime);

    // Overnight shift (e.g., 18:00 -> 02:00)
    const isOvernight = closeMin <= openMin;
    const isClosedDay = closedDays.includes(day);

    if (!isClosedDay) {
      if (isOvernight) {
        if (curMin >= openMin || curMin < closeMin) {
          return buildOpenResult('schedule_open', true);
        }
      } else if (curMin >= openMin && curMin < closeMin) {
        return buildOpenResult('schedule_open', true);
      }
    }

    const nextOpen = computeNextScheduledOpen(now, openTime, closedDays);
    return buildClosedResult(isClosedDay ? 'closed_day' : 'schedule_closed', nextOpen, true);
  };

  // 1) Manual ONLINE (always wins over leftover schedule flags)
  if (cfg.mode === 'online') {
    return buildOpenResult('manual_online', false);
  }

  // 2) Manual OFFLINE
  if (cfg.mode === 'offline') {
    if (cfg.reopenAtIso) {
      const parsed = new Date(cfg.reopenAtIso);
      if (!Number.isNaN(parsed.getTime())) {
        if (parsed.getTime() > now.getTime()) {
          return buildClosedResult('manual_offline', parsed, false);
        }
        // Scheduled reopen time has already passed!
        if (cfg.autoScheduleEnabled) {
          return evaluateSchedule();
        }
        return buildOpenResult('manual_offline_expired', false);
      }
    }
    return buildClosedResult('manual_offline', null, false);
  }

  // 3) Automatic daily schedule
  if (cfg.mode === 'auto') {
    return evaluateSchedule();
  }

  return buildOpenResult('manual_online', false);
}

/**
 * Live hook that re-evaluates store availability every 30 seconds so
 * scheduled open/close times and reopen timers flip automatically on all devices.
 */
export function useStoreAvailability(
  config?: Partial<StoreAvailabilityConfig> | null,
): EvaluatedStoreAvailability {
  const [tick, setTick] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setTick(Date.now());
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  return useMemo(
    () => evaluateStoreAvailability(config, new Date(tick)),
    [config, tick],
  );
}
