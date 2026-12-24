import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  MessageCircle,
  QrCode,
  X,
} from 'lucide-react';
import type { Order, Product, PublicStoreSettings } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceCore';
import { notifyError, notifySuccess } from '../utils/feedbackToast';
import {
  buildOrderTrackUrl,
  normalizeOrderSuccessAutomationConfig,
  type OrderSuccessAutomationConfig,
  resolveOrderTemplateText,
} from '../utils/orderSuccessAutomation';
import {
  type GeneratedOrderPdfResult,
  generateOrderReceiptPdf,
  triggerPdfDownload,
} from '../utils/orderSuccessPdf';

interface CustomerOrderSuccessModalProps {
  open: boolean;
  order: Order | null;
  products: Product[];
  settings: PublicStoreSettings;
  configOverride?: OrderSuccessAutomationConfig | null;
  isPreview?: boolean;
  lang?: 'en' | 'hi';
  onCheckOrder: (orderNumber: string) => void;
  onClose: () => void;
}

export const CustomerOrderSuccessModal: React.FC<CustomerOrderSuccessModalProps> = ({
  open,
  order,
  products,
  settings,
  configOverride,
  isPreview = false,
  lang = 'en',
  onCheckOrder,
  onClose,
}) => {
  const hi = lang === 'hi';
  const cfg = normalizeOrderSuccessAutomationConfig(
    configOverride ?? settings.orderSuccessAutomationConfig,
  );
  const [pdfResult, setPdfResult] = useState<GeneratedOrderPdfResult | null>(null);
  const [generating, setGenerating] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(cfg.autoOpenPdfPreview);
  const autoDownloadedForRef = useRef<string>('');
  const prevBlobUrlRef = useRef<string>('');

  useEffect(() => {
    if (!open || !order) {
      if (prevBlobUrlRef.current) {
        URL.revokeObjectURL(prevBlobUrlRef.current);
        prevBlobUrlRef.current = '';
      }
      setPdfResult(null);
      return;
    }

    setShowPdfPreview(cfg.autoOpenPdfPreview);

    if (!cfg.autoGeneratePdf) {
      setGenerating(false);
      return;
    }

    let cancelled = false;
    setGenerating(true);

    void generateOrderReceiptPdf({
      order,
      products,
      settings,
      config: cfg,
    })
      .then((res) => {
        if (cancelled) {
          URL.revokeObjectURL(res.blobUrl);
          return;
        }
        if (prevBlobUrlRef.current && prevBlobUrlRef.current !== res.blobUrl) {
          URL.revokeObjectURL(prevBlobUrlRef.current);
        }
        prevBlobUrlRef.current = res.blobUrl;
        setPdfResult(res);

        if (cfg.autoDownloadPdf && !isPreview && autoDownloadedForRef.current !== order.id) {
          autoDownloadedForRef.current = order.id;
          triggerPdfDownload(res.blob, res.filename);
          notifySuccess(
            hi
              ? 'ऑर्डर की PDF रसीद आपके डिवाइस में डाउनलोड हो गई।'
              : 'Order receipt PDF downloaded to your device.',
            hi ? 'PDF तैयार' : 'PDF Downloaded',
          );
        }
      })
      .catch(() => {
        if (!cancelled) {
          notifyError(hi ? 'PDF जनरेट नहीं हो सकी।' : 'Could not generate order PDF.');
        }
      })
      .finally(() => {
        if (!cancelled) setGenerating(false);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, order?.id, isPreview, cfg.autoGeneratePdf, cfg.autoDownloadPdf, cfg.autoOpenPdfPreview]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open || !order) return null;

  const title = resolveOrderTemplateText(cfg.popupTitle, order, settings.storeName);
  const message = resolveOrderTemplateText(cfg.popupMessage, order, settings.storeName);
  const buttonLabel = resolveOrderTemplateText(
    cfg.checkOrderButtonLabel,
    order,
    settings.storeName,
  );
  const trackUrl = pdfResult?.trackUrl || buildOrderTrackUrl(order.orderNumber);

  const handleManualDownload = async () => {
    try {
      if (pdfResult) {
        triggerPdfDownload(pdfResult.blob, pdfResult.filename);
        notifySuccess(hi ? 'PDF डाउनलोड शुरू हुआ।' : 'PDF download started.');
        return;
      }
      setGenerating(true);
      const res = await generateOrderReceiptPdf({ order, products, settings, config: cfg });
      if (prevBlobUrlRef.current) URL.revokeObjectURL(prevBlobUrlRef.current);
      prevBlobUrlRef.current = res.blobUrl;
      setPdfResult(res);
      triggerPdfDownload(res.blob, res.filename);
      setShowPdfPreview(true);
      notifySuccess(hi ? 'PDF डाउनलोड शुरू हुआ।' : 'PDF download started.');
    } catch {
      notifyError(hi ? 'PDF डाउनलोड असफल रहा।' : 'Failed to download PDF.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyTrackLink = async () => {
    try {
      await navigator.clipboard.writeText(trackUrl);
      notifySuccess(hi ? 'ट्रैकिंग लिंक कॉपी हो गया।' : 'Order tracking link copied.');
    } catch {
      notifyError(hi ? 'लिंक कॉपी नहीं हो सका।' : 'Could not copy tracking link.');
    }
  };

  const getProductThumb = (productId: string) => {
    const matched = products.find((p) => p.id === productId);
    return matched?.imageUrl || matched?.galleryUrls?.[0] || '';
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[92] flex items-center justify-center p-3 sm:p-4 bg-stone-950/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-success-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-3xl bg-white shadow-2xl border-2 border-emerald-500 overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Hero Header */}
        <div className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white px-5 py-4 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-emerald-400 text-emerald-950 flex items-center justify-center shrink-0 shadow-lg">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400 text-emerald-950">
                  {order.orderNumber}
                </span>
                {isPreview && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20 text-white">
                    PREVIEW
                  </span>
                )}
              </div>
              <h2
                id="order-success-modal-title"
                className="text-lg sm:text-xl font-extrabold leading-tight mt-1"
              >
                {title}
              </h2>
              <p className="text-xs text-emerald-100/90 mt-1">{message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0"
            aria-label={hi ? 'बंद करें' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {/* Summary + QR Card */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <p className="text-[10px] font-semibold uppercase text-emerald-900">
                    {hi ? 'कुल राशि' : 'Grand Total'}
                  </p>
                  <p className="text-2xl font-extrabold text-emerald-950 tabular-nums">
                    {formatINR(order.grandTotal)}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-[10px] font-bold text-emerald-900 uppercase">
                  {(order.paymentMethod || 'cod').toUpperCase()} · {order.paymentStatus}
                </span>
              </div>

              {/* Product Photos Strip */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {order.items.slice(0, 5).map((item, i) => {
                  const thumb = getProductThumb(item.productId);
                  return (
                    <div
                      key={`${item.productId}_${i}`}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-xl bg-white border border-emerald-100 shrink-0 max-w-[190px]"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={item.name}
                          className="w-9 h-9 rounded-lg object-cover border border-stone-200 shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-900 font-bold text-xs flex items-center justify-center shrink-0">
                          {(item.name || 'P').charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 text-[10px]">
                        <p className="font-bold text-stone-900 truncate">{item.name}</p>
                        <p className="text-stone-500">
                          x{item.qty} · {formatINR(item.lineTotal)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Scannable QR Code */}
            <div className="flex sm:flex-col items-center justify-center gap-2 px-3 py-2 rounded-xl bg-white border border-emerald-200 text-center shrink-0">
              {pdfResult?.qrDataUrl ? (
                <img
                  src={pdfResult.qrDataUrl}
                  alt="Order tracking QR code"
                  className="w-24 h-24 rounded-lg border border-stone-200"
                />
              ) : generating ? (
                <div className="w-24 h-24 rounded-lg bg-stone-50 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
                </div>
              ) : (
                <div className="w-24 h-24 rounded-lg bg-stone-50 flex items-center justify-center text-stone-400">
                  <QrCode className="w-8 h-8" />
                </div>
              )}
              <div className="text-left sm:text-center">
                <p className="text-[10px] font-extrabold text-emerald-950">
                  {hi ? 'स्कैन कर ट्रैक करें' : 'Scan to Track'}
                </p>
                <p className="text-[9px] text-stone-500">
                  {hi ? 'ऑर्डर डिटेल्स कभी भी देखें' : 'Check order anytime'}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onCheckOrder(order.orderNumber)}
              className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-extrabold shadow-md"
            >
              <ExternalLink className="w-4 h-4" />
              {buttonLabel}
            </button>
            <button
              type="button"
              disabled={generating}
              onClick={() => void handleManualDownload()}
              className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-bold disabled:opacity-60"
            >
              {generating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              {hi ? 'ऑर्डर PDF डाउनलोड करें' : 'Download Order PDF'}
            </button>
          </div>

          {/* Utility Row: Toggle PDF Preview, Copy Tracking Link, WhatsApp */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {pdfResult?.blobUrl && (
              <button
                type="button"
                onClick={() => setShowPdfPreview((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white font-semibold text-stone-800 hover:bg-stone-50"
              >
                {showPdfPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showPdfPreview
                  ? hi
                    ? 'PDF प्रीव्यू छुपाएं'
                    : 'Hide PDF Preview'
                  : hi
                    ? 'PDF प्रीव्यू खोलें'
                    : 'Open PDF Preview'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCopyTrackLink()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white font-semibold text-stone-800 hover:bg-stone-50"
            >
              <Copy className="w-3.5 h-3.5" />
              {hi ? 'ट्रैकिंग लिंक कॉपी' : 'Copy Track Link'}
            </button>
            {settings.whatsappNumber && (
              <a
                href={buildWhatsAppLink(
                  settings.whatsappNumber,
                  `${settings.storeName} · Order ${order.orderNumber} (${formatINR(order.grandTotal)})\nTrack: ${trackUrl}`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                {hi ? 'WhatsApp शेयर' : 'Share on WhatsApp'}
              </a>
            )}
          </div>

          {/* Auto-opened In-App PDF Viewer */}
          {cfg.autoGeneratePdf && showPdfPreview && (
            <div className="rounded-2xl border border-stone-200 bg-stone-100 overflow-hidden">
              <div className="px-3.5 py-2 bg-stone-800 text-white flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold truncate">
                  <FileText className="w-3.5 h-3.5 text-emerald-300" />
                  {pdfResult?.filename || `${order.orderNumber}_Order_Receipt.pdf`}
                </span>
                <span className="text-[10px] text-stone-300 shrink-0">
                  {hi ? 'ऑटो PDF प्रीव्यू' : 'Auto PDF Preview'}
                </span>
              </div>
              {generating && !pdfResult?.blobUrl ? (
                <div className="h-56 flex items-center justify-center gap-2 text-xs text-stone-600">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
                  {hi ? 'फोटो व QR के साथ PDF बन रही है...' : 'Generating PDF with photos & QR code...'}
                </div>
              ) : pdfResult?.blobUrl ? (
                <iframe
                  title={`Order PDF ${order.orderNumber}`}
                  src={pdfResult.blobUrl}
                  className="w-full h-[360px] sm:h-[420px] bg-white border-0"
                />
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
