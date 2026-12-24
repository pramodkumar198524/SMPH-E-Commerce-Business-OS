import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Bike,
  CheckCircle2,
  Clock,
  ExternalLink,
  IndianRupee,
  Loader2,
  MapPin,
  Navigation,
  Package,
  Phone,
  Store,
  Users,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from 'lucide-react';
import type {
  DeliveryBoy,
  Order,
  RiderOrderAcceptPopupConfig,
} from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPinUrl,
} from '../utils/locationHelpers';
import type { OrderSoundConfig } from '../utils/orderSoundConfig';
import {
  formatCountdownMmSs,
  normalizeRiderAcceptPopupConfig,
  startRiderPopupRingtone,
  stopRiderPopupRingtone,
} from '../utils/riderAcceptPopup';

interface RiderOrderAcceptPopupProps {
  order: Order;
  config: RiderOrderAcceptPopupConfig;
  orderSoundConfig?: OrderSoundConfig;
  storeName?: string;
  storeHubAddress?: string;
  activeRiders: DeliveryBoy[];
  selectedRiderId?: string;
  mode?: 'modal' | 'preview';
  isDemo?: boolean;
  externalError?: string;
  onAccept?: (order: Order, rider: DeliveryBoy | null) => Promise<void> | void;
  onReject?: (order: Order, rider: DeliveryBoy | null) => Promise<void> | void;
  onTimeout?: (order: Order) => void;
  onClosePreview?: () => void;
}

export function RiderOrderAcceptPopup({
  order,
  config: rawConfig,
  orderSoundConfig,
  storeName,
  storeHubAddress,
  activeRiders,
  selectedRiderId,
  mode = 'modal',
  isDemo = false,
  externalError,
  onAccept,
  onReject,
  onTimeout,
  onClosePreview,
}: RiderOrderAcceptPopupProps) {
  const config = useMemo(() => normalizeRiderAcceptPopupConfig(rawConfig), [rawConfig]);
  const totalSeconds = config.timerSeconds;
  const [secondsLeft, setSecondsLeft] = useState<number>(totalSeconds);
  const [muted, setMuted] = useState<boolean>(!config.ringtoneEnabled);
  const [busyAction, setBusyAction] = useState<'accept' | 'reject' | null>(null);
  const [localError, setLocalError] = useState<string>('');
  const [chosenRiderId, setChosenRiderId] = useState<string>(() => {
    if (selectedRiderId && activeRiders.some((r) => r.id === selectedRiderId)) {
      return selectedRiderId;
    }
    return activeRiders[0]?.id || '';
  });
  const timedOutRef = useRef(false);

  useEffect(() => {
    if (selectedRiderId && activeRiders.some((r) => r.id === selectedRiderId)) {
      setChosenRiderId(selectedRiderId);
    } else if (!activeRiders.some((r) => r.id === chosenRiderId)) {
      setChosenRiderId(activeRiders[0]?.id || '');
    }
  }, [selectedRiderId, activeRiders, chosenRiderId]);

  useEffect(() => {
    setSecondsLeft(totalSeconds);
    timedOutRef.current = false;
    setLocalError('');
  }, [order.id, totalSeconds]);

  // Countdown timer (live in modal mode; static full timer in embedded preview)
  useEffect(() => {
    if (mode !== 'modal') return;
    const deadlineMs = Date.now() + totalSeconds * 1000;
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0 && !timedOutRef.current) {
        timedOutRef.current = true;
        window.clearInterval(interval);
        stopRiderPopupRingtone();
        onTimeout?.(order);
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [mode, order, totalSeconds, onTimeout]);

  // Ringtone lifecycle (only in live modal mode)
  useEffect(() => {
    if (mode !== 'modal') return;
    if (!config.ringtoneEnabled || muted) {
      stopRiderPopupRingtone();
      return;
    }
    startRiderPopupRingtone(config, orderSoundConfig, totalSeconds);
    return () => {
      stopRiderPopupRingtone();
    };
  }, [
    mode,
    order.id,
    muted,
    config.ringtoneEnabled,
    config.ringtoneToneId,
    config.ringtoneVolume,
    totalSeconds,
    orderSoundConfig,
  ]);

  const progressPercent = totalSeconds > 0 ? Math.max(0, Math.min(100, (secondsLeft / totalSeconds) * 100)) : 0;
  const isUrgent = mode === 'modal' && secondsLeft <= 15;
  const isWarning = mode === 'modal' && !isUrgent && secondsLeft <= Math.ceil(totalSeconds * 0.4);

  const pickupText =
    order.pickupAddress?.trim() ||
    storeHubAddress?.trim() ||
    `${storeName || 'Main Store'} Pickup Hub`;
  const pickupTitle = order.pickupSourceName?.trim() || storeName || 'Store Pickup';

  const isAssignedToRider = Boolean(order.deliveryBoyId || order.deliveryBoyUid) || isDemo;
  const generalDropZone =
    [order.area, order.city, order.state, order.pincode].filter(Boolean).join(', ') ||
    'Delivery zone shown after accept';
  const dropText = isAssignedToRider
    ? order.dropFormattedAddress?.trim() ||
      [order.address, order.area, order.city, order.state, order.pincode]
        .filter(Boolean)
        .join(', ')
    : `${generalDropZone} (exact address shown after accept)`;

  const maskedPhone = order.customerPhone
    ? `••••••${order.customerPhone.replace(/\D/g, '').slice(-4) || '****'}`
    : '';

  const pickupMapsUrl = buildGoogleMapsPinUrl({
    lat: order.pickupLat,
    lng: order.pickupLng,
    address: pickupText,
  });

  const dropMapsUrl = buildGoogleMapsDirectionsUrl({
    originLat: order.pickupLat,
    originLng: order.pickupLng,
    originAddress: pickupText,
    lat: isAssignedToRider ? order.dropLat : undefined,
    lng: isAssignedToRider ? order.dropLng : undefined,
    address: isAssignedToRider ? dropText : generalDropZone,
  });

  const selectedRiderObj =
    activeRiders.find((r) => r.id === chosenRiderId) || activeRiders[0] || null;

  const totalItemsQty = (order.items || []).reduce((sum, it) => sum + (Number(it.qty) || 0), 0);
  const firstItemsPreview = (order.items || [])
    .slice(0, 2)
    .map((it) => `${it.name} ×${it.qty}`)
    .join(', ');
  const extraItemsCount = Math.max(0, (order.items || []).length - 2);

  const handleAcceptClick = async () => {
    if (busyAction) return;
    stopRiderPopupRingtone();
    if (mode === 'preview') return;
    setLocalError('');
    setBusyAction('accept');
    try {
      await onAccept?.(order, selectedRiderObj);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to accept order right now.';
      setLocalError(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRejectClick = async () => {
    if (busyAction) return;
    stopRiderPopupRingtone();
    if (mode === 'preview') return;
    setLocalError('');
    setBusyAction('reject');
    try {
      await onReject?.(order, selectedRiderObj);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reject order right now.';
      setLocalError(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const showError = externalError || localError;
  const displayTimerText = formatCountdownMmSs(mode === 'preview' ? totalSeconds : secondsLeft);

  const cardBody = (
    <div
      className={`w-full max-w-md rounded-2xl border-2 bg-white shadow-2xl overflow-hidden ${
        isUrgent
          ? 'border-rose-500'
          : isWarning
            ? 'border-amber-400'
            : 'border-emerald-600'
      }`}
    >
      {/* Header */}
      <div
        className={`px-4 py-3 text-white ${
          isUrgent
            ? 'bg-gradient-to-r from-rose-700 to-red-600'
            : isWarning
              ? 'bg-gradient-to-r from-amber-600 to-orange-600'
              : 'bg-gradient-to-r from-emerald-800 to-teal-700'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0 mt-0.5">
              <BellRing className={`w-5 h-5 ${mode === 'modal' && !muted ? 'animate-bounce' : ''}`} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="text-sm font-bold leading-tight">{config.title}</h3>
                {isDemo && (
                  <span className="rounded bg-white/25 px-1.5 py-0.5 text-[10px] font-semibold">
                    PREVIEW
                  </span>
                )}
              </div>
              <p className="text-[11px] text-white/90 mt-0.5 leading-snug">{config.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {mode === 'modal' && config.ringtoneEnabled && (
              <button
                type="button"
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute ringtone' : 'Mute ringtone'}
                className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
                title={muted ? 'Unmute ringtone' : 'Mute ringtone'}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
            )}
            {mode === 'modal' && isDemo && onClosePreview && (
              <button
                type="button"
                onClick={() => {
                  stopRiderPopupRingtone();
                  onClosePreview();
                }}
                aria-label="Close preview"
                className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Live Countdown Timer + Active Riders Broadcast Pill */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/20 px-2.5 py-1 font-mono font-bold tracking-wide">
            <Clock className="w-3.5 h-3.5" />
            {displayTimerText}
            <span className="font-sans font-medium text-white/85">left</span>
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-1 font-semibold">
            <Users className="w-3.5 h-3.5" />
            {activeRiders.length > 0
              ? `${activeRiders.length} active rider${activeRiders.length === 1 ? '' : 's'}`
              : 'All active riders'}
          </span>
        </div>

        {/* Animated Draining Progress Bar */}
        <div className="mt-2 h-1.5 w-full rounded-full bg-black/25 overflow-hidden">
          <div
            className="h-full bg-white transition-all duration-300 ease-linear"
            style={{ width: `${mode === 'preview' ? 78 : progressPercent}%` }}
          />
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3 text-xs">
        {/* Order Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono font-bold text-stone-900">{order.orderNumber}</span>
            {config.showDistance && typeof order.distanceKm === 'number' && order.distanceKm > 0 && (
              <span className="rounded bg-sky-100 border border-sky-200 px-1.5 py-0.5 text-[10px] font-semibold text-sky-900">
                {order.distanceKm.toFixed(1)} km
              </span>
            )}
          </div>
          {config.showAmountAndCod && (
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-0.5 font-bold text-stone-900">
                <IndianRupee className="w-3 h-3" />
                {formatINR(order.grandTotal).replace('₹', '')}
              </span>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                  order.paymentMethod === 'cod'
                    ? 'bg-amber-100 text-amber-900 border border-amber-200'
                    : 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                }`}
              >
                {order.paymentMethod === 'cod' ? 'COD' : 'PAID'}
              </span>
            </div>
          )}
        </div>

        {/* Pickup Location */}
        {config.showPickupLocation && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-900">
                <Store className="w-3.5 h-3.5 text-emerald-700" />
                Pickup Location
              </span>
              <a
                href={pickupMapsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-sky-800 hover:underline"
              >
                Map
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>
            <p className="text-[11px] font-semibold text-stone-900">{pickupTitle}</p>
            <p className="text-[11px] text-stone-600 leading-snug">{pickupText}</p>
          </div>
        )}

        {/* Drop Location */}
        {config.showDropLocation && (
          <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-sky-900">
                <MapPin className="w-3.5 h-3.5 text-sky-700" />
                {isAssignedToRider ? 'Drop Location' : 'Drop Zone (Protected)'}
              </span>
              {isAssignedToRider && (
                <a
                  href={dropMapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-sky-800 hover:underline"
                >
                  <Navigation className="w-2.5 h-2.5" />
                  Route
                </a>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <p className="text-[11px] font-semibold text-stone-900">
                {isAssignedToRider ? order.customerName : 'Customer (details after accept)'}
              </p>
              {config.showCustomerPhone && order.customerPhone &&
                (isAssignedToRider ? (
                  <a
                    href={`tel:${order.customerPhone.replace(/[^\d+]/g, '')}`}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 hover:underline"
                  >
                    <Phone className="w-2.5 h-2.5" />
                    {order.customerPhone}
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-stone-500">
                    <Phone className="w-2.5 h-2.5" />
                    {maskedPhone}
                  </span>
                ))}
            </div>
            <p className="text-[11px] text-stone-600 leading-snug">{dropText}</p>
          </div>
        )}

        {/* Items Summary */}
        {config.showItemsSummary && (order.items || []).length > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-[11px] text-stone-700">
            <Package className="w-3.5 h-3.5 text-stone-500 shrink-0 mt-0.5" />
            <p className="leading-snug">
              <strong className="text-stone-900">{totalItemsQty} item{totalItemsQty === 1 ? '' : 's'}:</strong>{' '}
              {firstItemsPreview}
              {extraItemsCount > 0 ? ` +${extraItemsCount} more` : ''}
            </p>
          </div>
        )}

        {/* Fleet Mode Rider Picker (when multiple active riders are available and no specific rider locked) */}
        {activeRiders.length > 1 && !selectedRiderId && (
          <div className="space-y-1.5 pt-0.5">
            <p className="text-[10px] font-semibold text-stone-600 flex items-center gap-1">
              <Bike className="w-3 h-3 text-emerald-700" />
              Which active rider is accepting this order?
            </p>
            <div className="flex flex-wrap gap-1.5">
              {activeRiders.slice(0, 6).map((r) => {
                const active = r.id === chosenRiderId;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setChosenRiderId(r.id)}
                    className={`rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors ${
                      active
                        ? 'bg-emerald-800 text-white border-emerald-800'
                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-emerald-50'
                    }`}
                  >
                    {r.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {showError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-800">
            {showError}
          </div>
        )}

        {/* Accept / Reject Action Buttons */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleRejectClick()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-60 transition-colors"
          >
            {busyAction === 'reject' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <XCircle className="w-4 h-4" />
            )}
            <span className="truncate">{config.rejectButtonLabel}</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleAcceptClick()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 shadow-sm disabled:opacity-60 transition-colors"
          >
            {busyAction === 'accept' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            <span className="truncate">{config.acceptButtonLabel}</span>
          </button>
        </div>

        <p className="text-[10px] text-center text-stone-500">
          Auto-closes if unanswered in {config.timerSeconds}s · Closes for all riders once accepted
        </p>
      </div>
    </div>
  );

  if (mode === 'preview') {
    return cardBody;
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={config.title}
    >
      {cardBody}
    </div>
  );
}
