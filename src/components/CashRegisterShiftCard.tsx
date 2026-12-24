import React, { useMemo, useState } from 'react';
import { Banknote, CheckCircle2, Download, Lock, Unlock } from 'lucide-react';
import {
  CashRegisterShift,
  ExpenseEntry,
  Order,
  PublicStoreSettings,
  RiderLedgerEntry,
} from '../types/commerce';
import {
  downloadCashShiftPdf,
  formatINR,
  parseOrderDate,
} from '../utils/commerceHelpers';

interface CashRegisterShiftCardProps {
  orders: Order[];
  expenses: ExpenseEntry[];
  riderLedgerEntries: RiderLedgerEntry[];
  shifts: CashRegisterShift[];
  settings: PublicStoreSettings;
  onSaveShift: (payload: {
    id?: string;
    dateStr: string;
    openingFloat: number;
    expectedCash: number;
    countedCash?: number;
    variance?: number;
    status: 'open' | 'closed';
    note?: string;
    openedAtIso: string;
    closedAtIso?: string;
  }) => Promise<boolean>;
}

export function CashRegisterShiftCard({
  orders,
  expenses,
  riderLedgerEntries,
  shifts,
  settings,
  onSaveShift,
}: CashRegisterShiftCardProps) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const activeShift = useMemo(
    () => shifts.find((s) => s.dateStr === selectedDate) || null,
    [shifts, selectedDate],
  );

  const [openingInput, setOpeningInput] = useState('1000');
  const [countedInput, setCountedInput] = useState('');
  const [shiftNote, setShiftNote] = useState('');
  const [saving, setSaving] = useState(false);

  const dayMetrics = useMemo(() => {
    const cashSales = orders
      .filter((o) => {
        if (o.status === 'cancelled' || o.status === 'returned' || o.status === 'refunded') {
          return false;
        }
        const d = parseOrderDate(o.createdAt).toISOString().slice(0, 10);
        if (d !== selectedDate) return false;
        return o.channel === 'pos' && (o.paymentMethod === 'cod' || o.paymentMethod === 'partial');
      })
      .reduce((s, o) => s + (o.amountPaid || 0), 0);

    const cashCodSettled = riderLedgerEntries
      .filter(
        (r) =>
          r.dateStr === selectedDate &&
          r.entryType === 'cod_settlement' &&
          r.mode === 'cash',
      )
      .reduce((s, r) => s + r.amount, 0);

    const cashExpenses = expenses
      .filter((e) => e.dateStr === selectedDate && e.mode === 'cash')
      .reduce((s, e) => s + e.amount, 0);

    const cashRiderOut = riderLedgerEntries
      .filter(
        (r) =>
          r.dateStr === selectedDate &&
          (r.entryType === 'cash_advance' || r.entryType === 'fuel_allowance') &&
          r.mode === 'cash',
      )
      .reduce((s, r) => s + r.amount, 0);

    const openingFloat = activeShift ? activeShift.openingFloat : Math.max(0, Number(openingInput) || 0);
    const expectedCash = Number(
      (openingFloat + cashSales + cashCodSettled - cashExpenses - cashRiderOut).toFixed(2),
    );

    return { cashSales, cashCodSettled, cashExpenses, cashRiderOut, openingFloat, expectedCash };
  }, [orders, expenses, riderLedgerEntries, selectedDate, activeShift, openingInput]);

  const countedNumeric = countedInput.trim() !== '' ? Math.max(0, Number(countedInput) || 0) : null;
  const liveVariance =
    countedNumeric !== null
      ? Number((countedNumeric - dayMetrics.expectedCash).toFixed(2))
      : activeShift?.variance ?? null;

  const handleOpenShift = async () => {
    const floatVal = Math.max(0, Number(openingInput) || 0);
    setSaving(true);
    try {
      await onSaveShift({
        id: activeShift?.id || `shift_${selectedDate}`,
        dateStr: selectedDate,
        openingFloat: Number(floatVal.toFixed(2)),
        expectedCash: Number(
          (
            floatVal +
            dayMetrics.cashSales +
            dayMetrics.cashCodSettled -
            dayMetrics.cashExpenses -
            dayMetrics.cashRiderOut
          ).toFixed(2),
        ),
        status: 'open',
        note: shiftNote.trim(),
        openedAtIso: activeShift?.openedAtIso || new Date().toISOString(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCloseShift = async () => {
    if (!activeShift) return;
    const counted = countedNumeric !== null ? countedNumeric : dayMetrics.expectedCash;
    const variance = Number((counted - dayMetrics.expectedCash).toFixed(2));
    setSaving(true);
    try {
      await onSaveShift({
        id: activeShift.id,
        dateStr: selectedDate,
        openingFloat: activeShift.openingFloat,
        expectedCash: dayMetrics.expectedCash,
        countedCash: Number(counted.toFixed(2)),
        variance,
        status: 'closed',
        note: shiftNote.trim() || activeShift.note || '',
        openedAtIso: activeShift.openedAtIso,
        closedAtIso: new Date().toISOString(),
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePdf = () => {
    downloadCashShiftPdf({
      settings,
      dateStr: selectedDate,
      openingFloat: dayMetrics.openingFloat,
      cashSales: dayMetrics.cashSales,
      cashCodSettled: dayMetrics.cashCodSettled,
      cashExpenses: dayMetrics.cashExpenses,
      cashRiderOut: dayMetrics.cashRiderOut,
      expectedCash: dayMetrics.expectedCash,
      countedCash: activeShift?.countedCash ?? (countedNumeric ?? undefined),
      variance: activeShift?.variance ?? (liveVariance ?? undefined),
      status: activeShift?.status || 'open',
      note: shiftNote.trim() || activeShift?.note,
    });
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
      <div className="px-5 py-3.5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Banknote className="w-4 h-4 text-emerald-800 shrink-0" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-stone-900">
                Daily Cash Register Shift Summary
              </h3>
              {activeShift && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                    activeShift.status === 'closed'
                      ? 'bg-stone-100 text-stone-700'
                      : 'bg-emerald-100 text-emerald-900'
                  }`}
                >
                  {activeShift.status === 'closed' ? (
                    <Lock className="w-3 h-3" />
                  ) : (
                    <Unlock className="w-3 h-3" />
                  )}
                  {activeShift.status}
                </span>
              )}
            </div>
            <p className="text-[11px] text-stone-500">
              Opening float + cash sales + COD handovers − cash expenses &amp; rider cash out.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              setSelectedDate(e.target.value || todayStr);
              setCountedInput('');
              setShiftNote('');
            }}
            aria-label="Shift date"
            className="px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded-lg bg-white"
          />
          <button
            type="button"
            onClick={handlePdf}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-stone-300 bg-white text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-emerald-800" />
            Shift PDF
          </button>
        </div>
      </div>

      {/* Live Drawer Breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-stone-100 border-b border-stone-200 text-xs tabular-nums">
        <div className="p-3.5">
          <p className="text-[11px] text-stone-500">Opening Float</p>
          <p className="text-sm font-bold text-stone-900 mt-0.5">{formatINR(dayMetrics.openingFloat)}</p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] text-stone-500">POS Cash Sales</p>
          <p className="text-sm font-bold text-emerald-900 mt-0.5">+{formatINR(dayMetrics.cashSales)}</p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] text-stone-500">Rider COD Cash</p>
          <p className="text-sm font-bold text-emerald-900 mt-0.5">+{formatINR(dayMetrics.cashCodSettled)}</p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] text-stone-500">Cash Expenses</p>
          <p className="text-sm font-bold text-amber-800 mt-0.5">−{formatINR(dayMetrics.cashExpenses)}</p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] text-stone-500">Rider Cash Out</p>
          <p className="text-sm font-bold text-amber-800 mt-0.5">−{formatINR(dayMetrics.cashRiderOut)}</p>
        </div>
        <div className="p-3.5 bg-emerald-50/40">
          <p className="text-[11px] text-emerald-900 font-medium">Expected Drawer</p>
          <p className="text-sm font-bold text-emerald-950 mt-0.5">{formatINR(dayMetrics.expectedCash)}</p>
        </div>
      </div>

      {/* Controls */}
      <div className="p-4 bg-stone-50/60 flex flex-wrap items-end justify-between gap-3 text-xs">
        {!activeShift ? (
          <div className="flex flex-wrap items-end gap-2.5 w-full">
            <div>
              <label className="block text-stone-500 mb-1">Opening Cash Float (₹)</label>
              <input
                type="number"
                min={0}
                step="1"
                value={openingInput}
                onChange={(e) => setOpeningInput(e.target.value)}
                className="w-32 px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white font-mono"
              />
            </div>
            <div className="flex-1 min-w-[180px]">
              <label className="block text-stone-500 mb-1">Note (optional)</label>
              <input
                value={shiftNote}
                onChange={(e) => setShiftNote(e.target.value)}
                placeholder="e.g. Morning counter float"
                className="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white"
              />
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleOpenShift}
              className="px-4 py-1.5 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
            >
              {saving ? 'Opening...' : 'Open Shift'}
            </button>
          </div>
        ) : activeShift.status === 'open' ? (
          <div className="flex flex-wrap items-end gap-2.5 w-full">
            <div>
              <label className="block text-stone-500 mb-1">Counted Drawer Cash (₹)</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={countedInput}
                onChange={(e) => setCountedInput(e.target.value)}
                placeholder={String(dayMetrics.expectedCash)}
                className="w-36 px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white font-mono"
              />
            </div>
            <div className="flex-1 min-w-[180px]">
              <label className="block text-stone-500 mb-1">Closing Note (optional)</label>
              <input
                value={shiftNote}
                onChange={(e) => setShiftNote(e.target.value)}
                placeholder="Cash handed over / safe drop note"
                className="w-full px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white"
              />
            </div>
            {countedNumeric !== null && (
              <span
                className={`px-2.5 py-1.5 rounded-lg font-mono font-semibold tabular-nums ${
                  liveVariance === 0
                    ? 'bg-emerald-100 text-emerald-900'
                    : (liveVariance || 0) > 0
                      ? 'bg-blue-50 text-blue-900'
                      : 'bg-rose-50 text-rose-700'
                }`}
              >
                {liveVariance === 0
                  ? 'Balanced'
                  : (liveVariance || 0) > 0
                    ? `Excess ${formatINR(liveVariance || 0)}`
                    : `Short ${formatINR(Math.abs(liveVariance || 0))}`}
              </span>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={handleCloseShift}
              className="px-4 py-1.5 bg-stone-900 text-white font-semibold rounded-lg hover:bg-stone-800 disabled:opacity-50 whitespace-nowrap"
            >
              {saving ? 'Closing...' : 'Close Shift'}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 w-full tabular-nums">
            <div className="inline-flex items-center gap-2 text-emerald-900 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Shift closed · Counted:{' '}
                <strong>{formatINR(activeShift.countedCash ?? 0)}</strong> · Variance:{' '}
                <strong
                  className={
                    (activeShift.variance || 0) < 0 ? 'text-rose-700' : 'text-emerald-900'
                  }
                >
                  {(activeShift.variance || 0) === 0
                    ? 'Balanced (₹0)'
                    : (activeShift.variance || 0) > 0
                      ? `Excess ${formatINR(activeShift.variance || 0)}`
                      : `Short ${formatINR(Math.abs(activeShift.variance || 0))}`}
                </strong>
                {activeShift.note ? ` · ${activeShift.note}` : ''}
              </span>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleOpenShift}
              className="text-xs font-semibold text-stone-600 hover:text-stone-900 underline whitespace-nowrap"
            >
              Reopen Shift
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
