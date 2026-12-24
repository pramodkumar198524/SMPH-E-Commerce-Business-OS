import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import {
  Product,
  ServiceOffering,
  SmartPopupConfig,
  SmartPopupItem,
  SmartPopupItemKind,
  SmartPopupPosition,
} from '../types/commerce';
import { formatINR } from '../utils/commerceCore';
import { useAppLang } from '../utils/i18n';
import {
  buildSmartPopupRedirectUrl,
  clearDailyPopupState,
  DEFAULT_SMART_POPUP_CONFIG,
  DEFAULT_SMART_POPUP_SCHEDULE,
  getNotificationPermission,
  requestSmartPopupNotificationPermission,
  sanitizeScheduleTimes,
  sanitizeSmartPopupConfig,
  sanitizeSmartPopupPayload,
  showSmartNotificationNow,
} from '../utils/smartPopup';

interface SmartPopupManagerPanelProps {
  config?: SmartPopupConfig | null;
  items: SmartPopupItem[];
  products: Product[];
  services: ServiceOffering[];
  onSaveConfig: (next: SmartPopupConfig) => Promise<void>;
  onSaveItem: (item: SmartPopupItem) => Promise<void>;
  onToggleItem: (item: SmartPopupItem, nextEnabled: boolean) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
}

const KIND_OPTIONS: {
  id: SmartPopupItemKind;
  label: string;
  labelHi: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'product', label: 'Product', labelHi: 'प्रोडक्ट', icon: Layers },
  { id: 'service', label: 'Service', labelHi: 'सर्विस', icon: Sparkles },
  { id: 'text', label: 'Custom Text', labelHi: 'कस्टम टेक्स्ट', icon: Type },
  { id: 'image', label: 'Image Card', labelHi: 'इमेज कार्ड', icon: ImageIcon },
];

export const SmartPopupManagerPanel: React.FC<SmartPopupManagerPanelProps> = ({
  config,
  items,
  products,
  services,
  onSaveConfig,
  onSaveItem,
  onToggleItem,
  onDeleteItem,
}) => {
  const [appLang] = useAppLang();
  const hi = appLang === 'hi';

  // Global settings
  const [sysEnabled, setSysEnabled] = useState(true);
  const [trackInterest, setTrackInterest] = useState(true);
  const [position, setPosition] = useState<SmartPopupPosition>('bottom-left');
  const [delaySeconds, setDelaySeconds] = useState('3');
  const [bgAlertsEnabled, setBgAlertsEnabled] = useState(true);
  const [maxPerDay, setMaxPerDay] = useState('4');
  const [scheduleTimes, setScheduleTimes] = useState<string[]>([...DEFAULT_SMART_POPUP_SCHEDULE]);
  const [newSlotTime, setNewSlotTime] = useState('15:00');
  const [savingCfg, setSavingCfg] = useState(false);
  const [testingAlert, setTestingAlert] = useState(false);
  const [confirmResetCfg, setConfirmResetCfg] = useState(false);

  // Item form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [kind, setKind] = useState<SmartPopupItemKind>('product');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [badgeText, setBadgeText] = useState('');
  const [highlightText, setHighlightText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [ctaText, setCtaText] = useState('View');
  const [linkUrl, setLinkUrl] = useState('');
  const [refId, setRefId] = useState('');
  const [itemEnabled, setItemEnabled] = useState(true);
  const [savingItem, setSavingItem] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const cfg = sanitizeSmartPopupConfig(config || DEFAULT_SMART_POPUP_CONFIG);
    setSysEnabled(cfg.enabled);
    setTrackInterest(cfg.trackInterest);
    setPosition(cfg.position);
    setDelaySeconds(String(cfg.delaySeconds));
    setBgAlertsEnabled(cfg.backgroundAlertsEnabled !== false);
    setMaxPerDay(String(cfg.maxPerDay || 4));
    setScheduleTimes(sanitizeScheduleTimes(cfg.scheduleTimes));
  }, [config]);

  const showToast = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? '' : prev));
    }, 3500);
  };

  const handleSaveGlobal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCfg(true);
    try {
      await onSaveConfig(
        sanitizeSmartPopupConfig({
          enabled: sysEnabled,
          trackInterest,
          position,
          delaySeconds: Number(delaySeconds),
          backgroundAlertsEnabled: bgAlertsEnabled,
          maxPerDay: Number(maxPerDay),
          scheduleTimes,
        }),
      );
      showToast(hi ? 'स्मार्ट पॉपअप व 4 बार/दिन अलर्ट सेटिंग सेव हो गई!' : 'Smart popup & daily schedule saved!');
    } finally {
      setSavingCfg(false);
    }
  };

  const handleAddScheduleSlot = () => {
    if (!newSlotTime) return;
    setScheduleTimes((prev) => sanitizeScheduleTimes([...prev, newSlotTime]));
  };

  const handleUpdateScheduleSlot = (idx: number, val: string) => {
    if (!val) return;
    setScheduleTimes((prev) => {
      const next = [...prev];
      next[idx] = val;
      return sanitizeScheduleTimes(next);
    });
  };

  const handleRemoveScheduleSlot = (slot: string) => {
    setScheduleTimes((prev) => {
      const filtered = prev.filter((t) => t !== slot);
      return filtered.length > 0 ? filtered : [...DEFAULT_SMART_POPUP_SCHEDULE];
    });
  };

  const handleSendTestAlert = async () => {
    setTestingAlert(true);
    try {
      let perm = getNotificationPermission();
      if (perm === 'unsupported') {
        showToast(hi ? 'यह ब्राउज़र नोटिफिकेशन सपोर्ट नहीं करता।' : 'Notifications are not supported in this browser.');
        return;
      }
      if (perm === 'default') {
        perm = await requestSmartPopupNotificationPermission();
      }
      if (perm !== 'granted') {
        showToast(hi ? 'कृपया ब्राउज़र नोटिफिकेशन की अनुमति दें।' : 'Please allow browser notification permission first.');
        return;
      }
      const firstCustom = items.find((i) => i.enabled) || items[0];
      const firstProd = products.find((p) => p.isPublished);
      const firstSrv = services.find((s) => s.isActive);

      const candidate = firstCustom
        ? {
            key: `test_${firstCustom.id}`,
            title: firstCustom.title,
            message: firstCustom.highlightText
              ? `${firstCustom.highlightText} · ${firstCustom.message}`
              : firstCustom.message || (hi ? 'खोलने के लिए क्लिक करें' : 'Tap to open'),
            icon: firstCustom.imageUrl || '/pwa-192x192.png',
            url: buildSmartPopupRedirectUrl({
              linkUrl: firstCustom.linkUrl,
              product:
                firstCustom.kind === 'product' && firstCustom.refId
                  ? products.find((p) => p.id === firstCustom.refId)
                  : undefined,
              service:
                firstCustom.kind === 'service' && firstCustom.refId
                  ? services.find((s) => s.id === firstCustom.refId)
                  : undefined,
            }),
          }
        : firstProd
          ? {
              key: `test_p_${firstProd.id}`,
              title: firstProd.name,
              message: `${formatINR(firstProd.price)} · ${hi ? 'सीधे प्रोडक्ट पर जाने के लिए क्लिक करें' : 'Tap to open product'}`,
              icon: firstProd.imageUrl || '/pwa-192x192.png',
              url: buildSmartPopupRedirectUrl({ product: firstProd }),
            }
          : {
              key: 'test_default',
              title: firstSrv ? firstSrv.name : 'VyaparBazaar',
              message: hi ? 'यह टेस्ट अलर्ट है — क्लिक करने पर रीडायरेक्ट होगा' : 'Test alert — tap to redirect',
              icon: '/pwa-192x192.png',
              url: buildSmartPopupRedirectUrl({ service: firstSrv }),
            };

      const sent = await showSmartNotificationNow(candidate, `vb-test-${Date.now()}`);
      showToast(
        sent
          ? hi ? 'टेस्ट नोटिफिकेशन भेजा गया! क्लिक करके रीडायरेक्ट चेक करें।' : 'Test notification sent! Tap it to test redirect.'
          : hi ? 'नोटिफिकेशन भेजने में समस्या आई।' : 'Could not display test notification.',
      );
    } finally {
      setTestingAlert(false);
    }
  };

  const handleResetAndDisableSystem = async () => {
    setSavingCfg(true);
    try {
      clearDailyPopupState();
      await onSaveConfig(
        sanitizeSmartPopupConfig({
          ...DEFAULT_SMART_POPUP_CONFIG,
          enabled: false,
          backgroundAlertsEnabled: false,
        }),
      );
      setConfirmResetCfg(false);
      showToast(hi ? 'पॉपअप सिस्टम बंद व रीसेट हो गया।' : 'Smart popup system turned off & reset.');
    } finally {
      setSavingCfg(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setMessage('');
    setBadgeText('');
    setHighlightText('');
    setImageUrl('');
    setCtaText(hi ? 'देखें' : 'View');
    setLinkUrl('');
    setRefId('');
    setItemEnabled(true);
  };

  const startEdit = (item: SmartPopupItem) => {
    setEditingId(item.id);
    setKind(item.kind);
    setTitle(item.title);
    setMessage(item.message);
    setBadgeText(item.badgeText || '');
    setHighlightText(item.highlightText || '');
    setImageUrl(item.imageUrl || '');
    setCtaText(item.ctaText);
    setLinkUrl(item.linkUrl || '');
    setRefId(item.refId || '');
    setItemEnabled(item.enabled);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveCustomItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSavingItem(true);
    try {
      const existing = editingId ? items.find((i) => i.id === editingId) : undefined;
      const nowIso = new Date().toISOString();
      const payload = sanitizeSmartPopupPayload({
        id: editingId || `pop_${kind}_${Date.now().toString(36)}`,
        kind,
        title,
        message,
        badgeText,
        highlightText,
        imageUrl,
        ctaText,
        linkUrl,
        refId,
        enabled: itemEnabled,
        createdAtIso: existing?.createdAtIso || nowIso,
        updatedAtIso: nowIso,
      });
      await onSaveItem(payload);
      showToast(
        editingId
          ? hi ? 'पॉपअप आइटम अपडेट हो गया!' : 'Popup updated!'
          : hi ? 'नया पॉपअप आइटम जुड़ गया!' : 'Custom popup added!',
      );
      resetForm();
    } finally {
      setSavingItem(false);
    }
  };

  const sortedItems = [...items].sort((a, b) =>
    (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''),
  );
  const activeCount = items.filter((i) => i.enabled).length;

  return (
    <div className="space-y-6">
      {/* Header + Global Settings */}
      <form
        onSubmit={handleSaveGlobal}
        className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-950 text-amber-300 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900">
                {hi ? 'स्मार्ट साइड पॉपअप व रुचि सुझाव बॉक्स' : 'Smart Side Popup & Interest Recommendations'}
              </h2>
              <p className="text-xs text-stone-500">
                {hi
                  ? 'ग्राहक जिस प्रोडक्ट या सर्विस में ज्यादा रुचि रखता है, वह छोटे साइड पॉपअप में दिखेगा। साथ ही आप किसी भी साइट का कस्टम प्रोडक्ट, सर्विस, टेक्स्ट या इमेज पॉपअप जोड़ सकते हैं।'
                  : 'Automatically pops up the product or service each shopper views most in a small corner box. Add custom products (our store or any website), services, images, or text promos.'}
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-900">
            {activeCount}/{items.length} {hi ? 'कस्टम पॉपअप चालू' : 'Custom ON'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-stone-100">
          <label className="flex items-center gap-2 p-2.5 rounded-lg border border-stone-200 bg-stone-50 text-xs font-semibold text-stone-800 cursor-pointer">
            <input
              type="checkbox"
              checked={sysEnabled}
              onChange={(e) => setSysEnabled(e.target.checked)}
            />
            {hi ? 'पॉपअप सिस्टम चालू (ON)' : 'Enable Smart Popup'}
          </label>

          <label className="flex items-center gap-2 p-2.5 rounded-lg border border-stone-200 bg-stone-50 text-xs font-semibold text-stone-800 cursor-pointer">
            <input
              type="checkbox"
              checked={trackInterest}
              onChange={(e) => setTrackInterest(e.target.checked)}
            />
            {hi ? 'ग्राहक की रुचि ऑटो ट्रैक करें' : 'Auto-Track Most Viewed'}
          </label>

          <select
            value={position}
            onChange={(e) => setPosition(e.target.value as SmartPopupPosition)}
            className="px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg font-medium"
          >
            <option value="bottom-left">
              {hi ? 'साइड: नीचे बाएँ (Bottom Left)' : 'Corner: Bottom Left'}
            </option>
            <option value="bottom-right">
              {hi ? 'साइड: नीचे दाएँ (Bottom Right)' : 'Corner: Bottom Right'}
            </option>
          </select>

          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={30}
              value={delaySeconds}
              onChange={(e) => setDelaySeconds(e.target.value)}
              className="w-20 px-2.5 py-2 text-xs border border-stone-300 rounded-lg font-mono"
            />
            <span className="text-[11px] text-stone-600">
              {hi ? 'सेकंड बाद दिखे' : 'sec delay'}
            </span>
          </div>
        </div>

        {/* Closed-site 4x/day Alerts & Schedule */}
        <div className="pt-3 border-t border-stone-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-emerald-800" />
              <h3 className="text-xs font-bold text-stone-900">
                {hi
                  ? 'साइट बंद होने पर भी नोटिफिकेशन अलर्ट (दिन में कितनी बार व समय)'
                  : 'Closed-Site Reminder Alerts (Daily Cap & Schedule)'}
              </h3>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-800 cursor-pointer">
              <input
                type="checkbox"
                checked={bgAlertsEnabled}
                onChange={(e) => setBgAlertsEnabled(e.target.checked)}
              />
              {hi ? 'बैकग्राउंड अलर्ट चालू' : 'Allow Background Alerts'}
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
            <div className="md:col-span-3 flex items-center gap-2 p-2.5 rounded-lg border border-stone-200 bg-stone-50">
              <label className="text-[11px] font-semibold text-stone-700 whitespace-nowrap">
                {hi ? 'दिन में:' : 'Max/day:'}
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={maxPerDay}
                onChange={(e) => setMaxPerDay(e.target.value)}
                className="w-16 px-2 py-1 text-xs bg-white border border-stone-300 rounded font-mono"
              />
              <span className="text-[11px] text-stone-500">{hi ? 'बार' : 'times'}</span>
            </div>

            <div className="md:col-span-9 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                {scheduleTimes.map((slot, idx) => (
                  <div
                    key={`${slot}-${idx}`}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200"
                  >
                    <Clock className="w-3 h-3 text-emerald-800" />
                    <input
                      type="time"
                      value={slot}
                      onChange={(e) => handleUpdateScheduleSlot(idx, e.target.value)}
                      className="bg-transparent text-xs font-mono font-semibold text-emerald-950 focus:outline-none"
                    />
                    {scheduleTimes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveScheduleSlot(slot)}
                        className="text-emerald-700 hover:text-rose-700"
                        title={hi ? 'समय हटाएं' : 'Remove slot'}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}

                {scheduleTimes.length < 12 && (
                  <div className="inline-flex items-center gap-1">
                    <input
                      type="time"
                      value={newSlotTime}
                      onChange={(e) => setNewSlotTime(e.target.value)}
                      className="px-2 py-1 text-xs border border-stone-300 rounded-lg font-mono bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleAddScheduleSlot}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      <Plus className="w-3 h-3" />
                      {hi ? 'जोड़ें' : 'Add'}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMaxPerDay('4');
                    setScheduleTimes([...DEFAULT_SMART_POPUP_SCHEDULE]);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-stone-600 hover:bg-stone-100"
                >
                  <RotateCcw className="w-3 h-3" />
                  {hi ? '4 बार डिफ़ॉल्ट' : 'Reset 4x'}
                </button>
              </div>
              <p className="text-[11px] text-stone-500">
                {hi
                  ? 'ग्राहक जब एक बार "Allow / चालू करें" पर क्लिक करते हैं, तो साइट बंद होने पर भी उनके ब्राउज़र/PWA पर पसंद के प्रोडक्ट/सर्विस का अलर्ट आता है। अलर्ट या पॉपअप पर कहीं भी क्लिक करते ही वह सीधे उसी प्रोडक्ट, सर्विस या लिंक पर रीडायरेक्ट हो जाता है।'
                  : 'Once a visitor allows notifications, reminders are synced to the Service Worker so they fire up to the daily limit even when the tab is closed (best on Chrome/Android/installed PWA). Clicking anywhere on the popup or notification redirects straight to the product, service, or URL.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={testingAlert}
                onClick={handleSendTestAlert}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-bold hover:bg-emerald-100 disabled:opacity-50"
              >
                <Bell className="w-3.5 h-3.5" />
                {testingAlert ? '...' : hi ? 'टेस्ट अलर्ट भेजें' : 'Send Test Alert'}
              </button>
              <button
                type="button"
                onClick={() => {
                  clearDailyPopupState();
                  showToast(hi ? 'इस डिवाइस का आज का काउंट रीसेट हो गया।' : 'Today’s local popup counter reset.');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-stone-700 text-xs font-semibold hover:bg-stone-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {hi ? 'आज का काउंट रीसेट करें' : 'Reset Local Counter'}
              </button>
              {!confirmResetCfg ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetCfg(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs font-semibold hover:bg-rose-100"
                >
                  <Power className="w-3.5 h-3.5" />
                  {hi ? 'सिस्टम बंद / रीसेट' : 'Turn Off / Reset'}
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={savingCfg}
                    onClick={handleResetAndDisableSystem}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-bold hover:bg-rose-800"
                  >
                    {hi ? 'हाँ, बंद करें' : 'Confirm Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetCfg(false)}
                    className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs text-stone-700"
                  >
                    {hi ? 'नहीं' : 'Cancel'}
                  </button>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={savingCfg}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-bold hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              {savingCfg ? '...' : hi ? 'सेटिंग सेव करें' : 'Save Settings'}
            </button>
          </div>
        </div>
      </form>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-300" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice('')}>
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Editor + Corner Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSaveCustomItem}
          className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-100">
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
              {editingId ? <Pencil className="w-4 h-4 text-amber-700" /> : <Plus className="w-4 h-4 text-emerald-800" />}
              {editingId
                ? hi ? 'कस्टम पॉपअप एडिट करें' : 'Edit Custom Popup'
                : hi ? 'नया कस्टम पॉपअप जोड़ें (प्रोडक्ट / सर्विस / टेक्स्ट / इमेज)' : 'Add Custom Popup Item'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-2.5 py-1 rounded border border-stone-300 text-xs text-stone-700"
              >
                {hi ? 'रद्द करें' : 'Cancel'}
              </button>
            )}
          </div>

          {/* Kind Buttons */}
          <div className="flex flex-wrap gap-1.5">
            {KIND_OPTIONS.map((k) => {
              const Icon = k.icon;
              const active = kind === k.id;
              return (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setKind(k.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    active
                      ? 'bg-emerald-900 text-white border-emerald-900'
                      : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {hi ? k.labelHi : k.label}
                </button>
              );
            })}
          </div>

          {/* Optional Store Product/Service Picker */}
          {kind === 'product' && products.length > 0 && (
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi
                  ? 'अपने स्टोर का प्रोडक्ट चुनें (या नीचे किसी अन्य साइट का लिंक डालें)'
                  : 'Link Store Product (or paste any external site URL below)'}
              </label>
              <select
                value={refId}
                onChange={(e) => {
                  const id = e.target.value;
                  setRefId(id);
                  const found = products.find((p) => p.id === id);
                  if (found) {
                    setTitle(found.name.slice(0, 100));
                    setHighlightText(formatINR(found.price));
                    setImageUrl(found.imageUrl || '');
                    setMessage(
                      (found.description || `${found.category} · ${formatINR(found.price)}`).slice(
                        0,
                        200,
                      ),
                    );
                    setBadgeText(hi ? 'खास प्रोडक्ट' : 'Featured');
                    setCtaText(hi ? 'अभी देखें' : 'View');
                  }
                }}
                className="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              >
                <option value="">{hi ? '-- कस्टम / बाहरी वेबसाइट प्रोडक्ट --' : '-- Custom / External Website --'}</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatINR(p.price)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {kind === 'service' && services.length > 0 && (
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi
                  ? 'अपनी सर्विस चुनें (या नीचे बाहरी लिंक डालें)'
                  : 'Link Store Service (or paste any external URL below)'}
              </label>
              <select
                value={refId}
                onChange={(e) => {
                  const id = e.target.value;
                  setRefId(id);
                  const found = services.find((s) => s.id === id);
                  if (found) {
                    setTitle(found.name.slice(0, 100));
                    setHighlightText(`${formatINR(found.price)} · ${found.durationMins}m`);
                    setMessage((found.description || found.category).slice(0, 200));
                    setBadgeText(hi ? 'सर्विस ऑफर' : 'Service');
                    setCtaText(hi ? 'बुक करें' : 'Book Now');
                  }
                }}
                className="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              >
                <option value="">{hi ? '-- कस्टम / बाहरी सर्विस --' : '-- Custom / External Service --'}</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({formatINR(s.price)})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'शीर्षक (Title) *' : 'Title *'}
              </label>
              <input
                type="text"
                required
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={hi ? 'उदा: बेस्ट ऑफर / नया प्रोडक्ट' : 'e.g. Trending Deal / Featured Item'}
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'टेक्स्ट / मैसेज विवरण' : 'Message / Short Text'}
              </label>
              <textarea
                rows={2}
                maxLength={260}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={hi ? 'पॉपअप बॉक्स में दिखने वाला छोटा संदेश' : 'Short text shown inside the corner popup box'}
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'बैज (Badge)' : 'Badge Label'}
              </label>
              <input
                type="text"
                maxLength={32}
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                placeholder={hi ? 'आपकी पसंद / हॉट डील' : 'Hot Deal / Pick'}
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'कीमत / हाइलाइट' : 'Price / Highlight'}
              </label>
              <input
                type="text"
                maxLength={48}
                value={highlightText}
                onChange={(e) => setHighlightText(e.target.value)}
                placeholder="₹499 · 20% OFF"
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'इमेज URL (वैकल्पिक)' : 'Image URL (optional)'}
              </label>
              <input
                type="url"
                maxLength={500}
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'वेबसाइट / प्रोडक्ट लिंक URL (वैकल्पिक)' : 'External or Product Link URL'}
              </label>
              <input
                type="url"
                maxLength={500}
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'बटन टेक्स्ट (CTA)' : 'Button Label'}
              </label>
              <input
                type="text"
                maxLength={32}
                value={ctaText}
                onChange={(e) => setCtaText(e.target.value)}
                placeholder={hi ? 'अभी देखें' : 'View'}
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={itemEnabled}
                  onChange={(e) => setItemEnabled(e.target.checked)}
                />
                {hi ? 'चालू रखें (ON)' : 'Enabled (ON)'}
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingItem}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-900 text-white text-xs font-bold hover:bg-emerald-950 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {savingItem
              ? hi ? 'सेव हो रहा है...' : 'Saving...'
              : editingId
                ? hi ? 'बदलाव सेव करें' : 'Save Popup Changes'
                : hi ? 'कस्टम पॉपअप जोड़ें' : 'Add Custom Popup'}
          </button>
        </form>

        {/* Live Small Corner Popup Preview */}
        <div className="lg:col-span-5 bg-stone-100 border border-stone-200 rounded-xl p-5 flex flex-col items-center justify-center gap-3 min-h-[260px]">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
            {hi ? 'छोटा साइड पॉपअप लाइव प्रीव्यू' : 'Corner Popup Live Preview'} ({position})
          </p>
          <div className="w-[290px] rounded-2xl bg-white border border-stone-200 shadow-xl overflow-hidden">
            <div className="px-3 py-1.5 bg-gradient-to-r from-emerald-950 to-emerald-800 text-white flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide">
                <Sparkles className="w-3 h-3 text-amber-300" />
                {badgeText || (hi ? 'आपकी पसंद' : 'Featured')}
              </span>
              <X className="w-3.5 h-3.5 opacity-80" />
            </div>
            <div className="p-3 space-y-2.5">
              <div className="flex items-start gap-2.5">
                {imageUrl && (
                  <img
                    src={imageUrl}
                    alt={title}
                    className="w-14 h-14 rounded-lg object-contain bg-stone-50 border border-stone-200 p-1 shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <h4 className="text-xs font-bold text-stone-900 line-clamp-2">
                    {title || (hi ? 'पॉपअप शीर्षक यहाँ दिखेगा' : 'Your Popup Title Here')}
                  </h4>
                  <p className="text-[11px] text-stone-600 line-clamp-2">
                    {message || (hi ? 'कस्टम टेक्स्ट, कीमत या ऑफर विवरण।' : 'Short promo text or interest note.')}
                  </p>
                  {highlightText && (
                    <p className="text-[11px] font-mono font-bold text-emerald-900">
                      {highlightText}
                    </p>
                  )}
                </div>
              </div>
              <div className="w-full py-1.5 rounded-lg bg-emerald-900 text-white text-[11px] font-bold text-center">
                {ctaText || (hi ? 'देखें' : 'View')}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Saved Custom Popups List */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-stone-900">
          {hi ? `सेव किए गए कस्टम पॉपअप (${sortedItems.length})` : `Saved Custom Popups (${sortedItems.length})`}
        </h3>
        {sortedItems.length === 0 ? (
          <p className="text-xs text-stone-500 py-6 text-center border border-dashed border-stone-300 rounded-lg bg-stone-50">
            {hi
              ? 'अभी कोई कस्टम पॉपअप नहीं है — ऊपर फ़ॉर्म से प्रोडक्ट, सर्विस, टेक्स्ट या इमेज जोड़ें। ऑटो रुचि ट्रैकिंग पहले से चालू है!'
              : 'No custom popups yet. Add a product, service, text message, or image card above — automatic interest tracking works out of the box!'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {sortedItems.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                  item.enabled ? 'border-stone-200 bg-white' : 'border-stone-200 bg-stone-50 opacity-75'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {item.imageUrl && (
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      className="w-14 h-14 rounded-lg object-contain bg-stone-50 border border-stone-200 p-1 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 text-[10px] font-bold uppercase">
                        {item.kind}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          item.enabled
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-stone-200 text-stone-700'
                        }`}
                      >
                        {item.enabled ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-stone-900 line-clamp-1">{item.title}</h4>
                    <p className="text-[11px] text-stone-600 line-clamp-2">{item.message}</p>
                    {item.linkUrl && (
                      <a
                        href={item.linkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[10px] text-emerald-800 hover:underline truncate max-w-full"
                      >
                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{item.linkUrl}</span>
                      </a>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleItem(item, !item.enabled)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-semibold ${
                        item.enabled
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-stone-100 border-stone-300 text-stone-700'
                      }`}
                    >
                      <Power className="w-3 h-3" />
                      {item.enabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-stone-200 text-stone-700 text-[11px] font-semibold hover:bg-stone-50"
                    >
                      <Pencil className="w-3 h-3" />
                      {hi ? 'एडिट' : 'Edit'}
                    </button>
                  </div>

                  {confirmDeleteId === item.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteItem(item.id);
                          setConfirmDeleteId(null);
                          if (editingId === item.id) resetForm();
                          showToast(hi ? 'पॉपअप डिलीट हो गया।' : 'Popup deleted.');
                        }}
                        className="px-2 py-1 rounded bg-rose-700 text-white text-[10px] font-bold"
                      >
                        {hi ? 'हाँ' : 'Yes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-1.5 py-1 rounded border border-stone-300 text-[10px] text-stone-600"
                      >
                        {hi ? 'नहीं' : 'No'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="p-1.5 rounded border border-rose-200 text-rose-700 hover:bg-rose-50"
                      title="Delete"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
