import React, { useState } from 'react';
import { Layers, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { WholesaleTier } from '../types/commerce';
import { formatINR } from '../utils/commerceHelpers';
import {
  computeWholesaleDiscount,
  DEFAULT_WHOLESALE_TIERS,
  loadWholesaleTiers,
  saveWholesaleTiers,
} from '../utils/wholesaleTiers';

export function WholesaleTiersCard() {
  const [tiers, setTiers] = useState<WholesaleTier[]>(() => loadWholesaleTiers());
  const [name, setName] = useState('');
  const [minQty, setMinQty] = useState('25');
  const [discountPct, setDiscountPct] = useState('20');
  const [simQty, setSimQty] = useState('12');
  const [simGross, setSimGross] = useState('10000');

  const commit = (next: WholesaleTier[]) => {
    const sorted = [...next].sort((a, b) => a.minTotalQty - b.minTotalQty);
    setTiers(sorted);
    saveWholesaleTiers(sorted);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().slice(0, 48);
    if (!cleanName) return;
    const minTotalQty = Math.max(1, Math.floor(Number(minQty) || 1));
    const discountPercent = Math.max(0, Math.min(60, Number(discountPct) || 0));
    const id = `tier_${Date.now()}`;
    commit([
      ...tiers,
      {
        id,
        name: cleanName,
        minTotalQty,
        discountPercent,
        description: `${discountPercent}% bulk slab on ${minTotalQty}+ total units`,
      },
    ]);
    setName('');
  };

  const handleUpdate = (id: string, patch: Partial<WholesaleTier>) => {
    commit(tiers.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const handleDelete = (id: string) => {
    if (tiers.length <= 1) return;
    commit(tiers.filter((t) => t.id !== id));
  };

  const simResult = computeWholesaleDiscount(
    Math.max(0, Number(simGross) || 0),
    Math.max(1, Math.floor(Number(simQty) || 1)),
    tiers,
    'auto',
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-emerald-800" />
            Wholesale Price-List Tiers &amp; Slab Matrix
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Synced live with both Storefront checkout bag and POS billing counter.
          </p>
        </div>
        <button
          type="button"
          onClick={() => commit(DEFAULT_WHOLESALE_TIERS)}
          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
        >
          <RotateCcw className="w-3 h-3" />
          Reset Defaults
        </button>
      </div>

      <div className="space-y-2">
        {tiers.map((tier) => (
          <div
            key={tier.id}
            className="rounded-xl border border-stone-200 bg-white p-3 flex flex-col sm:flex-row sm:items-center gap-2.5"
          >
            <div className="flex-1 min-w-0">
              <input
                value={tier.name}
                onChange={(e) => handleUpdate(tier.id, { name: e.target.value.slice(0, 48) })}
                className="w-full font-semibold text-xs text-stone-900 border-b border-transparent focus:border-emerald-700 outline-none bg-transparent"
              />
              <p className="text-[10px] text-stone-500 mt-0.5">{tier.description}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0 text-xs">
              <label className="flex items-center gap-1 text-[11px] text-stone-600">
                Min Qty
                <input
                  type="number"
                  min={1}
                  value={tier.minTotalQty}
                  onChange={(e) =>
                    handleUpdate(tier.id, {
                      minTotalQty: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                    })
                  }
                  className="w-16 rounded border border-stone-200 px-1.5 py-1 text-right tabular-nums"
                />
              </label>
              <label className="flex items-center gap-1 text-[11px] text-stone-600">
                Off %
                <input
                  type="number"
                  min={0}
                  max={60}
                  step={0.5}
                  value={tier.discountPercent}
                  onChange={(e) =>
                    handleUpdate(tier.id, {
                      discountPercent: Math.max(0, Math.min(60, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-16 rounded border border-stone-200 px-1.5 py-1 text-right tabular-nums"
                />
              </label>
              {tiers.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDelete(tier.id)}
                  className="p-1.5 text-stone-400 hover:text-rose-700 rounded"
                  aria-label={`Delete ${tier.name}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-stone-200 bg-stone-50 p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end text-xs"
      >
        <div className="sm:col-span-5">
          <label className="block text-[10px] font-semibold text-stone-600 mb-1">New Tier Name</label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Super Stockist"
            className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-1.5"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[10px] font-semibold text-stone-600 mb-1">Min Qty</label>
          <input
            type="number"
            min={1}
            value={minQty}
            onChange={(e) => setMinQty(e.target.value)}
            className="w-full rounded-lg border border-stone-200 bg-white px-2 py-1.5 tabular-nums"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[10px] font-semibold text-stone-600 mb-1">Discount %</label>
          <input
            type="number"
            min={0}
            max={60}
            step={0.5}
            value={discountPct}
            onChange={(e) => setDiscountPct(e.target.value)}
            className="w-full rounded-lg border border-stone-200 bg-white px-2 py-1.5 tabular-nums"
          />
        </div>
        <button
          type="submit"
          className="sm:col-span-3 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-900 px-3 py-1.5 font-semibold text-white hover:bg-emerald-950 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Slab
        </button>
      </form>

      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-2 text-xs">
        <p className="font-semibold text-emerald-950">Slab Preview Calculator</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 items-end">
          <label className="text-[11px] text-emerald-900">
            Total Units
            <input
              type="number"
              min={1}
              value={simQty}
              onChange={(e) => setSimQty(e.target.value)}
              className="mt-1 w-full rounded border border-emerald-200 bg-white px-2 py-1 tabular-nums"
            />
          </label>
          <label className="text-[11px] text-emerald-900">
            Bill Value (₹)
            <input
              type="number"
              min={0}
              value={simGross}
              onChange={(e) => setSimGross(e.target.value)}
              className="mt-1 w-full rounded border border-emerald-200 bg-white px-2 py-1 tabular-nums"
            />
          </label>
          <div className="col-span-2 sm:col-span-1 rounded-lg bg-white border border-emerald-200 px-2.5 py-1.5">
            <div className="text-[10px] text-emerald-700 font-medium">
              {simResult.tier?.name || 'No Tier'} ({simResult.tier?.discountPercent || 0}%)
            </div>
            <div className="font-bold text-emerald-950 tabular-nums">
              Save {formatINR(simResult.discountAmount)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
