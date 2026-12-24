import React, { useEffect, useState } from 'react';
import {
  Check,
  ImagePlus,
  Link2,
  Maximize2,
  RotateCcw,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import type {
  PublicStoreSettings,
  StoreLogoFit,
  StoreLogoShape,
} from '../types/commerce';
import {
  generatePresetBrandLogo,
  loadLogoSourceImage,
  type AiLogoGeometry,
  type PresetLogoStyle,
  renderAiGeometryToLogoDataUrl,
  trimAndFitLogoCanvas,
  uploadLogoPngDataUrl,
} from '../utils/logoGenerator';
import { StoreBrandLogo } from './StoreBrandLogo';

interface LogoStudioModalProps {
  isOpen: boolean;
  settings: PublicStoreSettings;
  onClose: () => void;
  onSaveLogo: (
    patch: Pick<
      PublicStoreSettings,
      'storeLogoUrl' | 'storeLogoFit' | 'storeLogoShape' | 'storeLogoShowText'
    >,
  ) => Promise<void>;
}

const PRESET_STYLES: Array<{
  id: PresetLogoStyle;
  label: string;
  desc: string;
  chipClass: string;
}> = [
  {
    id: 'emerald_crest',
    label: 'Emerald Crest',
    desc: 'Gold diamond & deep emerald',
    chipClass: 'bg-emerald-900 text-amber-300 border-emerald-700',
  },
  {
    id: 'heritage_brass',
    label: 'Heritage Brass',
    desc: 'Warm spice & craft emblem',
    chipClass: 'bg-amber-900 text-amber-100 border-amber-700',
  },
  {
    id: 'modern_wordmark',
    label: 'Modern Dark',
    desc: 'Sleek charcoal & mint line',
    chipClass: 'bg-stone-900 text-emerald-300 border-stone-700',
  },
  {
    id: 'minimal_monogram',
    label: 'Minimal Stone',
    desc: 'Clean ivory studio badge',
    chipClass: 'bg-stone-100 text-emerald-900 border-stone-300',
  },
];

export function LogoStudioModal({
  isOpen,
  settings,
  onClose,
  onSaveLogo,
}: LogoStudioModalProps) {
  const [logoUrl, setLogoUrl] = useState(settings.storeLogoUrl || '');
  const [fit, setFit] = useState<StoreLogoFit>(settings.storeLogoFit || 'contain');
  const [shape, setShape] = useState<StoreLogoShape>(settings.storeLogoShape || 'square');
  const [showText, setShowText] = useState(settings.storeLogoShowText !== false);

  const [themeHint, setThemeHint] = useState('');
  const [pasteUrl, setPasteUrl] = useState('');
  const [busyMessage, setBusyMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [rationale, setRationale] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLogoUrl(settings.storeLogoUrl || '');
    setFit(settings.storeLogoFit || 'contain');
    setShape(settings.storeLogoShape || 'square');
    setShowText(settings.storeLogoShowText !== false);
    setErrorMsg('');
    setRationale('');
  }, [isOpen, settings]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isBusy = Boolean(busyMessage) || saving;

  const applyAndUploadDataUrl = async (dataUrl: string, prefix: string) => {
    setBusyMessage('Auto-fitting logo and uploading...');
    try {
      const uploadedUrl = await uploadLogoPngDataUrl(dataUrl, prefix);
      setLogoUrl(uploadedUrl);
    } finally {
      setBusyMessage('');
    }
  };

  const handleGenerateAiLogo = async () => {
    setErrorMsg('');
    setRationale('');
    setBusyMessage('Designing custom geometric brand logo...');
    try {
      const res = await fetch('/api/logo/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storeName: settings.storeName,
          themeHint: themeHint.trim(),
          shape,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<AiLogoGeometry> & {
        error?: string;
      };
      if (!res.ok || !data.paths) {
        throw new Error(data.error || 'Could not auto-generate AI logo right now.');
      }
      const rawDataUrl = renderAiGeometryToLogoDataUrl({
        geometry: data as AiLogoGeometry,
        storeName: settings.storeName,
        shape,
      });
      const uploadedUrl = await uploadLogoPngDataUrl(rawDataUrl, 'ai-logo');
      setLogoUrl(uploadedUrl);
      setRationale(data.rationale || 'AI geometric emblem auto-fitted to header corner.');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to generate AI brand logo right now.',
      );
    } finally {
      setBusyMessage('');
    }
  };

  const handleGeneratePreset = async (style: PresetLogoStyle) => {
    setErrorMsg('');
    setRationale('');
    try {
      const dataUrl = generatePresetBrandLogo({
        storeName: settings.storeName,
        style,
        shape,
      });
      await applyAndUploadDataUrl(dataUrl, `logo-${style}`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not apply preset logo.');
      setBusyMessage('');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg('');
    setRationale('');
    setBusyMessage('Trimming whitespace & fitting logo to corner slot...');

    try {
      const fileDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected logo file.'));
        reader.readAsDataURL(file);
      });
      const img = await loadLogoSourceImage(fileDataUrl);
      const fittedDataUrl = trimAndFitLogoCanvas(img, { shape, fit });
      const uploadedUrl = await uploadLogoPngDataUrl(fittedDataUrl, 'brand-logo');
      setLogoUrl(uploadedUrl);
      setRationale('Excess background margins trimmed & fitted cleanly to header box.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Logo upload failed.');
    } finally {
      setBusyMessage('');
    }
  };

  const handleImportUrl = async () => {
    const target = pasteUrl.trim();
    if (!target) return;
    setErrorMsg('');
    setRationale('');
    setBusyMessage('Fetching & auto-fitting logo from URL...');
    try {
      const img = await loadLogoSourceImage(target);
      const fittedDataUrl = trimAndFitLogoCanvas(img, { shape, fit });
      const uploadedUrl = await uploadLogoPngDataUrl(fittedDataUrl, 'url-logo');
      setLogoUrl(uploadedUrl);
      setPasteUrl('');
      setRationale('Logo imported, auto-trimmed, and saved to local assets.');
    } catch {
      if (/^https?:\/\//i.test(target) && target.length <= 500) {
        setLogoUrl(target);
        setPasteUrl('');
        setRationale('Linked direct logo URL with CSS corner-area auto-fit.');
      } else {
        setErrorMsg('Unable to import logo from that URL. Try uploading PNG/JPG/SVG.');
      }
    } finally {
      setBusyMessage('');
    }
  };

  const handleRefitCurrentLogo = async () => {
    if (!logoUrl) return;
    setErrorMsg('');
    setBusyMessage('Re-cropping and centering inside corner area...');
    try {
      const img = await loadLogoSourceImage(logoUrl);
      const fittedDataUrl = trimAndFitLogoCanvas(img, { shape, fit });
      const uploadedUrl = await uploadLogoPngDataUrl(fittedDataUrl, 'refit-logo');
      setLogoUrl(uploadedUrl);
      setRationale('Logo re-centered and fitted to selected corner dimensions.');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Could not re-crop current logo automatically.',
      );
    } finally {
      setBusyMessage('');
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg('');
    try {
      await onSaveLogo({
        storeLogoUrl: logoUrl.trim().slice(0, 500),
        storeLogoFit: fit,
        storeLogoShape: shape,
        storeLogoShowText: showText,
      });
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save logo settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="logo-studio-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-white border border-stone-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-900 text-white flex items-center justify-center">
              <ImagePlus className="w-4 h-4" />
            </div>
            <div>
              <h3 id="logo-studio-title" className="text-sm font-bold text-stone-900">
                Top-Left Brand Logo Studio
              </h3>
              <p className="text-[11px] text-stone-500">
                Auto-generate, upload, trim margins &amp; fit cleanly in header corner
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Logo Studio"
            className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/70"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Live Top-Left Header Corner Preview */}
          <div className="rounded-xl border border-stone-200 bg-[#F9F9F8] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-stone-500 uppercase tracking-wide">
                Live Top-Left Header Preview
              </span>
              {logoUrl && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleRefitCurrentLogo}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 disabled:opacity-50"
                >
                  <Maximize2 className="w-3 h-3" />
                  Auto-Trim &amp; Fit
                </button>
              )}
            </div>

            <div className="h-16 px-4 bg-white border border-stone-200 rounded-lg flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <StoreBrandLogo
                  storeName={settings.storeName}
                  logoUrl={logoUrl}
                  fit={fit}
                  shape={shape}
                  size="header"
                />
                {(showText || !logoUrl) && (
                  <span className="text-lg font-bold tracking-tight text-stone-900 truncate">
                    {settings.storeName}
                  </span>
                )}
              </div>
              <div className="hidden sm:flex items-center gap-4 text-[11px] font-medium text-stone-400">
                <span>Shop</span>
                <span>Services</span>
                <span>Track Order</span>
              </div>
            </div>

            {rationale && (
              <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1.5">
                {rationale}
              </p>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          {busyMessage && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 animate-pulse shrink-0" />
              <span>{busyMessage}</span>
            </div>
          )}

          {/* Section 1: Auto-Generate Brand Logo */}
          <div className="border border-stone-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5 text-emerald-800" />
                Auto-Generate Brand Logo
              </h4>
              <span className="text-[11px] text-stone-500">
                Auto-sized for {shape} corner slot
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={themeHint}
                onChange={(e) => setThemeHint(e.target.value)}
                placeholder="Business vibe e.g. brassware, organic spices, modern electronics..."
                className="flex-1 px-3 py-2 text-xs border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-700"
              />
              <button
                type="button"
                disabled={isBusy}
                onClick={handleGenerateAiLogo}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-900 rounded-lg hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                AI Generate Logo
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {PRESET_STYLES.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleGeneratePreset(preset.id)}
                  className="p-2.5 rounded-lg border border-stone-200 hover:border-emerald-700 text-left transition-colors disabled:opacity-50 bg-white"
                >
                  <span
                    className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded border mb-1.5 ${preset.chipClass}`}
                  >
                    {preset.label}
                  </span>
                  <p className="text-[11px] text-stone-500 leading-snug">{preset.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Section 2: Upload Logo or Paste URL */}
          <div className="border border-stone-200 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5 text-emerald-800" />
              Upload Logo or Import from URL (Auto-Trims Empty Margins)
            </h4>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <label className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-stone-800 bg-stone-100 border border-stone-300 rounded-lg hover:bg-stone-200 cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                Upload PNG / JPG / SVG
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleFileChange}
                  disabled={isBusy}
                  className="hidden"
                />
              </label>

              <div className="flex-1 flex gap-2">
                <div className="relative flex-1">
                  <Link2 className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={pasteUrl}
                    onChange={(e) => setPasteUrl(e.target.value)}
                    placeholder="https://example.com/logo.png"
                    className="w-full pl-8 pr-3 py-2 text-xs border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
                <button
                  type="button"
                  disabled={isBusy || !pasteUrl.trim()}
                  onClick={handleImportUrl}
                  className="px-3 py-2 text-xs font-semibold bg-stone-900 text-white rounded-lg hover:bg-stone-800 disabled:opacity-40 whitespace-nowrap"
                >
                  Auto-Fit URL
                </button>
              </div>
            </div>
          </div>

          {/* Section 3: Area Fit & Slot Shape Controls */}
          <div className="border border-stone-200 rounded-xl p-4 space-y-3 text-xs">
            <h4 className="font-bold text-stone-900">Corner Area Fit &amp; Shape</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-stone-500 mb-1.5">Slot Shape</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'square', label: 'Square' },
                      { id: 'circle', label: 'Circle' },
                      { id: 'wide', label: 'Wide Mark' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setShape(item.id)}
                      className={`py-1.5 px-2 rounded-md border font-medium transition-colors ${
                        shape === item.id
                          ? 'bg-emerald-900 text-white border-emerald-900'
                          : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-stone-500 mb-1.5">Image Scaling in Area</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFit('contain')}
                    className={`py-1.5 px-2 rounded-md border font-medium transition-colors ${
                      fit === 'contain'
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    Contain (Full Logo)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFit('cover')}
                    className={`py-1.5 px-2 rounded-md border font-medium transition-colors ${
                      fit === 'cover'
                        ? 'bg-emerald-900 text-white border-emerald-900'
                        : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    Fill Box (Crop)
                  </button>
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showText}
                onChange={(e) => setShowText(e.target.checked)}
              />
              <span className="text-stone-700">
                Show store name text beside logo (great for Square/Circle icons; uncheck for Wide Wordmarks)
              </span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-stone-200 bg-stone-50 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setLogoUrl('');
              setShape('square');
              setFit('contain');
              setShowText(true);
              setRationale('Reset to automatic monogram emblem.');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 rounded-lg hover:bg-stone-200/70"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Use Auto Monogram
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-stone-700 border border-stone-300 bg-white rounded-lg hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-900 rounded-lg hover:bg-emerald-950 disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Logo to Header'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
