import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  BankReconciliationEntry,
  Customer,
  DebitNote,
  ExpenseEntry,
  Order,
  OrderItem,
  PaymentCustomizationRules,
  PaymentVisibilityPolicy,
  Product,
  PublicStoreSettings,
  PurchaseOrder,
  Quotation,
  RiderLedgerEntry,
  StockAdjustment,
  StockLocation,
  StockTransfer,
  SubscriptionFrequency,
} from '../types/commerce';

import {
  buildWhatsAppLink,
  buildWhatsAppOrderText,
  calculateCartGst,
  checkDeliveryEligibility,
  computeNextDeliveryDate,
  computeVipTier,
  computeWarrantyExpiry,
  DEFAULT_DELIVERY_TIME_SLOTS,
  estimateDeliveryDays,
  estimateDistanceKm,
  evaluatePaymentOptions,
  EXPENSE_CATEGORY_LABELS,
  formatINR,
  generateAwbNumber,
  generateOrderNumber,
  getEffectiveUnitPrice,
  getProductSplitStock,
  getStockLocationLabel,
  makeReferralCode,
  normalizePaymentRules,
  parseOrderDate,
  playDoorbellArrivalSound,
  playOrderAlertSound,
  sanitizeId,
  SUBSCRIPTION_FREQUENCY_LABELS,
} from './commerceCore';
export {
  buildWhatsAppLink,
  buildWhatsAppOrderText,
  calculateCartGst,
  checkDeliveryEligibility,
  computeNextDeliveryDate,
  computeVipTier,
  computeWarrantyExpiry,
  DEFAULT_DELIVERY_TIME_SLOTS,
  estimateDeliveryDays,
  estimateDistanceKm,
  evaluatePaymentOptions,
  EXPENSE_CATEGORY_LABELS,
  formatINR,
  generateAwbNumber,
  generateOrderNumber,
  getEffectiveUnitPrice,
  getProductSplitStock,
  getStockLocationLabel,
  makeReferralCode,
  normalizePaymentRules,
  parseOrderDate,
  playDoorbellArrivalSound,
  playOrderAlertSound,
  sanitizeId,
  SUBSCRIPTION_FREQUENCY_LABELS,
};
export type {
  BuyerTierKey,
  DeliveryEtaResult,
  PaymentEligibilityContext,
  PaymentEligibilityResult,
  VipTierInfo,
  ZoneCheckResult,
} from './commerceCore';

/**
 * Generates and downloads a compliant Indian GST Tax Invoice PDF
 */
export function downloadGstInvoicePdf(order: Order, settings: PublicStoreSettings): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const isIntraState =
    order.state.trim().toLowerCase() === settings.storeState.trim().toLowerCase();

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(24, 24, 27);
  doc.text(settings.storeName, 40, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  doc.text(settings.storeAddress || `${settings.storeCity}, ${settings.storeState} - ${settings.storePincode}`, 40, 64);
  doc.text(`GSTIN: ${settings.gstin || 'URD'}  |  WhatsApp: +${settings.whatsappNumber}`, 40, 78);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(6, 78, 59);
  doc.text('TAX INVOICE (GST)', 420, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(24, 24, 27);
  doc.text(`Invoice No: ${order.orderNumber}`, 420, 64);
  doc.text(`Date: ${new Date().toLocaleDateString('en-IN')}`, 420, 78);
  doc.text(`Channel: ${order.channel.toUpperCase()}`, 420, 92);

  doc.setDrawColor(228, 228, 231);
  doc.line(40, 108, 555, 108);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Bill To / Ship To:', 40, 128);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  let billY = 144;
  if (order.buyerCompanyName) {
    doc.setFont('helvetica', 'bold');
    doc.text(order.buyerCompanyName, 40, billY);
    doc.setFont('helvetica', 'normal');
    billY += 13;
    doc.text(`Attn: ${order.customerName}  |  Ph: ${order.customerPhone}`, 40, billY);
    billY += 13;
  } else {
    doc.text(order.customerName, 40, billY);
    billY += 14;
    doc.text(`Phone: ${order.customerPhone}`, 40, billY);
    billY += 14;
  }
  doc.text(`${order.address}${order.area ? `, ${order.area}` : ''}`, 40, billY);
  billY += 14;
  doc.text(`${order.city ? `${order.city}, ` : ''}${order.state} - ${order.pincode}`, 40, billY);
  if (order.buyerGstin) {
    billY += 13;
    doc.setFont('helvetica', 'bold');
    doc.text(`Buyer GSTIN: ${order.buyerGstin.toUpperCase()}`, 40, billY);
    doc.setFont('helvetica', 'normal');
  }

  doc.setFont('helvetica', 'bold');
  doc.text('Payment & Dispatch:', 350, 128);
  doc.setFont('helvetica', 'normal');
  doc.text(`Payment Method: ${order.paymentMethod.toUpperCase()}`, 350, 144);
  doc.text(`Payment Status: ${order.paymentStatus.replace('_', ' ').toUpperCase()}`, 350, 158);
  doc.text(`Courier / Rider: ${order.courierPartner || order.deliveryBoyName || 'Store Dispatch'}`, 350, 172);
  if (order.awbNumber) {
    doc.text(`AWB Tracking: ${order.awbNumber}`, 350, 186);
  }
  if (order.warrantyMonths || order.warrantyExpiresAt || order.serialNumbers) {
    let wY = order.awbNumber ? 200 : 186;
    doc.setTextColor(6, 78, 59);
    doc.setFont('helvetica', 'bold');
    const wParts: string[] = [];
    if (order.warrantyMonths) wParts.push(`Warranty: ${order.warrantyMonths} mo`);
    if (order.warrantyExpiresAt) wParts.push(`Valid till ${order.warrantyExpiresAt}`);
    if (wParts.length > 0) {
      doc.text(wParts.join(' | '), 350, wY);
      wY += 13;
    }
    if (order.serialNumbers) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.text(`Serial / IMEI: ${order.serialNumbers.slice(0, 60)}`, 350, wY);
      doc.setFontSize(9.5);
    }
    doc.setTextColor(24, 24, 27);
  }

  const rows = order.items.map((item, index) => {
    const divisor = 1 + item.gstRate / 100;
    const taxable = item.lineTotal / divisor;
    const taxAmt = item.lineTotal - taxable;
    return [
      String(index + 1),
      `${item.name}\nSKU: ${item.sku}`,
      item.hsnCode || '-',
      String(item.qty),
      `Rs.${taxable.toFixed(2)}`,
      `${item.gstRate}%`,
      isIntraState
        ? `CGST ${(item.gstRate / 2).toFixed(1)}% + SGST ${(item.gstRate / 2).toFixed(1)}%\nRs.${taxAmt.toFixed(2)}`
        : `IGST ${item.gstRate}%\nRs.${taxAmt.toFixed(2)}`,
      `Rs.${item.lineTotal.toFixed(2)}`,
    ];
  });

  autoTable(doc, {
    startY: Math.max(order.warrantyMonths || order.warrantyExpiresAt || order.serialNumbers ? 228 : 208, billY + 18),
    head: [['#', 'Item Description', 'HSN', 'Qty', 'Taxable', 'GST %', 'Tax Split', 'Total']],
    body: rows,
    theme: 'grid',
    headStyles: { fillColor: [6, 78, 59], textColor: 255, fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 6 },
    columnStyles: {
      0: { cellWidth: 24 },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      7: { halign: 'right' },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 420;
  const summaryX = 365;
  let y = finalY + 24;

  doc.setFontSize(9.5);
  doc.text(`Taxable Value: Rs.${order.subtotal.toFixed(2)}`, summaryX, y);
  y += 16;
  if (isIntraState) {
    doc.text(`CGST: Rs.${(order.gstTotal / 2).toFixed(2)}  |  SGST: Rs.${(order.gstTotal / 2).toFixed(2)}`, summaryX, y);
  } else {
    doc.text(`IGST: Rs.${order.gstTotal.toFixed(2)}`, summaryX, y);
  }
  y += 16;
  if (order.discountTotal > 0) {
    doc.text(`Discount (${order.couponCode || 'Offer'}): -Rs.${order.discountTotal.toFixed(2)}`, summaryX, y);
    y += 16;
  }
  doc.text(`Shipping: Rs.${order.shippingFee.toFixed(2)}`, summaryX, y);
  y += 18;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Grand Total: Rs.${order.grandTotal.toFixed(2)}`, summaryX, y);
  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Amount Paid: Rs.${order.amountPaid.toFixed(2)}`, summaryX, y);
  y += 15;
  doc.text(`Balance Due (COD/Khata): Rs.${order.balanceDue.toFixed(2)}`, summaryX, y);

  doc.setFontSize(8.5);
  doc.setTextColor(113, 113, 122);
  doc.text('Computer generated GST Tax Invoice. Thank you for doing business with us.', 40, 790);

  doc.save(`GST-Invoice-${order.orderNumber}.pdf`);
}

export interface CataloguePdfCustomLink {
  id: string;
  label: string;
  url: string;
  enabled: boolean;
  style?: 'buy' | 'whatsapp' | 'link';
}

export interface CataloguePdfItem {
  id: string;
  name: string;
  category: string;
  description?: string;
  sku: string;
  hsnCode: string;
  price: number;
  mrp: number;
  gstRate: number;
  quantity: string;
  unit: string;
  sellerName: string;
  extraInfo: string;
  imageUrl?: string;
  buyUrl?: string;
}

export interface CataloguePdfOptions {
  title: string;
  subtitle: string;
  sellerName?: string;
  sellerPhone?: string;
  extraHeaderNote?: string;
  bannerImageUrl?: string;
  includeImages?: boolean;
  includeQuantity?: boolean;
  includeSellerColumn?: boolean;
  includeExtraInfo?: boolean;
  includeMrp: boolean;
  includeGst: boolean;
  includeSku: boolean;
  includeBuyButton?: boolean;
  buyButtonLabel?: string;
  customLinks?: CataloguePdfCustomLink[];
  layoutMode?: 'box' | 'table';
  pageOrientation?: 'portrait' | 'landscape';
  cardDirection?: 'vertical' | 'horizontal';
}

export function sanitizeCatalogueLinkUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/^(tel:|mailto:)/i.test(trimmed)) return trimmed.slice(0, 400);
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return null;
  } catch {
    return null;
  }
}

async function loadImageAsJpegDataUrl(src?: string, size = 120): Promise<string | null> {
  const clean = (src || '').trim();
  if (!clean || typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timeoutId = window.setTimeout(() => resolve(null), 4500);
    img.onload = () => {
      window.clearTimeout(timeoutId);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);
        const scale = Math.min(size / (img.naturalWidth || size), size / (img.naturalHeight || size));
        const drawW = (img.naturalWidth || size) * scale;
        const drawH = (img.naturalHeight || size) * scale;
        const dx = (size - drawW) / 2;
        const dy = (size - drawH) / 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timeoutId);
      resolve(null);
    };
    img.src = clean;
  });
}

/**
 * Generates and downloads a formatted Business PDF Product Catalogue with optional product images, custom links, buy buttons, box/table layout, and vertical/horizontal orientation
 */
export async function downloadProductCataloguePdf(
  items: Array<Product | CataloguePdfItem>,
  settings: PublicStoreSettings,
  options: CataloguePdfOptions,
): Promise<void> {
  const includeImages = options.includeImages ?? true;
  const includeQuantity = options.includeQuantity ?? true;
  const includeSellerColumn = options.includeSellerColumn ?? false;
  const includeExtraInfo = options.includeExtraInfo ?? true;
  const includeBuyButton = options.includeBuyButton ?? true;
  const buyButtonLabel = (options.buyButtonLabel || 'Buy Now').trim().slice(0, 24) || 'Buy Now';
  const layoutMode = options.layoutMode || 'box';
  const pageOrientation = options.pageOrientation || 'portrait';
  const cardDirection = options.cardDirection || 'vertical';
  const resolvedSeller = (options.sellerName || settings.storeName).trim() || settings.storeName;
  const resolvedPhone = (options.sellerPhone || `+${settings.whatsappNumber}`).trim();
  const baseDomain = (settings.customDomain || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const fallbackStoreUrl = baseDomain ? `https://${baseDomain}` : '';

  const enabledCustomLinks = (options.customLinks || [])
    .filter((l) => l.enabled && l.label.trim())
    .map((l) => ({ ...l, safeUrl: sanitizeCatalogueLinkUrl(l.url) }))
    .filter((l): l is CataloguePdfCustomLink & { safeUrl: string } => Boolean(l.safeUrl));

  const normalizedItems: CataloguePdfItem[] = items.map((item) => {
    if ('quantity' in item && 'sellerName' in item && 'extraInfo' in item) {
      return item;
    }
    return {
      id: item.id,
      name: item.name,
      category: item.category,
      description: item.description,
      sku: item.sku,
      hsnCode: item.hsnCode,
      price: item.price,
      mrp: item.mrp,
      gstRate: item.gstRate,
      quantity: String(item.stock),
      unit: item.unit,
      sellerName: item.merchantName || resolvedSeller,
      extraInfo: item.description || '',
      imageUrl: item.imageUrl,
      buyUrl: item.sourceUrl || (fallbackStoreUrl ? `${fallbackStoreUrl}/#/shop?o=product%3A${encodeURIComponent(item.id)}` : ''),
    };
  });

  const [bannerDataUrl, itemImageDataUrls] = await Promise.all([
    options.bannerImageUrl ? loadImageAsJpegDataUrl(options.bannerImageUrl, 128) : Promise.resolve(null),
    includeImages
      ? Promise.all(normalizedItems.map((it) => loadImageAsJpegDataUrl(it.imageUrl, 140)))
      : Promise.resolve(normalizedItems.map(() => null)),
  ]);

  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: pageOrientation });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 28;
  const contentWidth = pageWidth - marginX * 2;
  const headerHeight = options.extraHeaderNote?.trim() ? 106 : 90;

  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, pageWidth, headerHeight, 'F');

  if (bannerDataUrl) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(pageWidth - marginX - 58, 16, 56, 56, 6, 6, 'F');
    doc.addImage(bannerDataUrl, 'JPEG', pageWidth - marginX - 55, 19, 50, 50);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.text((options.title || `${resolvedSeller} Product Catalogue`).slice(0, pageOrientation === 'landscape' ? 70 : 48), marginX, 36);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text((options.subtitle || 'Wholesale & Direct Retail Price List (INR)').slice(0, pageOrientation === 'landscape' ? 100 : 72), marginX, 54);
  doc.setFontSize(8.5);
  doc.text(
    `Seller: ${resolvedSeller}   |   Contact: ${resolvedPhone}   |   GSTIN: ${settings.gstin}`,
    marginX,
    70,
  );
  if (options.extraHeaderNote?.trim()) {
    doc.setTextColor(209, 250, 229);
    doc.text(options.extraHeaderNote.trim().slice(0, pageOrientation === 'landscape' ? 125 : 90), marginX, 86);
  }

  let cursorY = headerHeight + 12;

  // Draw clickable Custom Links & CTA Buttons bar below header
  if (enabledCustomLinks.length > 0) {
    let lx = marginX;
    let ly = cursorY;
    const btnH = 22;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    for (const link of enabledCustomLinks) {
      const labelTxt = link.label.slice(0, 28);
      const btnW = Math.min(contentWidth, Math.max(76, doc.getTextWidth(labelTxt) + 22));
      if (lx + btnW > pageWidth - marginX) {
        lx = marginX;
        ly += btnH + 6;
      }
      if (link.style === 'whatsapp') {
        doc.setFillColor(22, 163, 74);
        doc.setTextColor(255, 255, 255);
      } else if (link.style === 'buy') {
        doc.setFillColor(6, 78, 59);
        doc.setTextColor(255, 255, 255);
      } else {
        doc.setFillColor(244, 244, 245);
        doc.setDrawColor(212, 212, 216);
        doc.setTextColor(24, 24, 27);
      }
      doc.roundedRect(lx, ly, btnW, btnH, 4, 4, link.style === 'link' ? 'FD' : 'F');
      doc.text(labelTxt, lx + btnW / 2, ly + 14, { align: 'center' });
      doc.link(lx, ly, btnW, btnH, { url: link.safeUrl });
      lx += btnW + 8;
    }
    cursorY = ly + btnH + 14;
  }

  const resolveItemBuyUrl = (p: CataloguePdfItem): string | null => {
    const direct = sanitizeCatalogueLinkUrl(p.buyUrl);
    if (direct) return direct;
    const firstBuy = enabledCustomLinks.find((l) => l.style === 'buy');
    if (firstBuy) return firstBuy.safeUrl;
    if (fallbackStoreUrl) {
      return sanitizeCatalogueLinkUrl(`${fallbackStoreUrl}/#/shop?o=product%3A${encodeURIComponent(p.id)}`);
    }
    return sanitizeCatalogueLinkUrl(buildWhatsAppLink(settings.whatsappNumber, `Hi, I want to buy: ${p.name} (Rs.${p.price})`));
  };

  if (layoutMode === 'box') {
    const cols =
      cardDirection === 'horizontal'
        ? 2
        : pageOrientation === 'landscape'
          ? 4
          : 3;
    const gap = 10;
    const cardW = (contentWidth - gap * (cols - 1)) / cols;
    const cardH =
      cardDirection === 'horizontal'
        ? 116
        : (includeImages ? 104 : 24) +
          (includeExtraInfo ? 20 : 0) +
          (includeSellerColumn || options.includeSku ? 16 : 0) +
          (includeBuyButton ? 28 : 0) +
          68;

    normalizedItems.forEach((p, idx) => {
      const col = idx % cols;
      if (col === 0 && idx > 0) {
        cursorY += cardH + gap;
      }
      if (col === 0 && cursorY + cardH > pageHeight - 34) {
        doc.addPage();
        cursorY = 26;
      }

      const x = marginX + col * (cardW + gap);
      const y = cursorY;

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(214, 211, 209);
      doc.roundedRect(x, y, cardW, cardH, 6, 6, 'FD');

      const imgData = itemImageDataUrls[idx];
      const pad = 8;

      if (cardDirection === 'horizontal') {
        const imgBox = includeImages ? 80 : 0;
        if (includeImages) {
          if (imgData) {
            doc.addImage(imgData, 'JPEG', x + pad, y + (cardH - imgBox) / 2, imgBox, imgBox);
          } else {
            doc.setFillColor(245, 245, 244);
            doc.roundedRect(x + pad, y + (cardH - imgBox) / 2, imgBox, imgBox, 4, 4, 'F');
            doc.setFontSize(7);
            doc.setTextColor(120, 113, 108);
            doc.text('NO IMG', x + pad + 24, y + cardH / 2 + 2);
          }
        }
        const tx = x + pad + (includeImages ? imgBox + 8 : 0);
        const tw = cardW - pad * 2 - (includeImages ? imgBox + 8 : 0);
        let ty = y + 18;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(24, 24, 27);
        const nameLines = doc.splitTextToSize(p.name, tw).slice(0, 2);
        doc.text(nameLines, tx, ty);
        ty += nameLines.length * 11 + 2;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 100, 100);
        const metaParts = [p.category];
        if (includeQuantity && p.quantity) metaParts.push(`Qty: ${p.quantity} ${p.unit}`);
        if (options.includeSku && p.sku) metaParts.push(p.sku);
        if (options.includeGst) metaParts.push(`${p.gstRate}% GST`);
        doc.text(metaParts.filter(Boolean).join(' · ').slice(0, 48), tx, ty);
        ty += 11;

        if (includeSellerColumn && p.sellerName) {
          doc.text(`Seller: ${p.sellerName}`.slice(0, 40), tx, ty);
          ty += 10;
        }
        if (includeExtraInfo && p.extraInfo.trim()) {
          doc.setTextColor(6, 95, 70);
          doc.text(p.extraInfo.trim().slice(0, 44), tx, ty);
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(6, 78, 59);
        doc.text(`Rs.${p.price.toLocaleString('en-IN')}`, tx, y + cardH - (includeBuyButton ? 34 : 12));
        if (options.includeMrp && p.mrp > p.price) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(150, 150, 150);
          doc.text(`MRP Rs.${p.mrp.toLocaleString('en-IN')}`, tx + 62, y + cardH - (includeBuyButton ? 34 : 12));
        }

        if (includeBuyButton) {
          const bW = Math.min(tw, 120);
          const bH = 20;
          const bX = tx;
          const bY = y + cardH - 26;
          doc.setFillColor(6, 78, 59);
          doc.roundedRect(bX, bY, bW, bH, 4, 4, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.setTextColor(255, 255, 255);
          doc.text(buyButtonLabel, bX + bW / 2, bY + 13, { align: 'center' });
          const buyUrl = resolveItemBuyUrl(p);
          if (buyUrl) doc.link(bX, bY, bW, bH, { url: buyUrl });
        }
      } else {
        let ty = y + pad;
        if (includeImages) {
          const imgSize = 86;
          const ix = x + (cardW - imgSize) / 2;
          if (imgData) {
            doc.addImage(imgData, 'JPEG', ix, ty, imgSize, imgSize);
          } else {
            doc.setFillColor(245, 245, 244);
            doc.roundedRect(ix, ty, imgSize, imgSize, 4, 4, 'F');
            doc.setFontSize(7);
            doc.setTextColor(120, 113, 108);
            doc.text('NO IMG', ix + imgSize / 2, ty + imgSize / 2 + 2, { align: 'center' });
          }
          ty += imgSize + 10;
        } else {
          ty += 8;
        }

        const tw = cardW - pad * 2;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(24, 24, 27);
        const nameLines = doc.splitTextToSize(p.name, tw).slice(0, 2);
        doc.text(nameLines, x + pad, ty);
        ty += nameLines.length * 10.5 + 2;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(100, 100, 100);
        const subMeta = [p.category, includeQuantity && p.quantity ? `Qty ${p.quantity}` : '', options.includeGst ? `${p.gstRate}% GST` : '']
          .filter(Boolean)
          .join(' · ');
        doc.text(subMeta.slice(0, 34), x + pad, ty);
        ty += 10;

        if (includeSellerColumn || options.includeSku) {
          const row2 = [
            includeSellerColumn && p.sellerName ? p.sellerName : '',
            options.includeSku && p.sku ? p.sku : '',
          ]
            .filter(Boolean)
            .join(' · ');
          doc.text(row2.slice(0, 34), x + pad, ty);
          ty += 10;
        }
        if (includeExtraInfo && p.extraInfo.trim()) {
          doc.setTextColor(6, 95, 70);
          doc.text(p.extraInfo.trim().slice(0, 32), x + pad, ty);
        }

        const priceY = y + cardH - (includeBuyButton ? 34 : 12);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(6, 78, 59);
        doc.text(`Rs.${p.price.toLocaleString('en-IN')}`, x + pad, priceY);
        if (options.includeMrp && p.mrp > p.price) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(150, 150, 150);
          doc.text(`MRP ${p.mrp.toLocaleString('en-IN')}`, x + cardW - pad, priceY, { align: 'right' });
        }

        if (includeBuyButton) {
          const bY = y + cardH - 25;
          const bH = 19;
          doc.setFillColor(6, 78, 59);
          doc.roundedRect(x + pad, bY, tw, bH, 4, 4, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.setTextColor(255, 255, 255);
          doc.text(buyButtonLabel, x + cardW / 2, bY + 12.5, { align: 'center' });
          const buyUrl = resolveItemBuyUrl(p);
          if (buyUrl) doc.link(x + pad, bY, tw, bH, { url: buyUrl });
        }
      }
    });
  } else {
    const headCols: string[] = [];
    if (includeImages) headCols.push('Image');
    headCols.push('Product & Details');
    if (includeSellerColumn) headCols.push('Seller');
    if (options.includeSku) headCols.push('SKU / HSN');
    if (options.includeMrp) headCols.push('MRP');
    headCols.push('Price / Rate');
    if (includeQuantity) headCols.push('Qty');
    if (options.includeGst) headCols.push('GST');
    if (includeBuyButton) headCols.push('Buy');

    const buyColIdx = includeBuyButton ? headCols.length - 1 : -1;

    const bodyRows = normalizedItems.map((p) => {
      const row: string[] = [];
      if (includeImages) row.push('');

      const detailLines = [p.name];
      if (p.category) detailLines.push(p.category);
      if (includeExtraInfo && p.extraInfo.trim()) {
        detailLines.push(p.extraInfo.trim().slice(0, 95));
      }
      row.push(detailLines.join('\n'));

      if (includeSellerColumn) row.push(p.sellerName || resolvedSeller);
      if (options.includeSku) row.push(`${p.sku}\nHSN: ${p.hsnCode}`);
      if (options.includeMrp) row.push(`Rs.${p.mrp.toLocaleString('en-IN')}`);
      row.push(`Rs.${p.price.toLocaleString('en-IN')}\n/${p.unit}`);
      if (includeQuantity) row.push(`${p.quantity || '1'} ${p.unit}`);
      if (options.includeGst) row.push(`${p.gstRate}%`);
      if (includeBuyButton) row.push(buyButtonLabel);
      return row;
    });

    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [headCols],
      body: bodyRows,
      theme: 'striped',
      headStyles: { fillColor: [24, 24, 27], textColor: 255, fontSize: 8.5 },
      styles: {
        fontSize: 8,
        cellPadding: 6,
        valign: 'middle',
        minCellHeight: includeImages ? 48 : 26,
      },
      columnStyles: {
        ...(includeImages ? { 0: { cellWidth: 48, halign: 'center' as const } } : {}),
        ...(buyColIdx >= 0 ? { [buyColIdx]: { cellWidth: 64, halign: 'center' as const } } : {}),
      },
      didDrawCell: (data) => {
        if (data.section !== 'body') return;
        if (includeImages && data.column.index === 0) {
          const imgData = itemImageDataUrls[data.row.index];
          const boxX = data.cell.x + 4;
          const boxY = data.cell.y + 4;
          const boxSize = 40;
          if (imgData) {
            doc.addImage(imgData, 'JPEG', boxX, boxY, boxSize, boxSize);
          } else {
            doc.setDrawColor(214, 211, 209);
            doc.setFillColor(245, 245, 244);
            doc.roundedRect(boxX, boxY, boxSize, boxSize, 4, 4, 'FD');
            doc.setFontSize(7);
            doc.setTextColor(120, 113, 108);
            doc.text('NO IMG', boxX + 7, boxY + 22);
          }
        }
        if (includeBuyButton && data.column.index === buyColIdx) {
          const p = normalizedItems[data.row.index];
          const bx = data.cell.x + 4;
          const bw = data.cell.width - 8;
          const bh = 18;
          const by = data.cell.y + (data.cell.height - bh) / 2;
          doc.setFillColor(6, 78, 59);
          doc.roundedRect(bx, by, bw, bh, 3, 3, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.5);
          doc.text(buyButtonLabel, bx + bw / 2, by + 12, { align: 'center' });
          const buyUrl = resolveItemBuyUrl(p);
          if (buyUrl) doc.link(bx, by, bw, bh, { url: buyUrl });
        }
      },
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(113, 113, 122);
    doc.text(
      `Generated on ${new Date().toLocaleDateString('en-IN')} by ${resolvedSeller} · ${settings.customDomain} · Page ${i}/${totalPages}`,
      marginX,
      pageHeight - 16,
    );
  }

  const safeFile = resolvedSeller.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-|-$/g, '') || 'Store';
  doc.save(`${safeFile}-Catalogue.pdf`);
}

/**
 * Excel Bulk Catalog Export & Import helpers using SheetJS
 */
export function exportProductsToExcel(products: Product[], filename = 'VyaparBazaar-Catalog.xlsx'): void {
  const sheetRows = products.map((p) => ({
    SKU: p.sku,
    ESIN_ASIN: p.esinCode || '',
    Name: p.name,
    Category: p.category,
    Description: p.description || '',
    Price: p.price,
    MRP: p.mrp,
    GST_Percent: p.gstRate,
    HSN_Code: p.hsnCode,
    Stock: p.stock,
    Unit: p.unit,
    Published: p.isPublished ? 'YES' : 'NO',
    Image_URL: p.imageUrl || '',
  }));
  const ws = XLSX.utils.json_to_sheet(sheetRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Products');
  XLSX.writeFile(wb, filename);
}

export function downloadExcelTemplate(): void {
  const sampleRows = [
    {
      SKU: 'VB-NEW-101',
      ESIN_ASIN: 'B09XSAMPLE',
      Name: 'Copper Hammered Water Bottle 1L',
      Category: 'Brassware',
      Description: 'Leak-proof pure copper ayurvedic water bottle',
      Price: 990,
      MRP: 1290,
      GST_Percent: 12,
      HSN_Code: '74181022',
      Stock: 45,
      Unit: 'Piece',
      Published: 'YES',
      Image_URL: '/src/assets/images/product_brass_cookware_1797095575735.jpg',
    },
  ];
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Products');
  XLSX.writeFile(wb, 'VyaparBazaar-Product-Template.xlsx');
}

export async function parseExcelProducts(file: File): Promise<Omit<Product, 'createdAt' | 'updatedAt'>[]> {
  const data = await file.arrayBuffer();
  const workbook = XLSX.read(data, { type: 'array' });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet);

  return rows
    .filter((r) => String(r.Name || r.name || '').trim().length >= 2)
    .map((r, idx) => {
      const skuRaw = String(r.SKU || r.sku || `VB-XLS-${idx + 1}`).trim();
      const sku = skuRaw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 40) || `VB-XLS-${idx + 1}`;
      const esinRaw = String(r.ESIN_ASIN || r.ESIN || r.ASIN || r.esinCode || '').trim();
      const esinCode = esinRaw.replace(/[^a-zA-Z0-9_-]/g, '').toUpperCase().slice(0, 40);
      const price = Number(r.Price ?? r.price ?? 0) || 0;
      const mrp = Number(r.MRP ?? r.mrp ?? price) || price;
      const gstRate = Math.min(28, Math.max(0, Number(r.GST_Percent ?? r.gstRate ?? 18) || 0));
      const stock = Math.max(0, Number(r.Stock ?? r.stock ?? 0) || 0);
      const publishedVal = String(r.Published ?? r.isPublished ?? 'YES').toUpperCase();

      return {
        id: sanitizeId(`prod_${sku.toLowerCase()}`),
        sku,
        esinCode,
        name: String(r.Name || r.name).trim().slice(0, 140),
        category: String(r.Category || r.category || 'General').trim().slice(0, 60),
        description: String(r.Description || r.description || '').trim().slice(0, 1000),
        price,
        mrp,
        gstRate,
        hsnCode: String(r.HSN_Code || r.hsnCode || '999999').trim().slice(0, 20),
        stock,
        unit: String(r.Unit || r.unit || 'Piece').trim().slice(0, 30),
        imageUrl: String(r.Image_URL || r.imageUrl || '').trim().slice(0, 500),
        isPublished: publishedVal !== 'NO' && publishedVal !== 'FALSE',
      };
    });
}

/**
 * Downloads a thermal roll receipt PDF (58mm or 80mm width) without popups
 */
export function downloadThermalReceiptPdf(
  order: Order,
  settings: PublicStoreSettings,
  widthMm: 58 | 80 = 80,
): void {
  const is58 = widthMm === 58;
  const lineCount = order.items.length;
  const heightMm = Math.max(125, 96 + lineCount * (is58 ? 11 : 9));
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [widthMm, heightMm],
  });

  const pad = is58 ? 3.5 : 4.5;
  const rightX = widthMm - pad;
  const centerX = widthMm / 2;
  let y = 7;

  doc.setFont('courier', 'bold');
  doc.setFontSize(is58 ? 9.5 : 11);
  doc.text(settings.storeName.slice(0, is58 ? 22 : 28), centerX, y, { align: 'center' });
  y += 4;

  doc.setFont('courier', 'normal');
  doc.setFontSize(is58 ? 6.2 : 7);
  const addrLine = `${settings.storeCity || ''}${settings.storeState ? `, ${settings.storeState}` : ''}`.trim();
  if (addrLine) {
    doc.text(addrLine.slice(0, is58 ? 30 : 38), centerX, y, { align: 'center' });
    y += 3.2;
  }
  doc.text(`GSTIN: ${settings.gstin || 'URD'}`, centerX, y, { align: 'center' });
  y += 3.2;
  doc.text(`Ph: +${settings.whatsappNumber}`, centerX, y, { align: 'center' });
  y += 3;

  const sep = '-'.repeat(is58 ? 28 : 38);
  doc.text(sep, centerX, y, { align: 'center' });
  y += 3.5;

  doc.text(`Bill: ${order.orderNumber}`, pad, y);
  y += 3.2;
  doc.text(`Date: ${parseOrderDate(order.createdAt).toLocaleString('en-IN')}`, pad, y);
  y += 3.2;
  doc.text(`Cust: ${order.customerName.slice(0, is58 ? 20 : 28)}`, pad, y);
  y += 3;
  doc.text(sep, centerX, y, { align: 'center' });
  y += 3.5;

  doc.setFont('courier', 'bold');
  doc.text('ITEM', pad, y);
  doc.text('QTY  AMT', rightX, y, { align: 'right' });
  y += 3;
  doc.setFont('courier', 'normal');

  order.items.forEach((it) => {
    const label = it.name.slice(0, is58 ? 16 : 24);
    doc.text(label, pad, y);
    doc.text(`${it.qty}  ${it.lineTotal.toFixed(2)}`, rightX, y, { align: 'right' });
    y += 3.1;
    doc.setFontSize(is58 ? 5.6 : 6.2);
    doc.text(`@${it.price.toFixed(0)} · GST ${it.gstRate}% · ${it.sku}`, pad, y);
    y += is58 ? 3.5 : 3.2;
    doc.setFontSize(is58 ? 6.2 : 7);
  });

  doc.text(sep, centerX, y, { align: 'center' });
  y += 3.5;

  doc.text('Taxable Value:', pad, y);
  doc.text(`Rs.${order.subtotal.toFixed(2)}`, rightX, y, { align: 'right' });
  y += 3.2;
  doc.text('Total GST:', pad, y);
  doc.text(`Rs.${order.gstTotal.toFixed(2)}`, rightX, y, { align: 'right' });
  y += 3.2;
  if (order.discountTotal > 0) {
    doc.text('Discount:', pad, y);
    doc.text(`-Rs.${order.discountTotal.toFixed(2)}`, rightX, y, { align: 'right' });
    y += 3.2;
  }

  doc.setFont('courier', 'bold');
  doc.setFontSize(is58 ? 8 : 9);
  doc.text('NET TOTAL:', pad, y);
  doc.text(`Rs.${order.grandTotal.toFixed(2)}`, rightX, y, { align: 'right' });
  y += 4;

  doc.setFont('courier', 'normal');
  doc.setFontSize(is58 ? 6.2 : 7);
  doc.text(`Mode: ${order.paymentMethod.toUpperCase()}`, pad, y);
  doc.text(`Paid: Rs.${order.amountPaid.toFixed(0)}`, rightX, y, { align: 'right' });
  y += 3.2;
  if (order.balanceDue > 0) {
    doc.setFont('courier', 'bold');
    doc.text(`Balance Due: Rs.${order.balanceDue.toFixed(2)}`, pad, y);
    y += 3.5;
    doc.setFont('courier', 'normal');
  }

  doc.text(sep, centerX, y, { align: 'center' });
  y += 3.8;
  doc.text('Thank you! Visit again.', centerX, y, { align: 'center' });
  y += 3.2;
  doc.text('Prices inclusive of GST', centerX, y, { align: 'center' });

  doc.save(`${order.orderNumber}-${widthMm}mm.pdf`);
}

/**
 * Exports a GSTR-1 ready multi-sheet Excel workbook (B2CS Invoices, HSN Summary, GST Slab Summary, Returns)
 */
export function exportGstr1Excel(
  orders: Order[],
  settings: PublicStoreSettings,
  label = 'All',
): void {
  const activeOrders = orders.filter(
    (o) => o.status !== 'cancelled' && o.status !== 'returned' && o.status !== 'refunded',
  );
  const returnOrders = orders.filter(
    (o) => o.status === 'return_requested' || o.status === 'returned' || o.status === 'refunded',
  );

  // Sheet 1: Invoice Register (B2C / POS)
  const invoiceRows = activeOrders.map((o) => {
    const isIntra =
      (o.state || '').trim().toLowerCase() === (settings.storeState || '').trim().toLowerCase();
    const cgst = isIntra ? Number((o.gstTotal / 2).toFixed(2)) : 0;
    const sgst = isIntra ? Number((o.gstTotal / 2).toFixed(2)) : 0;
    const igst = isIntra ? 0 : Number(o.gstTotal.toFixed(2));
    return {
      Invoice_Number: o.orderNumber,
      Invoice_Date: parseOrderDate(o.createdAt).toLocaleDateString('en-IN'),
      Channel: o.channel.toUpperCase(),
      Customer_Name: o.customerName,
      Place_Of_Supply: o.state || settings.storeState,
      Pincode: o.pincode || '',
      Payment_Mode: o.paymentMethod.toUpperCase(),
      Status: o.status.toUpperCase(),
      Taxable_Value: Number(o.subtotal.toFixed(2)),
      CGST: cgst,
      SGST: sgst,
      IGST: igst,
      Total_GST: Number(o.gstTotal.toFixed(2)),
      Discount: Number((o.discountTotal || 0).toFixed(2)),
      Shipping: Number((o.shippingFee || 0).toFixed(2)),
      Invoice_Total: Number(o.grandTotal.toFixed(2)),
    };
  });

  // Sheet 2: HSN Summary
  const hsnMap = new Map<
    string,
    { hsn: string; gstRate: number; qty: number; gross: number; taxable: number; tax: number }
  >();
  activeOrders.forEach((o) => {
    o.items.forEach((it) => {
      const hsn = (it.hsnCode || '999999').trim();
      const key = `${hsn}|${it.gstRate}`;
      const existing = hsnMap.get(key) || {
        hsn,
        gstRate: it.gstRate,
        qty: 0,
        gross: 0,
        taxable: 0,
        tax: 0,
      };
      const taxable = it.lineTotal / (1 + it.gstRate / 100);
      existing.qty += it.qty;
      existing.gross += it.lineTotal;
      existing.taxable += taxable;
      existing.tax += it.lineTotal - taxable;
      hsnMap.set(key, existing);
    });
  });
  const hsnRows = Array.from(hsnMap.values()).map((r) => ({
    HSN_Code: r.hsn,
    GST_Rate_Percent: r.gstRate,
    Total_Qty: r.qty,
    Taxable_Value: Number(r.taxable.toFixed(2)),
    Total_GST: Number(r.tax.toFixed(2)),
    Gross_Value: Number(r.gross.toFixed(2)),
  }));

  // Sheet 3: GST Rate Slab Summary (GSTR-1 Table 7 B2CS)
  const slabMap = new Map<number, { rate: number; taxable: number; tax: number; gross: number }>();
  hsnRows.forEach((r) => {
    const cur = slabMap.get(r.GST_Rate_Percent) || {
      rate: r.GST_Rate_Percent,
      taxable: 0,
      tax: 0,
      gross: 0,
    };
    cur.taxable += r.Taxable_Value;
    cur.tax += r.Total_GST;
    cur.gross += r.Gross_Value;
    slabMap.set(r.GST_Rate_Percent, cur);
  });
  const slabRows = Array.from(slabMap.values())
    .sort((a, b) => a.rate - b.rate)
    .map((s) => ({
      GST_Slab: `${s.rate}%`,
      Taxable_Value: Number(s.taxable.toFixed(2)),
      CGST_Estimate: Number((s.tax / 2).toFixed(2)),
      SGST_Estimate: Number((s.tax / 2).toFixed(2)),
      Total_GST: Number(s.tax.toFixed(2)),
      Total_Sales: Number(s.gross.toFixed(2)),
    }));

  // Sheet 4: Returns & Credit Notes
  const returnRows = returnOrders.map((o) => ({
    Order_Number: o.orderNumber,
    Date: parseOrderDate(o.createdAt).toLocaleDateString('en-IN'),
    Customer: o.customerName,
    Status: o.status.toUpperCase(),
    Reason: o.returnReason || '-',
    Refund_Amount: Number((o.refundAmount ?? o.grandTotal).toFixed(2)),
    Restocked: o.restockedAt ? 'YES' : 'NO',
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(invoiceRows.length ? invoiceRows : [{ Note: 'No active invoices in selected period' }]), 'Invoices');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(hsnRows.length ? hsnRows : [{ Note: 'No HSN rows' }]), 'HSN_Summary');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(slabRows.length ? slabRows : [{ Note: 'No GST slabs' }]), 'GST_Slab_B2CS');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(returnRows.length ? returnRows : [{ Note: 'No returns or refunds' }]), 'Returns_CreditNotes');

  const stamp = new Date().toISOString().slice(0, 10);
  const safeStore = (settings.storeName || 'Store').replace(/[^a-z0-9-_]+/gi, '-');
  XLSX.writeFile(wb, `${safeStore}-GSTR1-${label}-${stamp}.xlsx`);
}

/**
 * Generates and downloads a Khata (Udhaar / Jama) account statement PDF for a CRM party
 */
export function downloadKhataStatementPdf(
  customer: Customer,
  entries: {
    entryType: 'debit' | 'credit';
    amount: number;
    mode: string;
    note?: string;
    referenceOrder?: string;
    createdAt?: Order['createdAt'];
  }[],
  settings: PublicStoreSettings,
  upiId?: string,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(24, 24, 27);
  doc.text(settings.storeName, 40, 46);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  doc.text(`GSTIN: ${settings.gstin || 'URD'}  |  WhatsApp: +${settings.whatsappNumber}`, 40, 62);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(6, 78, 59);
  doc.text('KHATA ACCOUNT STATEMENT', 380, 46);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(24, 24, 27);
  doc.text(`Date: ${new Date().toLocaleDateString('en-IN')}`, 380, 62);

  doc.setDrawColor(228, 228, 231);
  doc.line(40, 76, 555, 76);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Party: ${customer.name}`, 40, 96);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Phone: ${customer.phone}  |  City: ${customer.city || settings.storeCity}${customer.gstin ? `  |  GSTIN: ${customer.gstin}` : ''}`,
    40,
    112,
  );
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(customer.khataBalance > 0 ? 180 : 6, customer.khataBalance > 0 ? 83 : 95, customer.khataBalance > 0 ? 9 : 70);
  doc.text(
    `Closing Balance: ${formatINR(customer.khataBalance)} (${customer.khataBalance > 0 ? 'Due / Lena Hai' : 'Settled'})`,
    40,
    130,
  );
  doc.setTextColor(24, 24, 27);

  let totalDebit = 0;
  let totalCredit = 0;
  const rows = entries.map((e, idx) => {
    if (e.entryType === 'debit') totalDebit += e.amount;
    else totalCredit += e.amount;
    return [
      String(idx + 1),
      parseOrderDate(e.createdAt).toLocaleDateString('en-IN'),
      e.note || e.referenceOrder || 'Khata transaction',
      e.mode.toUpperCase(),
      e.entryType === 'debit' ? formatINR(e.amount) : '-',
      e.entryType === 'credit' ? formatINR(e.amount) : '-',
    ];
  });

  autoTable(doc, {
    startY: 146,
    head: [['#', 'Date', 'Particulars / Reference', 'Mode', 'Udhaar (+)', 'Jama (-)']],
    body: rows.length > 0 ? rows : [['-', '-', 'No entries recorded yet', '-', '-', '-']],
    theme: 'striped',
    headStyles: { fillColor: [6, 78, 59], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 6 },
    columnStyles: {
      4: { halign: 'right' },
      5: { halign: 'right' },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 260;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(`Total Udhaar (Given): ${formatINR(totalDebit)}`, 40, finalY + 26);
  doc.text(`Total Jama (Received): ${formatINR(totalCredit)}`, 230, finalY + 26);
  doc.text(`Net Due: ${formatINR(customer.khataBalance)}`, 425, finalY + 26);

  if (upiId && upiId.trim().includes('@') && customer.khataBalance > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(6, 78, 59);
    doc.text(
      `Pay pending balance via UPI: ${upiId.trim()} (Amount: Rs.${customer.khataBalance.toFixed(2)})`,
      40,
      finalY + 46,
    );
  }

  const safeName = customer.name.replace(/[^a-z0-9-_]+/gi, '-').slice(0, 30) || 'Party';
  doc.save(`Khata-${safeName}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

/**
 * Generates a Dispatch Manifest PDF for selected orders (rider/courier handover sheet)
 */
export function downloadDispatchManifestPdf(
  orders: Order[],
  settings: PublicStoreSettings,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(24, 24, 27);
  doc.text(`${settings.storeName} — Dispatch Manifest`, 36, 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  const totalCodDue = orders.reduce((s, o) => s + (o.balanceDue || 0), 0);
  doc.text(
    `Generated: ${new Date().toLocaleString('en-IN')}  |  Parcels: ${orders.length}  |  Total Balance / COD to Collect: ${formatINR(totalCodDue)}`,
    36,
    56,
  );

  const body = orders.map((o, i) => [
    String(i + 1),
    o.orderNumber,
    o.awbNumber || '-',
    `${o.customerName}\n${o.customerPhone}`,
    `${o.address}${o.city ? `, ${o.city}` : ''} - ${o.pincode}`,
    o.courierPartner || o.deliveryBoyName || 'Unassigned',
    o.items.map((it) => `${it.name} x${it.qty}`).join(', ').slice(0, 60),
    `${o.paymentMethod.toUpperCase()}\nDue: ${formatINR(o.balanceDue)}`,
    '__________',
  ]);

  autoTable(doc, {
    startY: 70,
    head: [['#', 'Order #', 'AWB', 'Customer', 'Address', 'Rider / Courier', 'Items', 'Payment / Due', 'Sign']],
    body,
    theme: 'grid',
    headStyles: { fillColor: [24, 24, 27], fontSize: 8 },
    styles: { fontSize: 7.5, cellPadding: 5, valign: 'middle' },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 240;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(24, 24, 27);
  doc.text('Dispatched By: ______________________', 36, Math.min(545, finalY + 34));
  doc.text('Rider / Courier Signature: ______________________', 320, Math.min(545, finalY + 34));
  doc.text('Handover Time: ______________', 620, Math.min(545, finalY + 34));

  doc.save(`Dispatch-Manifest-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export interface MerchantPayoutRow {
  merchantId: string;
  businessName: string;
  ownerName: string;
  role: string;
  commissionPercent: number;
  unitsSold: number;
  ordersCount: number;
  grossSales: number;
  commissionAmount: number;
  netPayout: number;
}

export function exportMerchantPayoutsExcel(
  rows: MerchantPayoutRow[],
  settings: PublicStoreSettings,
): void {
  const sheetRows = rows.map((r) => ({
    Merchant: r.businessName,
    Owner: r.ownerName,
    Role: r.role,
    Orders: r.ordersCount,
    Units_Sold: r.unitsSold,
    Gross_Sales: Number(r.grossSales.toFixed(2)),
    Commission_Percent: r.commissionPercent,
    Platform_Commission: Number(r.commissionAmount.toFixed(2)),
    Net_Payout_Payable: Number(r.netPayout.toFixed(2)),
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetRows), 'Merchant_Payouts');
  const safeStore = (settings.storeName || 'Store').replace(/[^a-z0-9-_]+/gi, '-');
  XLSX.writeFile(wb, `${safeStore}-Merchant-Payouts-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportRiderCodSettlementCsv(
  rows: {
    riderName: string;
    phone: string;
    zone: string;
    activeOrders: number;
    deliveredCount: number;
    codCollectedToday: number;
    pendingCodDue: number;
    settled: boolean;
  }[],
  dateStr: string,
): void {
  const ws = XLSX.utils.json_to_sheet(
    rows.map((r) => ({
      Date: dateStr,
      Rider_Name: r.riderName,
      Phone: r.phone,
      Zone: r.zone,
      Active_Orders: r.activeOrders,
      Delivered_Orders: r.deliveredCount,
      COD_Collected_Today: Number(r.codCollectedToday.toFixed(2)),
      Pending_COD_With_Rider: Number(r.pendingCodDue.toFixed(2)),
      Handover_Status: r.settled ? 'SETTLED' : 'PENDING',
    })),
  );
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'COD_Settlement');
  XLSX.writeFile(wb, `Rider-COD-Settlement-${dateStr}.xlsx`);
}

/**
 * Resolves the effective unit price for a product considering selected variant and wholesale qty slabs.
 */
/**
 * Downloads a printable Rider Ledger Settlement / Handover Receipt PDF with signature lines.
 */
export function downloadRiderSettlementReceiptPdf(payload: {
  settings: PublicStoreSettings;
  riderName: string;
  riderPhone?: string;
  riderZone?: string;
  dateStr: string;
  receiptNo: string;
  entryTypeLabel: string;
  mode: string;
  amount: number;
  note?: string;
  summary?: {
    codDelivered: number;
    cashAdvance: number;
    fuelPaid: number;
    totalCashInHand: number;
    deposited: number;
    variance: number;
  };
}): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const { settings } = payload;

  // Header band
  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 595, 86, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text(settings.storeName, 40, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(209, 250, 229);
  doc.text(`GSTIN: ${settings.gstin || 'URD'}  |  Ph: +${settings.whatsappNumber}`, 40, 56);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text('RIDER SETTLEMENT RECEIPT', 375, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Receipt #: ${payload.receiptNo}`, 375, 56);
  doc.text(`Date: ${payload.dateStr}`, 375, 70);

  // Rider block
  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Rider / Delivery Partner Details', 40, 118);
  doc.setDrawColor(214, 211, 209);
  doc.line(40, 125, 555, 125);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Name: ${payload.riderName}`, 40, 145);
  doc.text(`Zone: ${payload.riderZone || '-'}`, 240, 145);
  doc.text(`Phone: ${payload.riderPhone || '-'}`, 410, 145);
  doc.text(`Transaction Type: ${payload.entryTypeLabel}`, 40, 165);
  doc.text(`Mode: ${payload.mode.toUpperCase()}`, 240, 165);
  doc.text(`Amount: ${formatINR(payload.amount)}`, 410, 165);
  if (payload.note) {
    doc.text(`Note / Ref: ${payload.note}`, 40, 185);
  }

  let nextY = payload.note ? 212 : 196;

  if (payload.summary) {
    const s = payload.summary;
    autoTable(doc, {
      startY: nextY,
      margin: { left: 40, right: 40 },
      head: [['Reconciliation Particular', 'Amount (INR)']],
      body: [
        ['COD Cash Delivered (Day)', formatINR(s.codDelivered)],
        ['Cash Advance Issued (Day)', formatINR(s.cashAdvance)],
        ['Total Cash in Hand (COD + Advance)', formatINR(s.totalCashInHand)],
        ['Deposited / COD Settlement', formatINR(s.deposited)],
        ['Fuel Allowance Paid (Operating Expense)', formatINR(s.fuelPaid)],
        [
          s.variance > 0
            ? 'Closing Variance (SHORTFALL DUE)'
            : s.variance < 0
              ? 'Closing Variance (EXCESS)'
              : 'Closing Variance (BALANCED)',
          formatINR(Math.abs(s.variance)),
        ],
      ],
      theme: 'grid',
      headStyles: { fillColor: [24, 24, 27], fontSize: 9 },
      styles: { fontSize: 9.5, cellPadding: 8 },
      columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
    });
    nextY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 380) + 34;
  } else {
    doc.setFillColor(245, 245, 244);
    doc.roundedRect(40, nextY, 515, 58, 6, 6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`${payload.entryTypeLabel}: ${formatINR(payload.amount)}`, 56, nextY + 34);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(82, 82, 91);
    doc.text(`Payment Mode: ${payload.mode.toUpperCase()}`, 400, nextY + 34);
    nextY += 98;
  }

  // Signature lines
  doc.setTextColor(24, 24, 27);
  doc.setFontSize(9);
  doc.line(40, nextY + 46, 220, nextY + 46);
  doc.text('Rider Signature', 40, nextY + 62);
  doc.text(payload.riderName, 40, nextY + 75);

  doc.line(370, nextY + 46, 555, nextY + 46);
  doc.text('Cashier / Authorized Signatory', 370, nextY + 62);
  doc.text(settings.storeName, 370, nextY + 75);

  doc.setFontSize(8);
  doc.setTextColor(120, 113, 108);
  doc.text(
    `Computer-generated cash handover receipt · Printed ${new Date().toLocaleString('en-IN')}`,
    40,
    Math.min(805, nextY + 115),
  );

  const safeRider = payload.riderName.replace(/[^a-z0-9-_]+/gi, '-');
  doc.save(`Rider-Receipt-${safeRider}-${payload.dateStr}.pdf`);
}


export function downloadExpenseProfitPdf(
  orders: Order[],
  expenses: ExpenseEntry[],
  riderFuelTotal: number,
  settings: PublicStoreSettings,
  periodLabel: string,
): void {
  const validOrders = orders.filter(
    (o) => o.status !== 'cancelled' && o.status !== 'returned' && o.status !== 'refunded',
  );
  const grossSales = validOrders.reduce((s, o) => s + (o.grandTotal || 0), 0);
  const gstCollected = validOrders.reduce((s, o) => s + (o.gstTotal || 0), 0);
  const purchaseBills = expenses
    .filter((e) => e.category === 'purchase_bill')
    .reduce((s, e) => s + e.amount, 0);
  const operatingExp = expenses
    .filter((e) => e.category !== 'purchase_bill')
    .reduce((s, e) => s + e.amount, 0);
  const totalOutflow = purchaseBills + operatingExp + riderFuelTotal;
  const netProfit = grossSales - totalOutflow;

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(24, 24, 27);
  doc.text(`${settings.storeName} — Profit & Expense Report`, 40, 44);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  doc.text(
    `Period: ${periodLabel}  |  GSTIN: ${settings.gstin || 'URD'}  |  Generated: ${new Date().toLocaleDateString('en-IN')}`,
    40,
    60,
  );

  autoTable(doc, {
    startY: 76,
    head: [['P&L Metric', 'Amount (INR)']],
    body: [
      ['Gross Sales (excl. Cancelled/Returned)', formatINR(grossSales)],
      ['GST Collected on Sales', formatINR(gstCollected)],
      ['Purchase Bills (Stock Inward)', formatINR(purchaseBills)],
      ['Shop Operating Expenses (Rent/Salary/Utility/etc.)', formatINR(operatingExp)],
      ['Rider Fuel Allowances', formatINR(riderFuelTotal)],
      ['Total Purchases + Expenses', formatINR(totalOutflow)],
      ['Estimated Net Profit (Sales - Outflow)', formatINR(netProfit)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [6, 78, 59], fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 6 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  const nextY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 220) + 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Recorded Expenses & Purchase Bills (${expenses.length})`, 40, nextY);

  autoTable(doc, {
    startY: nextY + 8,
    head: [['Date', 'Category', 'Title', 'Vendor / Bill #', 'Mode', 'Amount']],
    body: expenses.length
      ? expenses.map((e) => [
          e.dateStr,
          EXPENSE_CATEGORY_LABELS[e.category],
          e.title,
          [e.vendorName, e.billNumber].filter(Boolean).join(' · ') || '-',
          e.mode.toUpperCase(),
          formatINR(e.amount),
        ])
      : [['-', '-', 'No expenses recorded in period', '-', '-', '-']],
    theme: 'striped',
    headStyles: { fillColor: [24, 24, 27], fontSize: 8 },
    styles: { fontSize: 8, cellPadding: 5 },
    columnStyles: { 5: { halign: 'right' } },
  });

  doc.save(`Profit-Expense-Report-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportExpensesExcel(
  orders: Order[],
  expenses: ExpenseEntry[],
  riderFuelTotal: number,
  settings: PublicStoreSettings,
): void {
  const validOrders = orders.filter(
    (o) => o.status !== 'cancelled' && o.status !== 'returned' && o.status !== 'refunded',
  );
  const grossSales = validOrders.reduce((s, o) => s + (o.grandTotal || 0), 0);
  const purchaseBills = expenses
    .filter((e) => e.category === 'purchase_bill')
    .reduce((s, e) => s + e.amount, 0);
  const operatingExp = expenses
    .filter((e) => e.category !== 'purchase_bill')
    .reduce((s, e) => s + e.amount, 0);

  const summarySheet = XLSX.utils.json_to_sheet([
    { Metric: 'Gross Sales', Amount_INR: Number(grossSales.toFixed(2)) },
    { Metric: 'Purchase Bills', Amount_INR: Number(purchaseBills.toFixed(2)) },
    { Metric: 'Operating Expenses', Amount_INR: Number(operatingExp.toFixed(2)) },
    { Metric: 'Rider Fuel Allowances', Amount_INR: Number(riderFuelTotal.toFixed(2)) },
    {
      Metric: 'Estimated Net Profit',
      Amount_INR: Number((grossSales - purchaseBills - operatingExp - riderFuelTotal).toFixed(2)),
    },
  ]);

  const expenseSheet = XLSX.utils.json_to_sheet(
    expenses.length
      ? expenses.map((e) => ({
          Date: e.dateStr,
          Category: EXPENSE_CATEGORY_LABELS[e.category],
          Title: e.title,
          Vendor: e.vendorName || '',
          Bill_Number: e.billNumber || '',
          Mode: e.mode.toUpperCase(),
          Amount_INR: Number(e.amount.toFixed(2)),
          Note: e.note || '',
        }))
      : [{ Note: 'No expenses recorded' }],
  );

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Profit_Summary');
  XLSX.utils.book_append_sheet(wb, expenseSheet, 'Expenses_Bills');
  const safeStore = (settings.storeName || 'Store').replace(/[^a-z0-9-_]+/gi, '-');
  XLSX.writeFile(wb, `${safeStore}-Profit-Expenses-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function buildRiderLedgerEntryReceiptPayload(
  entry: RiderLedgerEntry,
  settings: PublicStoreSettings,
  riderPhone?: string,
  riderZone?: string,
) {
  const labels: Record<RiderLedgerEntry['entryType'], string> = {
    cash_advance: 'Cash Advance',
    fuel_allowance: 'Fuel Allowance',
    cod_settlement: 'COD Settlement',
  };
  return {
    settings,
    riderName: entry.riderName,
    riderPhone,
    riderZone,
    dateStr: entry.dateStr,
    receiptNo: entry.id.slice(-8).toUpperCase(),
    entryTypeLabel: labels[entry.entryType],
    mode: entry.mode,
    amount: entry.amount,
    note: entry.note,
  };
}

export interface MonthlyRiderPayoutRow {
  riderName: string;
  zone: string;
  phone: string;
  deliveredOrders: number;
  ratePerDelivery: number;
  deliveryEarnings: number;
  fuelPaid: number;
  advancesDeducted: number;
  netPayable: number;
}

/**
 * Generates and downloads a monthly rider earnings & per-delivery payout sheet PDF
 */
export function downloadMonthlyRiderPayoutPdf(params: {
  settings: PublicStoreSettings;
  monthStr: string;
  ratePerDelivery: number;
  rows: MonthlyRiderPayoutRow[];
}): void {
  const { settings, monthStr, ratePerDelivery, rows } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });

  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 842, 74, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(`${settings.storeName} — Monthly Rider Payout Sheet`, 36, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `Month: ${monthStr}   |   Rate per Delivery: Rs.${ratePerDelivery.toFixed(2)}   |   Generated: ${new Date().toLocaleDateString('en-IN')}   |   GSTIN: ${settings.gstin || 'URD'}`,
    36,
    56,
  );

  const totals = rows.reduce(
    (acc, r) => ({
      deliveredOrders: acc.deliveredOrders + r.deliveredOrders,
      deliveryEarnings: acc.deliveryEarnings + r.deliveryEarnings,
      fuelPaid: acc.fuelPaid + r.fuelPaid,
      advancesDeducted: acc.advancesDeducted + r.advancesDeducted,
      netPayable: acc.netPayable + r.netPayable,
    }),
    { deliveredOrders: 0, deliveryEarnings: 0, fuelPaid: 0, advancesDeducted: 0, netPayable: 0 },
  );

  const body = rows.length
    ? rows.map((r, i) => [
        String(i + 1),
        r.riderName,
        r.zone || '-',
        String(r.deliveredOrders),
        `Rs.${r.ratePerDelivery.toFixed(2)}`,
        formatINR(r.deliveryEarnings),
        formatINR(r.fuelPaid),
        formatINR(r.advancesDeducted),
        formatINR(r.netPayable),
      ])
    : [['-', 'No delivery riders found', '-', '0', '-', '-', '-', '-', '-']];

  autoTable(doc, {
    startY: 92,
    margin: { left: 36, right: 36 },
    head: [[
      '#',
      'Rider Name',
      'Zone',
      'Delivered Orders',
      'Rate',
      'Delivery Earnings',
      'Fuel Paid (+)',
      'Advances Deducted (-)',
      'Net Payable',
    ]],
    body,
    foot: [[
      '',
      'GRAND TOTAL',
      `${rows.length} riders`,
      String(totals.deliveredOrders),
      '',
      formatINR(totals.deliveryEarnings),
      formatINR(totals.fuelPaid),
      formatINR(totals.advancesDeducted),
      formatINR(totals.netPayable),
    ]],
    theme: 'grid',
    headStyles: { fillColor: [24, 24, 27], fontSize: 8.5 },
    footStyles: { fillColor: [236, 253, 245], textColor: [6, 78, 59], fontStyle: 'bold', fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 6 },
    columnStyles: {
      0: { cellWidth: 28, halign: 'center' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY = Math.min(
    525,
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 280) + 40,
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(68, 64, 60);
  doc.text('Formula: Net Payable = (Delivered Orders × Per-Delivery Rate) + Fuel Allowances − Cash Advances', 36, finalY - 16);
  doc.text('Prepared By (Store Manager): _______________________', 36, finalY + 18);
  doc.text('Approved By (Owner): _______________________', 320, finalY + 18);
  doc.text('Disbursement Date: _______________', 600, finalY + 18);

  const safeStore = (settings.storeName || 'Store').replace(/[^a-z0-9-_]+/gi, '-');
  doc.save(`${safeStore}-Rider-Payout-${monthStr}.pdf`);
}

export interface SupplierLedgerExportRow {
  name: string;
  contactName: string;
  phone: string;
  gstin: string;
  city: string;
  category: string;
  openingBalance: number;
  purchaseBillsTotal: number;
  totalPaid: number;
  payableBalance: number;
}

export function exportSuppliersExcel(
  rows: SupplierLedgerExportRow[],
  settings: PublicStoreSettings,
): void {
  const sheetRows = rows.map((r) => ({
    Supplier: r.name,
    Contact_Person: r.contactName || '',
    Phone: r.phone,
    GSTIN: r.gstin || '',
    City: r.city || '',
    Category: r.category || '',
    Opening_Balance_INR: Number(r.openingBalance.toFixed(2)),
    Purchase_Bills_INR: Number(r.purchaseBillsTotal.toFixed(2)),
    Total_Paid_INR: Number(r.totalPaid.toFixed(2)),
    Payable_Balance_INR: Number(r.payableBalance.toFixed(2)),
  }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(sheetRows.length ? sheetRows : [{ Note: 'No suppliers added' }]),
    'Suppliers_Ledger',
  );
  const safeStore = (settings.storeName || 'Store').replace(/[^a-z0-9-_]+/gi, '-');
  XLSX.writeFile(wb, `${safeStore}-Suppliers-Ledger-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/**
 * Generates and downloads a Daily Cash Register Shift Close Summary PDF
 */
export function downloadCashShiftPdf(params: {
  settings: PublicStoreSettings;
  dateStr: string;
  openingFloat: number;
  cashSales: number;
  cashCodSettled: number;
  cashExpenses: number;
  cashRiderOut: number;
  expectedCash: number;
  countedCash?: number;
  variance?: number;
  status: 'open' | 'closed';
  note?: string;
}): void {
  const {
    settings,
    dateStr,
    openingFloat,
    cashSales,
    cashCodSettled,
    cashExpenses,
    cashRiderOut,
    expectedCash,
    countedCash,
    variance,
    status,
    note,
  } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 595, 76, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(`${settings.storeName} — Cash Register Shift Summary`, 36, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `Date: ${dateStr}   |   Status: ${status.toUpperCase()}   |   Generated: ${new Date().toLocaleString('en-IN')}`,
    36,
    56,
  );

  autoTable(doc, {
    startY: 96,
    margin: { left: 36, right: 36 },
    head: [['Cash Drawer Component', 'Direction', 'Amount (INR)']],
    body: [
      ['Opening Cash Float', '+', formatINR(openingFloat)],
      ['Cash Sales (POS / Paid Cash Orders)', '+', formatINR(cashSales)],
      ['Rider COD Cash Settlements Deposited', '+', formatINR(cashCodSettled)],
      ['Cash Shop Expenses & Purchase Bills', '−', formatINR(cashExpenses)],
      ['Rider Cash Advances & Fuel (Cash)', '−', formatINR(cashRiderOut)],
      ['Expected Cash in Drawer', '=', formatINR(expectedCash)],
      ...(typeof countedCash === 'number'
        ? [['Actual Counted Cash', 'Counted', formatINR(countedCash)]]
        : []),
      ...(typeof variance === 'number'
        ? [[
            variance > 0 ? 'Excess Cash' : variance < 0 ? 'Cash Shortfall' : 'Variance',
            variance === 0 ? 'Balanced' : variance > 0 ? 'Excess' : 'Short',
            formatINR(Math.abs(variance)),
          ]]
        : []),
    ],
    theme: 'grid',
    headStyles: { fillColor: [24, 24, 27], fontSize: 9 },
    styles: { fontSize: 9.5, cellPadding: 7 },
    columnStyles: { 2: { halign: 'right', fontStyle: 'bold' } },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 280) + 26;
  if (note?.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(68, 64, 60);
    doc.text(`Shift Note: ${note.trim()}`, 36, finalY);
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(24, 24, 27);
  doc.text('Cashier Signature: _____________________', 36, finalY + 46);
  doc.text('Verified By (Owner): _____________________', 320, finalY + 46);

  const safeStore = (settings.storeName || 'Store').replace(/[^a-z0-9-_]+/gi, '-');
  doc.save(`${safeStore}-Cash-Shift-${dateStr}.pdf`);
}

export interface PurchaseOrderPdfItem {
  name: string;
  sku?: string;
  qty: number;
  unit?: string;
  rate: number;
}

/**
 * Generates and downloads a formatted Supplier Purchase Order (PO) PDF
 */
export function downloadPurchaseOrderPdf(params: {
  settings: PublicStoreSettings;
  poNumber: string;
  supplierName: string;
  supplierPhone: string;
  supplierGstin?: string;
  supplierCity?: string;
  expectedDate?: string;
  notes?: string;
  items: PurchaseOrderPdfItem[];
}): void {
  const {
    settings,
    poNumber,
    supplierName,
    supplierPhone,
    supplierGstin,
    supplierCity,
    expectedDate,
    notes,
    items,
  } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(24, 24, 27);
  doc.text(settings.storeName, 40, 48);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  doc.text(
    settings.storeAddress || `${settings.storeCity}, ${settings.storeState} - ${settings.storePincode}`,
    40,
    63,
  );
  doc.text(`GSTIN: ${settings.gstin || 'URD'}  |  Phone: +${settings.whatsappNumber}`, 40, 76);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(6, 78, 59);
  doc.text('PURCHASE ORDER', 405, 48);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(24, 24, 27);
  doc.text(`PO #: ${poNumber}`, 405, 63);
  doc.text(`Date: ${new Date().toLocaleDateString('en-IN')}`, 405, 76);
  if (expectedDate) doc.text(`Expected By: ${expectedDate}`, 405, 89);

  doc.setDrawColor(228, 228, 231);
  doc.line(40, 102, 555, 102);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Supplier / Vendor:', 40, 120);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(supplierName, 40, 136);
  doc.text(
    `Phone: ${supplierPhone}${supplierCity ? `  |  City: ${supplierCity}` : ''}${supplierGstin ? `  |  GSTIN: ${supplierGstin}` : ''}`,
    40,
    150,
  );

  let total = 0;
  const rows = items.map((it, idx) => {
    const line = Number((it.qty * it.rate).toFixed(2));
    total += line;
    return [
      String(idx + 1),
      `${it.name}${it.sku ? `\nSKU: ${it.sku}` : ''}`,
      `${it.qty} ${it.unit || 'pcs'}`,
      formatINR(it.rate),
      formatINR(line),
    ];
  });

  autoTable(doc, {
    startY: 168,
    head: [['#', 'Item Description', 'Order Qty', 'Est. Rate', 'Est. Amount']],
    body: rows.length ? rows : [['-', 'No items listed', '-', '-', '-']],
    foot: [['', 'Estimated PO Total', '', '', formatINR(total)]],
    theme: 'grid',
    headStyles: { fillColor: [6, 78, 59], fontSize: 8.5 },
    footStyles: { fillColor: [236, 253, 245], textColor: [6, 78, 59], fontStyle: 'bold', fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 6 },
    columnStyles: {
      0: { cellWidth: 26, halign: 'center' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
    },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 320) + 24;
  if (notes?.trim()) {
    doc.setFontSize(9);
    doc.setTextColor(68, 64, 60);
    doc.text(`Instructions: ${notes.trim()}`, 40, finalY);
  }
  doc.setFontSize(8.5);
  doc.setTextColor(113, 113, 122);
  doc.text(
    'Please confirm stock availability, final GST rates, and dispatch timeline on WhatsApp.',
    40,
    Math.min(780, finalY + 34),
  );
  doc.save(`PO-${poNumber}-${supplierName.replace(/[^a-z0-9-_]+/gi, '-').slice(0, 24)}.pdf`);
}

/**
 * Generates and downloads a formatted Quotation / Estimate PDF (Not a Tax Invoice)
 */
export function downloadQuotationPdf(params: {
  settings: PublicStoreSettings;
  quoteNumber: string;
  validUntil: string;
  customerName: string;
  customerPhone: string;
  discountTotal: number;
  subtotal: number;
  gstTotal: number;
  grandTotal: number;
  notes?: string;
  items: OrderItem[];
}): void {
  const {
    settings,
    quoteNumber,
    validUntil,
    customerName,
    customerPhone,
    discountTotal,
    subtotal,
    gstTotal,
    grandTotal,
    notes,
    items,
  } = params;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(24, 24, 27);
  doc.text(settings.storeName, 40, 48);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  doc.text(
    settings.storeAddress || `${settings.storeCity}, ${settings.storeState} - ${settings.storePincode}`,
    40,
    63,
  );
  doc.text(`GSTIN: ${settings.gstin || 'URD'}  |  WhatsApp: +${settings.whatsappNumber}`, 40, 76);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(180, 83, 9);
  doc.text('QUOTATION / ESTIMATE', 378, 48);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(24, 24, 27);
  doc.text(`Quote #: ${quoteNumber}`, 378, 63);
  doc.text(`Date: ${new Date().toLocaleDateString('en-IN')}`, 378, 76);
  doc.text(`Valid Until: ${validUntil}`, 378, 89);

  doc.setDrawColor(228, 228, 231);
  doc.line(40, 102, 555, 102);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Prepared For:', 40, 122);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${customerName}  (${customerPhone || '—'})`, 40, 138);

  const body = items.map((it, i) => [
    String(i + 1),
    `${it.name}\nSKU: ${it.sku}`,
    it.hsnCode || '-',
    String(it.qty),
    formatINR(it.price),
    `${it.gstRate}%`,
    formatINR(it.lineTotal),
  ]);

  autoTable(doc, {
    startY: 156,
    head: [['#', 'Item Description', 'HSN', 'Qty', 'Unit Price', 'GST', 'Amount']],
    body,
    theme: 'grid',
    headStyles: { fillColor: [24, 24, 27], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 6 },
    columnStyles: {
      0: { cellWidth: 24, halign: 'center' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
    },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 320) + 24;
  const x = 365;
  doc.setFontSize(9.5);
  doc.text(`Taxable Value: ${formatINR(subtotal)}`, x, finalY);
  doc.text(`Estimated GST: ${formatINR(gstTotal)}`, x, finalY + 16);
  let y = finalY + 32;
  if (discountTotal > 0) {
    doc.text(`Discount: -${formatINR(discountTotal)}`, x, y);
    y += 16;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Estimated Total: ${formatINR(grandTotal)}`, x, y + 4);

  if (notes?.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(68, 64, 60);
    doc.text(`Terms & Notes: ${notes.trim()}`, 40, y + 36);
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(120, 113, 108);
  doc.text(
    'This is an Estimate / Quotation only — NOT a GST Tax Invoice. Prices valid until specified date.',
    40,
    785,
  );
  doc.save(`Quotation-${quoteNumber}.pdf`);
}

/**
 * Generates and downloads a GSTR-1 Tax Filing Summary PDF (B2CS Slabs, HSN Summary, Returns)
 */
export function downloadGstr1Pdf(
  orders: Order[],
  settings: PublicStoreSettings,
  periodLabel = 'All Time',
): void {
  const activeOrders = orders.filter(
    (o) => o.status !== 'cancelled' && o.status !== 'returned' && o.status !== 'refunded',
  );
  const returnOrders = orders.filter(
    (o) => o.status === 'return_requested' || o.status === 'returned' || o.status === 'refunded',
  );

  let totalTaxable = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;
  let totalGross = 0;

  const slabMap = new Map<number, { rate: number; taxable: number; tax: number; gross: number }>();
  const hsnMap = new Map<
    string,
    { hsn: string; rate: number; qty: number; taxable: number; tax: number; gross: number }
  >();

  activeOrders.forEach((o) => {
    const isIntra =
      (o.state || '').trim().toLowerCase() === (settings.storeState || '').trim().toLowerCase();
    totalTaxable += o.subtotal || 0;
    totalGross += o.grandTotal || 0;
    if (isIntra) {
      totalCgst += (o.gstTotal || 0) / 2;
      totalSgst += (o.gstTotal || 0) / 2;
    } else {
      totalIgst += o.gstTotal || 0;
    }
    o.items.forEach((it) => {
      const taxable = it.lineTotal / (1 + it.gstRate / 100);
      const tax = it.lineTotal - taxable;
      const slab = slabMap.get(it.gstRate) || { rate: it.gstRate, taxable: 0, tax: 0, gross: 0 };
      slab.taxable += taxable;
      slab.tax += tax;
      slab.gross += it.lineTotal;
      slabMap.set(it.gstRate, slab);

      const hsn = (it.hsnCode || '999999').trim();
      const key = `${hsn}|${it.gstRate}`;
      const row = hsnMap.get(key) || { hsn, rate: it.gstRate, qty: 0, taxable: 0, tax: 0, gross: 0 };
      row.qty += it.qty;
      row.taxable += taxable;
      row.tax += tax;
      row.gross += it.lineTotal;
      hsnMap.set(key, row);
    });
  });

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(6, 78, 59);
  doc.text('GSTR-1 TAX FILING SUMMARY', 40, 46);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(24, 24, 27);
  doc.text(`${settings.storeName}  |  GSTIN: ${settings.gstin || 'URD'}`, 40, 62);
  doc.text(`Period: ${periodLabel}  |  State: ${settings.storeState || '-'}`, 40, 76);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, 430, 62);

  doc.setDrawColor(228, 228, 231);
  doc.line(40, 88, 555, 88);

  autoTable(doc, {
    startY: 102,
    head: [['Active Invoices', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Gross Sales']],
    body: [[
      String(activeOrders.length),
      formatINR(totalTaxable),
      formatINR(totalCgst),
      formatINR(totalSgst),
      formatINR(totalIgst),
      formatINR(totalGross),
    ]],
    theme: 'grid',
    headStyles: { fillColor: [6, 78, 59], fontSize: 8.5 },
    styles: { fontSize: 9, cellPadding: 6, halign: 'right' },
    columnStyles: { 0: { halign: 'center' } },
  });

  const y1 =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 160) + 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('GST Rate Slab Summary (B2CS Table 7)', 40, y1);

  const slabBody = Array.from(slabMap.values())
    .sort((a, b) => a.rate - b.rate)
    .map((s) => [
      `${s.rate}%`,
      formatINR(s.taxable),
      formatINR(s.tax / 2),
      formatINR(s.tax / 2),
      formatINR(s.tax),
      formatINR(s.gross),
    ]);

  autoTable(doc, {
    startY: y1 + 8,
    head: [['GST Slab', 'Taxable Value', 'CGST (Est.)', 'SGST (Est.)', 'Total GST', 'Gross Value']],
    body: slabBody.length ? slabBody : [['—', '₹0.00', '₹0.00', '₹0.00', '₹0.00', '₹0.00']],
    theme: 'grid',
    headStyles: { fillColor: [24, 24, 27], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 5, halign: 'right' },
    columnStyles: { 0: { halign: 'center' } },
  });

  const y2 =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 260) + 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('HSN-Wise Summary (Table 12)', 40, y2);

  const hsnBody = Array.from(hsnMap.values())
    .sort((a, b) => b.gross - a.gross)
    .slice(0, 40)
    .map((r) => [
      r.hsn,
      `${r.rate}%`,
      String(r.qty),
      formatINR(r.taxable),
      formatINR(r.tax),
      formatINR(r.gross),
    ]);

  autoTable(doc, {
    startY: y2 + 8,
    head: [['HSN Code', 'GST Rate', 'Qty', 'Taxable Value', 'Total GST', 'Gross Value']],
    body: hsnBody.length ? hsnBody : [['—', '—', '0', '₹0.00', '₹0.00', '₹0.00']],
    theme: 'grid',
    headStyles: { fillColor: [24, 24, 27], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 5, halign: 'right' },
    columnStyles: { 0: { halign: 'left' }, 1: { halign: 'center' } },
  });

  const y3 =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 420) + 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  const totalRefund = returnOrders.reduce((s, o) => s + (o.refundAmount ?? o.grandTotal ?? 0), 0);
  doc.text(
    `Returns / Credit Notes: ${returnOrders.length} orders · Total Refunded/Pending: ${formatINR(totalRefund)}`,
    40,
    Math.min(770, y3),
  );
  doc.text(
    'Note: Verify figures with your CA/GST portal before final GSTR-1 submission.',
    40,
    792,
  );

  const safePeriod = periodLabel.replace(/[^a-z0-9-_]+/gi, '-');
  doc.save(`GSTR1-Summary-${safePeriod}.pdf`);
}

/**
 * Generates and downloads a monthly Employee Salary Slip PDF
 */
export function downloadSalarySlipPdf(params: {
  settings: PublicStoreSettings;
  staffName: string;
  role: string;
  phone: string;
  monthLabel: string;
  daysInMonth: number;
  monthlySalary: number;
  presentDays: number;
  halfDays: number;
  paidLeaves: number;
  absentDays: number;
  payableDays: number;
  earnedSalary: number;
  bonuses: number;
  advances: number;
  alreadyPaid: number;
  netPayable: number;
  upiId?: string;
}): void {
  const {
    settings,
    staffName,
    role,
    phone,
    monthLabel,
    daysInMonth,
    monthlySalary,
    presentDays,
    halfDays,
    paidLeaves,
    absentDays,
    payableDays,
    earnedSalary,
    bonuses,
    advances,
    alreadyPaid,
    netPayable,
    upiId,
  } = params;

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(6, 78, 59);
  doc.text('SALARY SLIP / PAYROLL STATEMENT', 40, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(24, 24, 27);
  doc.text(`${settings.storeName}  |  ${settings.storeAddress || settings.storeCity || ''}`, 40, 64);
  doc.text(`Month: ${monthLabel}  |  Generated: ${new Date().toLocaleDateString('en-IN')}`, 40, 78);

  doc.setDrawColor(228, 228, 231);
  doc.line(40, 92, 555, 92);

  autoTable(doc, {
    startY: 108,
    head: [['Employee Name', 'Designation', 'Phone', 'UPI ID']],
    body: [[staffName, role, phone, upiId || '—']],
    theme: 'grid',
    headStyles: { fillColor: [24, 24, 27], fontSize: 8.5 },
    styles: { fontSize: 9, cellPadding: 6 },
  });

  const y1 =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 170) + 18;
  autoTable(doc, {
    startY: y1,
    head: [['Days in Month', 'Present', 'Half Days', 'Paid Leave', 'Absent', 'Payable Days']],
    body: [[
      String(daysInMonth),
      String(presentDays),
      String(halfDays),
      String(paidLeaves),
      String(absentDays),
      String(payableDays),
    ]],
    theme: 'grid',
    headStyles: { fillColor: [6, 78, 59], fontSize: 8.5 },
    styles: { fontSize: 9, cellPadding: 6, halign: 'center' },
  });

  const y2 =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 250) + 20;
  autoTable(doc, {
    startY: y2,
    head: [['Component', 'Amount']],
    body: [
      ['Base Monthly Salary', formatINR(monthlySalary)],
      [`Earned Salary (${payableDays} / ${daysInMonth} days)`, formatINR(earnedSalary)],
      ['Bonus / Incentives (+)', formatINR(bonuses)],
      ['Salary Advances Deducted (−)', formatINR(advances)],
      ['Already Paid This Month (−)', formatINR(alreadyPaid)],
      ['Net Balance Payable', formatINR(netPayable)],
    ],
    theme: 'grid',
    headStyles: { fillColor: [24, 24, 27], fontSize: 9 },
    styles: { fontSize: 9.5, cellPadding: 7 },
    columnStyles: { 1: { halign: 'right' } },
  });

  const y3 =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 430) + 50;
  doc.setDrawColor(161, 161, 170);
  doc.line(40, y3, 190, y3);
  doc.line(400, y3, 550, y3);
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text('Authorized Signature', 65, y3 + 14);
  doc.text('Employee Signature', 430, y3 + 14);

  const safeName = staffName.replace(/[^a-z0-9-_]+/gi, '-');
  const safeMonth = monthLabel.replace(/[^a-z0-9-_]+/gi, '-');
  doc.save(`SalarySlip-${safeName}-${safeMonth}.pdf`);
}

/**
 * Generates and downloads a GST Credit Note PDF for returned or refunded orders
 */
export function downloadGstCreditNotePdf(
  order: Order,
  settings: PublicStoreSettings,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const isIntraState =
    (order.state || '').trim().toLowerCase() === (settings.storeState || '').trim().toLowerCase();
  const refundBase = Math.max(0, Number(order.refundAmount ?? order.grandTotal) || 0);
  const ratio = order.grandTotal > 0 ? Math.min(1, refundBase / order.grandTotal) : 1;
  const taxableReversed = order.subtotal * ratio;
  const gstReversed = order.gstTotal * ratio;
  const creditNoteNo = `CN-${order.orderNumber}`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(24, 24, 27);
  doc.text(settings.storeName, 40, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  doc.text(
    settings.storeAddress || `${settings.storeCity}, ${settings.storeState} - ${settings.storePincode}`,
    40,
    64,
  );
  doc.text(`GSTIN: ${settings.gstin || 'URD'}  |  WhatsApp: +${settings.whatsappNumber}`, 40, 78);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(159, 18, 57);
  doc.text('GST CREDIT NOTE', 425, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(24, 24, 27);
  doc.text(`Credit Note No: ${creditNoteNo}`, 425, 64);
  doc.text(`Original Invoice: ${order.orderNumber}`, 425, 78);
  doc.text(`Date: ${new Date().toLocaleDateString('en-IN')}`, 425, 92);

  doc.setDrawColor(228, 228, 231);
  doc.line(40, 108, 555, 108);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Issued To:', 40, 128);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(order.customerName, 40, 144);
  doc.text(`Phone: ${order.customerPhone}`, 40, 158);
  doc.text(
    `${order.address}${order.city ? `, ${order.city}` : ''}, ${order.state} - ${order.pincode}`,
    40,
    172,
  );

  doc.setFont('helvetica', 'bold');
  doc.text('Return Details:', 350, 128);
  doc.setFont('helvetica', 'normal');
  doc.text(`Order Status: ${order.status.replace(/_/g, ' ').toUpperCase()}`, 350, 144);
  doc.text(`Reason: ${order.returnReason || 'Sales Return / Refund'}`, 350, 158);
  if (order.returnNote) {
    doc.text(`Note: ${order.returnNote.slice(0, 48)}`, 350, 172);
  }

  const body = order.items.map((it, idx) => {
    const divisor = 1 + it.gstRate / 100;
    const taxable = (it.lineTotal * ratio) / divisor;
    const tax = it.lineTotal * ratio - taxable;
    return [
      String(idx + 1),
      `${it.name}\nSKU: ${it.sku}`,
      it.hsnCode || '-',
      String(it.qty),
      `Rs.${taxable.toFixed(2)}`,
      `${it.gstRate}%`,
      isIntraState
        ? `CGST ${(it.gstRate / 2).toFixed(1)}% + SGST ${(it.gstRate / 2).toFixed(1)}%\nRs.${tax.toFixed(2)}`
        : `IGST ${it.gstRate}%\nRs.${tax.toFixed(2)}`,
      `Rs.${(it.lineTotal * ratio).toFixed(2)}`,
    ];
  });

  autoTable(doc, {
    startY: 198,
    head: [['#', 'Returned Item', 'HSN', 'Qty', 'Taxable', 'GST %', 'Tax Reversed', 'Credit Amt']],
    body,
    theme: 'grid',
    headStyles: { fillColor: [159, 18, 57], textColor: 255, fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 6 },
    columnStyles: {
      0: { cellWidth: 24 },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      7: { halign: 'right' },
    },
  });

  const finalY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 380) + 24;
  const sx = 355;
  doc.setFontSize(9.5);
  doc.setTextColor(24, 24, 27);
  doc.text(`Taxable Value Reversed: Rs.${taxableReversed.toFixed(2)}`, sx, finalY);
  if (isIntraState) {
    doc.text(
      `CGST: Rs.${(gstReversed / 2).toFixed(2)}  |  SGST: Rs.${(gstReversed / 2).toFixed(2)}`,
      sx,
      finalY + 16,
    );
  } else {
    doc.text(`IGST Reversed: Rs.${gstReversed.toFixed(2)}`, sx, finalY + 16);
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Total Credit / Refund: Rs.${refundBase.toFixed(2)}`, sx, finalY + 38);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(113, 113, 122);
  doc.text(
    'Computer generated GST Credit Note issued under Section 34 of the CGST Act.',
    40,
    790,
  );
  doc.text('Authorized Signatory', 465, 760);
  doc.line(435, 746, 555, 746);

  doc.save(`CreditNote-${order.orderNumber}.pdf`);
}

/**
 * Generates and downloads a printable Warehouse Packing Slip PDF with item check boxes (no prices for gift/blind-ship safety)
 */
export function downloadPackingSlipPdf(
  order: Order,
  settings: PublicStoreSettings,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(24, 24, 27);
  doc.text(settings.storeName, 40, 46);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  doc.text(
    settings.storeAddress || `${settings.storeCity}, ${settings.storeState} - ${settings.storePincode}`,
    40,
    61,
  );
  doc.text(`Warehouse Phone: +${settings.whatsappNumber}`, 40, 74);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(6, 78, 59);
  doc.text('PACKING SLIP', 430, 46);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(24, 24, 27);
  doc.text(`Order #: ${order.orderNumber}`, 430, 61);
  doc.text(`Date: ${parseOrderDate(order.createdAt).toLocaleDateString('en-IN')}`, 430, 74);
  if (order.awbNumber) {
    doc.text(`AWB: ${order.awbNumber}`, 430, 87);
  }

  doc.setDrawColor(228, 228, 231);
  doc.line(40, 100, 555, 100);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Ship To:', 40, 120);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(order.customerName, 40, 136);
  doc.text(`Phone: ${order.customerPhone}`, 40, 150);
  doc.text(
    `${order.address}${order.area ? `, ${order.area}` : ''}`,
    40,
    164,
  );
  doc.text(
    `${order.city ? `${order.city}, ` : ''}${order.state} - ${order.pincode}`,
    40,
    178,
  );

  doc.setFont('helvetica', 'bold');
  doc.text('Dispatch Summary:', 350, 120);
  doc.setFont('helvetica', 'normal');
  doc.text(`Channel: ${order.channel.toUpperCase()}`, 350, 136);
  doc.text(`Courier / Rider: ${order.courierPartner || order.deliveryBoyName || 'Assign Pending'}`, 350, 150);
  doc.text(`Time Slot: ${order.deliveryTimeSlot || 'Standard'}`, 350, 164);
  doc.text(
    `Collect COD / Due: ${order.balanceDue > 0 ? `Rs.${order.balanceDue.toFixed(2)}` : 'PREPAID (Rs.0)'}`,
    350,
    178,
  );

  const totalUnits = order.items.reduce((s, it) => s + it.qty, 0);
  const body = order.items.map((it, idx) => [
    '[   ]',
    String(idx + 1),
    it.sku || '-',
    it.name,
    String(it.qty),
  ]);

  autoTable(doc, {
    startY: 198,
    head: [['Packed', '#', 'SKU', 'Item Description', 'Qty']],
    body,
    theme: 'grid',
    headStyles: { fillColor: [24, 24, 27], textColor: 255, fontSize: 9 },
    styles: { fontSize: 9.5, cellPadding: 8, valign: 'middle' },
    columnStyles: {
      0: { cellWidth: 46, halign: 'center' },
      1: { cellWidth: 30, halign: 'center' },
      2: { cellWidth: 95 },
      4: { cellWidth: 48, halign: 'right' },
    },
  });

  const fy =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 360) + 26;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Total Line Items: ${order.items.length}   |   Total Units to Pack: ${totalUnits}`, 40, fy);
  if (order.deliveryNote) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Note: ${order.deliveryNote.slice(0, 95)}`, 40, fy + 18);
  }

  const sy = Math.min(730, fy + 58);
  doc.setDrawColor(161, 161, 170);
  doc.line(40, sy, 200, sy);
  doc.line(380, sy, 555, sy);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text('Packed & Verified By (Name / Sign)', 40, sy + 14);
  doc.text('Courier / Rider Handover Sign', 385, sy + 14);

  doc.save(`PackingSlip-${order.orderNumber}.pdf`);
}

/**
 * Generates and downloads a GST E-Way Bill Part-A / Part-B Summary PDF for dispatching orders (recommended for invoices ≥ ₹50,000)
 */
export function downloadEwayBillSummaryPdf(
  order: Order,
  settings: PublicStoreSettings,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const isIntraState =
    (order.state || '').trim().toLowerCase() === (settings.storeState || '').trim().toLowerCase();
  const distanceKm = Math.max(1, Math.round(Number(order.distanceKm) || 15));

  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 595, 76, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('E-WAY BILL SUMMARY (DRAFT FOR GST PORTAL)', 40, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Doc Ref: ${order.orderNumber}   |   Date: ${parseOrderDate(order.createdAt).toLocaleDateString('en-IN')}   |   Supply Type: Outward Supply`,
    40,
    56,
  );

  doc.setTextColor(24, 24, 27);
  autoTable(doc, {
    startY: 96,
    head: [['Part-A Field', 'Value']],
    body: [
      ['Transaction Type', 'Outward — Regular Supply (Tax Invoice)'],
      ['Document Number & Date', `${order.orderNumber} (${parseOrderDate(order.createdAt).toLocaleDateString('en-IN')})`],
      ['From (Consignor)', `${settings.storeName} · GSTIN: ${settings.gstin || 'URD'}`],
      ['Dispatch From', `${settings.storeCity}, ${settings.storeState} - ${settings.storePincode}`],
      ['To (Consignee)', `${order.buyerCompanyName ? `${order.buyerCompanyName} (${order.customerName})` : order.customerName} · Ph: ${order.customerPhone}${order.buyerGstin ? ` · GSTIN: ${order.buyerGstin}` : ''}`],
      ['Ship To Address', `${order.address}${order.city ? `, ${order.city}` : ''}, ${order.state} - ${order.pincode}`],
      ['Approx. Transport Distance', `${distanceKm} km`],
      ['Taxable Value', `Rs.${order.subtotal.toFixed(2)}`],
      [
        isIntraState ? 'CGST + SGST' : 'IGST',
        isIntraState
          ? `CGST Rs.${(order.gstTotal / 2).toFixed(2)} + SGST Rs.${(order.gstTotal / 2).toFixed(2)}`
          : `IGST Rs.${order.gstTotal.toFixed(2)}`,
      ],
      ['Total Invoice Value', `Rs.${order.grandTotal.toFixed(2)}`],
    ],
    theme: 'grid',
    headStyles: { fillColor: [24, 24, 27], fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 6 },
    columnStyles: { 0: { cellWidth: 180, fontStyle: 'bold' } },
  });

  const y1 =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 320) + 18;
  autoTable(doc, {
    startY: y1,
    head: [['HSN Code', 'Item Summary', 'Qty', 'Taxable Value', 'GST %', 'Line Total']],
    body: order.items.map((it) => {
      const taxable = it.lineTotal / (1 + it.gstRate / 100);
      return [
        it.hsnCode || '-',
        it.name.slice(0, 42),
        String(it.qty),
        `Rs.${taxable.toFixed(2)}`,
        `${it.gstRate}%`,
        `Rs.${it.lineTotal.toFixed(2)}`,
      ];
    }),
    theme: 'striped',
    headStyles: { fillColor: [6, 78, 59], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 5 },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
    },
  });

  const y2 =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 480) + 18;
  autoTable(doc, {
    startY: y2,
    head: [['Part-B Transporter Details', 'Value']],
    body: [
      ['Transport Mode', order.courierPartner ? 'Road (Courier Partner)' : 'Road (Local Fleet)'],
      ['Transporter / Rider', order.courierPartner || order.deliveryBoyName || 'Pending Assignment'],
      ['Vehicle / AWB Number', order.awbNumber || order.deliveryBoyVehicle || 'Enter on ewaybillgst.gov.in'],
      ['E-Way Threshold Note', order.grandTotal >= 50000 ? 'MANDATORY (>= Rs.50,000 invoice value)' : 'Optional (< Rs.50,000 invoice value)'],
    ],
    theme: 'grid',
    headStyles: { fillColor: [24, 24, 27], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 6 },
    columnStyles: { 0: { cellWidth: 180, fontStyle: 'bold' } },
  });

  doc.setFontSize(8);
  doc.setTextColor(113, 113, 122);
  doc.text(
    'Draft summary prepared for filing on the official GST E-Way Bill portal (ewaybillgst.gov.in). Not a government-issued EBN.',
    40,
    792,
  );
  doc.save(`EWayBill-Summary-${order.orderNumber}.pdf`);
}


export interface MarginAgingRow {
  productId: string;
  sku: string;
  name: string;
  category: string;
  stockQty: number;
  purchaseCost: number;
  sellingPrice: number;
  unitMargin: number;
  marginPercent: number;
  stockValueAtCost: number;
  stockValueAtRetail: number;
  soldQty: number;
  lastSoldDate: string;
  daysSinceLastSale: number | null;
  agingBucket: 'active' | 'slow' | 'stale' | 'dead';
}

export function exportStockAuditExcel(
  entries: StockAdjustment[],
  settings: PublicStoreSettings,
): void {
  const rows = entries.map((e) => ({
    Date: e.dateStr,
    SKU: e.sku,
    Product: e.productName,
    Previous_Qty: e.previousQty,
    Delta_Qty: e.deltaQty,
    New_Qty: e.newQty,
    Reason: e.reason,
    Unit_Cost: e.unitCost ?? 0,
    Estimated_Loss: e.estimatedLoss ?? 0,
    Note: e.note || '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Stock Audit Log');
  const slug = settings.storeName.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 24) || 'Store';
  XLSX.writeFile(wb, `${slug}_Stock_Audit_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportMarginAgingExcel(
  rows: MarginAgingRow[],
  settings: PublicStoreSettings,
): void {
  const sheetRows = rows.map((r) => ({
    SKU: r.sku,
    Product: r.name,
    Category: r.category,
    Stock_Qty: r.stockQty,
    Cost_Price: r.purchaseCost,
    Sell_Price: r.sellingPrice,
    Unit_Margin_INR: Number(r.unitMargin.toFixed(2)),
    Margin_Pct: Number(r.marginPercent.toFixed(1)),
    Stock_Value_Cost: Number(r.stockValueAtCost.toFixed(2)),
    Stock_Value_Retail: Number(r.stockValueAtRetail.toFixed(2)),
    Units_Sold: r.soldQty,
    Last_Sold: r.lastSoldDate || 'Never',
    Days_Idle: r.daysSinceLastSale === null ? 'Never Sold' : r.daysSinceLastSale,
    Aging_Bucket: r.agingBucket.toUpperCase(),
  }));
  const ws = XLSX.utils.json_to_sheet(sheetRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Margin & Dead Stock');
  const slug = settings.storeName.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 24) || 'Store';
  XLSX.writeFile(wb, `${slug}_Margin_DeadStock_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function downloadMarginAgingPdf(
  rows: MarginAgingRow[],
  settings: PublicStoreSettings,
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 842, 68, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`${settings.storeName} — Item Margin & Dead-Stock Aging Report`, 36, 32);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const totalCostVal = rows.reduce((s, r) => s + r.stockValueAtCost, 0);
  const deadVal = rows
    .filter((r) => r.agingBucket === 'dead' || r.agingBucket === 'stale')
    .reduce((s, r) => s + r.stockValueAtCost, 0);
  doc.text(
    `Generated: ${new Date().toLocaleDateString('en-IN')}   |   Items: ${rows.length}   |   Inventory Cost Value: Rs.${totalCostVal.toFixed(2)}   |   Stale/Dead Stock (60d+): Rs.${deadVal.toFixed(2)}`,
    36,
    52,
  );

  autoTable(doc, {
    startY: 84,
    head: [
      ['SKU', 'Product', 'Stock', 'Cost', 'Price', 'Margin %', 'Cost Value', 'Sold', 'Idle Days', 'Status'],
    ],
    body: rows.map((r) => [
      r.sku,
      r.name.slice(0, 34),
      String(r.stockQty),
      `Rs.${r.purchaseCost.toFixed(2)}`,
      `Rs.${r.sellingPrice.toFixed(2)}`,
      `${r.marginPercent.toFixed(1)}%`,
      `Rs.${r.stockValueAtCost.toFixed(2)}`,
      String(r.soldQty),
      r.daysSinceLastSale === null ? 'Never' : `${r.daysSinceLastSale}d`,
      r.agingBucket.toUpperCase(),
    ]),
    theme: 'striped',
    headStyles: { fillColor: [24, 24, 27], fontSize: 8 },
    styles: { fontSize: 7.5, cellPadding: 4.5 },
    columnStyles: {
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { halign: 'right' },
    },
  });

  doc.save(`Margin-DeadStock-Report-${new Date().toISOString().slice(0, 10)}.pdf`);
}


export function downloadStockTransferPdf(
  transfer: StockTransfer,
  settings: PublicStoreSettings,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 595, 82, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(settings.storeName, 40, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(209, 250, 229);
  doc.text(`GSTIN: ${settings.gstin || 'URD'}  |  ${settings.storeCity}, ${settings.storeState}`, 40, 54);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text('INTERNAL STOCK TRANSFER SLIP', 345, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Slip No: ${transfer.transferNumber}`, 345, 54);
  doc.text(`Date: ${transfer.dateStr}`, 345, 68);

  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(`From Location: ${getStockLocationLabel(transfer.fromLocation)}`, 40, 118);
  doc.text(`To Location: ${getStockLocationLabel(transfer.toLocation)}`, 320, 118);

  autoTable(doc, {
    startY: 140,
    head: [['Transfer #', 'SKU', 'Product Description', 'From', 'To', 'Qty Transferred']],
    body: [
      [
        transfer.transferNumber,
        transfer.sku,
        transfer.productName,
        getStockLocationLabel(transfer.fromLocation),
        getStockLocationLabel(transfer.toLocation),
        String(transfer.qty),
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [24, 24, 27], fontSize: 9 },
    styles: { fontSize: 9.5, cellPadding: 8 },
    columnStyles: { 5: { halign: 'right', fontStyle: 'bold' } },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 240;

  if (transfer.note) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(`Remarks / Note: ${transfer.note}`, 40, finalY + 26);
  }

  const sigY = finalY + 90;
  doc.setDrawColor(161, 161, 170);
  doc.line(40, sigY, 210, sigY);
  doc.line(375, sigY, 555, sigY);
  doc.setFontSize(9);
  doc.setTextColor(82, 82, 91);
  doc.text(`Issued By (${getStockLocationLabel(transfer.fromLocation)})`, 40, sigY + 15);
  doc.text(`Received By (${getStockLocationLabel(transfer.toLocation)})`, 375, sigY + 15);

  doc.setFontSize(8);
  doc.text(
    `Internal stock movement voucher · Printed ${new Date().toLocaleString('en-IN')}`,
    40,
    790,
  );
  doc.save(`Stock-Transfer-${transfer.transferNumber}.pdf`);
}

export function downloadQuotationRecordPdf(
  quote: Quotation,
  settings: PublicStoreSettings,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const isIntraState =
    quote.state.trim().toLowerCase() === settings.storeState.trim().toLowerCase();

  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 595, 86, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(settings.storeName, 40, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(209, 250, 229);
  doc.text(`GSTIN: ${settings.gstin || 'URD'}  |  WhatsApp: +${settings.whatsappNumber}`, 40, 54);
  doc.text(settings.storeAddress || `${settings.storeCity}, ${settings.storeState}`, 40, 68);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text('QUOTATION / PROFORMA INVOICE', 330, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Quote No: ${quote.quoteNumber}`, 330, 54);
  doc.text(`Valid Until: ${quote.validUntil}`, 330, 68);

  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Prepared For:', 40, 114);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  let y = 130;
  if (quote.buyerCompanyName) {
    doc.setFont('helvetica', 'bold');
    doc.text(quote.buyerCompanyName, 40, y);
    doc.setFont('helvetica', 'normal');
    y += 13;
  }
  doc.text(`${quote.customerName}  |  Ph: ${quote.customerPhone}`, 40, y);
  y += 13;
  if (quote.address || quote.city) {
    doc.text(`${quote.address ? `${quote.address}, ` : ''}${quote.city ? `${quote.city}, ` : ''}${quote.state} - ${quote.pincode}`, 40, y);
    y += 13;
  }
  if (quote.buyerGstin) {
    doc.setFont('helvetica', 'bold');
    doc.text(`Buyer GSTIN: ${quote.buyerGstin.toUpperCase()}`, 40, y);
    doc.setFont('helvetica', 'normal');
    y += 13;
  }

  const rows = quote.items.map((item, idx) => {
    const divisor = 1 + item.gstRate / 100;
    const taxable = item.lineTotal / divisor;
    const taxAmt = item.lineTotal - taxable;
    return [
      String(idx + 1),
      `${item.name}\nSKU: ${item.sku}`,
      item.hsnCode || '-',
      String(item.qty),
      `Rs.${item.price.toFixed(2)}`,
      `${item.gstRate}% (${isIntraState ? 'CGST+SGST' : 'IGST'})\nRs.${taxAmt.toFixed(2)}`,
      `Rs.${item.lineTotal.toFixed(2)}`,
    ];
  });

  autoTable(doc, {
    startY: Math.max(185, y + 12),
    head: [['#', 'Item Description', 'HSN', 'Qty', 'Rate', 'GST Split', 'Amount']],
    body: rows,
    theme: 'grid',
    headStyles: { fillColor: [24, 24, 27], fontSize: 8.5 },
    styles: { fontSize: 8.5, cellPadding: 6 },
    columnStyles: {
      0: { cellWidth: 24 },
      3: { halign: 'right' },
      4: { halign: 'right' },
      6: { halign: 'right' },
    },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 360;
  let sy = finalY + 22;
  doc.setFontSize(9.5);
  doc.text(`Taxable Value: Rs.${quote.subtotal.toFixed(2)}`, 365, sy);
  sy += 15;
  doc.text(
    isIntraState
      ? `CGST: Rs.${(quote.gstTotal / 2).toFixed(2)}  |  SGST: Rs.${(quote.gstTotal / 2).toFixed(2)}`
      : `IGST: Rs.${quote.gstTotal.toFixed(2)}`,
    365,
    sy,
  );
  sy += 15;
  if (quote.discountTotal > 0) {
    doc.text(`Discount: -Rs.${quote.discountTotal.toFixed(2)}`, 365, sy);
    sy += 15;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(`Estimated Total: Rs.${quote.grandTotal.toFixed(2)}`, 365, sy + 2);

  if (quote.note) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(82, 82, 91);
    doc.text(`Terms / Note: ${quote.note}`, 40, sy + 32);
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(113, 113, 122);
  doc.text(
    'This is a Proforma Quotation, not a final GST Tax Invoice. Prices valid until the date shown above.',
    40,
    790,
  );
  doc.save(`Quotation-${quote.quoteNumber}.pdf`);
}

export function downloadPurchaseOrderRecordPdf(
  po: PurchaseOrder,
  settings: PublicStoreSettings,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFillColor(24, 24, 27);
  doc.rect(0, 0, 595, 82, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(settings.storeName, 40, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(212, 212, 216);
  doc.text(`GSTIN: ${settings.gstin || 'URD'}  |  Ph: +${settings.whatsappNumber}`, 40, 54);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text('PURCHASE ORDER', 415, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`PO No: ${po.poNumber}`, 415, 52);
  doc.text(`Date: ${po.dateStr}`, 415, 66);

  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Supplier: ${po.supplierName}`, 40, 114);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Phone: ${po.supplierPhone || '-'}   |   Status: ${po.status.toUpperCase()}${po.expectedDate ? `   |   Expected By: ${po.expectedDate}` : ''}`,
    40,
    130,
  );

  autoTable(doc, {
    startY: 148,
    head: [['#', 'SKU', 'Product', 'Order Qty', 'Unit Cost', 'Line Total']],
    body: po.items.map((it, idx) => [
      String(idx + 1),
      it.sku,
      it.name,
      String(it.qty),
      `Rs.${it.unitCost.toFixed(2)}`,
      `Rs.${it.lineTotal.toFixed(2)}`,
    ]),
    theme: 'grid',
    headStyles: { fillColor: [6, 78, 59], fontSize: 8.5 },
    styles: { fontSize: 9, cellPadding: 6 },
    columnStyles: {
      0: { cellWidth: 24 },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 300;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Total PO Value: Rs.${po.totalAmount.toFixed(2)}`, 380, finalY + 24);
  if (po.note) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Instructions: ${po.note}`, 40, finalY + 24);
  }
  if (po.linkedGrnNumber) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(6, 78, 59);
    doc.setFontSize(9);
    doc.text(`Received via GRN: ${po.linkedGrnNumber}`, 40, finalY + 42);
  }
  doc.setTextColor(82, 82, 91);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.line(380, finalY + 95, 555, finalY + 95);
  doc.text('Authorized Buyer Signature', 380, finalY + 110);

  doc.save(`PO-${po.poNumber}.pdf`);
}

export interface DailySummaryData {
  dateStr: string;
  ordersCount: number;
  grossSales: number;
  amountCollected: number;
  balanceDueToday: number;
  expensesTotal: number;
  netCashFlow: number;
  khataOverdueCount: number;
  khataOverdueTotal: number;
  lowStockCount: number;
  emiDueTodayCount: number;
  emiDueTodayTotal: number;
  topItems: { name: string; qty: number; revenue: number }[];
}

export function downloadDailySummaryPdf(
  summary: DailySummaryData,
  settings: PublicStoreSettings,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 595, 84, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(settings.storeName, 40, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(209, 250, 229);
  doc.text('Daily Business Summary Digest', 40, 54);
  doc.text(`Report Date: ${summary.dateStr}`, 415, 45);

  autoTable(doc, {
    startY: 112,
    head: [['Key Metric', 'Value']],
    body: [
      ['Orders Placed', String(summary.ordersCount)],
      ['Gross Sales', `Rs.${summary.grossSales.toFixed(2)}`],
      ['Payments Collected (Cash / UPI / Online)', `Rs.${summary.amountCollected.toFixed(2)}`],
      ['New Balance Due / Khata / COD', `Rs.${summary.balanceDueToday.toFixed(2)}`],
      ['Operating Expenses Logged', `Rs.${summary.expensesTotal.toFixed(2)}`],
      ['Net Cash Flow (Collected - Expenses)', `Rs.${summary.netCashFlow.toFixed(2)}`],
      ['Total Pending Khata Parties', `${summary.khataOverdueCount} parties (Rs.${summary.khataOverdueTotal.toFixed(2)})`],
      ['Low-Stock Products (<= 5 units)', String(summary.lowStockCount)],
      ['EMI Installments Due / Overdue', `${summary.emiDueTodayCount} due (Rs.${summary.emiDueTodayTotal.toFixed(2)})`],
    ],
    theme: 'striped',
    headStyles: { fillColor: [24, 24, 27], fontSize: 9.5 },
    styles: { fontSize: 9.5, cellPadding: 8 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  const afterKpiY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 380;

  if (summary.topItems.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(24, 24, 27);
    doc.text('Top Selling Items on ' + summary.dateStr, 40, afterKpiY + 26);

    autoTable(doc, {
      startY: afterKpiY + 36,
      head: [['Item', 'Qty Sold', 'Revenue']],
      body: summary.topItems.map((it) => [
        it.name,
        String(it.qty),
        `Rs.${it.revenue.toFixed(2)}`,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [6, 78, 59], fontSize: 8.5 },
      styles: { fontSize: 9, cellPadding: 6 },
      columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right', fontStyle: 'bold' } },
    });
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(113, 113, 122);
  doc.text(`Generated ${new Date().toLocaleString('en-IN')} · ${settings.storeName}`, 40, 790);
  doc.save(`Daily-Summary-${summary.dateStr}.pdf`);
}

export function downloadDebitNotePdf(
  debitNote: DebitNote,
  settings: PublicStoreSettings,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFillColor(127, 29, 29);
  doc.rect(0, 0, 595, 86, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(settings.storeName || 'VyaparBazaar', 40, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`GSTIN: ${settings.gstin || 'N/A'}  |  ${settings.storeCity}, ${settings.storeState}`, 40, 56);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('SUPPLIER DEBIT NOTE', 555, 38, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`No: ${debitNote.noteNumber}  |  Date: ${debitNote.dateStr}`, 555, 56, { align: 'right' });

  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('To Supplier:', 40, 116);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(debitNote.supplierName, 40, 132);
  if (debitNote.supplierGstin) doc.text(`GSTIN: ${debitNote.supplierGstin}`, 40, 146);
  if (debitNote.billNumber) doc.text(`Ref Bill / Invoice: ${debitNote.billNumber}`, 40, 160);
  doc.text(`Reason: ${debitNote.reason.replace(/_/g, ' ').toUpperCase()}`, 555, 132, { align: 'right' });
  doc.text(`Status: ${debitNote.status.toUpperCase()}`, 555, 146, { align: 'right' });

  autoTable(doc, {
    startY: 184,
    head: [['#', 'Item', 'SKU', 'Qty', 'Unit Cost', 'Line Total']],
    body: debitNote.items.map((it, idx) => [
      String(idx + 1),
      it.name,
      it.sku || '-',
      String(it.qty),
      `Rs.${Number(it.unitCost || 0).toFixed(2)}`,
      `Rs.${Number(it.lineTotal || 0).toFixed(2)}`,
    ]),
    theme: 'grid',
    headStyles: { fillColor: [127, 29, 29], fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 6 },
    columnStyles: { 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 320;
  autoTable(doc, {
    startY: finalY + 14,
    margin: { left: 320 },
    tableWidth: 235,
    body: [
      ['Taxable Value', `Rs.${debitNote.taxableAmount.toFixed(2)}`],
      ['GST Reversal (ITC)', `Rs.${debitNote.gstAmount.toFixed(2)}`],
      ['Total Debit Note', `Rs.${debitNote.totalAmount.toFixed(2)}`],
    ],
    theme: 'grid',
    styles: { fontSize: 9.5, cellPadding: 6 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  if (debitNote.note) {
    doc.setFontSize(8.5);
    doc.setTextColor(82, 82, 91);
    doc.text(`Note: ${debitNote.note}`, 40, finalY + 95);
  }
  doc.setFontSize(8);
  doc.setTextColor(113, 113, 122);
  doc.text('This Debit Note reverses input tax credit (ITC) for returned/damaged supplies.', 40, 790);
  doc.save(`Debit-Note-${debitNote.noteNumber}.pdf`);
}

export interface CaPnlItcSummary {
  month: string;
  ordersCount: number;
  grossSales: number;
  taxableSales: number;
  outputGst: number;
  discounts: number;
  purchasesTotal: number;
  estimatedInputGst: number;
  debitNotesTotal: number;
  itcReversal: number;
  netItc: number;
  netGstPayable: number;
  operatingExpenses: number;
  netProfitLoss: number;
  expensesByCategory: { category: string; amount: number }[];
}

export function downloadCaPnlPdf(
  summary: CaPnlItcSummary,
  settings: PublicStoreSettings,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 595, 84, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text(`${settings.storeName} — CA P&L Statement`, 40, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Period: ${summary.month}  |  GSTIN: ${settings.gstin || 'N/A'}`, 40, 56);

  autoTable(doc, {
    startY: 110,
    head: [['Profit & Loss Line Item', 'Amount (INR)']],
    body: [
      ['Active Orders Count', String(summary.ordersCount)],
      ['Gross Revenue (Incl. GST)', `Rs.${summary.grossSales.toFixed(2)}`],
      ['Less: Output GST Collected', `Rs.${summary.outputGst.toFixed(2)}`],
      ['Taxable Sales Revenue', `Rs.${summary.taxableSales.toFixed(2)}`],
      ['Discounts Given', `Rs.${summary.discounts.toFixed(2)}`],
      ['Less: Purchase Bills / GRN Stock-In', `Rs.${summary.purchasesTotal.toFixed(2)}`],
      ['Add: Purchase Returns (Debit Notes)', `Rs.${summary.debitNotesTotal.toFixed(2)}`],
      ['Less: Operating Expenses (Rent, Staff, Fuel, etc.)', `Rs.${summary.operatingExpenses.toFixed(2)}`],
      ['Estimated Net Profit / (Loss)', `Rs.${summary.netProfitLoss.toFixed(2)}`],
    ],
    theme: 'grid',
    headStyles: { fillColor: [24, 24, 27], fontSize: 9.5 },
    styles: { fontSize: 9.5, cellPadding: 7 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  const yAfter =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 360;
  if (summary.expensesByCategory.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(24, 24, 27);
    doc.text('Expense Breakdown', 40, yAfter + 28);
    autoTable(doc, {
      startY: yAfter + 38,
      head: [['Category', 'Amount (INR)']],
      body: summary.expensesByCategory.map((row) => [
        row.category.replace(/_/g, ' ').toUpperCase(),
        `Rs.${row.amount.toFixed(2)}`,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [6, 78, 59], fontSize: 9 },
      styles: { fontSize: 9, cellPadding: 6 },
      columnStyles: { 1: { halign: 'right' } },
    });
  }

  doc.setFontSize(8);
  doc.setTextColor(113, 113, 122);
  doc.text(`CA-Ready Statement generated ${new Date().toLocaleString('en-IN')}`, 40, 790);
  doc.save(`CA-PnL-${summary.month}.pdf`);
}

export function downloadItcSummaryPdf(
  summary: CaPnlItcSummary,
  settings: PublicStoreSettings,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 595, 84, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Net GST Payable & Purchase ITC Summary', 40, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${settings.storeName}  |  GSTIN: ${settings.gstin || 'N/A'}  |  Period: ${summary.month}`, 40, 56);

  autoTable(doc, {
    startY: 112,
    head: [['Tax Component', 'Amount (INR)']],
    body: [
      ['Output GST Liability (GSTR-1 Sales)', `Rs.${summary.outputGst.toFixed(2)}`],
      ['Estimated Purchase Input Tax Credit (GRN / Bills)', `Rs.${summary.estimatedInputGst.toFixed(2)}`],
      ['Less: ITC Reversal on Debit Notes / Returns', `Rs.${summary.itcReversal.toFixed(2)}`],
      ['Net Eligible ITC Available', `Rs.${summary.netItc.toFixed(2)}`],
      ['Net GST Payable / (Credit Carry Forward)', `Rs.${summary.netGstPayable.toFixed(2)}`],
    ],
    theme: 'grid',
    headStyles: { fillColor: [6, 78, 59], fontSize: 9.5 },
    styles: { fontSize: 10, cellPadding: 8 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  doc.setFontSize(8.5);
  doc.setTextColor(82, 82, 91);
  doc.text(
    'Note: Purchase ITC is estimated at the average blended GST rate from purchase bills/GRNs unless adjusted per supplier invoice in GSTR-2B.',
    40,
    315,
    { maxWidth: 515 },
  );
  doc.save(`GST-ITC-Summary-${summary.month}.pdf`);
}

export function exportCaPnlExcel(
  summary: CaPnlItcSummary,
  settings: PublicStoreSettings,
): void {
  const wb = XLSX.utils.book_new();
  const pnlRows = [
    { Metric: 'Store Name', Value: settings.storeName },
    { Metric: 'GSTIN', Value: settings.gstin || '' },
    { Metric: 'Period', Value: summary.month },
    { Metric: 'Orders Count', Value: summary.ordersCount },
    { Metric: 'Gross Sales (Incl. GST)', Value: Number(summary.grossSales.toFixed(2)) },
    { Metric: 'Taxable Sales', Value: Number(summary.taxableSales.toFixed(2)) },
    { Metric: 'Output GST', Value: Number(summary.outputGst.toFixed(2)) },
    { Metric: 'Discounts', Value: Number(summary.discounts.toFixed(2)) },
    { Metric: 'Purchase Bills / GRN', Value: Number(summary.purchasesTotal.toFixed(2)) },
    { Metric: 'Debit Notes (Purchase Returns)', Value: Number(summary.debitNotesTotal.toFixed(2)) },
    { Metric: 'Operating Expenses', Value: Number(summary.operatingExpenses.toFixed(2)) },
    { Metric: 'Net Profit / (Loss)', Value: Number(summary.netProfitLoss.toFixed(2)) },
    { Metric: 'Estimated Purchase ITC', Value: Number(summary.estimatedInputGst.toFixed(2)) },
    { Metric: 'ITC Reversal (Debit Notes)', Value: Number(summary.itcReversal.toFixed(2)) },
    { Metric: 'Net Eligible ITC', Value: Number(summary.netItc.toFixed(2)) },
    { Metric: 'Net GST Payable', Value: Number(summary.netGstPayable.toFixed(2)) },
  ];
  const ws1 = XLSX.utils.json_to_sheet(pnlRows);
  XLSX.utils.book_append_sheet(wb, ws1, 'PnL_and_GST');

  if (summary.expensesByCategory.length > 0) {
    const ws2 = XLSX.utils.json_to_sheet(
      summary.expensesByCategory.map((e) => ({
        Category: e.category,
        Amount: Number(e.amount.toFixed(2)),
      })),
    );
    XLSX.utils.book_append_sheet(wb, ws2, 'Expenses');
  }

  XLSX.writeFile(wb, `CA-PnL-ITC-${summary.month}.xlsx`);
}


export function downloadRouteSheetPdf(
  groups: { pincode: string; area: string; orders: Order[] }[],
  settings: PublicStoreSettings,
  dateStr: string,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFillColor(6, 78, 59);
  doc.rect(0, 0, 595, 76, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`${settings.storeName} — Area Route Manifest`, 40, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Date: ${dateStr}  |  Stops: ${groups.reduce((s, g) => s + g.orders.length, 0)}`, 40, 52);

  let startY = 98;
  groups.forEach((group) => {
    if (startY > 700) {
      doc.addPage();
      startY = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(6, 78, 59);
    doc.text(`Zone: ${group.area || 'General'} (${group.pincode}) — ${group.orders.length} stop(s)`, 40, startY);
    autoTable(doc, {
      startY: startY + 8,
      head: [['[ ]', 'Order #', 'Customer & Phone', 'Address', 'Collect', 'Items']],
      body: group.orders.map((o) => [
        '',
        o.orderNumber,
        `${o.customerName}\n${o.customerPhone}`,
        o.address.slice(0, 48),
        o.balanceDue > 0 ? `COD Rs.${o.balanceDue.toFixed(0)}` : 'PAID',
        `${o.items.reduce((s, it) => s + it.qty, 0)} qty`,
      ]),
      theme: 'grid',
      headStyles: { fillColor: [24, 24, 27], fontSize: 8 },
      styles: { fontSize: 8, cellPadding: 5 },
      columnStyles: { 0: { cellWidth: 26 }, 4: { fontStyle: 'bold' } },
    });
    startY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || startY + 60) +
      24;
  });

  doc.save(`Route-Manifest-${dateStr}.pdf`);
}

export function exportBankReconExcel(
  entries: BankReconciliationEntry[],
  settings: PublicStoreSettings,
): void {
  const wb = XLSX.utils.book_new();
  const rows = entries.map((e) => ({
    Date: e.dateStr,
    Mode: e.mode.toUpperCase(),
    Reference_UTR: e.referenceUtr,
    Expected_INR: Number(e.expectedAmount.toFixed(2)),
    Settled_INR: Number(e.settledAmount.toFixed(2)),
    Difference_INR: Number(e.difference.toFixed(2)),
    Status: e.status.toUpperCase(),
    Note: e.note || '',
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Bank_Reconciliation');
  const tag = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `${settings.storeName.replace(/\s+/g, '_')}-Bank-Recon-${tag}.xlsx`);
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function exportTallyXml(
  orders: Order[],
  expenses: ExpenseEntry[],
  settings: PublicStoreSettings,
  monthStr: string,
): void {
  const company = escapeXml(settings.storeName || 'VyaparBazaar');
  const yyyymmdd = (dateInput: Order['createdAt'] | string): string => {
    if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
      return dateInput.replace(/-/g, '');
    }
    const d = parseOrderDate(dateInput as Order['createdAt']);
    return d.toISOString().slice(0, 10).replace(/-/g, '');
  };

  const monthOrders = orders.filter((o) => {
    if (o.status === 'cancelled' || o.status === 'refunded') return false;
    return parseOrderDate(o.createdAt).toISOString().slice(0, 7) === monthStr;
  });

  const monthExpenses = expenses.filter((e) => (e.dateStr || '').startsWith(monthStr));

  const salesXml = monthOrders
    .map((o) => {
      const amt = Number(o.grandTotal || 0).toFixed(2);
      const taxable = Number(o.subtotal || 0).toFixed(2);
      const gst = Number(o.gstTotal || 0).toFixed(2);
      const dt = yyyymmdd(o.createdAt);
      const party = escapeXml(o.customerName || 'Cash Customer');
      const vno = escapeXml(o.orderNumber);
      return `<TALLYMESSAGE><VOUCHER VCHTYPE="Sales" ACTION="Create">
  <DATE>${dt}</DATE>
  <VOUCHERTYPENAME>Sales</VOUCHERTYPENAME>
  <VOUCHERNUMBER>${vno}</VOUCHERNUMBER>
  <PARTYLEDGERNAME>${party}</PARTYLEDGERNAME>
  <NARRATION>Order ${vno} (${escapeXml(o.channel.toUpperCase())})</NARRATION>
  <ALLLEDGERENTRIES.LIST>
    <LEDGERNAME>${party}</LEDGERNAME>
    <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
    <AMOUNT>-${amt}</AMOUNT>
  </ALLLEDGERENTRIES.LIST>
  <ALLLEDGERENTRIES.LIST>
    <LEDGERNAME>Sales Account</LEDGERNAME>
    <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
    <AMOUNT>${taxable}</AMOUNT>
  </ALLLEDGERENTRIES.LIST>
  ${Number(gst) > 0 ? `<ALLLEDGERENTRIES.LIST>
    <LEDGERNAME>Output GST</LEDGERNAME>
    <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
    <AMOUNT>${gst}</AMOUNT>
  </ALLLEDGERENTRIES.LIST>` : ''}
</VOUCHER></TALLYMESSAGE>`;
    })
    .join('\n');

  const expXml = monthExpenses
    .map((e) => {
      const amt = Number(e.amount || 0).toFixed(2);
      const dt = yyyymmdd(e.dateStr);
      const isPurchase = e.category === 'purchase_bill';
      const vchType = isPurchase ? 'Purchase' : 'Payment';
      const ledger = escapeXml(EXPENSE_CATEGORY_LABELS[e.category] || 'Expenses');
      const party = escapeXml(e.vendorName || e.mode.toUpperCase());
      const vno = escapeXml(e.billNumber || e.id.slice(-8));
      return `<TALLYMESSAGE><VOUCHER VCHTYPE="${vchType}" ACTION="Create">
  <DATE>${dt}</DATE>
  <VOUCHERTYPENAME>${vchType}</VOUCHERTYPENAME>
  <VOUCHERNUMBER>${vno}</VOUCHERNUMBER>
  <PARTYLEDGERNAME>${party}</PARTYLEDGERNAME>
  <NARRATION>${escapeXml(e.title)}</NARRATION>
  <ALLLEDGERENTRIES.LIST>
    <LEDGERNAME>${ledger}</LEDGERNAME>
    <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
    <AMOUNT>-${amt}</AMOUNT>
  </ALLLEDGERENTRIES.LIST>
  <ALLLEDGERENTRIES.LIST>
    <LEDGERNAME>${party}</LEDGERNAME>
    <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
    <AMOUNT>${amt}</AMOUNT>
  </ALLLEDGERENTRIES.LIST>
</VOUCHER></TALLYMESSAGE>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES><SVCURRENTCOMPANY>${company}</SVCURRENTCOMPANY></STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
${salesXml}
${expXml}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;

  const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(settings.storeName || 'Store').replace(/[^a-z0-9-_]+/gi, '-')}-Tally-Vouchers-${monthStr}.xml`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Exports a NIC GST E-Way Bill portal-compatible JSON payload for an order.
 * Ready for bulk upload at ewaybillgst.gov.in (version 1.0.0421).
 */
export function exportEwayBillJson(order: Order, settings: PublicStoreSettings): void {
  const gstStateCode = (gstin: string | undefined, stateName: string | undefined): number => {
    const cleanGstin = (gstin || '').trim();
    if (/^\d{2}/.test(cleanGstin)) return Number(cleanGstin.slice(0, 2));
    const s = (stateName || '').trim().toLowerCase();
    const map: Record<string, number> = {
      'jammu and kashmir': 1, 'himachal pradesh': 2, punjab: 3, chandigarh: 4,
      uttarakhand: 5, haryana: 6, delhi: 7, rajasthan: 8, 'uttar pradesh': 9,
      bihar: 10, sikkim: 11, 'arunachal pradesh': 12, nagaland: 13, manipur: 14,
      mizoram: 15, tripura: 16, meghalaya: 17, assam: 18, 'west bengal': 19,
      jharkhand: 20, odisha: 21, chhattisgarh: 22, 'madhya pradesh': 23, gujarat: 24,
      maharashtra: 27, karnataka: 29, goa: 30, lakshadweep: 31, kerala: 32,
      'tamil nadu': 33, puducherry: 34, 'andaman and nicobar islands': 35,
      telangana: 36, 'andhra pradesh': 37, ladakh: 38,
    };
    return map[s] || 9;
  };

  const dt = parseOrderDate(order.createdAt);
  const docDate = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`;
  const fromStateCode = gstStateCode(settings.gstin, settings.storeState);
  const toStateCode = gstStateCode(order.buyerGstin, order.state);
  const isIntraState = fromStateCode === toStateCode;

  let cgstValue = 0;
  let sgstValue = 0;
  let igstValue = 0;
  let totalTaxable = 0;

  const itemList = order.items.map((it, idx) => {
    const rate = Number(it.gstRate || 0);
    const taxable = Number((it.lineTotal / (1 + rate / 100)).toFixed(2));
    const tax = Number((it.lineTotal - taxable).toFixed(2));
    totalTaxable += taxable;
    const itemCgst = isIntraState ? Number((tax / 2).toFixed(2)) : 0;
    const itemSgst = isIntraState ? Number((tax - itemCgst).toFixed(2)) : 0;
    const itemIgst = isIntraState ? 0 : tax;
    cgstValue += itemCgst;
    sgstValue += itemSgst;
    igstValue += itemIgst;
    return {
      itemNo: idx + 1,
      productName: it.name.slice(0, 100),
      productDesc: it.name.slice(0, 100),
      hsnCode: Number((it.hsnCode || '9999').replace(/\D/g, '').slice(0, 8)) || 9999,
      quantity: Number(it.qty || 1),
      qtyUnit: 'NOS',
      taxableAmount: taxable,
      sgstRate: isIntraState ? Number((rate / 2).toFixed(2)) : 0,
      cgstRate: isIntraState ? Number((rate / 2).toFixed(2)) : 0,
      igstRate: isIntraState ? 0 : rate,
      cessRate: 0,
    };
  });

  const payload = {
    version: '1.0.0421',
    billLists: [
      {
        userGstin: (settings.gstin || '').trim().toUpperCase() || 'URP',
        supplyType: 'O',
        subSupplyType: 1,
        docType: 'INV',
        docNo: order.orderNumber.slice(0, 16),
        docDate,
        transType: 1,
        fromGstin: (settings.gstin || '').trim().toUpperCase() || 'URP',
        fromTrdName: (settings.storeName || 'Store').slice(0, 100),
        fromAddr1: `${settings.storeCity || ''}, ${settings.storeState || ''}`.trim().slice(0, 120),
        fromAddr2: '',
        fromPlace: (settings.storeCity || '').slice(0, 50),
        fromPincode: Number(String(settings.storePincode || '110001').replace(/\D/g, '').slice(0, 6)) || 110001,
        fromStateCode,
        actualFromStateCode: fromStateCode,
        toGstin: (order.buyerGstin || '').trim().toUpperCase() || 'URP',
        toTrdName: (order.buyerCompanyName || order.customerName || 'Buyer').slice(0, 100),
        toAddr1: (order.address || '').slice(0, 120),
        toAddr2: '',
        toPlace: (order.city || order.state || '').slice(0, 50),
        toPincode: Number(String(order.pincode || '110001').replace(/\D/g, '').slice(0, 6)) || 110001,
        toStateCode,
        actualToStateCode: toStateCode,
        totalValue: Number(totalTaxable.toFixed(2)),
        cgstValue: Number(cgstValue.toFixed(2)),
        sgstValue: Number(sgstValue.toFixed(2)),
        igstValue: Number(igstValue.toFixed(2)),
        cessValue: 0,
        totInvValue: Number(Number(order.grandTotal || 0).toFixed(2)),
        transMode: 1,
        transDistance: Math.max(1, Math.round(Number(order.distanceKm) || 15)),
        transporterName: order.courierPartner || '',
        transporterId: '',
        transDocNo: order.awbNumber || '',
        transDocDate: docDate,
        vehicleNo: '',
        vehicleType: 'R',
        itemList,
      },
    ],
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `EWayBill-${order.orderNumber.replace(/[^a-z0-9-_]+/gi, '-')}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

