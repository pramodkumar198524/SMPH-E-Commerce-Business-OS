import React, { useState } from 'react';
import {
  AlertTriangle,
  Bike,
  Camera,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  PenLine,
  Phone,
  ShieldCheck,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import type { Order } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';
import { extractPaymentReference } from '../utils/directBankPayment';

interface CustomerOrderTimelineModalProps {
  order: Order;
  onClose: () => void;
  onCancelOrder?: (order: Order, reason: string) => Promise<boolean>;
}

const TIMELINE_STEPS = [
  { key: 'pending', label: 'Order Placed', hi: 'ऑर्डर मिला', icon: Clock },
  { key: 'confirmed', label: 'Confirmed', hi: 'स्वीकार हुआ', icon: CheckCircle2 },
  { key: 'packed', label: 'Packed', hi: 'पैक हो रहा है', icon: Package },
  { key: 'out_for_delivery', label: 'Out for Delivery', hi: 'रास्ते में है', icon: Truck },
  { key: 'delivered', label: 'Delivered', hi: 'डिलीवर हुआ', icon: ShieldCheck },
] as const;

const CANCEL_REASONS = [
  'Changed my mind / मन बदल गया',
  'Ordered by mistake / गलती से ऑर्डर हो गया',
  'Need to change address / पता बदलना है',
  'Found better price / कहीं और सस्ता मिला',
  'Delivery taking too long / डिलीवरी में देरी',
];

function getStepIndex(status: Order['status']): number {
  switch (status) {
    case 'pending':
      return 0;
    case 'confirmed':
      return 1;
    case 'packed':
      return 2;
    case 'shipped':
    case 'out_for_delivery':
      return 3;
    case 'delivered':
    case 'return_requested':
    case 'returned':
    case 'refunded':
      return 4;
    default:
      return 0;
  }
}

export function CustomerOrderTimelineModal({
  order,
  onClose,
  onCancelOrder,
}: CustomerOrderTimelineModalProps) {
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0]);
  const [customNote, setCustomNote] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const [cancelledDone, setCancelledDone] = useState(false);

  const isCancelled = order.status === 'cancelled' || cancelledDone;
  const canCancel =
    Boolean(onCancelOrder) &&
    !cancelledDone &&
    (order.status === 'pending' || order.status === 'confirmed');
  const currentIdx = getStepIndex(order.status);
  const paymentRef = extractPaymentReference(order.deliveryNote);
  const utr = paymentRef?.ref || '';

  const paymentBadge = (() => {
    if (order.paymentStatus === 'paid') {
      return { text: 'Paid & Verified / सत्यापित', cls: 'bg-emerald-100 text-emerald-900' };
    }
    if (order.paymentMethod === 'cod') {
      return { text: 'Cash on Delivery (COD)', cls: 'bg-amber-100 text-amber-900' };
    }
    if (order.paymentStatus === 'partial_paid') {
      return { text: 'Partially Paid', cls: 'bg-sky-100 text-sky-900' };
    }
    return { text: 'Pending Verification / सत्यापन बाकी', cls: 'bg-amber-100 text-amber-900' };
  })();

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCancelOrder || cancelling) return;
    setCancelling(true);
    setCancelError('');
    const combinedReason = [cancelReason, customNote.trim()].filter(Boolean).join(' — ');
    try {
      const ok = await onCancelOrder(order, combinedReason);
      if (ok) {
        setCancelledDone(true);
        setShowCancelForm(false);
      } else {
        setCancelError(
          'Unable to cancel right now. It may already be packed or dispatched. / अभी रद्द नहीं हो सका।',
        );
      }
    } catch {
      setCancelError('Unable to cancel order. Please try again.');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Order Timeline ${order.orderNumber}`}
    >
      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-stone-200">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-emerald-950 text-white px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-emerald-200 font-semibold">
              Live Order Timeline · लाइव ऑर्डर स्थिति
            </p>
            <h3 className="text-base font-bold font-mono mt-0.5">{order.orderNumber}</h3>
            <p className="text-xs text-emerald-100 mt-0.5">
              {formatINR(order.grandTotal)} · {order.items.length} item{order.items.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close timeline"
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs">
          {/* Status & Payment Badges */}
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-full font-bold text-[11px] ${
                isCancelled
                  ? 'bg-rose-100 text-rose-900'
                  : order.status === 'delivered'
                    ? 'bg-emerald-100 text-emerald-900'
                    : 'bg-sky-100 text-sky-900'
              }`}
            >
              {isCancelled ? 'CANCELLED / रद्द' : order.status.replace(/_/g, ' ').toUpperCase()}
            </span>
            <span className={`px-2.5 py-1 rounded-full font-semibold text-[11px] ${paymentBadge.cls}`}>
              {paymentBadge.text}
            </span>
            {utr && (
              <span className="px-2.5 py-1 rounded-full bg-stone-100 text-stone-800 font-mono font-semibold text-[11px]">
                {paymentRef?.kind === 'bank' ? 'Bank Ref' : 'UTR'}: {utr}
              </span>
            )}
          </div>

          {/* Cancelled Banner OR Visual Timeline */}
          {isCancelled ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-start gap-3 text-rose-900">
              <XCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-700" />
              <div className="space-y-1">
                <p className="font-bold text-sm">Order Cancelled · ऑर्डर रद्द कर दिया गया</p>
                {order.deliveryNote && (
                  <p className="text-xs text-rose-800">{order.deliveryNote}</p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-0">
              {TIMELINE_STEPS.map((step, idx) => {
                const Icon = step.icon;
                const done = idx < currentIdx || (idx === currentIdx && order.status === 'delivered');
                const active = idx === currentIdx && order.status !== 'delivered';
                const isLast = idx === TIMELINE_STEPS.length - 1;
                return (
                  <div key={step.key} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center border-2 shrink-0 ${
                          done
                            ? 'bg-emerald-700 border-emerald-700 text-white'
                            : active
                              ? 'bg-sky-600 border-sky-600 text-white ring-4 ring-sky-100'
                              : 'bg-white border-stone-300 text-stone-400'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      {!isLast && (
                        <div
                          className={`w-0.5 h-7 my-0.5 ${
                            idx < currentIdx ? 'bg-emerald-600' : 'bg-stone-200'
                          }`}
                        />
                      )}
                    </div>
                    <div className="pt-1 pb-3">
                      <p
                        className={`font-bold text-xs ${
                          done || active ? 'text-stone-900' : 'text-stone-400'
                        }`}
                      >
                        {step.label}
                        <span className="font-normal text-stone-500 ml-1.5">· {step.hi}</span>
                      </p>
                      {active && (
                        <p className="text-[11px] text-sky-700 font-medium mt-0.5">
                          Current stage / वर्तमान स्थिति
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Assigned Rider Info (only when assigned) */}
          {order.deliveryBoyName && !isCancelled && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-1.5">
              <p className="font-bold text-emerald-950 flex items-center gap-1.5">
                <Bike className="w-4 h-4 text-emerald-800" />
                Delivery Partner · डिलीवरी पार्टनर
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-stone-900">
                  {order.deliveryBoyName}
                  {order.deliveryBoyVehicle ? ` (${order.deliveryBoyVehicle})` : ''}
                </span>
                {order.deliveryBoyPhone && (
                  <a
                    href={`tel:${order.deliveryBoyPhone.replace(/[^\d+]/g, '')}`}
                    className="inline-flex items-center gap-1 text-emerald-900 font-semibold hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    Call Rider
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Delivery Proof Badges */}
          {(order.podPhotoDataUrl || order.podSignatureDataUrl) && (
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 flex flex-wrap items-center gap-3">
              <span className="font-bold text-stone-800">Delivery Proof:</span>
              {order.podPhotoDataUrl && (
                <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
                  <Camera className="w-3.5 h-3.5" />
                  Photo Verified
                </span>
              )}
              {order.podSignatureDataUrl && (
                <span className="inline-flex items-center gap-1 text-emerald-800 font-semibold">
                  <PenLine className="w-3.5 h-3.5" />
                  Signature Captured
                </span>
              )}
            </div>
          )}

          {/* Delivery Address */}
          <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-3 flex items-start gap-2">
            <MapPin className="w-4 h-4 text-stone-600 shrink-0 mt-0.5" />
            <div className="text-[11px] text-stone-700 leading-relaxed">
              <p className="font-semibold text-stone-900">{order.customerName}</p>
              <p>
                {order.dropFormattedAddress ||
                  [order.address, order.area, order.city, order.state, order.pincode]
                    .filter(Boolean)
                    .join(', ')}
              </p>
            </div>
          </div>

          {/* Cancel Order Flow */}
          {canCancel && !showCancelForm && (
            <div className="border-t border-stone-100 pt-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-stone-500">
                You can cancel before packing begins. / पैक होने से पहले रद्द कर सकते हैं।
              </p>
              <button
                type="button"
                onClick={() => setShowCancelForm(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100"
              >
                <XCircle className="w-3.5 h-3.5" />
                Cancel Order
              </button>
            </div>
          )}

          {canCancel && showCancelForm && (
            <form
              onSubmit={handleConfirmCancel}
              className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 space-y-3"
            >
              <div className="flex items-start gap-2 text-rose-900">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <p className="font-bold text-xs">
                  Confirm cancellation for {order.orderNumber}? / ऑर्डर रद्द करने की पुष्टि करें
                </p>
              </div>
              <select
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs"
              >
                {CANCEL_REASONS.map((reason) => (
                  <option key={reason} value={reason}>
                    {reason}
                  </option>
                ))}
              </select>
              <input
                type="text"
                maxLength={140}
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="Optional note / अतिरिक्त टिप्पणी"
                className="w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-xs"
              />
              {cancelError && (
                <p className="text-[11px] font-semibold text-rose-800">{cancelError}</p>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => setShowCancelForm(false)}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700"
                >
                  Keep Order
                </button>
                <button
                  type="submit"
                  disabled={cancelling}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-60"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
