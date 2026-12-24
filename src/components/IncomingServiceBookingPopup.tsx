import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BellRing,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Mail,
  MapPin,
  Maximize2,
  MessageCircle,
  MessageSquare,
  Minimize2,
  Navigation,
  Phone,
  UserCheck,
  Volume2,
  VolumeX,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import type { DeliveryBoy, ServiceBooking } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceCore';
import { buildGoogleMapsDirectionsUrl, isValidLatLng } from '../utils/locationHelpers';
import { notifyError, notifySuccess } from '../utils/feedbackToast';
import type { OrderSoundPlaybackState } from '../utils/orderSoundConfig';
import { buildServiceBookingWhatsAppText } from '../utils/servicePricing';
import {
  buildServiceBookingOwnerSmsLink,
  buildServiceBookingOwnerWhatsAppLink,
} from '../utils/serviceBookingAlert';

interface IncomingServiceBookingPopupProps {
  bookings: ServiceBooking[];
  deliveryBoys: DeliveryBoy[];
  storeName: string;
  ownerPhone?: string;
  playback: OrderSoundPlaybackState;
  minimized: boolean;
  activeBookingId: string | null;
  alertDeliveryHint?: string;
  isDemo?: boolean;
  onMinimizedChange: (minimized: boolean) => void;
  onSelectBookingId: (id: string) => void;
  onAcceptBooking: (booking: ServiceBooking, assignedTech?: string) => Promise<void>;
  onCompleteBooking: (booking: ServiceBooking, assignedTech?: string) => Promise<void>;
  onCancelBooking: (booking: ServiceBooking, reason: string) => Promise<void>;
  onStopSound: () => void;
  onReplaySound: () => void;
  onOpenServicesTab: () => void;
  onHideAssignedBooking?: (bookingId: string) => void;
  onDismissDemo?: () => void;
}

const CANCEL_REASONS = [
  { id: 'busy', hi: 'टेक्नीशियन अभी उपलब्ध नहीं है', en: 'Technician unavailable' },
  { id: 'area', hi: 'सर्विस क्षेत्र बाहर है', en: 'Outside service area' },
  { id: 'customer', hi: 'ग्राहक ने रद्द करने को कहा', en: 'Customer requested cancel' },
];

export const IncomingServiceBookingPopup: React.FC<IncomingServiceBookingPopupProps> = ({
  bookings,
  deliveryBoys,
  storeName,
  ownerPhone,
  playback,
  minimized,
  activeBookingId,
  alertDeliveryHint,
  isDemo = false,
  onMinimizedChange,
  onSelectBookingId,
  onAcceptBooking,
  onCompleteBooking,
  onCancelBooking,
  onStopSound,
  onReplaySound,
  onOpenServicesTab,
  onHideAssignedBooking,
  onDismissDemo,
}) => {
  const [englishMode, setEnglishMode] = useState(false);
  const hi = !englishMode;
  const [techInput, setTechInput] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0].hi);
  const [busyAction, setBusyAction] = useState<'accept' | 'complete' | 'cancel' | null>(null);
  const [copiedUtr, setCopiedUtr] = useState(false);

  const activeIndex = useMemo(() => {
    if (bookings.length === 0) return -1;
    const found = bookings.findIndex((b) => b.id === activeBookingId);
    return found >= 0 ? found : 0;
  }, [bookings, activeBookingId]);

  const activeBooking = activeIndex >= 0 ? bookings[activeIndex] : null;

  useEffect(() => {
    if (!activeBooking) return;
    setTechInput(activeBooking.assignedTech || '');
    setConfirmCancel(false);
    setBusyAction(null);
    setCopiedUtr(false);
  }, [activeBooking?.id]);

  useEffect(() => {
    if (!activeBooking || minimized) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [activeBooking?.id, minimized]);

  if (!activeBooking) return null;

  const isNewBooked = activeBooking.status === 'booked';
  const isAssigned = activeBooking.status === 'assigned';
  const pendingBookedCount = bookings.filter((b) => b.status === 'booked').length;
  const isRinging = playback.isPlaying && !playback.isPreview;
  const progressPct =
    isRinging && playback.totalSeconds > 0
      ? Math.max(0, Math.min(100, (playback.remainingSeconds / playback.totalSeconds) * 100))
      : 0;

  const paymentOptionLabel =
    activeBooking.paymentOption === 'upi_full'
      ? hi
        ? 'UPI पूरा भुगतान'
        : 'UPI Full Payment'
      : activeBooking.paymentOption === 'upi_visit_first'
        ? hi
          ? 'UPI विज़िट चार्ज पहले'
          : 'UPI Visit First'
        : hi
          ? 'COD (कैश ऑन सर्विस)'
          : 'Cash on Service';

  const paymentStatusBadge =
    activeBooking.paymentStatus === 'paid'
      ? { label: hi ? 'भुगतान सत्यापित' : 'Paid & Verified', cls: 'bg-emerald-100 text-emerald-900 border-emerald-200' }
      : activeBooking.paymentStatus === 'visit_paid'
        ? { label: hi ? 'विज़िट चार्ज प्राप्त' : 'Visit Paid', cls: 'bg-sky-100 text-sky-900 border-sky-200' }
        : activeBooking.paymentStatus === 'rejected'
          ? { label: hi ? 'UPI अस्वीकृत' : 'Payment Rejected', cls: 'bg-rose-100 text-rose-900 border-rose-200' }
          : { label: hi ? 'सत्यापन बाकी' : 'Pending', cls: 'bg-amber-100 text-amber-900 border-amber-200' };

  const ownerSmsHref = buildServiceBookingOwnerSmsLink(ownerPhone || '', activeBooking, storeName, hi);
  const ownerWaHref = buildServiceBookingOwnerWhatsAppLink(ownerPhone || '', activeBooking, storeName, hi);
  const customerWaHref = activeBooking.customerPhone
    ? buildWhatsAppLink(
        activeBooking.customerPhone,
        buildServiceBookingWhatsAppText({ booking: activeBooking, storeName, lang: hi ? 'hi' : 'en' }),
      )
    : '';

  const hasCoords = isValidLatLng(activeBooking.dropLat, activeBooking.dropLng);
  const mapsUrl = hasCoords
    ? buildGoogleMapsDirectionsUrl({
        lat: activeBooking.dropLat,
        lng: activeBooking.dropLng,
        address: activeBooking.address,
        originLat: isValidLatLng(activeBooking.pickupLat, activeBooking.pickupLng)
          ? activeBooking.pickupLat
          : undefined,
        originLng: isValidLatLng(activeBooking.pickupLat, activeBooking.pickupLng)
          ? activeBooking.pickupLng
          : undefined,
      })
    : '';

  const handleCopyUtr = async () => {
    if (!activeBooking.upiUtr) return;
    try {
      await navigator.clipboard.writeText(activeBooking.upiUtr);
      setCopiedUtr(true);
      notifySuccess(hi ? 'UTR कॉपी हो गया' : 'UTR copied');
      window.setTimeout(() => setCopiedUtr(false), 1800);
    } catch {
      notifyError(hi ? 'कॉपी नहीं हो सका' : 'Could not copy');
    }
  };

  const handlePrev = () => {
    if (bookings.length <= 1) return;
    const prevIdx = (activeIndex - 1 + bookings.length) % bookings.length;
    onSelectBookingId(bookings[prevIdx].id);
  };

  const handleNext = () => {
    if (bookings.length <= 1) return;
    const nextIdx = (activeIndex + 1) % bookings.length;
    onSelectBookingId(bookings[nextIdx].id);
  };

  const handleAccept = async () => {
    setBusyAction('accept');
    try {
      await onAcceptBooking(activeBooking, techInput.trim());
    } finally {
      setBusyAction(null);
    }
  };

  const handleComplete = async () => {
    setBusyAction('complete');
    try {
      await onCompleteBooking(activeBooking, techInput.trim());
    } finally {
      setBusyAction(null);
    }
  };

  const handleCancel = async () => {
    setBusyAction('cancel');
    try {
      await onCancelBooking(activeBooking, cancelReason);
      setConfirmCancel(false);
    } finally {
      setBusyAction(null);
    }
  };

  const minimizedDock = (
    <div
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:w-[370px] z-[88] rounded-2xl shadow-2xl border-2 border-teal-500 bg-gradient-to-r from-emerald-950 via-teal-950 to-slate-900 text-white overflow-hidden animate-in slide-in-from-bottom-4 duration-200"
      role="status"
      aria-live="polite"
    >
      {isRinging && (
        <div className="w-full h-1 bg-white/15 overflow-hidden">
          <div
            className="h-full bg-amber-300 transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}
      <div className="px-3.5 py-3 flex items-center gap-3">
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            isNewBooked
              ? 'bg-amber-400 text-emerald-950'
              : 'bg-sky-400 text-slate-950'
          } ${isRinging || isNewBooked ? 'animate-pulse' : ''}`}
        >
          <Wrench className="w-5 h-5" />
        </div>
        <button
          type="button"
          onClick={() => onMinimizedChange(false)}
          className="min-w-0 flex-1 text-left"
        >
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-400 text-emerald-950">
              {isNewBooked
                ? pendingBookedCount > 1
                  ? `${pendingBookedCount} ${hi ? 'नई बुकिंग' : 'NEW'}`
                  : hi
                    ? 'नई बुकिंग'
                    : 'NEW BOOKING'
                : hi
                  ? 'काम जारी है'
                  : 'IN PROGRESS'}
            </span>
            {isDemo && (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/20">
                DEMO
              </span>
            )}
          </div>
          <p className="text-sm font-bold truncate mt-0.5">{activeBooking.serviceName}</p>
          <p className="text-[11px] text-emerald-200 truncate">
            {activeBooking.customerName} · {formatINR(activeBooking.price)}
          </p>
        </button>
        <div className="flex items-center gap-1 shrink-0">
          {isRinging ? (
            <button
              type="button"
              onClick={onStopSound}
              title={hi ? 'रिंगटोन रोकें' : 'Stop ringtone'}
              className="p-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white"
            >
              <VolumeX className="w-4 h-4" />
            </button>
          ) : isNewBooked ? (
            <button
              type="button"
              onClick={onReplaySound}
              title={hi ? 'रिंगटोन बजाएं' : 'Play ringtone'}
              className="p-2 rounded-lg bg-white/15 hover:bg-white/25 text-white"
            >
              <Volume2 className="w-4 h-4" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => onMinimizedChange(false)}
            title={hi ? 'बड़ा करें (Maximize)' : 'Maximize'}
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-emerald-950 text-xs font-extrabold"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{hi ? 'खोलें' : 'Open'}</span>
          </button>
        </div>
      </div>
      {isAssigned && (
        <div className="px-3.5 py-2 bg-black/25 border-t border-white/10 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleComplete()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold disabled:opacity-60"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {hi ? 'काम फाइनल / पूरा करें' : 'Mark Completed'}
          </button>
          {onHideAssignedBooking && (
            <button
              type="button"
              onClick={() => onHideAssignedBooking(activeBooking.id)}
              title={hi ? 'पट्टी छुपाएं' : 'Hide strip'}
              className="px-2 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-stone-200"
            >
              {hi ? 'छुपाएं' : 'Hide'}
            </button>
          )}
        </div>
      )}
    </div>
  );

  if (minimized) {
    return createPortal(minimizedDock, document.body);
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[88] flex items-center justify-center p-3 sm:p-4 bg-stone-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="service-booking-alert-title"
    >
      <div className="w-full max-w-lg max-h-[92vh] flex flex-col rounded-3xl bg-white shadow-2xl overflow-hidden border-4 border-teal-600 animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-gradient-to-r from-teal-950 via-emerald-900 to-teal-900 text-white px-4 sm:px-5 py-3.5 space-y-2.5 shrink-0">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-11 h-11 rounded-2xl bg-amber-400 text-emerald-950 flex items-center justify-center shrink-0 shadow-lg ${
                  isRinging ? 'animate-bounce' : ''
                }`}
              >
                {isNewBooked ? <BellRing className="w-6 h-6" /> : <Wrench className="w-6 h-6" />}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                      isNewBooked
                        ? 'bg-amber-400 text-emerald-950'
                        : 'bg-sky-300 text-slate-950'
                    }`}
                  >
                    {isNewBooked
                      ? hi
                        ? 'नई सर्विस बुकिंग'
                        : 'NEW BOOKING'
                      : hi
                        ? 'स्वीकृत / कार्य जारी'
                        : 'ACCEPTED / IN PROGRESS'}
                  </span>
                  {bookings.length > 1 && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20 text-white">
                      {activeIndex + 1} / {bookings.length}
                    </span>
                  )}
                  {isDemo && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500 text-white">
                      {hi ? 'टेस्ट' : 'TEST'}
                    </span>
                  )}
                </div>
                <h2
                  id="service-booking-alert-title"
                  className="text-base sm:text-lg font-extrabold leading-tight mt-0.5 truncate"
                >
                  {activeBooking.serviceName}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setEnglishMode((v) => !v)}
                className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold text-white"
              >
                {hi ? 'EN' : 'हिं'}
              </button>
              <button
                type="button"
                onClick={() => onMinimizedChange(true)}
                title={hi ? 'छोटा करें (Minimize)' : 'Minimize'}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-emerald-950 text-[11px] font-extrabold"
                aria-label={hi ? 'मिनिमाइज करें' : 'Minimize popup'}
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{hi ? 'छोटा' : 'Min'}</span>
              </button>
              {(isDemo && onDismissDemo) && (
                <button
                  type="button"
                  onClick={onDismissDemo}
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white"
                  aria-label={hi ? 'टेस्ट बंद करें' : 'Close test alert'}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Queue Switcher */}
          {bookings.length > 1 && (
            <div className="flex items-center justify-between gap-2 bg-black/20 rounded-xl px-2.5 py-1.5 text-[11px]">
              <button
                type="button"
                onClick={handlePrev}
                className="inline-flex items-center gap-1 font-semibold text-emerald-100 hover:text-white"
              >
                <ChevronLeft className="w-4 h-4" />
                {hi ? 'पिछली' : 'Prev'}
              </button>
              <span className="font-bold text-amber-200">
                {pendingBookedCount > 0
                  ? hi
                    ? `${pendingBookedCount} बुकिंग स्वीकृति की प्रतीक्षा में`
                    : `${pendingBookedCount} awaiting action`
                  : hi
                    ? `${bookings.length} सक्रिय सर्विस`
                    : `${bookings.length} active bookings`}
              </span>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1 font-semibold text-emerald-100 hover:text-white"
              >
                {hi ? 'अगली' : 'Next'}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Ringtone Strip */}
          {isRinging ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-amber-200">
                <span className="truncate">
                  {hi
                    ? `रिंगटोन बज रही है: ${playback.toneName} (${playback.remainingSeconds} सेकंड)`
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
          ) : isNewBooked ? (
            <div className="flex items-center justify-between gap-2 text-[11px] text-emerald-100">
              <span>
                {hi
                  ? 'यह अलर्ट तब तक छोटा/बड़ा रहेगा जब तक बुकिंग एक्सेप्ट या पूरा नहीं होता।'
                  : 'Stays docked until accepted, completed, or cancelled.'}
              </span>
              <button
                type="button"
                onClick={onReplaySound}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
                {hi ? 'रिंग बजाएं' : 'Ring'}
              </button>
            </div>
          ) : null}
        </div>

        {/* Scrollable Details Body */}
        <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1">
          {alertDeliveryHint && (
            <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-medium text-sky-900">
              <Mail className="w-3.5 h-3.5 shrink-0 text-sky-700 mt-0.5" />
              <span>{alertDeliveryHint}</span>
            </div>
          )}

          {/* Price & Payment Summary */}
          <div className="p-3.5 rounded-2xl bg-teal-50/80 border border-teal-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold text-teal-900">
                {hi ? 'बुकिंग ID' : 'Booking ID'}
              </p>
              <p className="text-sm font-extrabold font-mono text-stone-900">
                {activeBooking.id.toUpperCase()}
              </p>
              <span
                className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${paymentStatusBadge.cls}`}
              >
                {paymentStatusBadge.label}
              </span>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold text-teal-900">{paymentOptionLabel}</p>
              <p className="text-2xl font-extrabold text-teal-950 tabular-nums">
                {formatINR(activeBooking.price)}
              </p>
              {typeof activeBooking.paidUpfrontAmount === 'number' &&
                activeBooking.paidUpfrontAmount > 0 && (
                  <p className="text-[11px] font-semibold text-emerald-800">
                    {hi ? 'जमा' : 'Upfront'}: {formatINR(activeBooking.paidUpfrontAmount)}
                  </p>
                )}
              {typeof activeBooking.balanceDue === 'number' && activeBooking.balanceDue > 0 && (
                <p className="text-[11px] font-bold text-amber-800">
                  {hi ? 'बाकी' : 'Due'}: {formatINR(activeBooking.balanceDue)}
                </p>
              )}
            </div>
          </div>

          {/* Customer Details */}
          <div className="rounded-2xl border border-stone-200 bg-stone-50/80 p-3.5 space-y-2 text-xs text-stone-700">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-stone-900 text-sm">
                <UserCheck className="w-4 h-4 text-teal-800 shrink-0" />
                <span>{activeBooking.customerName}</span>
              </div>
              {activeBooking.customerPhone && (
                <a
                  href={`tel:${activeBooking.customerPhone}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-mono font-bold hover:bg-emerald-200"
                >
                  <Phone className="w-3 h-3" />
                  {activeBooking.customerPhone}
                </a>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-0.5 text-stone-800 font-medium">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-teal-700" />
                {activeBooking.preferredDate}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-teal-700" />
                {activeBooking.timeSlot}
              </span>
            </div>

            <div className="flex items-start gap-2 pt-0.5">
              <MapPin className="w-3.5 h-3.5 text-stone-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>
                  {[activeBooking.address, activeBooking.city, activeBooking.state, activeBooking.pincode]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                {mapsUrl && (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-800 underline hover:text-teal-950"
                  >
                    <Navigation className="w-3 h-3" />
                    {hi ? 'Google Maps रास्ता खोलें' : 'Open in Google Maps'}
                  </a>
                )}
              </div>
            </div>

            {/* Pricing breakdown chips */}
            {(activeBooking.visitCharge ||
              activeBooking.timeCharge ||
              activeBooking.dayCharge ||
              activeBooking.areaCharge ||
              activeBooking.distanceKm ||
              activeBooking.matchedAreaLabel) && (
              <div className="flex flex-wrap gap-1.5 pt-1 border-t border-stone-200">
                {typeof activeBooking.distanceKm === 'number' && activeBooking.distanceKm > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-white border border-stone-200 text-[10px] font-semibold">
                    {activeBooking.distanceKm} km
                  </span>
                )}
                {typeof activeBooking.visitCharge === 'number' && activeBooking.visitCharge > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-white border border-stone-200 text-[10px] font-semibold">
                    {hi ? 'विज़िट' : 'Visit'}: {formatINR(activeBooking.visitCharge)}
                  </span>
                )}
                {typeof activeBooking.timeCharge === 'number' && activeBooking.timeCharge > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-white border border-stone-200 text-[10px] font-semibold">
                    {hi ? 'समय' : 'Time'} ({activeBooking.timeHours || 1}h): {formatINR(activeBooking.timeCharge)}
                  </span>
                )}
                {typeof activeBooking.dayCharge === 'number' && activeBooking.dayCharge > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-white border border-stone-200 text-[10px] font-semibold">
                    {hi ? 'दिन' : 'Days'} ({activeBooking.daysCount || 1}d): {formatINR(activeBooking.dayCharge)}
                  </span>
                )}
                {typeof activeBooking.areaCharge === 'number' && activeBooking.areaCharge > 0 && (
                  <span className="px-2 py-0.5 rounded-md bg-white border border-stone-200 text-[10px] font-semibold">
                    {activeBooking.matchedAreaLabel || (hi ? 'एरिया चार्ज' : 'Area')}: {formatINR(activeBooking.areaCharge)}
                  </span>
                )}
              </div>
            )}

            {activeBooking.upiUtr && (
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-stone-200">
                <span className="text-[11px] font-mono font-bold text-stone-900">
                  UTR: {activeBooking.upiUtr}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyUtr()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-stone-300 text-[10px] font-semibold hover:bg-stone-100"
                >
                  <Copy className="w-3 h-3" />
                  {copiedUtr ? (hi ? 'कॉपी हुआ' : 'Copied') : hi ? 'कॉपी' : 'Copy'}
                </button>
              </div>
            )}

            {activeBooking.customerNote && (
              <div className="pt-1.5 border-t border-stone-200 text-[11px] text-amber-950 bg-amber-50 rounded-lg px-2.5 py-1.5">
                <strong>{hi ? 'ग्राहक नोट:' : 'Note:'}</strong> {activeBooking.customerNote}
              </div>
            )}
          </div>

          {/* Mobile Alert Quick Forward Row (Owner SMS / Owner WA / Customer WA) */}
          <div className="flex flex-wrap gap-2">
            {ownerSmsHref && (
              <a
                href={ownerSmsHref}
                className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-bold hover:bg-sky-100"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                {hi ? 'अपने मोबाइल पर SMS' : 'SMS My Mobile'}
              </a>
            )}
            {ownerWaHref && (
              <a
                href={ownerWaHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold hover:bg-emerald-100"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                {hi ? 'अपने WhatsApp पर भेजें' : 'WhatsApp Owner'}
              </a>
            )}
            {customerWaHref && (
              <a
                href={customerWaHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-stone-300 text-stone-800 text-xs font-bold hover:bg-stone-50"
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
                {hi ? 'ग्राहक को WhatsApp' : 'WhatsApp Customer'}
              </a>
            )}
          </div>

          {/* Optional Technician Assignment */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-stone-700 block">
              {hi ? 'टेक्नीशियन / स्टाफ चुनें या नाम लिखें (वैकल्पिक)' : 'Assign Technician / Staff (optional)'}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={techInput}
                onChange={(e) => setTechInput(e.target.value)}
                list="service-alert-tech-list"
                placeholder={hi ? 'जैसे: राहुल वर्मा' : 'e.g. Rahul Verma'}
                className="flex-1 px-3 py-2 rounded-xl border border-stone-300 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <datalist id="service-alert-tech-list">
                {deliveryBoys.map((boy) => (
                  <option key={boy.id} value={boy.name} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Inline Cancel Confirmation OR Primary Actions */}
          {confirmCancel ? (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 space-y-2.5">
              <p className="text-xs font-bold text-rose-950">
                {hi ? 'बुकिंग रद्द करने का कारण चुनें:' : 'Select reason to cancel booking:'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {CANCEL_REASONS.map((r) => {
                  const text = hi ? r.hi : r.en;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setCancelReason(text)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                        cancelReason === text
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
                  onClick={() => void handleCancel()}
                  className="flex-1 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-extrabold disabled:opacity-60"
                >
                  {busyAction === 'cancel'
                    ? hi
                      ? 'रद्द हो रहा है...'
                      : 'Cancelling...'
                    : hi
                      ? 'पक्का रद्द करें'
                      : 'Confirm Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCancel(false)}
                  className="px-4 py-2.5 rounded-xl bg-white border border-stone-300 text-stone-700 text-xs font-semibold"
                >
                  {hi ? 'वापस' : 'Back'}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              <div className="grid grid-cols-2 gap-2.5">
                {isNewBooked && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleAccept()}
                    className="inline-flex items-center justify-center gap-1.5 py-3 px-3 rounded-2xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-extrabold shadow-md disabled:opacity-60"
                  >
                    <UserCheck className="w-4 h-4 shrink-0" />
                    {busyAction === 'accept'
                      ? hi
                        ? 'एक्सेप्ट...'
                        : 'Accepting...'
                      : hi
                        ? 'एक्सेप्ट करें'
                        : 'Accept Job'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleComplete()}
                  className={`${
                    isNewBooked ? '' : 'col-span-2'
                  } inline-flex items-center justify-center gap-1.5 py-3 px-3 rounded-2xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-extrabold shadow-md disabled:opacity-60`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  {busyAction === 'complete'
                    ? hi
                      ? 'फाइनल हो रहा...'
                      : 'Completing...'
                    : hi
                      ? 'काम फाइनल करें'
                      : 'Mark Completed'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setConfirmCancel(true)}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-900 text-xs font-bold disabled:opacity-60"
                >
                  <XCircle className="w-4 h-4" />
                  {hi ? 'रद्द करें' : 'Cancel Booking'}
                </button>
                <button
                  type="button"
                  onClick={() => onMinimizedChange(true)}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-bold"
                >
                  <Minimize2 className="w-4 h-4" />
                  {hi ? 'मिनिमाइज रखें' : 'Keep Minimized'}
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-1 text-xs border-t border-stone-100">
            <button
              type="button"
              onClick={() => {
                onMinimizedChange(true);
                onOpenServicesTab();
              }}
              className="inline-flex items-center gap-1 font-semibold text-teal-900 hover:underline"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {hi ? 'Services बुकिंग पैनल खोलें' : 'Open Service Bookings'}
            </button>
            {isAssigned && onHideAssignedBooking && (
              <button
                type="button"
                onClick={() => onHideAssignedBooking(activeBooking.id)}
                className="font-semibold text-stone-500 hover:text-stone-800"
              >
                {hi ? 'पॉपअप से हटाएं' : 'Hide from popup'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
