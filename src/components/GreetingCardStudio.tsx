import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Link2,
  MessageCircle,
  Pencil,
  Plus,
  Power,
  Sparkles,
  Store,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  Coupon,
  GreetingCardItem,
  GreetingCardKind,
  GreetingCardPlacement,
  GreetingCardTheme,
  GreetingCardTone,
  GreetingSliderConfig,
  Product,
  PublicStoreSettings,
  ServiceOffering,
  StoreStatusMode,
} from '../types/commerce';
import { GreetingSliderSettingsCard } from './GreetingSliderSettingsCard';
import { buildWhatsAppLink } from '../utils/commerceHelpers';
import { useAppLang } from '../utils/i18n';
import {
  autoGenerateGreetingCard,
  autoGenerateGreetingPack,
  buildGreetingShareUrl,
  downloadGreetingCardPng,
  getGreetingKindMeta,
  GREETING_KINDS,
  GREETING_THEMES,
  resolveGreetingTargetUrl,
  sanitizeGreetingCardPayload,
  shareGreetingOnWhatsApp,
} from '../utils/greetingCards';

interface GreetingCardStudioProps {
  cards: GreetingCardItem[];
  settings: PublicStoreSettings;
  products: Product[];
  services: ServiceOffering[];
  coupons: Coupon[];
  onSaveCard: (card: GreetingCardItem) => Promise<void>;
  onToggleCardEnabled: (card: GreetingCardItem, nextEnabled: boolean) => Promise<void>;
  onDeleteCard: (cardId: string) => Promise<void>;
  onGeneratePack: (items: GreetingCardItem[]) => Promise<void>;
  onSaveSliderConfig?: (next: GreetingSliderConfig) => Promise<void>;
}

const THEME_ORDER: GreetingCardTheme[] = [
  'emerald',
  'amber',
  'rose',
  'royal',
  'midnight',
  'festival',
];

const TONE_OPTIONS: { id: GreetingCardTone; label: string; labelHi: string }[] = [
  { id: 'friendly', label: 'Friendly', labelHi: 'फ्रेंडली' },
  { id: 'festive', label: 'Festive', labelHi: 'त्योहारी' },
  { id: 'urgent', label: 'Urgent', labelHi: 'अर्जेंट / सेल' },
  { id: 'premium', label: 'Premium', labelHi: 'प्रीमियम' },
];

export const GreetingCardStudio: React.FC<GreetingCardStudioProps> = ({
  cards,
  settings,
  products,
  services,
  coupons,
  onSaveCard,
  onToggleCardEnabled,
  onDeleteCard,
  onGeneratePack,
  onSaveSliderConfig,
}) => {
  const [appLang] = useAppLang();
  const hi = appLang === 'hi';

  const [filterKind, setFilterKind] = useState<'all' | GreetingCardKind>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'card' | 'banner' | 'message'>('card');
  const [variantSeed, setVariantSeed] = useState(0);
  const [saving, setSaving] = useState(false);
  const [packBusy, setPackBusy] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [sharingKey, setSharingKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  // Draft editor state
  const [kind, setKind] = useState<GreetingCardKind>('offer');
  const [cardLang, setCardLang] = useState<'en' | 'hi'>(appLang);
  const [tone, setTone] = useState<GreetingCardTone>('friendly');
  const [theme, setTheme] = useState<GreetingCardTheme>('festival');
  const [placement, setPlacement] = useState<GreetingCardPlacement>('top_strip');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [badgeText, setBadgeText] = useState('');
  const [highlightText, setHighlightText] = useState('');
  const [messageText, setMessageText] = useState('');
  const [ctaText, setCtaText] = useState('Shop Now');
  const [ctaUrl, setCtaUrl] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [refId, setRefId] = useState('');
  const [refName, setRefName] = useState('');
  const [storeStatus, setStoreStatus] = useState<StoreStatusMode>('open');
  const [storeHoursText, setStoreHoursText] = useState('9:00 AM – 9:00 PM');
  const [enabled, setEnabled] = useState(true);
  const [showOnStorefront, setShowOnStorefront] = useState(true);

  const showToast = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? '' : prev));
    }, 3200);
  };

  const applyGeneratedDraft = (draft: Omit<GreetingCardItem, 'id' | 'createdAtIso' | 'updatedAtIso'>) => {
    setKind(draft.kind);
    setTitle(draft.title);
    setSubtitle(draft.subtitle);
    setBadgeText(draft.badgeText);
    setHighlightText(draft.highlightText);
    setMessageText(draft.messageText);
    setCtaText(draft.ctaText);
    setCtaUrl(draft.ctaUrl || '');
    setImageUrl(draft.imageUrl || '');
    setCouponCode(draft.couponCode || '');
    setRefId(draft.refId || '');
    setRefName(draft.refName || '');
    if (draft.storeStatus) setStoreStatus(draft.storeStatus);
    if (draft.storeHoursText) setStoreHoursText(draft.storeHoursText);
    setTheme(draft.theme);
    setTone(draft.tone);
    setCardLang(draft.language);
    setPlacement(draft.placement);
    setEnabled(draft.enabled);
    setShowOnStorefront(draft.showOnStorefront);
  };

  const handleAutoGenerateCurrent = (
    override?: Partial<{
      kind: GreetingCardKind;
      storeStatus: StoreStatusMode;
      productId: string;
      serviceId: string;
      couponId: string;
      language: 'en' | 'hi';
      tone: GreetingCardTone;
    }>,
  ) => {
    const nextSeed = variantSeed + 1;
    setVariantSeed(nextSeed);
    const targetKind = override?.kind ?? kind;
    const generated = autoGenerateGreetingCard({
      kind: targetKind,
      language: override?.language ?? cardLang,
      tone: override?.tone ?? tone,
      settings,
      products,
      services,
      coupons,
      productId: targetKind === 'product' ? override?.productId ?? refId : undefined,
      serviceId: targetKind === 'service' ? override?.serviceId ?? refId : undefined,
      couponId: targetKind === 'coupon' ? override?.couponId ?? refId : undefined,
      storeStatus: targetKind === 'store_status' ? override?.storeStatus ?? storeStatus : undefined,
      storeHoursText: targetKind === 'store_status' ? storeHoursText : undefined,
      variantIndex: nextSeed,
    });
    applyGeneratedDraft(generated);
    showToast(hi ? 'नया कार्ड, बैनर और मैसेज ऑटो-जनरेट हो गया!' : 'Auto-generated fresh card, banner & message!');
  };

  const handleStartEdit = (card: GreetingCardItem) => {
    setEditingId(card.id);
    setKind(card.kind);
    setTitle(card.title);
    setSubtitle(card.subtitle);
    setBadgeText(card.badgeText);
    setHighlightText(card.highlightText);
    setMessageText(card.messageText);
    setCtaText(card.ctaText);
    setCtaUrl(card.ctaUrl || '');
    setImageUrl(card.imageUrl || '');
    setCouponCode(card.couponCode || '');
    setRefId(card.refId || '');
    setRefName(card.refName || '');
    setStoreStatus(card.storeStatus || 'open');
    setStoreHoursText(card.storeHoursText || '9:00 AM – 9:00 PM');
    setTheme(card.theme);
    setTone(card.tone);
    setCardLang(card.language);
    setPlacement(card.placement);
    setEnabled(card.enabled);
    setShowOnStorefront(card.showOnStorefront);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetForm = () => {
    setEditingId(null);
    setTitle('');
    setSubtitle('');
    setBadgeText('');
    setHighlightText('');
    setMessageText('');
    setCtaUrl('');
    setImageUrl('');
    setCouponCode('');
    setRefId('');
    setRefName('');
    setEnabled(true);
    setShowOnStorefront(true);
  };

  const draftPreviewCard: GreetingCardItem = useMemo(() => {
    const nowIso = new Date().toISOString();
    return sanitizeGreetingCardPayload({
      id: editingId || 'preview_draft',
      kind,
      title: title || (hi ? 'आपका हेडलाइन यहाँ दिखेगा' : 'Your Headline Preview'),
      subtitle: subtitle || (hi ? 'कार्ड व बैनर का विवरण यहाँ लिखें या Auto-Generate दबाएँ।' : 'Write a short subtitle or click Auto-Generate.'),
      badgeText: badgeText || getGreetingKindMeta(kind)[hi ? 'shortLabelHi' : 'shortLabel'],
      highlightText,
      messageText: messageText || (hi ? 'WhatsApp व शेयर मैसेज यहाँ तैयार होगा।' : 'Your shareable WhatsApp message appears here.'),
      ctaText: ctaText || (hi ? 'अभी देखें' : 'Shop Now'),
      ctaUrl,
      imageUrl,
      couponCode,
      refId,
      refName,
      storeStatus: kind === 'store_status' ? storeStatus : undefined,
      storeHoursText: kind === 'store_status' ? storeHoursText : undefined,
      theme,
      tone,
      language: cardLang,
      placement,
      enabled,
      showOnStorefront,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
  }, [
    editingId,
    kind,
    title,
    subtitle,
    badgeText,
    highlightText,
    messageText,
    ctaText,
    ctaUrl,
    imageUrl,
    couponCode,
    refId,
    refName,
    storeStatus,
    storeHoursText,
    theme,
    tone,
    cardLang,
    placement,
    enabled,
    showOnStorefront,
    hi,
  ]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      handleAutoGenerateCurrent();
      return;
    }
    setSaving(true);
    try {
      const existing = editingId ? cards.find((c) => c.id === editingId) : undefined;
      const nowIso = new Date().toISOString();
      const id = editingId || `grt_${kind}_${Date.now().toString(36)}`;
      const payload = sanitizeGreetingCardPayload({
        id,
        kind,
        title,
        subtitle,
        badgeText,
        highlightText,
        messageText,
        ctaText,
        ctaUrl,
        imageUrl,
        couponCode,
        refId,
        refName,
        storeStatus: kind === 'store_status' ? storeStatus : undefined,
        storeHoursText: kind === 'store_status' ? storeHoursText : undefined,
        theme,
        tone,
        language: cardLang,
        placement,
        enabled,
        showOnStorefront,
        createdAtIso: existing?.createdAtIso || nowIso,
        updatedAtIso: nowIso,
      });
      await onSaveCard(payload);
      showToast(
        editingId
          ? hi ? 'ग्रीटिंग कार्ड अपडेट हो गया!' : 'Greeting card updated!'
          : hi ? 'नया ग्रीटिंग कार्ड सेव व लाइव हो गया!' : 'Greeting card saved!',
      );
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateFullPack = async () => {
    setPackBusy(true);
    try {
      const pack = autoGenerateGreetingPack({
        language: cardLang,
        tone,
        settings,
        products,
        services,
        coupons,
      });
      await onGeneratePack(pack);
      showToast(
        hi
          ? `${pack.length} ग्रीटिंग कार्ड/बैनर (Product, Service, Offer, Coupon, Flash Sale, Store Open/Closed) ऑटो-जनरेट हो गए!`
          : `Generated ${pack.length} ready cards across all 7 categories!`,
      );
    } finally {
      setPackBusy(false);
    }
  };

  const handleCopyMessage = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownload = async (card: GreetingCardItem, format: 'card' | 'banner') => {
    const key = `${card.id}_${format}`;
    setDownloadingKey(key);
    try {
      await downloadGreetingCardPng(card, settings, format);
      showToast(
        hi
          ? format === 'banner'
            ? 'बैनर PNG सफलतापूर्वक डाउनलोड हो गया।'
            : 'ग्रीटिंग कार्ड PNG सफलतापूर्वक डाउनलोड हो गया।'
          : format === 'banner'
            ? 'Banner PNG downloaded successfully.'
            : 'Greeting card PNG downloaded successfully.',
      );
    } catch (err) {
      console.error('Greeting PNG download failed:', err);
      showToast(
        hi
          ? 'इमेज डाउनलोड करने में दिक्कत आई। कृपया दोबारा कोशिश करें।'
          : 'Failed to export PNG image. Please try again.',
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleShareWhatsApp = async (
    card: GreetingCardItem,
    format: 'card' | 'banner' = 'card',
  ) => {
    const key = `${card.id}_${format}`;
    setSharingKey(key);
    try {
      const result = await shareGreetingOnWhatsApp(card, settings, { format });
      if (result.outcome === 'shared_native') {
        showToast(
          hi
            ? 'इमेज और क्लिक-करने योग्य लिंक एक साथ शेयर हो गया!'
            : 'Shared image + clickable redirect link!',
        );
      } else if (result.outcome === 'copied_and_opened') {
        showToast(
          hi
            ? 'इमेज कॉपी + डाउनलोड हो गई है! WhatsApp में Paste (Ctrl+V) करें — लिंक पर क्लिक करते ही प्रोडक्ट / वेबसाइट खुलेगी।'
            : 'Image copied & downloaded! Press Paste (Ctrl+V) in WhatsApp — link opens the product/store.',
        );
      } else if (result.outcome === 'downloaded_and_opened') {
        showToast(
          hi
            ? 'सही PNG इमेज डाउनलोड हो गई है और WhatsApp खुल गया है। अटैच बटन से इमेज जोड़कर भेजें — लिंक से सीधे प्रोडक्ट खुलेगा।'
            : 'PNG downloaded & WhatsApp opened. Attach the downloaded image — the link opens the product/store.',
        );
      }
    } catch (err) {
      console.error('WhatsApp greeting share failed:', err);
      showToast(
        hi
          ? 'WhatsApp शेयर तैयार करने में दिक्कत आई।'
          : 'Could not prepare WhatsApp image share.',
      );
    } finally {
      setSharingKey(null);
    }
  };

  const filteredCards = useMemo(() => {
    const list = [...cards].sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''));
    return filterKind === 'all' ? list : list.filter((c) => c.kind === filterKind);
  }, [cards, filterKind]);

  const activeCount = cards.filter((c) => c.enabled).length;
  const openCard = cards.find((c) => c.kind === 'store_status' && c.enabled);
  const draftTheme = GREETING_THEMES[draftPreviewCard.theme] || GREETING_THEMES.emerald;

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-emerald-950 text-amber-300 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900">
                {hi
                  ? 'डिजिटल ग्रीटिंग कार्ड, बैनर और मैसेज स्टूडियो'
                  : 'Digital Greeting Card, Banner & Message Studio'}
              </h2>
              <p className="text-xs text-stone-500">
                {hi
                  ? 'Product, Service, ऑफर, कूपन कोड, फ्लैश सेल, स्टोर प्रोडक्ट्स और स्टोर चालू/बंद के कार्ड, बैनर व WhatsApp मैसेज बनाएँ, एडिट, चालू/बंद, डिलीट व ऑटो-जनरेट करें।'
                  : 'Create, edit, toggle ON/OFF, delete, download PNG, and auto-generate cards, live banners & WhatsApp messages for Products, Services, Offers, Coupons, Flash Sales, Store Catalog & Store Open/Closed.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-medium">
            <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 tabular-nums">
              {activeCount}/{cards.length} {hi ? 'चालू (ON)' : 'Active (ON)'}
            </span>
            {openCard && (
              <span
                className={`px-2 py-0.5 rounded border font-semibold ${
                  openCard.storeStatus === 'closed'
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}
              >
                {openCard.storeStatus === 'closed'
                  ? hi ? 'स्टोर स्टेटस: बंद (CLOSED)' : 'Live Status: CLOSED'
                  : hi ? 'स्टोर स्टेटस: चालू (OPEN)' : 'Live Status: OPEN'}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={packBusy}
            onClick={handleGenerateFullPack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 text-stone-950 text-xs font-bold hover:bg-amber-400 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Wand2 className="w-3.5 h-3.5" />
            {packBusy
              ? hi ? 'बन रहा है...' : 'Generating...'
              : hi ? 'ऑटो-जनरेट पूरा पैक (8 कार्ड)' : 'Auto-Generate Full Pack (8)'}
          </button>
          <button
            type="button"
            onClick={() => handleAutoGenerateCurrent({ kind: 'store_status', storeStatus: 'open' })}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-semibold hover:bg-emerald-100 whitespace-nowrap"
          >
            <Store className="w-3.5 h-3.5" />
            {hi ? 'स्टोर चालू कार्ड' : 'Store Open Card'}
          </button>
          <button
            type="button"
            onClick={() => handleAutoGenerateCurrent({ kind: 'store_status', storeStatus: 'closed' })}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-300 bg-rose-50 text-rose-900 text-xs font-semibold hover:bg-rose-100 whitespace-nowrap"
          >
            <Store className="w-3.5 h-3.5" />
            {hi ? 'स्टोर बंद कार्ड' : 'Store Closed Card'}
          </button>
        </div>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-300" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice('')} className="text-emerald-200 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Auto-Play Slider, Drag & Drop Storefront Placement, Responsive Counts & Preview */}
      {onSaveSliderConfig && (
        <GreetingSliderSettingsCard
          cards={cards}
          settings={settings}
          hi={hi}
          onSaveConfig={onSaveSliderConfig}
        />
      )}

      {/* Editor + Live Preview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-100">
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
              {editingId ? <Pencil className="w-4 h-4 text-amber-700" /> : <Plus className="w-4 h-4 text-emerald-800" />}
              {editingId
                ? hi ? 'ग्रीटिंग कार्ड / बैनर एडिट करें' : 'Edit Greeting Card / Banner'
                : hi ? 'नया ग्रीटिंग कार्ड / बैनर / मैसेज बनाएँ' : 'Create Greeting Card / Banner / Message'}
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleAutoGenerateCurrent()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-950 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                {hi ? 'ऑटो-जनरेट करें' : 'Auto-Generate'}
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={handleResetForm}
                  className="px-2.5 py-1.5 rounded-lg border border-stone-300 text-xs font-medium text-stone-700 hover:bg-stone-50"
                >
                  {hi ? 'रद्द करें' : 'Cancel'}
                </button>
              )}
            </div>
          </div>

          {/* 7 Category Buttons */}
          <div>
            <label className="block text-[11px] font-semibold text-stone-600 mb-1.5">
              {hi ? 'कार्ड का प्रकार चुनें' : 'Select Card / Banner Type'}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {GREETING_KINDS.map((k) => {
                const active = kind === k.id;
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => {
                      setKind(k.id);
                      setTheme(k.defaultTheme);
                      setPlacement(k.defaultPlacement);
                      if (!editingId) {
                        handleAutoGenerateCurrent({ kind: k.id });
                      }
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {hi ? k.shortLabelHi : k.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Smart Reference Picker + Language + Tone */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'भाषा (कार्ड/मैसेज)' : 'Card Language'}
              </label>
              <select
                value={cardLang}
                onChange={(e) => {
                  const next = e.target.value === 'hi' ? 'hi' : 'en';
                  setCardLang(next);
                  if (!editingId && !title.trim()) {
                    handleAutoGenerateCurrent({ language: next });
                  }
                }}
                className="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              >
                <option value="en">English</option>
                <option value="hi">हिन्दी (Hindi)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'स्टाइल / टोन' : 'Message Tone'}
              </label>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value as GreetingCardTone)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              >
                {TONE_OPTIONS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {hi ? t.labelHi : t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'बैनर कहाँ दिखे' : 'Storefront Placement'}
              </label>
              <select
                value={placement}
                onChange={(e) => setPlacement(e.target.value as GreetingCardPlacement)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              >
                <option value="top_strip">{hi ? 'ऊपर पतली पट्टी (Top Strip)' : 'Top Slim Banner Strip'}</option>
                <option value="hero_card">{hi ? 'होमपेज कार्ड (Card Grid)' : 'Homepage Greeting Card'}</option>
              </select>
            </div>
          </div>

          {/* Conditional Entity Linkers */}
          {kind === 'product' && products.length > 0 && (
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'अपना प्रोडक्ट चुनें (प्राइस, MRP व इमेज ऑटो-फिल)' : 'Pick Store Product (auto-fills price, MRP & image)'}
              </label>
              <select
                value={refId}
                onChange={(e) => {
                  const id = e.target.value;
                  setRefId(id);
                  if (id) handleAutoGenerateCurrent({ kind: 'product', productId: id });
                }}
                className="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              >
                <option value="">{hi ? '-- प्रोडक्ट चुनें --' : '-- Choose Product --'}</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (₹{p.price})
                  </option>
                ))}
              </select>
            </div>
          )}

          {kind === 'service' && services.length > 0 && (
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'अपनी सर्विस चुनें' : 'Pick Store Service'}
              </label>
              <select
                value={refId}
                onChange={(e) => {
                  const id = e.target.value;
                  setRefId(id);
                  if (id) handleAutoGenerateCurrent({ kind: 'service', serviceId: id });
                }}
                className="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              >
                <option value="">{hi ? '-- सर्विस चुनें --' : '-- Choose Service --'}</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (₹{s.price})
                  </option>
                ))}
              </select>
            </div>
          )}

          {kind === 'coupon' && coupons.length > 0 && (
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'कूपन कोड चुनें' : 'Pick Coupon Code'}
              </label>
              <select
                value={refId}
                onChange={(e) => {
                  const id = e.target.value;
                  setRefId(id);
                  if (id) handleAutoGenerateCurrent({ kind: 'coupon', couponId: id });
                }}
                className="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg"
              >
                <option value="">{hi ? '-- कूपन चुनें --' : '-- Choose Coupon --'}</option>
                {coupons.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {kind === 'store_status' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-stone-50 border border-stone-200 rounded-lg p-3">
              <div>
                <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                  {hi ? 'स्टोर की स्थिति (चालू / बंद)' : 'Store Status'}
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setStoreStatus('open');
                      handleAutoGenerateCurrent({ kind: 'store_status', storeStatus: 'open' });
                    }}
                    className={`py-2 rounded-lg text-xs font-bold border transition-colors ${
                      storeStatus === 'open'
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-white text-emerald-900 border-emerald-300'
                    }`}
                  >
                    {hi ? '🟢 चालू (OPEN)' : '🟢 OPEN'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStoreStatus('closed');
                      handleAutoGenerateCurrent({ kind: 'store_status', storeStatus: 'closed' });
                    }}
                    className={`py-2 rounded-lg text-xs font-bold border transition-colors ${
                      storeStatus === 'closed'
                        ? 'bg-rose-800 text-white border-rose-800'
                        : 'bg-white text-rose-800 border-rose-300'
                    }`}
                  >
                    {hi ? '🔴 बंद (CLOSED)' : '🔴 CLOSED'}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                  {hi ? 'समय / पुनः खुलने का समय' : 'Store Hours / Reopen Time'}
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={storeHoursText}
                  onChange={(e) => setStoreHoursText(e.target.value)}
                  placeholder="9:00 AM – 9:00 PM"
                  className="w-full px-2.5 py-2 text-xs bg-white border border-stone-300 rounded-lg"
                />
              </div>
            </div>
          )}

          {/* Core Text Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'हेडलाइन (Title) *' : 'Headline (Title) *'}
              </label>
              <input
                type="text"
                maxLength={100}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={hi ? 'उदा: दिवाली स्पेशल 25% छूट' : 'e.g. Festive Mega Offer — Flat 25% Off'}
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'छोटा विवरण (Subtitle)' : 'Subtitle'}
              </label>
              <input
                type="text"
                maxLength={180}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder={hi ? 'ऑफर या कार्ड की मुख्य जानकारी' : 'Short description shown on banner and card'}
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'बैज टेक्स्ट (Badge)' : 'Badge Label'}
              </label>
              <input
                type="text"
                maxLength={36}
                value={badgeText}
                onChange={(e) => setBadgeText(e.target.value)}
                placeholder={hi ? 'HOT DEAL / STORE OPEN' : 'HOT DEAL / STORE OPEN'}
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'हाइलाइट (कीमत / छूट / समय)' : 'Highlight (Price / Discount / Hours)'}
              </label>
              <input
                type="text"
                maxLength={60}
                value={highlightText}
                onChange={(e) => setHighlightText(e.target.value)}
                placeholder={hi ? 'उदा: ₹999 · 20% OFF' : 'e.g. ₹999 · 20% OFF'}
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'कूपन कोड (वैकल्पिक)' : 'Coupon Code (optional)'}
              </label>
              <input
                type="text"
                maxLength={30}
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="SAVE15"
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'बटन टेक्स्ट (CTA)' : 'Button Label (CTA)'}
              </label>
              <input
                type="text"
                maxLength={36}
                value={ctaText}
                onChange={(e) => setCtaText(e.target.value)}
                placeholder={hi ? 'अभी खरीदें' : 'Shop Now'}
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'इमेज लिंक (वैकल्पिक)' : 'Image URL (optional)'}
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
                {hi ? 'कस्टम लिंक URL (वैकल्पिक)' : 'Custom Link URL (optional)'}
              </label>
              <input
                type="url"
                maxLength={500}
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                {hi ? 'WhatsApp / शेयर मैसेज' : 'Shareable WhatsApp / Broadcast Message'}
              </label>
              <textarea
                rows={4}
                maxLength={600}
                value={messageText}
                onChange={(e) => setMessageText(e.target.value)}
                placeholder={hi ? 'यहाँ ग्रीटिंग मैसेज लिखें या Auto-Generate बटन दबाएँ...' : 'Write your promotional greeting message or click Auto-Generate...'}
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
              />
            </div>
          </div>

          {/* Theme Swatches */}
          <div>
            <label className="block text-[11px] font-medium text-stone-600 mb-1.5">
              {hi ? 'कलर थीम चुनें' : 'Card & Banner Theme'}
            </label>
            <div className="flex flex-wrap gap-2">
              {THEME_ORDER.map((tId) => {
                const spec = GREETING_THEMES[tId];
                const active = theme === tId;
                return (
                  <button
                    key={tId}
                    type="button"
                    onClick={() => setTheme(tId)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      active ? 'border-stone-900 bg-stone-100 font-bold' : 'border-stone-200 bg-white hover:bg-stone-50'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-white shadow-sm shrink-0"
                      style={{ backgroundColor: spec.swatchHex }}
                    />
                    {hi ? spec.labelHi : spec.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Switches + Submit */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-stone-100">
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-stone-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                />
                {hi ? 'चालू (Active ON)' : 'Enabled (ON)'}
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showOnStorefront}
                  onChange={(e) => setShowOnStorefront(e.target.checked)}
                />
                {hi ? 'स्टोरफ्रंट बैनर पर दिखाएँ' : 'Show on Storefront'}
              </label>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-900 text-white text-xs font-bold hover:bg-emerald-950 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              {saving
                ? hi ? 'सेव हो रहा है...' : 'Saving...'
                : editingId
                  ? hi ? 'अपडेट सेव करें' : 'Save Changes'
                  : hi ? 'कार्ड व बैनर सेव करें' : 'Save Card & Banner'}
            </button>
          </div>
        </form>

        {/* Live Preview Panel */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4 lg:sticky lg:top-20">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-stone-900">
              {hi ? 'लाइव प्रीव्यू' : 'Live Preview'}
            </h3>
            <div className="inline-flex rounded-lg border border-stone-200 p-0.5 bg-stone-50 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setPreviewMode('card')}
                className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 ${
                  previewMode === 'card' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
                }`}
              >
                <ImageIcon className="w-3 h-3" />
                {hi ? 'कार्ड' : 'Card'}
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('banner')}
                className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 ${
                  previewMode === 'banner' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
                }`}
              >
                <Layers className="w-3 h-3" />
                {hi ? 'बैनर' : 'Banner'}
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('message')}
                className={`px-2.5 py-1 rounded-md inline-flex items-center gap-1 ${
                  previewMode === 'message' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
                }`}
              >
                <MessageCircle className="w-3 h-3" />
                {hi ? 'मैसेज' : 'Message'}
              </button>
            </div>
          </div>

          {previewMode === 'card' && (
            <div className={`relative overflow-hidden rounded-2xl bg-gradient-to-br ${draftTheme.gradientClass} text-white p-6 aspect-square flex flex-col justify-between shadow-lg`}>
              <div className="flex items-start justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-widest opacity-85">
                  {settings.storeName}
                </span>
                {draftPreviewCard.badgeText && (
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${draftTheme.badgeClass}`}>
                    {draftPreviewCard.badgeText}
                  </span>
                )}
              </div>

              {draftPreviewCard.imageUrl && (() => {
                const draftTarget = resolveGreetingTargetUrl(draftPreviewCard, settings);
                const imgEl = (
                  <img
                    src={draftPreviewCard.imageUrl}
                    alt={draftPreviewCard.title}
                    className="h-32 w-32 sm:h-36 sm:w-36 rounded-2xl object-contain bg-white/95 p-2 shadow-md transition-transform group-hover:scale-105"
                  />
                );
                return (
                  <div className="my-2 flex justify-center">
                    {draftTarget ? (
                      <a
                        href={draftTarget}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={hi ? 'क्लिक करके प्रोडक्ट / वेबसाइट खोलें' : 'Click to open product / website'}
                        className="group relative inline-block"
                      >
                        {imgEl}
                        <span className="mt-1 inline-flex items-center justify-center gap-1 w-full text-[10px] font-semibold opacity-85 group-hover:opacity-100">
                          <ExternalLink className="w-2.5 h-2.5" />
                          {hi ? 'क्लिक पर रीडायरेक्ट' : 'Redirects on click'}
                        </span>
                      </a>
                    ) : (
                      imgEl
                    )}
                  </div>
                );
              })()}

              <div className="space-y-2">
                <h4 className="text-xl sm:text-2xl font-extrabold leading-tight">
                  {draftPreviewCard.title}
                </h4>
                {draftPreviewCard.subtitle && (
                  <p className={`text-xs sm:text-sm leading-snug ${draftTheme.accentTextClass}`}>
                    {draftPreviewCard.subtitle}
                  </p>
                )}
                {(draftPreviewCard.highlightText || draftPreviewCard.couponCode) && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/15 border border-white/25 font-mono text-xs font-bold">
                    {draftPreviewCard.couponCode && <span>CODE: {draftPreviewCard.couponCode}</span>}
                    {draftPreviewCard.couponCode && draftPreviewCard.highlightText && !draftPreviewCard.highlightText.includes(draftPreviewCard.couponCode) && <span>·</span>}
                    {draftPreviewCard.highlightText && !draftPreviewCard.highlightText.includes(draftPreviewCard.couponCode || '__none__') && (
                      <span>{draftPreviewCard.highlightText}</span>
                    )}
                    {draftPreviewCard.couponCode && draftPreviewCard.highlightText.includes(draftPreviewCard.couponCode) && (
                      <span className="opacity-90">({draftPreviewCard.highlightText.replace(draftPreviewCard.couponCode, '').replace(/^[·\s-]+/, '')})</span>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-3 flex items-center justify-between gap-2 border-t border-white/15 text-[11px]">
                <span className="truncate opacity-85">
                  {settings.whatsappNumber || settings.storeCity || settings.customDomain}
                </span>
                <span className={`px-3 py-1 rounded-lg font-bold whitespace-nowrap ${draftTheme.buttonClass}`}>
                  {draftPreviewCard.ctaText}
                </span>
              </div>
            </div>
          )}

          {previewMode === 'banner' && (
            <div className={`rounded-xl p-4 sm:p-5 flex items-center justify-between gap-4 shadow-md ${draftTheme.bannerClass}`}>
              <div className="space-y-1.5 min-w-0">
                {draftPreviewCard.badgeText && (
                  <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${draftTheme.badgeClass}`}>
                    {draftPreviewCard.badgeText}
                  </span>
                )}
                <h4 className="text-base font-extrabold leading-snug">{draftPreviewCard.title}</h4>
                <p className={`text-xs ${draftTheme.accentTextClass}`}>{draftPreviewCard.subtitle}</p>
                {draftPreviewCard.couponCode && (
                  <span className="inline-block px-2 py-0.5 rounded bg-white/15 border border-white/30 font-mono text-[11px] font-bold">
                    {draftPreviewCard.couponCode}
                  </span>
                )}
              </div>
              <div className="shrink-0 flex flex-col items-end gap-2">
                {draftPreviewCard.imageUrl && (
                  <img
                    src={draftPreviewCard.imageUrl}
                    alt={draftPreviewCard.title}
                    className="w-16 h-16 rounded-lg object-contain bg-white/95 p-1"
                  />
                )}
                <span className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap ${draftTheme.buttonClass}`}>
                  {draftPreviewCard.ctaText}
                </span>
              </div>
            </div>
          )}

          {previewMode === 'message' && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                <MessageCircle className="w-4 h-4 text-emerald-700" />
                {hi ? 'WhatsApp / ब्रॉडकास्ट मैसेज प्रीव्यू' : 'WhatsApp / Broadcast Message Preview'}
              </div>
              <div className="bg-white rounded-lg border border-emerald-100 p-3 text-xs text-stone-800 whitespace-pre-wrap leading-relaxed shadow-sm">
                {draftPreviewCard.messageText}
              </div>
            </div>
          )}

          {/* Export & Share Actions */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleDownload(draftPreviewCard, 'card')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800"
            >
              <Download className="w-3.5 h-3.5" />
              {hi ? 'कार्ड PNG डाउनलोड' : 'Card PNG'}
            </button>
            <button
              type="button"
              onClick={() => handleDownload(draftPreviewCard, 'banner')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 text-stone-800 text-xs font-semibold hover:bg-stone-50"
            >
              <Download className="w-3.5 h-3.5" />
              {hi ? 'बैनर PNG डाउनलोड' : 'Banner PNG'}
            </button>
            <button
              type="button"
              onClick={() => handleCopyMessage('draft_msg', draftPreviewCard.messageText)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-900 text-xs font-semibold hover:bg-emerald-100"
            >
              {copiedKey === 'draft_msg' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === 'draft_msg'
                ? hi ? 'कॉपी हो गया' : 'Copied!'
                : hi ? 'मैसेज कॉपी करें' : 'Copy Message'}
            </button>
            <button
              type="button"
              onClick={() => handleCopyMessage('draft_link', buildGreetingShareUrl(draftPreviewCard, settings) || resolveGreetingTargetUrl(draftPreviewCard, settings))}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-sky-300 bg-sky-50 text-sky-900 text-xs font-semibold hover:bg-sky-100"
            >
              {copiedKey === 'draft_link' ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
              {copiedKey === 'draft_link'
                ? hi ? 'लिंक कॉपी हुआ' : 'Link Copied'
                : hi ? 'शेयर लिंक कॉपी' : 'Copy Share Link'}
            </button>
            <button
              type="button"
              disabled={sharingKey === `${draftPreviewCard.id}_card`}
              onClick={() => handleShareWhatsApp(draftPreviewCard, 'card')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 disabled:opacity-60 col-span-2"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {sharingKey === `${draftPreviewCard.id}_card`
                ? hi ? 'इमेज तैयार हो रही है...' : 'Preparing Image...'
                : hi ? 'WhatsApp (इमेज + क्लिक लिंक)' : 'WhatsApp (Image + Link)'}
            </button>
          </div>
          <p className="text-[11px] text-stone-500 leading-snug">
            {hi
              ? 'मोबाइल पर WhatsApp में असली PNG इमेज और लिंक साथ जाएँगे। डेस्कटॉप पर इमेज ऑटो-कॉपी व डाउनलोड होगी—WhatsApp खुलते ही Paste (Ctrl+V) करें। लिंक/इमेज पर क्लिक करते ही ग्राहक सीधे प्रोडक्ट या वेबसाइट पर पहुँचेगा।'
              : 'On mobile, WhatsApp receives the actual PNG image + clickable link together. On desktop, the image is auto-copied & downloaded for instant Paste (Ctrl+V). Tapping the link/image redirects straight to the product or website.'}
          </p>
        </div>
      </div>

      {/* Saved Cards Library */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-stone-900">
            {hi ? `सेव किए गए कार्ड व बैनर (${filteredCards.length})` : `Saved Cards & Banners (${filteredCards.length})`}
          </h3>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFilterKind('all')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                filterKind === 'all'
                  ? 'bg-stone-900 text-white border-stone-900'
                  : 'bg-stone-50 text-stone-700 border-stone-200'
              }`}
            >
              {hi ? 'सभी' : 'All'} ({cards.length})
            </button>
            {GREETING_KINDS.map((k) => {
              const count = cards.filter((c) => c.kind === k.id).length;
              return (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => setFilterKind(k.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                    filterKind === k.id
                      ? 'bg-emerald-900 text-white border-emerald-900'
                      : 'bg-stone-50 text-stone-700 border-stone-200'
                  }`}
                >
                  {hi ? k.shortLabelHi : k.shortLabel} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {filteredCards.length === 0 ? (
          <div className="text-center py-10 px-4 border border-dashed border-stone-300 rounded-xl bg-stone-50/70 space-y-2">
            <Sparkles className="w-6 h-6 text-amber-600 mx-auto" />
            <p className="text-sm font-semibold text-stone-800">
              {hi ? 'अभी कोई ग्रीटिंग कार्ड या बैनर नहीं बना है।' : 'No greeting cards or banners yet.'}
            </p>
            <p className="text-xs text-stone-500">
              {hi
                ? 'ऊपर "ऑटो-जनरेट पूरा पैक (8 कार्ड)" दबाकर 1 क्लिक में सभी प्रकार के कार्ड तैयार करें!'
                : 'Click "Auto-Generate Full Pack (8)" above to create ready cards across all 7 categories instantly.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredCards.map((card) => {
              const themeSpec = GREETING_THEMES[card.theme] || GREETING_THEMES.emerald;
              const kindMeta = getGreetingKindMeta(card.kind);
              const isDlCard = downloadingKey === `${card.id}_card`;
              return (
                <div
                  key={card.id}
                  className={`rounded-xl border overflow-hidden flex flex-col transition-opacity ${
                    card.enabled ? 'border-stone-200 bg-white' : 'border-stone-200 bg-stone-50 opacity-80'
                  }`}
                >
                  {/* Visual Banner Header */}
                  <div className={`p-4 space-y-2 bg-gradient-to-br ${themeSpec.gradientClass} text-white`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${themeSpec.badgeClass}`}>
                        {hi ? kindMeta.shortLabelHi : kindMeta.shortLabel}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          card.enabled ? 'bg-emerald-400 text-emerald-950' : 'bg-stone-900/70 text-stone-200'
                        }`}
                      >
                        {card.enabled ? (hi ? 'चालू ON' : 'ON') : hi ? 'बंद OFF' : 'OFF'}
                      </span>
                    </div>
                    <div className="flex items-start gap-3">
                      {card.imageUrl && (() => {
                        const target = resolveGreetingTargetUrl(card, settings);
                        const thumb = (
                          <img
                            src={card.imageUrl}
                            alt={card.title}
                            className="w-14 h-14 rounded-lg object-contain bg-white/95 p-1 shrink-0 hover:scale-105 transition-transform"
                          />
                        );
                        return target ? (
                          <a
                            href={target}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={hi ? 'क्लिक करके प्रोडक्ट / वेबसाइट खोलें' : 'Open product / website'}
                            className="shrink-0"
                          >
                            {thumb}
                          </a>
                        ) : (
                          thumb
                        );
                      })()}
                      <div className="min-w-0">
                        <h4 className="text-sm font-bold leading-snug line-clamp-2">{card.title}</h4>
                        <p className={`text-[11px] line-clamp-2 mt-0.5 ${themeSpec.accentTextClass}`}>
                          {card.subtitle}
                        </p>
                      </div>
                    </div>
                    {(card.couponCode || card.highlightText) && (
                      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/15 text-[10px] font-mono font-bold">
                        {card.couponCode || card.highlightText}
                      </div>
                    )}
                  </div>

                  {/* Message Snippet + Controls */}
                  <div className="p-3 flex-1 flex flex-col justify-between gap-3">
                    <p className="text-[11px] text-stone-600 line-clamp-3 whitespace-pre-wrap">
                      {card.messageText}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-stone-100">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggleCardEnabled(card, !card.enabled)}
                          title={card.enabled ? 'Turn OFF' : 'Turn ON'}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold border ${
                            card.enabled
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : 'bg-stone-100 border-stone-300 text-stone-700'
                          }`}
                        >
                          <Power className="w-3 h-3" />
                          {card.enabled ? 'ON' : 'OFF'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEdit(card)}
                          title="Edit"
                          className="p-1.5 rounded border border-stone-200 text-stone-700 hover:bg-stone-50"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={isDlCard}
                          onClick={() => handleDownload(card, 'card')}
                          title="Download Card PNG"
                          className="p-1.5 rounded border border-stone-200 text-stone-700 hover:bg-stone-50 disabled:opacity-40"
                        >
                          <Download className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(card.id, card.messageText)}
                          title="Copy Message"
                          className="p-1.5 rounded border border-stone-200 text-stone-700 hover:bg-stone-50"
                        >
                          {copiedKey === card.id ? (
                            <Check className="w-3 h-3 text-emerald-700" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(`${card.id}_link`, buildGreetingShareUrl(card, settings) || resolveGreetingTargetUrl(card, settings))}
                          title={hi ? 'क्लिक-करने योग्य शेयर लिंक कॉपी करें' : 'Copy redirect share link'}
                          className="p-1.5 rounded border border-sky-200 bg-sky-50 text-sky-800 hover:bg-sky-100"
                        >
                          {copiedKey === `${card.id}_link` ? (
                            <Check className="w-3 h-3 text-emerald-700" />
                          ) : (
                            <Link2 className="w-3 h-3" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={sharingKey === `${card.id}_card`}
                          onClick={() => handleShareWhatsApp(card, 'card')}
                          title={hi ? 'इमेज + लिंक के साथ WhatsApp पर भेजें' : 'Share on WhatsApp with Image + Link'}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-200 bg-emerald-50 text-emerald-900 text-[10px] font-bold hover:bg-emerald-100 disabled:opacity-50"
                        >
                          <MessageCircle className="w-3 h-3" />
                          {sharingKey === `${card.id}_card` ? '...' : hi ? 'इमेज शेयर' : 'Share'}
                        </button>
                      </div>

                      {confirmDeleteId === card.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteCard(card.id);
                              setConfirmDeleteId(null);
                              if (editingId === card.id) handleResetForm();
                              showToast(hi ? 'कार्ड डिलीट हो गया।' : 'Card deleted.');
                            }}
                            className="px-2 py-1 rounded bg-rose-700 text-white text-[10px] font-bold"
                          >
                            {hi ? 'हाँ डिलीट' : 'Confirm'}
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
                          onClick={() => setConfirmDeleteId(card.id)}
                          title="Delete"
                          className="p-1.5 rounded border border-rose-200 text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
