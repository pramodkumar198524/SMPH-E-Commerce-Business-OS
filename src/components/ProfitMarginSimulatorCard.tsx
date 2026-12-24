import React, { useMemo, useState } from 'react';
import { Calculator } from 'lucide-react';
import { Product } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';

interface ProfitMarginSimulatorCardProps {
  products: Product[];
}

export const ProfitMarginSimulatorCard: React.FC<ProfitMarginSimulatorCardProps> = ({
  products,
}) => {
  const [selectedProductId, setSelectedProductId] = useState('');
  const [sellingPrice, setSellingPrice] = useState('999');
  const [purchaseCost, setPurchaseCost] = useState('620');
  const [qty, setQty] = useState('1');
  const [gstRate, setGstRate] = useState('18');
  const [discountType, setDiscountType] = useState<'percent' | 'flat'>('percent');
  const [discountValue, setDiscountValue] = useState('15');
  const [shippingCost, setShippingCost] = useState('60');
  const [packagingCost, setPackagingCost] = useState('15');

  const handleSelectProduct = (id: string) => {
    setSelectedProductId(id);
    const prod = products.find((p) => p.id === id);
    if (!prod) return;
    setSellingPrice(String(prod.price));
    setPurchaseCost(String(Math.round(prod.price * 0.65)));
    setGstRate(String(prod.gstRate ?? 18));
  };

  const result = useMemo(() => {
    const sp = Math.max(0, Number(sellingPrice) || 0);
    const cost = Math.max(0, Number(purchaseCost) || 0);
    const q = Math.max(1, Math.floor(Number(qty) || 1));
    const gst = Math.max(0, Number(gstRate) || 0);
    const discRaw = Math.max(0, Number(discountValue) || 0);
    const ship = Math.max(0, Number(shippingCost) || 0);
    const pack = Math.max(0, Number(packagingCost) || 0);

    const grossSales = sp * q;
    const discountAmount =
      discountType === 'percent'
        ? Math.min(grossSales, (grossSales * discRaw) / 100)
        : Math.min(grossSales, discRaw);
    const netSaleInclGst = Math.max(0, grossSales - discountAmount);
    const taxableRevenue = gst > 0 ? netSaleInclGst / (1 + gst / 100) : netSaleInclGst;
    const gstCollected = netSaleInclGst - taxableRevenue;

    const totalCogs = cost * q;
    const totalExpenses = totalCogs + ship + pack;
    const netProfit = taxableRevenue - totalExpenses;
    const marginPct = taxableRevenue > 0 ? (netProfit / taxableRevenue) * 100 : 0;

    // Break-even gross sale (incl GST) needed so taxableRevenue == totalExpenses
    const breakEvenInclGst = totalExpenses * (1 + gst / 100);
    const maxSafeDiscountRupees = Math.max(0, grossSales - breakEvenInclGst);
    const maxSafeDiscountPct = grossSales > 0 ? (maxSafeDiscountRupees / grossSales) * 100 : 0;

    return {
      grossSales,
      discountAmount,
      netSaleInclGst,
      taxableRevenue,
      gstCollected,
      totalCogs,
      totalExpenses,
      netProfit,
      marginPct,
      maxSafeDiscountRupees,
      maxSafeDiscountPct,
    };
  }, [
    sellingPrice,
    purchaseCost,
    qty,
    gstRate,
    discountType,
    discountValue,
    shippingCost,
    packagingCost,
  ]);

  const statusTone =
    result.netProfit < 0
      ? { label: 'Loss Alert', cls: 'bg-rose-50 border-rose-200 text-rose-900' }
      : result.marginPct < 10
        ? { label: 'Low Margin (<10%)', cls: 'bg-amber-50 border-amber-200 text-amber-900' }
        : { label: 'Healthy Profit', cls: 'bg-emerald-50 border-emerald-200 text-emerald-900' };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start text-xs">
      <div className="lg:col-span-6 bg-stone-50/70 border border-stone-200 rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-1.5 font-semibold text-stone-900">
          <Calculator className="w-4 h-4 text-emerald-800" />
          Profit &amp; Discount Inputs
        </div>

        <div>
          <label className="block text-stone-600 mb-1">Load Product (optional)</label>
          <select
            value={selectedProductId}
            onChange={(e) => handleSelectProduct(e.target.value)}
            className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
          >
            <option value="">-- Custom Simulation --</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (₹{p.price} · {p.gstRate}% GST)
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-stone-600 mb-1">Selling Price (₹)</label>
            <input
              type="number"
              min={0}
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-stone-600 mb-1">Purchase Cost (₹)</label>
            <input
              type="number"
              min={0}
              value={purchaseCost}
              onChange={(e) => setPurchaseCost(e.target.value)}
              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-stone-600 mb-1">Quantity</label>
            <input
              type="number"
              min={1}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label className="block text-stone-600 mb-1">Discount Type</label>
            <select
              value={discountType}
              onChange={(e) => setDiscountType(e.target.value as 'percent' | 'flat')}
              className="w-full px-2.5 py-2 border border-stone-200 rounded-lg bg-white"
            >
              <option value="percent">Percent (%)</option>
              <option value="flat">Flat INR (₹)</option>
            </select>
          </div>
          <div>
            <label className="block text-stone-600 mb-1">
              Discount {discountType === 'percent' ? '(%)' : '(₹)'}
            </label>
            <input
              type="number"
              min={0}
              value={discountValue}
              onChange={(e) => setDiscountValue(e.target.value)}
              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-stone-600 mb-1">GST Rate (%)</label>
            <select
              value={gstRate}
              onChange={(e) => setGstRate(e.target.value)}
              className="w-full px-2.5 py-2 border border-stone-200 rounded-lg bg-white font-mono"
            >
              {[0, 5, 12, 18, 28].map((r) => (
                <option key={r} value={r}>
                  {r}%
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-stone-600 mb-1">Shipping / Rider Fee (₹)</label>
            <input
              type="number"
              min={0}
              value={shippingCost}
              onChange={(e) => setShippingCost(e.target.value)}
              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-stone-600 mb-1">Packaging / Misc Cost (₹)</label>
            <input
              type="number"
              min={0}
              value={packagingCost}
              onChange={(e) => setPackagingCost(e.target.value)}
              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white font-mono tabular-nums"
            />
          </div>
        </div>
      </div>

      <div className="lg:col-span-6 space-y-3">
        <div className={`border rounded-xl p-4 ${statusTone.cls}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide">
              {statusTone.label}
            </span>
            <span className="text-xs font-semibold tabular-nums">
              Margin: {result.marginPct.toFixed(1)}%
            </span>
          </div>
          <p className="text-2xl font-bold tabular-nums mt-1">
            {result.netProfit >= 0 ? '+' : ''}
            {formatINR(result.netProfit)}
          </p>
          <p className="text-[11px] opacity-85 mt-0.5 tabular-nums">
            Max Safe (Break-Even) Discount: <strong>{result.maxSafeDiscountPct.toFixed(1)}%</strong> ({formatINR(result.maxSafeDiscountRupees)})
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4 divide-y divide-stone-100 tabular-nums">
          <div className="py-1.5 flex justify-between text-stone-600">
            <span>Gross Order Value</span>
            <span>{formatINR(result.grossSales)}</span>
          </div>
          <div className="py-1.5 flex justify-between text-rose-700">
            <span>Coupon / Offer Discount</span>
            <span>-{formatINR(result.discountAmount)}</span>
          </div>
          <div className="py-1.5 flex justify-between text-stone-700 font-medium">
            <span>Net Payable (Incl. GST)</span>
            <span>{formatINR(result.netSaleInclGst)}</span>
          </div>
          <div className="py-1.5 flex justify-between text-stone-500">
            <span>Output GST ({gstRate}%)</span>
            <span>-{formatINR(result.gstCollected)}</span>
          </div>
          <div className="py-1.5 flex justify-between text-stone-800 font-semibold">
            <span>Net Taxable Revenue</span>
            <span>{formatINR(result.taxableRevenue)}</span>
          </div>
          <div className="py-1.5 flex justify-between text-stone-600">
            <span>Purchase Cost (COGS)</span>
            <span>-{formatINR(result.totalCogs)}</span>
          </div>
          <div className="py-1.5 flex justify-between text-stone-600">
            <span>Shipping + Packaging</span>
            <span>-{formatINR(Number(shippingCost || 0) + Number(packagingCost || 0))}</span>
          </div>
          <div className="pt-2.5 flex justify-between font-bold text-sm text-stone-900">
            <span>Estimated Net Profit</span>
            <span className={result.netProfit >= 0 ? 'text-emerald-800' : 'text-rose-700'}>
              {formatINR(result.netProfit)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
