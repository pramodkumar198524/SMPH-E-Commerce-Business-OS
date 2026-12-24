import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  MessageCircle,
  PhoneCall,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { CrmFollowUp, CrmFollowUpOutcome, Customer } from '../types/commerce';
import { buildWhatsAppLink } from '../utils/commerceHelpers';

interface CrmFollowupsCardProps {
  followUps: CrmFollowUp[];
  customers: Customer[];
  isAdmin: boolean;
  onCreateFollowUp: (payload: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    outcome: CrmFollowUpOutcome;
    note: string;
    callDate: string;
    nextFollowUpDate?: string;
  }) => Promise<boolean>;
  onToggleStatus: (item: CrmFollowUp) => Promise<void>;
  onDeleteFollowUp: (id: string) => Promise<void>;
}

const OUTCOME_LABELS: Record<CrmFollowUpOutcome, { label: string; cls: string }> = {
  connected: { label: 'Connected', cls: 'bg-emerald-50 text-emerald-700' },
  no_answer: { label: 'No Answer', cls: 'bg-zinc-100 text-zinc-600' },
  callback: { label: 'Callback', cls: 'bg-amber-50 text-amber-700' },
  converted: { label: 'Order Won', cls: 'bg-blue-50 text-blue-700' },
  not_interested: { label: 'Closed', cls: 'bg-rose-50 text-rose-700' },
};

function todayIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function CrmFollowupsCard({
  followUps,
  customers,
  isAdmin,
  onCreateFollowUp,
  onToggleStatus,
  onDeleteFollowUp,
}: CrmFollowupsCardProps) {
  const today = todayIsoDate();
  const [filter, setFilter] = useState<'due' | 'open' | 'done'>('due');
  const [showForm, setShowForm] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [outcome, setOutcome] = useState<CrmFollowUpOutcome>('callback');
  const [note, setNote] = useState('');
  const [nextFollowUpDate, setNextFollowUpDate] = useState(today);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const counts = useMemo(() => {
    let overdue = 0;
    let dueToday = 0;
    let open = 0;
    for (const f of followUps) {
      if (f.status === 'open') {
        open += 1;
        if (f.nextFollowUpDate && f.nextFollowUpDate < today) overdue += 1;
        else if (f.nextFollowUpDate === today) dueToday += 1;
      }
    }
    return { overdue, dueToday, open };
  }, [followUps, today]);

  const visibleList = useMemo(() => {
    return followUps
      .filter((f) => {
        if (filter === 'done') return f.status === 'done';
        if (filter === 'open') return f.status === 'open';
        return f.status === 'open' && (!f.nextFollowUpDate || f.nextFollowUpDate <= today);
      })
      .sort((a, b) => {
        const da = a.nextFollowUpDate || a.callDate;
        const db = b.nextFollowUpDate || b.callDate;
        return filter === 'done' ? db.localeCompare(da) : da.localeCompare(db);
      })
      .slice(0, 8);
  }, [followUps, filter, today]);

  const handlePickCustomer = (id: string) => {
    setSelectedCustomerId(id);
    const c = customers.find((x) => x.id === id);
    if (c) {
      setCustomerName(c.name);
      setCustomerPhone(c.phone);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nm = customerName.trim();
    const ph = customerPhone.trim();
    if (!nm || ph.length < 4) {
      setFormError('Enter customer name and valid phone number.');
      return;
    }
    setFormError('');
    setSaving(true);
    const ok = await onCreateFollowUp({
      customerId: selectedCustomerId || undefined,
      customerName: nm,
      customerPhone: ph,
      outcome,
      note: note.trim(),
      callDate: today,
      nextFollowUpDate: nextFollowUpDate || undefined,
    });
    setSaving(false);
    if (ok) {
      setSelectedCustomerId('');
      setCustomerName('');
      setCustomerPhone('');
      setOutcome('callback');
      setNote('');
      setNextFollowUpDate(today);
      setShowForm(false);
    }
  };

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <PhoneCall className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">
              CRM Call Log & Reminders
            </h3>
            <p className="text-xs text-zinc-500 tabular-nums">
              {counts.overdue > 0 ? (
                <span className="font-medium text-rose-600">{counts.overdue} overdue · </span>
              ) : null}
              {counts.dueToday} due today · {counts.open} open
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
        >
          {showForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showForm ? 'Cancel' : 'Log Call'}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="mt-3 space-y-2.5 rounded-lg border border-zinc-200 bg-zinc-50 p-3"
        >
          {customers.length > 0 && (
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                Quick-pick Customer
              </label>
              <select
                value={selectedCustomerId}
                onChange={(e) => handlePickCustomer(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">-- Select or type below --</option>
                {customers.slice(0, 60).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="text"
              placeholder="Customer name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              maxLength={100}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="tel"
              placeholder="Phone number"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              maxLength={24}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              value={outcome}
              onChange={(e) => setOutcome(e.target.value as CrmFollowUpOutcome)}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {Object.entries(OUTCOME_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <input
                type="date"
                value={nextFollowUpDate}
                onChange={(e) => setNextFollowUpDate(e.target.value)}
                title="Next follow-up date"
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
              />
            </div>
          </div>

          <textarea
            rows={2}
            maxLength={400}
            placeholder="Call summary, quote discussed, payment promise..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
          />

          {formError && <p className="text-xs font-medium text-rose-600">{formError}</p>}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Call Log'}
            </button>
          </div>
        </form>
      )}

      {/* Filter tabs */}
      <div className="mt-3 flex items-center gap-1.5">
        {(
          [
            { key: 'due', label: `Due / Overdue (${counts.overdue + counts.dueToday})` },
            { key: 'open', label: `All Open (${counts.open})` },
            { key: 'done', label: 'Completed' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition ${
              filter === tab.key
                ? 'bg-zinc-900 text-white'
                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Follow-up list */}
      <div className="mt-3 space-y-2">
        {visibleList.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 py-6 text-center text-xs text-zinc-500">
            {filter === 'due'
              ? 'No overdue or today follow-ups. All caught up!'
              : filter === 'open'
                ? 'No open follow-up reminders.'
                : 'No completed call logs yet.'}
          </div>
        ) : (
          visibleList.map((item) => {
            const out = OUTCOME_LABELS[item.outcome] || OUTCOME_LABELS.callback;
            const isOverdue =
              item.status === 'open' && Boolean(item.nextFollowUpDate && item.nextFollowUpDate < today);
            const waMsg = `Namaste ${item.customerName}, following up on our recent call${item.note ? ` regarding: ${item.note}` : ''}. Let us know how we can help!`;
            return (
              <div
                key={item.id}
                className={`rounded-lg border p-2.5 text-xs ${
                  isOverdue ? 'border-rose-200 bg-rose-50/40' : 'border-zinc-100 bg-zinc-50/70'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-zinc-900">{item.customerName}</span>
                      <span className="text-zinc-500 tabular-nums">{item.customerPhone}</span>
                      <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${out.cls}`}>
                        {out.label}
                      </span>
                      {isOverdue && (
                        <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                          Overdue
                        </span>
                      )}
                    </div>
                    {item.note && <p className="mt-1 text-zinc-600">{item.note}</p>}
                    <p className="mt-1 text-[11px] text-zinc-400 tabular-nums">
                      Called: {item.callDate}
                      {item.nextFollowUpDate ? ` · Next: ${item.nextFollowUpDate}` : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <a
                      href={buildWhatsAppLink(item.customerPhone, waMsg)}
                      target="_blank"
                      rel="noreferrer"
                      title="WhatsApp Follow-up"
                      className="rounded-md border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onToggleStatus(item)}
                      title={item.status === 'open' ? 'Mark Done' : 'Reopen'}
                      className={`rounded-md border p-1.5 ${
                        item.status === 'done'
                          ? 'border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-100'
                          : 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onDeleteFollowUp(item.id)}
                        title="Delete log"
                        className="rounded-md border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
