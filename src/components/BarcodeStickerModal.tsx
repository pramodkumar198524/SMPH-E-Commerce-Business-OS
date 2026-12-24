import React, { useEffect, useMemo, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import {
  Barcode,
  Check,
  Download,
  Package,
  Printer,
  QrCode,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { Order, Product, PublicStoreSettings } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

export type StickerTab = 'sku' | 'awb';
export type StickerFormat = 'thermal_50x25' | 'thermal_100x60' | 'a4_3x8';

interface BarcodeStickerModalProps {
  isOpen: boolean;
  initialTab?: StickerTab;
  initialOrderId?: string;
  initialProductId?: string;
  products: Product[];
  orders: Order[];
  settings: PublicStoreSettings;
  onClose: () => void;
}

interface BarcodeCanvasProps {
  value: string;
  height?: number;
  width?: number;
  fontSize?: number;
  className?: string;
}

function renderBarcodeDataUrl(
  rawValue: string,
  options?: { height?: number; width?: number; fontSize?: number },
): string {
  const safeValue = (rawValue || 'VB-0001').trim().replace(/[^\x20-\x7E]/g, '').slice(0, 32) || 'VB-0001';
  const canvas = document.createElement('canvas');
  try {
    JsBarcode(canvas, safeValue, {
      format: 'CODE128',
      displayValue: true,
      lineColor: '#111827',
      background: '#ffffff',
      width: options?.width ?? 2,
      height: options?.height ?? 52,
      margin: 6,
      fontSize: options?.fontSize ?? 13,
      fontOptions: 'bold',
    });
    return canvas.toDataURL('image/png');
  } catch {
    return '';
  }
}

function BarcodeCanvas({ value, height = 42, width = 1.6, fontSize = 11, className }: BarcodeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const safeValue = (value || 'VB-0001').trim().replace(/[^\x20-\x7E]/g, '').slice(0, 32) || 'VB-0001';
    try {
      JsBarcode(el, safeValue, {
        format: 'CODE128',
        displayValue: true,
        lineColor: '#111827',
        background: '#ffffff',
        width,
        height,
        margin: 4,
        fontSize,
        fontOptions: 'bold',
      });
    } catch {
      // Ignore invalid characters
    }
  }, [value, height, width, fontSize]);

  return <canvas ref={canvasRef} className={className} />;
}

interface StickerItem {
  key: string;
  kind: StickerTab;
  code: string;
  title: string;
  subtitle: string;
  metaLine: string;
  priceLine?: string;
  badgeLine?: string;
  qrPayload: string;
}

const FORMAT_OPTIONS: {
  id: StickerFormat;
  label: string;
  detail: string;
}[] = [
  { id: 'thermal_50x25', label: '50 × 25 mm', detail: 'Thermal SKU roll' },
  { id: 'thermal_100x60', label: '100 × 60 mm', detail: 'Thermal AWB parcel' },
  { id: 'a4_3x8', label: 'A4 Sheet (3×8)', detail: '24 labels / page' },
];

export function BarcodeStickerModal({
  isOpen,
  initialTab = 'sku',
  initialOrderId,
  initialProductId,
  products,
  orders,
  settings,
  onClose,
}: BarcodeStickerModalProps) {
  const [tab, setTab] = useState<StickerTab>(initialTab);
  const [format, setFormat] = useState<StickerFormat>(
    initialTab === 'awb' ? 'thermal_100x60' : 'a4_3x8',
  );
  const [search, setSearch] = useState('');
  const [copies, setCopies] = useState<number>(1);
  const [showStoreName, setShowStoreName] = useState(true);
  const [showPrice, setShowPrice] = useState(true);
  const [showGst, setShowGst] = useState(true);
  const [showQr, setShowQr] = useState(true);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTab(initialTab);
    setFormat(initialTab === 'awb' ? 'thermal_100x60' : 'a4_3x8');
    setSearch('');
    setCopies(1);

    if (initialProductId) {
      setSelectedProductIds([initialProductId]);
    } else if (products.length > 0) {
      setSelectedProductIds(products.slice(0, 4).map((p) => p.id));
    } else {
      setSelectedProductIds([]);
    }

    if (initialOrderId) {
      setSelectedOrderIds([initialOrderId]);
    } else if (orders.length > 0) {
      setSelectedOrderIds(orders.slice(0, 3).map((o) => o.id));
    } else {
      setSelectedOrderIds([]);
    }
  }, [isOpen, initialTab, initialOrderId, initialProductId, products, orders]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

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

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        (o.awbNumber || '').toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.pincode.includes(q),
    );
  }, [orders, search]);

  const stickers: StickerItem[] = useMemo(() => {
    const list: StickerItem[] = [];
    const safeCopies = Math.max(1, Math.min(24, copies));

    if (tab === 'sku') {
      const selected = products.filter((p) => selectedProductIds.includes(p.id));
      selected.forEach((p) => {
        for (let i = 0; i < safeCopies; i += 1) {
          list.push({
            key: `sku-${p.id}-${i}`,
            kind: 'sku',
            code: p.sku || p.esinCode || p.id.slice(0, 10).toUpperCase(),
            title: p.name,
            subtitle: p.category,
            metaLine: `HSN ${p.hsnCode || '—'} · ${p.gstRate}% GST`,
            priceLine:
              p.mrp > p.price
                ? `${formatINR(p.price)} (MRP ${formatINR(p.mrp)})`
                : formatINR(p.price),
            badgeLine: p.unit || 'Unit',
            qrPayload: p.sku || p.name,
          });
        }
      });
    } else {
      const selected = orders.filter((o) => selectedOrderIds.includes(o.id));
      selected.forEach((o) => {
        const awbOrOrder = (o.awbNumber || o.orderNumber).trim().toUpperCase();
        for (let i = 0; i < safeCopies; i += 1) {
          list.push({
            key: `awb-${o.id}-${i}`,
            kind: 'awb',
            code: awbOrOrder,
            title: `${o.customerName} (${o.pincode})`,
            subtitle: `${o.city || o.state} · ${o.courierPartner || o.deliveryBoyName || 'Store Dispatch'}`,
            metaLine: `Order ${o.orderNumber} · ${o.items.length} ${o.items.length === 1 ? 'item' : 'items'}`,
            priceLine: `${o.paymentMethod.toUpperCase()} · ${
              o.balanceDue > 0 ? `Collect ${formatINR(o.balanceDue)}` : 'Prepaid / Paid'
            }`,
            badgeLine: o.deliveryOtp ? `OTP ${o.deliveryOtp}` : undefined,
            qrPayload: awbOrOrder,
          });
        }
      });
    }
    return list;
  }, [tab, products, orders, selectedProductIds, selectedOrderIds, copies]);

  // Pre-generate companion QR data URLs when QR toggle is enabled
  useEffect(() => {
    if (!isOpen || !showQr || stickers.length === 0) return;
    let cancelled = false;
    const uniquePayloads = Array.from(new Set(stickers.map((s) => s.qrPayload)));

    Promise.all(
      uniquePayloads.map(async (payload) => {
        if (qrMap[payload]) return [payload, qrMap[payload]] as const;
        try {
          const url = await QRCode.toDataURL(payload, {
            width: 160,
            margin: 1,
            color: { dark: '#111827', light: '#ffffff' },
          });
          return [payload, url] as const;
        } catch {
          return [payload, ''] as const;
        }
      }),
    ).then((entries) => {
      if (cancelled) return;
      setQrMap((prev) => {
        const next = { ...prev };
        entries.forEach(([k, v]) => {
          if (v) next[k] = v;
        });
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, showQr, stickers]);

  const toggleProduct = (id: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleOrder = (id: string) => {
    setSelectedOrderIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSelectAllVisible = () => {
    if (tab === 'sku') {
      setSelectedProductIds(filteredProducts.map((p) => p.id));
    } else {
      setSelectedOrderIds(filteredOrders.map((o) => o.id));
    }
  };

  const handleClearSelection = () => {
    if (tab === 'sku') {
      setSelectedProductIds([]);
    } else {
      setSelectedOrderIds([]);
    }
  };

  const handleDownloadPdf = async () => {
    if (stickers.length === 0) return;
    setExportingPdf(true);
    try {
      const qrLookup: Record<string, string> = { ...qrMap };
      if (showQr) {
        for (const s of stickers) {
          if (!qrLookup[s.qrPayload]) {
            try {
              qrLookup[s.qrPayload] = await QRCode.toDataURL(s.qrPayload, {
                width: 160,
                margin: 1,
                color: { dark: '#111827', light: '#ffffff' },
              });
            } catch {
              // Skip if QR fails
            }
          }
        }
      }

      if (format === 'thermal_50x25' || format === 'thermal_100x60') {
        const pageW = format === 'thermal_50x25' ? 50 : 100;
        const pageH = format === 'thermal_50x25' ? 25 : 60;
        const doc = new jsPDF({
          orientation: 'landscape',
          unit: 'mm',
          format: [pageH, pageW],
        });

        stickers.forEach((s, idx) => {
          if (idx > 0) doc.addPage([pageH, pageW], 'landscape');
          const pad = format === 'thermal_50x25' ? 2 : 4;
          const qrSize = showQr ? (format === 'thermal_50x25' ? 11 : 18) : 0;
          const textW = pageW - pad * 2 - (showQr ? qrSize + 2 : 0);

          doc.setDrawColor(210);
          doc.rect(0.5, 0.5, pageW - 1, pageH - 1);

          let y = pad + 2.5;
          if (showStoreName) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(format === 'thermal_50x25' ? 5.5 : 8.5);
            doc.setTextColor(6, 78, 59);
            doc.text(settings.storeName.toUpperCase().slice(0, 28), pad, y);
            y += format === 'thermal_50x25' ? 2.5 : 4;
          }

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(format === 'thermal_50x25' ? 6 : 9.5);
          doc.setTextColor(24, 24, 27);
          doc.text(s.title.slice(0, format === 'thermal_50x25' ? 26 : 38), pad, y, {
            maxWidth: textW,
          });
          y += format === 'thermal_50x25' ? 2.6 : 4.2;

          if (format === 'thermal_100x60') {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(82, 82, 91);
            doc.text(s.subtitle.slice(0, 44), pad, y, { maxWidth: textW });
            y += 3.8;
          }

          if (showPrice && s.priceLine) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(format === 'thermal_50x25' ? 5.5 : 8.5);
            doc.setTextColor(17, 24, 39);
            doc.text(s.priceLine.slice(0, 32), pad, y);
            y += format === 'thermal_50x25' ? 2.4 : 4;
          }

          if (showGst && format === 'thermal_100x60') {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7);
            doc.setTextColor(100, 116, 139);
            doc.text(s.metaLine, pad, y);
          }

          if (showQr && qrLookup[s.qrPayload]) {
            doc.addImage(qrLookup[s.qrPayload], 'PNG', pageW - pad - qrSize, pad, qrSize, qrSize);
          }

          const barcodeUrl = renderBarcodeDataUrl(s.code, {
            height: format === 'thermal_50x25' ? 40 : 62,
            width: 2.2,
            fontSize: format === 'thermal_50x25' ? 12 : 16,
          });
          if (barcodeUrl) {
            const bcH = format === 'thermal_50x25' ? 10.5 : 22;
            const bcY = pageH - pad - bcH;
            doc.addImage(barcodeUrl, 'PNG', pad, bcY, pageW - pad * 2, bcH);
          }
        });

        doc.save(`vyaparbazaar-${tab}-stickers-${format}.pdf`);
      } else {
        // A4 3x8 sticker grid (24 peel-and-stick labels per page)
        const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const cols = 3;
        const rows = 8;
        const perPage = cols * rows;
        const marginX = 8;
        const marginY = 10;
        const gapX = 3;
        const gapY = 2.5;
        const cellW = (210 - marginX * 2 - gapX * (cols - 1)) / cols;
        const cellH = (297 - marginY * 2 - gapY * (rows - 1)) / rows;

        stickers.forEach((s, idx) => {
          const pageIdx = idx % perPage;
          if (idx > 0 && pageIdx === 0) {
            doc.addPage('a4', 'portrait');
          }
          const col = pageIdx % cols;
          const row = Math.floor(pageIdx / cols);
          const x = marginX + col * (cellW + gapX);
          const y = marginY + row * (cellH + gapY);

          doc.setDrawColor(212, 212, 216);
          doc.setLineWidth(0.25);
          doc.roundedRect(x, y, cellW, cellH, 1.5, 1.5);

          const pad = 2.5;
          const qrSize = showQr ? 12 : 0;
          const textW = cellW - pad * 2 - (showQr ? qrSize + 1.5 : 0);

          let ty = y + 4.5;
          if (showStoreName) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(6);
            doc.setTextColor(6, 78, 59);
            doc.text(settings.storeName.toUpperCase().slice(0, 26), x + pad, ty);
            ty += 2.9;
          }

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.2);
          doc.setTextColor(24, 24, 27);
          doc.text(s.title.slice(0, 30), x + pad, ty, { maxWidth: textW });
          ty += 3.2;

          if (showPrice && s.priceLine) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(6.5);
            doc.setTextColor(17, 24, 39);
            doc.text(s.priceLine.slice(0, 28), x + pad, ty);
            ty += 2.6;
          }

          if (showGst) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(5.4);
            doc.setTextColor(100, 116, 139);
            doc.text(s.metaLine.slice(0, 34), x + pad, ty);
          }

          if (showQr && qrLookup[s.qrPayload]) {
            doc.addImage(qrLookup[s.qrPayload], 'PNG', x + cellW - pad - qrSize, y + pad, qrSize, qrSize);
          }

          const barcodeUrl = renderBarcodeDataUrl(s.code, {
            height: 44,
            width: 2,
            fontSize: 13,
          });
          if (barcodeUrl) {
            const bcH = 14;
            doc.addImage(barcodeUrl, 'PNG', x + pad, y + cellH - pad - bcH, cellW - pad * 2, bcH);
          }
        });

        doc.save(`vyaparbazaar-${tab}-stickers-a4-sheet.pdf`);
      }
    } finally {
      setExportingPdf(false);
    }
  };

  if (!isOpen) return null;

  const selectedCount =
    tab === 'sku' ? selectedProductIds.length : selectedOrderIds.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Printable Barcode Sticker Generator"
      className="fixed inset-0 z-[75] flex items-center justify-center p-2 sm:p-5 bg-stone-950/65 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl max-h-[92vh] bg-white border border-stone-200 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-stone-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-emerald-600/90 text-white flex items-center justify-center shrink-0">
              <Barcode className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold leading-snug truncate">
                Printable Barcode Sticker Generator (SKU &amp; AWB)
              </h2>
              <p className="text-[11px] text-stone-300 truncate">
                Code 128 barcodes + optional QR codes tuned for instant scanning with the camera scanner modal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={stickers.length === 0 || exportingPdf}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {exportingPdf ? 'Generating PDF...' : `Download PDF (${stickers.length})`}
            </button>
            <button
              type="button"
              disabled={stickers.length === 0}
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white text-stone-900 hover:bg-stone-100 text-xs font-semibold rounded-lg disabled:opacity-40 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Sheet
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close barcode sticker generator"
              className="p-2 rounded-lg text-stone-300 hover:text-white hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body Split */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Control Sidebar */}
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-stone-200 bg-stone-50/70 p-4 overflow-y-auto space-y-4">
            {/* Mode Switch */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-stone-200/80 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => {
                  setTab('sku');
                  setSearch('');
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg font-semibold transition-colors ${
                  tab === 'sku'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                Product SKU ({products.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('awb');
                  setSearch('');
                }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg font-semibold transition-colors ${
                  tab === 'awb'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Truck className="w-3.5 h-3.5" />
                AWB Waybill ({orders.length})
              </button>
            </div>

            {/* Label Size Format */}
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-stone-700">Label Size / Sheet Format</p>
              <div className="grid grid-cols-3 gap-1.5">
                {FORMAT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormat(opt.id)}
                    className={`p-2 rounded-lg border text-left transition-colors ${
                      format === opt.id
                        ? 'bg-emerald-900 border-emerald-900 text-white'
                        : 'bg-white border-stone-200 text-stone-800 hover:border-emerald-700'
                    }`}
                  >
                    <p className="text-[11px] font-semibold leading-tight">{opt.label}</p>
                    <p
                      className={`text-[10px] mt-0.5 leading-tight ${
                        format === opt.id ? 'text-emerald-100' : 'text-stone-500'
                      }`}
                    >
                      {opt.detail}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Copies & Field Toggles */}
            <div className="space-y-2.5 pt-2 border-t border-stone-200 text-xs">
              <div className="flex items-center justify-between">
                <label htmlFor="sticker-copies" className="font-semibold text-stone-700">
                  Copies per {tab === 'sku' ? 'product' : 'order'}
                </label>
                <input
                  id="sticker-copies"
                  type="number"
                  min={1}
                  max={24}
                  value={copies}
                  onChange={(e) =>
                    setCopies(Math.max(1, Math.min(24, Number(e.target.value) || 1)))
                  }
                  className="w-16 px-2 py-1 text-center font-mono bg-white border border-stone-300 rounded-lg tabular-nums"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="inline-flex items-center gap-2 cursor-pointer text-stone-700">
                  <input
                    type="checkbox"
                    checked={showStoreName}
                    onChange={(e) => setShowStoreName(e.target.checked)}
                    className="accent-emerald-800 rounded"
                  />
                  <span>Store Name</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer text-stone-700">
                  <input
                    type="checkbox"
                    checked={showPrice}
                    onChange={(e) => setShowPrice(e.target.checked)}
                    className="accent-emerald-800 rounded"
                  />
                  <span>{tab === 'sku' ? 'Price & MRP' : 'COD / Total'}</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer text-stone-700">
                  <input
                    type="checkbox"
                    checked={showGst}
                    onChange={(e) => setShowGst(e.target.checked)}
                    className="accent-emerald-800 rounded"
                  />
                  <span>{tab === 'sku' ? 'HSN & GST' : 'Order Info'}</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer text-stone-700">
                  <input
                    type="checkbox"
                    checked={showQr}
                    onChange={(e) => setShowQr(e.target.checked)}
                    className="accent-emerald-800 rounded"
                  />
                  <span className="inline-flex items-center gap-1">
                    <QrCode className="w-3 h-3 text-emerald-800" />
                    QR Code
                  </span>
                </label>
              </div>
            </div>

            {/* Item Selection List */}
            <div className="space-y-2 pt-2 border-t border-stone-200">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-700">
                  Select {tab === 'sku' ? 'Products' : 'Orders'} ({selectedCount})
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={handleSelectAllVisible}
                    className="font-semibold text-emerald-900 hover:underline"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={handleClearSelection}
                    className="font-medium text-stone-500 hover:text-stone-900"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={
                    tab === 'sku'
                      ? 'Search product name or SKU...'
                      : 'Search Order #, AWB, or buyer...'
                  }
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-800"
                />
              </div>

              <div className="max-h-60 overflow-y-auto divide-y divide-stone-200/70 bg-white border border-stone-200 rounded-xl">
                {tab === 'sku' ? (
                  filteredProducts.length === 0 ? (
                    <p className="p-4 text-xs text-stone-500 text-center">No matching products.</p>
                  ) : (
                    filteredProducts.map((p) => {
                      const checked = selectedProductIds.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggleProduct(p.id)}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                            checked ? 'bg-emerald-50/70' : 'hover:bg-stone-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-stone-900 truncate">{p.name}</p>
                            <p className="text-[11px] font-mono text-stone-500 truncate tabular-nums">
                              {p.sku} · {formatINR(p.price)}
                            </p>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                              checked
                                ? 'bg-emerald-900 border-emerald-900 text-white'
                                : 'border-stone-300 bg-white'
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                          </span>
                        </button>
                      );
                    })
                  )
                ) : filteredOrders.length === 0 ? (
                  <p className="p-4 text-xs text-stone-500 text-center">No matching orders.</p>
                ) : (
                  filteredOrders.map((o) => {
                    const checked = selectedOrderIds.includes(o.id);
                    return (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => toggleOrder(o.id)}
                        className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                          checked ? 'bg-emerald-50/70' : 'hover:bg-stone-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-stone-900 truncate">
                            {o.orderNumber} · {o.customerName}
                          </p>
                          <p className="text-[11px] font-mono text-stone-500 truncate">
                            {o.awbNumber ? `AWB ${o.awbNumber}` : 'No AWB (uses Order #)'} · {o.pincode}
                          </p>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                            checked
                              ? 'bg-emerald-900 border-emerald-900 text-white'
                              : 'border-stone-300 bg-white'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Right Live Printable Sticker Sheet Preview */}
          <div className="lg:col-span-8 p-4 sm:p-6 bg-stone-100/80 overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 text-xs text-stone-600">
              <p className="font-medium">
                Live Sticker Preview ({stickers.length}{' '}
                {stickers.length === 1 ? 'label' : 'labels'}) ·{' '}
                {FORMAT_OPTIONS.find((f) => f.id === format)?.label}
              </p>
              <span className="text-[11px] text-emerald-900 font-medium">
                Tip: Test any sticker directly with your camera scanner modal
              </span>
            </div>

            {stickers.length === 0 ? (
              <div className="bg-white border border-dashed border-stone-300 rounded-2xl p-12 text-center space-y-1">
                <Barcode className="w-8 h-8 text-stone-400 mx-auto" />
                <p className="text-sm font-semibold text-stone-700">
                  No {tab === 'sku' ? 'products' : 'orders'} selected
                </p>
                <p className="text-xs text-stone-500">
                  Pick one or more items on the left to generate printable Code 128 barcode stickers.
                </p>
              </div>
            ) : (
              <div
                className={`barcode-print-sheet grid gap-3 ${
                  format === 'thermal_50x25'
                    ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
                    : format === 'thermal_100x60'
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
                }`}
              >
                {stickers.map((s) => (
                  <div
                    key={s.key}
                    className="barcode-sticker-card bg-white border border-stone-300 rounded-lg p-3 flex flex-col justify-between gap-2 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {showStoreName && (
                          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-900 truncate">
                            {settings.storeName}
                          </p>
                        )}
                        <p className="text-xs font-bold text-stone-900 leading-snug line-clamp-2 mt-0.5">
                          {s.title}
                        </p>
                        {format !== 'thermal_50x25' && (
                          <p className="text-[10px] text-stone-500 truncate mt-0.5">
                            {s.subtitle}
                          </p>
                        )}
                        {showPrice && s.priceLine && (
                          <p className="text-[11px] font-bold text-stone-900 tabular-nums mt-1">
                            {s.priceLine}
                          </p>
                        )}
                        {showGst && (
                          <p className="text-[10px] text-stone-500 font-mono truncate mt-0.5">
                            {s.metaLine}
                          </p>
                        )}
                      </div>

                      {showQr && qrMap[s.qrPayload] && (
                        <img
                          src={qrMap[s.qrPayload]}
                          alt={`QR code for ${s.code}`}
                          className={`rounded border border-stone-200 bg-white p-0.5 shrink-0 ${
                            format === 'thermal_100x60' ? 'w-16 h-16' : 'w-12 h-12'
                          }`}
                        />
                      )}
                    </div>

                    <div className="pt-1 border-t border-dashed border-stone-200 flex items-center justify-center bg-white">
                      <BarcodeCanvas
                        value={s.code}
                        height={format === 'thermal_50x25' ? 32 : format === 'thermal_100x60' ? 48 : 38}
                        width={format === 'thermal_50x25' ? 1.3 : 1.7}
                        fontSize={format === 'thermal_50x25' ? 10 : 12}
                        className="max-w-full h-auto"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
