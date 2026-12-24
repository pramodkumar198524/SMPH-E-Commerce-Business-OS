import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  MessageCircle,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import type { Order, ServiceBooking } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceCore';
import { notifyError, notifySuccess, notifyWarning } from '../utils/feedbackToast';
import {
  buildPaymentReminderWhatsAppText,
  buildUnifiedPaymentItems,
  downloadPaymentsCsv,
  printPaymentsSummaryReport,
  type UnifiedPaymentItem,
} from '../utils/paymentVerification';
import { PaymentReceiptModal } from './PaymentReceiptModal';

interface UpiVerificationQueueCardProps {
  orders: Order[];
  bookings?: ServiceBooking[];
  storeName?: string;
  lang?: 'en' | 'hi';
  canManageServices?: boolean;
  onUpdateOrder: (order: Order, patch: Partial<Order>) => Promise<void>;
  onUpdateBooking?: (
    booking: ServiceBooking,
    status: ServiceBooking['status'],
    assignedTech?: string,
    extra?: {
      paymentStatus?: ServiceBooking['paymentStatus'];
      paidUpfrontAmount?: number;
      balanceDue?: number;
    },
  ) => Promise<void>;
}

type QueueStatusFilter = 'pending' | 'verified' | 'rejected' | 'duplicates' | 'all';
type QueueSourceFilter = 'all' | 'order' | 'service' | 'bank';

interface GatewayStatus {
  razorpay: { configured: boolean; webhookConfigured: boolean };
  cashfree: { configured: boolean; webhookConfigured: boolean; env: string };
}

export function UpiVerificationQueueCard({
  orders,
  bookings = [],
  storeName = 'Store',
  lang = 'en',
  canManageServices = true,
  onUpdateOrder,
  onUpdateBooking,
}: UpiVerificationQueueCardProps) {
  const hi = lang === 'hi';
  const [statusFilter, setStatusFilter] = useState<QueueStatusFilter>('pending');
  const [sourceFilter, setSourceFilter] = useState<QueueSourceFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [copiedUtr, setCopiedUtr] = useState('');
  const [gatewayStatus, setGatewayStatus] = useState<GatewayStatus | null>(null);
  const [receiptItem, setReceiptItem] = useState<UnifiedPaymentItem | null>(null);
  const [dupConfirmItem, setDupConfirmItem] = useState<UnifiedPaymentItem | null>(null);
  const [dupAckChecked, setDupAckChecked] = useState(false);

  const loadGatewayStatus = async () => {
    try {
      const resp = await fetch('/api/payments/status', { cache: 'no-store' });
      if (!resp.ok) return;
      const data = (await resp.json()) as GatewayStatus & { ok?: boolean };
      if (data.razorpay && data.cashfree) {
        setGatewayStatus({ razorpay: data.razorpay, cashfree: data.cashfree });
      }
    } catch {
      // Optional gateway indicator
    }
  };

  useEffect(() => {
    void loadGatewayStatus();
  }, []);

  const allItems = useMemo(
    () => buildUnifiedPaymentItems(orders, bookings),
    [orders, bookings],
  );

  const counts = useMemo(() => {
    let pending = 0;
    let verified = 0;
    let rejected = 0;
    let duplicates = 0;
    let orderCount = 0;
    let serviceCount = 0;
    let bankCount = 0;
    let pendingAmount = 0;
    let verifiedAmount = 0;

    for (const it of allItems) {
      if (it.state === 'pending') {
        pending++;
        pendingAmount += it.totalAmount;
      } else if (it.state === 'verified') {
        verified++;
        verifiedAmount += it.paidAmount || it.totalAmount;
      } else {
        rejected++;
      }
      if (it.isDuplicateRef) duplicates++;
      if (it.source === 'order') orderCount++;
      else serviceCount++;
      if (it.kind === 'bank') bankCount++;
    }

    return {
      total: allItems.length,
      pending,
      verified,
      rejected,
      duplicates,
      orderCount,
      serviceCount,
      bankCount,
      pendingAmount,
      verifiedAmount,
    };
  }, [allItems]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((it) => {
      const matchStatus =
        statusFilter === 'all'
          ? true
          : statusFilter === 'duplicates'
            ? it.isDuplicateRef
            : it.state === statusFilter;

      const matchSource =
        sourceFilter === 'all'
          ? true
          : sourceFilter === 'bank'
            ? it.kind === 'bank'
            : it.source === sourceFilter;

      const matchQuery =
        !q ||
        it.refLabel.toLowerCase().includes(q) ||
        it.title.toLowerCase().includes(q) ||
        it.customerName.toLowerCase().includes(q) ||
        it.customerPhone.toLowerCase().includes(q) ||
        it.utr.toLowerCase().includes(q);

      return matchStatus && matchSource && matchQuery;
    });
  }, [allItems, statusFilter, sourceFilter, searchQuery]);

  const executeVerify = async (item: UnifiedPaymentItem) => {
    setBusyKey(item.key);
    try {
      if (item.source === 'order' && item.order) {
        const order = item.order;
        const baseNote = String(order.deliveryNote || '')
          .replace(/\s*\|\s*UTR (Verified|Rejected[^|]*)/gi, '')
          .replace(/\s*\(Pending Verification\)/gi, '')
          .replace(/\s*\(Verify in Bank\)/gi, '')
          .trim();
        const updatedNote = `${baseNote}${baseNote ? ' | ' : ''}UTR Verified`.slice(0, 240);
        const isPartial = order.paymentMethod === 'partial';
        await onUpdateOrder(order, {
          paymentStatus: isPartial ? 'partial_paid' : 'paid',
          amountPaid: isPartial
            ? Math.max(order.amountPaid, Math.round(order.grandTotal * 0.2 * 100) / 100)
            : order.grandTotal,
          balanceDue: isPartial ? order.balanceDue : 0,
          status: order.status === 'pending' ? 'confirmed' : order.status,
          deliveryNote: updatedNote,
        });
        notifySuccess(
          hi
            ? `${order.orderNumber} का पेमेंट वेरीफाई और ऑर्डर कन्फर्म हो गया।`
            : `Verified payment for ${order.orderNumber} and updated order status.`,
          hi ? 'पेमेंट वेरीफाई हुआ' : 'Payment Verified',
        );
      } else if (item.source === 'service' && item.booking && onUpdateBooking) {
        const b = item.booking;
        const isVisitFirst = b.paymentOption === 'upi_visit_first';
        const verifiedPaid = isVisitFirst
          ? Math.min(b.price, b.paidUpfrontAmount || b.visitCharge || 0)
          : b.price;
        const nextStatus = isVisitFirst ? 'visit_paid' : 'paid';
        const nextBalance = Math.max(0, b.price - verifiedPaid);
        await onUpdateBooking(b, b.status, b.assignedTech, {
          paymentStatus: nextStatus,
          paidUpfrontAmount: verifiedPaid,
          balanceDue: nextBalance,
        });
        notifySuccess(
          hi
            ? `${b.customerName} की सर्विस बुकिंग का पेमेंट (${formatINR(verifiedPaid)}) वेरीफाई हो गया।`
            : `Verified service payment (${formatINR(verifiedPaid)}) for ${b.customerName}.`,
          hi ? 'पेमेंट वेरीफाई हुआ' : 'Service Payment Verified',
        );
      }
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : hi ? 'पेमेंट वेरीफाई नहीं हो सका।' : 'Could not verify payment.',
        hi ? 'वेरीफिकेशन त्रुटि' : 'Verification Failed',
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleVerifyRequest = (item: UnifiedPaymentItem) => {
    if (item.isDuplicateRef) {
      setDupAckChecked(false);
      setDupConfirmItem(item);
      return;
    }
    void executeVerify(item);
  };

  const handleReject = async (item: UnifiedPaymentItem) => {
    setBusyKey(item.key);
    try {
      if (item.source === 'order' && item.order) {
        const order = item.order;
        const baseNote = String(order.deliveryNote || '')
          .replace(/\s*\|\s*UTR (Verified|Rejected[^|]*)/gi, '')
          .trim();
        const updatedNote = `${baseNote}${baseNote ? ' | ' : ''}UTR Rejected (Check Bank)`.slice(0, 240);
        await onUpdateOrder(order, {
          paymentStatus: 'pending',
          amountPaid: 0,
          balanceDue: order.grandTotal,
          deliveryNote: updatedNote,
        });
        notifyWarning(
          hi
            ? `${order.orderNumber} को रिजेक्ट / पुनः जांच के लिए फ्लैग किया गया।`
            : `Flagged payment on ${order.orderNumber} as rejected.`,
          hi ? 'पेमेंट रिजेक्ट हुआ' : 'Payment Flagged',
        );
      } else if (item.source === 'service' && item.booking && onUpdateBooking) {
        const b = item.booking;
        await onUpdateBooking(b, b.status, b.assignedTech, {
          paymentStatus: 'rejected',
          paidUpfrontAmount: 0,
          balanceDue: b.price,
        });
        notifyWarning(
          hi
            ? `${b.customerName} की सर्विस बुकिंग का पेमेंट रिजेक्ट मार्क किया गया।`
            : `Flagged service payment for ${b.customerName} as rejected.`,
          hi ? 'पेमेंट रिजेक्ट हुआ' : 'Payment Flagged',
        );
      }
    } catch (err) {
      notifyError(
        err instanceof Error ? err.message : hi ? 'स्टेटस अपडेट नहीं हो सका।' : 'Could not update payment status.',
        hi ? 'अपडेट त्रुटि' : 'Update Failed',
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleCopyUtr = async (utr: string) => {
    if (!utr) return;
    try {
      await navigator.clipboard.writeText(utr);
      setCopiedUtr(utr);
      notifySuccess(hi ? 'UTR / Ref कॉपी हुआ।' : 'UTR / Reference copied.', hi ? 'कॉपी हुआ' : 'Copied');
      window.setTimeout(() => setCopiedUtr(''), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleExportCsv = () => {
    if (visibleItems.length === 0) {
      notifyWarning(
        hi ? 'एक्सपोर्ट करने के लिए कोई रिकॉर्ड नहीं है।' : 'No payment records in this filter to export.',
        hi ? 'कोई रिकॉर्ड नहीं' : 'Nothing to Export',
      );
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    downloadPaymentsCsv(visibleItems, `vyaparbazaar-payments-${stamp}.csv`);
    notifySuccess(
      hi
        ? `${visibleItems.length} पेमेंट रिकॉर्ड CSV में डाउनलोड हुए।`
        : `Exported ${visibleItems.length} payment records to CSV.`,
      hi ? 'CSV डाउनलोड हुआ' : 'CSV Exported',
    );
  };

  const handlePrintSummary = () => {
    if (visibleItems.length === 0) {
      notifyWarning(
        hi ? 'प्रिंट करने के लिए कोई रिकॉर्ड नहीं है।' : 'No payment records in this filter to print.',
        hi ? 'कोई रिकॉर्ड नहीं' : 'Nothing to Print',
      );
      return;
    }
    printPaymentsSummaryReport(visibleItems, storeName);
  };

  if (allItems.length === 0 && !gatewayStatus) return null;

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden shadow-xs">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-stone-100 bg-stone-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-900 text-white flex items-center justify-center shrink-0 mt-0.5">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-stone-900">
                {hi ? 'यूनिफाइड UPI व बैंक वेरीफिकेशन इनबॉक्स' : 'Unified UPI & Bank Verification Inbox'}
              </h3>
              {counts.pending > 0 && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-950 border border-amber-200">
                  {counts.pending} {hi ? 'लंबित' : 'Pending'}
                </span>
              )}
              {counts.duplicates > 0 && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-900 border border-rose-300">
                  <ShieldAlert className="w-3 h-3" />
                  {counts.duplicates} {hi ? 'डुप्लीकेट UTR' : 'Duplicate UTR'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-stone-500 mt-0.5">
              {hi
                ? 'प्रोडक्ट ऑर्डर, सर्विस बुकिंग और डायरेक्ट बैंक ट्रांसफर के सभी UTR एक ही जगह से वेरीफाई करें।'
                : 'Approve product orders, service bookings, and direct bank transfers in one place with duplicate-UTR checks.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
          <span
            className={`px-2 py-1 rounded-md border font-semibold ${
              gatewayStatus?.razorpay.webhookConfigured
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-stone-100 border-stone-200 text-stone-600'
            }`}
          >
            Razorpay: {gatewayStatus?.razorpay.webhookConfigured ? 'Ready' : 'Not Set'}
          </span>
          <span
            className={`px-2 py-1 rounded-md border font-semibold ${
              gatewayStatus?.cashfree.webhookConfigured
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-stone-100 border-stone-200 text-stone-600'
            }`}
          >
            Cashfree: {gatewayStatus?.cashfree.webhookConfigured ? 'Ready' : 'Not Set'}
          </span>
          <button
            type="button"
            onClick={() => void loadGatewayStatus()}
            className="p-1.5 rounded-md border border-stone-200 bg-white text-stone-600 hover:bg-stone-100"
            title={hi ? 'गेटवे स्टेटस रिफ्रेश करें' : 'Refresh gateway status'}
          >
            <RefreshCw className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-3.5">
        {/* Compact Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2">
            <p className="text-[10px] font-semibold text-amber-800">{hi ? 'लंबित राशि' : 'Pending Amount'}</p>
            <p className="font-bold text-amber-950 font-mono">{formatINR(counts.pendingAmount)}</p>
            <p className="text-[10px] text-amber-800/80">{counts.pending} {hi ? 'रिकॉर्ड' : 'items'}</p>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2">
            <p className="text-[10px] font-semibold text-emerald-800">{hi ? 'वेरीफाइड राशि' : 'Verified Total'}</p>
            <p className="font-bold text-emerald-950 font-mono">{formatINR(counts.verifiedAmount)}</p>
            <p className="text-[10px] text-emerald-800/80">{counts.verified} {hi ? 'रिकॉर्ड' : 'items'}</p>
          </div>
          <div className="rounded-lg border border-stone-200 bg-stone-50 px-3 py-2">
            <p className="text-[10px] font-semibold text-stone-600">{hi ? 'ऑर्डर / सर्विस' : 'Orders / Services'}</p>
            <p className="font-bold text-stone-900">
              {counts.orderCount} / {counts.serviceCount}
            </p>
            <p className="text-[10px] text-stone-500">{counts.bankCount} {hi ? 'बैंक ट्रांसफर' : 'bank'}</p>
          </div>
          <div
            className={`rounded-lg border px-3 py-2 ${
              counts.duplicates > 0
                ? 'border-rose-300 bg-rose-50 text-rose-950'
                : 'border-stone-200 bg-stone-50 text-stone-700'
            }`}
          >
            <p className="text-[10px] font-semibold">{hi ? 'डुप्लीकेट अलर्ट' : 'Duplicate Flags'}</p>
            <p className="font-bold">{counts.duplicates}</p>
            <p className="text-[10px] opacity-80">
              {counts.duplicates > 0
                ? hi
                  ? 'समान UTR मिला!'
                  : 'Check before approving'
                : hi
                  ? 'सभी UTR यूनिक हैं'
                  : 'All refs unique'}
            </p>
          </div>
        </div>

        {/* Duplicate Fraud Detection Banner */}
        {counts.duplicates > 0 && statusFilter !== 'duplicates' && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-950">
            <span className="flex items-center gap-2 font-medium">
              <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
              {hi
                ? `सावधानी: ${counts.duplicates} ऑर्डर/सर्विस बुकिंग में एक ही UTR नंबर दोबारा मिला है।`
                : `Fraud check: ${counts.duplicates} orders or service bookings share the same UTR/reference number.`}
            </span>
            <button
              type="button"
              onClick={() => setStatusFilter('duplicates')}
              className="px-2.5 py-1 rounded-md bg-rose-700 text-white text-[11px] font-semibold hover:bg-rose-800 shrink-0"
            >
              {hi ? 'डुप्लीकेट दिखाएं' : 'Review Duplicates'}
            </button>
          </div>
        )}

        {/* Search + Export / Print Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                hi
                  ? 'ऑर्डर/बुकिंग #, ग्राहक, फोन या UTR खोजें...'
                  : 'Search order/booking #, customer, phone or UTR...'
              }
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-stone-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-900/20"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-[11px] font-semibold text-stone-800"
            >
              <Download className="w-3.5 h-3.5" />
              {hi ? 'CSV डाउनलोड' : 'Export CSV'}
            </button>
            <button
              type="button"
              onClick={handlePrintSummary}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-[11px] font-semibold text-stone-800"
            >
              <Printer className="w-3.5 h-3.5" />
              {hi ? 'प्रिंट रिपोर्ट' : 'Print Summary'}
            </button>
          </div>
        </div>

        {/* Status & Source Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['pending', hi ? `लंबित (${counts.pending})` : `Pending (${counts.pending})`],
                ['verified', hi ? `वेरीफाइड (${counts.verified})` : `Verified (${counts.verified})`],
                ['rejected', hi ? `रिजेक्टेड (${counts.rejected})` : `Rejected (${counts.rejected})`],
                ['duplicates', hi ? `डुप्लीकेट (${counts.duplicates})` : `Duplicates (${counts.duplicates})`],
                ['all', hi ? `सभी (${counts.total})` : `All (${counts.total})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setStatusFilter(id)}
                className={`px-2.5 py-1 rounded-md font-semibold border transition-colors ${
                  statusFilter === id
                    ? id === 'duplicates'
                      ? 'bg-rose-700 text-white border-rose-700'
                      : 'bg-stone-900 text-white border-stone-900'
                    : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-[10px]">
            {(
              [
                ['all', hi ? 'सभी' : 'All'],
                ['order', hi ? 'ऑर्डर' : 'Orders'],
                ['service', hi ? 'सर्विस' : 'Services'],
                ['bank', hi ? 'बैंक' : 'Bank'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSourceFilter(id)}
                className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                  sourceFilter === id ? 'bg-emerald-900 text-white' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Unified Items List */}
        {visibleItems.length === 0 ? (
          <p className="text-xs text-stone-500 py-5 text-center bg-stone-50 rounded-lg border border-dashed border-stone-200">
            {hi
              ? 'इस फ़िल्टर में कोई UPI या बैंक ट्रांसफर पेमेंट नहीं मिला।'
              : 'No matching UPI or bank transfer payments in this filter.'}
          </p>
        ) : (
          <div className="space-y-2">
            {visibleItems.slice(0, 25).map((item) => {
              const isBusy = busyKey === item.key;
              const canAct = item.source === 'order' ? true : canManageServices && Boolean(onUpdateBooking);
              const reminderMsg = buildPaymentReminderWhatsAppText({ item, storeName, lang });
              const reminderUrl = item.customerPhone
                ? buildWhatsAppLink(item.customerPhone, reminderMsg)
                : '';

              return (
                <div
                  key={item.key}
                  className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs transition-colors ${
                    item.isDuplicateRef
                      ? 'border-rose-300 bg-rose-50/40'
                      : 'border-stone-200 bg-stone-50/50'
                  }`}
                >
                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                          item.source === 'order'
                            ? 'bg-stone-900 text-white'
                            : 'bg-indigo-700 text-white'
                        }`}
                      >
                        {item.source === 'order' ? (hi ? 'ऑर्डर' : 'ORDER') : hi ? 'सर्विस' : 'SERVICE'}
                      </span>
                      <span className="font-mono font-bold text-stone-900">{item.refLabel}</span>
                      <span className="font-semibold text-stone-800 truncate">{item.title}</span>
                      <span className="font-mono font-bold text-emerald-900 tabular-nums">
                        {formatINR(item.totalAmount)}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          item.state === 'verified'
                            ? 'bg-emerald-100 text-emerald-900'
                            : item.state === 'rejected'
                              ? 'bg-rose-100 text-rose-900'
                              : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {item.state === 'verified'
                          ? hi
                            ? 'वेरीफाइड'
                            : 'Verified'
                          : item.state === 'rejected'
                            ? hi
                              ? 'रिजेक्टेड'
                              : 'Rejected'
                            : hi
                              ? 'लंबित'
                              : 'Pending Check'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap text-[11px] text-stone-600">
                      <span className="font-medium text-stone-800">{item.customerName}</span>
                      {item.customerPhone && <span>({item.customerPhone})</span>}
                      <span>·</span>
                      <span>{item.methodLabel}</span>
                      {item.bankLabel && (
                        <>
                          <span>·</span>
                          <span>{item.bankLabel}</span>
                        </>
                      )}
                      {item.utr ? (
                        <button
                          type="button"
                          onClick={() => void handleCopyUtr(item.utr)}
                          className={`inline-flex items-center gap-1 font-mono font-semibold px-1.5 py-0.5 rounded border ${
                            item.isDuplicateRef
                              ? 'bg-rose-100 border-rose-300 text-rose-950'
                              : 'bg-white border-stone-300 text-stone-900 hover:bg-stone-100'
                          }`}
                        >
                          {item.kind === 'bank' ? 'Ref' : 'UTR'}: {item.utr}
                          <Copy className="w-3 h-3" />
                          {copiedUtr === item.utr ? (hi ? 'कॉपी' : 'Copied') : ''}
                        </button>
                      ) : (
                        <span className="text-amber-800 inline-flex items-center gap-1 font-medium">
                          <AlertTriangle className="w-3 h-3" />
                          {hi ? 'UTR दर्ज नहीं' : 'No UTR recorded'}
                        </span>
                      )}
                    </div>

                    {item.isDuplicateRef && (
                      <p className="text-[10px] font-bold text-rose-800 inline-flex items-center gap-1">
                        <ShieldAlert className="w-3 h-3 shrink-0" />
                        {hi ? 'डुप्लीकेट UTR — इनके साथ मेल खाता है: ' : 'Duplicate UTR — also on: '}
                        {item.duplicateWith.join(', ')}
                      </p>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setReceiptItem(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-[11px] font-semibold"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      {hi ? 'रसीद' : 'Receipt'}
                    </button>

                    {reminderUrl && item.state !== 'verified' && (
                      <a
                        href={reminderUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-[11px] font-semibold"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        {hi ? 'रिमाइंडर' : 'Remind'}
                      </a>
                    )}

                    {canAct && item.state !== 'verified' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleVerifyRequest(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-900 hover:bg-emerald-950 text-white text-[11px] font-semibold disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {hi ? 'वेरीफाई करें' : 'Verify & Mark Paid'}
                      </button>
                    )}
                    {canAct && item.state !== 'rejected' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleReject(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-800 text-[11px] font-semibold disabled:opacity-50"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        {hi ? 'रिजेक्ट' : 'Reject'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {visibleItems.length > 25 && (
              <p className="text-[11px] text-center text-stone-500 pt-1">
                {hi
                  ? `${visibleItems.length} में से 25 रिकॉर्ड दिख रहे हैं — सभी देखने के लिए CSV एक्सपोर्ट करें या सर्च करें।`
                  : `Showing 25 of ${visibleItems.length} records — search or export CSV for the full list.`}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Receipt Modal */}
      <PaymentReceiptModal
        open={Boolean(receiptItem)}
        item={receiptItem}
        storeName={storeName}
        lang={lang}
        onClose={() => setReceiptItem(null)}
        onVerifyNow={
          receiptItem &&
          receiptItem.state !== 'verified' &&
          (receiptItem.source === 'order' || (canManageServices && Boolean(onUpdateBooking)))
            ? async (it) => {
                if (it.isDuplicateRef) {
                  setDupAckChecked(false);
                  setDupConfirmItem(it);
                } else {
                  await executeVerify(it);
                }
              }
            : undefined
        }
      />

      {/* Guided Duplicate UTR Confirmation Modal */}
      {dupConfirmItem &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={hi ? 'डुप्लीकेट UTR जांच पुष्टि' : 'Duplicate UTR Safety Check'}
            onClick={() => setDupConfirmItem(null)}
            className="fixed inset-0 z-[90] bg-stone-950/75 backdrop-blur-xs flex items-center justify-center p-3"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white rounded-2xl border border-rose-300 shadow-2xl overflow-hidden"
            >
              <div className="bg-rose-900 text-white px-4 py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-rose-200 shrink-0" />
                  <h3 className="text-sm font-bold">
                    {hi ? 'डुप्लीकेट UTR सुरक्षा जांच' : 'Duplicate UTR Warning'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDupConfirmItem(null)}
                  className="p-1 rounded-lg hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3 text-xs text-stone-800">
                <p>
                  {hi
                    ? `UTR नंबर ${dupConfirmItem.utr} पहले से ही इन रिकॉर्ड्स में इस्तेमाल हुआ है:`
                    : `Reference ${dupConfirmItem.utr} is already used on:`}
                </p>
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 font-mono font-semibold text-rose-900">
                  {dupConfirmItem.duplicateWith.join(', ')}
                </div>
                <label className="flex items-start gap-2 cursor-pointer bg-stone-50 border border-stone-200 rounded-lg p-2.5">
                  <input
                    type="checkbox"
                    checked={dupAckChecked}
                    onChange={(e) => setDupAckChecked(e.target.checked)}
                    className="mt-0.5 accent-rose-700"
                  />
                  <span>
                    {hi
                      ? `मैंने बैंक स्टेटमेंट में दो अलग-अलग भुगतान (${formatINR(dupConfirmItem.totalAmount)}) चेक कर लिए हैं।`
                      : `I have personally verified two separate payments in the bank statement for ${formatINR(dupConfirmItem.totalAmount)}.`}
                  </span>
                </label>
              </div>
              <div className="px-4 py-3 bg-stone-50 border-t border-stone-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDupConfirmItem(null)}
                  className="px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-stone-700 hover:bg-stone-100"
                >
                  {hi ? 'रद्द करें' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={!dupAckChecked}
                  onClick={() => {
                    const target = dupConfirmItem;
                    setDupConfirmItem(null);
                    void executeVerify(target);
                  }}
                  className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold disabled:opacity-40"
                >
                  {hi ? 'फिर भी वेरीफाई करें' : 'Approve Anyway'}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
