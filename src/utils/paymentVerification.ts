import type { Order, ServiceBooking } from '../types/commerce';
import { formatINR } from './commerceCore';
import { extractPaymentReference } from './directBankPayment';

export type PaymentQueueState = 'pending' | 'verified' | 'rejected';
export type UnifiedPaymentSource = 'order' | 'service';
export type UnifiedPaymentKind = 'upi' | 'bank';

export interface UnifiedPaymentItem {
  key: string;
  id: string;
  source: UnifiedPaymentSource;
  kind: UnifiedPaymentKind;
  refLabel: string;
  title: string;
  customerName: string;
  customerPhone: string;
  methodLabel: string;
  bankLabel: string;
  utr: string;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  state: PaymentQueueState;
  dateLabel: string;
  sortTs: number;
  isDuplicateRef: boolean;
  duplicateCount: number;
  duplicateWith: string[];
  order?: Order;
  booking?: ServiceBooking;
}

export function getOrderQueueState(order: Order): PaymentQueueState {
  const note = String(order.deliveryNote || '');
  if (/UTR Rejected/i.test(note)) return 'rejected';
  if (
    /UTR Verified/i.test(note) ||
    order.paymentStatus === 'paid' ||
    order.paymentStatus === 'partial_paid'
  ) {
    return 'verified';
  }
  return 'pending';
}

export function getBookingQueueState(booking: ServiceBooking): PaymentQueueState {
  if (booking.paymentStatus === 'rejected') return 'rejected';
  if (booking.paymentStatus === 'paid' || booking.paymentStatus === 'visit_paid') {
    return 'verified';
  }
  return 'pending';
}

function parseTimestampMs(raw: unknown): number {
  if (!raw) return 0;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const t = Date.parse(raw);
    return Number.isFinite(t) ? t : 0;
  }
  if (raw instanceof Date) return raw.getTime();
  if (typeof raw === 'object' && raw !== null) {
    const obj = raw as { seconds?: number; toDate?: () => Date };
    if (typeof obj.toDate === 'function') {
      try {
        return obj.toDate().getTime();
      } catch {
        return 0;
      }
    }
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return 0;
}

function formatShortDate(ms: number, fallback?: string): string {
  if (ms > 0) {
    try {
      return new Date(ms).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return fallback || '-';
    }
  }
  return fallback || '-';
}

export function buildUnifiedPaymentItems(
  orders: Order[],
  bookings: ServiceBooking[] = [],
): UnifiedPaymentItem[] {
  const items: UnifiedPaymentItem[] = [];

  for (const order of orders) {
    if (order.status === 'cancelled') continue;
    const extracted = extractPaymentReference(order.deliveryNote);
    const isOnline = order.paymentMethod === 'online' || order.paymentMethod === 'partial';
    if (!isOnline || (!extracted && order.paymentStatus !== 'pending')) continue;

    const ms = parseTimestampMs(order.createdAt || order.updatedAt);
    const refKind: UnifiedPaymentKind = extracted?.kind || 'upi';
    const isPartial = order.paymentMethod === 'partial';

    items.push({
      key: `order:${order.id}`,
      id: order.id,
      source: 'order',
      kind: refKind,
      refLabel: order.orderNumber || order.id,
      title: `Order ${order.orderNumber || order.id}`,
      customerName: order.customerName || 'Customer',
      customerPhone: order.customerPhone || '',
      methodLabel:
        refKind === 'bank'
          ? isPartial
            ? 'Bank Transfer (Advance)'
            : 'Direct Bank Transfer'
          : isPartial
            ? 'UPI QR (Advance)'
            : 'UPI QR (Full)',
      bankLabel: extracted?.label || '',
      utr: (extracted?.ref || '').trim().toUpperCase(),
      totalAmount: Number(order.grandTotal) || 0,
      paidAmount: Number(order.amountPaid) || 0,
      balanceDue: Number(order.balanceDue) || 0,
      state: getOrderQueueState(order),
      dateLabel: formatShortDate(ms),
      sortTs: ms,
      isDuplicateRef: false,
      duplicateCount: 1,
      duplicateWith: [],
      order,
    });
  }

  for (const booking of bookings) {
    if (booking.status === 'cancelled') continue;
    const isUpi =
      booking.paymentOption === 'upi_full' || booking.paymentOption === 'upi_visit_first';
    if (!isUpi && !booking.upiUtr) continue;

    const ms = parseTimestampMs(booking.createdAt || booking.updatedAt);
    const isVisitFirst = booking.paymentOption === 'upi_visit_first';
    const refLabel = `SRV-${booking.id.slice(-5).toUpperCase()}`;

    items.push({
      key: `service:${booking.id}`,
      id: booking.id,
      source: 'service',
      kind: 'upi',
      refLabel,
      title: booking.serviceName || 'Service Booking',
      customerName: booking.customerName || 'Customer',
      customerPhone: booking.customerPhone || '',
      methodLabel: isVisitFirst ? 'UPI Visit Fee First' : 'UPI Full (Service)',
      bankLabel: booking.preferredDate ? `Slot ${booking.preferredDate}` : '',
      utr: String(booking.upiUtr || '').trim().toUpperCase(),
      totalAmount: Number(booking.price) || 0,
      paidAmount: Number(booking.paidUpfrontAmount) || 0,
      balanceDue: Number(booking.balanceDue) || 0,
      state: getBookingQueueState(booking),
      dateLabel: formatShortDate(ms, booking.preferredDate),
      sortTs: ms,
      isDuplicateRef: false,
      duplicateCount: 1,
      duplicateWith: [],
      booking,
    });
  }

  // Detect duplicate UTR / Bank references across BOTH orders and service bookings
  const refMap = new Map<string, UnifiedPaymentItem[]>();
  for (const item of items) {
    if (!item.utr) continue;
    const bucket = refMap.get(item.utr) || [];
    bucket.push(item);
    refMap.set(item.utr, bucket);
  }

  for (const group of refMap.values()) {
    if (group.length <= 1) continue;
    for (const item of group) {
      item.isDuplicateRef = true;
      item.duplicateCount = group.length;
      item.duplicateWith = group
        .filter((other) => other.key !== item.key)
        .map((other) =>
          other.source === 'order' ? other.refLabel : `${other.refLabel} (${other.title})`,
        );
    }
  }

  const stateRank: Record<PaymentQueueState, number> = {
    pending: 0,
    rejected: 1,
    verified: 2,
  };

  return items.sort((a, b) => {
    if (a.isDuplicateRef !== b.isDuplicateRef && a.state === 'pending' && b.state === 'pending') {
      return a.isDuplicateRef ? -1 : 1;
    }
    if (stateRank[a.state] !== stateRank[b.state]) {
      return stateRank[a.state] - stateRank[b.state];
    }
    return b.sortTs - a.sortTs;
  });
}

export function buildUnifiedItemFromOrder(order: Order): UnifiedPaymentItem {
  const extracted = extractPaymentReference(order.deliveryNote);
  const ms = parseTimestampMs(order.createdAt || order.updatedAt);
  const refKind: UnifiedPaymentKind = extracted?.kind || 'upi';
  const isPartial = order.paymentMethod === 'partial';
  const isCod = order.paymentMethod === 'cod';
  return {
    key: `order:${order.id}`,
    id: order.id,
    source: 'order',
    kind: refKind,
    refLabel: order.orderNumber || order.id,
    title: `Order ${order.orderNumber || order.id}`,
    customerName: order.customerName || 'Customer',
    customerPhone: order.customerPhone || '',
    methodLabel: isCod
      ? 'Cash on Delivery (COD)'
      : order.paymentMethod === 'khata'
        ? 'Store Credit (Khata)'
        : refKind === 'bank'
          ? isPartial
            ? 'Bank Transfer (Advance)'
            : 'Direct Bank Transfer'
          : isPartial
            ? 'UPI QR (Advance)'
            : 'UPI QR (Full)',
    bankLabel: extracted?.label || '',
    utr: (extracted?.ref || '').trim().toUpperCase(),
    totalAmount: Number(order.grandTotal) || 0,
    paidAmount: Number(order.amountPaid) || 0,
    balanceDue: Number(order.balanceDue) || 0,
    state: isCod && order.paymentStatus === 'pending' ? 'pending' : getOrderQueueState(order),
    dateLabel: formatShortDate(ms),
    sortTs: ms,
    isDuplicateRef: false,
    duplicateCount: 1,
    duplicateWith: [],
    order,
  };
}

export function buildUnifiedItemFromBooking(booking: ServiceBooking): UnifiedPaymentItem {
  const ms = parseTimestampMs(booking.createdAt || booking.updatedAt);
  const isVisitFirst = booking.paymentOption === 'upi_visit_first';
  const isCod = !booking.paymentOption || booking.paymentOption === 'cod';
  return {
    key: `service:${booking.id}`,
    id: booking.id,
    source: 'service',
    kind: 'upi',
    refLabel: `SRV-${booking.id.slice(-5).toUpperCase()}`,
    title: booking.serviceName || 'Service Booking',
    customerName: booking.customerName || 'Customer',
    customerPhone: booking.customerPhone || '',
    methodLabel: isCod
      ? 'Cash on Service (COD)'
      : isVisitFirst
        ? 'UPI Visit Fee First'
        : 'UPI Full (Service)',
    bankLabel: booking.preferredDate ? `${booking.preferredDate} · ${booking.timeSlot}` : '',
    utr: String(booking.upiUtr || '').trim().toUpperCase(),
    totalAmount: Number(booking.price) || 0,
    paidAmount: Number(booking.paidUpfrontAmount) || 0,
    balanceDue: Number(booking.balanceDue) || 0,
    state: getBookingQueueState(booking),
    dateLabel: formatShortDate(ms, booking.preferredDate),
    sortTs: ms,
    isDuplicateRef: false,
    duplicateCount: 1,
    duplicateWith: [],
    booking,
  };
}

export function buildPaymentReminderWhatsAppText(params: {
  item: UnifiedPaymentItem;
  storeName: string;
  lang: 'en' | 'hi';
}): string {
  const { item, storeName, lang } = params;
  const hi = lang === 'hi';
  const lines = [
    hi ? `नमस्ते ${item.customerName} जी,` : `Hello ${item.customerName},`,
    '',
    hi
      ? `*${storeName}* से आपके पेमेंट वेरीफिकेशन के संबंध में संदेश है।`
      : `Quick payment verification update from *${storeName}*.`,
    hi
      ? `विवरण: *${item.title}* (${item.refLabel})`
      : `Reference: *${item.title}* (${item.refLabel})`,
    hi
      ? `राशि: *${formatINR(item.totalAmount)}* (${item.methodLabel})`
      : `Amount: *${formatINR(item.totalAmount)}* (${item.methodLabel})`,
  ];

  if (item.utr) {
    lines.push(`UTR / Ref: ${item.utr}`);
  }

  lines.push('');
  if (item.isDuplicateRef) {
    lines.push(
      hi
        ? 'आपके द्वारा दर्ज UTR/Ref नंबर किसी अन्य ऑर्डर से मेल खा रहा है। कृपया सही पेमेंट स्क्रीनशॉट या नया UTR नंबर भेजें ताकि हम तुरंत कन्फर्म कर सकें।'
        : 'The UTR/Ref number you entered appears on another order as well. Please reply with your payment screenshot or the exact UTR number so we can verify and confirm immediately.',
    );
  } else if (item.state === 'rejected') {
    lines.push(
      hi
        ? 'हमारे बैंक स्टेटमेंट में यह पेमेंट अभी नहीं मिला है। कृपया सही 12 अंकों का UTR नंबर या पेमेंट स्क्रीनशॉट शेयर करें।'
        : 'We could not match this payment in our bank statement yet. Please share the correct 12-digit UTR number or payment screenshot so we can approve it right away.',
    );
  } else {
    lines.push(
      hi
        ? 'हम आपका पेमेंट सत्यापित कर रहे हैं। अगर आपने पेमेंट कर दिया है तो कृपया 12 अंकों का UTR नंबर या स्क्रीनशॉट रिप्लाई करें ताकि आपका ऑर्डर/बुकिंग तुरंत कन्फर्म हो सके।'
        : 'Your payment verification is pending. Please reply with your 12-digit UTR / Ref number or payment screenshot so we can confirm your order/booking quickly.',
    );
  }
  lines.push('');
  lines.push(hi ? 'धन्यवाद!' : 'Thank you!');
  return lines.join('\n');
}

export function buildPaymentReceiptWhatsAppText(params: {
  item: UnifiedPaymentItem;
  storeName: string;
  lang: 'en' | 'hi';
}): string {
  const { item, storeName, lang } = params;
  const hi = lang === 'hi';
  const statusText =
    item.state === 'verified'
      ? hi
        ? 'वेरीफाइड (Verified)'
        : 'VERIFIED'
      : item.state === 'rejected'
        ? hi
          ? 'पुनः जांच आवश्यक (Rejected)'
          : 'ACTION REQUIRED (REJECTED)'
        : hi
          ? 'वेरीफिकेशन लंबित (Pending)'
          : 'PENDING VERIFICATION';

  const lines = [
    hi ? `*${storeName} — पेमेंट रसीद*` : `*${storeName} — Payment Receipt*`,
    '',
    hi ? `स्टेटस: *${statusText}*` : `Status: *${statusText}*`,
    hi ? `संदर्भ: ${item.title} (${item.refLabel})` : `Reference: ${item.title} (${item.refLabel})`,
    hi ? `ग्राहक: ${item.customerName}` : `Customer: ${item.customerName}`,
    hi ? `तारीख: ${item.dateLabel}` : `Date: ${item.dateLabel}`,
    hi ? `भुगतान माध्यम: ${item.methodLabel}` : `Method: ${item.methodLabel}`,
    item.utr ? `UTR / Ref: ${item.utr}` : '',
    '',
    hi ? `कुल राशि: ${formatINR(item.totalAmount)}` : `Total Amount: ${formatINR(item.totalAmount)}`,
    hi ? `जमा / Paid: ${formatINR(item.paidAmount)}` : `Paid: ${formatINR(item.paidAmount)}`,
    item.balanceDue > 0
      ? hi
        ? `बाकी राशि: ${formatINR(item.balanceDue)}`
        : `Balance Due: ${formatINR(item.balanceDue)}`
      : '',
  ].filter(Boolean);

  return lines.join('\n');
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadPaymentsCsv(items: UnifiedPaymentItem[], filename = 'payment-verification-report.csv'): void {
  const header = [
    'Source',
    'Reference',
    'Title',
    'Customer',
    'Phone',
    'Method',
    'UTR / Ref No',
    'Total (INR)',
    'Paid (INR)',
    'Balance Due (INR)',
    'Status',
    'Duplicate Flag',
    'Date',
  ];

  const rows = items.map((it) => [
    it.source === 'order' ? 'Order' : 'Service Booking',
    it.refLabel,
    it.title,
    it.customerName,
    it.customerPhone,
    it.methodLabel,
    it.utr || '',
    it.totalAmount.toFixed(2),
    it.paidAmount.toFixed(2),
    it.balanceDue.toFixed(2),
    it.state.toUpperCase(),
    it.isDuplicateRef ? `DUPLICATE (${it.duplicateCount})` : 'NO',
    it.dateLabel,
  ]);

  const csvContent = [header, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function printHtmlViaHiddenIframe(htmlDoc: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(htmlDoc);
  doc.close();

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1000);
    }
  }, 250);
}

export function printPaymentsSummaryReport(items: UnifiedPaymentItem[], storeName: string): void {
  const pendingTotal = items
    .filter((i) => i.state === 'pending')
    .reduce((sum, i) => sum + i.totalAmount, 0);
  const verifiedTotal = items
    .filter((i) => i.state === 'verified')
    .reduce((sum, i) => sum + (i.paidAmount || i.totalAmount), 0);
  const dupCount = items.filter((i) => i.isDuplicateRef).length;

  const rowsHtml = items
    .map(
      (it) => `<tr>
        <td>${escapeHtml(it.source === 'order' ? 'Order' : 'Service')}</td>
        <td><strong>${escapeHtml(it.refLabel)}</strong><br/><span style="color:#666;font-size:11px">${escapeHtml(it.dateLabel)}</span></td>
        <td>${escapeHtml(it.customerName)}<br/><span style="color:#666;font-size:11px">${escapeHtml(it.customerPhone)}</span></td>
        <td>${escapeHtml(it.methodLabel)}</td>
        <td style="font-family:monospace">${escapeHtml(it.utr || '—')}${it.isDuplicateRef ? '<br/><span style="color:#b91c1c;font-weight:700;font-size:10px">DUPLICATE</span>' : ''}</td>
        <td style="text-align:right;font-family:monospace">${escapeHtml(formatINR(it.totalAmount))}</td>
        <td style="font-weight:700;color:${it.state === 'verified' ? '#065f46' : it.state === 'rejected' ? '#9f1239' : '#92400e'}">${escapeHtml(it.state.toUpperCase())}</td>
      </tr>`,
    )
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(storeName)} — Payment Verification Report</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; padding: 24px; color: #1c1917; font-size: 12px; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    .meta { color: #57534e; margin-bottom: 16px; }
    .kpis { display: flex; gap: 12px; margin-bottom: 16px; }
    .kpi { border: 1px solid #d6d3d1; border-radius: 8px; padding: 10px 14px; flex: 1; }
    .kpi strong { display: block; font-size: 16px; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #e7e5e4; padding: 8px; text-align: left; vertical-align: top; }
    th { background: #f5f5f4; font-size: 11px; text-transform: uppercase; letter-spacing: 0.03em; }
  </style>
</head>
<body>
  <h1>${escapeHtml(storeName)} — Unified Payment Verification Report</h1>
  <p class="meta">Generated on ${escapeHtml(new Date().toLocaleString('en-IN'))} · ${items.length} records</p>
  <div class="kpis">
    <div class="kpi">Verified Total<strong>${escapeHtml(formatINR(verifiedTotal))}</strong></div>
    <div class="kpi">Pending Verification<strong>${escapeHtml(formatINR(pendingTotal))}</strong></div>
    <div class="kpi">Duplicate UTR Flags<strong>${dupCount}</strong></div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Type</th><th>Reference</th><th>Customer</th><th>Method</th><th>UTR / Ref</th><th style="text-align:right">Amount</th><th>Status</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;

  printHtmlViaHiddenIframe(html);
}

export function printSinglePaymentReceipt(item: UnifiedPaymentItem, storeName: string): void {
  const statusColor =
    item.state === 'verified' ? '#065f46' : item.state === 'rejected' ? '#9f1239' : '#92400e';
  const statusBg =
    item.state === 'verified' ? '#ecfdf5' : item.state === 'rejected' ? '#fff1f2' : '#fffbeb';
  const statusText =
    item.state === 'verified'
      ? 'VERIFIED PAYMENT RECEIPT'
      : item.state === 'rejected'
        ? 'PAYMENT UNVERIFIED / REJECTED'
        : 'PENDING BANK VERIFICATION';

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt ${escapeHtml(item.refLabel)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; padding: 32px; color: #1c1917; max-width: 480px; margin: 0 auto; }
    .card { border: 1.5px solid #d6d3d1; border-radius: 14px; padding: 24px; }
    .badge { display: inline-block; padding: 6px 12px; border-radius: 999px; font-weight: 700; font-size: 11px; color: ${statusColor}; background: ${statusBg}; border: 1px solid ${statusColor}; margin-bottom: 14px; }
    h1 { font-size: 20px; margin: 0 0 2px; }
    .sub { font-size: 12px; color: #57534e; margin-bottom: 18px; }
    .row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #f5f5f4; font-size: 13px; }
    .row strong { font-family: monospace; }
    .total { font-size: 17px; font-weight: 800; padding-top: 12px; border-top: 2px solid #1c1917; margin-top: 6px; display: flex; justify-content: space-between; }
    .foot { margin-top: 18px; font-size: 11px; color: #78716c; text-align: center; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${statusText}</div>
    <h1>${escapeHtml(storeName)}</h1>
    <div class="sub">${escapeHtml(item.source === 'order' ? 'Order Payment Receipt' : 'Service Booking Payment Receipt')} · ${escapeHtml(item.dateLabel)}</div>
    <div class="row"><span>Reference</span><strong>${escapeHtml(item.refLabel)}</strong></div>
    <div class="row"><span>Item / Service</span><span>${escapeHtml(item.title)}</span></div>
    <div class="row"><span>Customer</span><span>${escapeHtml(item.customerName)}</span></div>
    <div class="row"><span>Phone</span><span>${escapeHtml(item.customerPhone || '—')}</span></div>
    <div class="row"><span>Payment Method</span><span>${escapeHtml(item.methodLabel)}</span></div>
    ${item.utr ? `<div class="row"><span>UTR / Ref No.</span><strong>${escapeHtml(item.utr)}</strong></div>` : ''}
    <div class="row"><span>Paid Amount</span><strong>${escapeHtml(formatINR(item.paidAmount))}</strong></div>
    ${item.balanceDue > 0 ? `<div class="row"><span>Balance Due</span><strong>${escapeHtml(formatINR(item.balanceDue))}</strong></div>` : ''}
    <div class="total"><span>Total Amount</span><span>${escapeHtml(formatINR(item.totalAmount))}</span></div>
    <div class="foot">Thank you for choosing ${escapeHtml(storeName)}.</div>
  </div>
</body>
</html>`;

  printHtmlViaHiddenIframe(html);
}
