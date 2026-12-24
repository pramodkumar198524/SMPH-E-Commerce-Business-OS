import React, { useMemo, useState } from 'react';
import { Check, Copy, MessageCircle, Megaphone } from 'lucide-react';
import { Customer, PublicStoreSettings } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceHelpers';

interface WhatsAppBroadcastCardProps {
  customers: Customer[];
  settings: PublicStoreSettings;
}

type AudienceFilter = 'all' | 'repeat' | 'khata_due' | 'vip';

interface BroadcastTemplate {
  id: string;
  label: string;
  body: string;
}

const DEFAULT_TEMPLATES: BroadcastTemplate[] = [
  {
    id: 'festival',
    label: 'Festival Offer',
    body: 'Namaste {{name}}! Festive sale is live at {{store}}. Use our latest offers & get fast doorstep delivery. Visit our store or reply YES to order!',
  },
  {
    id: 'new_arrival',
    label: 'New Arrival',
    body: 'Namaste {{name}}! Fresh stock just arrived at {{store}}. Reply with your requirement or browse our updated catalog today.',
  },
  {
    id: 'restock',
    label: 'Back in Stock',
    body: 'Hi {{name}}, popular items are back in stock at {{store}}! Limited quantity available — message us to reserve yours.',
  },
  {
    id: 'khata',
    label: 'Khata Reminder',
    body: 'Namaste {{name}}, gentle reminder from {{store}} regarding your pending Khata balance of {{due}}. Please settle via UPI/Cash at your convenience. Thank you!',
  },
  {
    id: 'vip',
    label: 'VIP Thank You',
    body: 'Thank you {{name}} for being a valued customer of {{store}}! Enjoy priority dispatch & special wholesale rates on your next order.',
  },
];

export function WhatsAppBroadcastCard({ customers, settings }: WhatsAppBroadcastCardProps) {
  const [selectedTplId, setSelectedTplId] = useState(DEFAULT_TEMPLATES[0].id);
  const [message, setMessage] = useState(DEFAULT_TEMPLATES[0].body);
  const [audience, setAudience] = useState<AudienceFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const vipMin = settings.paymentRules?.buyerPolicies?.vipMinSpend ?? 5000;

  const recipients = useMemo(() => {
    return customers.filter((c) => {
      const digits = (c.phone || '').replace(/\D/g, '');
      if (digits.length < 10) return false;
      if (audience === 'repeat') return c.ordersCount > 1;
      if (audience === 'khata_due') return c.khataBalance > 0;
      if (audience === 'vip') return c.totalSpent >= vipMin && vipMin > 0;
      return true;
    });
  }, [customers, audience, vipMin]);

  const formatForCustomer = (c: Customer) =>
    message
      .replace(/\{\{name\}\}/gi, c.name || 'Customer')
      .replace(/\{\{store\}\}/gi, settings.storeName)
      .replace(/\{\{due\}\}/gi, formatINR(Math.max(0, c.khataBalance)));

  const handleSelectTemplate = (tpl: BroadcastTemplate) => {
    setSelectedTplId(tpl.id);
    setMessage(tpl.body);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-800">
            <Megaphone className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">WhatsApp Broadcast Templates</h3>
            <p className="text-xs text-stone-500">
              Send personalized offers using {'{{name}}'}, {'{{store}}'}, and {'{{due}}'}
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold text-stone-700 tabular-nums">
          {recipients.length} matching {recipients.length === 1 ? 'contact' : 'contacts'}
        </span>
      </div>

      {/* Template Pills */}
      <div className="flex flex-wrap gap-1.5">
        {DEFAULT_TEMPLATES.map((tpl) => {
          const active = tpl.id === selectedTplId;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => handleSelectTemplate(tpl)}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-emerald-900 text-white border-emerald-900'
                  : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
              }`}
            >
              {tpl.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 space-y-1.5">
          <label className="text-[11px] font-semibold text-stone-600">Message Text</label>
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white text-stone-900 focus:outline-none focus:border-emerald-800"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold text-stone-600">Target Audience</label>
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value as AudienceFilter)}
            className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white text-stone-900"
          >
            <option value="all">All Customers with Phone</option>
            <option value="repeat">Repeat Buyers (2+ Orders)</option>
            <option value="khata_due">Customers with Khata Due</option>
            <option value="vip">VIP Buyers (≥ {formatINR(vipMin)})</option>
          </select>
          <button
            type="button"
            onClick={() =>
              handleCopy(
                'template',
                message.replace(/\{\{store\}\}/gi, settings.storeName),
              )
            }
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold border border-stone-300 rounded-lg text-stone-800 hover:bg-stone-50 whitespace-nowrap"
          >
            {copiedId === 'template' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" />
                Copied Template
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Message
              </>
            )}
          </button>
        </div>
      </div>

      {/* Recipient Quick-Send List */}
      {recipients.length === 0 ? (
        <p className="text-xs text-stone-500 border border-dashed border-stone-200 rounded-lg px-3 py-4 text-center">
          No customers match this audience filter.
        </p>
      ) : (
        <div className="max-h-56 overflow-y-auto border border-stone-200 rounded-xl divide-y divide-stone-100">
          {recipients.slice(0, 40).map((c) => {
            const text = formatForCustomer(c);
            return (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-stone-50"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-stone-900 truncate">{c.name}</p>
                  <p className="text-[11px] text-stone-500 font-mono tabular-nums">
                    {c.phone} · {c.ordersCount} orders
                    {c.khataBalance > 0 ? ` · Due ${formatINR(c.khataBalance)}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(c.id, text)}
                    className="inline-flex items-center gap-1 px-2 py-1 border border-stone-200 rounded-md text-stone-700 hover:bg-stone-100 whitespace-nowrap"
                  >
                    {copiedId === c.id ? (
                      <Check className="w-3 h-3 text-emerald-700" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copiedId === c.id ? 'Copied' : 'Copy'}
                  </button>
                  <a
                    href={buildWhatsAppLink(c.phone, text)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-900 text-white font-semibold rounded-md hover:bg-emerald-950 whitespace-nowrap"
                  >
                    <MessageCircle className="w-3 h-3" />
                    Send
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
