import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  GripVertical,
  LayoutGrid,
  Monitor,
  Save,
  SlidersHorizontal,
  Smartphone,
} from 'lucide-react';
import {
  GreetingCardItem,
  GreetingSliderConfig,
  GreetingSliderPosition,
  PublicStoreSettings,
} from '../types/commerce';
import {
  GREETING_SLIDER_POSITIONS,
  GREETING_SLIDER_SIZE_PRESETS,
  normalizeGreetingSliderConfig,
  orderGreetingCards,
} from '../utils/greetingCards';
import { StorefrontGreetingBannerStrip } from './StorefrontGreetingBannerStrip';

interface GreetingSliderSettingsCardProps {
  cards: GreetingCardItem[];
  settings: PublicStoreSettings;
  hi: boolean;
  onSaveConfig: (next: GreetingSliderConfig) => Promise<void>;
}

const FIXED_PAGE_BANDS: Array<{
  slotAfter?: GreetingSliderPosition;
  slotBefore: GreetingSliderPosition;
  labelHi: string;
  labelEn: string;
}> = [
  { slotBefore: 'above_header', labelHi: 'वेबसाइट हेडर व लोगो', labelEn: 'Header & Logo' },
  { slotBefore: 'below_header', labelHi: 'सर्च बार', labelEn: 'Search Bar' },
  { slotBefore: 'below_search', labelHi: 'मुख्य हीरो बैनर', labelEn: 'Hero Banner' },
  { slotBefore: 'below_hero', labelHi: 'प्रोडक्ट लिस्ट (कैटलॉग)', labelEn: 'Products Grid' },
  { slotBefore: 'after_products', slotAfter: 'before_footer', labelHi: 'वेबसाइट फ़ूटर', labelEn: 'Footer' },
];

export const GreetingSliderSettingsCard: React.FC<GreetingSliderSettingsCardProps> = ({
  cards,
  settings,
  hi,
  onSaveConfig,
}) => {
  const [draft, setDraft] = useState<GreetingSliderConfig>(() =>
    normalizeGreetingSliderConfig(settings.greetingSliderConfig),
  );
  const [previewDevice, setPreviewDevice] = useState<'both' | 'desktop' | 'mobile'>('both');
  const [draggingBlock, setDraggingBlock] = useState(false);
  const [hoverSlot, setHoverSlot] = useState<GreetingSliderPosition | null>(null);
  const [dragCardId, setDragCardId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setDraft(normalizeGreetingSliderConfig(settings.greetingSliderConfig));
  }, [settings.greetingSliderConfig]);

  const orderedActiveCards = useMemo(() => {
    const active = cards.filter((c) => c.enabled && c.showOnStorefront);
    return orderGreetingCards(active, draft.orderedCardIds);
  }, [cards, draft.orderedCardIds]);

  const sampleCardsForPreview = useMemo(() => {
    if (orderedActiveCards.length > 0) return orderedActiveCards;
    const nowIso = new Date().toISOString();
    return [
      {
        id: 'demo_1',
        kind: 'offer',
        title: hi ? 'फेस्टिव स्पेशल 20% छूट' : 'Festive Special 20% Off',
        subtitle: hi ? 'आज ही ऑर्डर करें और तुरंत बचत पाएँ' : 'Order today and save instantly',
        badgeText: hi ? 'खास ऑफर' : 'OFFER',
        highlightText: '20% OFF',
        messageText: '',
        ctaText: hi ? 'अभी देखें' : 'Shop Now',
        theme: 'festival',
        tone: 'festive',
        language: hi ? 'hi' : 'en',
        placement: 'hero_card',
        enabled: true,
        showOnStorefront: true,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      },
      {
        id: 'demo_2',
        kind: 'coupon',
        title: hi ? 'कूपन कोड लगाएँ और छूट पाएँ' : 'Apply Coupon for Extra Off',
        subtitle: hi ? 'सभी ऑर्डर पर मान्य' : 'Valid on all orders',
        badgeText: hi ? 'कूपन' : 'COUPON',
        highlightText: 'SAVE10',
        couponCode: 'SAVE10',
        messageText: '',
        ctaText: hi ? 'कोड लें' : 'Use Code',
        theme: 'amber',
        tone: 'friendly',
        language: hi ? 'hi' : 'en',
        placement: 'top_strip',
        enabled: true,
        showOnStorefront: true,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      },
      {
        id: 'demo_3',
        kind: 'store_status',
        title: hi ? 'स्टोर अभी चालू है — तेज़ डिलीवरी' : 'Store Open — Fast Delivery',
        subtitle: hi ? '9:00 AM – 9:00 PM' : '9:00 AM – 9:00 PM',
        badgeText: hi ? 'चालू' : 'OPEN',
        highlightText: 'OPEN NOW',
        messageText: '',
        ctaText: hi ? 'ऑर्डर करें' : 'Order Now',
        theme: 'emerald',
        tone: 'friendly',
        language: hi ? 'hi' : 'en',
        placement: 'top_strip',
        enabled: true,
        showOnStorefront: true,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      },
    ] as GreetingCardItem[];
  }, [orderedActiveCards, hi]);

  const moveCardOrder = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= orderedActiveCards.length || fromIdx === toIdx) return;
    const ids = orderedActiveCards.map((c) => c.id);
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    setDraft((prev) => ({ ...prev, orderedCardIds: ids }));
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const clean = normalizeGreetingSliderConfig(draft);
      await onSaveConfig(clean);
      setDraft(clean);
      setFeedback({
        kind: 'ok',
        text: hi
          ? 'स्लाइडर, ऑटो-प्ले, साइज और ड्रैग-ड्रॉप पोज़ीशन सेव व लाइव हो गई!'
          : 'Slider, auto-play, resize & placement settings saved live!',
      });
    } catch (err) {
      console.error('Greeting slider config save failed:', err);
      const raw = err instanceof Error ? err.message.toLowerCase() : '';
      const isPerm = raw.includes('permission');
      setFeedback({
        kind: 'err',
        text: hi
          ? isPerm
            ? 'एडमिन अनुमति आवश्यक है। कृपया एडमिन Google अकाउंट से लॉगिन करें।'
            : 'स्लाइडर सेटिंग सेव करने में दिक्कत आई। कृपया दोबारा कोशिश करें।'
          : isPerm
            ? 'Admin permission required to save slider layout settings.'
            : 'Failed to save slider settings. Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const renderDropZone = (slot: GreetingSliderPosition) => {
    const meta = GREETING_SLIDER_POSITIONS.find((p) => p.id === slot)!;
    const isSelected = draft.position === slot;
    const isHovered = hoverSlot === slot;
    return (
      <div
        key={`slot_${slot}`}
        onDragOver={(e) => {
          e.preventDefault();
          setHoverSlot(slot);
        }}
        onDragLeave={() => {
          setHoverSlot((prev) => (prev === slot ? null : prev));
        }}
        onDrop={(e) => {
          e.preventDefault();
          setHoverSlot(null);
          setDraggingBlock(false);
          setDraft((prev) => ({ ...prev, position: slot }));
        }}
        onClick={() => setDraft((prev) => ({ ...prev, position: slot }))}
        className={`rounded-xl border-2 border-dashed px-3 py-2 transition-all cursor-pointer ${
          isSelected
            ? 'border-emerald-600 bg-emerald-50 text-emerald-950 shadow-xs'
            : isHovered
              ? 'border-amber-500 bg-amber-50 text-amber-950'
              : draggingBlock
                ? 'border-emerald-300 bg-emerald-50/40 text-stone-700'
                : 'border-stone-200 bg-stone-50/50 text-stone-500 hover:border-stone-300 hover:text-stone-800'
        }`}
      >
        {isSelected ? (
          <div
            draggable
            onDragStart={() => setDraggingBlock(true)}
            onDragEnd={() => {
              setDraggingBlock(false);
              setHoverSlot(null);
            }}
            className="flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing"
          >
            <div className="flex items-center gap-2 min-w-0">
              <GripVertical className="w-4 h-4 text-emerald-700 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-emerald-950 truncate">
                  {hi ? 'ग्रीटिंग बैनर स्लाइडर (यहाँ सेट है)' : 'Greeting Banner Slider (Active Here)'}
                </p>
                <p className="text-[10px] text-emerald-800 truncate">
                  {hi ? meta.labelHi : meta.labelEn} ·{' '}
                  {hi ? 'ड्रैग करके दूसरी जगह छोड़ें' : 'Drag to move anywhere'}
                </p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-bold shrink-0">
              {hi ? 'लाइव' : 'LIVE'}
            </span>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 text-[11px] font-medium">
            <span className="truncate">{hi ? meta.labelHi : meta.labelEn}</span>
            <span className="text-[10px] shrink-0">
              {isHovered
                ? hi
                  ? 'यहाँ छोड़ें'
                  : 'Drop here'
                : hi
                  ? 'क्लिक / ड्रॉप करें'
                  : 'Click / Drop'}
            </span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-emerald-950 text-emerald-200 flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              {hi
                ? 'स्लाइडर, ऑटो-प्ले, ड्रैग-ड्रॉप पोज़ीशन और मोबाइल/डेस्कटॉप प्रीव्यू'
                : 'Banner Slider, Auto-Play, Drag & Drop Placement & Live Preview'}
            </h3>
            <p className="text-[11px] text-stone-500">
              {hi
                ? 'बैनर को स्लाइडर रूप में चलाएँ, वेबसाइट पर कहीं भी ड्रैग-ड्रॉप करें, मोबाइल/डेस्कटॉप में कितने बैनर दिखें सेट करें और ऑटो री-साइज़ चुनें।'
                : 'Display greetings as an auto-play slider, drag & drop its position across the storefront, set Desktop vs Mobile banner counts, and auto-resize.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-900 text-white text-xs font-bold hover:bg-emerald-950 disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          {saving
            ? hi
              ? 'सेव हो रहा है...'
              : 'Saving...'
            : hi
              ? 'स्लाइडर सेटिंग सेव करें'
              : 'Save Slider Layout'}
        </button>
      </div>

      {feedback && (
        <div
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={`px-3.5 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.kind === 'ok' && <Check className="w-4 h-4 text-emerald-700 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Controls Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Slider, Count, Resize Controls */}
        <div className="lg:col-span-6 space-y-4">
          {/* Enable + Display Mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex items-center justify-between gap-2 p-3 rounded-xl border border-stone-200 bg-stone-50 cursor-pointer">
              <span className="text-xs font-bold text-stone-800">
                {hi ? 'वेबसाइट पर ग्रीटिंग बैनर दिखाएँ' : 'Show Greeting Banners'}
              </span>
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => setDraft((prev) => ({ ...prev, enabled: e.target.checked }))}
                className="w-4 h-4 accent-emerald-800"
              />
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl border border-stone-200 bg-stone-50">
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, displayMode: 'slider' }))}
                className={`py-2 px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 ${
                  draft.displayMode === 'slider'
                    ? 'bg-emerald-900 text-white shadow-xs'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {hi ? 'स्लाइडर' : 'Slider'}
              </button>
              <button
                type="button"
                onClick={() => setDraft((prev) => ({ ...prev, displayMode: 'grid' }))}
                className={`py-2 px-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1 ${
                  draft.displayMode === 'grid'
                    ? 'bg-emerald-900 text-white shadow-xs'
                    : 'text-stone-600 hover:bg-stone-100'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                {hi ? 'ग्रिड' : 'Grid'}
              </button>
            </div>
          </div>

          {/* Auto-Play Settings */}
          <div className="p-3.5 rounded-xl border border-stone-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.autoPlay}
                  onChange={(e) => setDraft((prev) => ({ ...prev, autoPlay: e.target.checked }))}
                  className="w-4 h-4 accent-emerald-800"
                />
                {hi ? 'ऑटो-प्ले (अपने-आप स्लाइड हो)' : 'Auto-Play Slider'}
              </label>
              <div className="flex items-center gap-3 text-[11px] text-stone-700 font-medium">
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.showArrows}
                    onChange={(e) => setDraft((prev) => ({ ...prev, showArrows: e.target.checked }))}
                  />
                  {hi ? 'तीर' : 'Arrows'}
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.showDots}
                    onChange={(e) => setDraft((prev) => ({ ...prev, showDots: e.target.checked }))}
                  />
                  {hi ? 'डॉट्स' : 'Dots'}
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.pauseOnHover}
                    onChange={(e) => setDraft((prev) => ({ ...prev, pauseOnHover: e.target.checked }))}
                  />
                  {hi ? 'होवर पर रुकें' : 'Pause hover'}
                </label>
              </div>
            </div>

            {draft.autoPlay && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-stone-600">
                  <span>{hi ? 'स्लाइड बदलने का समय' : 'Auto-Play Speed'}</span>
                  <span className="font-mono text-emerald-900 font-bold">
                    {draft.autoPlayIntervalSec} {hi ? 'सेकंड' : 'sec'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={2}
                    max={12}
                    step={1}
                    value={draft.autoPlayIntervalSec}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        autoPlayIntervalSec: Number(e.target.value),
                      }))
                    }
                    className="flex-1 accent-emerald-800"
                  />
                  {[3, 4, 6].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setDraft((prev) => ({ ...prev, autoPlayIntervalSec: sec }))}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                        draft.autoPlayIntervalSec === sec
                          ? 'bg-emerald-900 text-white border-emerald-900'
                          : 'bg-stone-50 text-stone-700 border-stone-200'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Separate Desktop & Mobile Visible Counts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl border border-stone-200 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-stone-900">
                <Monitor className="w-3.5 h-3.5 text-emerald-800" />
                {hi ? 'डेस्कटॉप पर कितने बैनर दिखें' : 'Desktop Visible Banners'}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, desktopVisibleCount: cnt }))}
                    className={`py-1.5 rounded-lg text-xs font-bold border ${
                      draft.desktopVisibleCount === cnt
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-stone-200 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-stone-900">
                <Smartphone className="w-3.5 h-3.5 text-emerald-800" />
                {hi ? 'मोबाइल पर कितने बैनर दिखें' : 'Mobile Visible Banners'}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[1, 2].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, mobileVisibleCount: cnt }))}
                    className={`py-1.5 rounded-lg text-xs font-bold border ${
                      draft.mobileVisibleCount === cnt
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {cnt} {hi ? (cnt === 1 ? 'बैनर' : 'बैनर') : cnt === 1 ? 'Banner' : 'Banners'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Automatic Size Resize & Image Fit */}
          <div className="p-3.5 rounded-xl border border-stone-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.autoResize}
                  onChange={(e) => setDraft((prev) => ({ ...prev, autoResize: e.target.checked }))}
                  className="w-4 h-4 accent-emerald-800"
                />
                {hi ? 'ऑटोमैटिक साइज़ री-साइज़ (स्क्रीन अनुसार)' : 'Automatic Responsive Resize'}
              </label>
              <div className="inline-flex rounded-lg border border-stone-200 overflow-hidden text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, imageFit: 'contain' }))}
                  className={`px-2.5 py-1 ${
                    draft.imageFit === 'contain' ? 'bg-stone-900 text-white' : 'bg-white text-stone-600'
                  }`}
                >
                  {hi ? 'पूरी इमेज (Fit)' : 'Fit'}
                </button>
                <button
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, imageFit: 'cover' }))}
                  className={`px-2.5 py-1 ${
                    draft.imageFit === 'cover' ? 'bg-stone-900 text-white' : 'bg-white text-stone-600'
                  }`}
                >
                  {hi ? 'पूरा भरें (Cover)' : 'Cover'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {GREETING_SLIDER_SIZE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, sizePreset: preset.id }))}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border ${
                    draft.sizePreset === preset.id
                      ? 'bg-emerald-900 text-white border-emerald-900'
                      : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  {hi ? preset.labelHi : preset.labelEn}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Drag & Drop Storefront Placement Map */}
        <div className="lg:col-span-6 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-stone-900">
              {hi
                ? 'वेबसाइट डैशबोर्ड पोज़ीशन (ड्रैग & ड्रॉप या क्लिक करें)'
                : 'Storefront Placement (Drag & Drop or Click)'}
            </p>
            <span className="text-[10px] text-stone-500 font-medium">
              {hi ? 'हरा बॉक्स खींचकर कहीं भी छोड़ें' : 'Drag green block to move'}
            </span>
          </div>

          <div className="p-3 rounded-2xl border border-stone-200 bg-stone-50/70 space-y-1.5">
            {FIXED_PAGE_BANDS.map((band) => (
              <React.Fragment key={band.slotBefore}>
                {renderDropZone(band.slotBefore)}
                <div className="px-3 py-1.5 rounded-lg bg-white border border-stone-200 text-[11px] font-semibold text-stone-500 text-center">
                  {hi ? band.labelHi : band.labelEn}
                </div>
                {band.slotAfter && renderDropZone(band.slotAfter)}
              </React.Fragment>
            ))}
          </div>

          {/* Drag & Drop Slide Order */}
          {orderedActiveCards.length > 1 && (
            <div className="pt-2 space-y-1.5">
              <p className="text-[11px] font-bold text-stone-700">
                {hi ? 'बैनर स्लाइड क्रम (ड्रैग & ड्रॉप से बदलें):' : 'Slide Order (Drag & Drop):'}
              </p>
              <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                {orderedActiveCards.map((c, idx) => (
                  <div
                    key={c.id}
                    draggable
                    onDragStart={() => setDragCardId(c.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (!dragCardId || dragCardId === c.id) return;
                      const fromIdx = orderedActiveCards.findIndex((x) => x.id === dragCardId);
                      if (fromIdx >= 0) moveCardOrder(fromIdx, idx);
                      setDragCardId(null);
                    }}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-xs cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <GripVertical className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                      <span className="font-mono text-[10px] font-bold text-emerald-800 shrink-0">
                        #{idx + 1}
                      </span>
                      <span className="truncate font-medium text-stone-800">{c.title}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveCardOrder(idx, idx - 1)}
                        className="p-0.5 rounded border border-stone-200 text-stone-600 disabled:opacity-30"
                        aria-label="Move up"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === orderedActiveCards.length - 1}
                        onClick={() => moveCardOrder(idx, idx + 1)}
                        className="p-0.5 rounded border border-stone-200 text-stone-600 disabled:opacity-30"
                        aria-label="Move down"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Live Interactive Desktop & Mobile Preview */}
      <div className="pt-4 border-t border-stone-100 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-stone-900">
            {hi ? 'लाइव डेस्कटॉप और मोबाइल प्रीव्यू' : 'Live Desktop & Mobile Preview'}
          </p>
          <div className="inline-flex rounded-lg border border-stone-200 p-0.5 bg-stone-50 text-[11px] font-bold">
            {([
              { id: 'both', hi: 'दोनों साथ', en: 'Side-by-Side' },
              { id: 'desktop', hi: 'डेस्कटॉप', en: 'Desktop' },
              { id: 'mobile', hi: 'मोबाइल', en: 'Mobile' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPreviewDevice(tab.id)}
                className={`px-2.5 py-1 rounded-md ${
                  previewDevice === tab.id ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                }`}
              >
                {hi ? tab.hi : tab.en}
              </button>
            ))}
          </div>
        </div>

        <div
          className={`grid gap-4 items-start ${
            previewDevice === 'both' ? 'grid-cols-1 xl:grid-cols-12' : 'grid-cols-1'
          }`}
        >
          {(previewDevice === 'both' || previewDevice === 'desktop') && (
            <div className={previewDevice === 'both' ? 'xl:col-span-8' : ''}>
              <div className="rounded-xl border border-stone-300 bg-stone-100 overflow-hidden shadow-xs">
                <div className="px-3 py-1.5 bg-stone-200/80 border-b border-stone-300 flex items-center justify-between text-[10px] font-bold text-stone-600">
                  <span className="inline-flex items-center gap-1.5">
                    <Monitor className="w-3.5 h-3.5" />
                    {hi
                      ? `डेस्कटॉप प्रीव्यू (${draft.desktopVisibleCount} बैनर एक साथ)`
                      : `Desktop Preview (${draft.desktopVisibleCount} visible)`}
                  </span>
                  <span className="font-mono text-emerald-900">
                    {draft.autoPlay ? `AUTO ${draft.autoPlayIntervalSec}s` : 'MANUAL'}
                  </span>
                </div>
                <div className="bg-[#F9F9F8] p-2">
                  <StorefrontGreetingBannerStrip
                    cards={sampleCardsForPreview}
                    settings={settings}
                    sliderConfigOverride={draft}
                    forcePreviewViewport="desktop"
                    previewMode
                  />
                </div>
              </div>
            </div>
          )}

          {(previewDevice === 'both' || previewDevice === 'mobile') && (
            <div className={previewDevice === 'both' ? 'xl:col-span-4 flex justify-center' : 'flex justify-center'}>
              <div className="w-full max-w-[320px] rounded-[24px] border-4 border-stone-800 bg-stone-100 overflow-hidden shadow-md">
                <div className="px-3 py-1.5 bg-stone-800 text-white flex items-center justify-between text-[10px] font-bold">
                  <span className="inline-flex items-center gap-1">
                    <Smartphone className="w-3 h-3" />
                    {hi
                      ? `मोबाइल (${draft.mobileVisibleCount} बैनर)`
                      : `Mobile (${draft.mobileVisibleCount} visible)`}
                  </span>
                  <span className="opacity-80">{draft.sizePreset.toUpperCase()}</span>
                </div>
                <div className="bg-[#F9F9F8] p-1.5">
                  <StorefrontGreetingBannerStrip
                    cards={sampleCardsForPreview}
                    settings={settings}
                    sliderConfigOverride={draft}
                    forcePreviewViewport="mobile"
                    previewMode
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
