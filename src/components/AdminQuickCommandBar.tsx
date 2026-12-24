import React, { useMemo, useState } from 'react';
import {
  Bell,
  Calculator,
  CalendarClock,
  Megaphone,
  Music,
  Package,
  Power,
  Search,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { Customer, Order, Product } from '../types/commerce';
import { formatINR } from '../utils/commerceCore';
import type { AdminTab } from './AdminDashboard';

interface AdminQuickCommandBarProps {
  lang: 'en' | 'hi';
  isAdmin: boolean;
  storeOnline: boolean;
  pendingOrdersCount: number;
  orders: Order[];
  products: Product[];
  customers: Customer[];
  onNavigateTab: (tab: AdminTab) => void;
  onOpenRingtoneSettings: () => void;
  onOpenOrderPageEditor: () => void;
  onOpenStoreAvailability: () => void;
  onQuickToggleStore?: () => void;
  togglingStore?: boolean;
  onTestOrderAlert: () => void;
  onSearchPickOrder?: (orderNumber: string) => void;
}

interface SearchHit {
  id: string;
  kind: 'tab' | 'order' | 'product' | 'customer';
  title: string;
  subtitle: string;
  onSelect: () => void;
}

export const AdminQuickCommandBar: React.FC<AdminQuickCommandBarProps> = ({
  lang,
  isAdmin,
  storeOnline,
  pendingOrdersCount,
  orders,
  products,
  customers,
  onNavigateTab,
  onOpenRingtoneSettings,
  onOpenOrderPageEditor,
  onOpenStoreAvailability,
  onQuickToggleStore,
  togglingStore = false,
  onTestOrderAlert,
}) => {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const hi = lang === 'hi';

  const quickRoutes = useMemo<Array<{ id: string; hi: string; en: string; keywords: string; action: () => void }>>(
    () => [
      { id: 'rt_orders', hi: 'ऑर्डर व कूरियर', en: 'Orders & Couriers', keywords: 'orders awb delivery pending', action: () => onNavigateTab('orders') },
      { id: 'rt_pos', hi: 'POS बिल और खाता', en: 'POS Billing & Khata', keywords: 'pos bill khata invoice gst', action: () => onNavigateTab('pos') },
      { id: 'rt_catalog', hi: 'प्रोडक्ट्स, Excel और PDF कैटलॉग', en: 'Products, Excel & PDF', keywords: 'product catalog pdf excel stock', action: () => onNavigateTab('catalog') },
      { id: 'rt_crm', hi: 'ग्राहक (CRM) और छूटे कार्ट', en: 'CRM & Abandoned Carts', keywords: 'crm customer wallet loyalty cart', action: () => onNavigateTab('crm') },
      { id: 'rt_services', hi: 'सर्विस बुकिंग', en: 'Service Bookings', keywords: 'service booking slot', action: () => onNavigateTab('services') },
      { id: 'rt_coupons', hi: 'कूपन, ऑफर व अनाउंसमेंट बार', en: 'Coupons & Announcement Bar', keywords: 'coupon offer flash sale banner announcement bar', action: () => onNavigateTab('coupons') },
      { id: 'rt_greeting', hi: 'ग्रीटिंग कार्ड स्टूडियो', en: 'Greeting Card Studio', keywords: 'greeting card festival poster banner', action: () => onNavigateTab('greeting_studio') },
      { id: 'rt_popups', hi: 'स्मार्ट पॉपअप व 4x रिमाइंडर', en: 'Smart Popups & Reminders', keywords: 'popup interest reminder notification', action: () => onNavigateTab('smart_popups') },
      { id: 'rt_settings', hi: 'स्टोर सेटिंग्स', en: 'Settings', keywords: 'settings logo gst domain payment', action: () => onNavigateTab('settings') },
      ...(isAdmin
        ? [
            { id: 'rt_ringtone', hi: 'ऑर्डर रिंगटोन, अपलोड व जनरेटर', en: 'Order Ringtone, Upload & Generator', keywords: 'ringtone sound tune music upload timer alert', action: onOpenRingtoneSettings },
            { id: 'rt_orderpage', hi: 'ऑर्डर पेज कस्टमाइज़ (ड्रैग & ड्रॉप)', en: 'Customize Order Page', keywords: 'order page checkout fields drag drop box', action: onOpenOrderPageEditor },
            { id: 'rt_avail', hi: 'स्टोर ऑनलाइन / ऑफलाइन व टाइमिंग', en: 'Store Online / Offline Schedule', keywords: 'store online offline open close timer', action: onOpenStoreAvailability },
          ]
        : []),
    ],
    [isAdmin, onNavigateTab, onOpenRingtoneSettings, onOpenOrderPageEditor, onOpenStoreAvailability],
  );

  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const results: SearchHit[] = [];

    quickRoutes.forEach((rt) => {
      if (
        rt.hi.toLowerCase().includes(q) ||
        rt.en.toLowerCase().includes(q) ||
        rt.keywords.includes(q)
      ) {
        results.push({
          id: rt.id,
          kind: 'tab',
          title: hi ? rt.hi : rt.en,
          subtitle: hi ? 'सेक्शन / टूल खोलें' : 'Open section / tool',
          onSelect: rt.action,
        });
      }
    });

    orders.slice(0, 80).forEach((ord) => {
      const hay = `${ord.orderNumber} ${ord.customerName} ${ord.customerPhone} ${ord.status}`.toLowerCase();
      if (hay.includes(q)) {
        results.push({
          id: `ord_${ord.id}`,
          kind: 'order',
          title: `${ord.orderNumber} · ${ord.customerName}`,
          subtitle: `${formatINR(ord.grandTotal)} · ${ord.status.replace(/_/g, ' ')}`,
          onSelect: () => onNavigateTab('orders'),
        });
      }
    });

    products.slice(0, 80).forEach((prod) => {
      const hay = `${prod.name} ${prod.sku} ${prod.category}`.toLowerCase();
      if (hay.includes(q)) {
        results.push({
          id: `prod_${prod.id}`,
          kind: 'product',
          title: prod.name,
          subtitle: `${prod.sku} · ${formatINR(prod.price)} · Stock: ${prod.stock}`,
          onSelect: () => onNavigateTab('catalog'),
        });
      }
    });

    customers.slice(0, 80).forEach((cust) => {
      const hay = `${cust.name} ${cust.phone} ${cust.city || ''}`.toLowerCase();
      if (hay.includes(q)) {
        results.push({
          id: `cust_${cust.id}`,
          kind: 'customer',
          title: cust.name,
          subtitle: `${cust.phone}${cust.city ? ` · ${cust.city}` : ''}`,
          onSelect: () => onNavigateTab('crm'),
        });
      }
    });

    return results.slice(0, 12);
  }, [query, quickRoutes, orders, products, customers, hi, onNavigateTab]);

  return (
    <div className="bg-white border border-stone-200 rounded-2xl p-3.5 shadow-xs space-y-3">
      {/* Global Admin Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 160)}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setQuery('');
              setFocused(false);
            } else if (e.key === 'Enter' && hits.length > 0) {
              e.preventDefault();
              hits[0].onSelect();
              setQuery('');
              setFocused(false);
            }
          }}
          placeholder={
            hi
              ? 'तुरंत खोजें: ऑर्डर नंबर, ग्राहक, प्रोडक्ट, रिंगटोन, सेटिंग...'
              : 'Quick search: order #, customer, product, ringtone, settings...'
          }
          className="w-full pl-10 pr-9 py-2 text-xs sm:text-sm bg-stone-50 border border-stone-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-800"
            aria-label={hi ? 'खोज साफ़ करें' : 'Clear search'}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {focused && query.trim().length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white border border-stone-200 rounded-xl shadow-xl overflow-hidden max-h-80 overflow-y-auto">
            {hits.length === 0 ? (
              <div className="px-4 py-3 text-xs text-stone-500">
                {hi ? 'कोई परिणाम नहीं मिला।' : 'No matching items found.'}
              </div>
            ) : (
              hits.map((hit) => (
                <button
                  key={hit.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    hit.onSelect();
                    setQuery('');
                    setFocused(false);
                  }}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left hover:bg-emerald-50 border-b border-stone-100 last:border-b-0"
                >
                  <span className="w-7 h-7 rounded-lg bg-stone-100 text-emerald-900 flex items-center justify-center shrink-0">
                    {hit.kind === 'order' ? (
                      <ShoppingCart className="w-3.5 h-3.5" />
                    ) : hit.kind === 'product' ? (
                      <Package className="w-3.5 h-3.5" />
                    ) : hit.kind === 'customer' ? (
                      <Users className="w-3.5 h-3.5" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-stone-900 truncate">{hit.title}</p>
                    <p className="text-[11px] text-stone-500 truncate">{hit.subtitle}</p>
                  </div>
                  <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 shrink-0">
                    {hit.kind}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* Quick Actions Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-bold text-stone-500 mr-1">
          {hi ? 'तेज़ एक्शन:' : 'Quick Actions:'}
        </span>
        <button
          type="button"
          onClick={() => onNavigateTab('orders')}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 text-[11px] font-bold hover:bg-emerald-100"
        >
          <ShoppingCart className="w-3.5 h-3.5 text-emerald-800" />
          {hi ? 'ऑर्डर' : 'Orders'}
          {pendingOrdersCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-extrabold tabular-nums">
              {pendingOrdersCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('pos')}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stone-50 border border-stone-200 text-stone-800 text-[11px] font-semibold hover:bg-stone-100"
        >
          <Calculator className="w-3.5 h-3.5 text-emerald-800" />
          {hi ? 'नया POS बिल' : 'New POS Bill'}
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('catalog')}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stone-50 border border-stone-200 text-stone-800 text-[11px] font-semibold hover:bg-stone-100"
        >
          <Package className="w-3.5 h-3.5 text-emerald-800" />
          {hi ? 'प्रोडक्ट / PDF' : 'Products / PDF'}
        </button>
        {isAdmin && (
          <>
            <button
              type="button"
              onClick={onOpenRingtoneSettings}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-violet-50 border border-violet-200 text-violet-950 text-[11px] font-semibold hover:bg-violet-100"
            >
              <Music className="w-3.5 h-3.5" />
              {hi ? 'रिंगटोन व टाइमर' : 'Ringtone & Timer'}
            </button>
            <button
              type="button"
              onClick={onOpenOrderPageEditor}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-[11px] font-semibold hover:bg-amber-100"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {hi ? 'ऑर्डर पेज' : 'Order Page'}
            </button>
            <div className="inline-flex items-center rounded-lg overflow-hidden border border-stone-200">
              <button
                type="button"
                disabled={togglingStore}
                onClick={onQuickToggleStore ?? onOpenStoreAvailability}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold transition-colors disabled:opacity-60 ${
                  storeOnline
                    ? 'bg-emerald-50 text-emerald-950 hover:bg-rose-50 hover:text-rose-900'
                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                {togglingStore
                  ? hi
                    ? 'बदल रहे हैं...'
                    : 'Updating...'
                  : storeOnline
                    ? hi
                      ? 'ऑफलाइन करें'
                      : 'Go Offline'
                    : hi
                      ? 'ऑनलाइन करें'
                      : 'Go Online'}
              </button>
              <button
                type="button"
                onClick={onOpenStoreAvailability}
                title={hi ? 'टाइमिंग व ऑटो शेड्यूल' : 'Schedule & auto timing'}
                className="inline-flex items-center justify-center px-2 py-1.5 bg-stone-50 text-stone-700 border-l border-stone-200 hover:bg-stone-100"
              >
                <CalendarClock className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('coupons')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stone-50 border border-stone-200 text-stone-800 text-[11px] font-semibold hover:bg-stone-100"
            >
              <Megaphone className="w-3.5 h-3.5 text-emerald-800" />
              {hi ? 'अनाउंसमेंट बार' : 'Announcement'}
            </button>
          </>
        )}
        <button
          type="button"
          onClick={onTestOrderAlert}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-stone-900 text-white text-[11px] font-bold hover:bg-stone-800 ml-auto"
        >
          <Bell className="w-3.5 h-3.5 text-amber-300" />
          {hi ? 'टेस्ट रिंग अलर्ट' : 'Test Ring Alert'}
        </button>
      </div>
    </div>
  );
};
