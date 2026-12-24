import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  FileText,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import type { Order, Product, PublicStoreSettings } from '../types/commerce';
import { notifyError, notifySuccess } from '../utils/feedbackToast';
import {
  DEFAULT_ORDER_SUCCESS_AUTOMATION_CONFIG,
  normalizeOrderSuccessAutomationConfig,
  type OrderStatusPopupStage,
  type OrderSuccessAutomationConfig,
  type OrderSuccessPopupPreset,
} from '../utils/orderSuccessAutomation';
import { CustomerOrderSuccessModal } from './CustomerOrderSuccessModal';
import { CustomerOrderStatusPopup } from './CustomerOrderStatusPopup';

interface OrderSuccessAutomationSettingsCardProps {
  initialConfig?: OrderSuccessAutomationConfig;
  settings: PublicStoreSettings;
  products: Product[];
  sampleOrder?: Order | null;
  lang?: 'en' | 'hi';
  onSaveConfig: (nextCfg: OrderSuccessAutomationConfig | null) => Promise<void>;
}

export const OrderSuccessAutomationSettingsCard: React.FC<
  OrderSuccessAutomationSettingsCardProps
> = ({ initialConfig, settings, products, sampleOrder, lang = 'en', onSaveConfig }) => {
  const hi = lang === 'hi';
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState<OrderSuccessAutomationConfig>(() =>
    normalizeOrderSuccessAutomationConfig(initialConfig),
  );
  const [saving, setSaving] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [previewSuccessOpen, setPreviewSuccessOpen] = useState(false);
  const [previewStage, setPreviewStage] = useState<OrderStatusPopupStage | null>(null);

  const previewOrder: Order = sampleOrder || {
    id: 'preview_order_001',
    orderNumber: 'VB-DEMO-1001',
    customerId: 'demo',
    customerName: 'Aarav Sharma',
    customerPhone: '9876543210',
    address: '12 Main Market Road',
    city: settings.storeCity || 'New Delhi',
    state: settings.storeState || 'Delhi',
    pincode: settings.storePincode || '110020',
    items: (products.slice(0, 2).length > 0
      ? products.slice(0, 2).map((p) => ({
          productId: p.id,
          sku: p.sku || 'SKU-01',
          name: p.name,
          hsnCode: p.hsnCode || '0000',
          qty: 1,
          price: p.price || 499,
          gstRate: p.gstRate || 18,
          lineTotal: p.price || 499,
        }))
      : [
          {
            productId: 'demo_p1',
            sku: 'DEMO-01',
            name: 'Sample Store Product',
            hsnCode: '0000',
            qty: 2,
            price: 699,
            gstRate: 18,
            lineTotal: 1398,
          },
        ]),
    subtotal: 1398,
    gstTotal: 251.64,
    shippingFee: 0,
    discountTotal: 0,
    grandTotal: 1649.64,
    amountPaid: 1649.64,
    balanceDue: 0,
    channel: 'website',
    paymentMethod: 'online',
    paymentStatus: 'paid',
    status: 'confirmed',
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const normalized = normalizeOrderSuccessAutomationConfig({
        ...draft,
        updatedAtIso: new Date().toISOString(),
      });
      await onSaveConfig(normalized);
      setDraft(normalized);
      notifySuccess(
        hi
          ? 'ऑर्डर सक्सेस, ऑटो PDF और स्टेटस पॉपअप सेटिंग्स सेव हो गईं।'
          : 'Order success, auto-PDF, and status popup settings saved.',
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteReset = async () => {
    setSaving(true);
    try {
      await onSaveConfig(null);
      setDraft(DEFAULT_ORDER_SUCCESS_AUTOMATION_CONFIG);
      notifySuccess(
        hi
          ? 'कस्टम सेटिंग्स हटाकर डिफ़ॉल्ट पर रीसेट कर दी गईं।'
          : 'Custom automation config deleted and reset to defaults.',
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Could not reset config.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePreset = () => {
    const name = newPresetName.trim();
    if (!name) {
      notifyError(hi ? 'प्रीसेट का नाम लिखें।' : 'Enter a preset name first.');
      return;
    }
    const nextPreset: OrderSuccessPopupPreset = {
      id: `preset_${Date.now()}`,
      name: name.slice(0, 48),
      title: draft.popupTitle,
      message: draft.popupMessage,
      buttonLabel: draft.checkOrderButtonLabel,
      pdfFooterNote: draft.pdfFooterNote,
      enabled: true,
    };
    setDraft((prev) => ({
      ...prev,
      activePresetId: nextPreset.id,
      presets: [nextPreset, ...prev.presets].slice(0, 10),
    }));
    setNewPresetName('');
    notifySuccess(hi ? 'नया प्रीसेट जोड़ा गया।' : 'Preset added — click Save to persist.');
  };

  const handleApplyPreset = (preset: OrderSuccessPopupPreset) => {
    setDraft((prev) => ({
      ...prev,
      activePresetId: preset.id,
      popupTitle: preset.title,
      popupMessage: preset.message,
      checkOrderButtonLabel: preset.buttonLabel,
      pdfFooterNote: preset.pdfFooterNote,
    }));
    notifySuccess(hi ? `"${preset.name}" लागू हुआ।` : `Applied "${preset.name}".`);
  };

  const handleDeletePreset = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      presets: prev.presets.filter((p) => p.id !== id),
      activePresetId: prev.activePresetId === id ? undefined : prev.activePresetId,
    }));
  };

  const handleTogglePreset = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      presets: prev.presets.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p)),
    }));
  };

  const toggleRow = (
    checked: boolean,
    onChange: (next: boolean) => void,
    label: string,
    hint?: string,
  ) => (
    <label className="flex items-start justify-between gap-3 p-2.5 rounded-xl border border-stone-200 bg-stone-50/70 cursor-pointer">
      <div className="min-w-0">
        <span className="text-xs font-bold text-stone-900 block">{label}</span>
        {hint && <span className="text-[11px] text-stone-500 block">{hint}</span>}
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 w-4 h-4 accent-emerald-700 shrink-0"
      />
    </label>
  );

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-stone-50"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-emerald-900 text-white flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-stone-900">
                {hi
                  ? 'ऑर्डर सक्सेस पॉपअप, ऑटो PDF (QR + फोटो) व लाइव स्टेटस अलर्ट'
                  : 'Order Success Popup, Auto-PDF (QR + Photos) & Live Status Popups'}
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  draft.enabled ? 'bg-emerald-100 text-emerald-900' : 'bg-stone-200 text-stone-700'
                }`}
              >
                {draft.enabled ? 'ON' : 'OFF'}
              </span>
            </div>
            <p className="text-[11px] text-stone-500 truncate">
              {hi
                ? 'ऑर्डर होते ही ऑटो PDF डाउनलोड + प्रीव्यू, तथा Accepted / Shipped / Delivered पॉपअप चालू/बंद और एडिट करें।'
                : 'Auto-download & open PDF with photos, link & QR code, plus ON/OFF & edit controls for Accepted, Shipped & Delivered popups.'}
            </p>
          </div>
        </div>
        {expanded ? (
          <ChevronUp className="w-4 h-4 text-stone-500 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
        )}
      </button>

      {expanded && (
        <div className="p-4 sm:p-5 border-t border-stone-200 space-y-5 text-xs">
          {/* Quick Test Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewSuccessOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 font-bold hover:bg-emerald-100"
            >
              <Eye className="w-3.5 h-3.5" />
              {hi ? 'ऑर्डर सक्सेस + PDF प्रीव्यू' : 'Test Order Success + PDF'}
            </button>
            {(['confirmed', 'shipped', 'delivered'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setPreviewStage(st)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-stone-700 font-semibold hover:bg-stone-50 capitalize"
              >
                <Eye className="w-3 h-3" />
                {st === 'confirmed' ? 'Test Accepted' : st === 'shipped' ? 'Test Shipped' : 'Test Delivered'}
              </button>
            ))}
          </div>

          {/* Order Success & PDF Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {toggleRow(
              draft.enabled,
              (v) => setDraft((p) => ({ ...p, enabled: v })),
              hi ? 'ऑर्डर सक्सेस पॉपअप चालू' : 'Order Success Popup',
              hi ? 'ऑर्डर के बाद तुरंत पॉपअप दिखाएं' : 'Show popup on checkout success',
            )}
            {toggleRow(
              draft.autoGeneratePdf,
              (v) => setDraft((p) => ({ ...p, autoGeneratePdf: v })),
              hi ? 'ऑटो PDF जनरेट' : 'Auto-Generate PDF',
              hi ? 'ऑर्डर रसीद PDF बनाएं' : 'Create receipt PDF automatically',
            )}
            {toggleRow(
              draft.autoDownloadPdf,
              (v) => setDraft((p) => ({ ...p, autoDownloadPdf: v })),
              hi ? 'ऑटो PDF डाउनलोड' : 'Auto-Download PDF',
              hi ? 'डिवाइस में अपने-आप सेव करें' : 'Save PDF to customer device',
            )}
            {toggleRow(
              draft.autoOpenPdfPreview,
              (v) => setDraft((p) => ({ ...p, autoOpenPdfPreview: v })),
              hi ? 'ऑटो PDF ओपन (प्रीव्यू)' : 'Auto-Open PDF Preview',
              hi ? 'पॉपअप में PDF अपने-आप खोलें' : 'Open PDF viewer inside popup',
            )}
            {toggleRow(
              draft.showProductPhotosInPdf,
              (v) => setDraft((p) => ({ ...p, showProductPhotosInPdf: v })),
              hi ? 'PDF में प्रोडक्ट फोटो' : 'Product Photos in PDF',
              hi ? 'हर आइटम की इमेज जोड़ें' : 'Embed product thumbnails',
            )}
            {toggleRow(
              draft.showQrCodeInPdf && draft.showTrackingLinkInPdf,
              (v) =>
                setDraft((p) => ({
                  ...p,
                  showQrCodeInPdf: v,
                  showTrackingLinkInPdf: v,
                })),
              hi ? 'PDF में QR कोड + लिंक' : 'QR Code & Tracking Link',
              hi ? 'क्लिक या स्कैन से ऑर्डर ट्रैक' : 'Clickable link & scannable QR',
            )}
          </div>

          {/* Popup & PDF Text Customization */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-xl border border-stone-200 bg-stone-50/50">
            <div className="space-y-1">
              <label className="font-bold text-stone-700">
                {hi ? 'पॉपअप शीर्षक (Title)' : 'Popup Title'}
              </label>
              <input
                type="text"
                maxLength={90}
                value={draft.popupTitle}
                onChange={(e) => setDraft((p) => ({ ...p, popupTitle: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-stone-200 bg-white"
              />
            </div>
            <div className="space-y-1">
              <label className="font-bold text-stone-700">
                {hi ? 'चेक ऑर्डर बटन का नाम' : 'Check Order Button Label'}
              </label>
              <input
                type="text"
                maxLength={48}
                value={draft.checkOrderButtonLabel}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, checkOrderButtonLabel: e.target.value }))
                }
                className="w-full px-3 py-2 rounded-lg border border-stone-200 bg-white"
              />
            </div>
            <div className="space-y-1 md:col-span-2">
              <label className="font-bold text-stone-700">
                {hi
                  ? 'सफल संदेश ({orderNumber}, {customerName}, {storeName}, {total})'
                  : 'Success Message ({orderNumber}, {customerName}, {storeName}, {total})'}
              </label>
              <textarea
                rows={2}
                maxLength={320}
                value={draft.popupMessage}
                onChange={(e) => setDraft((p) => ({ ...p, popupMessage: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-stone-200 bg-white"
              />
            </div>
            <div className="space-y-1 md:col-span-2">
              <label className="font-bold text-stone-700">
                {hi ? 'PDF फ़ुटर नोट' : 'PDF Footer Note'}
              </label>
              <input
                type="text"
                maxLength={200}
                value={draft.pdfFooterNote}
                onChange={(e) => setDraft((p) => ({ ...p, pdfFooterNote: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-stone-200 bg-white"
              />
            </div>
          </div>

          {/* Saved Presets (Add / Apply / ON-OFF / Delete) */}
          <div className="space-y-2.5 p-3.5 rounded-xl border border-stone-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-stone-900">
                {hi ? 'सेव किए गए प्रीसेट (Edit / ON-OFF / Delete)' : 'Saved Templates / Presets'}
              </h4>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  maxLength={48}
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder={hi ? 'नया प्रीसेट नाम...' : 'Save current as preset...'}
                  className="px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white"
                />
                <button
                  type="button"
                  onClick={handleSavePreset}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-900 text-white font-semibold hover:bg-emerald-900"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {hi ? 'जोड़ें' : 'Add'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {draft.presets.map((preset) => (
                <div
                  key={preset.id}
                  className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                    draft.activePresetId === preset.id
                      ? 'border-emerald-400 bg-emerald-50/70'
                      : 'border-stone-200 bg-stone-50/50'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-stone-900 truncate">{preset.name}</p>
                    <p className="text-[10px] text-stone-500 truncate">{preset.title}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTogglePreset(preset.id)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        preset.enabled
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {preset.enabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className="px-2 py-1 rounded bg-white border border-stone-300 text-[10px] font-semibold hover:bg-stone-100"
                    >
                      {hi ? 'लागू' : 'Apply'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePreset(preset.id)}
                      className="p-1 rounded text-rose-600 hover:bg-rose-50"
                      title={hi ? 'डिलीट करें' : 'Delete preset'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Live Order Status Popups (Accepted / Shipped / Delivered) */}
          <div className="space-y-3 p-3.5 rounded-xl border border-sky-200 bg-sky-50/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-stone-900">
                  {hi
                    ? 'ऑटोमेटिक ग्राहक स्टेटस पॉपअप (Accepted / Shipped / Delivered)'
                    : 'Automatic Customer Order Status Popups'}
                </h4>
                <p className="text-[11px] text-stone-600">
                  {hi
                    ? 'जैसे ही सेलर ऑर्डर एक्सेप्ट, डिस्पैच या डिलीवर करेगा, ग्राहक के मोबाइल पर तुरंत पॉपअप दिखेगा।'
                    : 'Automatically pops up on the customer device when an order is accepted, dispatched, or delivered.'}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 font-bold text-stone-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.statusPopupsEnabled}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, statusPopupsEnabled: e.target.checked }))
                    }
                    className="w-4 h-4 accent-emerald-700"
                  />
                  {hi ? 'चालू' : 'Enabled'}
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.playChimeOnStatusPopup}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, playChimeOnStatusPopup: e.target.checked }))
                    }
                    className="w-4 h-4 accent-emerald-700"
                  />
                  {hi ? 'चाइम साउंड' : 'Chime'}
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5">
              {([
                {
                  key: 'acceptedPopup' as const,
                  label: hi ? '1. ऑर्डर एक्सेप्ट (Accepted)' : '1. Seller Accepted',
                },
                {
                  key: 'shippedPopup' as const,
                  label: hi ? '2. ऑर्डर डिस्पैच (Shipped)' : '2. Order Dispatched',
                },
                {
                  key: 'deliveredPopup' as const,
                  label: hi ? '3. ऑर्डर डिलीवर (Delivered)' : '3. Order Delivered',
                },
              ]).map((stage) => {
                const stCfg = draft[stage.key];
                return (
                  <div
                    key={stage.key}
                    className="p-3 rounded-xl border border-stone-200 bg-white space-y-2"
                  >
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="font-bold text-stone-900">{stage.label}</span>
                      <input
                        type="checkbox"
                        checked={stCfg.enabled}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            [stage.key]: { ...p[stage.key], enabled: e.target.checked },
                          }))
                        }
                        className="w-4 h-4 accent-emerald-700"
                      />
                    </label>
                    <input
                      type="text"
                      maxLength={90}
                      value={stCfg.title}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          [stage.key]: { ...p[stage.key], title: e.target.value },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 text-[11px]"
                      placeholder="Popup title"
                    />
                    <textarea
                      rows={2}
                      maxLength={320}
                      value={stCfg.message}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          [stage.key]: { ...p[stage.key], message: e.target.value },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 text-[11px]"
                      placeholder="Popup message"
                    />
                    <input
                      type="text"
                      maxLength={48}
                      value={stCfg.buttonLabel}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          [stage.key]: { ...p[stage.key], buttonLabel: e.target.value },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 text-[11px]"
                      placeholder="Button label"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Footer Save / Delete-Reset */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleDeleteReset()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 font-semibold hover:bg-rose-100 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {hi ? 'डिलीट / डिफ़ॉल्ट रीसेट' : 'Delete / Reset Defaults'}
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-800 text-white font-bold hover:bg-emerald-900 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving
                ? hi
                  ? 'सेव हो रहा है...'
                  : 'Saving...'
                : hi
                  ? 'सेटिंग्स सेव करें'
                  : 'Save Automation Settings'}
            </button>
          </div>
        </div>
      )}

      <CustomerOrderSuccessModal
        open={previewSuccessOpen}
        order={previewOrder}
        products={products}
        settings={settings}
        configOverride={draft}
        isPreview
        lang={lang}
        onCheckOrder={() => setPreviewSuccessOpen(false)}
        onClose={() => setPreviewSuccessOpen(false)}
      />

      <CustomerOrderStatusPopup
        order={previewStage ? previewOrder : null}
        stage={previewStage}
        settings={settings}
        configOverride={draft}
        isPreview
        onTrackOrder={() => setPreviewStage(null)}
        onClose={() => setPreviewStage(null)}
      />
    </div>
  );
};
