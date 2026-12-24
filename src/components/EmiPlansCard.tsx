import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { Customer, EmiInstallment, EmiPlan, Order, PublicStoreSettings } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceHelpers';

interface EmiPlansCardProps {
  emiPlans: EmiPlan[];
  customers: Customer[];
  orders: Order[];
  settings: PublicStoreSettings;
  isAdmin: boolean;
  onCreateEmiPlan: (payload: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    orderId?: string;
    orderNumber?: string;
    totalAmount: number;
    downPayment: number;
    installmentsCount: number;
    startDate: string;
    note?: string;
  }) => Promise<void>;
  onMarkEmiPaid: (plan: EmiPlan, installmentIndex: number) => Promise<void>;
  onDeleteEmiPlan: (planId: string) => Promise<void>;
}

export const EmiPlansCard: React.FC<EmiPlansCardProps> = ({
  emiPlans,
  customers,
  orders,
  settings,
  isAdmin,
  onCreateEmiPlan,
  onMarkEmiPaid,
  onDeleteEmiPlan,
}) => {
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [busyKey, setBusyKey] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [downPayment, setDownPayment] = useState('0');
  const [installmentsCount, setInstallmentsCount] = useState('3');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');

  const totals = useMemo(() => {
    let pending = 0;
    let overdue = 0;
    const today = new Date().toISOString().slice(0, 10);
    for (const p of emiPlans) {
      if (p.status === 'completed') continue;
      for (const inst of p.installments) {
        if (inst.status === 'pending') {
          pending += inst.amount;
          if (inst.dueDate < today) overdue += inst.amount;
        }
      }
    }
    return {
      activeCount: emiPlans.filter((p) => p.status === 'active').length,
      pending,
      overdue,
    };
  }, [emiPlans]);

  const handleSelectOrder = (orderId: string) => {
    setSelectedOrderId(orderId);
    const ord = orders.find((o) => o.id === orderId);
    if (ord) {
      setCustomerName(ord.customerName);
      setCustomerPhone(ord.customerPhone);
      setTotalAmount(String(ord.grandTotal));
      setDownPayment(String(ord.amountPaid || 0));
      setSelectedCustomerId(ord.customerId || '');
    }
  };

  const handleSelectCustomer = (custId: string) => {
    setSelectedCustomerId(custId);
    const c = customers.find((item) => item.id === custId);
    if (c) {
      setCustomerName(c.name);
      setCustomerPhone(c.phone);
    }
  };

  const previewMonthly = useMemo(() => {
    const t = Number(totalAmount) || 0;
    const d = Number(downPayment) || 0;
    const n = Math.max(1, Math.min(60, Math.round(Number(installmentsCount) || 1)));
    const financed = Math.max(0, t - d);
    return financed / n;
  }, [totalAmount, downPayment, installmentsCount]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const t = Number(totalAmount);
    const d = Number(downPayment) || 0;
    const n = Math.round(Number(installmentsCount) || 0);
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMsg('Please enter customer name and phone.');
      return;
    }
    if (!Number.isFinite(t) || t <= 0 || d < 0 || d >= t) {
      setErrorMsg('Total amount must exceed down payment.');
      return;
    }
    if (n < 1 || n > 60) {
      setErrorMsg('Installments must be between 1 and 60.');
      return;
    }
    const ord = orders.find((o) => o.id === selectedOrderId);
    setSaving(true);
    try {
      await onCreateEmiPlan({
        customerId: selectedCustomerId || undefined,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        orderId: ord?.id,
        orderNumber: ord?.orderNumber,
        totalAmount: t,
        downPayment: d,
        installmentsCount: n,
        startDate,
        note: note.trim() || undefined,
      });
      setShowForm(false);
      setSelectedOrderId('');
      setSelectedCustomerId('');
      setCustomerName('');
      setCustomerPhone('');
      setTotalAmount('');
      setDownPayment('0');
      setInstallmentsCount('3');
      setNote('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create EMI plan');
    } finally {
      setSaving(false);
    }
  };

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="bg-white border border-stone-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200/80 flex items-center justify-center text-emerald-800">
            <CalendarClock className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">EMI & Pay-Later Installments</h3>
            <p className="text-xs text-stone-500">
              Split big bills into monthly schedules and track installment collections
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          {showForm ? 'Close Form' : 'New EMI Plan'}
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80">
          <p className="text-[11px] text-stone-500 font-medium">Active Plans</p>
          <p className="text-sm font-bold text-stone-900 tabular-nums mt-0.5">
            {totals.activeCount}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
          <p className="text-[11px] text-emerald-700 font-medium">Pending Collection</p>
          <p className="text-sm font-bold text-emerald-950 tabular-nums mt-0.5">
            {formatINR(totals.pending)}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/80">
          <p className="text-[11px] text-rose-700 font-medium">Overdue Installments</p>
          <p className="text-sm font-bold text-rose-950 tabular-nums mt-0.5">
            {formatINR(totals.overdue)}
          </p>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="text-[11px] font-semibold text-stone-600">
              Link Existing Order (optional)
              <select
                value={selectedOrderId}
                onChange={(e) => handleSelectOrder(e.target.value)}
                className="mt-1 w-full px-2.5 py-2 rounded-lg border border-stone-200 bg-white text-xs text-stone-900"
              >
                <option value="">Manual / standalone plan</option>
                {orders.slice(0, 40).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderNumber} — {o.customerName} ({formatINR(o.grandTotal)})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Pick Customer (optional)
              <select
                value={selectedCustomerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                className="mt-1 w-full px-2.5 py-2 rounded-lg border border-stone-200 bg-white text-xs text-stone-900"
              >
                <option value="">Select customer...</option>
                {customers.slice(0, 80).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Customer Name *
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Ramesh Kumar"
                className="mt-1 w-full px-2.5 py-2 rounded-lg border border-stone-200 bg-white text-xs text-stone-900"
              />
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Phone *
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="9876543210"
                className="mt-1 w-full px-2.5 py-2 rounded-lg border border-stone-200 bg-white text-xs text-stone-900 tabular-nums"
              />
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Total Bill Amount (₹) *
              <input
                type="number"
                required
                min="1"
                step="0.01"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="15000"
                className="mt-1 w-full px-2.5 py-2 rounded-lg border border-stone-200 bg-white text-xs text-stone-900 tabular-nums"
              />
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Down Payment (₹)
              <input
                type="number"
                min="0"
                step="0.01"
                value={downPayment}
                onChange={(e) => setDownPayment(e.target.value)}
                className="mt-1 w-full px-2.5 py-2 rounded-lg border border-stone-200 bg-white text-xs text-stone-900 tabular-nums"
              />
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Installments (Months)
              <input
                type="number"
                min="1"
                max="60"
                value={installmentsCount}
                onChange={(e) => setInstallmentsCount(e.target.value)}
                className="mt-1 w-full px-2.5 py-2 rounded-lg border border-stone-200 bg-white text-xs text-stone-900 tabular-nums"
              />
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              First Due Date
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full px-2.5 py-2 rounded-lg border border-stone-200 bg-white text-xs text-stone-900"
              />
            </label>
            <label className="text-[11px] font-semibold text-stone-600">
              Note (optional)
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="No-cost EMI, cheque #..."
                className="mt-1 w-full px-2.5 py-2 rounded-lg border border-stone-200 bg-white text-xs text-stone-900"
              />
            </label>
          </div>

          {errorMsg && <p className="text-xs font-medium text-rose-700">{errorMsg}</p>}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-xs text-stone-600">
              Est. monthly installment:{' '}
              <strong className="text-stone-900 tabular-nums">
                {formatINR(previewMonthly)}
              </strong>
            </p>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              {saving ? 'Creating...' : 'Create EMI Plan'}
            </button>
          </div>
        </form>
      )}

      {emiPlans.length === 0 ? (
        <p className="text-xs text-stone-500 py-6 text-center bg-stone-50 rounded-xl border border-dashed border-stone-200">
          No EMI plans created yet. Split a large bill into monthly installments above.
        </p>
      ) : (
        <div className="space-y-2.5">
          {emiPlans.map((plan) => {
            const paidCount = plan.installments.filter((i) => i.status === 'paid').length;
            const nextDue: EmiInstallment | undefined = plan.installments.find(
              (i) => i.status === 'pending',
            );
            const isOverdue = nextDue ? nextDue.dueDate < today : false;
            const isExpanded = expandedId === plan.id;
            const waUrl =
              nextDue && plan.customerPhone
                ? buildWhatsAppLink(
                    plan.customerPhone,
                    `Hello ${plan.customerName}, reminder from ${settings.storeName}: EMI installment #${nextDue.index} of ${formatINR(nextDue.amount)} for plan ${plan.planNumber} is due on ${nextDue.dueDate}. Thank you!`,
                  )
                : '';

            return (
              <div
                key={plan.id}
                className="border border-stone-200/80 rounded-xl p-3.5 bg-stone-50/40 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-stone-900">{plan.customerName}</span>
                      <span className="text-[11px] font-mono text-stone-500">
                        {plan.planNumber}
                      </span>
                      {plan.orderNumber && (
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-stone-200/70 text-stone-700 font-medium">
                          {plan.orderNumber}
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                          plan.status === 'completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : isOverdue
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {plan.status === 'completed'
                          ? 'Completed'
                          : isOverdue
                            ? 'Overdue'
                            : 'Active'}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-600 mt-1 tabular-nums">
                      Financed {formatINR(plan.financedAmount)} (Total {formatINR(plan.totalAmount)} ·
                      Down {formatINR(plan.downPayment)}) · {paidCount}/{plan.installmentsCount} paid
                      {nextDue && ` · Next: ${formatINR(nextDue.amount)} on ${nextDue.dueDate}`}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold whitespace-nowrap"
                      >
                        <MessageCircle className="w-3 h-3" />
                        Remind
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? '' : plan.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-stone-700 text-[11px] font-semibold whitespace-nowrap"
                    >
                      Schedule
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {isAdmin &&
                      (confirmDeleteId === plan.id ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteEmiPlan(plan.id);
                            setConfirmDeleteId('');
                          }}
                          className="px-2 py-1.5 rounded-lg bg-rose-700 text-white text-[11px] font-semibold whitespace-nowrap"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(plan.id)}
                          className="p-1.5 rounded-lg border border-stone-200 bg-white text-stone-400 hover:text-rose-700"
                          title="Delete EMI plan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ))}
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-2 border-t border-stone-200/80 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {plan.installments.map((inst) => {
                      const instKey = `${plan.id}-${inst.index}`;
                      const late = inst.status === 'pending' && inst.dueDate < today;
                      return (
                        <div
                          key={inst.index}
                          className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                            inst.status === 'paid'
                              ? 'bg-emerald-50/70 border-emerald-200/80'
                              : late
                                ? 'bg-rose-50/70 border-rose-200/80'
                                : 'bg-white border-stone-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold text-stone-900 tabular-nums">
                              #{inst.index} · {formatINR(inst.amount)}
                            </p>
                            <p className="text-[10px] text-stone-500 tabular-nums">
                              Due {inst.dueDate}
                            </p>
                          </div>
                          {inst.status === 'paid' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 whitespace-nowrap">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Paid
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={busyKey === instKey}
                              onClick={async () => {
                                setBusyKey(instKey);
                                try {
                                  await onMarkEmiPaid(plan, inst.index);
                                } finally {
                                  setBusyKey('');
                                }
                              }}
                              className="px-2 py-1 rounded-md bg-stone-900 hover:bg-emerald-800 text-white text-[10px] font-semibold whitespace-nowrap disabled:opacity-50"
                            >
                              {busyKey === instKey ? '...' : 'Mark Paid'}
                            </button>
                          )}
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
};
