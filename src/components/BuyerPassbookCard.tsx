import React, { useMemo } from 'react';
import { BookOpen, CalendarClock, Download, Wallet } from 'lucide-react';
import {
  Customer,
  EmiPlan,
  KhataEntry,
  PublicStoreSettings,
} from '../types/commerce';
import {
  formatINR,
  parseOrderDate,
} from '../utils/commerceCore';

interface BuyerPassbookCardProps {
  customer?: Customer | null;
  khataEntries: KhataEntry[];
  emiPlans: EmiPlan[];
  settings: PublicStoreSettings;
}

export const BuyerPassbookCard: React.FC<BuyerPassbookCardProps> = ({
  customer,
  khataEntries,
  emiPlans,
  settings,
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);

  const sortedEntries = useMemo(() => {
    return [...khataEntries].sort((a, b) => {
      const ta = parseOrderDate(a.createdAt).getTime();
      const tb = parseOrderDate(b.createdAt).getTime();
      return tb - ta;
    });
  }, [khataEntries]);

  const activeEmiPlans = useMemo(
    () => emiPlans.filter((p) => p.status !== 'completed'),
    [emiPlans],
  );

  if (!customer && sortedEntries.length === 0 && activeEmiPlans.length === 0) {
    return null;
  }

  const khataDue = Number(customer?.khataBalance || 0);
  const walletBal = Number(customer?.walletBalance || 0);

  return (
    <div className="bg-white border border-stone-200 rounded-xl overflow-hidden shadow-xs">
      <div className="px-5 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3 bg-stone-50/70">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-900 text-white flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">
              My Khata Passbook &amp; EMI Schedule
            </h3>
            <p className="text-[11px] text-stone-500">
              Track your credit balance, store wallet, and monthly installments
            </p>
          </div>
        </div>
        {customer && (
          <button
            type="button"
            onClick={async () => {
              const { downloadKhataStatementPdf } = await import('../utils/commerceHelpers');
              downloadKhataStatementPdf(customer, sortedEntries, settings);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-emerald-800" />
            Download Statement PDF
          </button>
        )}
      </div>

      <div className="p-5 space-y-5">
        {customer && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 tabular-nums">
            <div className="p-3 rounded-lg border border-stone-200 bg-stone-50">
              <p className="text-[11px] text-stone-500">Khata Balance Due</p>
              <p
                className={`text-base font-bold mt-0.5 ${
                  khataDue > 0.01 ? 'text-rose-700' : 'text-emerald-800'
                }`}
              >
                {formatINR(khataDue)}
              </p>
            </div>
            <div className="p-3 rounded-lg border border-stone-200 bg-stone-50">
              <p className="text-[11px] text-stone-500 inline-flex items-center gap-1">
                <Wallet className="w-3 h-3" /> Store Wallet
              </p>
              <p className="text-base font-bold text-emerald-900 mt-0.5">
                {formatINR(walletBal)}
              </p>
            </div>
            <div className="p-3 rounded-lg border border-stone-200 bg-stone-50 col-span-2 sm:col-span-1">
              <p className="text-[11px] text-stone-500">Active EMI Plans</p>
              <p className="text-base font-bold text-stone-900 mt-0.5">
                {activeEmiPlans.length}
              </p>
            </div>
          </div>
        )}

        {activeEmiPlans.length > 0 && (
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold text-stone-800 inline-flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-amber-700" />
              Upcoming Installments
            </h4>
            <div className="space-y-2">
              {activeEmiPlans.map((plan) => (
                <div
                  key={plan.id}
                  className="border border-stone-200 rounded-lg p-3 space-y-2 bg-stone-50/50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-stone-900">{plan.planNumber}</span>
                    <span className="text-stone-600 tabular-nums">
                      Total {formatINR(plan.totalAmount)} · Balance{' '}
                      {formatINR(
                        plan.installments
                          .filter((i) => i.status === 'pending')
                          .reduce((s, i) => s + Number(i.amount || 0), 0),
                      )}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {plan.installments.map((inst) => {
                      const overdue = inst.status === 'pending' && inst.dueDate < todayStr;
                      return (
                        <span
                          key={inst.index}
                          className={`px-2 py-1 rounded border text-[10px] font-semibold tabular-nums ${
                            inst.status === 'paid'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : overdue
                                ? 'bg-rose-50 border-rose-200 text-rose-800'
                                : 'bg-white border-stone-200 text-stone-700'
                          }`}
                        >
                          #{inst.index} {inst.dueDate} · {formatINR(inst.amount)}{' '}
                          {inst.status === 'paid' ? '(Paid)' : overdue ? '(Overdue)' : ''}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {sortedEntries.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-bold text-stone-800">Recent Khata Entries</h4>
            <div className="overflow-x-auto border border-stone-200 rounded-lg">
              <table className="w-full text-xs text-left">
                <thead className="bg-stone-50 text-stone-500 border-b border-stone-200">
                  <tr>
                    <th className="px-3 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 font-medium">Type</th>
                    <th className="px-3 py-2 font-medium">Mode / Note</th>
                    <th className="px-3 py-2 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 tabular-nums">
                  {sortedEntries.slice(0, 12).map((entry) => {
                    const dt = parseOrderDate(entry.createdAt);
                    const dateLabel = Number.isNaN(dt.getTime())
                      ? '-'
                      : dt.toLocaleDateString('en-IN');
                    return (
                      <tr key={entry.id}>
                        <td className="px-3 py-2 text-stone-600 whitespace-nowrap">{dateLabel}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              entry.entryType === 'debit'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-emerald-50 text-emerald-800'
                            }`}
                          >
                            {entry.entryType === 'debit' ? 'Due Added' : 'Paid'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-stone-700">
                          {entry.mode.toUpperCase()}
                          {entry.note ? ` · ${entry.note}` : ''}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono font-semibold ${
                            entry.entryType === 'debit' ? 'text-rose-700' : 'text-emerald-800'
                          }`}
                        >
                          {entry.entryType === 'debit' ? '+' : '-'}
                          {formatINR(entry.amount)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
