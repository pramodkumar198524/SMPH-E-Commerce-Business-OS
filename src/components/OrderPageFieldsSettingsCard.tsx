import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Columns2,
  Eye,
  EyeOff,
  GripVertical,
  LayoutTemplate,
  PanelRight,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import { useAppLang } from '../utils/i18n';
import {
  createDefaultOrderPageConfig,
  normalizeOrderPageConfig,
  ORDER_ADDRESS_FIELD_META,
  ORDER_SECTION_META,
  OrderAddressFieldKey,
  OrderPageBoxWidth,
  OrderPageConfig,
  OrderPageLayout,
  OrderPageSectionKey,
  reorderArrayItem,
  saveOrderPageConfigLocal,
} from '../utils/orderPageFields';

interface OrderPageFieldsSettingsCardProps {
  initialConfig?: OrderPageConfig;
  onSaveToCloud: (config: OrderPageConfig) => Promise<void>;
  onClose?: () => void;
}

export const OrderPageFieldsSettingsCard: React.FC<OrderPageFieldsSettingsCardProps> = ({
  initialConfig,
  onSaveToCloud,
  onClose,
}) => {
  const [lang] = useAppLang();
  const hi = lang === 'hi';

  const [config, setConfig] = useState<OrderPageConfig>(() =>
    normalizeOrderPageConfig(initialConfig),
  );
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  // Drag states for sections & address fields
  const [dragSectionIdx, setDragSectionIdx] = useState<number | null>(null);
  const [overSectionIdx, setOverSectionIdx] = useState<number | null>(null);
  const [dragFieldIdx, setDragFieldIdx] = useState<number | null>(null);
  const [overFieldIdx, setOverFieldIdx] = useState<number | null>(null);

  useEffect(() => {
    setConfig(normalizeOrderPageConfig(initialConfig));
  }, [initialConfig]);

  const showToast = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? '' : prev));
    }, 3200);
  };

  const handleSave = async () => {
    const clean = saveOrderPageConfigLocal(config);
    setConfig(clean);
    setSaving(true);
    try {
      await onSaveToCloud(clean);
      showToast(
        hi
          ? 'ऑर्डर पेज सेटिंग क्लाउड पर सेव हो गई — सभी ग्राहकों पर लागू!'
          : 'Order page settings saved to cloud & live for all shoppers!',
      );
    } catch {
      showToast(
        hi
          ? 'लोकल में सेव हुआ — कृपया इंटरनेट जाँचें।'
          : 'Saved locally — check connection to sync to cloud.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    const defaults = createDefaultOrderPageConfig();
    const saved = saveOrderPageConfigLocal(defaults);
    setConfig(saved);
    setSaving(true);
    try {
      await onSaveToCloud(saved);
      showToast(
        hi ? 'ऑर्डर पेज डिफ़ॉल्ट पर रीसेट हो गया।' : 'Order page reset to defaults.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTurnAllOn = () => {
    setConfig((prev) => ({
      ...prev,
      whatsappOrderEnabled: true,
      sections: prev.sections.map((s) => ({ ...s, enabled: true })),
      addressFields: prev.addressFields.map((f) => ({ ...f, enabled: true })),
    }));
  };

  const updateSection = (
    key: OrderPageSectionKey,
    patch: { enabled?: boolean; label?: string },
  ) => {
    setConfig((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.key === key ? { ...s, ...patch } : s)),
    }));
  };

  const moveSection = (from: number, to: number) => {
    setConfig((prev) => ({
      ...prev,
      sections: reorderArrayItem(prev.sections, from, to),
    }));
  };

  const updateAddressField = (
    key: OrderAddressFieldKey,
    patch: { enabled?: boolean; required?: boolean; placeholder?: string; colSpan?: 1 | 2 },
  ) => {
    setConfig((prev) => ({
      ...prev,
      addressFields: prev.addressFields.map((f) => (f.key === key ? { ...f, ...patch } : f)),
    }));
  };

  const moveAddressField = (from: number, to: number) => {
    setConfig((prev) => ({
      ...prev,
      addressFields: reorderArrayItem(prev.addressFields, from, to),
    }));
  };

  const enabledSections = config.sections.filter((s) => s.enabled).length;
  const enabledFields = config.addressFields.filter((f) => f.enabled).length;

  return (
    <div className="bg-white border border-emerald-200 rounded-2xl p-4 sm:p-5 space-y-5 shadow-xs">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200 pb-3.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-emerald-950 text-amber-300 flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-4 h-4" />
          </span>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-stone-900">
              {hi
                ? 'ऑर्डर पेज कस्टमाइज़र (बॉक्स फ़ॉर्म + ड्रैग & ड्रॉप)'
                : 'Order Page Customizer (Centered Box + Drag & Drop)'}
            </h3>
            <p className="text-xs text-stone-600 mt-0.5">
              {hi
                ? 'ऑर्डर पेज के हर सेक्शन व फ़ील्ड को चालू/बंद करें, नाम बदलें, और पकड़कर खींचकर (Drag & Drop) या ↑↓ बटन से क्रम बदलें।'
                : 'Turn any order section or field ON/OFF, edit labels & placeholders, and drag & drop (or use arrows) to reorder inside a centered box form.'}
            </p>
            <div className="flex flex-wrap gap-2 mt-1.5 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                <Eye className="w-3 h-3" />
                {enabledSections}/{config.sections.length} {hi ? 'सेक्शन चालू' : 'Sections ON'}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-stone-100 text-stone-700 border border-stone-200">
                <Columns2 className="w-3 h-3" />
                {enabledFields}/{config.addressFields.length} {hi ? 'फ़ील्ड चालू' : 'Fields ON'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTurnAllOn}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-stone-50 text-stone-700 text-xs font-semibold hover:bg-stone-100"
          >
            <Eye className="w-3.5 h-3.5" />
            {hi ? 'सब चालू करें' : 'All ON'}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-stone-700 text-xs font-semibold hover:bg-stone-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {hi ? 'डिफ़ॉल्ट' : 'Reset'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-bold hover:bg-emerald-950 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? '...' : hi ? 'सेव करें' : 'Save Layout'}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-stone-200 text-stone-500 hover:bg-stone-100"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div className="px-3.5 py-2 rounded-lg bg-emerald-900 text-white text-xs font-semibold flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-300 shrink-0" />
          {notice}
        </div>
      )}

      {/* Layout & Global Text Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 p-3.5 rounded-xl bg-stone-50 border border-stone-200">
        <div className="md:col-span-4 space-y-1.5">
          <label className="text-[11px] font-bold text-stone-700">
            {hi ? 'पेज स्टाइल' : 'Order Page Layout'}
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'centered_box', label: hi ? 'केंद्र बॉक्स फ़ॉर्म' : 'Centered Box', icon: Square },
                { id: 'drawer', label: hi ? 'साइड ड्रॉअर' : 'Side Drawer', icon: PanelRight },
              ] as { id: OrderPageLayout; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map((opt) => {
              const Icon = opt.icon;
              const active = config.layout === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, layout: opt.id }))}
                  className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-semibold ${
                    active
                      ? 'bg-emerald-900 text-white border-emerald-900'
                      : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="md:col-span-3 space-y-1.5">
          <label className="text-[11px] font-bold text-stone-700">
            {hi ? 'बॉक्स की चौड़ाई' : 'Box Width'}
          </label>
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'sm', label: hi ? 'छोटा' : 'Small' },
                { id: 'md', label: hi ? 'मीडियम' : 'Medium' },
                { id: 'lg', label: hi ? 'चौड़ा' : 'Wide' },
              ] as { id: OrderPageBoxWidth; label: string }[]
            ).map((w) => (
              <button
                key={w.id}
                type="button"
                disabled={config.layout !== 'centered_box'}
                onClick={() => setConfig((prev) => ({ ...prev, boxWidth: w.id }))}
                className={`px-2 py-2 rounded-lg border text-[11px] font-semibold disabled:opacity-40 ${
                  config.boxWidth === w.id
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-white text-stone-700 border-stone-200'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <label className="text-[11px] font-bold text-stone-700 block mb-1">
              {hi ? 'ऑर्डर बॉक्स हेडिंग' : 'Box Header Title'}
            </label>
            <input
              type="text"
              maxLength={80}
              value={config.headerTitle}
              onChange={(e) => setConfig((prev) => ({ ...prev, headerTitle: e.target.value }))}
              placeholder={hi ? 'डिफ़ॉल्ट: Shopping Bag' : 'Default: Shopping Bag'}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-stone-700 block mb-1">
              {hi ? 'ऑर्डर बटन टेक्स्ट' : 'Place Order Button'}
            </label>
            <input
              type="text"
              maxLength={60}
              value={config.placeOrderLabel}
              onChange={(e) => setConfig((prev) => ({ ...prev, placeOrderLabel: e.target.value }))}
              placeholder={hi ? 'डिफ़ॉल्ट: Place Order' : 'Default: Place Order'}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg"
            />
          </div>
        </div>

        <div className="md:col-span-12 flex flex-wrap items-center gap-3 pt-2 border-t border-stone-200">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-800 cursor-pointer">
            <input
              type="checkbox"
              checked={config.whatsappOrderEnabled}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, whatsappOrderEnabled: e.target.checked }))
              }
            />
            {hi ? 'व्हाट्सऐप ऑर्डर बटन चालू रखें' : 'Show WhatsApp Order Button'}
          </label>
          <input
            type="text"
            maxLength={60}
            disabled={!config.whatsappOrderEnabled}
            value={config.whatsappOrderLabel}
            onChange={(e) =>
              setConfig((prev) => ({ ...prev, whatsappOrderLabel: e.target.value }))
            }
            placeholder={hi ? 'बटन टेक्स्ट (डिफ़ॉल्ट: Order via WhatsApp)' : 'Custom button label'}
            className="flex-1 min-w-[180px] max-w-xs px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg disabled:opacity-45"
          />
        </div>
      </div>

      {/* Main Workspace: Drag & Drop Editors + Live Centered Box Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* 1. Sections Drag & Drop */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                <LayoutTemplate className="w-3.5 h-3.5 text-emerald-800" />
                {hi
                  ? '1. ऑर्डर पेज सेक्शन क्रम (खींचकर ऊपर-नीचे रखें)'
                  : '1. Order Page Sections (Drag & Drop to Reorder)'}
              </h4>
              <span className="text-[11px] text-stone-500">
                {hi ? 'मोबाइल पर ↑↓ बटन दबाएं' : 'Use ↑↓ on touch devices'}
              </span>
            </div>

            <div className="space-y-2">
              {config.sections.map((sec, idx) => {
                const meta = ORDER_SECTION_META[sec.key];
                const isOver = overSectionIdx === idx && dragSectionIdx !== idx;
                return (
                  <div
                    key={sec.key}
                    draggable
                    onDragStart={() => setDragSectionIdx(idx)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setOverSectionIdx(idx);
                    }}
                    onDragLeave={() => setOverSectionIdx((prev) => (prev === idx ? null : prev))}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragSectionIdx !== null && dragSectionIdx !== idx) {
                        moveSection(dragSectionIdx, idx);
                      }
                      setDragSectionIdx(null);
                      setOverSectionIdx(null);
                    }}
                    onDragEnd={() => {
                      setDragSectionIdx(null);
                      setOverSectionIdx(null);
                    }}
                    className={`rounded-xl border p-2.5 flex flex-wrap items-center gap-2 transition-all ${
                      isOver
                        ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-200'
                        : sec.enabled
                          ? 'border-stone-200 bg-white hover:border-stone-300'
                          : 'border-rose-200 bg-rose-50/40 opacity-80'
                    }`}
                  >
                    <span
                      className="cursor-grab active:cursor-grabbing text-stone-400 hover:text-stone-700 p-0.5 shrink-0"
                      title={hi ? 'खींचकर स्थान बदलें' : 'Drag to reorder'}
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>

                    <div className="flex flex-col min-w-[160px] flex-1">
                      <span className="text-xs font-bold text-stone-900">
                        {idx + 1}. {hi ? meta.titleHi : meta.titleEn}
                      </span>
                      <span className="text-[10px] text-stone-500">
                        {hi ? meta.hintHi : meta.hintEn}
                      </span>
                    </div>

                    <input
                      type="text"
                      maxLength={120}
                      disabled={!sec.enabled}
                      value={sec.label}
                      onChange={(e) => updateSection(sec.key, { label: e.target.value })}
                      placeholder={
                        meta.defaultLabel || (hi ? 'कस्टम शीर्षक (वैकल्पिक)' : 'Custom heading (optional)')
                      }
                      className="w-44 sm:w-52 px-2 py-1 text-[11px] bg-stone-50 border border-stone-200 rounded-md disabled:opacity-45"
                    />

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSection(idx, idx - 1)}
                        className="p-1 rounded border border-stone-200 bg-white text-stone-600 hover:bg-stone-100 disabled:opacity-30"
                        title="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === config.sections.length - 1}
                        onClick={() => moveSection(idx, idx + 1)}
                        className="p-1 rounded border border-stone-200 bg-white text-stone-600 hover:bg-stone-100 disabled:opacity-30"
                        title="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSection(sec.key, { enabled: !sec.enabled })}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold border ${
                          sec.enabled
                            ? 'bg-emerald-900 text-white border-emerald-900'
                            : 'bg-white text-rose-700 border-rose-300'
                        }`}
                      >
                        {sec.enabled ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        {sec.enabled ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Individual Address & Contact Fields Drag & Drop */}
          <div className="space-y-2.5 pt-3 border-t border-stone-200">
            <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
              <Columns2 className="w-3.5 h-3.5 text-emerald-800" />
              {hi
                ? '2. पता व संपर्क फ़ील्ड (ड्रैग & ड्रॉप, नाम, चौड़ाई और ऑन/ऑफ)'
                : '2. Delivery Address & Contact Fields (Drag & Drop)'}
            </h4>

            <div className="space-y-2">
              {config.addressFields.map((field, idx) => {
                const meta = ORDER_ADDRESS_FIELD_META[field.key];
                const isOver = overFieldIdx === idx && dragFieldIdx !== idx;
                return (
                  <div
                    key={field.key}
                    draggable
                    onDragStart={() => setDragFieldIdx(idx)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setOverFieldIdx(idx);
                    }}
                    onDragLeave={() => setOverFieldIdx((prev) => (prev === idx ? null : prev))}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (dragFieldIdx !== null && dragFieldIdx !== idx) {
                        moveAddressField(dragFieldIdx, idx);
                      }
                      setDragFieldIdx(null);
                      setOverFieldIdx(null);
                    }}
                    onDragEnd={() => {
                      setDragFieldIdx(null);
                      setOverFieldIdx(null);
                    }}
                    className={`rounded-xl border p-2.5 flex flex-wrap items-center gap-2 transition-all ${
                      isOver
                        ? 'border-emerald-600 bg-emerald-50 ring-2 ring-emerald-200'
                        : field.enabled
                          ? 'border-stone-200 bg-white'
                          : 'border-rose-200 bg-rose-50/40 opacity-80'
                    }`}
                  >
                    <span className="cursor-grab active:cursor-grabbing text-stone-400 hover:text-stone-700 p-0.5 shrink-0">
                      <GripVertical className="w-4 h-4" />
                    </span>

                    <div className="min-w-[130px] flex-1">
                      <span className="text-xs font-bold text-stone-900">
                        {hi ? meta.titleHi : meta.titleEn}
                      </span>
                    </div>

                    {meta.isInput && (
                      <input
                        type="text"
                        maxLength={100}
                        disabled={!field.enabled}
                        value={field.placeholder}
                        onChange={(e) =>
                          updateAddressField(field.key, { placeholder: e.target.value })
                        }
                        placeholder={meta.defaultPlaceholder}
                        className="w-40 sm:w-44 px-2 py-1 text-[11px] bg-stone-50 border border-stone-200 rounded-md disabled:opacity-45"
                      />
                    )}

                    {meta.isInput && (
                      <label className="inline-flex items-center gap-1 text-[10px] font-semibold text-stone-700 cursor-pointer shrink-0">
                        <input
                          type="checkbox"
                          disabled={!field.enabled}
                          checked={field.required}
                          onChange={(e) =>
                            updateAddressField(field.key, { required: e.target.checked })
                          }
                        />
                        {hi ? 'अनिवार्य' : 'Req*'}
                      </label>
                    )}

                    <button
                      type="button"
                      disabled={!field.enabled}
                      onClick={() =>
                        updateAddressField(field.key, {
                          colSpan: field.colSpan === 2 ? 1 : 2,
                        })
                      }
                      className="px-2 py-1 rounded border border-stone-200 bg-stone-50 text-[10px] font-bold text-stone-700 hover:bg-stone-100 disabled:opacity-40 shrink-0"
                      title={hi ? 'चौड़ाई बदलें (आधा / पूरा)' : 'Toggle Half / Full width'}
                    >
                      {field.colSpan === 2 ? (hi ? 'पूरा' : 'Full') : hi ? 'आधा' : 'Half'}
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveAddressField(idx, idx - 1)}
                        className="p-1 rounded border border-stone-200 bg-white text-stone-600 hover:bg-stone-100 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === config.addressFields.length - 1}
                        onClick={() => moveAddressField(idx, idx + 1)}
                        className="p-1 rounded border border-stone-200 bg-white text-stone-600 hover:bg-stone-100 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => updateAddressField(field.key, { enabled: !field.enabled })}
                        className={`px-2 py-1 rounded-md text-[10px] font-bold border ${
                          field.enabled
                            ? 'bg-emerald-900 text-white border-emerald-900'
                            : 'bg-white text-rose-700 border-rose-300'
                        }`}
                      >
                        {field.enabled ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Live Box Form Preview */}
        <div className="xl:col-span-4 xl:sticky xl:top-20">
          <div className="p-3 rounded-xl bg-stone-100 border border-stone-200 space-y-2">
            <p className="text-[11px] font-bold text-stone-700 text-center">
              {hi ? 'लाइव बॉक्स प्रीव्यू (केंद्र में)' : 'Live Centered Box Preview'}
            </p>
            <div className="bg-white rounded-xl border border-stone-200 shadow-md overflow-hidden">
              <div className="px-3 py-2 border-b border-stone-200 flex items-center justify-between bg-stone-50">
                <span className="text-xs font-bold text-stone-900 truncate">
                  {config.headerTitle || (hi ? 'Shopping Bag (2)' : 'Shopping Bag (2)')}
                </span>
                <X className="w-3.5 h-3.5 text-stone-400" />
              </div>
              <div className="p-2.5 space-y-1.5 max-h-[460px] overflow-y-auto">
                {config.sections
                  .filter((s) => s.enabled)
                  .map((s) => {
                    const meta = ORDER_SECTION_META[s.key];
                    if (s.key === 'deliveryAddress') {
                      return (
                        <div
                          key={s.key}
                          className="p-2 rounded-lg border border-emerald-200 bg-emerald-50/40 space-y-1.5"
                        >
                          <p className="text-[10px] font-bold text-emerald-900">
                            {s.label || (hi ? meta.titleHi : meta.titleEn)}
                          </p>
                          <div className="grid grid-cols-2 gap-1">
                            {config.addressFields
                              .filter((f) => f.enabled)
                              .map((f) => (
                                <div
                                  key={f.key}
                                  className={`${
                                    f.colSpan === 2 ? 'col-span-2' : 'col-span-1'
                                  } px-2 py-1 rounded bg-white border border-stone-200 text-[9px] text-stone-600 truncate`}
                                >
                                  {f.placeholder || (hi ? ORDER_ADDRESS_FIELD_META[f.key].titleHi : ORDER_ADDRESS_FIELD_META[f.key].titleEn)}
                                </div>
                              ))}
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div
                        key={s.key}
                        className="px-2.5 py-1.5 rounded-lg border border-stone-200 bg-stone-50 text-[10px] font-semibold text-stone-700 truncate"
                      >
                        {s.label || (hi ? meta.titleHi : meta.titleEn)}
                      </div>
                    );
                  })}
              </div>
              <div className="p-2.5 border-t border-stone-200 bg-white space-y-1.5">
                <div className="py-1.5 rounded-lg bg-emerald-900 text-white text-center text-[10px] font-bold">
                  {config.placeOrderLabel || (hi ? 'Place Order · ₹1,299' : 'Place Order · ₹1,299')}
                </div>
                {config.whatsappOrderEnabled && (
                  <div className="py-1 rounded-lg border border-stone-300 text-stone-700 text-center text-[10px] font-semibold">
                    {config.whatsappOrderLabel || (hi ? 'Order via WhatsApp' : 'Order via WhatsApp')}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Save Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-stone-200">
        <p className="text-[11px] text-stone-500">
          {hi
            ? 'सेव करते ही ग्राहकों का ऑर्डर पेज नए बॉक्स लेआउट और क्रम में खुलेगा।'
            : 'Saved changes apply immediately to the storefront checkout box form.'}
        </p>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-bold hover:bg-emerald-950 disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          {saving ? '...' : hi ? 'सभी बदलाव सेव करें' : 'Save Order Page Layout'}
        </button>
      </div>
    </div>
  );
};
