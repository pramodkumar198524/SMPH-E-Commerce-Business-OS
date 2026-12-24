import React, { useEffect, useState } from 'react';
import { Gift, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { Product } from '../types/commerce';
import {
  BogoOffer,
  BogoRewardType,
  loadBogoOffers,
  saveBogoOffers,
} from '../utils/bogoOffers';
import { isCouponExpired } from '../utils/couponRules';
import { formatINR } from '../utils/commerceHelpers';

interface BogoOfferBuilderCardProps {
  products: Product[];
}

export const BogoOfferBuilderCard: React.FC<BogoOfferBuilderCardProps> = ({
  products,
}) => {
  const [offers, setOffers] = useState<BogoOffer[]>(() => loadBogoOffers());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [buyProductId, setBuyProductId] = useState('');
  const [buyQty, setBuyQty] = useState('2');
  const [rewardType, setRewardType] = useState<BogoRewardType>('free_item');
  const [rewardProductId, setRewardProductId] = useState('');
  const [rewardQty, setRewardQty] = useState('1');
  const [rewardGiftName, setRewardGiftName] = useState('');
  const [rewardValue, setRewardValue] = useState('199');
  const [validUntil, setValidUntil] = useState('2026-12-31');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const sync = () => setOffers(loadBogoOffers());
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  const persist = (next: BogoOffer[]) => {
    setOffers(next);
    saveBogoOffers(next);
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setBuyProductId('');
    setBuyQty('2');
    setRewardType('free_item');
    setRewardProductId('');
    setRewardQty('1');
    setRewardGiftName('');
    setRewardValue('199');
    setValidUntil('2026-12-31');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) return;
    const entry: BogoOffer = {
      id: editingId || `bogo_${Date.now()}`,
      title: title.trim().slice(0, 100),
      isActive: true,
      buyProductId,
      buyQty: Math.max(1, Math.floor(Number(buyQty) || 2)),
      rewardType,
      rewardProductId: rewardType === 'free_item' ? rewardProductId : '',
      rewardQty: Math.max(1, Math.floor(Number(rewardQty) || 1)),
      rewardGiftName: rewardType === 'free_gift_value' ? rewardGiftName.trim().slice(0, 80) : '',
      rewardValue: rewardType === 'free_gift_value' ? Math.max(0, Number(rewardValue) || 0) : 0,
      validUntil,
    };
    const next = editingId
      ? offers.map((o) => (o.id === editingId ? { ...entry, isActive: o.isActive } : o))
      : [entry, ...offers];
    persist(next);
    setNotice(editingId ? 'Offer updated & synced live.' : 'Buy X Get Y / Gift offer created live.');
    resetForm();
    window.setTimeout(() => setNotice(''), 2500);
  };

  const handleEdit = (o: BogoOffer) => {
    setEditingId(o.id);
    setTitle(o.title);
    setBuyProductId(o.buyProductId);
    setBuyQty(String(o.buyQty));
    setRewardType(o.rewardType);
    setRewardProductId(o.rewardProductId);
    setRewardQty(String(o.rewardQty));
    setRewardGiftName(o.rewardGiftName);
    setRewardValue(String(o.rewardValue));
    setValidUntil(o.validUntil || '2026-12-31');
  };

  const getProductName = (id: string) =>
    id ? products.find((p) => p.id === id)?.name || 'Selected Product' : 'Any Product';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <form
        onSubmit={handleSave}
        className="lg:col-span-5 bg-stone-50/70 border border-stone-200 rounded-xl p-4 space-y-3 text-xs"
      >
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-semibold text-stone-900 flex items-center gap-1.5">
            <Gift className="w-4 h-4 text-emerald-800" />
            {editingId ? 'Edit Offer' : 'New Buy X Get Y / Gift Offer'}
          </h4>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-stone-900"
            >
              <X className="w-3 h-3" /> Cancel
            </button>
          )}
        </div>

        <div>
          <label className="block text-stone-600 mb-1">Offer Title *</label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Buy 2 Get 1 Free"
            className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-stone-600 mb-1">Trigger Product</label>
            <select
              value={buyProductId}
              onChange={(e) => setBuyProductId(e.target.value)}
              className="w-full px-2.5 py-2 border border-stone-200 rounded-lg bg-white"
            >
              <option value="">Any Product in Cart</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-stone-600 mb-1">Buy Qty (X)</label>
            <input
              type="number"
              min={1}
              value={buyQty}
              onChange={(e) => setBuyQty(e.target.value)}
              className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white font-mono tabular-nums"
            />
          </div>
        </div>

        <div>
          <label className="block text-stone-600 mb-1">Reward Type</label>
          <select
            value={rewardType}
            onChange={(e) => setRewardType(e.target.value as BogoRewardType)}
            className="w-full px-2.5 py-2 border border-stone-200 rounded-lg bg-white"
          >
            <option value="free_item">Free Product (Y Free)</option>
            <option value="free_gift_value">Free Gift / Bonus Value (₹)</option>
          </select>
        </div>

        {rewardType === 'free_item' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-stone-600 mb-1">Free Product</label>
              <select
                value={rewardProductId}
                onChange={(e) => setRewardProductId(e.target.value)}
                className="w-full px-2.5 py-2 border border-stone-200 rounded-lg bg-white"
              >
                <option value="">Same as Buy Product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} (₹{p.price})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-stone-600 mb-1">Free Qty (Y)</label>
              <input
                type="number"
                min={1}
                value={rewardQty}
                onChange={(e) => setRewardQty(e.target.value)}
                className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white font-mono tabular-nums"
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-stone-600 mb-1">Gift Name</label>
              <input
                value={rewardGiftName}
                onChange={(e) => setRewardGiftName(e.target.value)}
                placeholder="e.g. Steel Spoon Set"
                className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white"
              />
            </div>
            <div>
              <label className="block text-stone-600 mb-1">Discount / Gift Value (₹)</label>
              <input
                type="number"
                min={0}
                value={rewardValue}
                onChange={(e) => setRewardValue(e.target.value)}
                className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white font-mono tabular-nums"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-stone-600 mb-1">Valid Until</label>
          <input
            type="date"
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
            className="w-full px-3 py-2 border border-stone-200 rounded-lg bg-white font-mono"
          />
        </div>

        <p className="text-[11px] text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-2">
          Auto Best-Discount Rule: Storefront and POS compare Coupon, Wholesale Slab, and Buy X Get Y offers, applying only the single highest saving automatically.
        </p>

        {notice && (
          <p className="text-[11px] font-semibold text-emerald-800">{notice}</p>
        )}

        <button
          type="submit"
          className="w-full py-2.5 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 inline-flex items-center justify-center gap-1.5"
        >
          {editingId ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {editingId ? 'Update Offer' : 'Save Offer'}
        </button>
      </form>

      <div className="lg:col-span-7 border border-stone-200 rounded-xl bg-white p-4 space-y-3 text-xs">
        <h4 className="font-semibold text-stone-900">
          Configured Buy X Get Y &amp; Free Gift Offers ({offers.length})
        </h4>
        {offers.length === 0 ? (
          <div className="py-10 text-center text-stone-400">
            <Gift className="w-6 h-6 mx-auto mb-1.5 opacity-50" />
            No BOGO or Free Gift offers yet. Create one on the left to activate automatically on Storefront &amp; POS.
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {offers.map((o) => {
              const expired = o.validUntil ? isCouponExpired(o.validUntil) : false;
              return (
                <div key={o.id} className="py-3 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-stone-900">{o.title}</span>
                      {expired && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-semibold">
                          Expired
                        </span>
                      )}
                    </div>
                    <p className="text-stone-600">
                      Buy <strong>{o.buyQty}x</strong> {getProductName(o.buyProductId)} → Get{' '}
                      {o.rewardType === 'free_item' ? (
                        <>
                          <strong>{o.rewardQty}x</strong>{' '}
                          {o.rewardProductId ? getProductName(o.rewardProductId) : 'same item'} Free
                        </>
                      ) : (
                        <>
                          <strong>{o.rewardGiftName || 'Free Gift'}</strong> ({formatINR(o.rewardValue)})
                        </>
                      )}
                    </p>
                    <p className="text-[11px] text-stone-400 font-mono">
                      Valid till {o.validUntil || 'No expiry'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEdit(o)}
                      className="p-1.5 rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-50"
                      title="Edit offer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        persist(
                          offers.map((item) =>
                            item.id === o.id ? { ...item, isActive: !item.isActive } : item,
                          ),
                        )
                      }
                      className={`px-2.5 py-1.5 rounded-lg border font-semibold whitespace-nowrap ${
                        o.isActive && !expired
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : 'bg-stone-50 border-stone-200 text-stone-500'
                      }`}
                    >
                      {o.isActive ? 'Active' : 'Paused'}
                    </button>
                    <button
                      type="button"
                      onClick={() => persist(offers.filter((item) => item.id !== o.id))}
                      className="p-1.5 text-stone-400 hover:text-red-700"
                      title="Delete offer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
