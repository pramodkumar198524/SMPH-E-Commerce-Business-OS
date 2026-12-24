import React, { useEffect, useMemo, useState } from 'react';
import { BellRing, CheckCircle2, MessageCircle } from 'lucide-react';
import { Customer, KhataEntry, Order } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceHelpers';

interface KhataReminderQueueCardProps {
  customers: Customer[];
  khataEntries: KhataEntry[];
  orders: Order[];
  storeName: string;
}

const REMIND_LOG_KEY = 'vb_khata_reminded_v1';

function toMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'string' || typeof val === 'number') {
    const t = new Date(val).getTime();
    return Number.isFinite(t) ? t : 0;
  }
  if (typeof val === 'object' && val !== null) {
    const maybe = val as { toDate?: () => Date; seconds?: number };
    if (typeof maybe.toDate === 'function') return maybe.toDate().getTime();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return 0;
}

export function KhataReminderQueueCard({
  customers,
  khataEntries,
  orders,
  storeName,
}: KhataReminderQueueCardProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [templateLang, setTemplateLang] = useState<'en' | 'hi'>('en');
  const [bucketFilter, setBucketFilter] = useState<'all' | 'gentle' | 'followup' | 'urgent'>('all');
  const [remindedMap, setRemindedMap] = useState<Record<string, string>>(() => {
    try {
      const raw = localStorage.getItem(REMIND_LOG_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(REMIND_LOG_KEY, JSON.stringify(remindedMap));
    } catch {
      // ignore storage errors
    }
  }, [remindedMap]);

  const queue = useMemo(() => {
    const now = Date.now();
    const out = customers
      .filter((c) => Number(c.khataBalance) > 0)
      .map((c) => {
        const lastDebitMs = khataEntries
          .filter((e) => e.customerId === c.id && e.entryType === 'debit')
          .reduce((max, e) => Math.max(max, toMs(e.createdAt)), 0);
        const lastOrderMs = orders
          .filter((o) => o.customerId === c.ownerUid || o.customerPhone === c.phone)
          .reduce((max, o) => Math.max(max, toMs(o.createdAt)), 0);
        const refMs = lastDebitMs || lastOrderMs || toMs(c.createdAt) || now - 86400000;
        const overdueDays = Math.max(1, Math.floor((now - refMs) / 86400000));
        const bucket: 'gentle' | 'followup' | 'urgent' =
          overdueDays >= 31 ? 'urgent' : overdueDays >= 8 ? 'followup' : 'gentle';
        return {
          customer: c,
          balance: Number(c.khataBalance) || 0,
          overdueDays,
          bucket,
          remindedToday: remindedMap[c.id] === today,
        };
      })
      .sort((a, b) => b.overdueDays - a.overdueDays || b.balance - a.balance);

    return out;
  }, [customers, khataEntries, orders, remindedMap, today]);

  const filtered = queue.filter((q) => (bucketFilter === 'all' ? true : q.bucket === bucketFilter));

  const totals = useMemo(() => {
    return {
      gentle: queue.filter((q) => q.bucket === 'gentle').length,
      followup: queue.filter((q) => q.bucket === 'followup').length,
      urgent: queue.filter((q) => q.bucket === 'urgent').length,
      totalDue: queue.reduce((s, q) => s + q.balance, 0),
    };
  }, [queue]);

  const buildMessage = (name: string, amount: number, days: number, bucket: 'gentle' | 'followup' | 'urgent') => {
    if (templateLang === 'hi') {
      if (bucket === 'urgent') {
        return `Namaste ${name} ji, ${storeName} se zaroori yaad-dilaana: aapka ${formatINR(amount)} Khata baaki ${days} din se pending hai. Kripya aaj hi UPI ya cash se bhugtan karein. Dhanyawad!`;
      }
      if (bucket === 'followup') {
        return `Namaste ${name} ji, ${storeName} par aapka ${formatINR(amount)} Khata balance (${days} din) baaki hai. Kripya suvidha anusar bhugtan karke inform karein.`;
      }
      return `Namaste ${name} ji, ${storeName} se friendly reminder: aapka ${formatINR(amount)} balance due hai. Kisi bhi sahayata ke liye reply karein.`;
    }
    if (bucket === 'urgent') {
      return `Urgent reminder from ${storeName}: Hello ${name}, your Khata balance of ${formatINR(amount)} has been overdue for ${days} days. Please clear it today via UPI or cash and reply with the reference. Thank you!`;
    }
    if (bucket === 'followup') {
      return `Follow-up from ${storeName}: Hello ${name}, a pending Khata balance of ${formatINR(amount)} (${days} days) is due on your account. Kindly arrange payment at your earliest convenience.`;
    }
    return `Friendly reminder from ${storeName}: Hello ${name}, your Khata balance of ${formatINR(amount)} is due. Thank you for shopping with us!`;
  };

  const markReminded = (customerId: string) => {
    setRemindedMap((prev) => ({ ...prev, [customerId]: today }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
            <BellRing className="w-4 h-4 text-amber-700" />
            Automated Khata Overdue Reminder Queue
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Tiered escalation ladder (1–7d gentle, 8–30d follow-up, 31d+ urgent) with ready WhatsApp messages.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setTemplateLang('en')}
            className={`px-2 py-1 rounded ${templateLang === 'en' ? 'bg-stone-900 text-white' : 'text-stone-600'}`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setTemplateLang('hi')}
            className={`px-2 py-1 rounded ${templateLang === 'hi' ? 'bg-stone-900 text-white' : 'text-stone-600'}`}
          >
            Hinglish
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() => setBucketFilter('all')}
          className={`rounded-xl border p-2.5 text-left ${bucketFilter === 'all' ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-200 bg-stone-50 text-stone-900'}`}
        >
          <div className="text-[10px] opacity-75">Total Due</div>
          <div className="text-xs font-bold tabular-nums mt-0.5">{formatINR(totals.totalDue)}</div>
        </button>
        <button
          type="button"
          onClick={() => setBucketFilter('gentle')}
          className={`rounded-xl border p-2.5 text-left ${bucketFilter === 'gentle' ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}
        >
          <div className="text-[10px] opacity-80">1–7d Gentle</div>
          <div className="text-sm font-bold tabular-nums mt-0.5">{totals.gentle}</div>
        </button>
        <button
          type="button"
          onClick={() => setBucketFilter('followup')}
          className={`rounded-xl border p-2.5 text-left ${bucketFilter === 'followup' ? 'border-amber-700 bg-amber-700 text-white' : 'border-amber-200 bg-amber-50 text-amber-900'}`}
        >
          <div className="text-[10px] opacity-80">8–30d Follow-up</div>
          <div className="text-sm font-bold tabular-nums mt-0.5">{totals.followup}</div>
        </button>
        <button
          type="button"
          onClick={() => setBucketFilter('urgent')}
          className={`rounded-xl border p-2.5 text-left ${bucketFilter === 'urgent' ? 'border-rose-700 bg-rose-700 text-white' : 'border-rose-200 bg-rose-50 text-rose-900'}`}
        >
          <div className="text-[10px] opacity-80">31d+ Urgent</div>
          <div className="text-sm font-bold tabular-nums mt-0.5">{totals.urgent}</div>
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-6 text-center text-xs text-stone-500">
          No pending Khata accounts in this bucket.
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((item) => {
            const msg = buildMessage(item.customer.name, item.balance, item.overdueDays, item.bucket);
            const waUrl = buildWhatsAppLink(item.customer.phone, msg);
            return (
              <div
                key={item.customer.id}
                className="rounded-xl border border-stone-200 bg-white p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-stone-900">{item.customer.name}</span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                        item.bucket === 'urgent'
                          ? 'border-rose-200 bg-rose-50 text-rose-800'
                          : item.bucket === 'followup'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {item.overdueDays}d overdue
                    </span>
                    {item.remindedToday && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700">
                        <CheckCircle2 className="w-3 h-3" />
                        Reminded Today
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-500 tabular-nums mt-0.5">
                    {item.customer.phone} · Due: <strong className="text-stone-900">{formatINR(item.balance)}</strong>
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => markReminded(item.customer.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Send WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => markReminded(item.customer.id)}
                    className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap"
                  >
                    Mark Done
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
