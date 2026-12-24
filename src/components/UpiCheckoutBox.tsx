import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Maximize2,
  QrCode,
  ShieldCheck,
  Smartphone,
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
import { UpiQrPaymentModal } from './UpiQrPaymentModal';

interface UpiCheckoutBoxProps {
  config: UpiPaymentConfig;
  storeName: string;
  amount: number;
  lang: 'en' | 'hi';
  contextLabel?: string;
  utrNumber: string;
  onChangeUtrNumber: (val: string) => void;
  paymentConfirmed: boolean;
  onChangePaymentConfirmed: (checked: boolean) => void;
  qrModalOpen?: boolean;
  onQrModalOpenChange?: (open: boolean) => void;
  onVerified?: () => void;
}

export function UpiCheckoutBox({
  config,
  storeName,
  amount,
  lang,
  contextLabel,
  utrNumber,
  onChangeUtrNumber,
  paymentConfirmed,
  onChangePaymentConfirmed,
  qrModalOpen,
  onQrModalOpenChange,
  onVerified,
}: UpiCheckoutBoxProps) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [internalModalOpen, setInternalModalOpen] = useState(false);

  const isModalControlled = typeof qrModalOpen === 'boolean';
  const modalOpen = isModalControlled ? qrModalOpen : internalModalOpen;
  const setModalOpen = (next: boolean) => {
    if (!isModalControlled) setInternalModalOpen(next);
    onQrModalOpenChange?.(next);
  };

  const hasValidUpiId = isValidUpiId(config.upiId);
  const upiUri = useMemo(() => {
    if (!hasValidUpiId) return '';
    return buildUpiPayUri({
      upiId: config.upiId,
      payeeName: config.payeeName || storeName || 'Store',
      amount,
      note: (contextLabel || `Order Payment ${storeName || ''}`).trim(),
    });
  }, [hasValidUpiId, config.upiId, config.payeeName, storeName, amount, contextLabel]);

  useEffect(() => {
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
      width: 240,
      margin: 1,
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
  }, [config.qrMode, config.qrImageUrl, upiUri]);

  const qrSrc =
    config.qrMode === 'custom_image' && isSafeQrImageUrl(config.qrImageUrl)
      ? config.qrImageUrl
      : qrDataUrl;

  const utrOk = isValidUtrNumber(utrNumber);
  const gateReady = !config.requireUtrConfirmation || (utrOk && paymentConfirmed);

  const handleCopy = async () => {
    if (!config.upiId.trim()) return;
    try {
      await navigator.clipboard.writeText(config.upiId.trim());
      setCopiedUpi(true);
      window.setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      // Ignore clipboard failure silently
    }
  };

  return (
    <div className="mt-2.5 border-2 border-emerald-800/30 bg-emerald-50/40 rounded-xl p-3.5 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-emerald-900 shrink-0" />
          <p className="font-bold text-emerald-950">
            {lang === 'hi'
              ? 'UPI QR कोड स्कैन करके पेमेंट करें'
              : 'Scan UPI QR Code to Pay'}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-mono font-bold text-emerald-950 bg-white border border-emerald-200 px-2 py-0.5 rounded-md tabular-nums">
            {formatINR(amount)}
          </span>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-900 hover:bg-emerald-950 text-white text-[11px] font-semibold transition-colors"
          >
            <Maximize2 className="w-3 h-3" />
            {lang === 'hi' ? 'बड़ा QR खोलें' : 'Open QR Popup'}
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-3.5">
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          title={lang === 'hi' ? 'बड़ा QR कोड पॉपअप खोलें' : 'Tap to open full QR payment modal'}
          className="bg-white border border-stone-200 hover:border-emerald-700 rounded-xl p-2.5 shrink-0 shadow-xs flex flex-col items-center transition-colors group"
        >
          {qrSrc ? (
            <img
              src={qrSrc}
              alt="UPI Payment QR Code"
              className="w-36 h-36 object-contain rounded group-hover:scale-[1.02] transition-transform"
            />
          ) : (
            <div className="w-36 h-36 flex items-center justify-center text-stone-400 text-[10px] text-center p-2">
              {lang === 'hi' ? 'QR लोड हो रहा है...' : 'Generating QR...'}
            </div>
          )}
          <span className="text-[10px] font-semibold text-emerald-900 mt-1 inline-flex items-center gap-1">
            <Maximize2 className="w-2.5 h-2.5" />
            {lang === 'hi' ? 'टैप करें · PhonePe / GPay' : 'Tap to enlarge & verify'}
          </span>
        </button>

        <div className="flex-1 w-full space-y-2.5">
          {(config.payeeName || storeName) && (
            <p className="text-[11px] text-stone-600">
              {lang === 'hi' ? 'पेई नाम:' : 'Payee:'}{' '}
              <strong className="text-stone-900">{config.payeeName || storeName}</strong>
            </p>
          )}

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
                onClick={() => void handleCopy()}
                className="px-2.5 py-1 rounded-md border border-stone-300 bg-stone-50 hover:bg-stone-100 text-[11px] font-semibold text-stone-800 inline-flex items-center gap-1 shrink-0"
              >
                <Copy className="w-3 h-3" />
                {copiedUpi
                  ? lang === 'hi'
                    ? 'कॉपी हुआ'
                    : 'Copied'
                  : lang === 'hi'
                    ? 'कॉपी'
                    : 'Copy'}
              </button>
            </div>
          )}

          {upiUri && (
            <a
              href={upiUri}
              className="w-full py-2 px-3 rounded-lg bg-emerald-900 hover:bg-emerald-950 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Smartphone className="w-3.5 h-3.5" />
              {lang === 'hi'
                ? `UPI ऐप से ${formatINR(amount)} पे करें`
                : `Pay ${formatINR(amount)} via UPI App`}
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>
          )}

          {config.instructions && (
            <p className="text-[11px] text-stone-600 leading-relaxed">
              {config.instructions}
            </p>
          )}
        </div>
      </div>

      {config.requireUtrConfirmation && (
        <div className="pt-2.5 border-t border-emerald-200/80 space-y-2.5">
          <div>
            <label className="block text-[11px] font-bold text-stone-800 mb-1">
              {lang === 'hi'
                ? '12 अंकों का UPI UTR / Ref नंबर दर्ज करें *'
                : 'Enter 12-digit UPI UTR / Transaction Ref No. *'}
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={12}
              value={utrNumber}
              onChange={(e) => onChangeUtrNumber(cleanUtrInput(e.target.value))}
              placeholder="e.g. 435612345678"
              className={`w-full px-3 py-2 font-mono text-sm tracking-wider bg-white border rounded-lg focus:outline-none focus:ring-2 ${
                utrNumber.length > 0 && !utrOk
                  ? 'border-amber-400 focus:ring-amber-200'
                  : utrOk
                    ? 'border-emerald-600 focus:ring-emerald-200'
                    : 'border-stone-300 focus:ring-emerald-900/20'
              }`}
            />
            {utrNumber.length > 0 && !utrOk && (
              <p className="text-[10px] text-amber-800 mt-0.5">
                {lang === 'hi'
                  ? `12 अंक पूरे डालें (${utrNumber.length}/12)`
                  : `Enter all 12 digits (${utrNumber.length}/12)`}
              </p>
            )}
          </div>

          <label className="flex items-start gap-2 cursor-pointer select-none bg-white border border-stone-200 rounded-lg p-2.5">
            <input
              type="checkbox"
              checked={paymentConfirmed}
              onChange={(e) => onChangePaymentConfirmed(e.target.checked)}
              className="mt-0.5"
            />
            <span className="text-[11px] text-stone-800 leading-snug">
              {lang === 'hi'
                ? `मैंने ऊपर दिए गए QR / UPI ID पर ${formatINR(amount)} का पेमेंट पूरा कर दिया है और सही UTR नंबर दर्ज किया है।`
                : `I have completed the ${formatINR(amount)} payment via the QR / UPI ID above and entered the correct UTR reference number.`}
            </span>
          </label>
        </div>
      )}

      <div
        className={`flex items-center justify-between gap-2 text-[11px] font-medium px-2.5 py-1.5 rounded-lg border ${
          gateReady
            ? 'bg-emerald-100/70 border-emerald-300 text-emerald-950'
            : 'bg-amber-50 border-amber-200 text-amber-900'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {gateReady ? (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-800" />
          ) : (
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-amber-700" />
          )}
          <span>
            {gateReady
              ? config.autoAcceptOnPayment
                ? lang === 'hi'
                  ? 'पेमेंट विवरण तैयार — सबमिट करते ही ऑटोमैटिक स्वीकार हो जाएगा।'
                  : 'Verified ready — will auto-confirm upon submission (subject to bank check).'
                : lang === 'hi'
                  ? 'पेमेंट विवरण तैयार — अब आप सबमिट कर सकते हैं।'
                  : 'Verified ready — you can now submit.'
              : lang === 'hi'
                ? 'QR पॉपअप खोलकर पेमेंट करें, 12 अंकों का UTR डालें और पुष्टि करें।'
                : 'Open the QR popup, pay, enter your 12-digit UTR, and confirm.'}
          </span>
        </div>
        {!gateReady && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="text-[11px] font-bold text-amber-950 underline shrink-0"
          >
            {lang === 'hi' ? 'वेरीफाई करें' : 'Verify'}
          </button>
        )}
      </div>

      <UpiQrPaymentModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        config={config}
        storeName={storeName}
        amount={amount}
        lang={lang}
        contextLabel={contextLabel}
        utrNumber={utrNumber}
        onChangeUtrNumber={onChangeUtrNumber}
        paymentConfirmed={paymentConfirmed}
        onChangePaymentConfirmed={onChangePaymentConfirmed}
        onVerified={onVerified}
      />
    </div>
  );
}
