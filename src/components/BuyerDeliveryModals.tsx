import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Check,
  Copy,
  ExternalLink,
  LocateFixed,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  ShieldCheck,
  Truck,
  Volume2,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { Order, PublicStoreSettings, RiderPopupConfig } from '../types/commerce';
import {
  formatDistanceCompact,
  playGeofenceProximitySound,
} from '../utils/geofenceAlerts';
import { buildWhatsAppLink, formatINR, playDoorbellArrivalSound } from '../utils/commerceCore';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPinUrl,
  isValidLatLng,
} from '../utils/locationHelpers';

export type BuyerModalMode = 'rider' | 'otp';

export interface ManualBuyerPopupRequest {
  orderId: string;
  mode: BuyerModalMode;
}

interface BuyerDeliveryModalsProps {
  buyerOrders: Order[];
  settings: PublicStoreSettings;
  manualRequest: ManualBuyerPopupRequest | null;
  onClearManualRequest: () => void;
  liveTrackingConsent: boolean;
  onToggleLiveTrackingConsent: (enabled: boolean) => void;
}

const DEFAULT_POPUP_CONFIG: RiderPopupConfig = {
  enabled: true,
  autoOpenOnConfirm: true,
  showContactNumber: true,
  showLiveLocation: true,
  showVehicleInfo: true,
  customTitle: 'Order Confirmed · Delivery Partner Assigned',
  customMessage:
    'Your delivery partner is on the way! Track live GPS location or call them directly below.',
};

const CONFIRMED_TRACKABLE_STATUSES = new Set([
  'confirmed',
  'packed',
  'shipped',
  'out_for_delivery',
]);

export const BuyerDeliveryModals: React.FC<BuyerDeliveryModalsProps> = ({
  buyerOrders,
  settings,
  manualRequest,
  onClearManualRequest,
  liveTrackingConsent,
  onToggleLiveTrackingConsent,
}) => {
  const popupCfg: RiderPopupConfig = useMemo(
    () => ({
      ...DEFAULT_POPUP_CONFIG,
      ...(settings.riderPopupConfig || {}),
    }),
    [settings.riderPopupConfig],
  );

  const [activeAutoModal, setActiveAutoModal] = useState<{
    orderId: string;
    mode: BuyerModalMode;
  } | null>(null);
  const [geofenceBanner, setGeofenceBanner] = useState<{
    orderId: string;
    orderNumber: string;
    riderName: string;
    distanceMeters: number;
    otp?: string;
  } | null>(null);
  const [copiedOtpOrderId, setCopiedOtpOrderId] = useState<string | null>(null);
  const [otpQrDataUrl, setOtpQrDataUrl] = useState<string>('');

  const seenArrivalIdsRef = useRef<Set<string>>(new Set());
  const seenGeofenceIdsRef = useRef<Set<string>>(new Set());
  const seenConfirmedKeysRef = useRef<Set<string>>(new Set());
  const pendingChimeRef = useRef<boolean>(false);

  // Unlock & replay doorbell chime if browser blocked autoplay before user click
  useEffect(() => {
    const flushPendingBell = () => {
      if (pendingChimeRef.current) {
        pendingChimeRef.current = false;
        playDoorbellArrivalSound();
      }
    };
    window.addEventListener('pointerdown', flushPendingBell, { passive: true });
    window.addEventListener('keydown', flushPendingBell, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', flushPendingBell);
      window.removeEventListener('keydown', flushPendingBell);
    };
  }, []);

  // Watch buyer orders for arrival bell + OTP trigger OR newly confirmed rider info popup
  useEffect(() => {
    // Priority 1: Rider arrived at drop location -> play bell chime & pop OTP box
    const newlyArrived = buyerOrders.find(
      (o) =>
        o.riderArrivedAtDrop === true &&
        o.status !== 'delivered' &&
        o.status !== 'cancelled' &&
        !seenArrivalIdsRef.current.has(o.id),
    );

    if (newlyArrived) {
      seenArrivalIdsRef.current.add(newlyArrived.id);
      setGeofenceBanner((prev) => (prev?.orderId === newlyArrived.id ? null : prev));
      playDoorbellArrivalSound();
      pendingChimeRef.current = true;
      window.setTimeout(() => {
        pendingChimeRef.current = false;
      }, 2500);
      setActiveAutoModal({ orderId: newlyArrived.id, mode: 'otp' });
      return;
    }

    // Priority 1.5: Rider entered 500m geofence radius -> gentle chime + floating proximity banner
    const newlyNearby = buyerOrders.find(
      (o) =>
        o.geofenceAlertSent === true &&
        !o.riderArrivedAtDrop &&
        o.status !== 'delivered' &&
        o.status !== 'cancelled' &&
        !seenGeofenceIdsRef.current.has(o.id),
    );
    if (newlyNearby) {
      seenGeofenceIdsRef.current.add(newlyNearby.id);
      const distMeters = Math.round(newlyNearby.geofenceDistanceMeters ?? 500);
      playGeofenceProximitySound();
      setGeofenceBanner({
        orderId: newlyNearby.id,
        orderNumber: newlyNearby.orderNumber,
        riderName: newlyNearby.deliveryBoyName || 'Your delivery rider',
        distanceMeters: distMeters,
        otp: newlyNearby.deliveryOtp,
      });
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(`Rider within ${formatDistanceCompact(distMeters) || '500 m'}!`, {
            body: `Order ${newlyNearby.orderNumber} is arriving soon${newlyNearby.deliveryOtp ? ` · OTP: ${newlyNearby.deliveryOtp}` : ''}.`,
            icon: '/pwa-192x192.png',
          });
        } catch {
          // Ignore notification constructor errors on restricted browsers
        }
      }
    }

    // Priority 2: Admin/Merchant confirmed order -> auto-open Rider Info & Live Location Popup
    if (popupCfg.enabled && popupCfg.autoOpenOnConfirm) {
      const newlyConfirmed = buyerOrders.find((o) => {
        if (
          !CONFIRMED_TRACKABLE_STATUSES.has(o.status) ||
          o.riderArrivedAtDrop ||
          o.hideRiderPopup
        ) {
          return false;
        }
        const key = `${o.id}:${o.status}:${o.deliveryBoyId || o.deliveryBoyName || o.courierPartner || 'partner'}`;
        return !seenConfirmedKeysRef.current.has(key);
      });

      if (newlyConfirmed) {
        const key = `${newlyConfirmed.id}:${newlyConfirmed.status}:${
          newlyConfirmed.deliveryBoyId ||
          newlyConfirmed.deliveryBoyName ||
          newlyConfirmed.courierPartner ||
          'partner'
        }`;
        seenConfirmedKeysRef.current.add(key);
        setActiveAutoModal((prev) =>
          prev?.mode === 'otp' ? prev : { orderId: newlyConfirmed.id, mode: 'rider' },
        );
      }
    }
  }, [buyerOrders, popupCfg.enabled, popupCfg.autoOpenOnConfirm]);

  const activeRequest = manualRequest || activeAutoModal;

  const targetOrder = useMemo(() => {
    if (!activeRequest) return null;
    return buyerOrders.find((o) => o.id === activeRequest.orderId) || null;
  }, [activeRequest, buyerOrders]);

  useEffect(() => {
    if (!targetOrder) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClearManualRequest();
        setActiveAutoModal(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [targetOrder, onClearManualRequest]);

  useEffect(() => {
    if (!activeRequest || activeRequest.mode !== 'otp' || !targetOrder?.deliveryOtp) {
      setOtpQrDataUrl('');
      return;
    }
    let active = true;
    const payload = `VYAPAR_OTP:${targetOrder.orderNumber}:${targetOrder.deliveryOtp}`;
    QRCode.toDataURL(payload, {
      width: 156,
      margin: 1,
      color: { dark: '#064e3b', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setOtpQrDataUrl(url);
      })
      .catch(() => {
        if (active) setOtpQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [activeRequest, targetOrder?.deliveryOtp, targetOrder?.orderNumber]);

  const geofenceBannerNode = geofenceBanner ? (
    <div
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 bg-sky-950 text-white border border-sky-700 rounded-xl shadow-xl p-3.5 flex items-start gap-3"
      role="status"
      aria-live="polite"
    >
      <div className="w-9 h-9 rounded-lg bg-sky-800 flex items-center justify-center shrink-0">
        <Navigation className="w-4 h-4 text-sky-200" />
      </div>
      <div className="min-w-0 flex-1 text-xs space-y-1">
        <p className="font-bold text-white leading-tight">
          Rider within {formatDistanceCompact(geofenceBanner.distanceMeters) || '500 m'}!
        </p>
        <p className="text-sky-200 leading-snug">
          {geofenceBanner.riderName} is approaching with Order{' '}
          <span className="font-mono font-semibold text-white">{geofenceBanner.orderNumber}</span>
          {geofenceBanner.otp ? ` · OTP: ${geofenceBanner.otp}` : ''}.
        </p>
        <div className="pt-1 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveAutoModal({ orderId: geofenceBanner.orderId, mode: 'rider' });
              setGeofenceBanner(null);
            }}
            className="px-2.5 py-1 bg-white text-sky-950 font-semibold rounded-md hover:bg-sky-50"
          >
            Track Live
          </button>
          <button
            type="button"
            onClick={() => setGeofenceBanner(null)}
            className="px-2 py-1 text-sky-200 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  ) : null;

  if (!activeRequest || !targetOrder) return geofenceBannerNode;

  const handleClose = () => {
    onClearManualRequest();
    setActiveAutoModal(null);
  };

  const mode = activeRequest.mode;
  const hasRiderCoords = isValidLatLng(targetOrder.riderLiveLat, targetOrder.riderLiveLng);
  const hasDropCoords = isValidLatLng(targetOrder.dropLat, targetOrder.dropLng);
  const hasPickupCoords = isValidLatLng(targetOrder.pickupLat, targetOrder.pickupLng);

  const riderMapsUrl = buildGoogleMapsDirectionsUrl({
    lat: hasRiderCoords
      ? targetOrder.riderLiveLat
      : hasPickupCoords
        ? targetOrder.pickupLat
        : undefined,
    lng: hasRiderCoords
      ? targetOrder.riderLiveLng
      : hasPickupCoords
        ? targetOrder.pickupLng
        : undefined,
    address: targetOrder.pickupAddress || settings.storeAddress,
  });

  const dropPinUrl = buildGoogleMapsPinUrl({
    lat: hasDropCoords ? targetOrder.dropLat : undefined,
    lng: hasDropCoords ? targetOrder.dropLng : undefined,
    address:
      targetOrder.dropFormattedAddress ||
      `${targetOrder.address}, ${targetOrder.city || ''}, ${targetOrder.state} ${targetOrder.pincode}`,
  });

  const riderDisplayName =
    targetOrder.deliveryBoyName ||
    targetOrder.courierPartner ||
    'Store Express Partner';

  const handleCopyOtp = async (otpText: string, orderId: string) => {
    try {
      await navigator.clipboard.writeText(otpText);
      setCopiedOtpOrderId(orderId);
      window.setTimeout(() => setCopiedOtpOrderId(null), 2000);
    } catch {
      // Ignore clipboard permission errors cleanly
    }
  };

  if (mode === 'otp') {
    const otpCode = targetOrder.deliveryOtp || '----';
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Delivery Boy Arrived Doorbell and OTP"
        className="fixed inset-0 z-[70] bg-stone-950/65 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
        onClick={handleClose}
      >
        <div
          className="bg-white border-2 border-emerald-700 rounded-2xl w-full max-w-[340px] sm:max-w-[360px] max-h-[calc(100dvh-1.5rem)] flex flex-col overflow-hidden shadow-2xl my-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="shrink-0 bg-gradient-to-r from-emerald-900 via-emerald-800 to-emerald-900 text-white px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-amber-400 text-stone-950 flex items-center justify-center shrink-0 shadow-sm">
                <BellRing className="w-4 h-4 sm:w-5 sm:h-5 animate-bell-ring" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300 truncate">
                  Doorbell Alert · Reached!
                </p>
                <h3 className="text-xs sm:text-sm font-bold leading-tight truncate">
                  Rider at Your Drop Location
                </h3>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close arrival OTP box"
              className="p-1 rounded-lg text-emerald-100 hover:bg-emerald-950/50 hover:text-white shrink-0"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-3.5 space-y-2.5 bg-[#F9F9F8]">
            <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-[11px] text-amber-950 space-y-0.5 leading-snug">
              <p className="font-bold">
                डिलीवरी बॉय आपके लोकेशन पर पहुँच गए हैं!
              </p>
              <p className="text-amber-900">
                Share this OTP with <strong>{riderDisplayName}</strong> to confirm handover.
              </p>
            </div>

            <div className="bg-white border-2 border-dashed border-emerald-700 rounded-xl p-3 sm:p-3.5 text-center space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 truncate">
                Handover OTP · {targetOrder.orderNumber}
              </p>
              <div className="flex items-center justify-center">
                <span className="font-mono text-3xl sm:text-[34px] font-extrabold tracking-[0.22em] leading-none text-emerald-950 tabular-nums select-all">
                  {otpCode}
                </span>
              </div>
              {otpQrDataUrl && (
                <div className="pt-1 flex flex-col items-center gap-1">
                  <img
                    src={otpQrDataUrl}
                    alt={`Scannable Delivery OTP QR code for order ${targetOrder.orderNumber}`}
                    className="w-20 h-20 sm:w-24 sm:h-24 rounded-lg border border-stone-200 bg-white p-1"
                  />
                  <p className="text-[10px] text-stone-500 leading-tight">
                    Scan QR for instant handover
                  </p>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => handleCopyOtp(otpCode, targetOrder.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-900 text-white text-[11px] font-semibold hover:bg-emerald-950"
                >
                  {copiedOtpOrderId === targetOrder.id ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedOtpOrderId === targetOrder.id ? 'Copied' : 'Copy OTP'}
                </button>
                <button
                  type="button"
                  onClick={() => playDoorbellArrivalSound()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-stone-800 text-[11px] font-semibold hover:bg-stone-50"
                >
                  <Volume2 className="w-3.5 h-3.5 text-emerald-800" />
                  Ring Again
                </button>
              </div>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl px-3 py-2 space-y-1 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-stone-500 shrink-0">Delivery Partner</span>
                <strong className="text-stone-900 truncate">{riderDisplayName}</strong>
              </div>
              {targetOrder.deliveryBoyVehicle && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-stone-500 shrink-0">Vehicle</span>
                  <span className="font-mono text-stone-800 truncate">{targetOrder.deliveryBoyVehicle}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 tabular-nums">
                <span className="text-stone-500 shrink-0">Balance Due</span>
                <strong className={targetOrder.balanceDue > 0 ? 'text-amber-700' : 'text-emerald-800'}>
                  {targetOrder.balanceDue > 0 ? formatINR(targetOrder.balanceDue) : 'Paid (₹0)'}
                </strong>
              </div>
            </div>

            {targetOrder.deliveryBoyPhone && (
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={`tel:${targetOrder.deliveryBoyPhone}`}
                  aria-label={`Call ${targetOrder.deliveryBoyPhone}`}
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 bg-stone-900 text-white text-[11px] font-semibold rounded-lg hover:bg-stone-800 whitespace-nowrap"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Call Rider</span>
                </a>
                <a
                  href={buildWhatsAppLink(
                    targetOrder.deliveryBoyPhone,
                    `Namaste ${riderDisplayName}, I am ready for order ${targetOrder.orderNumber}. My delivery OTP is ${otpCode}.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 py-2 px-2.5 bg-[#25D366] text-stone-950 text-[11px] font-bold rounded-lg hover:bg-[#1ebe5d] whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">WhatsApp</span>
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Priority 2: Order Confirmed Rider Info & Live Location Popup
  return (
    <>
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirmed Order Delivery Partner Details"
      className="fixed inset-0 z-[65] bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div
        className="bg-white border border-stone-200 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-stone-900 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-800 flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5 text-emerald-100" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wide">
                Order {targetOrder.orderNumber} · {targetOrder.status.replace(/_/g, ' ')}
              </p>
              <h3 className="text-sm sm:text-base font-bold leading-snug truncate">
                {popupCfg.customTitle || DEFAULT_POPUP_CONFIG.customTitle}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close delivery partner popup"
            className="p-1.5 text-stone-300 hover:text-white rounded-lg hover:bg-stone-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 bg-[#F9F9F8]">
          <p className="text-xs text-stone-700 leading-relaxed bg-white border border-stone-200 rounded-xl p-3.5">
            {popupCfg.customMessage || DEFAULT_POPUP_CONFIG.customMessage}
          </p>

          <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="text-[11px] text-stone-500 block">Assigned Delivery Partner</span>
                <strong className="text-sm text-stone-900">{riderDisplayName}</strong>
              </div>
              {popupCfg.showVehicleInfo && targetOrder.deliveryBoyVehicle && (
                <span className="px-2.5 py-1 rounded-md bg-stone-100 border border-stone-200 font-mono text-[11px] font-semibold text-stone-800">
                  {targetOrder.deliveryBoyVehicle}
                </span>
              )}
            </div>

            {popupCfg.showContactNumber && (
              <div className="pt-2 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] text-stone-500 block">Rider Contact Number</span>
                  <strong className="font-mono text-stone-900">
                    {targetOrder.deliveryBoyPhone || `+${settings.whatsappNumber}`}
                  </strong>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`tel:${targetOrder.deliveryBoyPhone || settings.whatsappNumber}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-stone-900 text-white rounded-lg font-semibold hover:bg-stone-800"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    Call
                  </a>
                  <a
                    href={buildWhatsAppLink(
                      targetOrder.deliveryBoyPhone || settings.whatsappNumber,
                      `Namaste ${riderDisplayName}, checking on my order ${targetOrder.orderNumber}.`,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-900 text-white rounded-lg font-semibold hover:bg-emerald-950"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                </div>
              </div>
            )}

            {popupCfg.showLiveLocation && (
              <div className="pt-2 border-t border-stone-100 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-stone-800 inline-flex items-center gap-1">
                    <LocateFixed className="w-3.5 h-3.5 text-emerald-800" />
                    Rider Live GPS Location
                  </span>
                  <span className="font-mono text-[11px] text-stone-500">
                    {hasRiderCoords
                      ? `${targetOrder.riderLiveLat!.toFixed(5)}, ${targetOrder.riderLiveLng!.toFixed(5)}`
                      : hasPickupCoords
                        ? `${targetOrder.pickupLat!.toFixed(5)}, ${targetOrder.pickupLng!.toFixed(5)} (Hub)`
                        : 'Acquiring live GPS'}
                  </span>
                </div>
                {targetOrder.riderLiveUpdatedAt && (
                  <p className="text-[11px] text-stone-500">
                    Last GPS ping: {new Date(targetOrder.riderLiveUpdatedAt).toLocaleTimeString('en-IN')}
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <a
                    href={riderMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    Track Rider in Google Maps
                    <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={dropPinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border border-stone-300 bg-white text-stone-800 font-semibold rounded-lg hover:bg-stone-50"
                  >
                    <MapPin className="w-3.5 h-3.5 text-amber-700" />
                    My Drop Pin
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 flex items-center justify-between gap-3 text-xs">
            <div className="min-w-0">
              <p className="font-semibold text-emerald-950 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                Live Drop Location Sharing
              </p>
              <p className="text-[11px] text-emerald-800">
                Shared with delivery boy &amp; merchant until order handover.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onToggleLiveTrackingConsent(!liveTrackingConsent)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 border ${
                liveTrackingConsent
                  ? 'bg-emerald-900 text-white border-emerald-900'
                  : 'bg-white text-stone-700 border-stone-300'
              }`}
            >
              {liveTrackingConsent ? 'Sharing On' : 'Paused'}
            </button>
          </div>
        </div>
      </div>
    </div>
      {geofenceBannerNode}
    </>
  );
};
