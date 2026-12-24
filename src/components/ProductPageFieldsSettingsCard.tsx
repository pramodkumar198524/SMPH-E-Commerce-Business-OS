import React, { useMemo, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Image as ImageIcon,
  LayoutTemplate,
  ListChecks,
  Megaphone,
  MessageSquareText,
  MousePointerClick,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { CollapsibleGroup } from './CollapsibleGroup';
import {
  createDefaultProductPageConfig,
  loadProductPageConfig,
  PRODUCT_PAGE_FIELD_META,
  PRODUCT_PAGE_GROUP_META,
  ProductPageConfig,
  ProductPageFieldGroup,
  ProductPageFieldKey,
  saveProductPageConfig,
} from '../utils/productPageFields';

interface ProductPageFieldsSettingsCardProps {
  initialConfig?: ProductPageConfig;
  onSaveToCloud?: (config: ProductPageConfig) => Promise<void>;
  onClose?: () => void;
}

const GROUP_ICONS: Record<ProductPageFieldGroup, React.ComponentType<{ className?: string }>> = {
  header: LayoutTemplate,
  media: ImageIcon,
  pricing: Tag,
  options: Sparkles,
  specs: ListChecks,
  actions: MousePointerClick,
  sections: MessageSquareText,
};

export function ProductPageFieldsSettingsCard({
  initialConfig,
  onSaveToCloud,
  onClose,
}: ProductPageFieldsSettingsCardProps) {
  const [config, setConfig] = useState<ProductPageConfig>(() =>
    initialConfig ? saveProductPageConfig(initialConfig) : loadProductPageConfig(),
  );
  const [savedNotice, setSavedNotice] = useState('');
  const [saving, setSaving] = useState(false);

  const stats = useMemo(() => {
    const total = PRODUCT_PAGE_FIELD_META.length;
    const enabledCount = PRODUCT_PAGE_FIELD_META.filter(
      (m) => config.fields[m.key]?.enabled !== false,
    ).length;
    return {
      total,
      enabledCount,
      hiddenCount: total - enabledCount,
    };
  }, [config]);

  const markDirty = () => {
    if (savedNotice) setSavedNotice('');
  };

  const toggleField = (key: ProductPageFieldKey) => {
    setConfig((prev) => ({
      ...prev,
      fields: {
        ...prev.fields,
        [key]: {
          ...prev.fields[key],
          enabled: !(prev.fields[key]?.enabled ?? true),
        },
      },
    }));
    markDirty();
  };

  const updateFieldLabel = (key: ProductPageFieldKey, label: string) => {
    setConfig((prev) => ({
      ...prev,
      fields: {
        ...prev.fields,
        [key]: {
          ...prev.fields[key],
          label,
        },
      },
    }));
    markDirty();
  };

  const resetSingleField = (key: ProductPageFieldKey) => {
    const meta = PRODUCT_PAGE_FIELD_META.find((m) => m.key === key);
    if (!meta) return;
    setConfig((prev) => ({
      ...prev,
      fields: {
        ...prev.fields,
        [key]: {
          enabled: true,
          label: meta.defaultLabel,
        },
      },
    }));
    markDirty();
  };

  const setGroupAll = (groupId: ProductPageFieldGroup, enabled: boolean) => {
    setConfig((prev) => {
      const nextFields = { ...prev.fields };
      for (const meta of PRODUCT_PAGE_FIELD_META) {
        if (meta.group === groupId) {
          nextFields[meta.key] = {
            ...nextFields[meta.key],
            enabled,
          };
        }
      }
      return { ...prev, fields: nextFields };
    });
    markDirty();
  };

  const handleTurnAllOn = () => {
    setConfig((prev) => {
      const nextFields = { ...prev.fields };
      for (const meta of PRODUCT_PAGE_FIELD_META) {
        nextFields[meta.key] = {
          ...nextFields[meta.key],
          enabled: true,
        };
      }
      return { ...prev, fields: nextFields };
    });
    markDirty();
  };

  const handleSave = async () => {
    const saved = saveProductPageConfig(config);
    setConfig(saved);
    setSaving(true);
    try {
      if (onSaveToCloud) {
        await onSaveToCloud(saved);
        setSavedNotice('सभी कस्टमर डिवाइस के लिए प्रोडक्ट पेज सेटिंग क्लाउड पर सेव हो गई!');
      } else {
        setSavedNotice('प्रोडक्ट पेज की सेटिंग सेव हो गई है — अब कस्टमर प्रोडक्ट पेज पर यही बदलाव तुरंत दिखेंगे।');
      }
    } catch {
      setSavedNotice('लोकल में सेव हुआ — क्लाउड सिंक के लिए इंटरनेट जाँचें।');
    } finally {
      setSaving(false);
      window.setTimeout(() => setSavedNotice(''), 3200);
    }
  };

  const handleResetAll = async () => {
    const defaults = createDefaultProductPageConfig();
    const saved = saveProductPageConfig(defaults);
    setConfig(saved);
    if (onSaveToCloud) {
      setSaving(true);
      try {
        await onSaveToCloud(saved);
      } finally {
        setSaving(false);
      }
    }
    setSavedNotice('सभी प्रोडक्ट पेज फ़ील्ड डिफ़ॉल्ट पर रीसेट हो गए।');
    window.setTimeout(() => setSavedNotice(''), 2600);
  };

  return (
    <div className="bg-white border border-emerald-200 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200 pb-3.5">
        <div className="min-w-0 flex items-start gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-900 flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-4.5 h-4.5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-stone-900">
              प्रोडक्ट पेज फ़ील्ड कंट्रोल (चालू / बंद व एडिट)
            </h3>
            <p className="text-xs text-stone-600 mt-0.5 leading-snug">
              कस्टमर को दिखने वाले प्रोडक्ट पेज के किसी भी फ़ील्ड को यहाँ से चालू/बंद करें या उसका नाम/लेबल बदलें।
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                <Eye className="w-3 h-3" />
                {stats.enabledCount} चालू
              </span>
              {stats.hiddenCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                  <EyeOff className="w-3 h-3" />
                  {stats.hiddenCount} बंद
                </span>
              )}
              <span className="text-stone-500 font-normal">
                (Close &times; बटन हमेशा चालू रहेगा)
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleTurnAllOn}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-stone-50 text-stone-700 text-xs font-semibold hover:bg-stone-100 whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            सभी चालू करें
          </button>
          <button
            type="button"
            onClick={handleResetAll}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-stone-700 text-xs font-semibold hover:bg-stone-50 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            डिफ़ॉल्ट
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-950 disabled:opacity-60 whitespace-nowrap"
          >
            {savedNotice ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
            {saving ? 'सेव हो रहा है...' : savedNotice ? 'सेव हो गया!' : 'क्लाउड पर सेव करें'}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close product page settings"
              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-stone-200 text-stone-500 hover:text-stone-800 hover:bg-stone-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Inline save feedback */}
      {savedNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
          <Check className="w-4 h-4 shrink-0" />
          {savedNotice}
        </div>
      )}

      {/* Optional Custom Banner / Offer Notice */}
      <CollapsibleGroup
        title="कस्टम सूचना / ऑफर बैनर (Optional Banner)"
        subtitle="कीमत के नीचे अपनी कोई विशेष लाइन दिखाएँ (उदा: तेज़ डिलीवरी, 100% असली प्रोडक्ट)"
        icon={Megaphone}
        badge={config.customBannerEnabled ? 'चालू' : 'बंद'}
        badgeTone={config.customBannerEnabled ? 'emerald' : 'stone'}
        defaultOpen={false}
        compact
      >
        <div className="space-y-2.5 text-xs">
          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
            <button
              type="button"
              role="switch"
              aria-checked={config.customBannerEnabled}
              onClick={() => {
                setConfig((prev) => ({
                  ...prev,
                  customBannerEnabled: !prev.customBannerEnabled,
                }));
                markDirty();
              }}
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                config.customBannerEnabled ? 'bg-emerald-700' : 'bg-stone-300'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                  config.customBannerEnabled ? 'translate-x-4.5' : 'translate-x-1'
                }`}
              />
            </button>
            <span className="font-semibold text-stone-800">
              {config.customBannerEnabled ? 'बैनर चालू है (ON)' : 'बैनर बंद है (OFF)'}
            </span>
          </label>

          <input
            type="text"
            value={config.customBannerText}
            onChange={(e) => {
              setConfig((prev) => ({ ...prev, customBannerText: e.target.value }));
              markDirty();
            }}
            maxLength={220}
            placeholder="उदा: 100% असली प्रोडक्ट · उसी दिन डिस्पैच · आसान रिटर्न"
            className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white text-stone-900 placeholder:text-stone-400 text-xs"
          />
        </div>
      </CollapsibleGroup>

      {/* Field Groups */}
      <div className="space-y-2.5">
        {PRODUCT_PAGE_GROUP_META.map((group, groupIdx) => {
          const items = PRODUCT_PAGE_FIELD_META.filter((m) => m.group === group.id);
          const groupEnabledCount = items.filter(
            (m) => config.fields[m.key]?.enabled !== false,
          ).length;
          const allOn = groupEnabledCount === items.length;
          const Icon = GROUP_ICONS[group.id];

          return (
            <CollapsibleGroup
              key={group.id}
              title={group.titleHi}
              subtitle={`${group.titleEn} · ${group.subtitleHi}`}
              icon={Icon}
              badge={`${groupEnabledCount}/${items.length} चालू`}
              badgeTone={
                groupEnabledCount === items.length
                  ? 'emerald'
                  : groupEnabledCount === 0
                    ? 'rose'
                    : 'amber'
              }
              defaultOpen={groupIdx === 0 || group.id === 'specs'}
              compact
              headerAction={
                <button
                  type="button"
                  onClick={() => setGroupAll(group.id, !allOn)}
                  className="px-2 py-1 rounded-md border border-stone-200 bg-white text-[10px] font-semibold text-stone-700 hover:bg-stone-100 whitespace-nowrap"
                >
                  {allOn ? 'सब बंद' : 'सब चालू'}
                </button>
              }
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {items.map((meta) => {
                  const entry = config.fields[meta.key] || {
                    enabled: true,
                    label: meta.defaultLabel,
                  };
                  const isDirtyFromDefault =
                    !entry.enabled || entry.label !== meta.defaultLabel;

                  return (
                    <div
                      key={meta.key}
                      className={`rounded-xl border p-3 transition-colors space-y-2 ${
                        entry.enabled
                          ? 'bg-stone-50/70 border-stone-200'
                          : 'bg-rose-50/35 border-rose-200/80 opacity-85'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-stone-900 leading-snug">
                            {meta.titleHi}{' '}
                            <span className="font-normal text-[10px] text-stone-500">
                              ({meta.titleEn})
                            </span>
                          </p>
                          <p className="text-[11px] text-stone-500 leading-snug mt-0.5">
                            {meta.hintHi}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isDirtyFromDefault && (
                            <button
                              type="button"
                              onClick={() => resetSingleField(meta.key)}
                              title="डिफ़ॉल्ट पर वापस करें"
                              aria-label={`Reset ${meta.titleEn}`}
                              className="inline-flex items-center justify-center w-6 h-6 rounded-md border border-stone-200 bg-white text-stone-500 hover:text-stone-900 hover:bg-stone-100"
                            >
                              <RotateCcw className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            role="switch"
                            aria-checked={entry.enabled}
                            aria-label={`${meta.titleEn} ${entry.enabled ? 'ON' : 'OFF'}`}
                            onClick={() => toggleField(meta.key)}
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                              entry.enabled ? 'bg-emerald-700' : 'bg-stone-300'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                entry.enabled ? 'translate-x-4.5' : 'translate-x-1'
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      {meta.labelEditable && (
                        <div className="flex items-center gap-1.5">
                          <label className="sr-only" htmlFor={`pdp-field-${meta.key}`}>
                            {meta.titleHi} लेबल
                          </label>
                          <input
                            id={`pdp-field-${meta.key}`}
                            type="text"
                            disabled={!entry.enabled}
                            value={entry.label}
                            onChange={(e) => updateFieldLabel(meta.key, e.target.value)}
                            maxLength={140}
                            placeholder={meta.placeholder || meta.defaultLabel || 'लेबल लिखें...'}
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs text-stone-900 placeholder:text-stone-400 disabled:bg-stone-100 disabled:text-stone-400"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </CollapsibleGroup>
          );
        })}
      </div>

      {/* Bottom Save Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200">
        <p className="text-[11px] text-stone-500">
          सेव करते ही स्टोरफ्रंट के प्रोडक्ट पेज पर बदलाव तुरंत लागू हो जाएंगे।
        </p>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-950 disabled:opacity-60 whitespace-nowrap"
        >
          {savedNotice ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
          {saving ? 'सेव हो रहा है...' : savedNotice ? 'सेव हो गया!' : 'सभी बदलाव क्लाउड पर सेव करें'}
        </button>
      </div>
    </div>
  );
}
