import React, { useMemo } from 'react';
import { AlertTriangle, CalendarClock, MessageCircle } from 'lucide-react';
import { ChequeRecord, ExpenseEntry, PurchaseOrder, Supplier } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceHelpers';

interface SupplierDueCalendarCardProps {
  suppliers: Supplier[];
  expenses: ExpenseEntry[];
  purchaseOrders?: PurchaseOrder[];
  cheques?: ChequeRecord[];
}

export function SupplierDueCalendarCard({
  suppliers,
  expenses,
  purchaseOrders = [],
  cheques = [],
}: SupplierDueCalendarCardProps) {
  const today = new Date().toISOString().slice(0, 10);

  const items = useMemo(() => {
    const out: {
      id: string;
      kind: 'payable' | 'cheque' | 'po';
      party: string;
      phone?: string;
      amount: number;
      dueDate: string;
      label: string;
      overdue: boolean;
    }[] = [];

    // 1. Outgoing cheques maturing soon or overdue
    for (const ch of cheques) {
      if (ch.direction !== 'issued' || ch.status === 'cleared' || ch.status === 'bounced') continue;
      out.push({
        id: `ch_${ch.id}`,
        kind: 'cheque',
        party: ch.partyName,
        phone: ch.partyPhone,
        amount: ch.amount,
        dueDate: ch.maturityDate,
        label: `Cheque #${ch.chequeNumber} (${ch.bankName})`,
        overdue: ch.maturityDate < today,
      });
    }

    // 2. Open POs expected soon
    for (const po of purchaseOrders) {
      if (po.status !== 'ordered' || !po.expectedDate) continue;
      out.push({
        id: `po_${po.id}`,
        kind: 'po',
        party: po.supplierName,
        phone: po.supplierPhone,
        amount: po.totalAmount,
        dueDate: po.expectedDate,
        label: `PO ${po.poNumber} Expected`,
        overdue: po.expectedDate < today,
      });
    }

    // 3. Supplier net payables outstanding
    for (const s of suppliers) {
      const key = s.name.trim().toLowerCase();
      const billsTotal = expenses
        .filter((e) => e.category === 'purchase_bill' && (e.vendorName || '').trim().toLowerCase() === key)
        .reduce((sum, e) => sum + e.amount, 0);
      const payable = Number(((s.openingBalance || 0) + billsTotal - (s.totalPaid || 0)).toFixed(2));
      if (payable > 0) {
        const lastBillDate = expenses
          .filter((e) => e.category === 'purchase_bill' && (e.vendorName || '').trim().toLowerCase() === key)
          .map((e) => e.dateStr)
          .sort()
          .pop();
        out.push({
          id: `sup_${s.id}`,
          kind: 'payable',
          party: s.name,
          phone: s.phone,
          amount: payable,
          dueDate: lastBillDate || today,
          label: 'Outstanding Payable Balance',
          overdue: Boolean(lastBillDate && lastBillDate < today),
        });
      }
    }

    return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [suppliers, expenses, purchaseOrders, cheques, today]);

  const totalDue = items
    .filter((i) => i.kind !== 'po')
    .reduce((sum, i) => sum + i.amount, 0);
  const overdueCount = items.filter((i) => i.overdue).length;

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
            <CalendarClock className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">
              Supplier Payment Due Calendar
            </h3>
            <p className="text-xs text-zinc-500 tabular-nums">
              {formatINR(totalDue)} payable
              {overdueCount > 0 ? (
                <span className="font-semibold text-rose-600"> · {overdueCount} overdue alert{overdueCount > 1 ? 's' : ''}</span>
              ) : null}
            </p>
          </div>
        </div>
        {overdueCount > 0 && (
          <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700">
            <AlertTriangle className="h-3.5 w-3.5" />
            Action Due
          </span>
        )}
      </div>

      <div className="mt-3 space-y-2">
        {items.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 py-6 text-center text-xs text-zinc-500">
            No pending supplier payables, maturing cheques, or open POs.
          </div>
        ) : (
          items.slice(0, 8).map((item) => (
            <div
              key={item.id}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                item.overdue ? 'border-rose-200 bg-rose-50/40' : 'border-zinc-100 bg-zinc-50/70'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-zinc-900">{item.party}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                      item.kind === 'cheque'
                        ? 'bg-indigo-50 text-indigo-700'
                        : item.kind === 'po'
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {item.kind}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 tabular-nums">
                  {item.label} · Due: <strong className={item.overdue ? 'text-rose-700' : 'text-zinc-700'}>{item.dueDate}</strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-zinc-900 tabular-nums">{formatINR(item.amount)}</span>
                {item.phone && (
                  <a
                    href={buildWhatsAppLink(
                      item.phone,
                      `Namaste ${item.party}, regarding ${item.label} of ${formatINR(item.amount)} (ref date: ${item.dueDate}). Will confirm update shortly.`,
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-md border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                    title="WhatsApp Supplier"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
