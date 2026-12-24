import React, { useMemo, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Fuel,
  Plus,
  ReceiptText,
  Scale,
  Trash2,
  Wallet,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  DeliveryBoy,
  Order,
  PublicStoreSettings,
  RiderLedgerEntry,
  RiderLedgerEntryType,
} from '../types/commerce';
import {
  buildRiderLedgerEntryReceiptPayload,
  downloadMonthlyRiderPayoutPdf,
  downloadRiderSettlementReceiptPdf,
  formatINR,
  parseOrderDate,
} from '../utils/commerceHelpers';

interface RiderLedgerPanelProps {
  deliveryBoys: DeliveryBoy[];
  orders: Order[];
  ledgerEntries: RiderLedgerEntry[];
  settings: PublicStoreSettings;
  onAddEntry: (payload: {
    rider: DeliveryBoy;
    entryType: RiderLedgerEntryType;
    amount: number;
    mode: 'cash' | 'upi' | 'bank';
    dateStr: string;
    note: string;
  }) => Promise<boolean>;
  onDeleteEntry: (entryId: string) => Promise<void>;
}

const ENTRY_TYPE_META: Record<
  RiderLedgerEntryType,
  { label: string; short: string; colorClass: string }
> = {
  cash_advance: {
    label: 'Cash Advance',
    short: 'Advance',
    colorClass: 'text-amber-800',
  },
  fuel_allowance: {
    label: 'Fuel Allowance',
    short: 'Fuel',
    colorClass: 'text-blue-800',
  },
  cod_settlement: {
    label: 'COD Settlement',
    short: 'COD Settled',
    colorClass: 'text-emerald-900',
  },
};

export function RiderLedgerPanel({
  deliveryBoys,
  orders,
  ledgerEntries,
  settings,
  onAddEntry,
  onDeleteEntry,
}: RiderLedgerPanelProps) {
  const todayStr = new Date().toISOString().slice(0, 10);

  const [selectedRiderId, setSelectedRiderId] = useState<string>('all');
  const [range, setRange] = useState<'7d' | '30d' | 'all'>('30d');
  const [typeFilter, setTypeFilter] = useState<'all' | RiderLedgerEntryType>('all');
  const [reconcileDate, setReconcileDate] = useState<string>(todayStr);
  const [payoutMonth, setPayoutMonth] = useState<string>(todayStr.slice(0, 7));
  const [ratePerDelivery, setRatePerDelivery] = useState<string>('35');

  // Form state
  const [formRiderId, setFormRiderId] = useState<string>(deliveryBoys[0]?.id || '');
  const [entryType, setEntryType] = useState<RiderLedgerEntryType>('cod_settlement');
  const [amount, setAmount] = useState<string>('');
  const [mode, setMode] = useState<'cash' | 'upi' | 'bank'>('cash');
  const [dateStr, setDateStr] = useState<string>(todayStr);
  const [note, setNote] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const effectiveFormRider =
    deliveryBoys.find((b) => b.id === formRiderId) ||
    deliveryBoys.find((b) => b.id === selectedRiderId) ||
    deliveryBoys[0];

  const riderSummaries = useMemo(() => {
    return deliveryBoys.map((boy) => {
      const entries = ledgerEntries.filter((e) => e.riderId === boy.id);
      const advances = entries
        .filter((e) => e.entryType === 'cash_advance')
        .reduce((s, e) => s + e.amount, 0);
      const fuel = entries
        .filter((e) => e.entryType === 'fuel_allowance')
        .reduce((s, e) => s + e.amount, 0);
      const settled = entries
        .filter((e) => e.entryType === 'cod_settlement')
        .reduce((s, e) => s + e.amount, 0);

      const assignedOrders = orders.filter(
        (o) =>
          o.deliveryBoyId === boy.id ||
          (boy.name && o.deliveryBoyName === boy.name),
      );
      const codDeliveredTotal = assignedOrders
        .filter(
          (o) =>
            o.status === 'delivered' &&
            (o.paymentMethod === 'cod' || o.paymentMethod === 'partial'),
        )
        .reduce((s, o) => s + (o.amountPaid || o.grandTotal || 0), 0);

      const codDeliveredToday = assignedOrders
        .filter((o) => {
          if (o.status !== 'delivered') return false;
          if (o.paymentMethod !== 'cod' && o.paymentMethod !== 'partial') return false;
          const d = parseOrderDate(o.updatedAt || o.createdAt).toISOString().slice(0, 10);
          return d === todayStr;
        })
        .reduce((s, o) => s + (o.amountPaid || o.grandTotal || 0), 0);

      const netRecoverable = Math.max(0, codDeliveredTotal + advances - settled);

      return {
        boy,
        advances,
        fuel,
        settled,
        codDeliveredTotal,
        codDeliveredToday,
        netRecoverable,
        entriesCount: entries.length,
      };
    });
  }, [deliveryBoys, ledgerEntries, orders, todayStr]);

  const kpis = useMemo(() => {
    return riderSummaries.reduce(
      (acc, r) => ({
        advances: acc.advances + r.advances,
        fuel: acc.fuel + r.fuel,
        settled: acc.settled + r.settled,
        pending: acc.pending + r.netRecoverable,
      }),
      { advances: 0, fuel: 0, settled: 0, pending: 0 },
    );
  }, [riderSummaries]);

  const dailyHandoverRows = useMemo(() => {
    return deliveryBoys.map((boy) => {
      const codDelivered = orders
        .filter((o) => {
          const matchesRider =
            o.deliveryBoyId === boy.id ||
            (boy.name && o.deliveryBoyName === boy.name);
          if (!matchesRider || o.status !== 'delivered') return false;
          if (o.paymentMethod !== 'cod' && o.paymentMethod !== 'partial') return false;
          const d = parseOrderDate(o.updatedAt || o.createdAt).toISOString().slice(0, 10);
          return d === reconcileDate;
        })
        .reduce((s, o) => s + (o.amountPaid || o.grandTotal || 0), 0);

      const dayEntries = ledgerEntries.filter(
        (e) => e.riderId === boy.id && e.dateStr === reconcileDate,
      );
      const cashAdvance = dayEntries
        .filter((e) => e.entryType === 'cash_advance')
        .reduce((s, e) => s + e.amount, 0);
      const fuelPaid = dayEntries
        .filter((e) => e.entryType === 'fuel_allowance')
        .reduce((s, e) => s + e.amount, 0);
      const deposited = dayEntries
        .filter((e) => e.entryType === 'cod_settlement')
        .reduce((s, e) => s + e.amount, 0);

      const totalCashInHand = Number((codDelivered + cashAdvance).toFixed(2));
      const variance = Number((totalCashInHand - deposited).toFixed(2));
      const hasActivity = totalCashInHand > 0 || deposited > 0 || fuelPaid > 0;

      return {
        boy,
        codDelivered,
        cashAdvance,
        fuelPaid,
        totalCashInHand,
        deposited,
        variance,
        hasActivity,
      };
    });
  }, [deliveryBoys, orders, ledgerEntries, reconcileDate]);

  const dailyTotals = useMemo(
    () =>
      dailyHandoverRows.reduce(
        (acc, r) => ({
          codDelivered: acc.codDelivered + r.codDelivered,
          cashAdvance: acc.cashAdvance + r.cashAdvance,
          fuelPaid: acc.fuelPaid + r.fuelPaid,
          totalCashInHand: acc.totalCashInHand + r.totalCashInHand,
          deposited: acc.deposited + r.deposited,
          variance: acc.variance + r.variance,
        }),
        {
          codDelivered: 0,
          cashAdvance: 0,
          fuelPaid: 0,
          totalCashInHand: 0,
          deposited: 0,
          variance: 0,
        },
      ),
    [dailyHandoverRows],
  );

  const handleExportDailyHandoverExcel = () => {
    const sheetRows = dailyHandoverRows.map((r) => ({
      Date: reconcileDate,
      Rider: r.boy.name,
      Zone: r.boy.zone,
      COD_Delivered: Number(r.codDelivered.toFixed(2)),
      Cash_Advance: Number(r.cashAdvance.toFixed(2)),
      Fuel_Paid: Number(r.fuelPaid.toFixed(2)),
      Total_Cash_In_Hand: Number(r.totalCashInHand.toFixed(2)),
      Deposited_Settled: Number(r.deposited.toFixed(2)),
      Variance_Short_Or_Excess: Number(r.variance.toFixed(2)),
      Status:
        r.variance > 0
          ? 'SHORTFALL'
          : r.variance < 0
            ? 'EXCESS'
            : r.hasActivity
              ? 'RECONCILED'
              : 'NO_ACTIVITY',
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetRows), 'Daily_Handover');
    const safeStore = (settings.storeName || 'Store').replace(/[^a-z0-9-_]+/gi, '-');
    XLSX.writeFile(wb, `${safeStore}-Rider-Handover-${reconcileDate}.xlsx`);
  };

  const handlePrefillHandoverDeposit = (boy: DeliveryBoy, shortfall: number) => {
    setFormRiderId(boy.id);
    setSelectedRiderId(boy.id);
    setEntryType('cod_settlement');
    setDateStr(reconcileDate);
    setMode('cash');
    setAmount(String(Math.round(shortfall * 100) / 100));
    setNote(`Daily cash handover reconciliation (${reconcileDate})`);
    setFormError('');
    const el = document.getElementById('rider-ledger-form');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const filteredEntries = useMemo(() => {
    const cutoff =
      range === 'all'
        ? 0
        : Date.now() - (range === '7d' ? 7 : 30) * 24 * 60 * 60 * 1000;
    return ledgerEntries
      .filter((e) => {
        if (selectedRiderId !== 'all' && e.riderId !== selectedRiderId) return false;
        if (typeFilter !== 'all' && e.entryType !== typeFilter) return false;
        if (cutoff > 0) {
          const entryTime = new Date(`${e.dateStr}T00:00:00`).getTime();
          if (Number.isFinite(entryTime) && entryTime < cutoff) return false;
        }
        return true;
      })
      .sort((a, b) => b.dateStr.localeCompare(a.dateStr));
  }, [ledgerEntries, selectedRiderId, typeFilter, range]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!effectiveFormRider) {
      setFormError('Add a delivery rider first in the Delivery Boy App tab.');
      return;
    }
    const numericAmt = Number(amount);
    if (!Number.isFinite(numericAmt) || numericAmt <= 0) {
      setFormError('Enter a valid amount greater than zero.');
      return;
    }
    setSaving(true);
    try {
      const ok = await onAddEntry({
        rider: effectiveFormRider,
        entryType,
        amount: Number(numericAmt.toFixed(2)),
        mode,
        dateStr: /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : todayStr,
        note: note.trim(),
      });
      if (ok) {
        setAmount('');
        setNote('');
      } else {
        setFormError('Could not save entry. Ensure the rider exists in Cloud Firestore.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleFillTodayCod = () => {
    if (!effectiveFormRider) return;
    const summary = riderSummaries.find((s) => s.boy.id === effectiveFormRider.id);
    if (!summary) return;
    setEntryType('cod_settlement');
    setDateStr(todayStr);
    const suggested =
      summary.codDeliveredToday > 0
        ? summary.codDeliveredToday
        : summary.netRecoverable;
    setAmount(suggested > 0 ? String(Math.round(suggested * 100) / 100) : '');
    setNote(
      summary.codDeliveredToday > 0
        ? `Daily COD handover (${todayStr})`
        : 'Pending COD settlement',
    );
  };

  const handleExportExcel = () => {
    const rows = filteredEntries.map((e) => ({
      Date: e.dateStr,
      Rider: e.riderName,
      Type: ENTRY_TYPE_META[e.entryType].label,
      Mode: e.mode.toUpperCase(),
      Amount_INR: Number(e.amount.toFixed(2)),
      Note: e.note || '',
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(rows.length ? rows : [{ Note: 'No entries found' }]),
      'Rider_Ledger',
    );
    const summaryRows = riderSummaries.map((r) => ({
      Rider: r.boy.name,
      Zone: r.boy.zone,
      Phone: r.boy.phone,
      Cash_Advances: Number(r.advances.toFixed(2)),
      Fuel_Allowances: Number(r.fuel.toFixed(2)),
      COD_Collected_Total: Number(r.codDeliveredTotal.toFixed(2)),
      COD_Settled: Number(r.settled.toFixed(2)),
      Net_Recoverable: Number(r.netRecoverable.toFixed(2)),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Rider_Summary');
    const safeStore = (settings.storeName || 'Store').replace(/[^a-z0-9-_]+/gi, '-');
    XLSX.writeFile(wb, `${safeStore}-Rider-Ledger-${todayStr}.xlsx`);
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(24, 24, 27);
    doc.text(`${settings.storeName} — Rider Ledger Statement`, 40, 44);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(82, 82, 91);
    const riderLabel =
      selectedRiderId === 'all'
        ? 'All Riders'
        : deliveryBoys.find((b) => b.id === selectedRiderId)?.name || selectedRiderId;
    doc.text(
      `Rider: ${riderLabel}  |  Range: ${range.toUpperCase()}  |  Generated: ${new Date().toLocaleDateString('en-IN')}`,
      40,
      60,
    );

    const body = filteredEntries.map((e, i) => [
      String(i + 1),
      e.dateStr,
      e.riderName,
      ENTRY_TYPE_META[e.entryType].label,
      e.mode.toUpperCase(),
      e.note || '-',
      formatINR(e.amount),
    ]);

    autoTable(doc, {
      startY: 74,
      head: [['#', 'Date', 'Rider', 'Type', 'Mode', 'Note', 'Amount']],
      body: body.length ? body : [['-', '-', '-', 'No entries', '-', '-', '-']],
      theme: 'striped',
      headStyles: { fillColor: [6, 78, 59], fontSize: 8.5 },
      styles: { fontSize: 8, cellPadding: 5 },
      columnStyles: { 6: { halign: 'right' } },
    });

    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 240;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(24, 24, 27);
    doc.text(
      `Advances: ${formatINR(kpis.advances)}   |   Fuel Paid: ${formatINR(kpis.fuel)}   |   COD Settled: ${formatINR(kpis.settled)}   |   Pending Recoverable: ${formatINR(kpis.pending)}`,
      40,
      Math.min(790, finalY + 26),
    );
    doc.save(`Rider-Ledger-${todayStr}.pdf`);
  };

  const handleExportMonthlyPayoutPdf = () => {
    const rate = Math.max(0, Number(ratePerDelivery) || 0);
    const monthPrefix = /^\d{4}-\d{2}$/.test(payoutMonth) ? payoutMonth : todayStr.slice(0, 7);
    const rows = deliveryBoys.map((boy) => {
      const deliveredOrders = orders.filter((o) => {
        const matchesRider =
          o.deliveryBoyId === boy.id || (boy.name && o.deliveryBoyName === boy.name);
        if (!matchesRider || o.status !== 'delivered') return false;
        const d = parseOrderDate(o.updatedAt || o.createdAt).toISOString().slice(0, 7);
        return d === monthPrefix;
      }).length;

      const monthEntries = ledgerEntries.filter(
        (e) => e.riderId === boy.id && e.dateStr.slice(0, 7) === monthPrefix,
      );
      const fuelPaid = monthEntries
        .filter((e) => e.entryType === 'fuel_allowance')
        .reduce((s, e) => s + e.amount, 0);
      const advancesDeducted = monthEntries
        .filter((e) => e.entryType === 'cash_advance')
        .reduce((s, e) => s + e.amount, 0);
      const deliveryEarnings = Number((deliveredOrders * rate).toFixed(2));
      const netPayable = Number((deliveryEarnings + fuelPaid - advancesDeducted).toFixed(2));

      return {
        riderName: boy.name,
        zone: boy.zone,
        phone: boy.phone,
        deliveredOrders,
        ratePerDelivery: rate,
        deliveryEarnings,
        fuelPaid,
        advancesDeducted,
        netPayable,
      };
    });

    downloadMonthlyRiderPayoutPdf({
      settings,
      monthStr: monthPrefix,
      ratePerDelivery: rate,
      rows,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-stone-900">
            Rider Ledger — Advances, Fuel &amp; COD Settlements
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Track cash advances, fuel allowances, and daily COD handovers per delivery rider in real time.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 bg-white border border-stone-200 rounded-lg px-2 py-1">
            <input
              type="month"
              value={payoutMonth}
              onChange={(e) => setPayoutMonth(e.target.value || todayStr.slice(0, 7))}
              aria-label="Payout sheet month"
              className="text-xs font-mono text-stone-800 bg-transparent outline-none"
            />
            <span className="text-stone-300">|</span>
            <label className="inline-flex items-center gap-1 text-[11px] text-stone-500 whitespace-nowrap">
              ₹/order
              <input
                type="number"
                min={0}
                step="1"
                value={ratePerDelivery}
                onChange={(e) => setRatePerDelivery(e.target.value)}
                aria-label="Per delivery rate in rupees"
                className="w-12 px-1.5 py-0.5 border border-stone-200 rounded font-mono text-xs text-stone-900 bg-stone-50"
              />
            </label>
            <button
              type="button"
              onClick={handleExportMonthlyPayoutPdf}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-stone-900 text-white text-xs font-semibold rounded hover:bg-stone-800 whitespace-nowrap"
            >
              <Download className="w-3 h-3" />
              Monthly Payout PDF
            </button>
          </div>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-emerald-800" />
            Statement PDF
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Export Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-amber-700" />
            Cash Advances Given
          </p>
          <p className="text-xl font-bold text-stone-900 mt-1">{formatINR(kpis.advances)}</p>
          <p className="text-[11px] text-stone-500 mt-0.5">Recoverable from riders</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500 flex items-center gap-1.5">
            <Fuel className="w-3.5 h-3.5 text-blue-700" />
            Fuel Allowances Paid
          </p>
          <p className="text-xl font-bold text-blue-900 mt-1">{formatINR(kpis.fuel)}</p>
          <p className="text-[11px] text-stone-500 mt-0.5">Delivery operating expense</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500 flex items-center gap-1.5">
            <Banknote className="w-3.5 h-3.5 text-emerald-800" />
            COD Cash Settled
          </p>
          <p className="text-xl font-bold text-emerald-900 mt-1">{formatINR(kpis.settled)}</p>
          <p className="text-[11px] text-stone-500 mt-0.5">Handed over to store</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-xs text-stone-500">Pending Balance with Riders</p>
          <p className="text-xl font-bold text-amber-700 mt-1">{formatINR(kpis.pending)}</p>
          <p className="text-[11px] text-stone-500 mt-0.5">COD + advances minus settled</p>
        </div>
      </div>

      {/* Daily Rider Cash Collection Handover Summary Table */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Scale className="w-4 h-4 text-emerald-800 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-stone-900">
                Daily Rider Cash Collection Handover Summary
              </h3>
              <p className="text-[11px] text-stone-500 tabular-nums">
                Cash in hand (COD delivered + cash advances) vs. deposited settlements for {reconcileDate}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={reconcileDate}
              onChange={(e) => setReconcileDate(e.target.value || todayStr)}
              aria-label="Reconciliation date"
              className="px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded-lg bg-white text-stone-800"
            />
            <button
              type="button"
              onClick={handleExportDailyHandoverExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-stone-300 text-stone-800 text-xs font-semibold rounded-lg hover:bg-stone-50 whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-800" />
              Export Handover (.xlsx)
            </button>
          </div>
        </div>

        {dailyHandoverRows.length === 0 ? (
          <div className="p-6 text-center text-xs text-stone-400">
            Add delivery riders in the Delivery Boy App tab to reconcile daily cash handovers.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-stone-500 text-left">
                  <th className="py-2.5 px-4 font-medium">Rider / Zone</th>
                  <th className="py-2.5 px-3 font-medium text-right">COD Delivered</th>
                  <th className="py-2.5 px-3 font-medium text-right">Cash Advance</th>
                  <th className="py-2.5 px-3 font-medium text-right">Total Cash in Hand</th>
                  <th className="py-2.5 px-3 font-medium text-right">Deposited</th>
                  <th className="py-2.5 px-3 font-medium text-right">Variance</th>
                  <th className="py-2.5 px-4 font-medium text-right">Reconcile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 tabular-nums">
                {dailyHandoverRows.map((row) => (
                  <tr key={row.boy.id} className={row.variance > 0 ? 'bg-amber-50/30' : undefined}>
                    <td className="py-2.5 px-4">
                      <p className="font-semibold text-stone-900">{row.boy.name}</p>
                      <p className="text-[11px] text-stone-500">
                        {row.boy.zone}
                        {row.fuelPaid > 0 ? ` · Fuel ${formatINR(row.fuelPaid)}` : ''}
                      </p>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-stone-800 whitespace-nowrap">
                      {formatINR(row.codDelivered)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-amber-800 whitespace-nowrap">
                      {formatINR(row.cashAdvance)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold text-stone-900 whitespace-nowrap">
                      {formatINR(row.totalCashInHand)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-emerald-900 whitespace-nowrap">
                      {formatINR(row.deposited)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono font-semibold whitespace-nowrap ${
                        row.variance > 0
                          ? 'text-rose-700'
                          : row.variance < 0
                            ? 'text-emerald-800'
                            : 'text-stone-500'
                      }`}
                    >
                      {row.variance > 0
                        ? `Short ${formatINR(row.variance)}`
                        : row.variance < 0
                          ? `Excess ${formatINR(Math.abs(row.variance))}`
                          : formatINR(0)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {row.variance > 0 ? (
                          <button
                            type="button"
                            onClick={() => handlePrefillHandoverDeposit(row.boy, row.variance)}
                            className="px-2.5 py-1 bg-emerald-900 text-white text-[11px] font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
                          >
                            Deposit {formatINR(row.variance)}
                          </button>
                        ) : row.hasActivity ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Reconciled
                          </span>
                        ) : (
                          <span className="text-[11px] text-stone-400">No activity</span>
                        )}
                        {row.hasActivity && (
                          <button
                            type="button"
                            onClick={() =>
                              downloadRiderSettlementReceiptPdf({
                                settings,
                                riderName: row.boy.name,
                                riderPhone: row.boy.phone,
                                riderZone: row.boy.zone,
                                dateStr: reconcileDate,
                                receiptNo: `HND-${reconcileDate.replace(/-/g, '')}-${row.boy.id.slice(-4).toUpperCase()}`,
                                entryTypeLabel: 'Daily Cash Handover Reconciliation',
                                mode: 'cash',
                                amount: row.deposited,
                                note: row.variance > 0 ? `Pending shortfall: ${formatINR(row.variance)}` : 'Balanced handover',
                                summary: {
                                  codDelivered: row.codDelivered,
                                  cashAdvance: row.cashAdvance,
                                  fuelPaid: row.fuelPaid,
                                  totalCashInHand: row.totalCashInHand,
                                  deposited: row.deposited,
                                  variance: row.variance,
                                },
                              })
                            }
                            title="Download printable handover receipt PDF"
                            aria-label={`Download handover receipt PDF for ${row.boy.name}`}
                            className="p-1.5 border border-stone-200 bg-white text-stone-700 rounded-lg hover:bg-stone-50 hover:text-emerald-900"
                          >
                            <ReceiptText className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-stone-50 border-t border-stone-200 font-semibold text-stone-900 tabular-nums">
                  <td className="py-2.5 px-4">Daily Total</td>
                  <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                    {formatINR(dailyTotals.codDelivered)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-amber-800 whitespace-nowrap">
                    {formatINR(dailyTotals.cashAdvance)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                    {formatINR(dailyTotals.totalCashInHand)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono text-emerald-900 whitespace-nowrap">
                    {formatINR(dailyTotals.deposited)}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono whitespace-nowrap ${
                      dailyTotals.variance > 0
                        ? 'text-rose-700'
                        : dailyTotals.variance < 0
                          ? 'text-emerald-800'
                          : 'text-stone-600'
                    }`}
                  >
                    {dailyTotals.variance > 0
                      ? `Short ${formatINR(dailyTotals.variance)}`
                      : dailyTotals.variance < 0
                        ? `Excess ${formatINR(Math.abs(dailyTotals.variance))}`
                        : 'Balanced'}
                  </td>
                  <td className="py-2.5 px-4 text-right text-[11px] text-stone-500">
                    {dailyHandoverRows.filter((r) => r.variance > 0).length} pending
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Rider Balance Roster */}
        <div className="lg:col-span-4 bg-white border border-stone-200 rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
            <h3 className="text-sm font-semibold text-stone-900">
              Riders ({deliveryBoys.length})
            </h3>
            <button
              type="button"
              onClick={() => setSelectedRiderId('all')}
              className={`text-xs font-semibold ${
                selectedRiderId === 'all' ? 'text-emerald-900 underline' : 'text-stone-500 hover:text-stone-900'
              }`}
            >
              Show All
            </button>
          </div>
          {riderSummaries.length === 0 ? (
            <p className="text-xs text-stone-400 py-6 text-center">
              No riders yet. Add a delivery boy inside the Delivery Boy App tab.
            </p>
          ) : (
            <div className="space-y-2 max-h-[520px] overflow-y-auto pr-0.5">
              {riderSummaries.map((r) => {
                const isSelected = selectedRiderId === r.boy.id;
                return (
                  <button
                    key={r.boy.id}
                    type="button"
                    onClick={() => {
                      setSelectedRiderId(r.boy.id);
                      setFormRiderId(r.boy.id);
                    }}
                    className={`w-full text-left p-3 rounded-lg border transition-colors ${
                      isSelected
                        ? 'border-emerald-900 bg-emerald-50/40'
                        : 'border-stone-200 hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-stone-900 truncate">{r.boy.name}</p>
                        <p className="text-[11px] text-stone-500 truncate">
                          {r.boy.zone} · {r.boy.phone}
                        </p>
                      </div>
                      <div className="text-right tabular-nums shrink-0">
                        <p
                          className={`text-xs font-bold ${
                            r.netRecoverable > 0 ? 'text-amber-800' : 'text-emerald-900'
                          }`}
                        >
                          {formatINR(r.netRecoverable)}
                        </p>
                        <p className="text-[10px] text-stone-500">
                          {r.netRecoverable > 0 ? 'Due' : 'Clear'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 pt-2 border-t border-stone-100 grid grid-cols-3 gap-1 text-[10px] tabular-nums text-stone-600">
                      <span>Adv: {formatINR(r.advances)}</span>
                      <span>Fuel: {formatINR(r.fuel)}</span>
                      <span className="text-right">COD: {formatINR(r.codDeliveredToday)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Record Entry Form + History Table */}
        <div className="lg:col-span-8 space-y-5">
          <form
            id="rider-ledger-form"
            onSubmit={handleSubmit}
            className="bg-white border border-stone-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-stone-900 inline-flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-emerald-800" />
                Record Rider Transaction
              </h3>
              <button
                type="button"
                onClick={handleFillTodayCod}
                className="text-xs font-semibold text-emerald-900 hover:underline whitespace-nowrap"
              >
                Auto-fill Today&apos;s COD
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-stone-500 mb-1">Rider</label>
                <select
                  value={effectiveFormRider?.id || ''}
                  onChange={(e) => setFormRiderId(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                >
                  {deliveryBoys.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-stone-500 mb-1">Entry Type</label>
                <select
                  value={entryType}
                  onChange={(e) => setEntryType(e.target.value as RiderLedgerEntryType)}
                  className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                >
                  <option value="cod_settlement">COD Settlement (Received)</option>
                  <option value="cash_advance">Cash Advance (Given)</option>
                  <option value="fuel_allowance">Fuel Allowance (Expense)</option>
                </select>
              </div>
              <div>
                <label className="block text-stone-500 mb-1">Amount (₹)</label>
                <input
                  required
                  type="number"
                  min={1}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="500"
                  className="w-full px-3 py-2 font-mono border border-stone-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-stone-500 mb-1">Payment Mode</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'cash' | 'upi' | 'bank')}
                  className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="bank">Bank Transfer</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-end">
              <div className="sm:col-span-3">
                <label className="block text-stone-500 mb-1">Date</label>
                <input
                  type="date"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-200 rounded-lg font-mono"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-stone-500 mb-1">Note / Reference</label>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. 42 km petrol slip, morning cash float, shift handover..."
                  className="w-full px-3 py-2 border border-stone-200 rounded-lg"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={saving || deliveryBoys.length === 0}
                  className="w-full py-2 px-4 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
                >
                  {saving ? 'Saving...' : 'Save Entry'}
                </button>
              </div>
            </div>

            {formError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {formError}
              </p>
            )}
          </form>

          {/* Ledger Table */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-stone-900">
                Ledger Entries ({filteredEntries.length})
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as 'all' | RiderLedgerEntryType)
                  }
                  aria-label="Filter by entry type"
                  className="px-2.5 py-1 border border-stone-200 rounded-lg bg-white text-stone-700"
                >
                  <option value="all">All Types</option>
                  <option value="cash_advance">Cash Advances</option>
                  <option value="fuel_allowance">Fuel Allowances</option>
                  <option value="cod_settlement">COD Settlements</option>
                </select>
                <div className="inline-flex items-center gap-0.5 p-0.5 bg-stone-100 rounded-lg">
                  {(['7d', '30d', 'all'] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRange(r)}
                      className={`px-2 py-1 rounded font-semibold ${
                        range === r ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600'
                      }`}
                    >
                      {r === 'all' ? 'All' : r.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredEntries.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-400">
                No rider ledger entries match this filter. Record an advance, fuel allowance, or COD settlement above.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-stone-50 border-b border-stone-200 text-stone-500 text-left">
                      <th className="py-2.5 px-4 font-medium">Date</th>
                      <th className="py-2.5 px-3 font-medium">Rider</th>
                      <th className="py-2.5 px-3 font-medium">Type</th>
                      <th className="py-2.5 px-3 font-medium">Note</th>
                      <th className="py-2.5 px-3 font-medium">Mode</th>
                      <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                      <th className="py-2.5 px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 tabular-nums">
                    {filteredEntries.map((entry) => {
                      const meta = ENTRY_TYPE_META[entry.entryType];
                      return (
                        <tr key={entry.id}>
                          <td className="py-2.5 px-4 font-mono text-stone-600 whitespace-nowrap">
                            {entry.dateStr}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-stone-900 whitespace-nowrap">
                            {entry.riderName}
                          </td>
                          <td className={`py-2.5 px-3 font-semibold whitespace-nowrap ${meta.colorClass}`}>
                            {meta.short}
                          </td>
                          <td className="py-2.5 px-3 text-stone-600 max-w-[200px] truncate">
                            {entry.note || '—'}
                          </td>
                          <td className="py-2.5 px-3 uppercase font-mono text-stone-500">
                            {entry.mode}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono font-semibold text-stone-900 whitespace-nowrap">
                            {formatINR(entry.amount)}
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            {confirmDeleteId === entry.id ? (
                              <span className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteEntry(entry.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="text-rose-700 font-semibold hover:underline"
                                >
                                  Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="text-stone-500 hover:underline"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const boy = deliveryBoys.find((b) => b.id === entry.riderId);
                                    downloadRiderSettlementReceiptPdf(
                                      buildRiderLedgerEntryReceiptPayload(
                                        entry,
                                        settings,
                                        boy?.phone,
                                        boy?.zone,
                                      ),
                                    );
                                  }}
                                  title="Print Settlement Receipt PDF"
                                  aria-label={`Download receipt PDF for ${entry.id}`}
                                  className="p-1 text-stone-500 hover:text-emerald-900"
                                >
                                  <ReceiptText className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(entry.id)}
                                  aria-label={`Delete ledger entry ${entry.id}`}
                                  className="p-1 text-stone-400 hover:text-rose-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
