import React, { useMemo, useState } from 'react';
import { Clock, MessageCircle, Search, AlertTriangle } from 'lucide-react';
import { Customer, KhataEntry, PublicStoreSettings } from '../types/commerce';
import { buildWhatsAppLink, formatINR, parseOrderDate } from '../utils/commerceHelpers';

interface CrmKhataAgingCardProps {
  customers: Customer[];
  khataEntries: KhataEntry[];
  settings: PublicStoreSettings;
}

type AgingBucket = 'all' | '0-30' | '31-60' | '60+';

export const CrmKhataAgingCard: React.FC<CrmKhataAgingCardProps> = ({
  customers,
  khataEntries,
  settings,
}) => {
  const [bucketFilter, setBucketFilter] = useState<AgingBucket>('all');
  const [lang, setLang] = useState<'en' | 'hi'>('en');
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const nowMs = Date.now();
    const entriesByCust = new Map<string, KhataEntry[]>();
    for (const e of khataEntries) {
      const list = entriesByCust.get(e.customerId) || [];
      list.push(e);
      entriesByCust.set(e.customerId, list);
    }

    return customers
      .filter((c) => Number(c.khataBalance || 0) > 0.01)
      .map((c) => {
        const custEntries = (entriesByCust.get(c.id) || []).slice().sort((a, b) => {
          return parseOrderDate(a.createdAt).getTime() - parseOrderDate(b.createdAt).getTime();
        });
        // Find oldest debit still unpaid (FIFO aging approximation)
        const totalCredits = custEntries
          .filter((e) => e.entryType === 'credit')
          .reduce((s, e) => s + Number(e.amount || 0), 0);
        let remainingCredits = totalCredits;
        let oldestUnpaidDate: Date | null = null;
        for (const e of custEntries) {
          if (e.entryType !== 'debit') continue;
          const amt = Number(e.amount || 0);
          if (remainingCredits >= amt) {
            remainingCredits -= amt;
          } else {
            oldestUnpaidDate = parseOrderDate(e.createdAt);
            break;
          }
        }
        const refDate = oldestUnpaidDate || parseOrderDate(c.updatedAt || c.createdAt);
        const days = Number.isNaN(refDate.getTime())
          ? 0
          : Math.max(0, Math.floor((nowMs - refDate.getTime()) / (1000 * 60 * 60 * 24)));
        const bucket: Exclude<AgingBucket, 'all'> =
          days > 60 ? '60+' : days > 30 ? '31-60' : '0-30';
        return {
          customer: c,
          days,
          bucket,
          balance: Number(c.khataBalance || 0),
          sinceDate: Number.isNaN(refDate.getTime()) ? '-' : refDate.toLocaleDateString('en-IN'),
        };
      })
      .sort((a, b) => b.days - a.days || b.balance - a.balance);
  }, [customers, khataEntries]);

  const summary = useMemo(() => {
    const b0 = rows.filter((r) => r.bucket === '0-30');
    const b31 = rows.filter((r) => r.bucket === '31-60');
    const b60 = rows.filter((r) => r.bucket === '60+');
    return {
      total: rows.reduce((s, r) => s + r.balance, 0),
      b0Sum: b0.reduce((s, r) => s + r.balance, 0),
      b0Count: b0.length,
      b31Sum: b31.reduce((s, r) => s + r.balance, 0),
      b31Count: b31.length,
      b60Sum: b60.reduce((s, r) => s + r.balance, 0),
      b60Count: b60.length,
    };
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (bucketFilter !== 'all' && r.bucket !== bucketFilter) return false;
      if (!q) return true;
      return (
        r.customer.name.toLowerCase().includes(q) ||
        r.customer.phone.toLowerCase().includes(q) ||
        (r.customer.city || '').toLowerCase().includes(q)
      );
    });
  }, [rows, bucketFilter, query]);

  const buildReminderText = (name: string, balance: number, days: number) => {
    const amt = formatINR(balance);
    if (lang === 'hi') {
      return `Namaste ${name} ji,\n${settings.storeName} se sadar yaad-dilana: aapke khate me ${amt} pichhle ${days} din se bakaya hai.\nKripya jaldi bhugtan karein ya UPI/cash jama kara dein.\nDhanyawad!`;
    }
    return `Hello ${name},\nFriendly reminder from ${settings.storeName}: your Khata balance of ${amt} has been due for ${days} day${days === 1 ? '' : 's'}.\nKindly arrange payment at your earliest convenience. Thank you!`;
  };

  return (
    <div className="bg-white border border-stone-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center text-amber-700">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-900">Khata Overdue Aging</h3>
              <p className="text-xs text-stone-500">
                Track pending udhaar by aging bucket and send 1-click WhatsApp reminders
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-stone-200 p-0.5 bg-stone-50">
            <button
              type="button"
              onClick={() => setLang('hi')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition ${
                lang === 'hi' ? 'bg-stone-900 text-white' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Hindi
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition ${
                lang === 'en' ? 'bg-stone-900 text-white' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              English
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => setBucketFilter('all')}
          className={`text-left p-3 rounded-xl border transition ${
            bucketFilter === 'all'
              ? 'border-stone-900 bg-stone-900 text-white'
              : 'border-stone-200 bg-stone-50/70 text-stone-900 hover:border-stone-300'
          }`}
        >
          <p className={`text-[11px] font-medium ${bucketFilter === 'all' ? 'text-stone-300' : 'text-stone-500'}`}>
            All Overdue ({rows.length})
          </p>
          <p className="text-sm font-bold tabular-nums mt-0.5">{formatINR(summary.total)}</p>
        </button>

        <button
          type="button"
          onClick={() => setBucketFilter('0-30')}
          className={`text-left p-3 rounded-xl border transition ${
            bucketFilter === '0-30'
              ? 'border-emerald-700 bg-emerald-700 text-white'
              : 'border-emerald-200/80 bg-emerald-50/60 text-emerald-950 hover:border-emerald-300'
          }`}
        >
          <p className={`text-[11px] font-medium ${bucketFilter === '0-30' ? 'text-emerald-100' : 'text-emerald-700'}`}>
            0–30 Days ({summary.b0Count})
          </p>
          <p className="text-sm font-bold tabular-nums mt-0.5">{formatINR(summary.b0Sum)}</p>
        </button>

        <button
          type="button"
          onClick={() => setBucketFilter('31-60')}
          className={`text-left p-3 rounded-xl border transition ${
            bucketFilter === '31-60'
              ? 'border-amber-600 bg-amber-600 text-white'
              : 'border-amber-200/80 bg-amber-50/70 text-amber-950 hover:border-amber-300'
          }`}
        >
          <p className={`text-[11px] font-medium ${bucketFilter === '31-60' ? 'text-amber-100' : 'text-amber-700'}`}>
            31–60 Days ({summary.b31Count})
          </p>
          <p className="text-sm font-bold tabular-nums mt-0.5">{formatINR(summary.b31Sum)}</p>
        </button>

        <button
          type="button"
          onClick={() => setBucketFilter('60+')}
          className={`text-left p-3 rounded-xl border transition ${
            bucketFilter === '60+'
              ? 'border-rose-700 bg-rose-700 text-white'
              : 'border-rose-200/80 bg-rose-50/70 text-rose-950 hover:border-rose-300'
          }`}
        >
          <p className={`text-[11px] font-medium flex items-center gap-1 ${bucketFilter === '60+' ? 'text-rose-100' : 'text-rose-700'}`}>
            {summary.b60Count > 0 && <AlertTriangle className="w-3 h-3" />}
            60+ Days ({summary.b60Count})
          </p>
          <p className="text-sm font-bold tabular-nums mt-0.5">{formatINR(summary.b60Sum)}</p>
        </button>
      </div>

      {rows.length > 0 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter party by name, phone, or city..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-stone-200 bg-stone-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="text-xs text-stone-500 py-6 text-center bg-stone-50 rounded-xl border border-dashed border-stone-200">
          {rows.length === 0
            ? 'No pending Khata dues. All customer ledgers are settled.'
            : 'No overdue parties match this filter.'}
        </p>
      ) : (
        <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wider text-stone-500 border-b border-stone-200">
                <th className="py-2 pr-3 font-semibold">Party</th>
                <th className="py-2 px-2 font-semibold">Oldest Due</th>
                <th className="py-2 px-2 font-semibold text-right">Age</th>
                <th className="py-2 px-2 font-semibold text-right">Balance</th>
                <th className="py-2 pl-2 font-semibold text-right">Reminder</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.map((r) => {
                const badgeCls =
                  r.bucket === '60+'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : r.bucket === '31-60'
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200';
                const waUrl = r.customer.phone
                  ? buildWhatsAppLink(
                      r.customer.phone,
                      buildReminderText(r.customer.name, r.balance, r.days),
                    )
                  : '';
                return (
                  <tr key={r.customer.id} className="hover:bg-stone-50/70">
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-stone-900">{r.customer.name}</p>
                      <p className="text-[11px] text-stone-500 tabular-nums">{r.customer.phone}</p>
                    </td>
                    <td className="py-2.5 px-2 text-stone-600 tabular-nums whitespace-nowrap">
                      {r.sinceDate}
                    </td>
                    <td className="py-2.5 px-2 text-right whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-lg border text-[11px] font-semibold tabular-nums ${badgeCls}`}
                      >
                        {r.days}d
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-right font-bold text-stone-900 tabular-nums whitespace-nowrap">
                      {formatINR(r.balance)}
                    </td>
                    <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                      {waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold whitespace-nowrap transition"
                        >
                          <MessageCircle className="w-3 h-3" />
                          WhatsApp
                        </a>
                      ) : (
                        <span className="text-[11px] text-stone-400">No phone</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
