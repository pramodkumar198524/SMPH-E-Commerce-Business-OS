import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, IndianRupee, Truck, X } from 'lucide-react';
import { Order, Product, PublicStoreSettings } from '../types/commerce';
import { formatINR } from '../utils/commerceCore';
import {
  calculateDeliveryCharge,
  estimateParcelMetrics,
  loadDeliveryChargeRules,
} from '../utils/deliveryChargeRules';

interface CollectDeliveryChargeModalProps {
  order: Order | null;
  products: Product[];
  settings: PublicStoreSettings;
  onClose: () => void;
  onApplyDeliveryCharge: (order: Order, patch: Partial<Order>) => Promise<void>;
}

export const CollectDeliveryChargeModal: React.FC<CollectDeliveryChargeModalProps> = ({
  order,
  products,
  settings,
  onClose,
  onApplyDeliveryCharge,
}) => {
  const rules = useMemo(() => loadDeliveryChargeRules(), [order?.id]);

  const [distanceKm, setDistanceKm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [lengthCm, setLengthCm] = useState('');
  const [widthCm, setWidthCm] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [customCharge, setCustomCharge] = useState('');
  const [collectionMode, setCollectionMode] = useState<'add_to_due' | 'collect_now'>('collect_now');
  const [paymentRef, setPaymentRef] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!order) return;
    const est = estimateParcelMetrics(
      rules,
      (order.items || []).map((it) => ({
        productId: it.productId,
        qty: it.qty,
      })),
      products,
    );
    setDistanceKm(order.distanceKm ? String(order.distanceKm) : '');
    setWeightKg(String(est.actualWeightKg));
    setLengthCm(String(est.lengthCm));
    setWidthCm(String(est.widthCm));
    setHeightCm(String(est.heightCm));
    setCustomCharge('');
    setCollectionMode('collect_now');
    setPaymentRef('');
    setErrorMsg('');
  }, [order?.id, products, rules]);

  const calc = useMemo(() => {
    if (!order) return null;
    return calculateDeliveryCharge({
      settings,
      rules,
      pincode: order.pincode,
      state: order.state,
      subtotal: order.subtotal,
      explicitDistanceKm: Number(distanceKm) > 0 ? Number(distanceKm) : undefined,
      items: (order.items || []).map((it) => ({
        productId: it.productId,
        qty: it.qty,
      })),
      productsCatalog: products,
      actualWeightKgOverride: Number(weightKg) > 0 ? Number(weightKg) : undefined,
      lengthCmOverride: Number(lengthCm) > 0 ? Number(lengthCm) : undefined,
      widthCmOverride: Number(widthCm) > 0 ? Number(widthCm) : undefined,
      heightCmOverride: Number(heightCm) > 0 ? Number(heightCm) : undefined,
    });
  }, [order, settings, rules, distanceKm, weightKg, lengthCm, widthCm, heightCm, products]);

  if (!order || !calc) return null;

  const finalShippingFee =
    customCharge.trim() !== '' && Number.isFinite(Number(customCharge))
      ? Math.max(0, Math.round(Number(customCharge) * 100) / 100)
      : calc.totalFee;

  const prevShippingFee = Math.max(0, Number(order.shippingFee) || 0);
  const feeDiff = Math.round((finalShippingFee - prevShippingFee) * 100) / 100;
  const nextGrandTotal = Math.max(0, Math.round((order.grandTotal + feeDiff) * 100) / 100);
  const nextAmountPaid =
    collectionMode === 'collect_now'
      ? Math.min(
          nextGrandTotal,
          Math.max(
            0,
            Math.round(((Number(order.amountPaid) || 0) + (feeDiff > 0 ? feeDiff : finalShippingFee)) * 100) / 100,
          ),
        )
      : Math.min(nextGrandTotal, Math.max(0, Number(order.amountPaid) || 0));
  const nextBalanceDue = Math.max(0, Math.round((nextGrandTotal - nextAmountPaid) * 100) / 100);
  const nextPaymentStatus =
    nextBalanceDue <= 0 ? 'paid' : nextAmountPaid > 0 ? 'partial_paid' : order.paymentStatus;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (finalShippingFee < 0) {
      setErrorMsg('Delivery charge cannot be negative.');
      return;
    }
    setSaving(true);
    try {
      const noteBits = [
        `Delivery charge ${collectionMode === 'collect_now' ? 'collected' : 'added'}: ${formatINR(finalShippingFee)} (${calc.distanceKm} km, ${calc.chargeableWeightKg} kg)`,
        paymentRef.trim() ? `Ref: ${paymentRef.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const mergedNote = [order.deliveryNote, noteBits].filter(Boolean).join(' | ').slice(0, 400);

      await onApplyDeliveryCharge(order, {
        shippingFee: finalShippingFee,
        grandTotal: nextGrandTotal,
        amountPaid: nextAmountPaid,
        balanceDue: nextBalanceDue,
        paymentStatus: nextPaymentStatus,
        distanceKm: calc.distanceKm,
        deliveryNote: mergedNote,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update delivery charge.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-stone-200 max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-stone-100 sticky top-0 bg-white z-10">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-900 text-white shrink-0">
              <Truck className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-stone-900">
                Collect Delivery Charge (डिलीवरी चार्ज)
              </h3>
              <p className="text-[11px] text-stone-500 font-mono">
                {order.orderNumber} · {order.customerName} · {order.pincode} ({order.state})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone-500 hover:bg-stone-100 rounded-lg"
            aria-label="Close delivery charge modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {/* Parcel & Distance Inputs */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] text-stone-600 mb-1">Distance (km)</label>
              <input
                type="number"
                min={0}
                step={0.5}
                placeholder={`${calc.distanceKm} km`}
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                className="w-full px-2.5 py-2 border border-stone-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-stone-600 mb-1">Actual Weight (kg)</label>
              <input
                type="number"
                min={0.05}
                step={0.1}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="w-full px-2.5 py-2 border border-stone-200 rounded-lg font-mono"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-[11px] text-stone-600 mb-1">Volumetric / Chargeable</label>
              <div className="px-2.5 py-2 bg-stone-50 border border-stone-200 rounded-lg font-mono text-stone-800">
                {calc.volumetricWeightKg} / <strong>{calc.chargeableWeightKg} kg</strong>
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-stone-600 mb-1">Length (cm)</label>
              <input
                type="number"
                min={1}
                value={lengthCm}
                onChange={(e) => setLengthCm(e.target.value)}
                className="w-full px-2.5 py-2 border border-stone-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-stone-600 mb-1">Width (cm)</label>
              <input
                type="number"
                min={1}
                value={widthCm}
                onChange={(e) => setWidthCm(e.target.value)}
                className="w-full px-2.5 py-2 border border-stone-200 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-stone-600 mb-1">Height (cm)</label>
              <input
                type="number"
                min={1}
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                className="w-full px-2.5 py-2 border border-stone-200 rounded-lg font-mono"
              />
            </div>
          </div>

          {/* Rule Breakdown */}
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 space-y-1">
            <div className="flex items-center justify-between font-bold text-emerald-950">
              <span>Rule-Calculated Fee (नियम अनुसार शुल्क)</span>
              <span className="font-mono text-sm">{formatINR(calc.totalFee)}</span>
            </div>
            {calc.breakdownLines.map((line, i) => (
              <p key={i} className="text-[11px] text-emerald-900">
                • {line}
              </p>
            ))}
          </div>

          {/* Manual override + collection mode */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                Final Delivery Charge (₹) — optional override
              </label>
              <input
                type="number"
                min={0}
                step={1}
                placeholder={`Auto: ${calc.totalFee}`}
                value={customCharge}
                onChange={(e) => setCustomCharge(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg font-mono text-sm font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                Payment Ref / Note (optional)
              </label>
              <input
                type="text"
                placeholder="UPI Ref / Cash / Extra Box"
                value={paymentRef}
                onChange={(e) => setPaymentRef(e.target.value)}
                className="w-full px-3 py-2 border border-stone-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setCollectionMode('collect_now')}
              className={`px-3 py-2.5 rounded-xl border text-left font-semibold transition ${
                collectionMode === 'collect_now'
                  ? 'border-emerald-800 bg-emerald-50 text-emerald-950 ring-1 ring-emerald-800'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-800" />
                <span>Collect Now (अभी वसूलें)</span>
              </div>
              <p className="text-[10px] font-normal text-stone-500 mt-0.5">
                Marks delivery fee as Paid
              </p>
            </button>
            <button
              type="button"
              onClick={() => setCollectionMode('add_to_due')}
              className={`px-3 py-2.5 rounded-xl border text-left font-semibold transition ${
                collectionMode === 'add_to_due'
                  ? 'border-amber-600 bg-amber-50 text-amber-950 ring-1 ring-amber-600'
                  : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <IndianRupee className="w-3.5 h-3.5 text-amber-700" />
                <span>Add to Order Due (COD बाकी)</span>
              </div>
              <p className="text-[10px] font-normal text-stone-500 mt-0.5">
                Adds difference to Balance Due
              </p>
            </button>
          </div>

          {/* Summary preview */}
          <div className="bg-stone-50 border border-stone-200 rounded-xl p-3 space-y-1 font-mono text-[11px]">
            <div className="flex justify-between text-stone-600">
              <span>Previous Shipping Fee</span>
              <span>{formatINR(prevShippingFee)}</span>
            </div>
            <div className="flex justify-between font-semibold text-stone-900">
              <span>New Shipping Fee ({feeDiff >= 0 ? `+${formatINR(feeDiff)}` : formatINR(feeDiff)})</span>
              <span>{formatINR(finalShippingFee)}</span>
            </div>
            <div className="flex justify-between text-stone-700 pt-1 border-t border-stone-200">
              <span>New Grand Total</span>
              <span className="font-bold">{formatINR(nextGrandTotal)}</span>
            </div>
            <div className="flex justify-between text-emerald-900">
              <span>Paid → Balance Due</span>
              <span>
                {formatINR(nextAmountPaid)} → {formatINR(nextBalanceDue)}
              </span>
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
              {errorMsg}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-stone-300 text-stone-700 rounded-lg font-medium hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-900 text-white rounded-lg font-semibold hover:bg-emerald-950 disabled:opacity-50"
            >
              <IndianRupee className="w-3.5 h-3.5" />
              {saving
                ? 'Saving...'
                : collectionMode === 'collect_now'
                  ? `Collect ${formatINR(finalShippingFee)}`
                  : `Update Charge (${formatINR(finalShippingFee)})`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
