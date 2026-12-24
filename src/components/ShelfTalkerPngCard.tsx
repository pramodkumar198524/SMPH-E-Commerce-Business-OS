import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Tag } from 'lucide-react';
import { Product } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

interface ShelfTalkerPngCardProps {
  products: Product[];
  storeName: string;
}

type TalkerTheme = 'emerald' | 'festive' | 'dark';

const THEME_MAP: Record<TalkerTheme, { bg: string; accent: string; text: string; muted: string; badgeBg: string; badgeText: string }> = {
  emerald: { bg: '#ffffff', accent: '#064e3b', text: '#1c1917', muted: '#57534e', badgeBg: '#ecfdf5', badgeText: '#065f46' },
  festive: { bg: '#fffbeb', accent: '#b45309', text: '#451a03', muted: '#78350f', badgeBg: '#fef3c7', badgeText: '#92400e' },
  dark: { bg: '#18181b', accent: '#10b981', text: '#fafafa', muted: '#a1a1aa', badgeBg: '#064e3b', badgeText: '#d1fae5' },
};

async function renderShelfTalkerToCanvas(
  canvas: HTMLCanvasElement,
  product: Product,
  storeName: string,
  themeKey: TalkerTheme,
  aisleLabel: string,
) {
  const w = 900;
  const h = 460;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const t = THEME_MAP[themeKey];

  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, w, h);

  // Top accent strip
  ctx.fillStyle = t.accent;
  ctx.fillRect(0, 0, w, 78);

  // Border
  ctx.strokeStyle = t.accent;
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);

  // Store name & Aisle tag
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(storeName.slice(0, 32), 34, 49);
  if (aisleLabel.trim()) {
    ctx.font = 'bold 22px sans-serif';
    const label = aisleLabel.trim().toUpperCase().slice(0, 18);
    const tw = ctx.measureText(label).width;
    ctx.fillText(label, w - tw - 34, 47);
  }

  // Product Name (wrapped max 2 lines)
  ctx.fillStyle = t.text;
  ctx.font = 'bold 40px sans-serif';
  const words = product.name.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width > 560 && cur) {
      lines.push(cur);
      cur = word;
      if (lines.length === 2) break;
    } else {
      cur = test;
    }
  }
  if (cur && lines.length < 2) lines.push(cur);
  lines.forEach((ln, idx) => ctx.fillText(ln, 34, 146 + idx * 48));

  // SKU / Category
  ctx.fillStyle = t.muted;
  ctx.font = '22px monospace';
  ctx.fillText(`SKU: ${product.sku}  ·  ${product.category}`, 34, 248);

  // Discount badge
  const mrp = Math.max(product.mrp || product.price, product.price);
  const pctOff = mrp > product.price ? Math.round(((mrp - product.price) / mrp) * 100) : 0;
  if (pctOff > 0) {
    ctx.fillStyle = t.badgeBg;
    ctx.fillRect(34, 276, 175, 42);
    ctx.fillStyle = t.badgeText;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`SAVE ${pctOff}% OFF`, 48, 305);
  }

  // Offer Price
  ctx.fillStyle = t.accent;
  ctx.font = 'bold 74px sans-serif';
  ctx.fillText(`₹${product.price.toFixed(0)}`, 34, 396);

  // MRP strikethrough
  if (mrp > product.price) {
    ctx.fillStyle = t.muted;
    ctx.font = 'bold 28px sans-serif';
    const mrpText = `MRP ₹${mrp.toFixed(0)}`;
    ctx.fillText(mrpText, 34, 434);
    const mw = ctx.measureText(mrpText).width;
    ctx.strokeStyle = t.muted;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(34, 424);
    ctx.lineTo(34 + mw, 424);
    ctx.stroke();
  }

  // QR Code panel
  const qrPayload = `${window.location.origin}/?sku=${encodeURIComponent(product.sku)}`;
  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    width: 240,
    margin: 1,
    color: { dark: '#111827', light: '#ffffff' },
  });
  const img = new Image();
  await new Promise<void>((resolve) => {
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = qrDataUrl;
  });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(622, 114, 240, 240);
  ctx.drawImage(img, 622, 114, 240, 240);

  ctx.fillStyle = t.muted;
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('SCAN FOR PRODUCT', 648, 384);
  ctx.font = '16px sans-serif';
  ctx.fillText('Incl. all GST taxes', 672, 412);
}

export function ShelfTalkerPngCard({ products, storeName }: ShelfTalkerPngCardProps) {
  const [selectedId, setSelectedId] = useState<string>(products[0]?.id || '');
  const [theme, setTheme] = useState<TalkerTheme>('emerald');
  const [aisle, setAisle] = useState('Aisle A-1');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const selectedProduct = products.find((p) => p.id === selectedId) || products[0];

  useEffect(() => {
    if (!selectedProduct || !canvasRef.current) return;
    void renderShelfTalkerToCanvas(canvasRef.current, selectedProduct, storeName, theme, aisle);
  }, [selectedProduct, storeName, theme, aisle]);

  const handleDownloadPng = async () => {
    if (!selectedProduct || !canvasRef.current) return;
    await renderShelfTalkerToCanvas(canvasRef.current, selectedProduct, storeName, theme, aisle);
    const dataUrl = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `shelf-tag-${selectedProduct.sku.replace(/[^a-zA-Z0-9_-]/g, '')}.png`;
    a.click();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
            <Tag className="w-4 h-4 text-emerald-800" />
            Shelf-Edge Price Tag &amp; Aisle QR PNG Designer
          </h4>
          <p className="text-xs text-stone-500 mt-0.5">
            Preview MRP vs offer tags with a scannable product QR code and download a crisp PNG per product.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadPng}
          disabled={!selectedProduct}
          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          Download PNG
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <label className="block text-[11px] font-medium text-stone-600">
          Product
          <select
            value={selectedProduct?.id || ''}
            onChange={(e) => setSelectedId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({formatINR(p.price)})
              </option>
            ))}
          </select>
        </label>
        <label className="block text-[11px] font-medium text-stone-600">
          Aisle / Rack Label
          <input
            value={aisle}
            onChange={(e) => setAisle(e.target.value.slice(0, 18))}
            placeholder="e.g. Rack B-3"
            className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
          />
        </label>
        <label className="block text-[11px] font-medium text-stone-600">
          Card Theme
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value as TalkerTheme)}
            className="mt-1 w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="emerald">Classic Emerald</option>
            <option value="festive">Festive Amber</option>
            <option value="dark">Clean Dark</option>
          </select>
        </label>
      </div>

      {!selectedProduct ? (
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-6 text-center text-xs text-stone-500">
          Add products to generate shelf-edge price tag PNGs.
        </div>
      ) : (
        <div className="rounded-xl border border-stone-200 bg-stone-100 p-3 flex justify-center">
          <canvas
            ref={canvasRef}
            className="w-full max-w-[620px] h-auto rounded-lg shadow-sm border border-stone-200 bg-white"
          />
        </div>
      )}
    </div>
  );
}
