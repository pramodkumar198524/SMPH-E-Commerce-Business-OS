import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Copy,
  ImagePlus,
  LayoutGrid,
  Link2,
  Loader2,
  Monitor,
  Pencil,
  Plus,
  Power,
  Smartphone,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  CollectionAccentTheme,
  CollectionAngleStyle,
  CollectionAspectRatio,
  CollectionCardFocal,
  CollectionImageFit,
  CollectionLayoutType,
  HomeCollectionCard,
  HomeCollectionItem,
  HomeCollectionsConfig,
  Product,
  ServiceOffering,
} from '../types/commerce';
import {
  autoGenerateCollectionsFromCatalog,
  type AutoGeneratorPreset,
  COLLECTION_ANGLE_OPTIONS,
  COLLECTION_LAYOUT_OPTIONS,
  COLLECTION_THEME_MAP,
  generateCollectionId,
  isSafeCollectionImageUrl,
  isValidRedirectUrlInput,
  MAX_CARDS_PER_COLLECTION,
  MAX_COLLECTION_IMAGE_DATA_LEN,
  MAX_HOME_COLLECTIONS,
  normalizeHomeCollectionsConfig,
} from '../utils/homeCollections';
import { formatINR } from '../utils/commerceCore';
import { StorefrontCollectionsStrip } from './StorefrontCollectionsStrip';
import { notifyError, notifySuccess } from '../utils/feedbackToast';

interface CollectionsStudioPanelProps {
  initialConfig?: HomeCollectionsConfig;
  products: Product[];
  services: ServiceOffering[];
  onSaveConfig: (next: HomeCollectionsConfig | null) => Promise<void>;
}

function compressCollectionImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const sizes = [420, 320, 240];
        const qualities = [0.8, 0.68, 0.52];
        for (const maxSide of sizes) {
          const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
          const w = Math.max(80, Math.round((img.width || 240) * scale));
          const h = Math.max(80, Math.round((img.height || 240) * scale));
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          for (const q of qualities) {
            const out = canvas.toDataURL('image/jpeg', q);
            if (out.length <= MAX_COLLECTION_IMAGE_DATA_LEN) {
              resolve(out);
              return;
            }
          }
        }
        reject(new Error('Image is too large. Upload a smaller photo or paste an HTTPS URL.'));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function makeEmptyCollection(order: number): HomeCollectionItem {
  return {
    id: generateCollectionId('col'),
    enabled: true,
    title: 'New Visual Collection',
    subtitle: 'Curated products & services in a custom layout',
    badge: 'Featured',
    layout: 'grid',
    angleStyle: 'floating',
    imageFit: 'auto',
    aspectRatio: 'auto',
    mobileAutoFit: true,
    desktopAutoFit: true,
    mobileCols: 2,
    desktopCols: 4,
    accentTheme: 'emerald',
    ctaLabel: 'Explore',
    cards: [],
    order,
    createdAtIso: new Date().toISOString(),
  };
}

export function CollectionsStudioPanel({
  initialConfig,
  products,
  services,
  onSaveConfig,
}: CollectionsStudioPanelProps) {
  const [config, setConfig] = useState<HomeCollectionsConfig>(() =>
    normalizeHomeCollectionsConfig(initialConfig),
  );
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [editingCol, setEditingCol] = useState<HomeCollectionItem | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [autoPreset, setAutoPreset] = useState<AutoGeneratorPreset>('balanced');
  const [uploadingCardIdx, setUploadingCardIdx] = useState<number | null>(null);
  const [cardPickerTab, setCardPickerTab] = useState<'product' | 'service' | 'custom'>('product');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetIdxRef = useRef<number | null>(null);

  useEffect(() => {
    setConfig(normalizeHomeCollectionsConfig(initialConfig));
  }, [initialConfig]);

  const showNotice = (kind: 'ok' | 'err', text: string) => {
    setNotice({ kind, text });
    if (kind === 'ok') notifySuccess(text, 'Collections Updated');
    else notifyError(text, 'Collections Error');
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const persist = async (next: HomeCollectionsConfig, okMsg: string): Promise<boolean> => {
    setSaving(true);
    try {
      const clean = normalizeHomeCollectionsConfig({
        ...next,
        updatedAtIso: new Date().toISOString(),
      });
      await onSaveConfig(clean);
      setConfig(clean);
      showNotice('ok', okMsg);
      return true;
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Could not save collections.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleAutoGenerate = async (mode: 'replace' | 'append') => {
    const generated = autoGenerateCollectionsFromCatalog({
      products,
      services,
      preset: autoPreset,
      startOrder: mode === 'append' ? config.collections.length : 0,
    });
    if (generated.length === 0) {
      showNotice('err', 'Add at least 1–2 published products or services first to auto-generate collections.');
      return;
    }
    const merged =
      mode === 'replace'
        ? generated
        : [...config.collections, ...generated].slice(0, MAX_HOME_COLLECTIONS);
    await persist(
      {
        ...config,
        enabled: true,
        collections: merged,
      },
      `Auto-generated ${generated.length} visual collection(s) and enabled homepage showcase.`,
    );
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCol) return;
    if (!editingCol.title.trim()) {
      showNotice('err', 'Enter a collection title.');
      return;
    }
    const invalidCollectionLink =
      !isValidRedirectUrlInput(editingCol.headerLinkUrl) ||
      !isValidRedirectUrlInput(editingCol.ctaLinkUrl);
    if (invalidCollectionLink) {
      showNotice(
        'err',
        'Use a valid redirect URL starting with https://, http://, /page, or #section.',
      );
      return;
    }
    const invalidCard = editingCol.cards.find(
      (c) =>
        !isValidRedirectUrlInput(c.linkUrl) ||
        !isValidRedirectUrlInput(c.imageLinkUrl) ||
        !isValidRedirectUrlInput(c.textLinkUrl),
    );
    if (invalidCard) {
      showNotice(
        'err',
        `Invalid redirect URL on "${invalidCard.title}". Use https://, http://, /page, or #section.`,
      );
      return;
    }
    const nextList = isCreatingNew
      ? [...config.collections, { ...editingCol, order: config.collections.length }].slice(
          0,
          MAX_HOME_COLLECTIONS,
        )
      : config.collections.map((c) => (c.id === editingCol.id ? editingCol : c));
    const ok = await persist(
      { ...config, collections: nextList },
      isCreatingNew ? 'Collection added.' : 'Collection updated.',
    );
    if (ok) {
      setEditingCol(null);
      setIsCreatingNew(false);
    }
  };

  const handleToggleCollection = async (col: HomeCollectionItem) => {
    const nextList = config.collections.map((c) =>
      c.id === col.id ? { ...c, enabled: !c.enabled } : c,
    );
    await persist(
      { ...config, collections: nextList },
      `${col.title} turned ${!col.enabled ? 'ON' : 'OFF'}.`,
    );
  };

  const handleMoveCollection = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= config.collections.length) return;
    const copy = [...config.collections];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    await persist(
      { ...config, collections: copy.map((c, i) => ({ ...c, order: i })) },
      'Collection order updated.',
    );
  };

  const handleDuplicate = async (col: HomeCollectionItem) => {
    if (config.collections.length >= MAX_HOME_COLLECTIONS) {
      showNotice('err', `Maximum ${MAX_HOME_COLLECTIONS} collections allowed.`);
      return;
    }
    const dup: HomeCollectionItem = {
      ...col,
      id: generateCollectionId('col'),
      title: `${col.title} (Copy)`.slice(0, 80),
      cards: col.cards.map((c) => ({ ...c, id: generateCollectionId('crd') })),
      order: config.collections.length,
    };
    await persist(
      { ...config, collections: [...config.collections, dup] },
      'Collection duplicated.',
    );
  };

  const handleDelete = async (col: HomeCollectionItem) => {
    const nextList = config.collections
      .filter((c) => c.id !== col.id)
      .map((c, i) => ({ ...c, order: i }));
    const ok = await persist({ ...config, collections: nextList }, `"${col.title}" deleted.`);
    if (ok) {
      setConfirmDeleteId(null);
      if (editingCol?.id === col.id) {
        setEditingCol(null);
        setIsCreatingNew(false);
      }
    }
  };

  const addProductCard = (p: Product) => {
    if (!editingCol) return;
    if (editingCol.cards.length >= MAX_CARDS_PER_COLLECTION) {
      showNotice('err', `Maximum ${MAX_CARDS_PER_COLLECTION} cards per collection.`);
      return;
    }
    const card: HomeCollectionCard = {
      id: generateCollectionId('prd'),
      targetType: 'product',
      targetId: p.id,
      title: p.name.slice(0, 80),
      subtitle: (p.category || '').slice(0, 120),
      priceLabel: formatINR(p.price),
      imageUrl: isSafeCollectionImageUrl(p.imageUrl || p.galleryUrls?.[0])
        ? p.imageUrl || p.galleryUrls?.[0]
        : '',
      focalPoint: 'center',
    };
    setEditingCol({ ...editingCol, cards: [...editingCol.cards, card] });
  };

  const addServiceCard = (s: ServiceOffering) => {
    if (!editingCol) return;
    if (editingCol.cards.length >= MAX_CARDS_PER_COLLECTION) {
      showNotice('err', `Maximum ${MAX_CARDS_PER_COLLECTION} cards per collection.`);
      return;
    }
    const card: HomeCollectionCard = {
      id: generateCollectionId('srv'),
      targetType: 'service',
      targetId: s.id,
      title: s.name.slice(0, 80),
      subtitle: `${s.category || 'Service'} · ${s.durationMins} mins`.slice(0, 120),
      badge: 'Service',
      priceLabel: formatINR(s.price),
      focalPoint: 'center',
    };
    setEditingCol({ ...editingCol, cards: [...editingCol.cards, card] });
  };

  const addCustomCard = () => {
    if (!editingCol) return;
    if (editingCol.cards.length >= MAX_CARDS_PER_COLLECTION) {
      showNotice('err', `Maximum ${MAX_CARDS_PER_COLLECTION} cards per collection.`);
      return;
    }
    const card: HomeCollectionCard = {
      id: generateCollectionId('cst'),
      targetType: 'custom',
      title: 'Featured Highlight',
      subtitle: 'Tap to explore',
      focalPoint: 'center',
    };
    setEditingCol({ ...editingCol, cards: [...editingCol.cards, card] });
  };

  const handleUploadCardImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const idx = uploadTargetIdxRef.current;
    if (!file || idx === null || !editingCol) return;
    setUploadingCardIdx(idx);
    try {
      const dataUrl = await compressCollectionImageFile(file);
      const nextCards = editingCol.cards.map((c, i) =>
        i === idx ? { ...c, imageUrl: dataUrl } : c,
      );
      setEditingCol({ ...editingCol, cards: nextCards });
      showNotice('ok', 'Photo ready — click Save Collection to publish.');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingCardIdx(null);
      uploadTargetIdxRef.current = null;
    }
  };

  const updateCard = (idx: number, patch: Partial<HomeCollectionCard>) => {
    if (!editingCol) return;
    setEditingCol({
      ...editingCol,
      cards: editingCol.cards.map((c, i) => (i === idx ? { ...c, ...patch } : c)),
    });
  };

  const removeCard = (idx: number) => {
    if (!editingCol) return;
    setEditingCol({
      ...editingCol,
      cards: editingCol.cards.filter((_, i) => i !== idx),
    });
  };

  const activeCount = config.collections.filter((c) => c.enabled).length;

  return (
    <div className="space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => void handleUploadCardImage(e)}
      />

      {/* Master Header & Global Auto-Fit Controls */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-3.5 border-b border-stone-100 bg-stone-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-900 text-white flex items-center justify-center shrink-0">
              <LayoutGrid className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-bold text-stone-900">
                  Homepage Visual Collections Studio
                </h2>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    config.enabled && activeCount > 0
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-stone-200 text-stone-600'
                  }`}
                >
                  {config.enabled && activeCount > 0 ? `LIVE · ${activeCount} ON` : 'OFF'}
                </span>
              </div>
              <p className="text-[11px] text-stone-500">
                Showcase products and services on your homepage in multi-angle grids, carousels, 3D tilted decks, bento &amp; story bubbles with mobile/desktop auto-fit.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void persist(
                  { ...config, enabled: !config.enabled },
                  !config.enabled
                    ? 'Homepage Collections turned ON.'
                    : 'Homepage Collections turned OFF.',
                )
              }
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border ${
                config.enabled
                  ? 'bg-emerald-900 text-white border-emerald-900 hover:bg-emerald-950'
                  : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-100'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              {config.enabled ? 'Turn OFF' : 'Turn ON'}
            </button>

            <button
              type="button"
              disabled={saving || config.collections.length >= MAX_HOME_COLLECTIONS}
              onClick={() => {
                setIsCreatingNew(true);
                setEditingCol(makeEmptyCollection(config.collections.length));
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              New Collection
            </button>
          </div>
        </div>

        <div className="p-4 space-y-4">
          {notice && (
            <div
              className={`text-xs px-3 py-2 rounded-lg border flex items-center gap-2 ${
                notice.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{notice.text}</span>
            </div>
          )}

          {/* Global Auto-Fit & Placement */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="bg-stone-50 border border-stone-200 rounded-lg p-3 space-y-1">
              <label className="font-semibold text-stone-700 block">Homepage Position</label>
              <select
                value={config.position}
                onChange={(e) =>
                  void persist(
                    {
                      ...config,
                      position:
                        e.target.value === 'after_products' ? 'after_products' : 'below_hero',
                    },
                    'Homepage placement updated.',
                  )
                }
                className="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-md"
              >
                <option value="below_hero">Below Hero Banner</option>
                <option value="after_products">After Product Catalogue</option>
              </select>
            </div>

            <label className="bg-stone-50 border border-stone-200 rounded-lg p-3 flex items-center justify-between gap-2 cursor-pointer">
              <span className="inline-flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-emerald-800" />
                <span>
                  <strong className="text-stone-900 block">Mobile Auto-Fit</strong>
                  <span className="text-[10px] text-stone-500">
                    Auto-adjust columns, image crop &amp; swipe spacing
                  </span>
                </span>
              </span>
              <input
                type="checkbox"
                checked={config.mobileAutoFit}
                onChange={(e) =>
                  void persist(
                    { ...config, mobileAutoFit: e.target.checked },
                    `Mobile Auto-Fit ${e.target.checked ? 'enabled' : 'disabled'}.`,
                  )
                }
              />
            </label>

            <label className="bg-stone-50 border border-stone-200 rounded-lg p-3 flex items-center justify-between gap-2 cursor-pointer">
              <span className="inline-flex items-center gap-2">
                <Monitor className="w-4 h-4 text-emerald-800" />
                <span>
                  <strong className="text-stone-900 block">Desktop Auto-Fit</strong>
                  <span className="text-[10px] text-stone-500">
                    Balanced grid widths &amp; container alignment
                  </span>
                </span>
              </span>
              <input
                type="checkbox"
                checked={config.desktopAutoFit}
                onChange={(e) =>
                  void persist(
                    { ...config, desktopAutoFit: e.target.checked },
                    `Desktop Auto-Fit ${e.target.checked ? 'enabled' : 'disabled'}.`,
                  )
                }
              />
            </label>
          </div>

          {/* One-Click Auto Generator Bar */}
          <div className="bg-gradient-to-r from-emerald-50 to-amber-50/70 border border-emerald-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <Wand2 className="w-5 h-5 text-emerald-900 shrink-0" />
              <div>
                <p className="font-bold text-stone-900">Auto Collection Generator</p>
                <p className="text-[11px] text-stone-600">
                  Instantly build multi-angle collections from your {products.length} products &amp; {services.length} services.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={autoPreset}
                onChange={(e) => setAutoPreset(e.target.value as AutoGeneratorPreset)}
                className="px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg font-medium"
              >
                <option value="balanced">Balanced Mix (Recommended)</option>
                <option value="dynamic_3d">3D &amp; Tilted Multi-Angle</option>
                <option value="minimal_editorial">Minimal Editorial Masonry</option>
                <option value="mobile_compact">Mobile Compact Strip</option>
              </select>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleAutoGenerate('append')}
                className="px-3 py-1.5 rounded-lg border border-emerald-800 bg-white text-emerald-900 font-semibold hover:bg-emerald-50 inline-flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Add Generated
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleAutoGenerate('replace')}
                className="px-3 py-1.5 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-950 inline-flex items-center gap-1"
              >
                {saving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wand2 className="w-3.5 h-3.5" />
                )}
                Auto-Generate All
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Inline Editor for Adding / Editing a Collection */}
      {editingCol && (
        <form
          onSubmit={handleSaveEditor}
          className="bg-white border-2 border-emerald-900/30 rounded-xl p-4 sm:p-5 space-y-4 text-xs shadow-sm"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-100">
            <h3 className="text-sm font-bold text-stone-900">
              {isCreatingNew ? 'Create New Visual Collection' : `Edit Collection: ${editingCol.title}`}
            </h3>
            <button
              type="button"
              onClick={() => {
                setEditingCol(null);
                setIsCreatingNew(false);
              }}
              className="p-1 rounded hover:bg-stone-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-stone-700 mb-1">Collection Title *</label>
              <input
                type="text"
                required
                maxLength={80}
                value={editingCol.title}
                onChange={(e) => setEditingCol({ ...editingCol, title: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-stone-700 mb-1">Badge (Optional)</label>
              <input
                type="text"
                maxLength={32}
                value={editingCol.badge || ''}
                onChange={(e) => setEditingCol({ ...editingCol, badge: e.target.value })}
                placeholder="e.g. Trending / Lookbook"
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-stone-700 mb-1">Button Label</label>
              <input
                type="text"
                maxLength={40}
                value={editingCol.ctaLabel || ''}
                onChange={(e) => setEditingCol({ ...editingCol, ctaLabel: e.target.value })}
                placeholder="e.g. View All"
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-stone-700 mb-1">Subtitle</label>
              <input
                type="text"
                maxLength={140}
                value={editingCol.subtitle || ''}
                onChange={(e) => setEditingCol({ ...editingCol, subtitle: e.target.value })}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block font-semibold text-stone-700 mb-1">Layout Type</label>
              <select
                value={editingCol.layout}
                onChange={(e) =>
                  setEditingCol({ ...editingCol, layout: e.target.value as CollectionLayoutType })
                }
                className="w-full px-2.5 py-2 bg-white border border-stone-300 rounded-lg"
              >
                {COLLECTION_LAYOUT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-stone-700 mb-1">Visual Angle / Style</label>
              <select
                value={editingCol.angleStyle}
                onChange={(e) =>
                  setEditingCol({
                    ...editingCol,
                    angleStyle: e.target.value as CollectionAngleStyle,
                  })
                }
                className="w-full px-2.5 py-2 bg-white border border-stone-300 rounded-lg"
              >
                {COLLECTION_ANGLE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-stone-700 mb-1">Image Fit</label>
              <select
                value={editingCol.imageFit}
                onChange={(e) =>
                  setEditingCol({
                    ...editingCol,
                    imageFit: e.target.value as CollectionImageFit,
                  })
                }
                className="w-full px-2.5 py-2 bg-white border border-stone-300 rounded-lg"
              >
                <option value="auto">Auto-Fit (Smart)</option>
                <option value="cover">Cover (Edge-to-Edge)</option>
                <option value="contain">Contain (Full Product View)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-stone-700 mb-1">Aspect Ratio</label>
              <select
                value={editingCol.aspectRatio}
                onChange={(e) =>
                  setEditingCol({
                    ...editingCol,
                    aspectRatio: e.target.value as CollectionAspectRatio,
                  })
                }
                className="w-full px-2.5 py-2 bg-white border border-stone-300 rounded-lg"
              >
                <option value="auto">Auto-Fit</option>
                <option value="square">Square (1:1)</option>
                <option value="portrait">Portrait (3:4)</option>
                <option value="landscape">Landscape (4:3)</option>
                <option value="wide">Wide Banner (16:9)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-stone-700 mb-1">Color Theme</label>
              <select
                value={editingCol.accentTheme}
                onChange={(e) =>
                  setEditingCol({
                    ...editingCol,
                    accentTheme: e.target.value as CollectionAccentTheme,
                  })
                }
                className="w-full px-2.5 py-2 bg-white border border-stone-300 rounded-lg"
              >
                {(Object.keys(COLLECTION_THEME_MAP) as CollectionAccentTheme[]).map((t) => (
                  <option key={t} value={t}>
                    {COLLECTION_THEME_MAP[t].label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-center gap-1.5 pt-2">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingCol.mobileAutoFit}
                  onChange={(e) =>
                    setEditingCol({ ...editingCol, mobileAutoFit: e.target.checked })
                  }
                />
                <span className="font-medium text-stone-800">Mobile Auto-Fit</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingCol.desktopAutoFit}
                  onChange={(e) =>
                    setEditingCol({ ...editingCol, desktopAutoFit: e.target.checked })
                  }
                />
                <span className="font-medium text-stone-800">Desktop Auto-Fit</span>
              </label>
            </div>
          </div>

          {/* Collection Banner / Heading / CTA Custom Redirect Links */}
          <div className="bg-emerald-50/50 border border-emerald-200/80 rounded-xl p-3 space-y-2">
            <p className="font-bold text-emerald-950 text-[11px] inline-flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5" />
              Collection Redirect Links (Optional — https://, /page, or #section)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10px] font-semibold text-stone-700 mb-0.5">
                  Heading / Banner Click Link
                </label>
                <input
                  type="text"
                  maxLength={350}
                  value={editingCol.headerLinkUrl || ''}
                  onChange={(e) =>
                    setEditingCol({ ...editingCol, headerLinkUrl: e.target.value })
                  }
                  placeholder="https://... or #catalog"
                  className="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-md font-mono text-[10px]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold text-stone-700 mb-0.5">
                  CTA Button Click Link
                </label>
                <input
                  type="text"
                  maxLength={350}
                  value={editingCol.ctaLinkUrl || ''}
                  onChange={(e) =>
                    setEditingCol({ ...editingCol, ctaLinkUrl: e.target.value })
                  }
                  placeholder="https://... or #services"
                  className="w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-md font-mono text-[10px]"
                />
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer pt-3.5 text-[11px] font-medium text-stone-800">
                <input
                  type="checkbox"
                  checked={Boolean(editingCol.linkOpenInNewTab)}
                  onChange={(e) =>
                    setEditingCol({ ...editingCol, linkOpenInNewTab: e.target.checked })
                  }
                />
                Open collection links in new tab
              </label>
            </div>
          </div>

          {/* Add Cards / Pictures Picker */}
          <div className="border-t border-stone-200 pt-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-stone-900">
                Collection Pictures &amp; Items ({editingCol.cards.length}/{MAX_CARDS_PER_COLLECTION})
              </h4>
              <div className="flex items-center gap-1 bg-stone-100 p-0.5 rounded-lg text-[11px]">
                {(
                  [
                    ['product', 'Add Product'],
                    ['service', 'Add Service'],
                    ['custom', 'Custom Picture'],
                  ] as const
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setCardPickerTab(tab)}
                    className={`px-2.5 py-1 rounded-md font-semibold ${
                      cardPickerTab === tab ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {cardPickerTab === 'product' && (
              <div className="flex gap-2 overflow-x-auto pb-1.5">
                {products.slice(0, 24).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addProductCard(p)}
                    className="shrink-0 w-36 p-1.5 rounded-lg border border-stone-200 bg-stone-50 hover:border-emerald-700 hover:bg-emerald-50/40 text-left space-y-1"
                  >
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt={p.name}
                        className="w-full h-16 object-cover rounded"
                      />
                    ) : (
                      <div className="w-full h-16 bg-stone-200 rounded" />
                    )}
                    <p className="text-[10px] font-semibold text-stone-900 truncate">{p.name}</p>
                    <p className="text-[10px] font-mono text-emerald-900 font-bold">
                      + Add · {formatINR(p.price)}
                    </p>
                  </button>
                ))}
              </div>
            )}

            {cardPickerTab === 'service' && (
              <div className="flex gap-2 overflow-x-auto pb-1.5">
                {services.length === 0 ? (
                  <p className="text-[11px] text-stone-500">No services available yet.</p>
                ) : (
                  services.slice(0, 16).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => addServiceCard(s)}
                      className="shrink-0 w-40 p-2 rounded-lg border border-stone-200 bg-stone-50 hover:border-indigo-700 hover:bg-indigo-50/40 text-left space-y-1"
                    >
                      <div className="w-full h-12 rounded bg-gradient-to-br from-indigo-100 to-stone-100 flex items-center justify-center text-[10px] font-bold text-indigo-900">
                        {s.category || 'Service'}
                      </div>
                      <p className="text-[10px] font-semibold text-stone-900 truncate">{s.name}</p>
                      <p className="text-[10px] font-mono text-indigo-900 font-bold">
                        + Add · {formatINR(s.price)}
                      </p>
                    </button>
                  ))
                )}
              </div>
            )}

            {cardPickerTab === 'custom' && (
              <button
                type="button"
                onClick={addCustomCard}
                className="px-3 py-1.5 rounded-lg bg-stone-900 text-white font-semibold inline-flex items-center gap-1.5 hover:bg-stone-800"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                Add Custom Picture Card
              </button>
            )}

            {/* Existing cards list */}
            {editingCol.cards.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {editingCol.cards.map((card, idx) => (
                  <div
                    key={card.id}
                    className="border border-stone-200 rounded-lg p-2.5 bg-stone-50/60 flex gap-2.5"
                  >
                    <div className="w-20 shrink-0 space-y-1">
                      <div className="w-20 h-20 rounded-md overflow-hidden bg-stone-200 border border-stone-200">
                        {card.imageUrl ? (
                          <img
                            src={card.imageUrl}
                            alt={card.title}
                            className="w-full h-full object-cover"
                          />
                        ) : null}
                      </div>
                      <button
                        type="button"
                        disabled={uploadingCardIdx === idx}
                        onClick={() => {
                          uploadTargetIdxRef.current = idx;
                          fileInputRef.current?.click();
                        }}
                        className="w-full text-[10px] font-semibold py-1 rounded border border-stone-300 bg-white hover:bg-stone-100"
                      >
                        {uploadingCardIdx === idx ? 'Saving...' : 'Upload'}
                      </button>
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] uppercase font-bold text-stone-500">
                          {card.targetType}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeCard(idx)}
                          className="text-rose-600 hover:text-rose-800"
                          title="Remove card"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        maxLength={80}
                        value={card.title}
                        onChange={(e) => updateCard(idx, { title: e.target.value })}
                        placeholder="Card title"
                        className="w-full px-2 py-1 bg-white border border-stone-300 rounded text-[11px]"
                      />
                      <input
                        type="text"
                        value={card.imageUrl?.startsWith('data:') ? '' : card.imageUrl || ''}
                        onChange={(e) => updateCard(idx, { imageUrl: e.target.value.trim() })}
                        placeholder="Image HTTPS URL (or Upload)"
                        className="w-full px-2 py-1 bg-white border border-stone-300 rounded font-mono text-[10px]"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={card.focalPoint || 'center'}
                          onChange={(e) =>
                            updateCard(idx, {
                              focalPoint: e.target.value as CollectionCardFocal,
                            })
                          }
                          className="px-1.5 py-1 bg-white border border-stone-300 rounded text-[10px]"
                        >
                          <option value="center">Focus: Center</option>
                          <option value="top">Focus: Top</option>
                          <option value="bottom">Focus: Bottom</option>
                          <option value="left">Focus: Left</option>
                          <option value="right">Focus: Right</option>
                        </select>
                        <select
                          value={card.angleOverride || ''}
                          onChange={(e) =>
                            updateCard(idx, {
                              angleOverride: (e.target.value || undefined) as
                                | CollectionAngleStyle
                                | undefined,
                            })
                          }
                          className="px-1.5 py-1 bg-white border border-stone-300 rounded text-[10px]"
                        >
                          <option value="">Angle: Collection Default</option>
                          {COLLECTION_ANGLE_OPTIONS.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Per-Card Custom Redirect Links */}
                      <div className="pt-1.5 border-t border-stone-200/80 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-emerald-900 inline-flex items-center gap-1">
                            <Link2 className="w-3 h-3" />
                            Custom Redirect Links
                          </span>
                          <label className="inline-flex items-center gap-1 text-[10px] text-stone-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(card.openInNewTab)}
                              onChange={(e) =>
                                updateCard(idx, { openInNewTab: e.target.checked })
                              }
                            />
                            New tab
                          </label>
                        </div>
                        <input
                          type="text"
                          maxLength={350}
                          value={card.linkUrl || ''}
                          onChange={(e) => updateCard(idx, { linkUrl: e.target.value })}
                          placeholder="Default Card Link (https://, /page, #catalog)"
                          className={`w-full px-2 py-1 bg-white border rounded font-mono text-[10px] ${
                            !isValidRedirectUrlInput(card.linkUrl)
                              ? 'border-rose-400 text-rose-700'
                              : 'border-stone-300'
                          }`}
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                          <input
                            type="text"
                            maxLength={350}
                            value={card.imageLinkUrl || ''}
                            onChange={(e) => updateCard(idx, { imageLinkUrl: e.target.value })}
                            placeholder="Image/Banner Link (optional)"
                            className={`w-full px-2 py-1 bg-white border rounded font-mono text-[10px] ${
                              !isValidRedirectUrlInput(card.imageLinkUrl)
                                ? 'border-rose-400 text-rose-700'
                                : 'border-stone-300'
                            }`}
                          />
                          <input
                            type="text"
                            maxLength={350}
                            value={card.textLinkUrl || ''}
                            onChange={(e) => updateCard(idx, { textLinkUrl: e.target.value })}
                            placeholder="Title/Text Link (optional)"
                            className={`w-full px-2 py-1 bg-white border rounded font-mono text-[10px] ${
                              !isValidRedirectUrlInput(card.textLinkUrl)
                                ? 'border-rose-400 text-rose-700'
                                : 'border-stone-300'
                            }`}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-stone-200">
            <button
              type="button"
              onClick={() => {
                setEditingCol(null);
                setIsCreatingNew(false);
              }}
              className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-stone-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 rounded-lg bg-emerald-900 text-white font-semibold hover:bg-emerald-950 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {isCreatingNew ? 'Create Collection' : 'Save Collection'}
            </button>
          </div>
        </form>
      )}

      {/* Existing Collections Management List */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-2.5">
        <h3 className="text-xs font-bold text-stone-800 uppercase tracking-wide">
          Saved Collections ({config.collections.length}/{MAX_HOME_COLLECTIONS})
        </h3>

        {config.collections.length === 0 ? (
          <div className="border border-dashed border-stone-300 rounded-xl p-6 text-center text-xs text-stone-500 space-y-2">
            <p className="font-semibold text-stone-700">No homepage collections created yet</p>
            <p>Use &ldquo;Auto-Generate All&rdquo; above to create ready-made multi-angle collections from your products and services in one click.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {config.collections.map((col, idx) => (
              <div
                key={col.id}
                className={`rounded-xl border p-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
                  col.enabled ? 'border-stone-200 bg-white' : 'border-stone-200 bg-stone-50 opacity-75'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-stone-900">{col.title}</span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        col.enabled
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {col.enabled ? 'ON' : 'OFF'}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-stone-100 text-stone-700 font-medium capitalize">
                      {col.layout.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-50 text-amber-900 font-medium capitalize">
                      {col.angleStyle.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] text-stone-500">
                      {col.cards.length} item(s)
                    </span>
                  </div>
                  {col.subtitle && <p className="text-[11px] text-stone-500 truncate">{col.subtitle}</p>}
                </div>

                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  <button
                    type="button"
                    disabled={saving || idx === 0}
                    onClick={() => void handleMoveCollection(idx, -1)}
                    className="p-1.5 rounded border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40"
                    title="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={saving || idx === config.collections.length - 1}
                    onClick={() => void handleMoveCollection(idx, 1)}
                    className="p-1.5 rounded border border-stone-200 bg-white hover:bg-stone-100 disabled:opacity-40"
                    title="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleToggleCollection(col)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border ${
                      col.enabled
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-white text-stone-800 border-stone-300'
                    }`}
                  >
                    <Power className="w-3 h-3" />
                    {col.enabled ? 'OFF' : 'ON'}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleDuplicate(col)}
                    className="px-2 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-700"
                    title="Duplicate"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setIsCreatingNew(false);
                      setEditingCol(JSON.parse(JSON.stringify(col)) as HomeCollectionItem);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 font-semibold inline-flex items-center gap-1"
                  >
                    <Pencil className="w-3 h-3" />
                    Edit
                  </button>
                  {confirmDeleteId !== col.id ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setConfirmDeleteId(col.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 font-semibold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                      <span className="text-[10px] text-rose-800 font-medium">Delete?</span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleDelete(col)}
                        className="px-2 py-0.5 rounded bg-rose-700 text-white text-[10px] font-semibold"
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-0.5 rounded border border-stone-300 bg-white text-[10px]"
                      >
                        No
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Responsive Preview (Desktop / Mobile Auto-Fit) */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 border-b border-stone-100 bg-stone-50 flex items-center justify-between gap-2">
          <p className="text-xs font-bold text-stone-800">
            Live Homepage Preview ({previewMode === 'mobile' ? 'Mobile Auto-Fit 390px' : 'Desktop Auto-Fit'})
          </p>
          <div className="flex items-center gap-1 bg-stone-200/70 p-0.5 rounded-lg text-[11px]">
            <button
              type="button"
              onClick={() => setPreviewMode('desktop')}
              className={`px-2.5 py-1 rounded-md font-semibold inline-flex items-center gap-1 ${
                previewMode === 'desktop' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode('mobile')}
              className={`px-2.5 py-1 rounded-md font-semibold inline-flex items-center gap-1 ${
                previewMode === 'mobile' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              Mobile
            </button>
          </div>
        </div>
        <div className="p-4 bg-stone-100/70">
          <div
            className={
              previewMode === 'mobile'
                ? 'mx-auto w-[390px] max-w-full bg-white border-4 border-stone-900 rounded-[28px] p-3 shadow-lg max-h-[620px] overflow-y-auto'
                : 'bg-white border border-stone-200 rounded-xl p-2'
            }
          >
            <StorefrontCollectionsStrip
              config={{
                ...config,
                enabled: true,
                collections: editingCol
                  ? isCreatingNew
                    ? [...config.collections, editingCol]
                    : config.collections.map((c) => (c.id === editingCol.id ? editingCol : c))
                  : config.collections,
              }}
              products={products}
              services={services}
              previewMode={previewMode}
              showEmptyHint
            />
          </div>
        </div>
      </div>
    </div>
  );
}
