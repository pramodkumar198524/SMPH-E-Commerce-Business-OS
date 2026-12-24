import React, { useState } from 'react';
import {
  ChevronDown,
  Clock,
  HelpCircle,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  PhoneCall,
  Star,
} from 'lucide-react';
import { PublicStoreSettings } from '../types/commerce';
import { buildWhatsAppLink } from '../utils/commerceHelpers';
import { getStoreLocationMapsUrl, sanitizeStoreLocations } from '../utils/locationHelpers';

interface StorefrontInfoFooterSectionProps {
  settings: PublicStoreSettings;
}

const CALLBACK_STORAGE_KEY = 'vb_callback_requests_v1';

const FAQS = [
  {
    q: 'What are your delivery timings?',
    a: 'Local orders are dispatched daily during shop hours and delivered within the selected time slot. Outstation orders ship via courier with tracking.',
  },
  {
    q: 'How do returns, replacements, or warranty claims work?',
    a: 'You can request a return from Track Order or check serial/IMEI coverage using the Warranty button in the header.',
  },
  {
    q: 'Do you support GST invoices & bulk wholesale orders?',
    a: 'Yes! Enable B2B GST invoice during checkout or use Bulk Order in the header for wholesale pricing and quotes.',
  },
];

export function StorefrontInfoFooterSection({ settings }: StorefrontInfoFooterSectionProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [cbName, setCbName] = useState('');
  const [cbPhone, setCbPhone] = useState('');
  const [cbSubmitted, setCbSubmitted] = useState(false);

  const activeBranches = sanitizeStoreLocations(settings.storeLocations || []).filter(
    (loc) => loc.isActive,
  );

  const handleCallback = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cbName.trim() || cbPhone.trim().length < 6) return;
    try {
      const raw = localStorage.getItem(CALLBACK_STORAGE_KEY);
      const list = raw ? JSON.parse(raw) : [];
      const next = [
        { name: cbName.trim(), phone: cbPhone.trim(), createdAt: new Date().toISOString() },
        ...(Array.isArray(list) ? list : []),
      ].slice(0, 20);
      localStorage.setItem(CALLBACK_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    setCbSubmitted(true);
    const waUrl = buildWhatsAppLink(
      settings.whatsappNumber,
      `Callback Request from ${cbName.trim()} (${cbPhone.trim()}) via ${settings.storeName} storefront.`,
    );
    setTimeout(() => {
      window.location.assign(waUrl);
    }, 300);
  };

  return (
    <div className="border-b border-stone-200 pb-6 mb-6 space-y-6 text-xs">
      {activeBranches.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="font-semibold text-stone-900 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-emerald-800" />
            Our Store Locations ({activeBranches.length})
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeBranches.map((loc) => {
              const mapsUrl = getStoreLocationMapsUrl(loc);
              const digitsPhone = (loc.phone || '').replace(/[^\d+]/g, '');
              return (
                <div
                  key={loc.id}
                  className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-stone-900">{loc.name}</span>
                      {loc.isPrimary && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                          <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                          Main
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-stone-600 leading-relaxed">
                      {loc.address}
                      {loc.area ? `, ${loc.area}` : ''}
                      {(loc.city || loc.state || loc.pincode) && (
                        <>
                          {' — '}
                          {[loc.city, loc.state].filter(Boolean).join(', ')}
                          {loc.pincode ? ` (${loc.pincode})` : ''}
                        </>
                      )}
                    </p>
                    {loc.openingHours && (
                      <p className="text-[11px] text-stone-500 flex items-center gap-1">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>{loc.openingHours}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-800 whitespace-nowrap"
                    >
                      <Navigation className="w-3 h-3" />
                      Directions
                    </a>
                    {digitsPhone && (
                      <a
                        href={`tel:${digitsPhone}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-800 hover:bg-stone-100 whitespace-nowrap"
                      >
                        <Phone className="w-3 h-3" />
                        Call
                      </a>
                    )}
                    <a
                      href={buildWhatsAppLink(
                        loc.phone || settings.whatsappNumber,
                        `Hi ${settings.storeName} (${loc.name}), I would like to visit / inquire about your store.`,
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                    >
                      <MessageCircle className="w-3 h-3" />
                      WhatsApp
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Store Timings & Quick Contact */}
        <div className="space-y-2.5">
          <h4 className="font-semibold text-stone-900 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-emerald-800" />
            Store Timings &amp; Support
          </h4>
          <div className="text-stone-600 space-y-1">
            <p>Mon – Sat: <strong className="text-stone-800">9:30 AM – 8:30 PM</strong></p>
            <p>Sunday: <strong className="text-stone-800">10:30 AM – 6:00 PM</strong></p>
            <p className="pt-1 text-[11px] text-stone-500">
              Serving {settings.storeCity}, {settings.storeState} ({settings.storePincode}) &amp; pan-India shipping.
            </p>
          </div>
          <a
            href={buildWhatsAppLink(settings.whatsappNumber, `Hi ${settings.storeName}, I need help with an order.`)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp Quick Help
          </a>
        </div>

        {/* Expandable FAQ */}
        <div className="space-y-2">
          <h4 className="font-semibold text-stone-900 flex items-center gap-1.5">
            <HelpCircle className="w-4 h-4 text-emerald-800" />
            Quick FAQs
          </h4>
          <div className="space-y-1.5">
            {FAQS.map((item, idx) => (
              <div key={item.q} className="rounded-lg border border-stone-200 bg-stone-50/70">
                <button
                  type="button"
                  onClick={() => setOpenFaq((cur) => (cur === idx ? null : idx))}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left font-medium text-stone-800"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 text-stone-500 transition-transform ${
                      openFaq === idx ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openFaq === idx && (
                  <p className="px-3 pb-2.5 text-[11px] text-stone-600 leading-relaxed">{item.a}</p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* 1-Tap Callback Request */}
        <div className="space-y-2">
          <h4 className="font-semibold text-stone-900 flex items-center gap-1.5">
            <PhoneCall className="w-4 h-4 text-emerald-800" />
            Request a Callback
          </h4>
          {cbSubmitted ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-900 space-y-1">
              <p className="font-semibold">Request saved! Opening WhatsApp...</p>
              <button
                type="button"
                onClick={() => {
                  setCbSubmitted(false);
                  setCbName('');
                  setCbPhone('');
                }}
                className="text-[11px] underline font-medium"
              >
                Send another request
              </button>
            </div>
          ) : (
            <form onSubmit={handleCallback} className="space-y-2">
              <input
                required
                value={cbName}
                onChange={(e) => setCbName(e.target.value)}
                placeholder="Your name"
                className="w-full rounded-lg border border-stone-200 px-3 py-1.5 text-xs bg-white"
              />
              <input
                required
                type="tel"
                value={cbPhone}
                onChange={(e) => setCbPhone(e.target.value)}
                placeholder="Mobile number (WhatsApp)"
                className="w-full rounded-lg border border-stone-200 px-3 py-1.5 text-xs bg-white"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 whitespace-nowrap"
              >
                Request Callback
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
