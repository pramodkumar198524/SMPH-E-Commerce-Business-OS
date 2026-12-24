import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Banknote,
  CheckCircle2,
  FileSpreadsheet,
  MessageCircle,
  Printer,
  X,
} from 'lucide-react';
import type { DeliveryBoy, Order, PublicStoreSettings } from '../types/commerce';
import {
  buildWhatsAppLink,
  exportRiderCodSettlementCsv,
  formatINR,
  parseOrderDate,
} from '../utils/commerceHelpers';
import { notifySuccess } from '../utils/feedbackToast';
import {
  buildDailyClosingSlipText,
  COD_SETTLED_EVENT,
  getTodayIsoDate,
  loadSettledCodRiderIds,
  saveSettledCodRiderIds,
} from '../utils/quickCommerceOps';

interface CodClosingSlipModalProps {
  open: boolean;
  deliveryBoys: DeliveryBoy[];
  orders: Order[];
  settings: PublicStoreSettings;
  lang: 'en' | 'hi';
  onClose: () => void;
}

export const CodClosingSlipModal: React.FC<CodClosingSlipModalProps> = ({
  open,
  deliveryBoys,
  orders,
  settings,
  lang,
  onClose,
}) => {
  const hi = lang === 'hi';
  const todayStr = getTodayIsoDate();
  const [settledIds, setSettledIds] = useState<string[]>(() => loadSettledCodRiderIds(todayStr));

  useEffect(() => {
    if (!open) return;
    setSettledIds(loadSettledCodRiderIds(todayStr));
  }, [open, todayStr]);

  useEffect(() => {
    const sync = () => setSettledIds(loadSettledCodRiderIds(todayStr));
    window.addEventListener(COD_SETTLED_EVENT, sync);
    return () => window.removeEventListener(COD_SETTLED_EVENT, sync);
  }, [todayStr]);

  const toggleHandover = (riderId: string, riderName: string) => {
    const next = settledIds.includes(riderId)
      ? settledIds.filter((id) => id !== riderId)
      : [...settledIds, riderId];
    setSettledIds(next);
    saveSettledCodRiderIds(todayStr, next);
    const nowSettled = next.includes(riderId);
    notifySuccess(
      hi
        ? `${riderName}: कैश हैंडओवर ${nowSettled ? 'कन्फर्म' : 'पेंडिंग'} मार्क हुआ।`
        : `${riderName}: Cash handover marked ${nowSettled ? 'confirmed' : 'pending'}.`,
    );
  };

  const summary = useMemo(() => {
    const todayOrders = orders.filter((o) => {
      if (o.status === 'cancelled') return false;
      return parseOrderDate(o.createdAt || o.updatedAt).toISOString().slice(0, 10) === todayStr;
    });
    const codOrders = todayOrders.filter(
      (o) => o.paymentMethod === 'cod' || o.paymentMethod === 'partial',
    );
    const prepaidTotal = todayOrders
      .filter((o) => o.paymentMethod === 'online')
      .reduce((s, o) => s + (o.grandTotal || 0), 0);

    const rows = deliveryBoys.map((boy) => {
      const assigned = orders.filter(
        (o) => o.deliveryBoyId === boy.id || (boy.name && o.deliveryBoyName === boy.name),
      );
      const deliveredToday = assigned.filter((o) => {
        if (o.status !== 'delivered') return false;
        return parseOrderDate(o.updatedAt || o.createdAt).toISOString().slice(0, 10) === todayStr;
      });
      const activeOrders = assigned.filter(
        (o) => !['delivered', 'cancelled', 'returned', 'refunded'].includes(o.status),
      );
      const codCollectedToday = deliveredToday
        .filter((o) => o.paymentMethod === 'cod' || o.paymentMethod === 'partial')
        .reduce((s, o) => s + (o.amountPaid || o.grandTotal || 0), 0);
      const pendingCodDue = activeOrders
        .filter((o) => o.paymentMethod === 'cod' || o.paymentMethod === 'partial')
        .reduce((s, o) => s + (o.balanceDue || 0), 0);

      return {
        id: boy.id,
        riderName: boy.name,
        phone: boy.phone,
        zone: boy.zone,
        activeOrders: activeOrders.length,
        deliveredCount: deliveredToday.length,
        codCollectedToday,
        pendingCodDue,
        settled: settledIds.includes(boy.id),
      };
    });

    const totalCollected = rows.reduce((s, r) => s + r.codCollectedToday, 0);
    const totalPending = rows.reduce((s, r) => s + r.pendingCodDue, 0);

    return {
      totalOrders: todayOrders.length,
      codOrdersCount: codOrders.length,
      prepaidTotal,
      rows,
      totalCollected,
      totalPending,
    };
  }, [orders, deliveryBoys, todayStr, settledIds]);

  const slipText = useMemo(
    () =>
      buildDailyClosingSlipText({
        storeName: settings.storeName,
        dateStr: todayStr,
        rows: summary.rows,
        totalOrders: summary.totalOrders,
        codOrdersCount: summary.codOrdersCount,
        prepaidTotal: summary.prepaidTotal,
        totalCollected: summary.totalCollected,
        totalPending: summary.totalPending,
        lang,
      }),
    [settings.storeName, todayStr, summary, lang],
  );

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[93] flex items-center justify-center p-3 sm:p-4 bg-stone-950/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl border-2 border-emerald-500 overflow-hidden">
        <div className="bg-gradient-to-r from-emerald-950 to-teal-900 text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-400/20 flex items-center justify-center">
              <Banknote className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold">
                {hi ? 'COD कैश हैंडओवर और दैनिक क्लोजिंग स्लिप' : 'COD Cash Handover & Daily Closing Slip'}
              </h2>
              <p className="text-[11px] text-emerald-200 font-mono">{todayStr}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/15"
            aria-label={hi ? 'बंद करें' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-4">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs tabular-nums">
            <div className="p-3 rounded-xl border border-stone-200 bg-stone-50">
              <p className="text-stone-500">{hi ? 'आज के ऑर्डर' : 'Orders Today'}</p>
              <p className="text-base font-extrabold text-stone-900 mt-0.5">
                {summary.totalOrders}{' '}
                <span className="text-[10px] font-semibold text-stone-500">
                  ({summary.codOrdersCount} COD)
                </span>
              </p>
            </div>
            <div className="p-3 rounded-xl border border-blue-200 bg-blue-50/70">
              <p className="text-blue-700">{hi ? 'ऑनलाइन / प्रीपेड' : 'Prepaid / Online'}</p>
              <p className="text-base font-extrabold text-blue-950 mt-0.5">
                {formatINR(summary.prepaidTotal)}
              </p>
            </div>
            <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50">
              <p className="text-emerald-700">{hi ? 'COD प्राप्त' : 'COD Collected'}</p>
              <p className="text-base font-extrabold text-emerald-950 mt-0.5">
                {formatINR(summary.totalCollected)}
              </p>
            </div>
            <div className="p-3 rounded-xl border border-amber-200 bg-amber-50">
              <p className="text-amber-700">{hi ? 'राइडर के पास बाकी' : 'Pending Cash'}</p>
              <p className="text-base font-extrabold text-amber-950 mt-0.5">
                {formatINR(summary.totalPending)}
              </p>
            </div>
          </div>

          {/* Rider Handover Confirmation List */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-stone-500">
              {hi ? 'राइडर कैश हैंडओवर कन्फर्मेशन' : 'Rider Cash Handover Confirmation'}
            </h3>
            {summary.rows.length === 0 ? (
              <p className="text-xs text-stone-500 py-6 text-center border border-dashed border-stone-200 rounded-xl">
                {hi ? 'कोई डिलीवरी राइडर उपलब्ध नहीं है।' : 'No delivery riders registered yet.'}
              </p>
            ) : (
              summary.rows.map((r) => (
                <div
                  key={r.id}
                  className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                    r.settled
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : 'bg-white border-stone-200'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-stone-900">{r.riderName}</p>
                    <p className="text-[11px] text-stone-500 tabular-nums">
                      {hi ? 'डिलीवरी:' : 'Delivered:'} {r.deliveredCount} ·{' '}
                      {hi ? 'प्राप्त:' : 'Collected:'}{' '}
                      <strong className="text-emerald-900">{formatINR(r.codCollectedToday)}</strong>
                      {r.pendingCodDue > 0 && (
                        <>
                          {' '}· {hi ? 'बाकी:' : 'Due:'}{' '}
                          <strong className="text-amber-800">{formatINR(r.pendingCodDue)}</strong>
                        </>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleHandover(r.id, r.riderName)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold whitespace-nowrap border ${
                      r.settled
                        ? 'bg-emerald-800 text-white border-emerald-900 hover:bg-emerald-900'
                        : 'bg-white text-stone-800 border-stone-300 hover:bg-stone-50'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {r.settled
                      ? hi
                        ? 'हैंडओवर कन्फर्म ✓'
                        : 'Handover Confirmed'
                      : hi
                        ? 'कैश मिला मार्क करें'
                        : 'Confirm Handover'}
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Closing Slip Preview */}
          <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
            <p className="text-[10px] font-bold uppercase tracking-wide text-stone-500 mb-1.5">
              {hi ? 'क्लोजिंग स्लिप प्रीव्यू' : 'Closing Slip Summary'}
            </p>
            <pre className="text-[11px] text-stone-800 whitespace-pre-wrap font-mono leading-relaxed">
              {slipText}
            </pre>
          </div>
        </div>

        <div className="p-4 border-t border-stone-200 bg-stone-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => exportRiderCodSettlementCsv(summary.rows, todayStr)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-800 text-xs font-semibold"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-800" />
            CSV
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold"
            >
              <Printer className="w-3.5 h-3.5" />
              {hi ? 'स्लिप प्रिंट करें' : 'Print Slip'}
            </button>
            <a
              href={buildWhatsAppLink(settings.whatsappNumber, slipText)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {hi ? 'WhatsApp क्लोजिंग स्लिप' : 'Send Slip on WhatsApp'}
            </a>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
