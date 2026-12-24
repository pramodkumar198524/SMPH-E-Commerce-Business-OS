import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Copy,
  MessageCircle,
  Printer,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { buildWhatsAppLink, formatINR } from '../utils/commerceCore';
import { notifySuccess } from '../utils/feedbackToast';
import {
  buildPaymentReceiptWhatsAppText,
  printSinglePaymentReceipt,
  type UnifiedPaymentItem,
} from '../utils/paymentVerification';

interface PaymentReceiptModalProps {
  open: boolean;
  item: UnifiedPaymentItem | null;
  storeName: string;
  whatsappTargetPhone?: string;
  lang: 'en' | 'hi';
  onClose: () => void;
  onVerifyNow?: (item: UnifiedPaymentItem) => Promise<void>;
}

export function PaymentReceiptModal({
  open,
  item,
  storeName,
  whatsappTargetPhone,
  lang,
  onClose,
  onVerifyNow,
}: PaymentReceiptModalProps) {
  const hi = lang === 'hi';
  const [copied, setCopied] = useState(false);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open || !item) return null;

  const isVerified = item.state === 'verified';
  const isRejected = item.state === 'rejected';
  const isPending = item.state === 'pending';

  const targetPhone = (whatsappTargetPhone || item.customerPhone || '').trim();
  const waText = buildPaymentReceiptWhatsAppText({ item, storeName, lang });
  const waUrl = targetPhone ? buildWhatsAppLink(targetPhone, waText) : '';

  const handleCopyRef = async () => {
    if (!item.utr) return;
    try {
      await navigator.clipboard.writeText(item.utr);
      setCopied(true);
      notifySuccess(hi ? 'UTR नंबर कॉपी हुआ।' : 'UTR / Reference copied.', hi ? 'कॉपी हुआ' : 'Copied');
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleVerify = async () => {
    if (!onVerifyNow || verifying) return;
    setVerifying(true);
    try {
      await onVerifyNow(item);
      onClose();
    } finally {
      setVerifying(false);
    }
  };

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-receipt-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[85] bg-stone-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden max-h-[calc(100dvh-1.5rem)] flex flex-col my-auto"
      >
        {/* Pinned Header */}
        <div
          className={`shrink-0 px-4 py-3.5 text-white flex items-center justify-between gap-3 ${
            isVerified
              ? 'bg-emerald-900'
              : isRejected
                ? 'bg-rose-900'
                : 'bg-stone-900'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              {isVerified ? (
                <ShieldCheck className="w-5 h-5 text-emerald-200" />
              ) : isRejected ? (
                <XCircle className="w-5 h-5 text-rose-200" />
              ) : (
                <Clock className="w-5 h-5 text-amber-200" />
              )}
            </div>
            <div className="min-w-0">
              <h2 id="payment-receipt-modal-title" className="text-sm sm:text-base font-bold truncate">
                {hi ? 'पेमेंट रसीद और सत्यापन स्थिति' : 'Payment Receipt'}
              </h2>
              <p className="text-[11px] text-white/80 truncate">
                {storeName} · {item.refLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={hi ? 'बंद करें' : 'Close'}
            className="p-1.5 rounded-lg text-white/80 hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Guided 3-Step Verification Progress Bar */}
        <div className="shrink-0 px-4 py-2.5 bg-stone-50 border-b border-stone-200 flex items-center justify-between text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1 text-emerald-900">
            <span className="w-4 h-4 rounded-full bg-emerald-700 text-white text-[10px] flex items-center justify-center">
              ✓
            </span>
            {hi ? 'भेजा गया' : 'Submitted'}
          </span>
          <span className={`h-0.5 flex-1 mx-2 ${isPending ? 'bg-amber-300' : isRejected ? 'bg-rose-300' : 'bg-emerald-500'}`} />
          <span
            className={`inline-flex items-center gap-1 ${
              isVerified ? 'text-emerald-900' : isRejected ? 'text-rose-800' : 'text-amber-800'
            }`}
          >
            <span
              className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center text-white ${
                isVerified ? 'bg-emerald-700' : isRejected ? 'bg-rose-700' : 'bg-amber-500'
              }`}
            >
              {isVerified ? '✓' : isRejected ? '!' : '2'}
            </span>
            {hi ? 'बैंक जांच' : 'Bank Check'}
          </span>
          <span className={`h-0.5 flex-1 mx-2 ${isVerified ? 'bg-emerald-500' : 'bg-stone-200'}`} />
          <span className={`inline-flex items-center gap-1 ${isVerified ? 'text-emerald-900' : 'text-stone-400'}`}>
            <span
              className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center ${
                isVerified ? 'bg-emerald-800 text-white' : 'bg-stone-200 text-stone-600'
              }`}
            >
              {isVerified ? '✓' : '3'}
            </span>
            {hi ? 'वेरीफाइड' : 'Verified'}
          </span>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto text-xs">
          {/* Status Hero Pill */}
          <div
            className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
              isVerified
                ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                : isRejected
                  ? 'bg-rose-50 border-rose-200 text-rose-950'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <div className="space-y-0.5">
              <p className="inline-flex items-center gap-1.5 font-bold text-xs">
                {isVerified ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                ) : isRejected ? (
                  <XCircle className="w-4 h-4 text-rose-700" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-700" />
                )}
                {isVerified
                  ? hi
                    ? 'पेमेंट वेरीफाइड'
                    : 'Payment Verified'
                  : isRejected
                    ? hi
                      ? 'पेमेंट रिजेक्ट / पुनः जांच'
                      : 'Verification Failed'
                    : hi
                      ? 'बैंक वेरीफिकेशन लंबित'
                      : 'Pending Verification'}
              </p>
              <p className="text-[11px] opacity-80">
                {isVerified
                  ? hi
                    ? 'आपका भुगतान सफलतापूर्वक सत्यापित हो चुका है।'
                    : 'Confirmed and matched in store payment records.'
                  : isRejected
                    ? hi
                      ? 'कृपया सही UTR नंबर के साथ स्टोर से संपर्क करें।'
                      : 'Payment could not be matched yet. Contact store with proof.'
                    : hi
                      ? 'स्टोर टीम आपके UTR नंबर की जांच कर रही है।'
                      : 'Store team is matching your payment reference in the bank.'}
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] opacity-70">{hi ? 'कुल राशि' : 'Total'}</p>
              <p className="text-lg font-bold font-mono tabular-nums">
                {formatINR(item.totalAmount)}
              </p>
            </div>
          </div>

          {item.isDuplicateRef && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-[11px] text-rose-900 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-700 mt-0.5" />
              <div>
                <p className="font-bold">
                  {hi
                    ? `डुप्लीकेट UTR चेतावनी (${item.duplicateCount} रिकॉर्ड)`
                    : `Duplicate UTR Detected (${item.duplicateCount} records)`}
                </p>
                <p className="text-[10px] mt-0.5">
                  {hi ? 'इनके साथ मेल खाता है: ' : 'Also seen on: '}
                  {item.duplicateWith.join(', ')}
                </p>
              </div>
            </div>
          )}

          {/* Receipt Breakdown Rows */}
          <div className="rounded-xl border border-stone-200 divide-y divide-stone-100 bg-white">
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-stone-500">{hi ? 'प्रकार' : 'Type'}</span>
              <span className="font-semibold text-stone-900">
                {item.source === 'order'
                  ? hi
                    ? 'प्रोडक्ट ऑर्डर'
                    : 'Product Order'
                  : hi
                    ? 'सर्विस बुकिंग'
                    : 'Service Booking'}
              </span>
            </div>
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-stone-500">{hi ? 'विवरण' : 'Item / Service'}</span>
              <span className="font-semibold text-stone-900 text-right truncate max-w-[210px]">
                {item.title}
              </span>
            </div>
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-stone-500">{hi ? 'ग्राहक' : 'Customer'}</span>
              <span className="font-medium text-stone-900">
                {item.customerName}
                {item.customerPhone ? ` · ${item.customerPhone}` : ''}
              </span>
            </div>
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-stone-500">{hi ? 'तारीख' : 'Date'}</span>
              <span className="font-medium text-stone-900">{item.dateLabel}</span>
            </div>
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-stone-500">{hi ? 'माध्यम' : 'Payment Method'}</span>
              <span className="font-semibold text-stone-900">{item.methodLabel}</span>
            </div>
            {item.utr && (
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-stone-500">UTR / Ref No.</span>
                <button
                  type="button"
                  onClick={() => void handleCopyRef()}
                  className="inline-flex items-center gap-1 font-mono font-bold text-stone-900 bg-stone-100 hover:bg-stone-200 px-2 py-0.5 rounded"
                >
                  {item.utr}
                  {copied ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                  ) : (
                    <Copy className="w-3 h-3 text-stone-500" />
                  )}
                </button>
              </div>
            )}
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
              <span className="text-stone-500">{hi ? 'जमा / Paid' : 'Amount Paid'}</span>
              <span className="font-mono font-bold text-emerald-900 tabular-nums">
                {formatINR(item.paidAmount)}
              </span>
            </div>
            {item.balanceDue > 0 && (
              <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                <span className="text-stone-500">{hi ? 'बाकी राशि' : 'Balance Due'}</span>
                <span className="font-mono font-bold text-amber-800 tabular-nums">
                  {formatINR(item.balanceDue)}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Pinned Footer */}
        <div className="shrink-0 border-t border-stone-200 bg-stone-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => printSinglePaymentReceipt(item, storeName)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800"
            >
              <Printer className="w-3.5 h-3.5" />
              {hi ? 'प्रिंट' : 'Print'}
            </button>
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                {hi ? 'WhatsApp' : 'WhatsApp'}
              </a>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {onVerifyNow && !isVerified && (
              <button
                type="button"
                disabled={verifying}
                onClick={() => void handleVerify()}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-900 hover:bg-emerald-950 text-white disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {verifying ? '...' : hi ? 'वेरीफाई करें' : 'Verify'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 text-xs font-semibold rounded-lg border border-stone-300 bg-white text-stone-700 hover:bg-stone-100"
            >
              {hi ? 'बंद करें' : 'Close'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
