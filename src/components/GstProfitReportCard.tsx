import React, { useMemo, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  IndianRupee,
  Percent,
  ReceiptText,
  TrendingUp,
} from 'lucide-react';
import { Order, Product, PublicStoreSettings } from '../types/commerce';
import { formatINR } from '../utils/commerceCore';

interface GstProfitReportCardProps {
  orders: Order[];
  products: Product[];
  settings: PublicStoreSettings;
}

type DateRangeKey = 'all' | 'today' | '7d' | '30d';

function getOrderMs(o: Order): number {
  const c = o.createdAt;
  if (c && typeof c === 'object' && 'toMillis' in c && typeof c.toMillis === 'function') {
    return c.toMillis();
  }
  return 0;
}

function csvEscape(v: string | number): string {
  const s = String(v ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const GstProfitReportCard: React.FC<GstProfitReportCardProps> = ({
  orders,
  products,
  settings,
}) => {
  const [range, setRange] = useState<DateRangeKey>('30d');
  const [assumedCostPct, setAssumedCostPct] = useState('72');

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) map.set(p.id, p);
    return map;
  }, [products]);

  const filteredOrders = useMemo(() => {
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    return orders.filter((o) => {
      if (o.status === 'cancelled' || o.status === 'refunded') return false;
      if (range === 'all') return true;
      const ms = getOrderMs(o);
      if (!ms) return range === '30d';
      if (range === 'today') return ms >= startOfToday.getTime();
      if (range === '7d') return ms >= now - 7 * 86_400_000;
      return ms >= now - 30 * 86_400_000;
    });
  }, [orders, range]);

  const costRatio = Math.min(0.99, Math.max(0.05, (Number(assumedCostPct) || 72) / 100));
  const storeStateNorm = (settings.storeState || '').trim().toLowerCase();

  const report = useMemo(() => {
    let grossSales = 0;
    let totalTaxable = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;
    let shippingCollected = 0;
    let discountTotal = 0;
    let estCostTotal = 0;

    const hsnMap = new Map<
      string,
      { hsn: string; gstRate: number; qty: number; taxable: number; tax: number; total: number }
    >();

    const orderRows = filteredOrders.map((o) => {
      const ordState = (o.state || '').trim().toLowerCase();
      const isIntraState = !ordState || !storeStateNorm || ordState === storeStateNorm;
      const total = Math.max(0, Number(o.grandTotal) || 0);
      const ship = Math.max(0, Number(o.shippingFee) || 0);
      const disc = Math.max(0, Number(o.discountTotal) || 0);

      let ordTaxable = 0;
      let ordTax = 0;
      let ordCost = 0;

      for (const it of o.items || []) {
        const qty = Math.max(0, Number(it.qty) || 0);
        const lineGross = Math.max(0, Number(it.lineTotal) || (Number(it.price) || 0) * qty);
        const gstRate = Math.max(0, Number(it.gstRate ?? productMap.get(it.productId)?.gstRate ?? 18));
        const taxable = lineGross / (1 + gstRate / 100);
        const tax = lineGross - taxable;

        ordTaxable += taxable;
        ordTax += tax;
        ordCost += taxable * costRatio;

        const hsn = (it.hsnCode || productMap.get(it.productId)?.hsnCode || '999999').trim();
        const key = `${hsn}|${gstRate}`;
        const prev = hsnMap.get(key) || { hsn, gstRate, qty: 0, taxable: 0, tax: 0, total: 0 };
        prev.qty += qty;
        prev.taxable += taxable;
        prev.tax += tax;
        prev.total += lineGross;
        hsnMap.set(key, prev);
      }

      if (ordTaxable === 0 && total > 0) {
        const goodsGross = Math.max(0, total - ship);
        ordTaxable = goodsGross / 1.18;
        ordTax = goodsGross - ordTaxable;
        ordCost = ordTaxable * costRatio;
      }

      const cgst = isIntraState ? ordTax / 2 : 0;
      const sgst = isIntraState ? ordTax / 2 : 0;
      const igst = isIntraState ? 0 : ordTax;
      const estProfit = Math.max(0, ordTaxable - disc - ordCost);

      grossSales += total;
      totalTaxable += ordTaxable;
      cgstTotal += cgst;
      sgstTotal += sgst;
      igstTotal += igst;
      shippingCollected += ship;
      discountTotal += disc;
      estCostTotal += ordCost;

      return {
        id: o.id,
        orderNumber: o.orderNumber,
        customerName: o.customerName || 'ग्राहक',
        state: o.state || settings.storeState || '—',
        typeLabel: isIntraState ? 'CGST+SGST' : 'IGST',
        taxable: ordTaxable,
        tax: ordTax,
        shipping: ship,
        discount: disc,
        total,
        estProfit,
      };
    });

    const totalGst = cgstTotal + sgstTotal + igstTotal;
    const estProfitTotal = Math.max(0, totalTaxable - discountTotal - estCostTotal);
    const marginPct = totalTaxable > 0 ? (estProfitTotal / totalTaxable) * 100 : 0;

    return {
      grossSales,
      totalTaxable,
      totalGst,
      cgstTotal,
      sgstTotal,
      igstTotal,
      shippingCollected,
      discountTotal,
      estProfitTotal,
      marginPct,
      hsnRows: Array.from(hsnMap.values()).sort((a, b) => b.total - a.total),
      orderRows,
    };
  }, [filteredOrders, storeStateNorm, productMap, costRatio, settings.storeState]);

  const handleExportCsv = () => {
    const header = [
      'Order No',
      'Customer',
      'State',
      'Tax Type',
      'Taxable Value',
      'GST Amount',
      'Shipping Fee',
      'Discount',
      'Order Total',
      'Est Profit',
    ];
    const lines = [
      header.join(','),
      ...report.orderRows.map((r) =>
        [
          r.orderNumber,
          r.customerName,
          r.state,
          r.typeLabel,
          r.taxable.toFixed(2),
          r.tax.toFixed(2),
          r.shipping.toFixed(2),
          r.discount.toFixed(2),
          r.total.toFixed(2),
          r.estProfit.toFixed(2),
        ]
          .map(csvEscape)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gst-profit-report-${range}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
            <ReceiptText className="w-4 h-4 text-emerald-800" />
            GST बिलिंग और ऑर्डर लाभ रिपोर्ट
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            HSN सारांश, CGST/SGST बनाम IGST विभाजन, डिलीवरी शुल्क संग्रह और अनुमानित शुद्ध लाभ।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-[11px] font-semibold">
            {(
              [
                ['today', 'आज'],
                ['7d', '7 दिन'],
                ['30d', '30 दिन'],
                ['all', 'सभी'],
              ] as [DateRangeKey, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setRange(k)}
                className={`px-2.5 py-1 rounded-md transition-colors ${
                  range === k
                    ? 'bg-emerald-900 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={report.orderRows.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-950 disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            CSV डाउनलोड
          </button>
        </div>
      </div>

      {/* Cost Assumption Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs">
        <span className="inline-flex items-center gap-1.5 text-stone-700 font-medium">
          <Percent className="w-3.5 h-3.5 text-emerald-800" />
          अनुमानित खरीद लागत (% बिक्री का, टैक्स-पूर्व):
        </span>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min={30}
            max={95}
            value={Math.min(95, Math.max(30, Number(assumedCostPct) || 72))}
            onChange={(e) => setAssumedCostPct(e.target.value)}
            className="w-28 accent-emerald-800"
          />
          <input
            type="number"
            min={5}
            max={99}
            value={assumedCostPct}
            onChange={(e) => setAssumedCostPct(e.target.value)}
            className="w-16 px-2 py-1 border border-stone-300 rounded-lg bg-white text-center font-mono font-semibold"
          />
          <span className="text-stone-500">%</span>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="rounded-xl border border-stone-200 bg-white p-3.5">
          <p className="text-stone-500">कुल बिक्री ({filteredOrders.length} ऑर्डर)</p>
          <p className="text-lg font-bold text-stone-900 mt-1 tabular-nums">
            {formatINR(report.grossSales)}
          </p>
          <p className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
            टैक्स-पूर्व: {formatINR(report.totalTaxable)}
          </p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5">
          <p className="text-amber-900 flex items-center gap-1">
            <IndianRupee className="w-3.5 h-3.5" />
            कुल GST देयता
          </p>
          <p className="text-lg font-bold text-amber-950 mt-1 tabular-nums">
            {formatINR(report.totalGst)}
          </p>
          <p className="text-[10px] text-amber-800 mt-0.5 tabular-nums">
            CGST {formatINR(report.cgstTotal)} · SGST {formatINR(report.sgstTotal)} · IGST{' '}
            {formatINR(report.igstTotal)}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
          <p className="text-emerald-900 flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" />
            अनुमानित लाभ ({report.marginPct.toFixed(1)}%)
          </p>
          <p className="text-lg font-bold text-emerald-950 mt-1 tabular-nums">
            {formatINR(report.estProfitTotal)}
          </p>
          <p className="text-[11px] text-emerald-800 mt-0.5 tabular-nums">
            छूट घटाकर: {formatINR(report.discountTotal)}
          </p>
        </div>

        <div className="rounded-xl border border-stone-200 bg-white p-3.5">
          <p className="text-stone-500">डिलीवरी शुल्क संग्रह</p>
          <p className="text-lg font-bold text-stone-900 mt-1 tabular-nums">
            {formatINR(report.shippingCollected)}
          </p>
          <p className="text-[11px] text-stone-500 mt-0.5">
            रद्द/रिफंड ऑर्डर शामिल नहीं
          </p>
        </div>
      </div>

      {/* HSN Summary */}
      <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-stone-200 bg-stone-50 flex items-center gap-1.5 text-xs font-semibold text-stone-800">
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-800" />
          HSN कोड के अनुसार GST सारांश ({report.hsnRows.length})
        </div>
        {report.hsnRows.length === 0 ? (
          <p className="p-4 text-xs text-stone-500">इस अवधि में कोई ऑर्डर डेटा नहीं है।</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left tabular-nums">
              <thead className="bg-stone-50/60 text-stone-600 border-b border-stone-200">
                <tr>
                  <th className="px-3 py-2 font-semibold">HSN कोड</th>
                  <th className="px-3 py-2 font-semibold text-right">GST दर</th>
                  <th className="px-3 py-2 font-semibold text-right">मात्रा</th>
                  <th className="px-3 py-2 font-semibold text-right">टैक्स-पूर्व राशि</th>
                  <th className="px-3 py-2 font-semibold text-right">GST टैक्स</th>
                  <th className="px-3 py-2 font-semibold text-right">कुल राशि</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {report.hsnRows.map((row) => (
                  <tr key={`${row.hsn}-${row.gstRate}`} className="hover:bg-stone-50/60">
                    <td className="px-3 py-2 font-mono font-semibold text-stone-900">
                      {row.hsn}
                    </td>
                    <td className="px-3 py-2 text-right">{row.gstRate}%</td>
                    <td className="px-3 py-2 text-right">{row.qty}</td>
                    <td className="px-3 py-2 text-right">{formatINR(row.taxable)}</td>
                    <td className="px-3 py-2 text-right text-amber-800 font-medium">
                      {formatINR(row.tax)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-stone-900">
                      {formatINR(row.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order-wise Profit & Tax Table */}
      <div className="rounded-xl border border-stone-200 bg-white overflow-hidden">
        <div className="px-3.5 py-2.5 border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-800">
          ऑर्डर के अनुसार GST व लाभ विवरण ({report.orderRows.length})
        </div>
        {report.orderRows.length === 0 ? (
          <p className="p-4 text-xs text-stone-500">इस अवधि में कोई ऑर्डर नहीं मिला।</p>
        ) : (
          <div className="overflow-x-auto max-h-72 overflow-y-auto">
            <table className="w-full text-xs text-left tabular-nums">
              <thead className="bg-stone-50/80 text-stone-600 border-b border-stone-200 sticky top-0">
                <tr>
                  <th className="px-3 py-2 font-semibold">ऑर्डर नंबर</th>
                  <th className="px-3 py-2 font-semibold">ग्राहक</th>
                  <th className="px-3 py-2 font-semibold">टैक्स प्रकार</th>
                  <th className="px-3 py-2 font-semibold text-right">GST</th>
                  <th className="px-3 py-2 font-semibold text-right">डिलीवरी</th>
                  <th className="px-3 py-2 font-semibold text-right">कुल बिल</th>
                  <th className="px-3 py-2 font-semibold text-right">अनुमानित लाभ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {report.orderRows.slice(0, 80).map((row) => (
                  <tr key={row.id} className="hover:bg-stone-50/60">
                    <td className="px-3 py-2 font-mono font-semibold text-stone-900 whitespace-nowrap">
                      {row.orderNumber}
                    </td>
                    <td className="px-3 py-2 truncate max-w-[140px]">{row.customerName}</td>
                    <td className="px-3 py-2">
                      <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 text-[10px] font-semibold">
                        {row.typeLabel}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">{formatINR(row.tax)}</td>
                    <td className="px-3 py-2 text-right">{formatINR(row.shipping)}</td>
                    <td className="px-3 py-2 text-right font-semibold text-stone-900">
                      {formatINR(row.total)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-emerald-800">
                      {formatINR(row.estProfit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
