import React, { useEffect, useState } from 'react';
import { Download, Printer, X } from 'lucide-react';
import QRCode from 'qrcode';
import { Order, PublicStoreSettings } from '../types/commerce';
import {
  downloadThermalReceiptPdf,
  formatINR,
  parseOrderDate,
} from '../utils/commerceHelpers';

interface ThermalReceiptModalProps {
  isOpen: boolean;
  order: Order | null;
  settings: PublicStoreSettings;
  upiId?: string;
  onClose: () => void;
}

export function ThermalReceiptModal({
  isOpen,
  order,
  settings,
  upiId,
  onClose,
}: ThermalReceiptModalProps) {
  const [widthMm, setWidthMm] = useState<58 | 80>(80);
  const [upiQrDataUrl, setUpiQrDataUrl] = useState<string>('');

  useEffect(() => {
    if (!isOpen || !order || !upiId?.trim() || order.balanceDue <= 0) {
      setUpiQrDataUrl('');
      return;
    }
    const cleanUpi = upiId.trim();
    const upiUri = `upi://pay?pa=${encodeURIComponent(cleanUpi)}&pn=${encodeURIComponent(
      settings.storeName,
    )}&am=${order.balanceDue.toFixed(2)}&cu=INR&tn=${encodeURIComponent(order.orderNumber)}`;

    let active = true;
    QRCode.toDataURL(upiUri, { width: 120, margin: 1 })
      .then((url) => {
        if (active) setUpiQrDataUrl(url);
      })
      .catch(() => {
        if (active) setUpiQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [isOpen, order, upiId, settings.storeName]);

  if (!isOpen || !order) return null;

  const is58 = widthMm === 58;

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Thermal Receipt Preview"
    >
      <div className="bg-white border border-stone-200 rounded-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-stone-200">
          <div>
            <h3 className="text-sm font-bold text-stone-900">Thermal Receipt Preview</h3>
            <p className="text-xs text-stone-500">
              {order.orderNumber} · Choose 58mm or 80mm roll width
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close thermal receipt modal"
            className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 hover:text-stone-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 p-1 bg-stone-200/80 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setWidthMm(58)}
              className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                is58 ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
              }`}
            >
              58mm Roll
            </button>
            <button
              type="button"
              onClick={() => setWidthMm(80)}
              className={`px-3 py-1 rounded-md font-semibold transition-colors ${
                !is58 ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
              }`}
            >
              80mm Roll
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadThermalReceiptPdf(order, settings, widthMm)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-100 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Save {widthMm}mm PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Receipt
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto bg-stone-100 flex justify-center">
          <div
            className={`thermal-print-sheet bg-white border border-stone-300 shadow-sm font-mono text-stone-900 leading-snug ${
              is58 ? 'w-[220px] p-3 text-[10px]' : 'w-[302px] p-4 text-[11px]'
            }`}
          >
            <div className="text-center border-b border-dashed border-stone-400 pb-2 mb-2">
              <p className={`${is58 ? 'text-xs' : 'text-sm'} font-bold uppercase`}>
                {settings.storeName}
              </p>
              <p className="text-[10px] text-stone-600">
                {[settings.storeCity, settings.storeState].filter(Boolean).join(', ')}
              </p>
              <p className="text-[10px]">GSTIN: {settings.gstin || 'URD'}</p>
              <p className="text-[10px]">Ph: +{settings.whatsappNumber}</p>
            </div>

            <div className="space-y-0.5 border-b border-dashed border-stone-400 pb-2 mb-2 text-[10px]">
              <p>Bill: {order.orderNumber}</p>
              <p>Date: {parseOrderDate(order.createdAt).toLocaleString('en-IN')}</p>
              <p>Party: {order.customerName}</p>
              {order.customerPhone && <p>Ph: {order.customerPhone}</p>}
            </div>

            <div className="border-b border-dashed border-stone-400 pb-2 mb-2">
              <div className="flex justify-between font-bold border-b border-stone-300 pb-1 mb-1">
                <span>ITEM</span>
                <span>QTY &nbsp; AMT</span>
              </div>
              <div className="space-y-1.5">
                {order.items.map((it, idx) => (
                  <div key={`${it.sku}-${idx}`}>
                    <div className="flex justify-between gap-2">
                      <span className="truncate font-semibold">{it.name}</span>
                      <span className="shrink-0 tabular-nums">
                        {it.qty} &nbsp; {it.lineTotal.toFixed(2)}
                      </span>
                    </div>
                    <p className="text-[9px] text-stone-500">
                      @{it.price.toFixed(0)} · GST {it.gstRate}% · {it.sku}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-0.5 tabular-nums border-b border-dashed border-stone-400 pb-2 mb-2">
              <div className="flex justify-between">
                <span>Taxable Value</span>
                <span>{formatINR(order.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Total GST</span>
                <span>{formatINR(order.gstTotal)}</span>
              </div>
              {order.discountTotal > 0 && (
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>-{formatINR(order.discountTotal)}</span>
                </div>
              )}
              <div className={`flex justify-between font-bold pt-1 ${is58 ? 'text-xs' : 'text-sm'}`}>
                <span>NET TOTAL</span>
                <span>{formatINR(order.grandTotal)}</span>
              </div>
            </div>

            <div className="space-y-0.5 tabular-nums text-[10px]">
              <div className="flex justify-between">
                <span>Mode: {order.paymentMethod.toUpperCase()}</span>
                <span>Paid: {formatINR(order.amountPaid)}</span>
              </div>
              {order.balanceDue > 0 && (
                <div className="flex justify-between font-bold text-stone-900">
                  <span>Balance Due</span>
                  <span>{formatINR(order.balanceDue)}</span>
                </div>
              )}
            </div>

            {upiQrDataUrl && order.balanceDue > 0 && (
              <div className="mt-2 pt-2 border-t border-dashed border-stone-400 flex flex-col items-center">
                <img src={upiQrDataUrl} alt="Pay balance via UPI QR" className="w-24 h-24" />
                <p className="text-[9px] mt-1 font-semibold">
                  Scan to pay due {formatINR(order.balanceDue)}
                </p>
              </div>
            )}

            <div className="mt-2 pt-2 border-t border-dashed border-stone-400 text-center text-[9px] text-stone-600">
              <p className="font-semibold text-stone-800">Thank you! Visit again.</p>
              <p>Prices inclusive of GST</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
