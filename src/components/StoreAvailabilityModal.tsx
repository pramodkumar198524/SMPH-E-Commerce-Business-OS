import React, { useEffect, useState } from 'react';
import { CalendarClock, Check, Clock, Power, Store, X } from 'lucide-react';
import { StoreAvailabilityConfig, StoreAvailabilityMode } from '../types/commerce';
import { useAppLang } from '../utils/i18n';
import {
  DEFAULT_STORE_AVAILABILITY,
  evaluateStoreAvailability,
  formatTime12h,
  sanitizeStoreAvailability,
} from '../utils/storeAvailability';

interface StoreAvailabilityModalProps {
  open: boolean;
  initialConfig?: StoreAvailabilityConfig | null;
  onClose: () => void;
  onSave: (next: StoreAvailabilityConfig) => Promise<void>;
}

const WEEKDAYS: { day: number; en: string; hi: string }[] = [
  { day: 0, en: 'Sun', hi: 'रवि' },
  { day: 1, en: 'Mon', hi: 'सोम' },
  { day: 2, en: 'Tue', hi: 'मंगल' },
  { day: 3, en: 'Wed', hi: 'बुध' },
  { day: 4, en: 'Thu', hi: 'गुरु' },
  { day: 5, en: 'Fri', hi: 'शुक्र' },
  { day: 6, en: 'Sat', hi: 'शनि' },
];

function toDatetimeLocalValue(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export const StoreAvailabilityModal: React.FC<StoreAvailabilityModalProps> = ({
  open,
  initialConfig,
  onClose,
  onSave,
}) => {
  const [lang] = useAppLang();
  const hi = lang === 'hi';

  const [mode, setMode] = useState<StoreAvailabilityMode>('online');
  const [reopenLocal, setReopenLocal] = useState('');
  const [closedMessage, setClosedMessage] = useState('');
  const [autoScheduleEnabled, setAutoScheduleEnabled] = useState(false);
  const [openTime, setOpenTime] = useState('09:00');
  const [closeTime, setCloseTime] = useState('21:00');
  const [closedDays, setClosedDays] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (!open) return;
    const cfg = sanitizeStoreAvailability(initialConfig || DEFAULT_STORE_AVAILABILITY);
    setMode(cfg.mode);
    setReopenLocal(toDatetimeLocalValue(cfg.reopenAtIso));
    setClosedMessage(cfg.closedMessage || '');
    setAutoScheduleEnabled(cfg.mode === 'auto' || Boolean(cfg.autoScheduleEnabled));
    setOpenTime(cfg.openTime || '09:00');
    setCloseTime(cfg.closeTime || '21:00');
    setClosedDays(cfg.closedDays || []);
    setSaveError('');
  }, [open, initialConfig]);

  if (!open) return null;

  const buildDraftConfig = (): StoreAvailabilityConfig => {
    const reopenAtIso = reopenLocal ? new Date(reopenLocal).toISOString() : '';
    return sanitizeStoreAvailability({
      mode,
      reopenAtIso: mode === 'offline' ? reopenAtIso : '',
      closedMessage,
      autoScheduleEnabled: mode === 'auto',
      openTime,
      closeTime,
      closedDays,
    });
  };

  const preview = evaluateStoreAvailability(buildDraftConfig(), new Date());

  const applyReopenPresetHours = (hours: number) => {
    const dt = new Date(Date.now() + hours * 3_600_000);
    setMode('offline');
    setReopenLocal(toDatetimeLocalValue(dt.toISOString()));
  };

  const applyTomorrowTime = (hour: number, minute = 0) => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 1);
    dt.setHours(hour, minute, 0, 0);
    setMode('offline');
    setReopenLocal(toDatetimeLocalValue(dt.toISOString()));
  };

  const toggleClosedDay = (day: number) => {
    setClosedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaveError('');
    try {
      await onSave(buildDraftConfig());
      onClose();
    } catch (err) {
      console.error('Store availability save failed:', err);
      setSaveError(
        hi
          ? 'स्टोर स्टेटस सेव नहीं हो सका। कृपया इंटरनेट व एडमिन लॉगिन जांचें।'
          : 'Could not save store status. Please check your connection and admin sign-in.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-stone-200 overflow-hidden max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-stone-950 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                preview.isOnline ? 'bg-emerald-600' : 'bg-rose-600'
              }`}
            >
              <Store className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold truncate">
                {hi ? 'स्टोर ऑनलाइन / ऑफलाइन व ऑटो टाइमिंग' : 'Store Online / Offline & Auto Schedule'}
              </h2>
              <p className="text-[11px] text-stone-300">
                {hi
                  ? 'ऑफलाइन होने पर प्रोडक्ट व सर्विस दिखेंगे, लेकिन ऑर्डर पर बंद का पॉपअप दिखेगा।'
                  : 'When offline, buyers can browse everything, but orders show a Store Closed popup.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-stone-300 hover:bg-white/10 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-5 overflow-y-auto">
          {/* 3-Way Master Mode Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-stone-800">
              {hi ? 'स्टोर मोड चुनें' : 'Select Store Mode'}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setMode('online')}
                className={`p-3 rounded-xl border-2 text-left transition-colors ${
                  mode === 'online'
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Power className="w-3.5 h-3.5 text-emerald-700" />
                  {hi ? 'ऑनलाइन (चालू)' : 'Online (Open)'}
                </div>
                <p className="text-[10px] text-stone-500 mt-0.5">
                  {hi ? 'अभी ऑर्डर स्वीकार करें' : 'Accept orders now'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setMode('offline')}
                className={`p-3 rounded-xl border-2 text-left transition-colors ${
                  mode === 'offline'
                    ? 'border-rose-700 bg-rose-50 text-rose-950'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Power className="w-3.5 h-3.5 text-rose-700" />
                  {hi ? 'ऑफलाइन (बंद)' : 'Offline (Closed)'}
                </div>
                <p className="text-[10px] text-stone-500 mt-0.5">
                  {hi ? 'तुरंत बंद व टाइमिंग सेट करें' : 'Pause orders & set reopen time'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('auto');
                  setAutoScheduleEnabled(true);
                }}
                className={`p-3 rounded-xl border-2 text-left transition-colors ${
                  mode === 'auto'
                    ? 'border-amber-600 bg-amber-50 text-amber-950'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <CalendarClock className="w-3.5 h-3.5 text-amber-700" />
                  {hi ? 'ऑटो टाइमिंग' : 'Auto Schedule'}
                </div>
                <p className="text-[10px] text-stone-500 mt-0.5">
                  {hi ? 'समय के अनुसार चालू/बंद' : 'Open/close automatically'}
                </p>
              </button>
            </div>
          </div>

          {/* Offline Reopening Timer & Message */}
          {mode === 'offline' && (
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-rose-950">
                <Clock className="w-4 h-4 text-rose-700" />
                {hi ? 'स्टोर वापस कब चालू होगा? (टाइमिंग सेट करें)' : 'When Will the Store Reopen?'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyReopenPresetHours(1)}
                  className="px-2.5 py-1 rounded-md bg-white border border-rose-200 text-[11px] font-semibold text-rose-900 hover:bg-rose-100"
                >
                  +1 {hi ? 'घंटा' : 'hr'}
                </button>
                <button
                  type="button"
                  onClick={() => applyReopenPresetHours(2)}
                  className="px-2.5 py-1 rounded-md bg-white border border-rose-200 text-[11px] font-semibold text-rose-900 hover:bg-rose-100"
                >
                  +2 {hi ? 'घंटे' : 'hrs'}
                </button>
                <button
                  type="button"
                  onClick={() => applyReopenPresetHours(4)}
                  className="px-2.5 py-1 rounded-md bg-white border border-rose-200 text-[11px] font-semibold text-rose-900 hover:bg-rose-100"
                >
                  +4 {hi ? 'घंटे' : 'hrs'}
                </button>
                <button
                  type="button"
                  onClick={() => applyTomorrowTime(9, 0)}
                  className="px-2.5 py-1 rounded-md bg-white border border-rose-200 text-[11px] font-semibold text-rose-900 hover:bg-rose-100"
                >
                  {hi ? 'कल सुबह 9:00 AM' : 'Tomorrow 9:00 AM'}
                </button>
                <button
                  type="button"
                  onClick={() => applyTomorrowTime(10, 0)}
                  className="px-2.5 py-1 rounded-md bg-white border border-rose-200 text-[11px] font-semibold text-rose-900 hover:bg-rose-100"
                >
                  {hi ? 'कल सुबह 10:00 AM' : 'Tomorrow 10:00 AM'}
                </button>
                {reopenLocal && (
                  <button
                    type="button"
                    onClick={() => setReopenLocal('')}
                    className="px-2.5 py-1 rounded-md bg-stone-200 text-[11px] font-semibold text-stone-700 hover:bg-stone-300"
                  >
                    {hi ? 'टाइम हटाएँ' : 'Clear'}
                  </button>
                )}
              </div>
              <input
                type="datetime-local"
                value={reopenLocal}
                onChange={(e) => setReopenLocal(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-rose-300 rounded-lg font-mono"
              />
              <p className="text-[11px] text-rose-900/80">
                {hi
                  ? 'यह समय पूरा होते ही स्टोर अपने आप ऑनलाइन चालू हो जाएगा और ग्राहक को यही खुलने का समय ऊपर बैनर व पॉपअप में दिखेगा।'
                  : 'Customers see this exact reopening time in the top banner & order popup, and the store auto-reopens once the time arrives.'}
              </p>
            </div>
          )}

          {/* Custom Closed Message */}
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              {hi ? 'ग्राहक के लिए स्टोर बंद मैसेज (वैकल्पिक)' : 'Custom Store Closed Message (Optional)'}
            </label>
            <textarea
              rows={2}
              maxLength={240}
              value={closedMessage}
              onChange={(e) => setClosedMessage(e.target.value)}
              placeholder={
                hi
                  ? 'उदा: आज लंच ब्रेक / त्योहार के कारण स्टोर बंद है। कृपया दिए गए समय पर ऑर्डर करें!'
                  : 'e.g. Closed briefly for maintenance / holiday. Feel free to browse and order once we reopen!'
              }
              className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
            />
          </div>

          {/* Automatic Daily Open/Close Schedule */}
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-stone-900">
                  {hi ? 'रोज़ का ऑटोमेटिक चालू/बंद शेड्यूल' : 'Daily Automatic Open / Close Schedule'}
                </p>
                <p className="text-[11px] text-stone-500">
                  {hi
                    ? 'तय समय पर स्टोर अपने आप चालू और बंद होगा।'
                    : 'Automatically opens and closes the storefront every day.'}
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-800 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={mode === 'auto' ? true : autoScheduleEnabled}
                  disabled={mode === 'auto'}
                  onChange={(e) => setAutoScheduleEnabled(e.target.checked)}
                />
                {mode === 'auto' || autoScheduleEnabled ? 'ON' : 'OFF'}
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-stone-600 mb-1">
                  {hi ? 'खुलने का समय (Open Time)' : 'Daily Open Time'}
                </label>
                <input
                  type="time"
                  value={openTime}
                  onChange={(e) => setOpenTime(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg font-mono"
                />
                <span className="text-[10px] text-stone-500">{formatTime12h(openTime)}</span>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-stone-600 mb-1">
                  {hi ? 'बंद होने का समय (Close Time)' : 'Daily Close Time'}
                </label>
                <input
                  type="time"
                  value={closeTime}
                  onChange={(e) => setCloseTime(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg font-mono"
                />
                <span className="text-[10px] text-stone-500">{formatTime12h(closeTime)}</span>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1.5">
                {hi ? 'साप्ताहिक अवकाश (बंद दिन चुनें)' : 'Weekly Closed Days (optional)'}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((w) => {
                  const selected = closedDays.includes(w.day);
                  return (
                    <button
                      key={w.day}
                      type="button"
                      onClick={() => toggleClosedDay(w.day)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border ${
                        selected
                          ? 'bg-rose-800 text-white border-rose-800'
                          : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-100'
                      }`}
                    >
                      {hi ? w.hi : w.en}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Customer Preview */}
          <div
            className={`rounded-xl border p-3.5 text-xs space-y-1 ${
              preview.isOnline
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : 'bg-rose-50 border-rose-300 text-rose-950'
            }`}
          >
            <p className="font-bold flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  preview.isOnline ? 'bg-emerald-600' : 'bg-rose-600'
                }`}
              />
              {hi ? 'ग्राहक को लाइव दिखेगा:' : 'Live Customer Preview:'}{' '}
              {hi ? preview.shortLabelHi : preview.shortLabelEn}
            </p>
            <p className="text-[11px] opacity-90">
              {hi ? preview.messageHi : preview.messageEn}
            </p>
            {!preview.isOnline && (preview.reopenLabelEn || preview.reopenLabelHi) && (
              <p className="text-[11px] font-bold">
                {hi ? `खुलने का समय: ${preview.reopenLabelHi}` : `Reopens: ${preview.reopenLabelEn}`}{' '}
                {hi ? preview.countdownLabelHi : preview.countdownLabelEn}
              </p>
            )}
          </div>

          {saveError && (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900"
            >
              {saveError}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              {hi ? 'रद्द करें' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={saving}
              className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-xs font-bold text-white disabled:opacity-50 ${
                preview.isOnline
                  ? 'bg-emerald-900 hover:bg-emerald-950'
                  : 'bg-rose-800 hover:bg-rose-900'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              {saving
                ? hi ? 'सेव हो रहा है...' : 'Saving...'
                : hi ? 'स्टेटस व टाइमिंग सेव करें' : 'Save Store Status & Timing'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
