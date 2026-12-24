import React, { useEffect, useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import QRCode from 'qrcode';
import { CheckSquare, Download, LayoutGrid, Printer, QrCode, Search, Square, X } from 'lucide-react';
import { Product } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

type LayoutMode = 'a4_2x4' | 'a4_2x5' | 'a4_3x6' | 'thermal_58' | 'thermal_80';
type ContentMode = 'price_qr' | 'qr_only';
type SheetTheme = 'emerald' | 'amber' | 'mono';

interface PrintableShelfTagModalProps {
  open: boolean;
  onClose: () => void;
  products: Product[];
  storeName: string;
}

const LAYOUT_OPTIONS: { id: LayoutMode; label: string; sub: string; cols: number; rows: number }[] = [
  { id: 'a4_2x4', label: 'A4 · 2×4 (8/pg)', sub: 'Large shelf talkers', cols: 2, rows: 4 },
  { id: 'a4_2x5', label: 'A4 · 2×5 (10/pg)', sub: 'Standard rack labels', cols: 2, rows: 5 },
  { id: 'a4_3x6', label: 'A4 · 3×6 (18/pg)', sub: 'Compact bin stickers', cols: 3, rows: 6 },
  { id: 'thermal_58', label: 'Thermal 58mm', sub: 'Continuous roll strip', cols: 1, rows: 1 },
  { id: 'thermal_80', label: 'Thermal 80mm', sub: 'Wide roll strip', cols: 1, rows: 1 },
];

const THEME_RGB: Record<SheetTheme, { accent: [number, number, number]; badgeBg: [number, number, number]; badgeText: [number, number, number]; hex: string; borderCls: string; headerCls: string; badgeCls: string }> = {
  emerald: {
    accent: [6, 78, 59],
    badgeBg: [236, 253, 245],
    badgeText: [6, 95, 70],
    hex: '#064e3b',
    borderCls: 'border-emerald-900',
    headerCls: 'bg-emerald-900 text-white',
    badgeCls: 'bg-emerald-50 text-emerald-900',
  },
  amber: {
    accent: [180, 83, 9],
    badgeBg: [254, 243, 199],
    badgeText: [146, 64, 14],
    hex: '#b45309',
    borderCls: 'border-amber-700',
    headerCls: 'bg-amber-700 text-white',
    badgeCls: 'bg-amber-50 text-amber-900',
  },
  mono: {
    accent: [24, 24, 27],
    badgeBg: [244, 244, 245],
    badgeText: [24, 24, 27],
    hex: '#18181b',
    borderCls: 'border-zinc-900',
    headerCls: 'bg-zinc-900 text-white',
    badgeCls: 'bg-zinc-100 text-zinc-900',
  },
};

export function PrintableShelfTagModal({
  open,
  onClose,
  products,
  storeName,
}: PrintableShelfTagModalProps) {
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>(() => products.slice(0, 6).map((p) => p.id));
  const [copiesMap, setCopiesMap] = useState<Record<string, number>>({});
  const [layout, setLayout] = useState<LayoutMode>('a4_2x4');
  const [contentMode, setContentMode] = useState<ContentMode>('price_qr');
  const [theme, setTheme] = useState<SheetTheme>('emerald');
  const [aisleLabel, setAisleLabel] = useState('Aisle A-1');
  const [showMrp, setShowMrp] = useState(true);
  const [showSku, setShowSku] = useState(true);
  const [showCutGuides, setShowCutGuides] = useState(true);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [exporting, setExporting] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
  }, [products, search]);

  const expandedStickers = useMemo(() => {
    const out: Product[] = [];
    for (const id of selectedIds) {
      const p = products.find((x) => x.id === id);
      if (!p) continue;
      const qty = Math.max(1, Math.min(20, copiesMap[id] || 1));
      for (let i = 0; i < qty; i += 1) out.push(p);
    }
    return out;
  }, [selectedIds, copiesMap, products]);

  // Keep QR preview URLs generated for selected products
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const missing = selectedIds
      .map((id) => products.find((p) => p.id === id))
      .filter((p): p is Product => Boolean(p && !qrMap[p.id]));

    if (missing.length === 0) return;

    (async () => {
      const entries: [string, string][] = [];
      for (const p of missing) {
        try {
          const url = `${window.location.origin}/?sku=${encodeURIComponent(p.sku)}`;
          const dataUrl = await QRCode.toDataURL(url, {
            width: 220,
            margin: 1,
            color: { dark: '#111827', light: '#ffffff' },
          });
          entries.push([p.id, dataUrl]);
        } catch {
          // skip failed QR
        }
      }
      if (!cancelled && entries.length > 0) {
        setQrMap((prev) => {
          const next = { ...prev };
          for (const [id, dataUrl] of entries) next[id] = dataUrl;
          return next;
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, selectedIds, products, qrMap]);

  if (!open) return null;

  const toggleProduct = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const activeLayout = LAYOUT_OPTIONS.find((l) => l.id === layout) || LAYOUT_OPTIONS[0];
  const themeStyle = THEME_RGB[theme];

  const ensureQr = async (p: Product): Promise<string> => {
    if (qrMap[p.id]) return qrMap[p.id];
    const url = `${window.location.origin}/?sku=${encodeURIComponent(p.sku)}`;
    return QRCode.toDataURL(url, {
      width: 240,
      margin: 1,
      color: { dark: '#111827', light: '#ffffff' },
    });
  };

  const handleDownloadPdf = async () => {
    if (expandedStickers.length === 0) return;
    setExporting(true);
    try {
      const isThermal = layout === 'thermal_58' || layout === 'thermal_80';
      const [ar, ag, ab] = themeStyle.accent;
      const [br, bg, bb] = themeStyle.badgeBg;
      const [btr, btg, btb] = themeStyle.badgeText;

      if (isThermal) {
        const wMm = layout === 'thermal_58' ? 58 : 80;
        const hMm = contentMode === 'qr_only' ? 42 : 48;
        const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [wMm, hMm] });

        for (let i = 0; i < expandedStickers.length; i += 1) {
          if (i > 0) doc.addPage([wMm, hMm], 'portrait');
          const p = expandedStickers[i];
          const qr = await ensureQr(p);

          doc.setDrawColor(ar, ag, ab);
          doc.setLineWidth(0.5);
          doc.rect(2, 2, wMm - 4, hMm - 4);

          doc.setFillColor(ar, ag, ab);
          doc.rect(2, 2, wMm - 4, 7, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFontSize(7);
          doc.setFont('helvetica', 'bold');
          doc.text(storeName.slice(0, 20), 4, 6.6);
          if (aisleLabel.trim()) {
            doc.text(aisleLabel.trim().toUpperCase().slice(0, 12), wMm - 4, 6.6, { align: 'right' });
          }

          const qrSize = contentMode === 'qr_only' ? Math.min(24, wMm - 22) : Math.min(18, wMm - 34);
          if (contentMode === 'qr_only') {
            doc.addImage(qr, 'PNG', (wMm - qrSize) / 2, 11, qrSize, qrSize);
            doc.setTextColor(24, 24, 27);
            doc.setFontSize(7.5);
            doc.setFont('helvetica', 'bold');
            doc.text(p.name.slice(0, 28), wMm / 2, 11 + qrSize + 3.5, { align: 'center' });
            if (showSku) {
              doc.setFontSize(6);
              doc.setFont('helvetica', 'normal');
              doc.setTextColor(90, 90, 90);
              doc.text(`SKU: ${p.sku}`, wMm / 2, hMm - 3.2, { align: 'center' });
            }
          } else {
            doc.addImage(qr, 'PNG', wMm - qrSize - 3.5, 11, qrSize, qrSize);
            doc.setTextColor(24, 24, 27);
            doc.setFontSize(7.5);
            doc.setFont('helvetica', 'bold');
            const nameLines = doc.splitTextToSize(p.name, wMm - qrSize - 8).slice(0, 2);
            doc.text(nameLines, 3.8, 13.5);

            doc.setTextColor(ar, ag, ab);
            doc.setFontSize(13);
            doc.setFont('helvetica', 'bold');
            doc.text(`Rs.${p.price.toFixed(0)}`, 3.8, 28);

            const mrp = Math.max(p.mrp || p.price, p.price);
            if (showMrp && mrp > p.price) {
              const pct = Math.round(((mrp - p.price) / mrp) * 100);
              doc.setTextColor(110, 110, 110);
              doc.setFontSize(6.5);
              doc.setFont('helvetica', 'normal');
              doc.text(`MRP Rs.${mrp.toFixed(0)} (${pct}% off)`, 3.8, 33);
            }
            if (showSku) {
              doc.setTextColor(100, 100, 100);
              doc.setFontSize(5.8);
              doc.text(`SKU: ${p.sku}`, 3.8, hMm - 4.5);
            }
            doc.setTextColor(120, 120, 120);
            doc.setFontSize(5.5);
            doc.text('Incl. GST', wMm - 3.8, hMm - 4.5, { align: 'right' });
          }
        }
        doc.save(`shelf-tags-${layout}-${new Date().toISOString().slice(0, 10)}.pdf`);
      } else {
        const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const pageW = 210;
        const pageH = 297;
        const margin = 8;
        const gap = 3;
        const { cols, rows } = activeLayout;
        const perPage = cols * rows;
        const cellW = (pageW - margin * 2 - gap * (cols - 1)) / cols;
        const cellH = (pageH - margin * 2 - gap * (rows - 1)) / rows;

        for (let i = 0; i < expandedStickers.length; i += 1) {
          if (i > 0 && i % perPage === 0) doc.addPage();
          const p = expandedStickers[i];
          const qr = await ensureQr(p);
          const idx = i % perPage;
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          const x = margin + col * (cellW + gap);
          const y = margin + row * (cellH + gap);

          if (showCutGuides) {
            doc.setDrawColor(190, 190, 190);
            doc.setLineDashPattern([1.2, 1.2], 0);
            doc.setLineWidth(0.2);
            doc.rect(x - 0.6, y - 0.6, cellW + 1.2, cellH + 1.2);
            doc.setLineDashPattern([], 0);
          }

          doc.setDrawColor(ar, ag, ab);
          doc.setLineWidth(0.45);
          doc.rect(x, y, cellW, cellH);

          const hdrH = Math.max(6, cellH * 0.16);
          doc.setFillColor(ar, ag, ab);
          doc.rect(x, y, cellW, hdrH, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(cols === 3 ? 6.5 : 8);
          doc.text(storeName.slice(0, cols === 3 ? 16 : 24), x + 2.5, y + hdrH * 0.67);
          if (aisleLabel.trim()) {
            doc.text(aisleLabel.trim().toUpperCase().slice(0, 12), x + cellW - 2.5, y + hdrH * 0.67, {
              align: 'right',
            });
          }

          const bodyY = y + hdrH + 2;
          const bodyH = cellH - hdrH - 3.5;

          if (contentMode === 'qr_only') {
            const qrSize = Math.min(bodyH * 0.68, cellW * 0.56);
            doc.addImage(qr, 'PNG', x + (cellW - qrSize) / 2, bodyY, qrSize, qrSize);
            doc.setTextColor(24, 24, 27);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(cols === 3 ? 7 : 9);
            const nm = doc.splitTextToSize(p.name, cellW - 6).slice(0, 2);
            doc.text(nm, x + cellW / 2, bodyY + qrSize + 4, { align: 'center' });
            if (showSku) {
              doc.setFontSize(cols === 3 ? 5.5 : 7);
              doc.setFont('helvetica', 'normal');
              doc.setTextColor(100, 100, 100);
              doc.text(`SKU: ${p.sku}`, x + cellW / 2, y + cellH - 2, { align: 'center' });
            }
          } else {
            const qrSize = Math.min(bodyH * 0.72, cellW * 0.34);
            doc.addImage(qr, 'PNG', x + cellW - qrSize - 2.5, bodyY + 1, qrSize, qrSize);

            const textW = cellW - qrSize - 7;
            doc.setTextColor(24, 24, 27);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(cols === 3 ? 7.5 : 10.5);
            const nm = doc.splitTextToSize(p.name, textW).slice(0, 2);
            doc.text(nm, x + 2.5, bodyY + (cols === 3 ? 3.5 : 5));

            if (showSku) {
              doc.setTextColor(110, 110, 110);
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(cols === 3 ? 5.5 : 7);
              doc.text(`SKU: ${p.sku}`, x + 2.5, bodyY + bodyH * 0.44);
            }

            const mrp = Math.max(p.mrp || p.price, p.price);
            if (showMrp && mrp > p.price) {
              const pct = Math.round(((mrp - p.price) / mrp) * 100);
              doc.setFillColor(br, bg, bb);
              doc.rect(x + 2.5, bodyY + bodyH * 0.5, cols === 3 ? 17 : 24, cols === 3 ? 4 : 5.2, 'F');
              doc.setTextColor(btr, btg, btb);
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(cols === 3 ? 5.3 : 6.8);
              doc.text(`SAVE ${pct}%`, x + 3.5, bodyY + bodyH * 0.5 + (cols === 3 ? 2.9 : 3.8));
            }

            doc.setTextColor(ar, ag, ab);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(cols === 3 ? 13 : 19);
            doc.text(`Rs.${p.price.toFixed(0)}`, x + 2.5, y + cellH - (cols === 3 ? 5 : 6.5));

            if (showMrp && mrp > p.price) {
              doc.setTextColor(120, 120, 120);
              doc.setFont('helvetica', 'normal');
              doc.setFontSize(cols === 3 ? 5.5 : 7.5);
              doc.text(`MRP Rs.${mrp.toFixed(0)}`, x + 2.5, y + cellH - 2);
            }

            doc.setTextColor(110, 110, 110);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(cols === 3 ? 4.8 : 6);
            doc.text('SCAN QR', x + cellW - 2.5 - qrSize / 2, bodyY + qrSize + 4.2, { align: 'center' });
          }
        }
        doc.save(`shelf-tags-${layout}-${new Date().toISOString().slice(0, 10)}.pdf`);
      }
    } finally {
      setExporting(false);
    }
  };

  const previewGridCols =
    activeLayout.cols === 3
      ? 'grid-cols-1 sm:grid-cols-3'
      : activeLayout.cols === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : 'grid-cols-1 max-w-xs mx-auto';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5">
      <div
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-2xl"
        role="dialog"
        aria-label="Printable QR Codes and Shelf-Edge Price Tag Sticker Designer"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-stone-200 bg-stone-950 px-5 py-3.5 text-white shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-900 text-emerald-300 shrink-0">
              <LayoutGrid className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold truncate">
                Printable QR &amp; Shelf-Edge Price Tag Studio
              </h2>
              <p className="text-[11px] text-stone-400 truncate">
                Build A4 cut-sheet grids or 58mm / 80mm thermal aisle strips with live QR codes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-800 hover:text-white"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Left Controls */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-stone-200 p-4 space-y-4 text-xs bg-stone-50/70">
            {/* Layout & Format */}
            <div className="space-y-1.5">
              <p className="font-semibold text-stone-800">1. Print Layout</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {LAYOUT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLayout(opt.id)}
                    className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                      layout === opt.id
                        ? 'border-emerald-900 bg-emerald-900 text-white'
                        : 'border-stone-200 bg-white text-stone-800 hover:bg-stone-50'
                    }`}
                  >
                    <p className="font-semibold text-[11px]">{opt.label}</p>
                    <p className={`text-[10px] ${layout === opt.id ? 'text-emerald-200' : 'text-stone-500'}`}>
                      {opt.sub}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Content Mode & Theme */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="text-[11px] font-medium text-stone-700">
                Tag Type
                <select
                  value={contentMode}
                  onChange={(e) => setContentMode(e.target.value as ContentMode)}
                  className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="price_qr">Price Tag + QR</option>
                  <option value="qr_only">QR Code Only (Aisle)</option>
                </select>
              </label>
              <label className="text-[11px] font-medium text-stone-700">
                Theme
                <select
                  value={theme}
                  onChange={(e) => setTheme(e.target.value as SheetTheme)}
                  className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="emerald">Classic Emerald</option>
                  <option value="amber">Festive Amber</option>
                  <option value="mono">High-Contrast B&amp;W</option>
                </select>
              </label>
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] font-medium text-stone-700">
                Aisle / Rack Header Label
                <input
                  value={aisleLabel}
                  onChange={(e) => setAisleLabel(e.target.value.slice(0, 18))}
                  placeholder="e.g. Rack B-2"
                  className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </label>
              <div className="flex flex-wrap gap-3 text-[11px] text-stone-700">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={showMrp} onChange={(e) => setShowMrp(e.target.checked)} />
                  Show MRP &amp; Save %
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={showSku} onChange={(e) => setShowSku(e.target.checked)} />
                  Show SKU
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showCutGuides}
                    onChange={(e) => setShowCutGuides(e.target.checked)}
                  />
                  Cut guides
                </label>
              </div>
            </div>

            {/* Product Picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-stone-800">
                  2. Select Products ({selectedIds.length})
                </p>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSelectedIds(filteredProducts.map((p) => p.id))}
                    className="font-semibold text-emerald-800 hover:underline"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="font-semibold text-stone-500 hover:underline"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search SKU, product, or category..."
                  className="w-full rounded-lg border border-stone-200 bg-white py-1.5 pr-2.5 pl-8 text-xs"
                />
              </div>
              <div className="max-h-56 overflow-y-auto rounded-lg border border-stone-200 bg-white divide-y divide-stone-100">
                {filteredProducts.map((p) => {
                  const checked = selectedIds.includes(p.id);
                  return (
                    <div key={p.id} className="flex items-center gap-2 px-2.5 py-2">
                      <button
                        type="button"
                        onClick={() => toggleProduct(p.id)}
                        className="text-emerald-900 shrink-0"
                        aria-label={`Select ${p.name}`}
                      >
                        {checked ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-stone-300" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleProduct(p.id)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <p className="text-[11px] font-semibold text-stone-900 truncate">{p.name}</p>
                        <p className="text-[10px] text-stone-500 tabular-nums">
                          {p.sku} · {formatINR(p.price)}
                        </p>
                      </button>
                      {checked && (
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={copiesMap[p.id] || 1}
                          onChange={(e) =>
                            setCopiesMap((prev) => ({
                              ...prev,
                              [p.id]: Math.max(1, Math.min(20, Math.floor(Number(e.target.value) || 1))),
                            }))
                          }
                          title="Copies"
                          className="w-12 rounded border border-stone-200 px-1 py-0.5 text-center text-[11px] tabular-nums"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Live Preview */}
          <div className="lg:col-span-7 p-4 bg-stone-100 flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs text-stone-600">
              <span className="font-semibold text-stone-900 flex items-center gap-1.5">
                <QrCode className="w-3.5 h-3.5 text-emerald-800" />
                Live Preview ({expandedStickers.length} sticker{expandedStickers.length === 1 ? '' : 's'})
              </span>
              <span className="text-[11px]">{activeLayout.label}</span>
            </div>

            {expandedStickers.length === 0 ? (
              <div className="flex-1 flex items-center justify-center rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center text-xs text-stone-500">
                Select one or more products on the left to preview printable QR codes and price tag stickers.
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto rounded-xl border border-stone-200 bg-white p-4">
                <div className={`grid gap-3 ${previewGridCols}`}>
                  {expandedStickers.slice(0, 18).map((p, idx) => {
                    const mrp = Math.max(p.mrp || p.price, p.price);
                    const pctOff = mrp > p.price ? Math.round(((mrp - p.price) / mrp) * 100) : 0;
                    const qrSrc = qrMap[p.id];
                    return (
                      <div
                        key={`${p.id}_${idx}`}
                        className={`rounded-md p-1 ${showCutGuides ? 'border border-dashed border-stone-300' : ''}`}
                      >
                        <div className={`border-2 ${themeStyle.borderCls} bg-white overflow-hidden`}>
                          <div className={`px-2 py-1 flex items-center justify-between gap-1 text-[9px] font-bold ${themeStyle.headerCls}`}>
                            <span className="truncate">{storeName}</span>
                            {aisleLabel.trim() && (
                              <span className="uppercase shrink-0">{aisleLabel.trim()}</span>
                            )}
                          </div>
                          {contentMode === 'qr_only' ? (
                            <div className="p-2.5 flex flex-col items-center text-center gap-1">
                              {qrSrc ? (
                                <img src={qrSrc} alt={`QR for ${p.sku}`} className="w-20 h-20 object-contain" />
                              ) : (
                                <div className="w-20 h-20 bg-stone-100 animate-pulse rounded" />
                              )}
                              <p className="text-[10px] font-bold text-stone-900 line-clamp-2">{p.name}</p>
                              {showSku && (
                                <p className="text-[9px] font-mono text-stone-500">SKU: {p.sku}</p>
                              )}
                            </div>
                          ) : (
                            <div className="p-2 flex items-center justify-between gap-2">
                              <div className="min-w-0 flex-1 space-y-1">
                                <p className="text-[10px] font-bold text-stone-900 leading-tight line-clamp-2">
                                  {p.name}
                                </p>
                                {showSku && (
                                  <p className="text-[8px] font-mono text-stone-500 truncate">
                                    SKU: {p.sku}
                                  </p>
                                )}
                                {showMrp && pctOff > 0 && (
                                  <span className={`inline-block rounded px-1 py-0.5 text-[8px] font-bold ${themeStyle.badgeCls}`}>
                                    SAVE {pctOff}%
                                  </span>
                                )}
                                <div className="pt-0.5">
                                  <p className="text-base font-extrabold leading-none tabular-nums" style={{ color: themeStyle.hex }}>
                                    ₹{p.price.toFixed(0)}
                                  </p>
                                  {showMrp && mrp > p.price && (
                                    <p className="text-[9px] text-stone-400 line-through tabular-nums mt-0.5">
                                      MRP ₹{mrp.toFixed(0)}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <div className="shrink-0 flex flex-col items-center">
                                {qrSrc ? (
                                  <img src={qrSrc} alt={`QR for ${p.sku}`} className="w-16 h-16 object-contain" />
                                ) : (
                                  <div className="w-16 h-16 bg-stone-100 animate-pulse rounded" />
                                )}
                                <span className="text-[7px] font-bold text-stone-500 mt-0.5">SCAN QR</span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {expandedStickers.length > 18 && (
                  <p className="text-[11px] text-stone-500 text-center mt-3">
                    Showing first 18 stickers in preview. All {expandedStickers.length} stickers will be included in the downloaded PDF.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 bg-white px-5 py-3 shrink-0">
          <p className="text-[11px] text-stone-500 tabular-nums">
            {expandedStickers.length} total sticker{expandedStickers.length === 1 ? '' : 's'} queued · Ready for {activeLayout.label}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-stone-200 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 whitespace-nowrap"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={expandedStickers.length === 0 || exporting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
            >
              {exporting ? <Printer className="w-3.5 h-3.5 animate-pulse" /> : <Download className="w-3.5 h-3.5" />}
              {exporting ? 'Generating PDF...' : 'Download Printable PDF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
