import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, FileDown, MapPin } from 'lucide-react';
import { Order, PublicStoreSettings } from '../types/commerce';
import { downloadRouteSheetPdf, formatINR } from '../utils/commerceHelpers';

interface RouteManifestCardProps {
  orders: Order[];
  settings: PublicStoreSettings;
}

export const RouteManifestCard: React.FC<RouteManifestCardProps> = ({
  orders,
  settings,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());

  const activeGroups = useMemo(() => {
    const dispatchable = orders.filter((o) =>
      ['pending', 'confirmed', 'packed', 'shipped', 'out_for_delivery'].includes(o.status),
    );
    const map = new Map<string, { pincode: string; area: string; orders: Order[] }>();
    dispatchable.forEach((o) => {
      const pin = o.pincode || '000000';
      const existing = map.get(pin) || {
        pincode: pin,
        area: o.area || o.city || 'Zone',
        orders: [],
      };
      existing.orders.push(o);
      map.set(pin, existing);
    });
    return Array.from(map.values()).sort((a, b) => b.orders.length - a.orders.length);
  }, [orders]);

  const totalStops = activeGroups.reduce((s, g) => s + g.orders.length, 0);
  const todayStr = new Date().toISOString().slice(0, 10);

  const toggleChecked = (orderId: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
      <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 bg-stone-50/70">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-900 text-white flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              Area-Wise Delivery Route Manifest ({totalStops} stop{totalStops === 1 ? '' : 's'})
            </h3>
            <p className="text-[11px] text-stone-500">
              {activeGroups.length} pincode zone(s) · {checkedIds.size} packed checked
            </p>
          </div>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-stone-500 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-stone-500 shrink-0" />
          )}
        </button>

        <button
          type="button"
          disabled={totalStops === 0}
          onClick={() => downloadRouteSheetPdf(activeGroups, settings, todayStr)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
        >
          <FileDown className="w-3.5 h-3.5" />
          Download Route Sheet PDF
        </button>
      </div>

      {expanded && (
        <div className="p-4 space-y-3 border-t border-stone-200">
          {activeGroups.length === 0 ? (
            <p className="text-center text-xs text-stone-500 py-4">
              No active deliveries to group right now.
            </p>
          ) : (
            activeGroups.map((group) => (
              <div key={group.pincode} className="border border-stone-200 rounded-lg overflow-hidden">
                <div className="px-3.5 py-2 bg-stone-50 border-b border-stone-200 flex items-center justify-between text-xs font-bold text-stone-800">
                  <span>
                    {group.area} · PIN {group.pincode}
                  </span>
                  <span className="tabular-nums">{group.orders.length} stop(s)</span>
                </div>
                <div className="divide-y divide-stone-100">
                  {group.orders.map((o) => {
                    const checked = checkedIds.has(o.id);
                    return (
                      <label
                        key={o.id}
                        className={`px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs cursor-pointer ${
                          checked ? 'bg-emerald-50/60' : 'hover:bg-stone-50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleChecked(o.id)}
                            className="accent-emerald-800"
                          />
                          <div className="min-w-0">
                            <span className={`font-mono font-bold ${checked ? 'line-through text-stone-400' : 'text-stone-900'}`}>
                              {o.orderNumber}
                            </span>
                            <span className="ml-2 text-stone-700">{o.customerName}</span>
                            <p className="text-[11px] text-stone-500 truncate">{o.address}</p>
                          </div>
                        </div>
                        <span className="font-mono text-[11px] font-semibold tabular-nums shrink-0">
                          {o.balanceDue > 0 ? `COD ${formatINR(o.balanceDue)}` : 'PREPAID'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
