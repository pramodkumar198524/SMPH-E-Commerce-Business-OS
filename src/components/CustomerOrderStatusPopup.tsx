import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  ExternalLink,
  PackageCheck,
  Truck,
  X,
} from 'lucide-react';
import type { Order, PublicStoreSettings } from '../types/commerce';
import { formatINR } from '../utils/commerceCore';
import {
  buildOrderTrackUrl,
  normalizeOrderSuccessAutomationConfig,
  type OrderStatusPopupStage,
  type OrderSuccessAutomationConfig,
  playSoftStatusChime,
  resolveOrderTemplateText,
} from '../utils/orderSuccessAutomation';

interface CustomerOrderStatusPopupProps {
  order: Order | null;
  stage: OrderStatusPopupStage | null;
  settings: PublicStoreSettings;
  configOverride?: OrderSuccessAutomationConfig | null;
  isPreview?: boolean;
  onTrackOrder: (orderNumber: string) => void;
  onClose: () => void;
}

const STEPS: { id: string; label: string }[] = [
  { id: 'placed', label: 'Placed' },
  { id: 'confirmed', label: 'Accepted' },
  { id: 'shipped', label: 'Dispatched' },
  { id: 'delivered', label: 'Delivered' },
];

export const CustomerOrderStatusPopup: React.FC<CustomerOrderStatusPopupProps> = ({
  order,
  stage,
  settings,
  configOverride,
  isPreview = false,
  onTrackOrder,
  onClose,
}) => {
  const cfg = normalizeOrderSuccessAutomationConfig(
    configOverride ?? settings.orderSuccessAutomationConfig,
  );
  const [qrUrl, setQrUrl] = useState('');

  useEffect(() => {
    if (!order || !stage) return;
    if (cfg.playChimeOnStatusPopup) {
      playSoftStatusChime();
    }
    const trackUrl = buildOrderTrackUrl(order.orderNumber);
    void QRCode.toDataURL(trackUrl, {
      width: 180,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#064e3b', light: '#ffffff' },
    })
      .then(setQrUrl)
      .catch(() => setQrUrl(''));
  }, [order?.id, stage, cfg.playChimeOnStatusPopup]);

  useEffect(() => {
    if (!order || !stage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [order, stage, onClose]);

  if (!order || !stage) return null;

  const stageCfg =
    stage === 'confirmed'
      ? cfg.acceptedPopup
      : stage === 'shipped'
        ? cfg.shippedPopup
        : cfg.deliveredPopup;

  const title = resolveOrderTemplateText(stageCfg.title, order, settings.storeName);
  const message = resolveOrderTemplateText(stageCfg.message, order, settings.storeName);
  const buttonLabel = resolveOrderTemplateText(stageCfg.buttonLabel, order, settings.storeName);

  const activeStepIdx = stage === 'confirmed' ? 1 : stage === 'shipped' ? 2 : 3;

  const accentBg =
    stage === 'delivered'
      ? 'from-emerald-950 via-emerald-800 to-green-800 border-emerald-500'
      : stage === 'shipped'
        ? 'from-sky-950 via-sky-900 to-blue-900 border-sky-400'
        : 'from-teal-950 via-emerald-900 to-teal-800 border-teal-400';

  const Icon =
    stage === 'delivered' ? PackageCheck : stage === 'shipped' ? Truck : CheckCircle2;

  return createPortal(
    <div
      className="fixed inset-0 z-[91] flex items-center justify-center p-3 sm:p-4 bg-stone-950/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-status-popup-title"
    >
      <div
        className={`w-full max-w-md rounded-3xl bg-white shadow-2xl overflow-hidden border-2 animate-in zoom-in-95 duration-200 ${
          stage === 'delivered'
            ? 'border-emerald-500'
            : stage === 'shipped'
              ? 'border-sky-500'
              : 'border-teal-500'
        }`}
      >
        {/* Header */}
        <div className={`bg-gradient-to-r ${accentBg} text-white px-5 py-4 flex items-start justify-between gap-3`}>
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-amber-400 text-emerald-950 flex items-center justify-center shrink-0 shadow-md">
              <Icon className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/20 text-white">
                  {order.orderNumber}
                </span>
                {isPreview && (
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-400 text-emerald-950">
                    PREVIEW
                  </span>
                )}
              </div>
              <h2
                id="order-status-popup-title"
                className="text-lg font-extrabold leading-tight mt-1"
              >
                {title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* 4-Step Progress Bar */}
          <div className="grid grid-cols-4 gap-1 text-center">
            {STEPS.map((step, idx) => {
              const done = idx <= activeStepIdx;
              return (
                <div key={step.id} className="space-y-1">
                  <div
                    className={`h-1.5 rounded-full transition-all ${
                      done ? 'bg-emerald-600' : 'bg-stone-200'
                    }`}
                  />
                  <span
                    className={`block text-[10px] font-bold ${
                      done ? 'text-emerald-900' : 'text-stone-400'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="text-sm text-stone-700 leading-relaxed">{message}</p>

          <div className="flex items-center gap-3 p-3 rounded-2xl bg-stone-50 border border-stone-200">
            {qrUrl && stage !== 'delivered' && (
              <img
                src={qrUrl}
                alt="Track QR"
                className="w-16 h-16 rounded-lg border border-stone-200 bg-white shrink-0"
              />
            )}
            <div className="min-w-0 flex-1 text-xs space-y-0.5">
              <p className="font-bold text-stone-900 truncate">{order.customerName}</p>
              <p className="text-stone-600">
                {order.items.length} item{order.items.length === 1 ? '' : 's'} ·{' '}
                <strong className="text-stone-900">{formatINR(order.grandTotal)}</strong>
              </p>
              {(order.courierPartner || order.deliveryBoyName) && (
                <p className="text-sky-800 font-semibold truncate">
                  {order.deliveryBoyName
                    ? `Rider: ${order.deliveryBoyName}${order.deliveryBoyPhone ? ` (${order.deliveryBoyPhone})` : ''}`
                    : `Courier: ${order.courierPartner}${order.awbNumber ? ` · AWB ${order.awbNumber}` : ''}`}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                onTrackOrder(order.orderNumber);
                onClose();
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-sm font-extrabold"
            >
              <ExternalLink className="w-4 h-4" />
              {buttonLabel}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-3 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-sm font-semibold text-stone-700"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
