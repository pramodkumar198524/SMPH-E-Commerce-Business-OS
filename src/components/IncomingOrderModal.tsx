import React, { useEffect, useRef, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Clock,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  ShoppingBag,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import { formatINR } from '../utils/commerceCore';
import { OrderSoundPlaybackState } from '../utils/orderSoundConfig';
import { OrderItem } from '../types/commerce';

export interface IncomingAlertDetails {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone?: string;
  address?: string;
  pincode?: string;
  paymentMethod?: string;
  grandTotal: number;
  channel: string;
  items?: OrderItem[];
  isDemo?: boolean;
}

interface IncomingOrderModalProps {
  alert: IncomingAlertDetails | null;
  playback: OrderSoundPlaybackState;
  autoAcceptEnabled?: boolean;
  autoAcceptSeconds?: number;
  alertDeliveryHint?: string;
  onAccept: (alert: IncomingAlertDetails) => Promise<void>;
  onAutoAccept?: (alert: IncomingAlertDetails) => Promise<void>;
  onReject: (alert: IncomingAlertDetails, reason: string) => Promise<void>;
  onStopSound: () => void;
  onOpenOrders: () => void;
  onDismiss: () => void;
}

const REJECT_REASONS = [
  { id: 'stock', hi: 'स्टॉक उपलब्ध नहीं है', en: 'Out of stock' },
  { id: 'closed', hi: 'दुकान अभी बंद / व्यस्त है', en: 'Store busy / closed' },
  { id: 'area', hi: 'डिलीवरी क्षेत्र बाहर है', en: 'Outside delivery area' },
];

export const IncomingOrderModal: React.FC<IncomingOrderModalProps> = ({
  alert,
  playback,
  autoAcceptEnabled = true,
  autoAcceptSeconds = 60,
  alertDeliveryHint,
  onAccept,
  onAutoAccept,
  onReject,
  onStopSound,
  onOpenOrders,
  onDismiss,
}) => {
  const [englishMode, setEnglishMode] = useState(false);
  const hi = !englishMode;
  const [confirmReject, setConfirmReject] = useState(false);
  const [rejectReason, setRejectReason] = useState(REJECT_REASONS[0].hi);
  const [busyAction, setBusyAction] = useState<'accept' | 'reject' | null>(null);
  const totalAutoSec = Math.max(10, Math.min(300, Math.round(autoAcceptSeconds || 60)));
  const [autoSecLeft, setAutoSecLeft] = useState<number>(totalAutoSec);
  const autoAcceptedRef = useRef(false);
  const busyRef = useRef<'accept' | 'reject' | null>(null);
  const confirmRejectRef = useRef(false);

  busyRef.current = busyAction;
  confirmRejectRef.current = confirmReject;

  useEffect(() => {
    setAutoSecLeft(totalAutoSec);
    setConfirmReject(false);
    setBusyAction(null);
    autoAcceptedRef.current = false;
  }, [alert?.id, totalAutoSec]);

  useEffect(() => {
    if (!alert || !autoAcceptEnabled) return;
    const deadlineMs = Date.now() + totalAutoSec * 1000;
    const timer = window.setInterval(() => {
      if (busyRef.current !== null) return;
      const remaining = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setAutoSecLeft(remaining);
      if (remaining <= 0 && !autoAcceptedRef.current && !confirmRejectRef.current) {
        autoAcceptedRef.current = true;
        window.clearInterval(timer);
        setBusyAction('accept');
        const handler = onAutoAccept || onAccept;
        void Promise.resolve(handler(alert)).finally(() => {
          setBusyAction(null);
        });
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [alert, autoAcceptEnabled, totalAutoSec, onAutoAccept, onAccept]);

  if (!alert) return null;

  const isRinging = playback.isPlaying && !playback.isPreview;
  const progressPct =
    isRinging && playback.totalSeconds > 0
      ? Math.max(0, Math.min(100, (playback.remainingSeconds / playback.totalSeconds) * 100))
      : 0;
  const autoPct =
    totalAutoSec > 0 ? Math.max(0, Math.min(100, (autoSecLeft / totalAutoSec) * 100)) : 0;
  const autoTimerFmt = `${String(Math.floor(autoSecLeft / 60)).padStart(2, '0')}:${String(
    autoSecLeft % 60,
  ).padStart(2, '0')}`;

  const handleAcceptClick = async () => {
    autoAcceptedRef.current = true;
    setBusyAction('accept');
    try {
      await onAccept(alert);
      setConfirmReject(false);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRejectClick = async () => {
    autoAcceptedRef.current = true;
    setBusyAction('reject');
    try {
      await onReject(alert, rejectReason);
      setConfirmReject(false);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-stone-950/85 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="incoming-order-modal-title"
    >
      <div className="w-full max-w-lg rounded-3xl bg-white shadow-2xl overflow-hidden border-4 border-emerald-600 animate-in zoom-in-95 duration-200">
        {/* Top Ringing Banner */}
        <div className="bg-gradient-to-r from-emerald-950 via-emerald-900 to-teal-900 text-white px-5 py-4 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-12 h-12 rounded-2xl bg-amber-400 text-emerald-950 flex items-center justify-center shrink-0 shadow-lg ${
                  isRinging ? 'animate-bounce' : ''
                }`}
              >
                <BellRing className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-400 text-emerald-950">
                    {alert.channel.toUpperCase()}
                  </span>
                  {alert.isDemo && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20 text-white">
                      {hi ? 'टेस्ट अलर्ट' : 'TEST ALERT'}
                    </span>
                  )}
                </div>
                <h2
                  id="incoming-order-modal-title"
                  className="text-lg sm:text-xl font-extrabold leading-tight mt-0.5"
                >
                  {hi ? 'नया ऑर्डर प्राप्त हुआ!' : 'New Order Received!'}
                </h2>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setEnglishMode((v) => !v)}
                className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold text-white"
              >
                {hi ? 'EN' : 'हिं'}
              </button>
              <button
                type="button"
                onClick={() => {
                  autoAcceptedRef.current = true;
                  onDismiss();
                }}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                aria-label={hi ? 'बंद करें' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {isRinging && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-amber-200">
                <span className="truncate">
                  {hi
                    ? `रिंगटोन बज रही है: ${playback.toneName} (${playback.remainingSeconds} सेकंड बाकी)`
                    : `Ringing: ${playback.toneName} (${playback.remainingSeconds}s left)`}
                </span>
                <button
                  type="button"
                  onClick={onStopSound}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shrink-0"
                >
                  <VolumeX className="w-3.5 h-3.5" />
                  {hi ? 'आवाज़ रोकें' : 'Stop Ring'}
                </button>
              </div>
              <div className="w-full h-1.5 bg-white/20 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-300 transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {autoAcceptEnabled && (
            <div className="rounded-xl bg-black/25 px-3 py-2 space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-emerald-100">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-300" />
                  {hi
                    ? 'समय खत्म होने पर ऑटो-स्वीकार होगा'
                    : 'Auto-accepts when timer ends'}
                </span>
                <span className="font-mono text-amber-300 text-xs">{autoTimerFmt}</span>
              </div>
              <div className="w-full h-1.5 bg-white/20 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ease-linear ${
                    autoSecLeft <= 10 ? 'bg-rose-400' : 'bg-emerald-300'
                  }`}
                  style={{ width: `${autoPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Order Details Body */}
        <div className="p-5 space-y-4">
          {alertDeliveryHint && (
            <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-medium text-sky-900">
              <Mail className="w-3.5 h-3.5 shrink-0 text-sky-700" />
              <span>{alertDeliveryHint}</span>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
            <div>
              <p className="text-[11px] font-semibold text-emerald-900">
                {hi ? 'ऑर्डर नंबर' : 'Order Number'}
              </p>
              <p className="text-base font-extrabold font-mono text-stone-900 tabular-nums">
                {alert.orderNumber}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold text-emerald-900">
                {hi ? 'कुल राशि' : 'Grand Total'}
                {alert.paymentMethod ? ` · ${alert.paymentMethod.toUpperCase()}` : ''}
              </p>
              <p className="text-2xl font-extrabold text-emerald-950 tabular-nums">
                {formatINR(alert.grandTotal)}
              </p>
            </div>
          </div>

          <div className="space-y-2 text-xs text-stone-700">
            <div className="flex items-center gap-2 font-bold text-stone-900 text-sm">
              <ShoppingBag className="w-4 h-4 text-emerald-800 shrink-0" />
              <span>{alert.customerName}</span>
            </div>
            {alert.customerPhone && (
              <div className="flex items-center gap-2 font-mono">
                <Phone className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                <a href={`tel:${alert.customerPhone}`} className="underline underline-offset-2">
                  {alert.customerPhone}
                </a>
              </div>
            )}
            {(alert.address || alert.pincode) && (
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-stone-500 shrink-0 mt-0.5" />
                <span>
                  {[alert.address, alert.pincode].filter(Boolean).join(' - ')}
                </span>
              </div>
            )}
          </div>

          {alert.items && alert.items.length > 0 && (
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-1.5 max-h-36 overflow-y-auto">
              <p className="text-[11px] font-bold text-stone-600">
                {hi ? `ऑर्डर आइटम (${alert.items.length})` : `Order Items (${alert.items.length})`}
              </p>
              {alert.items.map((item, idx) => (
                <div
                  key={`${item.productId}_${idx}`}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-stone-800 truncate">
                    {item.qty} × {item.name}
                  </span>
                  <span className="font-mono font-semibold text-stone-900 tabular-nums shrink-0">
                    {formatINR(item.lineTotal)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Inline Reject Confirmation */}
          {confirmReject ? (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 space-y-3">
              <p className="text-xs font-bold text-rose-950">
                {hi ? 'ऑर्डर रद्द करने का कारण चुनें:' : 'Select reason to reject order:'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {REJECT_REASONS.map((r) => {
                  const text = hi ? r.hi : r.en;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRejectReason(text)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                        rejectReason === text
                          ? 'bg-rose-700 border-rose-700 text-white'
                          : 'bg-white border-rose-200 text-rose-900 hover:bg-rose-100'
                      }`}
                    >
                      {text}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleRejectClick()}
                  className="flex-1 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-extrabold disabled:opacity-60"
                >
                  {busyAction === 'reject'
                    ? hi ? 'रद्द हो रहा है...' : 'Rejecting...'
                    : hi ? 'पक्का रद्द करें' : 'Confirm Reject'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReject(false)}
                  className="px-4 py-2.5 rounded-xl bg-white border border-stone-300 text-stone-700 text-xs font-semibold"
                >
                  {hi ? 'वापस' : 'Back'}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => setConfirmReject(true)}
                className="inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl border-2 border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-900 text-sm font-extrabold transition-colors disabled:opacity-60"
              >
                <XCircle className="w-5 h-5" />
                {hi ? 'अस्वीकार करें' : 'Reject'}
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleAcceptClick()}
                className="inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-extrabold shadow-lg shadow-emerald-900/20 transition-colors disabled:opacity-60"
              >
                <CheckCircle2 className="w-5 h-5" />
                {busyAction === 'accept'
                  ? hi ? 'स्वीकार...' : 'Accepting...'
                  : hi ? 'स्वीकार करें' : 'Accept Order'}
              </button>
            </div>
          )}

          <div className="flex items-center justify-between pt-1 text-xs">
            <button
              type="button"
              onClick={onOpenOrders}
              className="inline-flex items-center gap-1 font-semibold text-emerald-900 hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {hi ? 'Orders पेज में पूरा विवरण देखें' : 'Open full order details'}
            </button>
            {!isRinging && (
              <button
                type="button"
                onClick={onDismiss}
                className="font-semibold text-stone-500 hover:text-stone-800"
              >
                {hi ? 'अभी बंद करें' : 'Dismiss'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
