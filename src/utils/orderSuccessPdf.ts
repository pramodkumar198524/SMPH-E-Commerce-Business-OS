import jsPDF from 'jspdf';
import QRCode from 'qrcode';
import type { Order, Product, PublicStoreSettings } from '../types/commerce';
import {
  buildOrderTrackUrl,
  normalizeOrderSuccessAutomationConfig,
  type OrderSuccessAutomationConfig,
} from './orderSuccessAutomation';

export interface GeneratedOrderPdfResult {
  blob: Blob;
  blobUrl: string;
  filename: string;
  trackUrl: string;
  qrDataUrl: string;
}

function pdfINR(n: number): string {
  const num = Number(n) || 0;
  return `Rs. ${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function loadImageAsJpegDataUrl(url: string, timeoutMs = 4500): Promise<string | null> {
  return new Promise((resolve) => {
    if (!url || typeof window === 'undefined') {
      resolve(null);
      return;
    }
    if (/^data:image\/(jpeg|jpg|png|webp);base64,/i.test(url)) {
      resolve(url);
      return;
    }
    let settled = false;
    const finish = (val: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 96;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        const sw = img.naturalWidth || img.width || size;
        const sh = img.naturalHeight || img.height || size;
        const scale = Math.min(size / sw, size / sh);
        const dw = Math.max(1, sw * scale);
        const dh = Math.max(1, sh * scale);
        ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
        finish(canvas.toDataURL('image/jpeg', 0.78));
      } catch {
        finish(null);
      }
    };
    img.onerror = () => finish(null);
    img.src = url;
  });
}

function resolveProductImage(productId: string, products: Product[]): string {
  const matched = products.find((p) => p.id === productId);
  if (!matched) return '';
  if (matched.imageUrl) return matched.imageUrl;
  if (Array.isArray(matched.galleryUrls) && matched.galleryUrls.length > 0) {
    return matched.galleryUrls[0] || '';
  }
  return '';
}

export async function generateOrderReceiptPdf(params: {
  order: Order;
  products: Product[];
  settings: PublicStoreSettings;
  config?: OrderSuccessAutomationConfig | null;
}): Promise<GeneratedOrderPdfResult> {
  const { order, products, settings } = params;
  const cfg = normalizeOrderSuccessAutomationConfig(params.config ?? settings.orderSuccessAutomationConfig);
  const trackUrl = buildOrderTrackUrl(order.orderNumber);

  let qrDataUrl = '';
  try {
    qrDataUrl = await QRCode.toDataURL(trackUrl, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#064e3b', light: '#ffffff' },
    });
  } catch {
    qrDataUrl = '';
  }

  const photoMap = new Map<string, string | null>();
  if (cfg.showProductPhotosInPdf) {
    await Promise.all(
      order.items.slice(0, 12).map(async (item) => {
        const imgUrl = resolveProductImage(item.productId, products);
        if (!imgUrl) {
          photoMap.set(item.productId, null);
          return;
        }
        photoMap.set(item.productId, await loadImageAsJpegDataUrl(imgUrl));
      }),
    );
  }

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 36;
  const contentW = pageW - margin * 2;

  // Header Banner
  doc.setFillColor(6, 78, 59); // emerald-900
  doc.rect(0, 0, pageW, 92, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text((settings.storeName || 'Store').slice(0, 42), margin, 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const storeLine = [
    settings.storeAddress,
    settings.storeCity,
    settings.storeState,
    settings.storePincode,
  ]
    .filter(Boolean)
    .join(', ');
  if (storeLine) doc.text(storeLine.slice(0, 82), margin, 56);
  const contactLine = [
    settings.whatsappNumber ? `Phone: ${settings.whatsappNumber}` : '',
    settings.gstin ? `GSTIN: ${settings.gstin}` : '',
  ]
    .filter(Boolean)
    .join('   |   ');
  if (contactLine) doc.text(contactLine.slice(0, 82), margin, 72);

  // Order Confirmed Badge on Right
  doc.setFillColor(251, 191, 36); // amber-400
  doc.roundedRect(pageW - margin - 148, 24, 148, 42, 6, 6, 'F');
  doc.setTextColor(6, 78, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('ORDER CONFIRMED', pageW - margin - 74, 42, { align: 'center' });
  doc.setFontSize(11);
  doc.text(order.orderNumber, pageW - margin - 74, 57, { align: 'center' });

  let y = 112;

  // Metadata Box
  doc.setFillColor(245, 245, 244);
  doc.setDrawColor(214, 211, 209);
  doc.roundedRect(margin, y, contentW, 82, 6, 6, 'FD');

  doc.setTextColor(87, 83, 78);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('BILLED & DELIVERED TO', margin + 12, y + 18);
  doc.text('ORDER SUMMARY', margin + contentW * 0.56, y + 18);

  doc.setTextColor(28, 25, 23);
  doc.setFontSize(10.5);
  doc.text((order.customerName || 'Customer').slice(0, 42), margin + 12, y + 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  if (order.customerPhone) doc.text(`Mobile: ${order.customerPhone}`, margin + 12, y + 49);
  const shipLine = [order.address, order.area, order.city, order.state, order.pincode]
    .filter(Boolean)
    .join(', ');
  const wrappedAddr = doc.splitTextToSize(shipLine || 'Address on file', contentW * 0.5);
  doc.text(wrappedAddr.slice(0, 2), margin + 12, y + 63);

  const rx = margin + contentW * 0.56;
  const dateStr = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  doc.text(`Date: ${dateStr}`, rx, y + 34);
  doc.text(`Payment: ${(order.paymentMethod || 'cod').toUpperCase()} (${(order.paymentStatus || 'pending').toUpperCase()})`, rx, y + 49);
  doc.text(`Status: ${(order.status || 'pending').replace(/_/g, ' ').toUpperCase()}`, rx, y + 64);

  y += 100;

  // Items Header
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.rect(margin, y, contentW, 24, 'FD');
  doc.setTextColor(6, 78, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('ITEM DETAILS', margin + 10, y + 15);
  doc.text('QTY', margin + 320, y + 15, { align: 'center' });
  doc.text('UNIT PRICE', margin + 395, y + 15, { align: 'right' });
  doc.text('AMOUNT', pageW - margin - 10, y + 15, { align: 'right' });
  y += 24;

  // Item Rows with Photos
  for (const item of order.items) {
    const rowH = cfg.showProductPhotosInPdf ? 52 : 34;
    if (y + rowH > pageH - 190) {
      doc.addPage();
      y = 42;
    }

    doc.setDrawColor(231, 229, 228);
    doc.line(margin, y + rowH, pageW - margin, y + rowH);

    let textX = margin + 10;
    if (cfg.showProductPhotosInPdf) {
      const thumbData = photoMap.get(item.productId);
      const tx = margin + 8;
      const ty = y + 6;
      const ts = 40;
      if (thumbData) {
        try {
          doc.addImage(thumbData, 'JPEG', tx, ty, ts, ts);
        } catch {
          doc.setFillColor(245, 245, 244);
          doc.rect(tx, ty, ts, ts, 'F');
        }
      } else {
        doc.setFillColor(240, 253, 244);
        doc.setDrawColor(167, 243, 208);
        doc.roundedRect(tx, ty, ts, ts, 4, 4, 'FD');
        doc.setTextColor(6, 78, 59);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        const initial = (item.name || 'P').trim().charAt(0).toUpperCase();
        doc.text(initial, tx + ts / 2, ty + ts / 2 + 4, { align: 'center' });
      }
      textX = tx + ts + 10;
    }

    doc.setTextColor(28, 25, 23);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text((item.name || 'Item').slice(0, 44), textX, y + (cfg.showProductPhotosInPdf ? 22 : 16));
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 113, 108);
    doc.text(
      `SKU: ${item.sku || '—'}  ·  GST ${item.gstRate || 0}%`,
      textX,
      y + (cfg.showProductPhotosInPdf ? 36 : 27),
    );

    doc.setTextColor(28, 25, 23);
    doc.setFontSize(9.5);
    doc.text(String(item.qty || 1), margin + 320, y + rowH / 2 + 3, { align: 'center' });
    doc.text(pdfINR(item.price || 0), margin + 395, y + rowH / 2 + 3, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.text(pdfINR(item.lineTotal || 0), pageW - margin - 10, y + rowH / 2 + 3, { align: 'right' });
    y += rowH;
  }

  y += 14;
  if (y > pageH - 210) {
    doc.addPage();
    y = 42;
  }

  // Totals Card (Right) + QR / Tracking Card (Left)
  const cardH = 128;
  const qrCardW = contentW * 0.56;
  const totalsW = contentW - qrCardW - 14;

  // Left: QR Code & Inbuilt Clickable Tracking Link
  if (cfg.showQrCodeInPdf || cfg.showTrackingLinkInPdf) {
    doc.setFillColor(240, 253, 244);
    doc.setDrawColor(110, 231, 183);
    doc.roundedRect(margin, y, qrCardW, cardH, 8, 8, 'FD');

    let infoX = margin + 14;
    if (cfg.showQrCodeInPdf && qrDataUrl) {
      doc.addImage(qrDataUrl, 'PNG', margin + 12, y + 14, 96, 96);
      infoX = margin + 120;
    }

    doc.setTextColor(6, 78, 59);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('TRACK & CHECK ORDER', infoX, y + 30);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(68, 64, 60);
    const descLines = doc.splitTextToSize(
      'Scan this QR code or tap the button below to view live status and order details anytime.',
      qrCardW - (infoX - margin) - 12,
    );
    doc.text(descLines.slice(0, 3), infoX, y + 46);

    if (cfg.showTrackingLinkInPdf) {
      const btnW = Math.min(165, qrCardW - (infoX - margin) - 14);
      doc.setFillColor(6, 78, 59);
      doc.roundedRect(infoX, y + 76, btnW, 24, 5, 5, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.textWithLink('CLICK TO TRACK ORDER', infoX + 10, y + 91, { url: trackUrl });
      doc.link(infoX, y + 76, btnW, 24, { url: trackUrl });

      doc.setTextColor(4, 120, 87);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      const shortUrl = trackUrl.length > 44 ? `${trackUrl.slice(0, 44)}...` : trackUrl;
      doc.textWithLink(shortUrl, infoX, y + 112, { url: trackUrl });
    }
  }

  // Right: Totals Breakdown
  const tx = margin + qrCardW + 14;
  doc.setFillColor(250, 250, 249);
  doc.setDrawColor(214, 211, 209);
  doc.roundedRect(tx, y, totalsW, cardH, 8, 8, 'FD');

  const writeTotalRow = (label: string, val: string, rowY: number, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 10 : 8.8);
    doc.setTextColor(bold ? 6 : 68, bold ? 78 : 64, bold ? 59 : 60);
    doc.text(label, tx + 12, rowY);
    doc.text(val, tx + totalsW - 12, rowY, { align: 'right' });
  };

  writeTotalRow('Subtotal', pdfINR(order.subtotal || order.grandTotal), y + 24);
  if ((order.discountTotal || 0) > 0) {
    writeTotalRow('Discount', `- ${pdfINR(order.discountTotal)}`, y + 40);
  }
  writeTotalRow('Delivery Fee', pdfINR(order.shippingFee || 0), y + 56);
  writeTotalRow('GST (Tax)', pdfINR(order.gstTotal || 0), y + 72);
  doc.setDrawColor(168, 162, 158);
  doc.line(tx + 12, y + 81, tx + totalsW - 12, y + 81);
  writeTotalRow('Grand Total', pdfINR(order.grandTotal), y + 96, true);
  writeTotalRow('Paid Now', pdfINR(order.amountPaid || 0), y + 111);
  if ((order.balanceDue || 0) > 0) {
    doc.setTextColor(180, 83, 9);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(`Due: ${pdfINR(order.balanceDue)}`, tx + totalsW - 12, y + 122, { align: 'right' });
  }

  // Footer
  const footerY = pageH - 42;
  doc.setDrawColor(231, 229, 228);
  doc.line(margin, footerY - 12, pageW - margin, footerY - 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(87, 83, 78);
  const footLines = doc.splitTextToSize(
    cfg.pdfFooterNote || 'Thank you for shopping with us!',
    contentW,
  );
  doc.text(footLines.slice(0, 2), pageW / 2, footerY, { align: 'center' });

  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);
  const safeNum = String(order.orderNumber || 'ORDER').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `${safeNum}_Order_Receipt.pdf`;

  return {
    blob,
    blobUrl,
    filename,
    trackUrl,
    qrDataUrl,
  };
}

export function triggerPdfDownload(blob: Blob, filename: string): void {
  if (typeof window === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 4000);
}
