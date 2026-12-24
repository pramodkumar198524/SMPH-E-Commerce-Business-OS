import {
  AnnouncementAnimationStyle,
  AnnouncementBarConfig,
  AnnouncementBarItem,
  AnnouncementSpeed,
  AnnouncementTheme,
} from '../types/commerce';

export const DEFAULT_ANNOUNCEMENT_BAR_CONFIG: AnnouncementBarConfig = {
  enabled: false,
  items: [
    {
      id: 'ann_default_1',
      text: 'Free local delivery on orders above ₹499 · Fresh stock daily!',
    },
    {
      id: 'ann_default_2',
      text: 'Special festival offers live now — check Coupons & Deals!',
    },
  ],
  animation: 'marquee',
  theme: 'emerald',
  speed: 'normal',
  pauseOnHover: true,
  dismissible: false,
};

export const ANNOUNCEMENT_THEMES: Record<
  AnnouncementTheme,
  { label: string; labelHi: string; bgClass: string; textClass: string; swatch: string }
> = {
  emerald: {
    label: 'Emerald',
    labelHi: 'एमरल्ड हरा',
    bgClass: 'bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900',
    textClass: 'text-white',
    swatch: 'from-emerald-950 to-teal-800',
  },
  crimson: {
    label: 'Festival Red',
    labelHi: 'फेस्टिव लाल',
    bgClass: 'bg-gradient-to-r from-rose-900 via-red-800 to-orange-800',
    textClass: 'text-white',
    swatch: 'from-rose-900 to-orange-700',
  },
  amber: {
    label: 'Gold Amber',
    labelHi: 'गोल्ड एम्बर',
    bgClass: 'bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400',
    textClass: 'text-stone-950',
    swatch: 'from-amber-500 to-yellow-400',
  },
  royal: {
    label: 'Royal Indigo',
    labelHi: 'रॉयल नीला',
    bgClass: 'bg-gradient-to-r from-indigo-950 via-indigo-900 to-violet-900',
    textClass: 'text-white',
    swatch: 'from-indigo-950 to-violet-800',
  },
  midnight: {
    label: 'Midnight',
    labelHi: 'डार्क ब्लैक',
    bgClass: 'bg-gradient-to-r from-stone-950 via-zinc-900 to-stone-900',
    textClass: 'text-white',
    swatch: 'from-stone-950 to-zinc-800',
  },
  sunset: {
    label: 'Sunset Pink',
    labelHi: 'सनसेट पिंक',
    bgClass: 'bg-gradient-to-r from-fuchsia-900 via-pink-800 to-rose-800',
    textClass: 'text-white',
    swatch: 'from-fuchsia-900 to-rose-700',
  },
};

export function sanitizeAnnouncementUrl(raw?: string): string {
  const value = (raw || '').trim();
  if (!value) return '';
  if (value.startsWith('/')) {
    return value.slice(0, 500);
  }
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

export function sanitizeAnnouncementBarConfig(
  raw?: Partial<AnnouncementBarConfig> | null,
): AnnouncementBarConfig {
  const animation: AnnouncementAnimationStyle =
    raw?.animation === 'slide' || raw?.animation === 'pulse' || raw?.animation === 'static'
      ? raw.animation
      : 'marquee';
  const theme: AnnouncementTheme =
    raw?.theme && raw.theme in ANNOUNCEMENT_THEMES ? raw.theme : 'emerald';
  const speed: AnnouncementSpeed =
    raw?.speed === 'slow' || raw?.speed === 'fast' ? raw.speed : 'normal';

  const rawItems = Array.isArray(raw?.items) ? raw.items : DEFAULT_ANNOUNCEMENT_BAR_CONFIG.items;
  const items: AnnouncementBarItem[] = rawItems
    .slice(0, 10)
    .map((item, idx) => {
      const text = String(item?.text || '').trim().slice(0, 180);
      if (!text) return null;
      const cleanLink = sanitizeAnnouncementUrl(item?.linkUrl);
      const id = String(item?.id || `ann_${idx + 1}`)
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 48);
      return cleanLink ? { id, text, linkUrl: cleanLink } : { id, text };
    })
    .filter((x): x is AnnouncementBarItem => Boolean(x));

  return {
    enabled: Boolean(raw?.enabled),
    items,
    animation,
    theme,
    speed,
    pauseOnHover: raw?.pauseOnHover !== false,
    dismissible: Boolean(raw?.dismissible),
  };
}
