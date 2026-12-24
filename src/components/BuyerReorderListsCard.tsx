import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardList, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { Product } from '../types/commerce';
import { formatINR } from '../utils/commerceCore';

interface ReorderItem {
  productId: string;
  qty: number;
}

interface ReorderList {
  id: string;
  name: string;
  items: ReorderItem[];
  updatedAtIso: string;
}

interface BuyerReorderListsCardProps {
  products: Product[];
  onAddToCart: (product: Product) => void;
}

const STORAGE_KEY = 'vb_b2b_reorder_lists_v1';

export function BuyerReorderListsCard({
  products,
  onAddToCart,
}: BuyerReorderListsCardProps) {
  const [lists, setLists] = useState<ReorderList[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [showCreate, setShowCreate] = useState(false);
  const [listName, setListName] = useState('');
  const [addingToListId, setAddingToListId] = useState<string | null>(null);
  const [pickProductId, setPickProductId] = useState('');
  const [pickQty, setPickQty] = useState('5');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lists));
    } catch {
      // ignore storage quota errors
    }
  }, [lists]);

  const productMap = useMemo(() => {
    const m = new Map<string, Product>();
    for (const p of products) m.set(p.id, p);
    return m;
  }, [products]);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 2600);
  };

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    const nm = listName.trim();
    if (!nm) return;
    const newList: ReorderList = {
      id: `rl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: nm.slice(0, 60),
      items: [],
      updatedAtIso: new Date().toISOString(),
    };
    setLists((prev) => [newList, ...prev]);
    setListName('');
    setShowCreate(false);
    setAddingToListId(newList.id);
  };

  const handleDeleteList = (id: string) => {
    setLists((prev) => prev.filter((l) => l.id !== id));
    if (addingToListId === id) setAddingToListId(null);
  };

  const handleAddItem = (listId: string) => {
    if (!pickProductId) return;
    const qty = Math.max(1, Math.min(999, Math.round(Number(pickQty) || 1)));
    setLists((prev) =>
      prev.map((l) => {
        if (l.id !== listId) return l;
        const exists = l.items.find((i) => i.productId === pickProductId);
        const nextItems = exists
          ? l.items.map((i) =>
              i.productId === pickProductId ? { ...i, qty: i.qty + qty } : i,
            )
          : [...l.items, { productId: pickProductId, qty }];
        return { ...l, items: nextItems, updatedAtIso: new Date().toISOString() };
      }),
    );
    setPickProductId('');
    setPickQty('5');
  };

  const handleRemoveItem = (listId: string, productId: string) => {
    setLists((prev) =>
      prev.map((l) =>
        l.id === listId
          ? {
              ...l,
              items: l.items.filter((i) => i.productId !== productId),
              updatedAtIso: new Date().toISOString(),
            }
          : l,
      ),
    );
  };

  const handleAddAllToBag = (list: ReorderList) => {
    let addedCount = 0;
    for (const item of list.items) {
      const prod = productMap.get(item.productId);
      if (prod && prod.stock > 0) {
        const times = Math.min(item.qty, prod.stock);
        for (let k = 0; k < times; k += 1) {
          onAddToCart(prod);
        }
        addedCount += 1;
      }
    }
    if (addedCount > 0) {
      flashNotice(`Added ${addedCount} item${addedCount > 1 ? 's' : ''} from "${list.name}" to bag.`);
    } else {
      flashNotice('Items in this list are currently out of stock.');
    }
  };

  return (
    <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <ClipboardList className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">
              Saved B2B Reorder Lists
            </h3>
            <p className="text-xs text-zinc-500">
              Save regular shop stock lists and add everything to bag in one tap
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
        >
          {showCreate ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showCreate ? 'Cancel' : 'New List'}
        </button>
      </div>

      {notice && (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          {notice}
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreateList} className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={listName}
            onChange={(e) => setListName(e.target.value)}
            maxLength={60}
            placeholder="e.g. Monthly Kirana Restock or Festival Counter Box"
            className="min-w-[200px] flex-1 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="whitespace-nowrap rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            Create List
          </button>
        </form>
      )}

      {lists.length === 0 ? (
        <div className="py-6 text-center text-xs text-zinc-500">
          No saved reorder lists yet. Create a list to reorder repeat items faster.
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {lists.map((list) => {
            const listTotal = list.items.reduce((sum, it) => {
              const p = productMap.get(it.productId);
              return sum + (p ? p.price * it.qty : 0);
            }, 0);
            const isAdding = addingToListId === list.id;

            return (
              <div
                key={list.id}
                className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-zinc-900">{list.name}</p>
                    <p className="text-[11px] text-zinc-500 tabular-nums">
                      {list.items.length} item{list.items.length === 1 ? '' : 's'} · Est.{' '}
                      {formatINR(listTotal)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAddingToListId(isAdding ? null : list.id)}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                    >
                      <Plus className="h-3 w-3" />
                      {isAdding ? 'Done' : 'Add Item'}
                    </button>
                    {list.items.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleAddAllToBag(list)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        Add All to Bag
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteList(list.id)}
                      title="Delete list"
                      className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {isAdding && (
                  <div className="mt-2.5 flex flex-wrap gap-2 border-t border-zinc-200 pt-2.5">
                    <select
                      value={pickProductId}
                      onChange={(e) => setPickProductId(e.target.value)}
                      className="min-w-[180px] flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="">Choose a product...</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatINR(p.price)} · Stock {p.stock})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={pickQty}
                      onChange={(e) => setPickQty(e.target.value)}
                      className="w-20 rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                      placeholder="Qty"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddItem(list.id)}
                      disabled={!pickProductId}
                      className="whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-40"
                    >
                      Save Item
                    </button>
                  </div>
                )}

                {list.items.length > 0 && (
                  <div className="mt-2.5 divide-y divide-zinc-200/70 rounded-lg border border-zinc-200 bg-white">
                    {list.items.map((it) => {
                      const p = productMap.get(it.productId);
                      return (
                        <div
                          key={it.productId}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-zinc-800">
                              {p ? p.name : 'Product removed'}
                            </p>
                            {p && (
                              <p className="text-[11px] text-zinc-500 tabular-nums">
                                Qty {it.qty} × {formatINR(p.price)} ={' '}
                                <span className="font-semibold text-zinc-700">
                                  {formatINR(p.price * it.qty)}
                                </span>
                                {p.stock <= 0 && (
                                  <span className="ml-1.5 font-medium text-rose-600">
                                    Out of stock
                                  </span>
                                )}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(list.id, it.productId)}
                            className="rounded p-1 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                            title="Remove item"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
