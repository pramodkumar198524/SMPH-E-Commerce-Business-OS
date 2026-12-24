import React, { useMemo, useState } from 'react';
import jsPDF from 'jspdf';
import {
  Calendar,
  Download,
  FileCheck2,
  MessageCircle,
  TrendingUp,
} from 'lucide-react';
import type {
  ExpenseEntry,
  Order,
  Product,
  PublicStoreSettings,
  PurchaseOrder,
  StockInGrn,
  Supplier,
} from '../types/commerce';
import {
  buildWhatsAppLink,
  formatINR,
  parseOrderDate,
} from '../utils/commerceHelpers';
import { notifySuccess } from '../utils/feedbackToast';

interface DailyProfitGstCloseCardProps {
  orders: Order[];
  expenses: ExpenseEntry[];
  grns: StockInGrn[];
  purchaseOrders: PurchaseOrder[];
  suppliers: Supplier[];
  products?: Product[];
  settings: PublicStoreSettings;
  lang: 'en' | 'hi';
}

function pdfINR(n: number): string {
  return `Rs. ${(Number.isFinite(n) ? n : 0).toFixed(2)}`;
}

export const DailyProfitGstCloseCard: React.FC<DailyProfitGstCloseCardProps> = ({
  orders,
  expenses,
  grns,
  purchaseOrders,
  suppliers,
  products = [],
  settings,
  lang,
}) => {
  const hi = lang === 'hi';
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));

  const report = useMemo(() => {
    const dayOrders = orders.filter((o) => {
      if (o.status === 'cancelled') return false;
      return parseOrderDate(o.createdAt || o.updatedAt).toISOString().slice(0, 10) === dateStr;
    });

    const grossSales = dayOrders.reduce((s, o) => s + (o.grandTotal || 0), 0);
    const gstOutput = dayOrders.reduce((s, o) => s + (o.gstTotal || 0), 0);
    const discounts = dayOrders.reduce((s, o) => s + (o.discountTotal || 0), 0);
    const netTaxable = Math.max(0, grossSales - gstOutput);

    const onlineTotal = dayOrders
      .filter((o) => o.paymentMethod === 'online')
      .reduce((s, o) => s + (o.amountPaid || o.grandTotal || 0), 0);
    const codCollected = dayOrders
      .filter((o) => o.paymentMethod === 'cod' || o.paymentMethod === 'partial')
      .reduce((s, o) => s + (o.amountPaid || 0), 0);
    const khataTotal = dayOrders
      .filter((o) => o.paymentMethod === 'khata')
      .reduce((s, o) => s + (o.grandTotal || 0), 0);
    const pendingReceivable = dayOrders.reduce((s, o) => s + (o.balanceDue || 0), 0);

    const dayExpenses = expenses.filter((e) => e.dateStr === dateStr);
    const expensesTotal = dayExpenses.reduce((s, e) => s + (e.amount || 0), 0);

    const dayGrns = grns.filter((g) => g.dateStr === dateStr);
    const grnPurchaseTotal = dayGrns.reduce((s, g) => s + (g.totalAmount || 0), 0);
    const productGstMap = new Map<string, number>();
    products.forEach((p) => productGstMap.set(p.id, Number(p.gstRate) || 0));

    // Estimate input GST credit from GRN items using matched product GST rate
    const inputGstCredit = dayGrns.reduce((sum, g) => {
      return (
        sum +
        (g.items || []).reduce((itSum, it) => {
          const lineAmt =
            Number(it.lineTotal) || (Number(it.qty) || 0) * (Number(it.unitCost) || 0);
          const rate = productGstMap.get(it.productId) || 0;
          return itSum + (rate > 0 ? (lineAmt * rate) / (100 + rate) : 0);
        }, 0)
      );
    }, 0);

    const netGstPayable = Math.max(0, gstOutput - inputGstCredit);
    const netProfit = netTaxable - expensesTotal - grnPurchaseTotal;

    const totalSupplierBalance = suppliers.reduce(
      (s, sup) => s + Math.max(0, (sup.openingBalance || 0) - (sup.totalPaid || 0)),
      0,
    );
    const openPos = purchaseOrders.filter(
      (po) => po.status !== 'received' && po.status !== 'cancelled',
    );
    const openPosValue = openPos.reduce((s, po) => s + (po.totalAmount || 0), 0);

    return {
      orderCount: dayOrders.length,
      grossSales,
      gstOutput,
      discounts,
      netTaxable,
      onlineTotal,
      codCollected,
      khataTotal,
      pendingReceivable,
      expenseCount: dayExpenses.length,
      expensesTotal,
      grnCount: dayGrns.length,
      grnPurchaseTotal,
      inputGstCredit,
      netGstPayable,
      netProfit,
      totalSupplierBalance,
      openPosCount: openPos.length,
      openPosValue,
    };
  }, [orders, expenses, grns, purchaseOrders, suppliers, products, dateStr]);

  const handleDownloadPdf = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const w = doc.internal.pageSize.getWidth();
    const m = 36;
    let y = 44;

    doc.setFillColor(6, 78, 59);
    doc.rect(0, 0, w, 78, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.text(settings.storeName || 'VyaparBazaar', m, 34);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(
      `Daily Profit, GST & Supplier Reconciliation Close Report · ${dateStr}`,
      m,
      54,
    );
    if (settings.gstin) {
      doc.text(`GSTIN: ${settings.gstin}`, w - m, 34, { align: 'right' });
    }

    y = 108;
    const drawRow = (label: string, value: string, bold = false) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(bold ? 10.5 : 9.5);
      doc.setTextColor(bold ? 15 : 68, bold ? 23 : 64, bold ? 42 : 60);
      doc.text(label, m + 8, y);
      doc.text(value, w - m - 8, y, { align: 'right' });
      y += 20;
    };

    const drawSection = (title: string) => {
      doc.setFillColor(245, 245, 244);
      doc.rect(m, y - 14, w - m * 2, 22, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(6, 78, 59);
      doc.text(title.toUpperCase(), m + 8, y);
      y += 22;
    };

    drawSection('1. Daily Sales & Profit Summary');
    drawRow(`Total Orders (Excl. Cancelled)`, String(report.orderCount));
    drawRow('Gross Sales (Incl. GST)', pdfINR(report.grossSales));
    drawRow('Total Discounts Given', pdfINR(report.discounts));
    drawRow('Net Taxable Sales', pdfINR(report.netTaxable));
    drawRow(`Operating Expenses (${report.expenseCount} entries)`, `- ${pdfINR(report.expensesTotal)}`);
    drawRow(`Stock-In GRN Purchases (${report.grnCount} bills)`, `- ${pdfINR(report.grnPurchaseTotal)}`);
    doc.setDrawColor(214, 211, 209);
    doc.line(m, y - 10, w - m, y - 10);
    drawRow('Estimated Net Daily Profit', pdfINR(report.netProfit), true);
    y += 10;

    drawSection('2. GST Output vs Input Credit');
    drawRow('Output GST Collected (CGST 50% / SGST 50%)', pdfINR(report.gstOutput));
    drawRow(`  CGST: ${pdfINR(report.gstOutput / 2)}`, `SGST: ${pdfINR(report.gstOutput / 2)}`);
    drawRow('Input GST Credit (from GRN Bills)', `- ${pdfINR(report.inputGstCredit)}`);
    drawRow('Estimated Net GST Payable', pdfINR(report.netGstPayable), true);
    y += 10;

    drawSection('3. Payment Split & Receivables');
    drawRow('Online / UPI / Prepaid Collected', pdfINR(report.onlineTotal));
    drawRow('COD / Partial Cash Collected', pdfINR(report.codCollected));
    drawRow('Billed to Khata (Udhaar)', pdfINR(report.khataTotal));
    drawRow('Pending Balance Due (Orders)', pdfINR(report.pendingReceivable), true);
    y += 10;

    drawSection('4. Supplier Reconciliation Snapshot');
    drawRow(`Open Purchase Orders (${report.openPosCount})`, pdfINR(report.openPosValue));
    drawRow('Total Outstanding Supplier Balance', pdfINR(report.totalSupplierBalance), true);

    y += 34;
    doc.setDrawColor(168, 162, 158);
    doc.line(m, y, m + 160, y);
    doc.line(w - m - 160, y, w - m, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(120, 113, 108);
    doc.text('Prepared By / Cashier', m, y + 14);
    doc.text('Owner / Accountant Signature', w - m - 160, y + 14);

    doc.save(`Daily-Profit-GST-Close-${dateStr}.pdf`);
    notifySuccess(
      hi
        ? `दैनिक क्लोज रिपोर्ट PDF (${dateStr}) डाउनलोड हो गई।`
        : `Downloaded Daily Profit & GST Close Report (${dateStr}).`,
    );
  };

  const whatsappSummary = hi
    ? [
        `*${settings.storeName} — दैनिक लाभ व GST क्लोज रिपोर्ट* (${dateStr})`,
        `कुल ऑर्डर: ${report.orderCount}`,
        `कुल बिक्री: *${formatINR(report.grossSales)}*`,
        `आउटपुट GST: ${formatINR(report.gstOutput)} | इनपुट क्रेडिट: ${formatINR(report.inputGstCredit)}`,
        `शुद्ध GST देय: *${formatINR(report.netGstPayable)}*`,
        `खर्च: ${formatINR(report.expensesTotal)} | GRN खरीद: ${formatINR(report.grnPurchaseTotal)}`,
        `अनुमानित शुद्ध लाभ: *${formatINR(report.netProfit)}*`,
        `सप्लायर बकाया: ${formatINR(report.totalSupplierBalance)} (${report.openPosCount} खुले PO)`,
      ].join('\n')
    : [
        `*${settings.storeName} — Daily Profit & GST Close* (${dateStr})`,
        `Orders: ${report.orderCount}`,
        `Gross Sales: *${formatINR(report.grossSales)}*`,
        `Output GST: ${formatINR(report.gstOutput)} | Input Credit: ${formatINR(report.inputGstCredit)}`,
        `Net GST Payable: *${formatINR(report.netGstPayable)}*`,
        `Expenses: ${formatINR(report.expensesTotal)} | GRN Purchases: ${formatINR(report.grnPurchaseTotal)}`,
        `Est. Net Daily Profit: *${formatINR(report.netProfit)}*`,
        `Supplier Dues: ${formatINR(report.totalSupplierBalance)} (${report.openPosCount} open POs)`,
      ].join('\n');

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-800 shrink-0">
            <FileCheck2 className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-stone-900">
              {hi
                ? 'दैनिक लाभ, GST और सप्लायर मिलान क्लोज रिपोर्ट'
                : 'Daily Profit, GST & Supplier Close Report'}
            </h3>
            <p className="text-[11px] text-stone-500">
              {hi
                ? 'दैनिक बिक्री, CGST/SGST, इनपुट क्रेडिट, खर्च और सप्लायर बकाया का प्रिंट-रेडी सारांश'
                : 'Print-ready daily summary of sales, CGST/SGST, GRN input credit, expenses & supplier dues'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-stone-50 text-xs font-medium text-stone-700">
            <Calendar className="w-3.5 h-3.5 text-stone-500" />
            <input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="bg-transparent text-xs font-mono outline-none"
            />
          </label>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {hi ? 'क्लोज रिपोर्ट PDF' : 'Printable Close PDF'}
          </button>
          <a
            href={buildWhatsAppLink(settings.whatsappNumber, whatsappSummary)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            {hi ? 'WhatsApp सारांश' : 'Share Summary'}
          </a>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs tabular-nums">
        <div className="p-3 rounded-lg border border-stone-200 bg-stone-50">
          <p className="text-stone-500">{hi ? 'कुल बिक्री' : 'Gross Sales'}</p>
          <p className="text-base font-bold text-stone-900 mt-0.5">
            {formatINR(report.grossSales)}
          </p>
          <p className="text-[10px] text-stone-500 mt-0.5">
            {report.orderCount} {hi ? 'ऑर्डर' : 'orders'} · {hi ? 'छूट:' : 'Disc:'}{' '}
            {formatINR(report.discounts)}
          </p>
        </div>

        <div className="p-3 rounded-lg border border-sky-200 bg-sky-50/60">
          <p className="text-sky-800">{hi ? 'शुद्ध GST देय' : 'Net GST Payable'}</p>
          <p className="text-base font-bold text-sky-950 mt-0.5">
            {formatINR(report.netGstPayable)}
          </p>
          <p className="text-[10px] text-sky-800/80 mt-0.5">
            Out {formatINR(report.gstOutput)} − ITC {formatINR(report.inputGstCredit)}
          </p>
        </div>

        <div className="p-3 rounded-lg border border-amber-200 bg-amber-50/60">
          <p className="text-amber-800">{hi ? 'खर्च व सप्लायर मिलान' : 'Expenses & Supplier Dues'}</p>
          <p className="text-base font-bold text-amber-950 mt-0.5">
            {formatINR(report.expensesTotal + report.grnPurchaseTotal)}
          </p>
          <p className="text-[10px] text-amber-800/80 mt-0.5">
            {hi ? 'कुल बकाया:' : 'Due:'} {formatINR(report.totalSupplierBalance)} ({report.openPosCount}{' '}
            PO)
          </p>
        </div>

        <div
          className={`p-3 rounded-lg border ${
            report.netProfit >= 0
              ? 'border-emerald-200 bg-emerald-50/70'
              : 'border-rose-200 bg-rose-50/70'
          }`}
        >
          <p
            className={`inline-flex items-center gap-1 ${
              report.netProfit >= 0 ? 'text-emerald-800' : 'text-rose-800'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            {hi ? 'अनुमानित शुद्ध लाभ' : 'Est. Net Profit'}
          </p>
          <p
            className={`text-base font-bold mt-0.5 ${
              report.netProfit >= 0 ? 'text-emerald-950' : 'text-rose-950'
            }`}
          >
            {formatINR(report.netProfit)}
          </p>
          <p className="text-[10px] text-stone-600 mt-0.5">
            {hi ? 'ऑनलाइन:' : 'Prepaid:'} {formatINR(report.onlineTotal)} · COD:{' '}
            {formatINR(report.codCollected)}
          </p>
        </div>
      </div>
    </div>
  );
};
