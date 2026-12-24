import React, { useMemo, useState } from 'react';
import { MessageCircle, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { Customer, WarrantyClaimStatus, WarrantyRecord } from '../types/commerce';
import { buildWhatsAppLink } from '../utils/commerceHelpers';

interface WarrantyTrackerCardProps {
  records: WarrantyRecord[];
  customers: Customer[];
  isAdmin: boolean;
  onCreateRecord: (payload: {
    serialNumber: string;
    productName: string;
    orderNumber?: string;
    customerName: string;
    customerPhone: string;
    ownerUid?: string;
    purchaseDate: string;
    expiryDate: string;
  }) => Promise<boolean>;
  onUpdateStatus: (record: WarrantyRecord, status: WarrantyClaimStatus, claimNote?: string) => Promise<void>;
  onDeleteRecord: (id: string) => Promise<void>;
}

function addMonthsIso(dateStr: string, months: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

const STATUS_OPTS: { value: WarrantyClaimStatus; label: string; cls: string }[] = [
  { value: 'active', label: 'Active', cls: 'bg-emerald-50 text-emerald-700' },
  { value: 'claim_open', label: 'Claim Open', cls: 'bg-amber-50 text-amber-800' },
  { value: 'repaired', label: 'Repaired', cls: 'bg-blue-50 text-blue-700' },
  { value: 'replaced', label: 'Replaced', cls: 'bg-indigo-50 text-indigo-700' },
  { value: 'expired', label: 'Expired', cls: 'bg-rose-50 text-rose-700' },
];

export function WarrantyTrackerCard({
  records,
  customers,
  isAdmin,
  onCreateRecord,
  onUpdateStatus,
  onDeleteRecord,
}: WarrantyTrackerCardProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [showForm, setShowForm] = useState(false);
  const [serialNumber, setSerialNumber] = useState('');
  const [productName, setProductName] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(today);
  const [months, setMonths] = useState('12');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const openClaims = useMemo(
    () => records.filter((r) => r.status === 'claim_open').length,
    [records],
  );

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
    if (serialNumber.trim().length < 2 || !productName.trim() || !customerName.trim() || customerPhone.trim().length < 4) {
      setFormError('Fill serial/IMEI, product name, customer name, and phone.');
      return;
    }
    setFormError('');
    setSaving(true);
    const matchedCust = customers.find((c) => c.id === customerId);
    const ok = await onCreateRecord({
      serialNumber: serialNumber.trim().toUpperCase(),
      productName: productName.trim(),
      orderNumber: orderNumber.trim() || undefined,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      ownerUid: matchedCust?.ownerUid || undefined,
      purchaseDate,
      expiryDate: addMonthsIso(purchaseDate, Math.max(1, Number(months) || 12)),
    });
    setSaving(false);
    if (ok) {
      setSerialNumber('');
      setProductName('');
      setOrderNumber('');
      setCustomerId('');
      setCustomerName('');
      setCustomerPhone('');
      setShowForm(false);
    }
  };

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">
              Warranty Serial / IMEI Tracker
            </h3>
            <p className="text-xs text-zinc-500 tabular-nums">
              {records.length} registered ·{' '}
              <span className={openClaims > 0 ? 'font-semibold text-amber-700' : ''}>
                {openClaims} open claim{openClaims === 1 ? '' : 's'}
              </span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
        >
          {showForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showForm ? 'Cancel' : 'Register Serial'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="mt-3 space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              placeholder="Serial / IMEI Number *"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              maxLength={64}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-mono"
            />
            <input
              placeholder="Product Name *"
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              maxLength={140}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
            />
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              value={customerId}
              onChange={(e) => handlePickCustomer(e.target.value)}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
            >
              <option value="">Quick-pick customer (optional)</option>
              {customers.slice(0, 60).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.phone})
                </option>
              ))}
            </select>
            <input
              placeholder="Order # (optional)"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              maxLength={40}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
            />
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              placeholder="Customer Name *"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              maxLength={100}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
            />
            <input
              placeholder="Customer Phone *"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              maxLength={24}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 tabular-nums"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-0.5 block text-[10px] text-zinc-500">Purchase Date</label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 tabular-nums"
              />
            </div>
            <div>
              <label className="mb-0.5 block text-[10px] text-zinc-500">Warranty Duration</label>
              <select
                value={months}
                onChange={(e) => setMonths(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
              >
                <option value="3">3 Months</option>
                <option value="6">6 Months</option>
                <option value="12">12 Months (1 Year)</option>
                <option value="24">24 Months (2 Years)</option>
                <option value="36">36 Months (3 Years)</option>
              </select>
            </div>
          </div>
          {formError && <p className="text-rose-600 font-medium">{formError}</p>}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Warranty'}
            </button>
          </div>
        </form>
      )}

      <div className="mt-3 space-y-2">
        {records.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 py-6 text-center text-xs text-zinc-500">
            No serial / IMEI numbers registered yet.
          </div>
        ) : (
          records.slice(0, 8).map((r) => {
            const waMsg = `Namaste ${r.customerName}, warranty update for ${r.productName} (Serial: ${r.serialNumber}): Status is ${r.status.replace('_', ' ').toUpperCase()}, valid until ${r.expiryDate}.`;
            return (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-100 bg-zinc-50/70 p-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-zinc-900">
                    {r.productName}{' '}
                    <span className="font-mono text-[11px] font-normal text-zinc-500">
                      #{r.serialNumber}
                    </span>
                  </p>
                  <p className="text-[11px] text-zinc-500 tabular-nums">
                    {r.customerName} ({r.customerPhone}) · Exp: {r.expiryDate}
                  </p>
                  {r.claimNote && (
                    <p className="mt-0.5 text-[11px] font-medium text-amber-800">
                      Claim: {r.claimNote}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <select
                    value={r.status}
                    onChange={(e) => void onUpdateStatus(r, e.target.value as WarrantyClaimStatus, r.claimNote)}
                    className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-[11px] font-medium"
                  >
                    {STATUS_OPTS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <a
                    href={buildWhatsAppLink(r.customerPhone, waMsg)}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-md border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                    title="WhatsApp Warranty Update"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                  </a>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void onDeleteRecord(r.id)}
                      className="rounded-md border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                      title="Delete record"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
