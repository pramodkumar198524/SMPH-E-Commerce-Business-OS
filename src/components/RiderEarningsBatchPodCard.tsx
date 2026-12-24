import React, { useMemo, useState } from 'react';
import { Banknote, CheckCircle2, CheckSquare, Loader2, Wallet } from 'lucide-react';
import type { Order, OrderStatus } from '../types/commerce';
import { formatINR, parseOrderDate } from '../utils/commerceHelpers';
import { notifyError, notifySuccess } from '../utils/feedbackToast';
import { useAppLang } from '../utils/i18n';

const RIDER_DROP_RATE_KEY = 'vyaparbazaar_rider_drop_rate_v1';

interface RiderEarningsBatchPodCardProps {
  assignedOrders: Order[];
  riderLabel: string;
  onMarkOrderDelivered: (
    order: Order,
    nextStatus: OrderStatus,
    collectCod: boolean,
    note?: string,
  ) => Promise<void>;
}

export const RiderEarningsBatchPodCard: React.FC<RiderEarningsBatchPodCardProps> = ({
  assignedOrders,
  riderLabel,
  onMarkOrderDelivered,
}) => {
  const [lang] = useAppLang();
  const hi = lang === 'hi';
  const [perDropRate, setPerDropRate] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem(RIDER_DROP_RATE_KEY));
      return Number.isFinite(saved) && saved >= 0 ? saved : 35;
    } catch {
      return 35;
    }
  });
  const [batchOpen, setBatchOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [recipientNote, setRecipientNote] = useState('');
  const [collectCod, setCollectCod] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);

  const activeDeliveries = useMemo(
    () => assignedOrders.filter((o) => o.status !== 'delivered' && o.status !== 'cancelled'),
    [assignedOrders],
  );

  const stats = useMemo(() => {
    const deliveredToday = assignedOrders.filter((o) => {
      if (o.status !== 'delivered') return false;
      return parseOrderDate(o.updatedAt || o.createdAt).toISOString().slice(0, 10) === todayStr;
    });
    const codCollectedToday = deliveredToday
      .filter((o) => o.paymentMethod === 'cod' || o.paymentMethod === 'partial')
      .reduce((s, o) => s + (o.amountPaid || o.grandTotal || 0), 0);
    const totalKmToday = deliveredToday.reduce((s, o) => s + (Number(o.distanceKm) || 0), 0);
    const dropPayout = deliveredToday.length * perDropRate;
    const distanceBonus = Math.round(totalKmToday * 4);
    return {
      deliveredCount: deliveredToday.length,
      codCollectedToday,
      totalKmToday: Number(totalKmToday.toFixed(1)),
      dropPayout,
      distanceBonus,
      totalEarned: dropPayout + distanceBonus,
    };
  }, [assignedOrders, todayStr, perDropRate]);

  const handleRateChange = (val: number) => {
    const clean = Math.max(0, Math.min(500, val || 0));
    setPerDropRate(clean);
    try {
      window.localStorage.setItem(RIDER_DROP_RATE_KEY, String(clean));
    } catch {
      // ignore storage errors
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleBatchDeliver = async () => {
    const targets = activeDeliveries.filter((o) => selectedIds.includes(o.id));
    if (targets.length === 0) return;
    setSubmitting(true);
    let ok = 0;
    try {
      const noteText =
        recipientNote.trim() ||
        (hi
          ? `बैच POD कन्फर्म (${riderLabel}) — ${targets.length} पैकेज डिलीवर`
          : `Batch POD confirmed (${riderLabel}) — ${targets.length} package(s) delivered`);
      for (const order of targets) {
        const hasCodDue =
          collectCod &&
          (order.paymentMethod === 'cod' || order.paymentMethod === 'partial') &&
          (order.balanceDue || 0) > 0;
        await onMarkOrderDelivered(order, 'delivered', hasCodDue, noteText);
        ok += 1;
      }
      setSelectedIds([]);
      setRecipientNote('');
      setBatchOpen(false);
      notifySuccess(
        hi
          ? `${ok} ऑर्डर सफलतापूर्वक डिलीवर मार्क हो गए।`
          : `Marked ${ok} order(s) as delivered with shared POD proof.`,
      );
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Batch delivery failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-800 shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-stone-900">
              {hi ? 'आज की कमाई और बैच डिलीवरी प्रूफ' : 'Today’s Earnings & Batch Delivery Proof'}
            </p>
            <p className="text-[11px] text-stone-500 tabular-nums">
              {stats.deliveredCount} {hi ? 'डिलीवर' : 'delivered'} · {stats.totalKmToday} km · COD{' '}
              {formatINR(stats.codCollectedToday)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs font-extrabold tabular-nums">
            <Banknote className="w-3.5 h-3.5 text-emerald-700" />
            {hi ? 'कमाई:' : 'Earned:'} {formatINR(stats.totalEarned)}
          </div>
          {activeDeliveries.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                setBatchOpen((v) => !v);
                if (!batchOpen && selectedIds.length === 0) {
                  setSelectedIds(activeDeliveries.slice(0, 5).map((o) => o.id));
                }
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold whitespace-nowrap"
            >
              <CheckSquare className="w-3.5 h-3.5" />
              {batchOpen
                ? hi
                  ? 'बैच POD बंद करें'
                  : 'Hide Batch POD'
                : hi
                  ? `बैच POD (${activeDeliveries.length})`
                  : `Batch POD (${activeDeliveries.length})`}
            </button>
          )}
        </div>
      </div>

      {/* Compact earnings breakdown row */}
      <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums">
        <div className="p-2 rounded-lg bg-stone-50 border border-stone-200 flex items-center justify-between gap-1">
          <span className="text-stone-500">{hi ? 'प्रति ड्रॉप ₹' : 'Rate/Drop ₹'}</span>
          <input
            type="number"
            min={0}
            max={500}
            value={perDropRate}
            onChange={(e) => handleRateChange(Number(e.target.value))}
            className="w-12 px-1 py-0.5 rounded border border-stone-300 bg-white text-right font-mono font-bold text-stone-900"
          />
        </div>
        <div className="p-2 rounded-lg bg-stone-50 border border-stone-200 flex items-center justify-between gap-1">
          <span className="text-stone-500">{hi ? 'ड्रॉप पे' : 'Drop Pay'}</span>
          <strong className="text-stone-900">{formatINR(stats.dropPayout)}</strong>
        </div>
        <div className="p-2 rounded-lg bg-stone-50 border border-stone-200 flex items-center justify-between gap-1">
          <span className="text-stone-500">{hi ? 'दूरी बोनस' : 'Dist. Bonus'}</span>
          <strong className="text-emerald-800">{formatINR(stats.distanceBonus)}</strong>
        </div>
      </div>

      {/* Expandable 1-Tap Batch POD panel */}
      {batchOpen && activeDeliveries.length >= 2 && (
        <div className="p-3 rounded-lg bg-amber-50/60 border border-amber-200 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-amber-950">
              {hi
                ? 'एक साथ डिलीवर करने के लिए पैकेज चुनें:'
                : 'Select packages to close together with shared proof:'}
            </span>
            <button
              type="button"
              onClick={() =>
                setSelectedIds(
                  selectedIds.length === activeDeliveries.length
                    ? []
                    : activeDeliveries.map((o) => o.id),
                )
              }
              className="text-[11px] font-semibold text-emerald-900 underline"
            >
              {selectedIds.length === activeDeliveries.length
                ? hi
                  ? 'सब हटाएँ'
                  : 'Clear all'
                : hi
                  ? 'सब चुनें'
                  : 'Select all'}
            </button>
          </div>

          <div className="max-h-40 overflow-y-auto space-y-1.5">
            {activeDeliveries.map((o) => {
              const checked = selectedIds.includes(o.id);
              return (
                <label
                  key={o.id}
                  className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer ${
                    checked ? 'bg-white border-emerald-500' : 'bg-white/70 border-stone-200'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSelect(o.id)}
                    className="rounded border-stone-300 text-emerald-800"
                  />
                  <span className="font-mono font-bold text-stone-900">{o.orderNumber}</span>
                  <span className="text-stone-700 truncate flex-1">{o.customerName}</span>
                  {o.balanceDue > 0 && (
                    <span className="text-[10px] font-bold text-amber-900 whitespace-nowrap">
                      COD {formatINR(o.balanceDue)}
                    </span>
                  )}
                </label>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={recipientNote}
              onChange={(e) => setRecipientNote(e.target.value)}
              placeholder={
                hi
                  ? 'प्राप्तकर्ता / प्रूफ नोट (वैकल्पिक)'
                  : 'Recipient / proof note (optional)'
              }
              className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
            />
            <label className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 text-xs font-medium text-stone-800 cursor-pointer">
              <input
                type="checkbox"
                checked={collectCod}
                onChange={(e) => setCollectCod(e.target.checked)}
                className="rounded border-stone-300 text-emerald-800"
              />
              {hi ? 'COD कैश मिला मार्क करें' : 'Mark COD cash collected'}
            </label>
          </div>

          <button
            type="button"
            disabled={submitting || selectedIds.length === 0}
            onClick={() => void handleBatchDeliver()}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold disabled:opacity-40"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            {hi
              ? `${selectedIds.length} ऑर्डर डिलीवर मार्क करें`
              : `Mark ${selectedIds.length} Package(s) Delivered`}
          </button>
        </div>
      )}
    </div>
  );
};
