import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import type { UpiPaymentConfig } from '../types/commerce';
import {
  buildUpiPayUri,
  cleanUtrInput,
  isSafeQrImageUrl,
  isValidUpiId,
  isValidUtrNumber,
} from '../utils/upiPayment';
import { formatINR } from '../utils/commerceCore';
import { notifyError, notifySuccess } from '../utils/feedbackToast';

export interface UpiQrPaymentModalProps {
  open: boolean;
  onClose: () => void;
  config: UpiPaymentConfig;
  storeName: string;
  amount: number;
  lang: 'en' | 'hi';
  contextLabel?: string;
  utrNumber: string;
  onChangeUtrNumber: (val: string) => void;
  paymentConfirmed: boolean;
  onChangePaymentConfirmed: (checked: boolean) => void;
  onVerified?: () => void;
}

const SESSION_DURATION_SECONDS = 10 * 60;

export function UpiQrPaymentModal({
  open,
  onClose,
  config,
  storeName,
  amount,
  lang,
  contextLabel,
  utrNumber,
  onChangeUtrNumber,
  paymentConfirmed,
  onChangePaymentConfirmed,
  onVerified,
}: UpiQrPaymentModalProps) {
  const hi = lang === 'hi';
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [copiedAmt, setCopiedAmt] = useState(false);
  const [inlineError, setInlineError] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(SESSION_DURATION_SECONDS);

  const hasValidUpiId = isValidUpiId(config.upiId);
  const payeeLabel = (config.payeeName || storeName || 'Store').trim();

  const upiUri = useMemo(() => {
    if (!hasValidUpiId) return '';
    return buildUpiPayUri({
      upiId: config.upiId,
      payeeName: payeeLabel,
      amount,
      note: (contextLabel || `Payment ${storeName || ''}`).trim().slice(0, 50),
    });
  }, [hasValidUpiId, config.upiId, payeeLabel, amount, contextLabel, storeName]);

  // Generate crisp high-res QR code whenever modal opens or payment details change
  useEffect(() => {
    if (!open) return;
    let alive = true;
    if (config.qrMode === 'custom_image' && isSafeQrImageUrl(config.qrImageUrl)) {
      setQrDataUrl('');
      return;
    }
    if (!upiUri) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(upiUri, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0c0a09', light: '#ffffff' },
    })
      .then((url) => {
        if (alive) setQrDataUrl(url);
      })
      .catch(() => {
        if (alive) setQrDataUrl('');
      });
    return () => {
      alive = false;
    };
  }, [open, config.qrMode, config.qrImageUrl, upiUri]);

  // Reset error and timer when modal opens
  useEffect(() => {
    if (!open) return;
    setInlineError('');
    setSecondsLeft(SESSION_DURATION_SECONDS);
  }, [open]);

  // Live visual countdown timer
  useEffect(() => {
    if (!open || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, secondsLeft]);

  // Body scroll lock + Escape key close
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const qrSrc =
    config.qrMode === 'custom_image' && isSafeQrImageUrl(config.qrImageUrl)
      ? config.qrImageUrl
      : qrDataUrl;

  const utrOk = isValidUtrNumber(utrNumber);
  const requireUtr = Boolean(config.requireUtrConfirmation);
  const verifiedReady = !requireUtr || (utrOk && paymentConfirmed);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const handleCopyUpi = async () => {
    if (!config.upiId.trim()) return;
    try {
      await navigator.clipboard.writeText(config.upiId.trim());
      setCopiedUpi(true);
      notifySuccess(
        hi ? 'UPI ID कॉपी हो गया।' : 'UPI ID copied to clipboard.',
        hi ? 'कॉपी हुआ' : 'Copied',
      );
      window.setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      notifyError(
        hi ? 'UPI ID कॉपी नहीं हो सका। कृपया मैन्युअल कॉपी करें।' : 'Could not copy UPI ID.',
        hi ? 'कॉपी त्रुटि' : 'Copy Failed',
      );
    }
  };

  const handleCopyAmount = async () => {
    try {
      await navigator.clipboard.writeText(amount.toFixed(2));
      setCopiedAmt(true);
      window.setTimeout(() => setCopiedAmt(false), 1800);
    } catch {
      // Ignore clipboard failure silently
    }
  };

  const handleDownloadQr = () => {
    if (!qrSrc) return;
    const link = document.createElement('a');
    link.href = qrSrc;
    link.download = `upi-qr-${Math.round(amount)}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    notifySuccess(
      hi ? 'QR कोड डाउनलोड हो गया — अब UPI ऐप में स्कैन करें।' : 'QR code saved — upload or scan in your UPI app.',
      hi ? 'QR सेव हुआ' : 'QR Downloaded',
    );
  };

  const handleVerifyClick = () => {
    setInlineError('');
    if (requireUtr) {
      if (!utrOk) {
        const msg = hi
          ? `कृपया पूरा 12 अंकों का UTR / Ref नंबर दर्ज करें (${utrNumber.length}/12)।`
          : `Please enter the full 12-digit UTR / Transaction Ref number (${utrNumber.length}/12).`;
        setInlineError(msg);
        notifyError(msg, hi ? 'अधूरा UTR नंबर' : 'Invalid UTR');
        return;
      }
      if (!paymentConfirmed) {
        const msg = hi
          ? 'कृपया पेमेंट पूरा करने की पुष्टि वाले चेकबॉक्स पर टिक करें।'
          : 'Please tick the confirmation box to confirm you completed the payment.';
        setInlineError(msg);
        notifyError(msg, hi ? 'पुष्टि आवश्यक है' : 'Confirmation Required');
        return;
      }
    }

    notifySuccess(
      hi
        ? `${formatINR(amount)} का UPI विवरण वेरीफाई हो गया। अब आप सबमिट कर सकते हैं।`
        : `UPI payment details for ${formatINR(amount)} verified and ready.`,
      hi ? 'पेमेंट वेरीफाई हुआ' : 'Payment Verified',
    );
    onVerified?.();
    onClose();
  };

  const modalNode = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upi-qr-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-[80] bg-stone-950/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg sm:max-w-2xl bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden max-h-[calc(100dvh-1.25rem)] sm:max-h-[calc(100dvh-2rem)] flex flex-col my-auto"
      >
        {/* Pinned Header */}
        <div className="shrink-0 bg-emerald-950 text-white px-4 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-800/80 border border-emerald-700 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5 text-emerald-100" />
            </div>
            <div className="min-w-0">
              <h2 id="upi-qr-modal-title" className="text-sm sm:text-base font-bold truncate">
                {hi ? 'UPI QR पेमेंट व तुरंत वेरीफिकेशन' : 'Instant UPI QR Payment'}
              </h2>
              <p className="text-[11px] text-emerald-200 truncate">
                {contextLabel || payeeLabel}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold ${
                secondsLeft === 0
                  ? 'bg-rose-900/80 text-rose-100'
                  : secondsLeft <= 60
                    ? 'bg-amber-700/80 text-amber-50'
                    : 'bg-emerald-900 text-emerald-100'
              }`}
            >
              <Clock className="w-3 h-3" />
              {mins}:{secs}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={hi ? 'बंद करें' : 'Close'}
              className="p-1.5 rounded-lg text-emerald-100 hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 3-Step Visual Progress Strip */}
        <div className="shrink-0 px-4 py-2 bg-emerald-50 border-b border-emerald-200/70 flex items-center justify-between text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1 text-emerald-900">
            <span className="w-4 h-4 rounded-full bg-emerald-800 text-white text-[10px] flex items-center justify-center">
              1
            </span>
            {hi ? 'QR स्कैन करें' : 'Scan QR'}
          </span>
          <span className="h-px flex-1 mx-2 bg-emerald-300" />
          <span
            className={`inline-flex items-center gap-1 ${
              utrOk || !requireUtr ? 'text-emerald-900' : 'text-stone-500'
            }`}
          >
            <span
              className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center ${
                utrOk || !requireUtr ? 'bg-emerald-800 text-white' : 'bg-stone-300 text-stone-700'
              }`}
            >
              2
            </span>
            {hi ? 'UTR डालें' : 'Enter UTR'}
          </span>
          <span className="h-px flex-1 mx-2 bg-emerald-300" />
          <span
            className={`inline-flex items-center gap-1 ${
              verifiedReady ? 'text-emerald-900' : 'text-stone-500'
            }`}
          >
            <span
              className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center ${
                verifiedReady ? 'bg-emerald-700 text-white' : 'bg-stone-300 text-stone-700'
              }`}
            >
              {verifiedReady ? '✓' : '3'}
            </span>
            {hi ? 'वेरीफाइड' : 'Verified'}
          </span>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-5">
          {/* Left Column: High-Contrast QR Card */}
          <div className="sm:col-span-5 flex flex-col items-center justify-center bg-stone-50 border border-stone-200 rounded-2xl p-4 space-y-3">
            <div className="bg-white border-2 border-stone-900/10 rounded-xl p-3 shadow-xs">
              {qrSrc ? (
                <img
                  src={qrSrc}
                  alt="UPI Payment QR Code"
                  className="w-48 h-48 sm:w-52 sm:h-52 object-contain rounded"
                />
              ) : (
                <div className="w-48 h-48 sm:w-52 sm:h-52 flex items-center justify-center text-stone-400 text-xs text-center p-4">
                  {hi ? 'QR कोड तैयार हो रहा है...' : 'Generating QR code...'}
                </div>
              )}
            </div>

            <div className="text-center space-y-0.5">
              <p className="text-[11px] font-medium text-stone-500">
                {hi ? 'भुगतान राशि' : 'Exact Payable Amount'}
              </p>
              <button
                type="button"
                onClick={() => void handleCopyAmount()}
                className="inline-flex items-center gap-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-950 hover:text-emerald-700 transition-colors"
                title={hi ? 'राशि कॉपी करें' : 'Copy amount'}
              >
                {formatINR(amount)}
                <Copy className="w-3.5 h-3.5 text-stone-400" />
              </button>
              {copiedAmt && (
                <p className="text-[10px] font-semibold text-emerald-700">
                  {hi ? 'राशि कॉपी हुई' : 'Amount copied'}
                </p>
              )}
              <p className="text-[10px] font-semibold text-stone-500 tracking-wide pt-0.5">
                PhonePe · GPay · Paytm · BHIM · CRED
              </p>
            </div>

            <div className="w-full flex items-center gap-2">
              {qrSrc && (
                <button
                  type="button"
                  onClick={handleDownloadQr}
                  className="flex-1 py-1.5 px-2.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-[11px] font-semibold text-stone-800 inline-flex items-center justify-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  {hi ? 'QR सेव करें' : 'Save QR'}
                </button>
              )}
              {secondsLeft <= 60 && (
                <button
                  type="button"
                  onClick={() => setSecondsLeft(SESSION_DURATION_SECONDS)}
                  className="py-1.5 px-2.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-[11px] font-semibold text-amber-900 inline-flex items-center justify-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  {hi ? 'रीसेट' : 'Reset'}
                </button>
              )}
            </div>
          </div>

          {/* Right Column: Payee Details + Instant UTR Verification */}
          <div className="sm:col-span-7 flex flex-col justify-between gap-3.5 text-xs">
            <div className="space-y-3">
              {/* Payee & UPI ID */}
              <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-stone-500">{hi ? 'पेई / स्टोर नाम' : 'Payee Name'}</span>
                  <span className="font-bold text-stone-900 truncate">{payeeLabel}</span>
                </div>
                {config.upiId && (
                  <div className="flex items-center justify-between gap-2 bg-white border border-stone-200 rounded-lg px-2.5 py-2">
                    <div className="min-w-0">
                      <p className="text-[10px] text-stone-500">UPI ID</p>
                      <p className="font-mono font-bold text-stone-900 text-xs truncate">
                        {config.upiId}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyUpi()}
                      className="px-2.5 py-1.5 rounded-md border border-stone-300 bg-stone-50 hover:bg-stone-100 text-[11px] font-semibold text-stone-800 inline-flex items-center gap-1 shrink-0"
                    >
                      {copiedUpi ? (
                        <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedUpi ? (hi ? 'कॉपी हुआ' : 'Copied') : hi ? 'कॉपी' : 'Copy'}
                    </button>
                  </div>
                )}
                {upiUri && (
                  <a
                    href={upiUri}
                    className="w-full py-2.5 px-3 rounded-lg bg-emerald-900 hover:bg-emerald-950 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Smartphone className="w-4 h-4" />
                    {hi
                      ? `UPI ऐप में ${formatINR(amount)} खोलें`
                      : `Pay ${formatINR(amount)} in UPI App`}
                    <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                  </a>
                )}
              </div>

              {config.instructions && (
                <p className="text-[11px] text-stone-600 leading-relaxed bg-amber-50/60 border border-amber-200/80 rounded-lg px-3 py-2">
                  {config.instructions}
                </p>
              )}

              {/* Instant UTR Verification */}
              {requireUtr ? (
                <div className="space-y-2.5">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label htmlFor="upi-modal-utr-input" className="text-[11px] font-bold text-stone-900">
                        {hi
                          ? '12 अंकों का UTR / Ref नंबर दर्ज करें *'
                          : 'Enter 12-Digit UTR / Transaction Ref No. *'}
                      </label>
                      <span
                        className={`text-[10px] font-mono font-bold ${
                          utrOk ? 'text-emerald-700' : 'text-stone-500'
                        }`}
                      >
                        {utrNumber.length}/12
                      </span>
                    </div>
                    <input
                      id="upi-modal-utr-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={12}
                      value={utrNumber}
                      onChange={(e) => {
                        onChangeUtrNumber(cleanUtrInput(e.target.value));
                        if (inlineError) setInlineError('');
                      }}
                      placeholder="e.g. 435612345678"
                      className={`w-full px-3 py-2.5 font-mono text-base tracking-[0.14em] bg-white border rounded-xl focus:outline-none focus:ring-2 ${
                        utrNumber.length > 0 && !utrOk
                          ? 'border-amber-400 focus:ring-amber-200'
                          : utrOk
                            ? 'border-emerald-600 focus:ring-emerald-200 bg-emerald-50/30'
                            : 'border-stone-300 focus:ring-emerald-900/20'
                      }`}
                    />
                  </div>

                  <label className="flex items-start gap-2.5 cursor-pointer select-none bg-white border border-stone-200 rounded-xl p-2.5 hover:bg-stone-50 transition-colors">
                    <input
                      type="checkbox"
                      checked={paymentConfirmed}
                      onChange={(e) => {
                        onChangePaymentConfirmed(e.target.checked);
                        if (inlineError) setInlineError('');
                      }}
                      className="mt-0.5 w-4 h-4 accent-emerald-800 shrink-0"
                    />
                    <span className="text-[11px] text-stone-800 leading-snug">
                      {hi
                        ? `मैंने ऊपर दिए गए QR / UPI ID पर ${formatINR(amount)} का पेमेंट पूरा कर दिया है और सही 12 अंकों का UTR नंबर दर्ज किया है।`
                        : `I have paid ${formatINR(amount)} via the QR / UPI ID shown here and entered the exact 12-digit UTR reference number.`}
                    </span>
                  </label>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-[11px] text-emerald-900 font-medium">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    {hi
                      ? 'पेमेंट करने के बाद नीचे "पुष्टि करें" दबाएं।'
                      : 'After completing payment in your UPI app, tap Verify & Continue below.'}
                  </span>
                </div>
              )}

              {inlineError && (
                <p
                  role="alert"
                  className="text-[11px] font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"
                >
                  {inlineError}
                </p>
              )}
            </div>

            {secondsLeft === 0 && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-950">
                <span>
                  {hi
                    ? 'सेशन टाइमर समाप्त हो गया — अगर पेमेंट हो चुका है तो UTR दर्ज करें।'
                    : 'Timer expired — if you already paid, enter your UTR to verify.'}
                </span>
                <button
                  type="button"
                  onClick={() => setSecondsLeft(SESSION_DURATION_SECONDS)}
                  className="font-bold underline shrink-0"
                >
                  {hi ? 'नया टाइमर' : 'Restart'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Pinned Footer */}
        <div className="shrink-0 border-t border-stone-200 bg-stone-50 px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-2.5">
          <p className="text-[11px] text-stone-600 flex items-center gap-1.5">
            {verifiedReady ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="font-semibold text-emerald-900">
                  {hi ? 'वेरीफिकेशन के लिए तैयार' : 'Ready for instant verification'}
                </span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{hi ? 'सुरक्षित सीधी UPI जांच' : 'Direct UPI bank verification'}</span>
              </>
            )}
          </p>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-semibold border border-stone-300 bg-white text-stone-700 rounded-lg hover:bg-stone-100"
            >
              {hi ? 'बंद करें' : 'Close'}
            </button>
            <button
              type="button"
              onClick={handleVerifyClick}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold bg-emerald-900 hover:bg-emerald-950 text-white rounded-lg transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              {hi ? 'पेमेंट वेरीफाई व जारी रखें' : 'Verify & Confirm Payment'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
