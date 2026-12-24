import React, { useMemo, useState } from 'react';
import { CalendarCheck2, MessageCircle, Plus, Trash2, X } from 'lucide-react';
import { AmcContract, AmcContractStatus, Customer } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceHelpers';

interface AmcTrackerCardProps {
  contracts: AmcContract[];
  customers: Customer[];
  storeName: string;
  isAdmin: boolean;
  onCreateContract: (payload: {
    customerId?: string;
    customerName: string;
    customerPhone: string;
    itemName: string;
    serialNumber?: string;
    startDate: string;
    renewalDate: string;
    visitsIncluded: number;
    fee: number;
    note?: string;
  }) => Promise<boolean>;
  onUpdateContract: (
    contract: AmcContract,
    patch: { status?: AmcContractStatus; visitsDone?: number },
  ) => Promise<void>;
  onDeleteContract: (id: string) => Promise<void>;
}

function addOneYear(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

const STATUS_STYLE: Record<AmcContractStatus, string> = {
  active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  due_soon: 'bg-amber-50 text-amber-800 border-amber-200',
  expired: 'bg-rose-50 text-rose-800 border-rose-200',
  renewed: 'bg-sky-50 text-sky-800 border-sky-200',
};

export function AmcTrackerCard({
  contracts,
  customers,
  storeName,
  isAdmin,
  onCreateContract,
  onUpdateContract,
  onDeleteContract,
}: AmcTrackerCardProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [showForm, setShowForm] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [itemName, setItemName] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [renewalDate, setRenewalDate] = useState(addOneYear(today));
  const [visitsIncluded, setVisitsIncluded] = useState('4');
  const [fee, setFee] = useState('1500');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  const dueSoonCount = useMemo(() => {
    const plus30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    return contracts.filter((c) => c.status !== 'renewed' && c.renewalDate <= plus30).length;
  }, [contracts]);

  const handlePickCustomer = (id: string) => {
    setCustomerId(id);
    const c = customers.find((x) => x.id === id);
    if (c) {
      setCustomerName(c.name);
      setCustomerPhone(c.phone);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || customerPhone.trim().length < 4 || !itemName.trim()) {
      setErr('Fill customer name, phone, and covered product/appliance.');
      return;
    }
    setErr('');
    setSaving(true);
    const ok = await onCreateContract({
      customerId: customerId || undefined,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      itemName: itemName.trim(),
      serialNumber: serialNumber.trim() || undefined,
      startDate,
      renewalDate,
      visitsIncluded: Math.max(0, Math.min(100, Math.floor(Number(visitsIncluded) || 0))),
      fee: Math.max(0, Number(fee) || 0),
      note: note.trim() || undefined,
    });
    setSaving(false);
    if (ok) {
      setCustomerId('');
      setCustomerName('');
      setCustomerPhone('');
      setItemName('');
      setSerialNumber('');
      setNote('');
      setShowForm(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-1.5">
            <CalendarCheck2 className="w-4 h-4 text-sky-700" />
            AMC &amp; Service Renewal Tracker
          </h3>
          <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
            {contracts.length} contracts · <strong className="text-amber-700">{dueSoonCount}</strong> due within 30 days
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 whitespace-nowrap"
        >
          {showForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          {showForm ? 'Cancel' : 'New AMC'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-stone-200 bg-stone-50 p-3 space-y-2 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={customerId}
              onChange={(e) => handlePickCustomer(e.target.value)}
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5"
            >
              <option value="">Pick saved customer (optional)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.phone})
                </option>
              ))}
            </select>
            <input
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="Appliance / Service item *"
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5"
            />
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer name *"
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5"
            />
            <input
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="Phone *"
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5"
            />
            <input
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="Serial / IMEI (optional)"
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 font-mono"
            />
            <input
              type="number"
              min={0}
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              placeholder="AMC Fee (₹)"
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 tabular-nums"
            />
            <label className="text-[10px] text-stone-600">
              Start Date
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setRenewalDate(addOneYear(e.target.value));
                }}
                className="mt-0.5 w-full rounded-lg border border-stone-200 bg-white px-2 py-1"
              />
            </label>
            <label className="text-[10px] text-stone-600">
              Renewal Due Date
              <input
                type="date"
                value={renewalDate}
                onChange={(e) => setRenewalDate(e.target.value)}
                className="mt-0.5 w-full rounded-lg border border-stone-200 bg-white px-2 py-1"
              />
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={visitsIncluded}
              onChange={(e) => setVisitsIncluded(e.target.value)}
              placeholder="Service visits included"
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 tabular-nums"
            />
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Notes (optional)"
              className="rounded-lg border border-stone-200 bg-white px-2.5 py-1.5"
            />
          </div>
          {err && <p className="text-[11px] font-medium text-rose-700">{err}</p>}
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-emerald-900 px-3 py-1.5 font-semibold text-white hover:bg-emerald-950 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save AMC Contract'}
          </button>
        </form>
      )}

      {contracts.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-6 text-center text-xs text-stone-500">
          No AMC contracts yet. Click &ldquo;New AMC&rdquo; to track appliance warranties and annual service renewals.
        </div>
      ) : (
        <div className="space-y-2">
          {contracts.map((c) => {
            const msg = `Hello ${c.customerName}, your Annual Maintenance Contract (AMC) for ${c.itemName} with ${storeName} is due for renewal on ${c.renewalDate} (Renewal fee: ${formatINR(c.fee)}). Reply to schedule your next service visit!`;
            const waUrl = buildWhatsAppLink(c.customerPhone, msg);
            return (
              <div key={c.id} className="rounded-xl border border-stone-200 bg-white p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-stone-900">{c.itemName}</p>
                    <p className="text-[11px] text-stone-500 tabular-nums">
                      {c.customerName} ({c.customerPhone}) · Renew: <strong>{c.renewalDate}</strong> · {formatINR(c.fee)}
                    </p>
                  </div>
                  <select
                    value={c.status}
                    onChange={(e) => onUpdateContract(c, { status: e.target.value as AmcContractStatus })}
                    className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${STATUS_STYLE[c.status]}`}
                  >
                    <option value="active">Active</option>
                    <option value="due_soon">Due Soon</option>
                    <option value="renewed">Renewed</option>
                    <option value="expired">Expired</option>
                  </select>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-100">
                  <div className="flex items-center gap-2 text-[11px] text-stone-700 tabular-nums">
                    <span>
                      Visits: <strong>{c.visitsDone} / {c.visitsIncluded}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={c.visitsDone >= c.visitsIncluded && c.visitsIncluded > 0}
                      onClick={() => onUpdateContract(c, { visitsDone: c.visitsDone + 1 })}
                      className="rounded border border-stone-200 bg-stone-50 px-2 py-0.5 text-[10px] font-semibold hover:bg-stone-100 disabled:opacity-40 whitespace-nowrap"
                    >
                      +1 Visit Done
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                    >
                      <MessageCircle className="w-3 h-3" />
                      Renew Alert
                    </a>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onDeleteContract(c.id)}
                        className="p-1 text-stone-400 hover:text-rose-700"
                        aria-label="Delete AMC"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
