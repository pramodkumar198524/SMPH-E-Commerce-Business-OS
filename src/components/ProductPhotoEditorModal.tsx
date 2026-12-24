import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Eraser,
  FlipHorizontal2,
  Loader2,
  Paintbrush,
  RotateCcw,
  RotateCw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Square,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { authFetch } from '../utils/authFetch';
import {
  BackdropStyle,
  computeAutoEnhanceValues,
  computeSmartBgAlphaMask,
  DEFAULT_PHOTO_ADJUSTMENTS,
  loadEditableImage,
  PhotoAdjustmentState,
  renderEditedProductCanvas,
} from '../utils/photoEditor';

interface ProductPhotoEditorModalProps {
  isOpen: boolean;
  initialImageSrc: string;
  productName?: string;
  onClose: () => void;
  onApplyImageUrl: (savedUrl: string, previewDataUrl?: string) => void;
}

type ToolMode = 'view' | 'eyedropper' | 'erase' | 'restore';

export const ProductPhotoEditorModal: React.FC<ProductPhotoEditorModalProps> = ({
  isOpen,
  initialImageSrc,
  productName,
  onClose,
  onApplyImageUrl,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const alphaMaskRef = useRef<Uint8Array | null>(null);
  const seedPointsRef = useRef<Array<{ x: number; y: number }>>([]);
  const isDrawingRef = useRef(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [bgRemoved, setBgRemoved] = useState(false);
  const [bgTolerance, setBgTolerance] = useState(32);
  const [bgFeather, setBgFeather] = useState(1);
  const [toolMode, setToolMode] = useState<ToolMode>('view');
  const [brushSize, setBrushSize] = useState(22);
  const [adjustments, setAdjustments] = useState<PhotoAdjustmentState>(DEFAULT_PHOTO_ADJUSTMENTS);
  const [hasImage, setHasImage] = useState(false);

  const redraw = useCallback(() => {
    const base = baseCanvasRef.current;
    const out = displayCanvasRef.current;
    if (!base || !out) return;
    renderEditedProductCanvas(base, alphaMaskRef.current, adjustments, out);
  }, [adjustments]);

  useEffect(() => {
    if (hasImage) {
      redraw();
    }
  }, [hasImage, redraw]);

  const loadSourceIntoEditor = useCallback(async (src: string) => {
    if (!src.trim()) return;
    setLoading(true);
    setError('');
    setBgRemoved(false);
    setToolMode('view');
    seedPointsRef.current = [];
    alphaMaskRef.current = null;
    setAdjustments(DEFAULT_PHOTO_ADJUSTMENTS);

    try {
      const img = await loadEditableImage(src);
      // Scale cleanly to max 960px on longest side for fast pixel editing + crisp e-commerce display
      const maxDim = 960;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round((img.naturalWidth || 500) * scale));
      const h = Math.max(1, Math.round((img.naturalHeight || 500) * scale));

      const base = document.createElement('canvas');
      base.width = w;
      base.height = h;
      const ctx = base.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');
      ctx.drawImage(img, 0, 0, w, h);

      baseCanvasRef.current = base;
      setHasImage(true);
      requestAnimationFrame(() => {
        if (displayCanvasRef.current) {
          renderEditedProductCanvas(base, null, DEFAULT_PHOTO_ADJUSTMENTS, displayCanvasRef.current);
        }
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to open this photo in editor.');
      setHasImage(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && initialImageSrc) {
      void loadSourceIntoEditor(initialImageSrc);
    }
  }, [isOpen, initialImageSrc, loadSourceIntoEditor]);

  const handleUploadNewPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void loadSourceIntoEditor(reader.result);
      }
    };
    reader.readAsDataURL(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const runBackgroundRemoval = useCallback(
    (tol = bgTolerance, feath = bgFeather, seeds = seedPointsRef.current) => {
      const base = baseCanvasRef.current;
      if (!base) return;
      const ctx = base.getContext('2d');
      if (!ctx) return;
      const imgData = ctx.getImageData(0, 0, base.width, base.height);
      alphaMaskRef.current = computeSmartBgAlphaMask(imgData, tol, feath, seeds);
      setBgRemoved(true);
      redraw();
    },
    [bgTolerance, bgFeather, redraw],
  );

  const handleAutoCorrect = () => {
    const base = baseCanvasRef.current;
    if (!base) return;
    const ctx = base.getContext('2d');
    if (!ctx) return;
    const enhanced = computeAutoEnhanceValues(ctx.getImageData(0, 0, base.width, base.height));
    setAdjustments((prev) => ({
      ...prev,
      brightness: enhanced.brightness,
      contrast: enhanced.contrast,
      saturation: enhanced.saturation,
      sharpness: enhanced.sharpness,
    }));
  };

  const handleResetAll = () => {
    alphaMaskRef.current = null;
    seedPointsRef.current = [];
    setBgRemoved(false);
    setToolMode('view');
    setAdjustments(DEFAULT_PHOTO_ADJUSTMENTS);
  };

  const mapCanvasEventToBaseCoords = (e: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } | null => {
    const base = baseCanvasRef.current;
    const out = displayCanvasRef.current;
    if (!base || !out) return null;

    const rect = out.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;

    // Position in output canvas pixels
    const outX = ((e.clientX - rect.left) / rect.width) * out.width;
    const outY = ((e.clientY - rect.top) / rect.height) * out.height;

    // Invert square padding + rotation + flip back to baseCanvas coords
    const paddingScale = adjustments.squareFit ? 0.92 : 1;
    let dx = (outX - out.width / 2) / (adjustments.flipH ? -paddingScale : paddingScale);
    let dy = (outY - out.height / 2) / paddingScale;

    const rad = (-adjustments.rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const rx = dx * cos - dy * sin;
    const ry = dx * sin + dy * cos;

    const bx = Math.round(rx + base.width / 2);
    const by = Math.round(ry + base.height / 2);
    if (bx < 0 || bx >= base.width || by < 0 || by >= base.height) return null;
    return { x: bx, y: by };
  };

  const paintBrushAt = (bx: number, by: number, erase: boolean) => {
    const base = baseCanvasRef.current;
    if (!base) return;
    if (!alphaMaskRef.current) {
      const mask = new Uint8Array(base.width * base.height);
      mask.fill(255);
      alphaMaskRef.current = mask;
    }
    const mask = alphaMaskRef.current;
    const r = Math.max(4, Math.round(brushSize));
    const rSq = r * r;
    const val = erase ? 0 : 255;

    for (let y = Math.max(0, by - r); y <= Math.min(base.height - 1, by + r); y++) {
      for (let x = Math.max(0, bx - r); x <= Math.min(base.width - 1, bx + r); x++) {
        const dx = x - bx;
        const dy = y - by;
        if (dx * dx + dy * dy <= rSq) {
          mask[y * base.width + x] = val;
        }
      }
    }
    setBgRemoved(true);
    redraw();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const coords = mapCanvasEventToBaseCoords(e);
    if (!coords) return;

    if (toolMode === 'eyedropper') {
      seedPointsRef.current = [...seedPointsRef.current, coords];
      runBackgroundRemoval(bgTolerance, bgFeather, seedPointsRef.current);
      return;
    }

    if (toolMode === 'erase' || toolMode === 'restore') {
      isDrawingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      paintBrushAt(coords.x, coords.y, toolMode === 'erase');
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || (toolMode !== 'erase' && toolMode !== 'restore')) return;
    const coords = mapCanvasEventToBaseCoords(e);
    if (coords) {
      paintBrushAt(coords.x, coords.y, toolMode === 'erase');
    }
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
  };

  const exportDataUrl = (): string => {
    const out = displayCanvasRef.current;
    if (!out) return '';
    // Keep PNG when background is transparent, or compact WebP/PNG when solid backdrop
    return out.toDataURL('image/png');
  };

  const handleDownloadPng = () => {
    const dataUrl = exportDataUrl();
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${(productName || 'product-photo').replace(/[^a-zA-Z0-9_-]/g, '_')}-edited.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSaveToProduct = async () => {
    const dataUrl = exportDataUrl();
    if (!dataUrl) return;
    setSaving(true);
    setError('');
    try {
      const res = await authFetch('/api/media/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: dataUrl,
          filenamePrefix: productName || 'product',
        }),
      });
      const json = await res.json();
      if (!res.ok || !json?.url) {
        throw new Error(json?.error || 'Could not save edited photo.');
      }
      onApplyImageUrl(json.url, dataUrl);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save edited product photo.');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-5">
      <div className="bg-white rounded-2xl border border-stone-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-emerald-800" />
              Photo Studio &amp; Background Remover
            </h3>
            <p className="text-[11px] text-stone-500">
              Remove background, fix lighting/colors, crop square, and apply straight to your product.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadNewPhoto}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border border-stone-300 rounded-lg hover:bg-stone-50 text-stone-700"
            >
              <Upload className="w-3.5 h-3.5" />
              Change Photo
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-stone-500 hover:text-stone-900 rounded-lg hover:bg-stone-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Canvas Workspace */}
          <div className="lg:col-span-7 bg-stone-100 p-4 flex flex-col items-center justify-center min-h-[320px] relative border-b lg:border-b-0 lg:border-r border-stone-200">
            {loading ? (
              <div className="flex flex-col items-center gap-2 text-stone-600 text-xs">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-800" />
                <span>Loading photo into studio...</span>
              </div>
            ) : error && !hasImage ? (
              <div className="max-w-sm text-center space-y-3 p-4 bg-white rounded-xl border border-red-200">
                <p className="text-xs text-red-700">{error}</p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-stone-900 text-white text-xs font-semibold rounded-lg"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Photo File
                </button>
              </div>
            ) : (
              <div
                className="relative rounded-xl overflow-hidden shadow-inner border border-stone-300 flex items-center justify-center"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #e5e5e5 25%, transparent 25%), linear-gradient(-45deg, #e5e5e5 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e5e5e5 75%), linear-gradient(-45deg, transparent 75%, #e5e5e5 75%)',
                  backgroundSize: '18px 18px',
                  backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0px',
                  backgroundColor: '#f7f7f7',
                }}
              >
                <canvas
                  ref={displayCanvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  className={`max-w-full max-h-[420px] object-contain touch-none ${
                    toolMode === 'eyedropper'
                      ? 'cursor-crosshair'
                      : toolMode === 'erase' || toolMode === 'restore'
                        ? 'cursor-cell'
                        : 'cursor-default'
                  }`}
                />
              </div>
            )}

            {toolMode !== 'view' && hasImage && (
              <p className="mt-2.5 text-[11px] font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                {toolMode === 'eyedropper'
                  ? 'Tap any background area on the photo to remove that color.'
                  : toolMode === 'erase'
                    ? 'Drag on the photo to manually erase leftover background.'
                    : 'Drag on the photo to restore parts of the product.'}
              </p>
            )}
          </div>

          {/* Editing Controls */}
          <div className="lg:col-span-5 p-4 space-y-4 overflow-y-auto">
            {error && hasImage && (
              <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-[11px] text-red-700">
                {error}
              </div>
            )}

            {/* Background Removal Section */}
            <div className="p-3.5 bg-stone-50 border border-stone-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                  <Scissors className="w-3.5 h-3.5 text-emerald-800" />
                  Background Removal
                </h4>
                <button
                  type="button"
                  disabled={!hasImage}
                  onClick={() => runBackgroundRemoval()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-900 text-white text-[11px] font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-40"
                >
                  <Wand2 className="w-3 h-3" />
                  {bgRemoved ? 'Re-Run Remove BG' : '1-Click Remove BG'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-[11px]">
                <label className="space-y-1">
                  <span className="flex justify-between text-stone-600">
                    <span>Sensitivity</span>
                    <span className="font-mono">{bgTolerance}</span>
                  </span>
                  <input
                    type="range"
                    min={10}
                    max={85}
                    value={bgTolerance}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setBgTolerance(val);
                      if (bgRemoved) runBackgroundRemoval(val, bgFeather);
                    }}
                    className="w-full accent-emerald-800"
                  />
                </label>
                <label className="space-y-1">
                  <span className="flex justify-between text-stone-600">
                    <span>Edge Smooth</span>
                    <span className="font-mono">{bgFeather}</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={3}
                    value={bgFeather}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setBgFeather(val);
                      if (bgRemoved) runBackgroundRemoval(bgTolerance, val);
                    }}
                    className="w-full accent-emerald-800"
                  />
                </label>
              </div>

              {/* Touch-up tools */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setToolMode(toolMode === 'eyedropper' ? 'view' : 'eyedropper')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                    toolMode === 'eyedropper'
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'bg-white text-stone-700 border-stone-300'
                  }`}
                >
                  <Wand2 className="w-3 h-3" />
                  Tap BG Area
                </button>
                <button
                  type="button"
                  onClick={() => setToolMode(toolMode === 'erase' ? 'view' : 'erase')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                    toolMode === 'erase'
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'bg-white text-stone-700 border-stone-300'
                  }`}
                >
                  <Eraser className="w-3 h-3" />
                  Erase Brush
                </button>
                <button
                  type="button"
                  onClick={() => setToolMode(toolMode === 'restore' ? 'view' : 'restore')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                    toolMode === 'restore'
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'bg-white text-stone-700 border-stone-300'
                  }`}
                >
                  <Paintbrush className="w-3 h-3" />
                  Restore Brush
                </button>
              </div>

              {(toolMode === 'erase' || toolMode === 'restore') && (
                <label className="block text-[11px] text-stone-600 space-y-1">
                  <span className="flex justify-between">
                    <span>Brush Size</span>
                    <span className="font-mono">{brushSize}px</span>
                  </span>
                  <input
                    type="range"
                    min={6}
                    max={60}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="w-full accent-emerald-800"
                  />
                </label>
              )}

              {/* Backdrop options */}
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-stone-600">Backdrop After Removal</span>
                <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                  {(
                    [
                      ['transparent', 'Transparent'],
                      ['white', 'Pure White'],
                      ['cream', 'Warm Cream'],
                      ['studio', 'Studio Glow'],
                    ] as Array<[BackdropStyle, string]>
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAdjustments((prev) => ({ ...prev, backdrop: val }))}
                      className={`py-1.5 px-1.5 rounded-md border font-medium ${
                        adjustments.backdrop === val
                          ? 'bg-emerald-900 text-white border-emerald-900'
                          : 'bg-white text-stone-700 border-stone-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Color, Lighting & Geometry Correction */}
            <div className="p-3.5 bg-white border border-stone-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-800" />
                  Photo Edit &amp; Correction
                </h4>
                <button
                  type="button"
                  disabled={!hasImage}
                  onClick={handleAutoCorrect}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-stone-900 text-white text-[11px] font-semibold rounded-md hover:bg-stone-800 disabled:opacity-40"
                >
                  <Sparkles className="w-3 h-3" />
                  Auto Correct
                </button>
              </div>

              <div className="space-y-2 text-[11px]">
                <label className="block space-y-0.5">
                  <span className="flex justify-between text-stone-600">
                    <span>Brightness</span>
                    <span className="font-mono">{adjustments.brightness}</span>
                  </span>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={adjustments.brightness}
                    onChange={(e) =>
                      setAdjustments((prev) => ({ ...prev, brightness: Number(e.target.value) }))
                    }
                    className="w-full accent-emerald-800"
                  />
                </label>

                <label className="block space-y-0.5">
                  <span className="flex justify-between text-stone-600">
                    <span>Contrast</span>
                    <span className="font-mono">{adjustments.contrast}</span>
                  </span>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={adjustments.contrast}
                    onChange={(e) =>
                      setAdjustments((prev) => ({ ...prev, contrast: Number(e.target.value) }))
                    }
                    className="w-full accent-emerald-800"
                  />
                </label>

                <label className="block space-y-0.5">
                  <span className="flex justify-between text-stone-600">
                    <span>Color / Saturation</span>
                    <span className="font-mono">{adjustments.saturation}</span>
                  </span>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={adjustments.saturation}
                    onChange={(e) =>
                      setAdjustments((prev) => ({ ...prev, saturation: Number(e.target.value) }))
                    }
                    className="w-full accent-emerald-800"
                  />
                </label>

                <label className="block space-y-0.5">
                  <span className="flex justify-between text-stone-600">
                    <span>Sharpness / Clarity</span>
                    <span className="font-mono">{adjustments.sharpness}%</span>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={adjustments.sharpness}
                    onChange={(e) =>
                      setAdjustments((prev) => ({ ...prev, sharpness: Number(e.target.value) }))
                    }
                    className="w-full accent-emerald-800"
                  />
                </label>
              </div>

              {/* Rotate / Flip / Square Fit */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setAdjustments((prev) => ({ ...prev, rotation: (prev.rotation + 90) % 360 }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-stone-200 rounded-lg text-[11px] font-medium hover:bg-stone-50"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  Rotate 90°
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustments((prev) => ({ ...prev, flipH: !prev.flipH }))}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 border rounded-lg text-[11px] font-medium ${
                    adjustments.flipH
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                  Flip
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustments((prev) => ({ ...prev, squareFit: !prev.squareFit }))}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 border rounded-lg text-[11px] font-medium ${
                    adjustments.squareFit
                      ? 'bg-emerald-900 text-white border-emerald-900'
                      : 'border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  <Square className="w-3.5 h-3.5" />
                  1:1 Catalog Fit
                </button>
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-stone-200 rounded-lg text-[11px] font-medium text-stone-600 hover:text-stone-900"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-stone-200 bg-stone-50 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={!hasImage}
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-stone-300 bg-white text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-100 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            Download Edited PNG
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-stone-600 hover:text-stone-900"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!hasImage || saving}
              onClick={handleSaveToProduct}
              className="inline-flex items-center gap-2 px-5 py-2 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Saving Photo...
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Apply Edited Photo to Product
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
