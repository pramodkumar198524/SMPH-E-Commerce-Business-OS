import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  CheckSquare,
  ExternalLink,
  History,
  Link2,
  Loader2,
  Package,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Rocket,
  Save,
  Search,
  Settings2,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { Product } from '../types/commerce';
import { formatINR } from '../utils/commerceCore';
import {
  computeAdjustedPrice,
  ExtractedLinkItem,
  findExistingProductForExtractedItem,
  LinkExtractionResponse,
  LinkMatchMode,
  LinkSyncActivityLog,
  LinkSyncPopupConfig,
  LinkWatcherRule,
  MATCH_MODE_LABELS,
  matchProductsForRule,
  PriceAdjustmentType,
  ProductMatchCandidate,
} from '../utils/linkSync';

interface LinkExtractorAutoUpdatePanelProps {
  products: Product[];
  watchers: LinkWatcherRule[];
  logs: LinkSyncActivityLog[];
  popupConfig: LinkSyncPopupConfig;
  isAdmin: boolean;
  onSaveWatcher: (watcher: LinkWatcherRule) => Promise<void>;
  onDeleteWatcher: (watcherId: string) => Promise<void>;
  onToggleWatcherEnabled: (watcher: LinkWatcherRule, enabled: boolean) => Promise<void>;
  onRunSyncWatcher: (
    watcher: LinkWatcherRule,
    options?: { mode?: 'auto' | 'manual'; manualProductIds?: string[]; extractedOverride?: LinkExtractionResponse },
  ) => Promise<{ extraction: LinkExtractionResponse; updatedCount: number }>;
  onApplyManualUpdates: (params: {
    watcher: LinkWatcherRule;
    sourceUrl: string;
    selected: ProductMatchCandidate[];
  }) => Promise<void>;
  onImportExtractedItemsLive?: (params: {
    watcher: LinkWatcherRule;
    sourceUrl: string;
    items: ExtractedLinkItem[];
    categoryOverride?: string;
    mode?: 'auto' | 'manual';
  }) => Promise<{ importedCount: number; updatedCount: number; addedProductIds: string[] }>;
  onSavePopupConfig: (next: LinkSyncPopupConfig) => Promise<void>;
  onMarkLogRead: (logIds: string[]) => Promise<void>;
  onDeleteLog: (logId: string) => Promise<void>;
}

function createBlankWatcher(): LinkWatcherRule {
  return {
    id: `link_${Date.now().toString(36)}`,
    label: '',
    url: '',
    enabled: true,
    matchMode: 'all_smart',
    targetCategories: [],
    targetProductIds: [],
    keywords: [],
    updatePrice: true,
    updateMrp: true,
    updateStock: true,
    priceAdjustmentType: 'exact',
    priceAdjustmentValue: 0,
    autoSyncEnabled: true,
    autoSyncMinutes: 60,
    autoImportNewProducts: false,
    lastStatus: 'idle',
  };
}

function safeHref(raw: string): string | null {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

function safeThumbSrc(raw?: string): string | null {
  const s = (raw || '').trim();
  if (!s) return null;
  if (s.startsWith('/') && !s.startsWith('//')) return s;
  return safeHref(s);
}

const SafeThumb: React.FC<{
  src?: string;
  refUrl?: string;
  alt: string;
  sizeClass?: string;
  label?: string;
}> = ({ src, refUrl, alt, sizeClass = 'w-12 h-12', label }) => {
  const [stage, setStage] = useState<'direct' | 'proxy' | 'failed'>('direct');

  useEffect(() => {
    setStage('direct');
  }, [src, refUrl]);

  const rawValid = safeThumbSrc(src);
  const isRemote = Boolean(rawValid && /^https?:\/\//i.test(rawValid));
  const proxySrc = isRemote && rawValid
    ? `/api/inventory/image-proxy?url=${encodeURIComponent(rawValid)}${
        refUrl && safeHref(refUrl) ? `&ref=${encodeURIComponent(refUrl)}` : ''
      }`
    : null;

  const activeSrc =
    !rawValid || stage === 'failed'
      ? null
      : stage === 'proxy' && proxySrc
        ? proxySrc
        : rawValid;

  const handleImgError = () => {
    if (stage === 'direct' && proxySrc) {
      setStage('proxy');
    } else {
      setStage('failed');
    }
  };

  return (
    <div className="flex flex-col items-center gap-0.5 shrink-0">
      <div
        className={`${sizeClass} rounded-lg border border-stone-200 bg-white overflow-hidden flex items-center justify-center`}
      >
        {activeSrc ? (
          <img
            src={activeSrc}
            alt={alt}
            className="w-full h-full object-cover"
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={handleImgError}
          />
        ) : (
          <Package className="w-5 h-5 text-stone-300" />
        )}
      </div>
      {label && (
        <span className="text-[9px] font-semibold text-stone-500 leading-none whitespace-nowrap">
          {label}
        </span>
      )}
    </div>
  );
};

export const LinkExtractorAutoUpdatePanel: React.FC<LinkExtractorAutoUpdatePanelProps> = ({
  products,
  watchers,
  logs,
  popupConfig,
  isAdmin,
  onSaveWatcher,
  onDeleteWatcher,
  onToggleWatcherEnabled,
  onRunSyncWatcher,
  onApplyManualUpdates,
  onImportExtractedItemsLive,
  onSavePopupConfig,
  onMarkLogRead,
  onDeleteLog,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<LinkWatcherRule>(() => createBlankWatcher());
  const [keywordInput, setKeywordInput] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [savingRule, setSavingRule] = useState(false);

  const [scanningId, setScanningId] = useState<string | null>(null);
  const [scanningAll, setScanningAll] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Extracted preview & manual selection state
  const [previewWatcher, setPreviewWatcher] = useState<LinkWatcherRule | null>(null);
  const [previewData, setPreviewData] = useState<LinkExtractionResponse | null>(null);
  const [selectedProdIds, setSelectedProdIds] = useState<Record<string, boolean>>({});
  const [selectedExtractIdx, setSelectedExtractIdx] = useState<Record<number, boolean>>({});
  const [importCategoryOverride, setImportCategoryOverride] = useState('');
  const [importingLive, setImportingLive] = useState(false);
  const [importingCardIdx, setImportingCardIdx] = useState<number | null>(null);
  const [manualAddQuery, setManualAddQuery] = useState('');
  const [manualExtraIds, setManualExtraIds] = useState<string[]>([]);
  const [applyingManual, setApplyingManual] = useState(false);

  // Popup settings inline panel
  const [popupSettingsOpen, setPopupSettingsOpen] = useState(false);
  const [popupDraft, setPopupDraft] = useState<LinkSyncPopupConfig>(popupConfig);
  const [savingPopup, setSavingPopup] = useState(false);

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => (p.category || '').trim()).filter(Boolean))).sort(),
    [products],
  );

  const unreadLogs = useMemo(() => logs.filter((l) => !l.isRead), [logs]);
  const activeCount = useMemo(() => watchers.filter((w) => w.enabled).length, [watchers]);
  const autoCount = useMemo(() => watchers.filter((w) => w.enabled && w.autoSyncEnabled).length, [watchers]);

  const filteredProductsForForm = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products.slice(0, 30);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q),
      )
      .slice(0, 30);
  }, [products, productSearch]);

  const previewCandidates = useMemo(() => {
    if (!previewWatcher || !previewData) return [];
    const base = matchProductsForRule(previewWatcher, previewData.items, products);
    const seen = new Set(base.map((c) => c.product.id));
    if (manualExtraIds.length > 0 && previewData.items.length > 0) {
      const extras = matchProductsForRule(
        { ...previewWatcher, matchMode: 'manual', targetProductIds: manualExtraIds },
        previewData.items,
        products,
        manualExtraIds,
      );
      for (const ex of extras) {
        if (!seen.has(ex.product.id)) {
          seen.add(ex.product.id);
          base.push(ex);
        }
      }
    }
    return base;
  }, [previewWatcher, previewData, products, manualExtraIds]);

  const manualSearchResults = useMemo(() => {
    const q = manualAddQuery.trim().toLowerCase();
    if (!q) return [];
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [products, manualAddQuery]);

  const showTempNotice = (msg: string) => {
    setErrorMsg('');
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 4000);
  };

  const openNewRule = () => {
    const blank = createBlankWatcher();
    setDraft(blank);
    setKeywordInput('');
    setProductSearch('');
    setFormOpen(true);
    setErrorMsg('');
  };

  const openEditRule = (w: LinkWatcherRule) => {
    setDraft({ ...w });
    setKeywordInput((w.keywords || []).join(', '));
    setProductSearch('');
    setFormOpen(true);
    setErrorMsg('');
  };

  const handleExtractPreview = async (watcherToScan: LinkWatcherRule) => {
    setScanningId(watcherToScan.id);
    setErrorMsg('');
    try {
      const res = await fetch('/api/inventory/extract-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: watcherToScan.url,
          categoryHint: watcherToScan.targetCategories[0] || '',
          keywords: watcherToScan.keywords,
        }),
      });
      const json = (await res.json()) as LinkExtractionResponse & { error?: string };
      if (!res.ok) throw new Error(json.error || 'लिंक से डेटा निकालने में समस्या आई।');

      setPreviewWatcher(watcherToScan);
      setPreviewData(json);
      setManualExtraIds([]);
      setImportCategoryOverride(watcherToScan.targetCategories[0] || '');
      const matched = matchProductsForRule(watcherToScan, json.items, products);
      const nextSel: Record<string, boolean> = {};
      for (const m of matched) {
        if (m.hasChange) nextSel[m.product.id] = true;
      }
      setSelectedProdIds(nextSel);
      const nextExtractSel: Record<number, boolean> = {};
      json.items.forEach((it, idx) => {
        const exists = findExistingProductForExtractedItem(it, products);
        if (!exists && it.price !== null && it.price > 0) {
          nextExtractSel[idx] = true;
        }
      });
      setSelectedExtractIdx(nextExtractSel);
      showTempNotice(json.summary);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'लिंक स्कैन नहीं हो पाया।');
    } finally {
      setScanningId(null);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!draft.label.trim() || !/^https?:\/\//i.test(draft.url.trim())) {
      setErrorMsg('कृपया सही नाम और http:// या https:// से शुरू होने वाला वेबसाइट लिंक डालें।');
      return;
    }
    setSavingRule(true);
    setErrorMsg('');
    try {
      const keywords = keywordInput
        .split(/[,|\n]/)
        .map((k) => k.trim())
        .filter(Boolean)
        .slice(0, 30);
      await onSaveWatcher({
        ...draft,
        label: draft.label.trim(),
        url: draft.url.trim(),
        keywords,
      });
      setFormOpen(false);
      showTempNotice('लिंक नियम क्लाउड पर सेव हो गया!');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'सेव करने में त्रुटि हुई।');
    } finally {
      setSavingRule(false);
    }
  };

  const handleAutoSyncOne = async (w: LinkWatcherRule) => {
    setScanningId(w.id);
    setErrorMsg('');
    try {
      const result = await onRunSyncWatcher(w, { mode: 'manual' });
      setPreviewWatcher(w);
      setPreviewData(result.extraction);
      setManualExtraIds([]);
      setImportCategoryOverride(w.targetCategories[0] || '');
      const nextExtractSel: Record<number, boolean> = {};
      result.extraction.items.forEach((it, idx) => {
        const exists = findExistingProductForExtractedItem(it, products);
        if (!exists && it.price !== null && it.price > 0) {
          nextExtractSel[idx] = true;
        }
      });
      setSelectedExtractIdx(nextExtractSel);
      showTempNotice(
        result.updatedCount > 0
          ? `${w.label}: ${result.updatedCount} प्रोडक्ट ऑटो-अपडेट/लाइव हुए!`
          : `${w.label}: स्कैन पूरा हुआ (${result.extraction.items.length} आइटम मिले, कोई नया प्राइस बदलाव नहीं)।`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'सिंक नहीं हो पाया।');
    } finally {
      setScanningId(null);
    }
  };

  const handleScanAllActive = async () => {
    const active = watchers.filter((w) => w.enabled);
    if (active.length === 0) return;
    setScanningAll(true);
    setErrorMsg('');
    let totalUpdated = 0;
    try {
      for (const w of active) {
        try {
          const r = await onRunSyncWatcher(w, { mode: 'auto' });
          totalUpdated += r.updatedCount;
        } catch {
          // continue checking remaining watchers
        }
      }
      showTempNotice(`सभी ${active.length} सक्रिय लिंक स्कैन हो गए! कुल ${totalUpdated} प्रोडक्ट अपडेट हुए।`);
    } finally {
      setScanningAll(false);
    }
  };

  const handleApplySelected = async (singleCandidate?: ProductMatchCandidate) => {
    if (!previewWatcher || !previewData) return;
    const chosen = singleCandidate
      ? [singleCandidate]
      : previewCandidates.filter((c) => selectedProdIds[c.product.id]);
    if (chosen.length === 0) {
      setErrorMsg('कृपया पहले अपडेट करने के लिए कम से कम एक प्रोडक्ट चुनें।');
      return;
    }
    setApplyingManual(true);
    setErrorMsg('');
    try {
      await onApplyManualUpdates({
        watcher: previewWatcher,
        sourceUrl: previewData.sourceUrl,
        selected: chosen,
      });
      showTempNotice(`${chosen.length} प्रोडक्ट का प्राइस/स्टॉक सफलतापूर्वक अपडेट हो गया!`);
      if (!singleCandidate) {
        setPreviewData(null);
        setPreviewWatcher(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'अपडेट करने में समस्या आई।');
    } finally {
      setApplyingManual(false);
    }
  };

  const toggleCategoryInDraft = (cat: string) => {
    setDraft((d) => {
      const exists = d.targetCategories.includes(cat);
      return {
        ...d,
        targetCategories: exists
          ? d.targetCategories.filter((c) => c !== cat)
          : [...d.targetCategories, cat],
      };
    });
  };

  const toggleProductInDraft = (prodId: string) => {
    setDraft((d) => {
      const exists = d.targetProductIds.includes(prodId);
      return {
        ...d,
        targetProductIds: exists
          ? d.targetProductIds.filter((id) => id !== prodId)
          : [...d.targetProductIds, prodId],
      };
    });
  };

  const handleSavePopupSettings = async () => {
    setSavingPopup(true);
    try {
      await onSavePopupConfig({
        ...popupDraft,
        title: popupDraft.title.trim() || 'ऑटो-अपडेट सूचना: प्राइस/स्टॉक परिवर्तन',
      });
      setPopupSettingsOpen(false);
      showTempNotice('पॉपअप सेटिंग्स सेव हो गईं!');
    } finally {
      setSavingPopup(false);
    }
  };

  const handleGoLiveItems = async (itemsToImport: ExtractedLinkItem[], singleIdx?: number) => {
    if (!previewWatcher || !previewData || !onImportExtractedItemsLive) return;
    const valid = itemsToImport.filter((it) => it.title && (it.price !== null || findExistingProductForExtractedItem(it, products)));
    if (valid.length === 0) {
      setErrorMsg('लाइव करने के लिए कम से कम एक सही प्राइस वाला प्रोडक्ट चुनें।');
      return;
    }
    if (typeof singleIdx === 'number') setImportingCardIdx(singleIdx);
    setImportingLive(true);
    setErrorMsg('');
    try {
      const res = await onImportExtractedItemsLive({
        watcher: previewWatcher,
        sourceUrl: previewData.sourceUrl,
        items: valid,
        categoryOverride: importCategoryOverride.trim() || undefined,
        mode: 'manual',
      });
      if (res.addedProductIds.length > 0) {
        const mergedIds = Array.from(new Set([...(previewWatcher.targetProductIds || []), ...res.addedProductIds])).slice(0, 120);
        setPreviewWatcher((prev) => (prev ? { ...prev, targetProductIds: mergedIds } : prev));
      }
      if (typeof singleIdx === 'number') {
        setSelectedExtractIdx((prev) => ({ ...prev, [singleIdx]: false }));
      } else {
        setSelectedExtractIdx({});
      }
      showTempNotice(
        `${res.importedCount} नए प्रोडक्ट वेबसाइट पर लाइव जोड़े गए${res.updatedCount > 0 ? ` और ${res.updatedCount} अपडेट हुए` : ''}!`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'प्रोडक्ट लाइव करने में त्रुटि हुई।');
    } finally {
      setImportingLive(false);
      setImportingCardIdx(null);
    }
  };

  const selectedExtractedCount = previewData
    ? previewData.items.reduce((acc, _, idx) => acc + (selectedExtractIdx[idx] ? 1 : 0), 0)
    : 0;

  const newExtractedCount = previewData
    ? previewData.items.filter(
        (it) => !findExistingProductForExtractedItem(it, products) && it.price !== null && it.price > 0,
      ).length
    : 0;

  return (
    <div className="space-y-5">
      {/* Header & Master Controls */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-950 text-emerald-300 flex items-center justify-center shrink-0">
              <Link2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-stone-900">
                लिंक एक्सट्रैक्टर और इन्वेंटरी ऑटो-अपडेट
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                किसी भी वेबसाइट या सप्लायर पेज का लिंक जोड़ें — प्राइस, MRP, स्टॉक और ताज़ा अपडेट कैटेगरी, प्रोडक्ट, कीवर्ड या मैन्युअल चयन के अनुसार अपडेट करें।
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPopupDraft(popupConfig);
                setPopupSettingsOpen((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                popupConfig.enabled
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                  : 'border-stone-300 bg-stone-100 text-stone-600'
              }`}
            >
              {popupConfig.enabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              पॉपअप: {popupConfig.enabled ? 'चालू' : 'बंद'} / एडिट
            </button>

            <button
              type="button"
              disabled={scanningAll || activeCount === 0 || !isAdmin}
              onClick={handleScanAllActive}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-45"
            >
              {scanningAll ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              सभी लिंक स्कैन करें
            </button>

            <button
              type="button"
              disabled={!isAdmin}
              onClick={openNewRule}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-950 disabled:opacity-45"
            >
              <Plus className="w-4 h-4" />
              नया लिंक जोड़ें
            </button>
          </div>
        </div>

        {/* KPI Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
            <p className="text-stone-500">कुल जुड़े लिंक</p>
            <p className="text-lg font-bold text-stone-900 mt-0.5">{watchers.length}</p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
            <p className="text-emerald-900">सक्रिय / ऑटो-सिंक</p>
            <p className="text-lg font-bold text-emerald-950 mt-0.5">
              {activeCount} <span className="text-xs font-medium text-emerald-800">({autoCount} ऑटो)</span>
            </p>
          </div>
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
            <p className="text-stone-500">अपडेट इतिहास</p>
            <p className="text-lg font-bold text-stone-900 mt-0.5">{logs.length}</p>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
            <p className="text-amber-900">अपठित पॉपअप अलर्ट</p>
            <p className="text-lg font-bold text-amber-950 mt-0.5">{unreadLogs.length}</p>
          </div>
        </div>

        {notice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 flex items-center gap-1.5">
            <Check className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}
        {errorMsg && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Popup Settings Editor */}
        {popupSettingsOpen && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-emerald-950 flex items-center gap-1.5">
                <Settings2 className="w-4 h-4" />
                अपडेट पॉपअप बॉक्स सेटिंग्स (चालू/बंद व एडिट)
              </p>
              <label className="inline-flex items-center gap-2 font-semibold text-stone-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={popupDraft.enabled}
                  onChange={(e) => setPopupDraft((d) => ({ ...d, enabled: e.target.checked }))}
                />
                प्राइस/स्टॉक बदलने पर पॉपअप दिखाएँ
              </label>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                पॉपअप शीर्षक
              </label>
              <input
                type="text"
                value={popupDraft.title}
                onChange={(e) => setPopupDraft((d) => ({ ...d, title: e.target.value }))}
                maxLength={140}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={popupDraft.showOldVsNewPrice}
                  onChange={(e) => setPopupDraft((d) => ({ ...d, showOldVsNewPrice: e.target.checked }))}
                />
                पुराना व नया दाम दिखाएँ
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={popupDraft.showStockChanges}
                  onChange={(e) => setPopupDraft((d) => ({ ...d, showStockChanges: e.target.checked }))}
                />
                स्टॉक परिवर्तन दिखाएँ
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={popupDraft.showMatchReason}
                  onChange={(e) => setPopupDraft((d) => ({ ...d, showMatchReason: e.target.checked }))}
                />
                मैच का आधार दिखाएँ
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={popupDraft.showSourceLink}
                  onChange={(e) => setPopupDraft((d) => ({ ...d, showSourceLink: e.target.checked }))}
                />
                वेबसाइट लिंक दिखाएँ
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={popupDraft.showTimestamp}
                  onChange={(e) => setPopupDraft((d) => ({ ...d, showTimestamp: e.target.checked }))}
                />
                अपडेट समय दिखाएँ
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={popupDraft.autoSound}
                  onChange={(e) => setPopupDraft((d) => ({ ...d, autoSound: e.target.checked }))}
                />
                अलर्ट साउंड चालू करें
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPopupSettingsOpen(false)}
                className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700"
              >
                बंद करें
              </button>
              <button
                type="button"
                disabled={savingPopup}
                onClick={handleSavePopupSettings}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-950 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {savingPopup ? 'सेव हो रहा...' : 'पॉपअप सेटिंग्स सेव करें'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Link Watcher Form */}
      {formOpen && (
        <form
          onSubmit={handleSaveForm}
          className="bg-white border-2 border-emerald-200 rounded-xl p-4 sm:p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-stone-900">
              {watchers.some((w) => w.id === draft.id) ? 'लिंक नियम एडिट करें' : 'नया वेबसाइट लिंक नियम जोड़ें'}
            </h3>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="p-1 text-stone-500 hover:text-stone-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-stone-700 mb-1">लिंक का नाम (Label) *</label>
              <input
                type="text"
                required
                value={draft.label}
                onChange={(e) => setDraft((d) => ({ ...d, label: e.target.value }))}
                placeholder="जैसे: सप्लायर मोबाइल प्राइस लिस्ट"
                className="w-full rounded-lg border border-stone-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">वेबसाइट या पेज लिंक (URL) *</label>
              <div className="flex gap-1.5">
                <input
                  type="url"
                  required
                  value={draft.url}
                  onChange={(e) => setDraft((d) => ({ ...d, url: e.target.value }))}
                  placeholder="https://example.com/product-page"
                  className="flex-1 min-w-0 rounded-lg border border-stone-300 px-3 py-2"
                />
                <button
                  type="button"
                  disabled={!draft.url.trim() || scanningId === draft.id}
                  onClick={() =>
                    handleExtractPreview({
                      ...draft,
                      keywords: keywordInput
                        .split(/[,|\n]/)
                        .map((k) => k.trim())
                        .filter(Boolean),
                    })
                  }
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-stone-900 px-3 py-2 font-semibold text-white hover:bg-stone-800 disabled:opacity-45"
                >
                  {scanningId === draft.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  टेस्ट स्कैन
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-stone-700 mb-1">मैच करने का तरीका</label>
              <select
                value={draft.matchMode}
                onChange={(e) => setDraft((d) => ({ ...d, matchMode: e.target.value as LinkMatchMode }))}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2"
              >
                {(Object.keys(MATCH_MODE_LABELS) as LinkMatchMode[]).map((m) => (
                  <option key={m} value={m}>
                    {MATCH_MODE_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">प्राइस समायोजन (मार्जिन)</label>
              <div className="flex gap-1.5">
                <select
                  value={draft.priceAdjustmentType}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      priceAdjustmentType: e.target.value as PriceAdjustmentType,
                    }))
                  }
                  className="flex-1 rounded-lg border border-stone-300 bg-white px-2 py-2"
                >
                  <option value="exact">वही दाम</option>
                  <option value="percent_markup">+ प्रतिशत (%)</option>
                  <option value="flat_add">+ फिक्स्ड ₹</option>
                </select>
                {draft.priceAdjustmentType !== 'exact' && (
                  <input
                    type="number"
                    step="0.5"
                    value={draft.priceAdjustmentValue}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, priceAdjustmentValue: Number(e.target.value) || 0 }))
                    }
                    className="w-20 rounded-lg border border-stone-300 px-2 py-2 tabular-nums"
                  />
                )}
              </div>
            </div>
            <div>
              <label className="block font-semibold text-stone-700 mb-1">ऑटो-चेक समय अंतराल</label>
              <select
                value={draft.autoSyncMinutes}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, autoSyncMinutes: Number(e.target.value) || 60 }))
                }
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2"
              >
                <option value={15}>हर 15 मिनट</option>
                <option value={30}>हर 30 मिनट</option>
                <option value={60}>हर 1 घंटा</option>
                <option value={180}>हर 3 घंटे</option>
                <option value={360}>हर 6 घंटे</option>
                <option value={1440}>हर 24 घंटे</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 py-1 border-y border-stone-200">
            <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => setDraft((d) => ({ ...d, enabled: e.target.checked }))}
              />
              यह लिंक चालू रखें
            </label>
            <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={draft.autoSyncEnabled}
                onChange={(e) => setDraft((d) => ({ ...d, autoSyncEnabled: e.target.checked }))}
              />
              ऑटो-अपडेट चालू रखें
            </label>
            <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={draft.updatePrice}
                onChange={(e) => setDraft((d) => ({ ...d, updatePrice: e.target.checked }))}
              />
              प्राइस अपडेट करें
            </label>
            <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={draft.updateMrp}
                onChange={(e) => setDraft((d) => ({ ...d, updateMrp: e.target.checked }))}
              />
              MRP अपडेट करें
            </label>
            <label className="inline-flex items-center gap-1.5 font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={draft.updateStock}
                onChange={(e) => setDraft((d) => ({ ...d, updateStock: e.target.checked }))}
              />
              स्टॉक अपडेट करें
            </label>
            <label className="inline-flex items-center gap-1.5 font-semibold text-emerald-900 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(draft.autoImportNewProducts)}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, autoImportNewProducts: e.target.checked }))
                }
              />
              नए मिलने वाले उत्पाद स्वतः जोड़ें व लाइव करें
            </label>
          </div>

          {/* Keywords */}
          <div>
            <label className="block font-semibold text-stone-700 mb-1">
              मिलते-जुलते कीवर्ड / टाइटल शब्द (कॉमा से अलग करें)
            </label>
            <input
              type="text"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="जैसे: mixer, grinder, basmati, rice, kurta"
              className="w-full rounded-lg border border-stone-300 px-3 py-2"
            />
          </div>

          {/* Categories */}
          <div>
            <p className="font-semibold text-stone-700 mb-1.5">
              कैटेगरी चुनें ({draft.targetCategories.length} चयनित)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => {
                const selected = draft.targetCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategoryInDraft(cat)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      selected
                        ? 'border-emerald-900 bg-emerald-900 text-white'
                        : 'border-stone-300 bg-stone-50 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    {selected ? '✓ ' : '+ '}
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Product Picker */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-stone-700">
                मैन्युअल / विशेष प्रोडक्ट चुनें ({draft.targetProductIds.length} चयनित)
              </p>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="प्रोडक्ट खोजें..."
                  className="rounded-lg border border-stone-300 pl-8 pr-3 py-1 text-[11px] w-48"
                />
              </div>
            </div>
            <div className="max-h-52 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 rounded-lg border border-stone-200 p-2 bg-stone-50">
              {filteredProductsForForm.map((p) => {
                const active = draft.targetProductIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleProductInDraft(p.id)}
                    className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                      active
                        ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                        : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    {active ? (
                      <CheckSquare className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                    )}
                    <SafeThumb src={p.imageUrl} alt={p.name} sizeClass="w-8 h-8" />
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{p.name}</p>
                      <p className="text-[10px] text-stone-500 tabular-nums">
                        {formatINR(p.price)} · स्टॉक {p.stock}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-stone-200">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-stone-300 px-4 py-2 text-xs font-semibold text-stone-700"
            >
              रद्द करें
            </button>
            <button
              type="submit"
              disabled={savingRule}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-950 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {savingRule ? 'सेव हो रहा...' : 'नियम सेव करें'}
            </button>
          </div>
        </form>
      )}

      {/* Extracted Preview & Manual Product Update Picker */}
      {previewData && previewWatcher && (
        <div className="bg-white border-2 border-stone-900/15 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-stone-900">
                निकाले गए डेटा का प्रीव्यू व मैन्युअल प्रोडक्ट अपडेट — {previewWatcher.label}
              </h3>
              <p className="text-xs text-stone-600 mt-0.5">{previewData.summary}</p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                पेज: {previewData.pageTitle}
                {previewData.pageModifiedHint ? ` · अंतिम अपडेट: ${previewData.pageModifiedHint}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPreviewData(null);
                setPreviewWatcher(null);
              }}
              className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs font-semibold text-stone-700"
            >
              बंद करें
            </button>
          </div>

          {/* Full-Page Extracted Products Preview with 1-Click Add & Go Live */}
          {previewData.items.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-emerald-950">
                    पेज के सभी उत्पाद ({previewData.items.length})
                  </span>
                  <span className="rounded bg-white border border-emerald-200 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">
                    {newExtractedCount} नए उत्पाद
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<number, boolean> = {};
                      previewData.items.forEach((it, idx) => {
                        if (!findExistingProductForExtractedItem(it, products) && it.price !== null && it.price > 0) {
                          next[idx] = true;
                        }
                      });
                      setSelectedExtractIdx(next);
                    }}
                    className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-emerald-950 hover:bg-emerald-100"
                  >
                    सभी नए चुनें
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedExtractIdx({})}
                    className="rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-100"
                  >
                    सब हटाएँ
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={importCategoryOverride}
                    onChange={(e) => setImportCategoryOverride(e.target.value)}
                    list="link-import-cats"
                    placeholder="डिफ़ॉल्ट कैटेगरी (वैकल्पिक)"
                    className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-[11px] w-44"
                  />
                  <datalist id="link-import-cats">
                    {categories.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                  {onImportExtractedItemsLive && (
                    <button
                      type="button"
                      disabled={importingLive || selectedExtractedCount === 0 || !isAdmin}
                      onClick={() => {
                        const chosen = previewData.items.filter((_, idx) => selectedExtractIdx[idx]);
                        void handleGoLiveItems(chosen);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-950 disabled:opacity-45"
                    >
                      {importingLive && importingCardIdx === null ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Rocket className="w-3.5 h-3.5" />
                      )}
                      चुने गए सभी ({selectedExtractedCount}) 1-क्लिक में वेबसाइट पर लाइव करें
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[560px] overflow-y-auto pr-1">
                {previewData.items.map((it, idx) => {
                  const existing = findExistingProductForExtractedItem(it, products);
                  const siteImg = it.imageUrl || '';
                  const safeItemLink = it.itemUrl ? safeHref(it.itemUrl) : safeHref(previewData.sourceUrl);
                  const storePrice =
                    it.price !== null && it.price > 0
                      ? computeAdjustedPrice(
                          it.price,
                          previewWatcher.priceAdjustmentType,
                          previewWatcher.priceAdjustmentValue,
                        )
                      : existing?.price || 0;
                  const storeMrp =
                    it.mrp !== null && it.mrp > 0
                      ? Math.max(
                          computeAdjustedPrice(
                            it.mrp,
                            previewWatcher.priceAdjustmentType,
                            previewWatcher.priceAdjustmentValue,
                          ),
                          storePrice,
                        )
                      : storePrice;
                  const stockDisplay =
                    it.stock !== null && it.stock >= 0
                      ? `${it.stock} पीस`
                      : it.inStock === false
                        ? 'स्टॉक समाप्त'
                        : it.availabilityText || 'उपलब्ध (10)';
                  const checked = Boolean(selectedExtractIdx[idx]);
                  const cardBusy = importingLive && importingCardIdx === idx;
                  const canLive = Boolean(existing || (it.price !== null && it.price > 0));

                  return (
                    <div
                      key={`${it.title}-${idx}`}
                      className={`rounded-xl border p-3 text-xs flex flex-col gap-2.5 transition-colors ${
                        checked
                          ? 'border-emerald-600 bg-emerald-50/40'
                          : existing
                            ? 'border-stone-200 bg-white'
                            : 'border-stone-200 bg-stone-50/70'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!canLive}
                          onChange={(e) =>
                            setSelectedExtractIdx((prev) => ({
                              ...prev,
                              [idx]: e.target.checked,
                            }))
                          }
                          className="mt-1 shrink-0"
                        />
                        <SafeThumb
                          src={siteImg}
                          refUrl={it.itemUrl || previewData.sourceUrl}
                          alt={it.title}
                          sizeClass="w-20 h-20"
                          label={siteImg ? 'लिंक इमेज' : 'इमेज नहीं'}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1 mb-1">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                existing
                                  ? 'bg-stone-200 text-stone-800'
                                  : 'bg-emerald-100 text-emerald-900'
                              }`}
                            >
                              {existing ? 'पहले से वेबसाइट पर' : 'नया उत्पाद'}
                            </span>
                            {(it.category || importCategoryOverride) && (
                              <span className="text-[10px] text-stone-500 truncate">
                                {it.category || importCategoryOverride}
                              </span>
                            )}
                          </div>
                          <p className="font-semibold text-stone-900 line-clamp-2 leading-snug">
                            {it.title}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-stone-200/80 pt-2 tabular-nums">
                        <div>
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-sm font-bold text-emerald-950">
                              {storePrice > 0 ? formatINR(storePrice) : 'दाम उपलब्ध नहीं'}
                            </span>
                            {storeMrp > storePrice && (
                              <span className="text-[11px] text-stone-400 line-through">
                                {formatINR(storeMrp)}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-stone-500">स्टॉक: {stockDisplay}</p>
                        </div>
                        {safeItemLink && (
                          <a
                            href={safeItemLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-800 hover:underline shrink-0"
                          >
                            सोर्स
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>

                      {onImportExtractedItemsLive && (
                        <button
                          type="button"
                          disabled={importingLive || !canLive || !isAdmin}
                          onClick={() => void handleGoLiveItems([it], idx)}
                          className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors disabled:opacity-45 ${
                            existing
                              ? 'border border-emerald-700 bg-white text-emerald-900 hover:bg-emerald-50'
                              : 'bg-emerald-900 text-white hover:bg-emerald-950'
                          }`}
                        >
                          {cardBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : existing ? (
                            <RefreshCw className="w-3.5 h-3.5" />
                          ) : (
                            <Rocket className="w-3.5 h-3.5" />
                          )}
                          {existing ? 'लाइव अपडेट करें' : '1-क्लिक: जोड़ें व लाइव करें'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Add any product manually to this update batch */}
          <div className="flex flex-wrap items-center gap-2 border-t border-stone-200 pt-3">
            <span className="text-xs font-semibold text-stone-700">मैन्युअल प्रोडक्ट जोड़ें:</span>
            <input
              type="text"
              value={manualAddQuery}
              onChange={(e) => setManualAddQuery(e.target.value)}
              placeholder="कोई भी स्टोर प्रोडक्ट खोजें..."
              className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs w-56"
            />
            {manualSearchResults.length > 0 && (
              <div className="flex flex-wrap gap-1.5 w-full">
                {manualSearchResults.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (!manualExtraIds.includes(p.id)) {
                        setManualExtraIds((prev) => [...prev, p.id]);
                      }
                      setSelectedProdIds((prev) => ({ ...prev, [p.id]: true }));
                      setManualAddQuery('');
                    }}
                    className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 pl-1.5 pr-2.5 py-1 text-[11px] font-semibold text-emerald-950 hover:bg-emerald-100"
                  >
                    <SafeThumb src={p.imageUrl} alt={p.name} sizeClass="w-7 h-7" />
                    <span className="truncate max-w-[180px]">+ {p.name}</span>
                    <span className="tabular-nums text-emerald-800">({formatINR(p.price)})</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Matched Products Table with Checkboxes + Individual Update Button */}
          {previewCandidates.length > 0 ? (
            <div className="space-y-2">
              <div className="overflow-x-auto border border-stone-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-100 text-[11px] text-stone-600 border-b border-stone-200">
                    <tr>
                      <th className="py-2 px-3 w-10">चुनें</th>
                      <th className="py-2 px-3">प्रोडक्ट (इमेज सहित)</th>
                      <th className="py-2 px-3">मैच कारण</th>
                      <th className="py-2 px-3 text-right">दाम (पुराना → नया)</th>
                      <th className="py-2 px-3 text-right">स्टॉक</th>
                      <th className="py-2 px-3 text-right">मैन्युअल</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200 tabular-nums">
                    {previewCandidates.map((c) => {
                      const checked = Boolean(selectedProdIds[c.product.id]);
                      const siteImg = c.extractedItem.imageUrl || '';
                      const hasDifferentStoreImg =
                        Boolean(c.product.imageUrl) &&
                        Boolean(siteImg) &&
                        c.product.imageUrl !== siteImg;
                      return (
                        <tr key={c.product.id} className={c.hasChange ? 'bg-emerald-50/30' : 'bg-white'}>
                          <td className="py-2 px-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedProdIds((prev) => ({
                                  ...prev,
                                  [c.product.id]: e.target.checked,
                                }))
                              }
                            />
                          </td>
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-2.5">
                              <SafeThumb
                                src={siteImg || c.product.imageUrl}
                                refUrl={c.extractedItem.itemUrl || previewData.sourceUrl}
                                alt={c.extractedItem.title || c.product.name}
                                sizeClass="w-14 h-14"
                                label={siteImg ? 'लिंक इमेज' : 'स्टोर'}
                              />
                              {hasDifferentStoreImg && (
                                <SafeThumb
                                  src={c.product.imageUrl}
                                  alt={c.product.name}
                                  sizeClass="w-10 h-10"
                                  label="स्टोर"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="font-semibold text-stone-900 line-clamp-2 leading-snug">
                                  {c.product.name}
                                </p>
                                <p className="text-[10px] text-stone-500">
                                  {c.product.sku} · {c.product.category}
                                </p>
                                {c.extractedItem.title && c.extractedItem.title !== c.product.name && (
                                  <p className="text-[10px] text-emerald-800 truncate max-w-[260px]">
                                    लिंक से: {c.extractedItem.title}
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-2 px-3 text-[11px] text-stone-700">{c.matchReason}</td>
                          <td className="py-2 px-3 text-right">
                            <span className="text-stone-400 line-through mr-1">
                              {formatINR(c.product.price)}
                            </span>
                            <span className="font-bold text-emerald-900">
                              {formatINR(c.proposedPrice)}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right">
                            <span className="text-stone-400 line-through mr-1">
                              {c.product.stock}
                            </span>
                            <span className="font-bold text-stone-900">{c.proposedStock}</span>
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              disabled={applyingManual}
                              onClick={() => handleApplySelected(c)}
                              className="rounded-lg bg-emerald-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-950 disabled:opacity-45 whitespace-nowrap"
                            >
                              अपडेट करें
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={applyingManual}
                  onClick={() => handleApplySelected()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-950 disabled:opacity-45"
                >
                  <Check className="w-4 h-4" />
                  चुने गए सभी प्रोडक्ट अपडेट करें
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-stone-500">
              कोई ऑटो-मैच प्रोडक्ट नहीं मिला। ऊपर &ldquo;मैन्युअल प्रोडक्ट जोड़ें&rdquo; में खोजकर किसी भी प्रोडक्ट पर यह प्राइस/स्टॉक लागू कर सकते हैं।
            </p>
          )}
        </div>
      )}

      {/* Saved Link Watchers List */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-3">
        <h3 className="text-sm font-bold text-stone-900">सहेजे गए लिंक नियम ({watchers.length})</h3>
        {watchers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-xs text-stone-600 space-y-2">
            <p>अभी कोई वेबसाइट लिंक जोड़ा नहीं गया है।</p>
            <button
              type="button"
              onClick={openNewRule}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-3.5 py-2 text-xs font-semibold text-white"
            >
              <Plus className="w-4 h-4" />
              पहला लिंक जोड़ें
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3">
            {watchers.map((w) => {
              const safeUrl = safeHref(w.url);
              const busy = scanningId === w.id;
              return (
                <div
                  key={w.id}
                  className={`rounded-xl border p-3.5 sm:p-4 space-y-2.5 ${
                    w.enabled ? 'border-stone-200 bg-white' : 'border-stone-200 bg-stone-50/80 opacity-80'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-stone-900">{w.label}</p>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            w.enabled
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-stone-200 text-stone-700'
                          }`}
                        >
                          {w.enabled ? 'चालू' : 'बंद'}
                        </span>
                        <span className="text-[11px] text-stone-500">
                          {MATCH_MODE_LABELS[w.matchMode]}
                        </span>
                      </div>
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-emerald-800 hover:underline mt-0.5 break-all"
                        >
                          {w.url}
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy || !isAdmin}
                        onClick={() => handleExtractPreview(w)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-45"
                      >
                        {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Search className="w-3 h-3" />}
                        प्रीव्यू / मैन्युअल चुनें
                      </button>
                      <button
                        type="button"
                        disabled={busy || !isAdmin}
                        onClick={() => handleAutoSyncOne(w)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-950 disabled:opacity-45"
                      >
                        <RefreshCw className="w-3 h-3" />
                        अभी अपडेट करें
                      </button>
                      <button
                        type="button"
                        disabled={!isAdmin}
                        onClick={() => onToggleWatcherEnabled(w, !w.enabled)}
                        title={w.enabled ? 'बंद करें' : 'चालू करें'}
                        className="rounded-lg border border-stone-300 p-1.5 text-stone-700 hover:bg-stone-100"
                      >
                        <Power className={`w-3.5 h-3.5 ${w.enabled ? 'text-emerald-800' : 'text-stone-400'}`} />
                      </button>
                      <button
                        type="button"
                        disabled={!isAdmin}
                        onClick={() => openEditRule(w)}
                        title="एडिट करें"
                        className="rounded-lg border border-stone-300 p-1.5 text-stone-700 hover:bg-stone-100"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={!isAdmin}
                        onClick={() => onDeleteWatcher(w.id)}
                        title="डिलीट करें"
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-stone-600">
                    {w.targetCategories.length > 0 && (
                      <span>कैटेगरी: {w.targetCategories.join(', ')}</span>
                    )}
                    {w.targetProductIds.length > 0 && (
                      <span>प्रोडक्ट: {w.targetProductIds.length} चयनित</span>
                    )}
                    {w.keywords.length > 0 && <span>कीवर्ड: {w.keywords.join(', ')}</span>}
                    <span>
                      ऑटो-सिंक: {w.autoSyncEnabled ? `हर ${w.autoSyncMinutes} मिनट` : 'बंद'}
                    </span>
                    {w.autoImportNewProducts && (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
                        ऑटो-इंपोर्ट चालू
                      </span>
                    )}
                    {w.lastCheckedAt && (
                      <span>
                        अंतिम जांच: {new Date(w.lastCheckedAt).toLocaleString('hi-IN')}
                      </span>
                    )}
                    {typeof w.lastExtractedPrice === 'number' && w.lastExtractedPrice > 0 && (
                      <span className="font-semibold text-emerald-900 tabular-nums">
                        अंतिम प्राइस: {formatINR(w.lastExtractedPrice)}
                      </span>
                    )}
                  </div>

                  {w.lastExtractedSummary && (
                    <p className="text-[11px] text-stone-500">{w.lastExtractedSummary}</p>
                  )}
                  {w.lastError && (
                    <p className="text-[11px] text-rose-700 font-medium">त्रुटि: {w.lastError}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Sync Activity History */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <History className="w-4 h-4 text-emerald-800" />
            अपडेट गतिविधि इतिहास ({logs.length})
          </h3>
          {unreadLogs.length > 0 && (
            <button
              type="button"
              onClick={() => onMarkLogRead(unreadLogs.map((l) => l.id))}
              className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
            >
              सभी पढ़ लिए गए मार्क करें ({unreadLogs.length})
            </button>
          )}
        </div>

        {logs.length === 0 ? (
          <p className="text-xs text-stone-500">अभी तक कोई प्राइस या स्टॉक ऑटो-अपडेट रिकॉर्ड नहीं हुआ है।</p>
        ) : (
          <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {logs.slice(0, 30).map((log) => (
              <div
                key={log.id}
                className={`rounded-lg border p-3 text-xs flex flex-wrap items-start justify-between gap-2 ${
                  log.isRead ? 'border-stone-200 bg-stone-50' : 'border-emerald-300 bg-emerald-50/50'
                }`}
              >
                <div className="min-w-0">
                  <p className="font-semibold text-stone-900">
                    {log.watcherLabel}{' '}
                    <span className="text-[10px] font-medium text-stone-500">
                      ({log.mode === 'auto' ? 'ऑटो' : 'मैन्युअल'} · {log.changes.length} बदलाव)
                    </span>
                  </p>
                  <p className="text-[11px] text-stone-600 mt-0.5">{log.summary}</p>
                  <p className="text-[10px] text-stone-500 mt-0.5">
                    {new Date(log.createdAtIso).toLocaleString('hi-IN')}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {!log.isRead && (
                    <button
                      type="button"
                      onClick={() => onMarkLogRead([log.id])}
                      className="rounded border border-emerald-300 bg-white px-2 py-1 text-[10px] font-semibold text-emerald-900"
                    >
                      पढ़ लिया
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteLog(log.id)}
                    className="rounded border border-rose-200 p-1 text-rose-700 hover:bg-rose-50"
                    title="इतिहास हटाएँ"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
