import type { CartLine, Order, Product } from '../types/commerce';
import { formatINR } from './commerceCore';
import { buildOrderTrackUrl } from './orderSuccessAutomation';

export const COD_SETTLED_STORAGE_PREFIX = 'vyaparbazaar_cod_settled_';
export const COD_SETTLED_EVENT = 'vyapar:cod-settled-updated';

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function loadSettledCodRiderIds(dateStr: string = getTodayIsoDate()): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${COD_SETTLED_STORAGE_PREFIX}${dateStr}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveSettledCodRiderIds(dateStr: string, ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${COD_SETTLED_STORAGE_PREFIX}${dateStr}`, JSON.stringify(ids));
    window.dispatchEvent(new CustomEvent(COD_SETTLED_EVENT, { detail: { dateStr, ids } }));
  } catch {
    // ignore storage quota errors
  }
}

export function buildWhatsAppBillShareText(params: {
  order: Order;
  storeName: string;
  lang?: 'en' | 'hi';
}): string {
  const { order, storeName, lang = 'en' } = params;
  const hi = lang === 'hi';
  const trackUrl = buildOrderTrackUrl(order.orderNumber);
  const itemLines = (order.items || [])
    .slice(0, 8)
    .map((it) => `• ${it.name} × ${it.qty} = ${formatINR(it.lineTotal || it.price * it.qty)}`);
  const extraCount = Math.max(0, (order.items || []).length - 8);
  if (extraCount > 0) {
    itemLines.push(hi ? `• और ${extraCount} अन्य आइटम` : `• +${extraCount} more item(s)`);
  }

  const statusLabel = (order.status || 'pending').replace(/_/g, ' ').toUpperCase();
  const paymentLabel =
    order.paymentStatus === 'paid'
      ? hi
        ? 'भुगतान पूर्ण (Paid)'
        : 'PAID'
      : order.balanceDue > 0
        ? hi
          ? `बाकी देय: ${formatINR(order.balanceDue)}`
          : `Balance Due: ${formatINR(order.balanceDue)}`
        : (order.paymentMethod || 'cod').toUpperCase();

  if (hi) {
    return [
      `नमस्ते ${order.customerName || 'ग्राहक'},`,
      `*${storeName}* से आपके ऑर्डर का बिल व लाइव स्टेटस:`,
      `ऑर्डर नं.: *${order.orderNumber}*`,
      `स्टेटस: *${statusLabel}*`,
      `भुगतान: ${paymentLabel}`,
      '',
      ...itemLines,
      '',
      `कुल राशि: *${formatINR(order.grandTotal)}*`,
      `लाइव ऑर्डर ट्रैक करें:`,
      trackUrl,
      '',
      `धन्यवाद!`,
    ].join('\n');
  }

  return [
    `Hello ${order.customerName || 'Customer'},`,
    `Here is your bill & live order status from *${storeName}*:`,
    `Order #: *${order.orderNumber}*`,
    `Status: *${statusLabel}*`,
    `Payment: ${paymentLabel}`,
    '',
    ...itemLines,
    '',
    `Grand Total: *${formatINR(order.grandTotal)}*`,
    `Track your order live:`,
    trackUrl,
    '',
    `Thank you for shopping with us!`,
  ].join('\n');
}

export function buildWhatsAppCartRecoveryText(params: {
  cart: CartLine[];
  products: Product[];
  total: number;
  storeName: string;
  customerName?: string;
  couponCode?: string;
  lang?: 'en' | 'hi';
}): string {
  const { cart, products, total, storeName, customerName, couponCode, lang = 'en' } = params;
  const hi = lang === 'hi';
  const lines = cart.slice(0, 8).map((line) => {
    const prod = line.product || products.find((p) => p.id === line.product?.id);
    const label = prod ? prod.name : 'Item';
    const variant = line.variantLabel ? ` (${line.variantLabel})` : '';
    return `• ${label}${variant} × ${line.qty}`;
  });
  const couponLine = couponCode
    ? hi
      ? `\nकूपन कोड *${couponCode}* का उपयोग करें।`
      : `\nUse coupon code *${couponCode}* at checkout.`
    : '';

  if (hi) {
    return [
      `नमस्ते ${customerName || storeName},`,
      `मेरे *${storeName}* बैग में यह सामान छूट गया है, कृपया इसे ऑर्डर करने में मदद करें:`,
      ...lines,
      `अनुमानित कुल: *${formatINR(total)}*${couponLine}`,
    ].join('\n');
  }

  return [
    `Hello ${customerName || storeName},`,
    `I left these items in my *${storeName}* bag and would like to complete my order:`,
    ...lines,
    `Estimated Total: *${formatINR(total)}*${couponLine}`,
  ].join('\n');
}

export interface CodClosingRiderRow {
  id: string;
  riderName: string;
  phone?: string;
  deliveredCount: number;
  codCollectedToday: number;
  pendingCodDue: number;
  settled: boolean;
}

export function buildDailyClosingSlipText(params: {
  storeName: string;
  dateStr: string;
  rows: CodClosingRiderRow[];
  totalOrders: number;
  codOrdersCount: number;
  prepaidTotal: number;
  totalCollected: number;
  totalPending: number;
  lang?: 'en' | 'hi';
}): string {
  const {
    storeName,
    dateStr,
    rows,
    totalOrders,
    codOrdersCount,
    prepaidTotal,
    totalCollected,
    totalPending,
    lang = 'en',
  } = params;
  const hi = lang === 'hi';
  const confirmedCount = rows.filter((r) => r.settled).length;
  const riderLines =
    rows.length === 0
      ? [hi ? '• आज कोई राइडर COD डिलीवरी नहीं' : '• No rider COD entries today']
      : rows.map((r) => {
          const badge = r.settled
            ? hi
              ? 'जमा ✓'
              : 'HANDED OVER ✓'
            : hi
              ? 'बाकी'
              : 'PENDING';
          return `• ${r.riderName}: ${formatINR(r.codCollectedToday)} (${r.deliveredCount} del.) [${badge}]${
            r.pendingCodDue > 0 ? ` · Due ${formatINR(r.pendingCodDue)}` : ''
          }`;
        });

  if (hi) {
    return [
      `*${storeName} — दैनिक क्लोजिंग स्लिप* (${dateStr})`,
      `कुल ऑर्डर: ${totalOrders} (COD: ${codOrdersCount})`,
      `प्रीपेड/ऑनलाइन: *${formatINR(prepaidTotal)}*`,
      `COD कैश प्राप्त: *${formatINR(totalCollected)}*`,
      `राइडर के पास बाकी: *${formatINR(totalPending)}*`,
      `हैंडओवर कन्फर्म: ${confirmedCount}/${rows.length} राइडर`,
      '',
      ...riderLines,
    ].join('\n');
  }

  return [
    `*${storeName} — Daily COD Closing Slip* (${dateStr})`,
    `Total Orders: ${totalOrders} (COD: ${codOrdersCount})`,
    `Prepaid / Online: *${formatINR(prepaidTotal)}*`,
    `COD Collected Today: *${formatINR(totalCollected)}*`,
    `Pending with Riders: *${formatINR(totalPending)}*`,
    `Cash Handover Confirmed: ${confirmedCount}/${rows.length} rider(s)`,
    '',
    ...riderLines,
  ].join('\n');
}
