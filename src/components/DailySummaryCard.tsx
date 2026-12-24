import React, { useMemo, useState } from 'react';
import { Check, Copy, FileDown, MessageCircle, CalendarDays } from 'lucide-react';
import {
  Customer,
  EmiPlan,
  ExpenseEntry,
  Order,
  Product,
  PublicStoreSettings,
} from '../types/commerce';
import {
  buildWhatsAppLink,
  DailySummaryData,
  downloadDailySummaryPdf,
  formatINR,
  parseOrderDate,
} from '../utils/commerceHelpers';

interface DailySummaryCardProps {
  orders: Order[];
  expenses: ExpenseEntry[];
  customers: Customer[];
  products: Product[];
  emiPlans?: EmiPlan[];
  settings: PublicStoreSettings;
}

export const DailySummaryCard: React.FC<DailySummaryCardProps> = ({
  orders,
  expenses,
  customers,
  products,
  emiPlans = [],
  settings,
}) => {
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [targetPhone, setTargetPhone] = useState(settings.whatsappNumber || '');
  const [copied, setCopied] = useState(false);

  const summary = useMemo<DailySummaryData>(() => {
    const dayOrders = orders.filter((o) => {
      if (o.status === 'cancelled') return false;
      const d = parseOrderDate(o.createdAt);
      if (Number.isNaN(d.getTime())) return false;
      return d.toISOString().slice(0, 10) === dateStr;
    });
    const dayExpenses = expenses.filter((e) => e.dateStr === dateStr);
    const grossSales = dayOrders.reduce((s, o) => s + Number(o.grandTotal || 0), 0);
    const amountCollected = dayOrders.reduce((s, o) => s + Number(o.amountPaid || 0), 0);
    const balanceDueToday = dayOrders.reduce((s, o) => s + Number(o.balanceDue || 0), 0);
    const expensesTotal = dayExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);

    const overdueCust = customers.filter((c) => Number(c.khataBalance || 0) > 0.01);
    const khataOverdueTotal = overdueCust.reduce((s, c) => s + Number(c.khataBalance || 0), 0);
    const lowStockCount = products.filter((p) => Number(p.stock || 0) <= 5).length;

    let emiDueTodayCount = 0;
    let emiDueTodayTotal = 0;
    for (const p of emiPlans) {
      if (p.status === 'completed') continue;
      for (const inst of p.installments) {
        if (inst.status === 'pending' && inst.dueDate <= dateStr) {
          emiDueTodayCount += 1;
          emiDueTodayTotal += Number(inst.amount || 0);
        }
      }
    }

    const itemMap = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const o of dayOrders) {
      for (const it of o.items) {
        const cur = itemMap.get(it.name) || { name: it.name, qty: 0, revenue: 0 };
        cur.qty += Number(it.qty || 0);
        cur.revenue += Number(it.lineTotal || 0);
        itemMap.set(it.name, cur);
      }
    }
    const topItems = Array.from(itemMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    return {
      dateStr,
      ordersCount: dayOrders.length,
      grossSales,
      amountCollected,
      balanceDueToday,
      expensesTotal,
      netCashFlow: amountCollected - expensesTotal,
      khataOverdueCount: overdueCust.length,
      khataOverdueTotal,
      lowStockCount,
      emiDueTodayCount,
      emiDueTodayTotal,
      topItems,
    };
  }, [orders, expenses, customers, products, emiPlans, dateStr]);

  const digestText = useMemo(() => {
    const lines = [
      `*${settings.storeName} — Daily Summary (${summary.dateStr})*`,
      `Orders: ${summary.ordersCount}`,
      `Gross Sales: ${formatINR(summary.grossSales)}`,
      `Collected: ${formatINR(summary.amountCollected)}`,
      `Balance Due / Khata: ${formatINR(summary.balanceDueToday)}`,
      `Expenses: ${formatINR(summary.expensesTotal)}`,
      `Net Cash Flow: ${formatINR(summary.netCashFlow)}`,
      `Pending Khata: ${summary.khataOverdueCount} parties (${formatINR(summary.khataOverdueTotal)})`,
      `Low Stock (<=5): ${summary.lowStockCount} items`,
    ];
    if (summary.emiDueTodayCount > 0) {
      lines.push(`EMIs Due/Overdue: ${summary.emiDueTodayCount} (${formatINR(summary.emiDueTodayTotal)})`);
    }
    if (summary.topItems.length > 0) {
      lines.push('', '*Top Items:*');
      summary.topItems.forEach((it, idx) => {
        lines.push(`${idx + 1}. ${it.name} x${it.qty} (${formatINR(it.revenue)})`);
      });
    }
    return lines.join('\n');
  }, [settings.storeName, summary]);

  const cleanPhone = (targetPhone || settings.whatsappNumber || '').replace(/\D/g, '');
  const waUrl = cleanPhone ? buildWhatsAppLink(cleanPhone, digestText) : '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(digestText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  return (
    <div className="bg-white border border-stone-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-800 shrink-0">
            <CalendarDays className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">Daily Business Summary Report</h3>
            <p className="text-xs text-stone-500">
              End-of-day snapshot ready to send on WhatsApp or export as PDF
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            aria-label="Summary date"
            className="px-2.5 py-1.5 text-xs rounded-xl border border-stone-200 bg-stone-50 text-stone-900 tabular-nums"
          />
          <input
            type="tel"
            value={targetPhone}
            onChange={(e) => setTargetPhone(e.target.value)}
            placeholder="Owner WhatsApp"
            aria-label="WhatsApp number for daily summary"
            className="w-36 px-2.5 py-1.5 text-xs rounded-xl border border-stone-200 bg-stone-50 text-stone-900 tabular-nums"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 tabular-nums">
        <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/70">
          <p className="text-[11px] text-stone-500 font-medium">Orders</p>
          <p className="text-sm font-bold text-stone-900 mt-0.5">{summary.ordersCount}</p>
        </div>
        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
          <p className="text-[11px] text-emerald-700 font-medium">Gross Sales</p>
          <p className="text-sm font-bold text-emerald-950 mt-0.5">{formatINR(summary.grossSales)}</p>
        </div>
        <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/70">
          <p className="text-[11px] text-stone-500 font-medium">Collected</p>
          <p className="text-sm font-bold text-stone-900 mt-0.5">{formatINR(summary.amountCollected)}</p>
        </div>
        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/70">
          <p className="text-[11px] text-amber-800 font-medium">Expenses</p>
          <p className="text-sm font-bold text-amber-950 mt-0.5">{formatINR(summary.expensesTotal)}</p>
        </div>
        <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/70">
          <p className="text-[11px] text-stone-500 font-medium">Net Cash Flow</p>
          <p
            className={`text-sm font-bold mt-0.5 ${
              summary.netCashFlow < 0 ? 'text-rose-700' : 'text-emerald-800'
            }`}
          >
            {formatINR(summary.netCashFlow)}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-rose-50/60 border border-rose-200/70">
          <p className="text-[11px] text-rose-700 font-medium">Low Stock / Khata</p>
          <p className="text-xs font-bold text-rose-950 mt-0.5">
            {summary.lowStockCount} items · {summary.khataOverdueCount} dues
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <p className="text-[11px] text-stone-500">
          {summary.emiDueTodayCount > 0
            ? `${summary.emiDueTodayCount} EMI installment(s) due/overdue (${formatINR(summary.emiDueTodayTotal)}) · `
            : ''}
          Total pending Khata: <strong className="text-stone-800 tabular-nums">{formatINR(summary.khataOverdueTotal)}</strong>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold whitespace-nowrap"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Text'}
          </button>
          <button
            type="button"
            onClick={() => downloadDailySummaryPdf(summary, settings)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5 text-emerald-800" />
            Summary PDF
          </button>
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Send WhatsApp Digest
            </a>
          )}
        </div>
      </div>
    </div>
  );
};
