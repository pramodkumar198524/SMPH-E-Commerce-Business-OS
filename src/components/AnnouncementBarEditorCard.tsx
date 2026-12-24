import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Megaphone,
  Plus,
  Power,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  AnnouncementAnimationStyle,
  AnnouncementBarConfig,
  AnnouncementBarItem,
  AnnouncementSpeed,
  AnnouncementTheme,
} from '../types/commerce';
import {
  ANNOUNCEMENT_THEMES,
  DEFAULT_ANNOUNCEMENT_BAR_CONFIG,
  sanitizeAnnouncementBarConfig,
} from '../utils/announcementBar';
import { useAppLang } from '../utils/i18n';
import { AnimatedAnnouncementBar } from './AnimatedAnnouncementBar';

interface AnnouncementBarEditorCardProps {
  config?: AnnouncementBarConfig | null;
  onSaveConfig: (next: AnnouncementBarConfig) => Promise<void> | void;
}

const ANIMATION_OPTIONS: { id: AnnouncementAnimationStyle; label: string; labelHi: string }[] = [
  { id: 'marquee', label: 'Marquee Scroll', labelHi: 'स्क्रॉलिंग पट्टी' },
  { id: 'slide', label: 'Slide & Fade', labelHi: 'स्लाइड बदलना' },
  { id: 'pulse', label: 'Shimmer Glow', labelHi: 'चमक (ग्लो)' },
  { id: 'static', label: 'Static Bar', labelHi: 'स्थिर (स्टैटिक)' },
];

const SPEED_OPTIONS: { id: AnnouncementSpeed; label: string; labelHi: string }[] = [
  { id: 'slow', label: 'Slow', labelHi: 'धीमा' },
  { id: 'normal', label: 'Normal', labelHi: 'सामान्य' },
  { id: 'fast', label: 'Fast', labelHi: 'तेज़' },
];

export const AnnouncementBarEditorCard: React.FC<AnnouncementBarEditorCardProps> = ({
  config,
  onSaveConfig,
}) => {
  const [lang] = useAppLang();
  const hi = lang === 'hi';

  const [enabled, setEnabled] = useState(false);
  const [items, setItems] = useState<AnnouncementBarItem[]>(DEFAULT_ANNOUNCEMENT_BAR_CONFIG.items);
  const [animation, setAnimation] = useState<AnnouncementAnimationStyle>('marquee');
  const [theme, setTheme] = useState<AnnouncementTheme>('emerald');
  const [speed, setSpeed] = useState<AnnouncementSpeed>('normal');
  const [pauseOnHover, setPauseOnHover] = useState(true);
  const [dismissible, setDismissible] = useState(false);

  const [newText, setNewText] = useState('');
  const [newLink, setNewLink] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const hydrated = sanitizeAnnouncementBarConfig(config || DEFAULT_ANNOUNCEMENT_BAR_CONFIG);
    setEnabled(hydrated.enabled);
    setItems(hydrated.items.length > 0 ? hydrated.items : DEFAULT_ANNOUNCEMENT_BAR_CONFIG.items);
    setAnimation(hydrated.animation);
    setTheme(hydrated.theme);
    setSpeed(hydrated.speed);
    setPauseOnHover(hydrated.pauseOnHover !== false);
    setDismissible(Boolean(hydrated.dismissible));
  }, [config]);

  const showToast = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? '' : prev));
    }, 3000);
  };

  const draftConfig: AnnouncementBarConfig = sanitizeAnnouncementBarConfig({
    enabled,
    items,
    animation,
    theme,
    speed,
    pauseOnHover,
    dismissible,
  });

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    try {
      await onSaveConfig(draftConfig);
      showToast(
        hi
          ? 'एनिमेटेड अनाउंसमेंट बार सेव हो गया!'
          : 'Animated announcement bar saved!',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggle = async () => {
    const nextEnabled = !enabled;
    setEnabled(nextEnabled);
    setSaving(true);
    try {
      await onSaveConfig(
        sanitizeAnnouncementBarConfig({
          ...draftConfig,
          enabled: nextEnabled,
        }),
      );
      showToast(
        nextEnabled
          ? hi ? 'अनाउंसमेंट बार चालू (ON) हो गया।' : 'Announcement bar turned ON.'
          : hi ? 'अनाउंसमेंट बार बंद (OFF) हो गया।' : 'Announcement bar turned OFF.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddItem = () => {
    const cleanText = newText.trim();
    if (!cleanText || items.length >= 10) return;
    const entry: AnnouncementBarItem = {
      id: `ann_${Date.now().toString(36)}`,
      text: cleanText.slice(0, 180),
      ...(newLink.trim() ? { linkUrl: newLink.trim().slice(0, 500) } : {}),
    };
    setItems((prev) => [...prev, entry]);
    setNewText('');
    setNewLink('');
  };

  const handleUpdateItem = (id: string, patch: Partial<AnnouncementBarItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleReset = async () => {
    setSaving(true);
    try {
      const clean = sanitizeAnnouncementBarConfig(DEFAULT_ANNOUNCEMENT_BAR_CONFIG);
      setEnabled(false);
      setItems(clean.items);
      setAnimation(clean.animation);
      setTheme(clean.theme);
      setSpeed(clean.speed);
      setPauseOnHover(true);
      setDismissible(false);
      await onSaveConfig(clean);
      setConfirmOff(false);
      showToast(hi ? 'अनाउंसमेंट बार रीसेट और बंद हो गया।' : 'Announcement bar reset & disabled.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-emerald-950 text-amber-300 flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              {hi ? 'एनिमेटेड अनाउंसमेंट बार (Top Ticker)' : 'Animated Announcement Bar'}
            </h3>
            <p className="text-[11px] text-stone-500">
              {hi
                ? 'स्टोर के सबसे ऊपर चलने वाली ऑफर, सूचना या अलर्ट पट्टी को सेट, एडिट और चालू/बंद करें।'
                : 'Configure a live scrolling, sliding, or glowing announcement ticker at the top of your storefront.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleQuickToggle}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
            enabled
              ? 'bg-emerald-900 text-white border-emerald-900 hover:bg-emerald-950'
              : 'bg-stone-100 text-stone-700 border-stone-300 hover:bg-stone-200'
          }`}
        >
          <Power className="w-3.5 h-3.5" />
          {enabled ? (hi ? 'चालू (ON)' : 'ON') : hi ? 'बंद (OFF)' : 'OFF'}
        </button>
      </div>

      {/* Live Preview */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500">
          <span>{hi ? 'लाइव प्रीव्यू' : 'Live Preview'}</span>
          {!enabled && (
            <span className="text-amber-700">
              {hi ? 'अभी स्टोर पर बंद है (ON करें दिखाने के लिए)' : 'Currently OFF on storefront'}
            </span>
          )}
        </div>
        <AnimatedAnnouncementBar config={draftConfig} previewMode />
      </div>

      {/* Style, Speed & Theme Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-stone-100">
        <div className="md:col-span-5 space-y-1.5">
          <label className="text-[11px] font-bold text-stone-700">
            {hi ? 'एनिमेशन स्टाइल' : 'Animation Style'}
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {ANIMATION_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAnimation(opt.id)}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold text-left ${
                  animation === opt.id
                    ? 'bg-emerald-900 text-white border-emerald-900'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {hi ? opt.labelHi : opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-3 space-y-1.5">
          <label className="text-[11px] font-bold text-stone-700">
            {hi ? 'स्पीड' : 'Speed'}
          </label>
          <div className="flex gap-1.5">
            {SPEED_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSpeed(opt.id)}
                className={`flex-1 px-2 py-1.5 rounded-lg border text-[11px] font-semibold ${
                  speed === opt.id
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {hi ? opt.labelHi : opt.label}
              </button>
            ))}
          </div>
          <div className="pt-1 space-y-1">
            <label className="flex items-center gap-1.5 text-[11px] text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={pauseOnHover}
                onChange={(e) => setPauseOnHover(e.target.checked)}
              />
              {hi ? 'माउस ले जाने पर रुके' : 'Pause on hover'}
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={dismissible}
                onChange={(e) => setDismissible(e.target.checked)}
              />
              {hi ? 'ग्राहक बंद (×) कर सके' : 'Allow close (×)'}
            </label>
          </div>
        </div>

        <div className="md:col-span-4 space-y-1.5">
          <label className="text-[11px] font-bold text-stone-700">
            {hi ? 'रंग थीम' : 'Color Theme'}
          </label>
          <div className="grid grid-cols-3 gap-1.5">
            {(Object.keys(ANNOUNCEMENT_THEMES) as AnnouncementTheme[]).map((key) => {
              const t = ANNOUNCEMENT_THEMES[key];
              const active = theme === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTheme(key)}
                  className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-[10px] font-semibold ${
                    active ? 'border-stone-900 ring-1 ring-stone-900 bg-stone-50' : 'border-stone-200'
                  }`}
                >
                  <span className={`w-3.5 h-3.5 rounded-full bg-gradient-to-r ${t.swatch} shrink-0`} />
                  <span className="truncate">{hi ? t.labelHi : t.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Messages List */}
      <div className="space-y-2 pt-2 border-t border-stone-100">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-bold text-stone-700">
            {hi ? `मैसेज लिस्ट (${items.length}/10)` : `Announcement Messages (${items.length}/10)`}
          </label>
        </div>

        <div className="space-y-2">
          {items.map((item, idx) => (
            <div
              key={item.id}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2 rounded-lg bg-stone-50 border border-stone-200"
            >
              <input
                type="text"
                maxLength={180}
                value={item.text}
                onChange={(e) => handleUpdateItem(item.id, { text: e.target.value })}
                placeholder={hi ? 'अनाउंसमेंट मैसेज लिखें...' : 'Announcement text...'}
                className="sm:col-span-6 px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-md"
              />
              <input
                type="text"
                maxLength={500}
                value={item.linkUrl || ''}
                onChange={(e) => handleUpdateItem(item.id, { linkUrl: e.target.value })}
                placeholder={hi ? 'क्लिक लिंक (वैकल्पिक, https://...)' : 'Optional link (https://... or /#/services)'}
                className="sm:col-span-4 px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-md"
              />
              <div className="sm:col-span-2 flex items-center justify-end gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMove(idx, -1)}
                  className="p-1 rounded border border-stone-200 bg-white text-stone-600 hover:bg-stone-100 disabled:opacity-35"
                  title="Move up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === items.length - 1}
                  onClick={() => handleMove(idx, 1)}
                  className="p-1 rounded border border-stone-200 bg-white text-stone-600 hover:bg-stone-100 disabled:opacity-35"
                  title="Move down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemoveItem(item.id)}
                  className="p-1 rounded border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                  title={hi ? 'हटाएं' : 'Delete'}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Add new message */}
        {items.length < 10 && (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
            <input
              type="text"
              maxLength={180}
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder={hi ? 'नया मैसेज जोड़ें...' : 'Add a new announcement...'}
              className="sm:col-span-6 px-2.5 py-1.5 text-xs bg-white border border-dashed border-emerald-400 rounded-md"
            />
            <input
              type="text"
              maxLength={500}
              value={newLink}
              onChange={(e) => setNewLink(e.target.value)}
              placeholder={hi ? 'लिंक URL (वैकल्पिक)' : 'Optional redirect link'}
              className="sm:col-span-4 px-2.5 py-1.5 text-xs bg-white border border-dashed border-stone-300 rounded-md"
            />
            <button
              type="button"
              disabled={!newText.trim()}
              onClick={handleAddItem}
              className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-md bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-bold hover:bg-emerald-100 disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" />
              {hi ? 'जोड़ें' : 'Add'}
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div className="px-3 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 text-emerald-300" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice('')}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
        {!confirmOff ? (
          <button
            type="button"
            onClick={() => setConfirmOff(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 text-stone-700 text-xs font-semibold hover:bg-stone-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {hi ? 'रीसेट व बंद करें' : 'Reset & Turn Off'}
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              disabled={saving}
              onClick={handleReset}
              className="px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-bold hover:bg-rose-800"
            >
              {hi ? 'हाँ, रीसेट करें' : 'Confirm Reset'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmOff(false)}
              className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs text-stone-700"
            >
              {hi ? 'रद्द करें' : 'Cancel'}
            </button>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-bold hover:bg-emerald-950 disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? '...' : hi ? 'अनाउंसमेंट बार सेव करें' : 'Save Announcement Bar'}
        </button>
      </div>
    </form>
  );
};
