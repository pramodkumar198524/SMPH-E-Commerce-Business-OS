import React, { useMemo, useState } from 'react';
import { Cake, Heart, MessageCircle, Pencil, Check, X, Tag } from 'lucide-react';
import { Coupon, Customer, PublicStoreSettings } from '../types/commerce';
import { buildWhatsAppLink } from '../utils/commerceHelpers';

interface CrmCelebrationsCardProps {
  customers: Customer[];
  coupons: Coupon[];
  settings: PublicStoreSettings;
  onUpdateCustomerMeta: (
    customerId: string,
    patch: { dob?: string; anniversary?: string },
  ) => Promise<void>;
}

interface CelebrationItem {
  key: string;
  customer: Customer;
  type: 'birthday' | 'anniversary';
  dateStr: string;
  daysUntil: number;
  labelDate: string;
}

function daysUntilAnnualDate(dateStr?: string): { days: number; label: string } | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [, mmStr, ddStr] = dateStr.split('-');
  const mm = Number(mmStr);
  const dd = Number(ddStr);
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let target = new Date(today.getFullYear(), mm - 1, dd);
  if (target.getTime() < today.getTime()) {
    target = new Date(today.getFullYear() + 1, mm - 1, dd);
  }
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  const label = target.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  return { days: diffDays, label };
}

export const CrmCelebrationsCard: React.FC<CrmCelebrationsCardProps> = ({
  customers,
  coupons,
  settings,
  onUpdateCustomerMeta,
}) => {
  const activeCoupons = useMemo(() => coupons.filter((c) => c.isActive), [coupons]);
  const [selectedCouponCode, setSelectedCouponCode] = useState<string>('');
  const [editingCustomerId, setEditingCustomerId] = useState<string>('');
  const [dobInput, setDobInput] = useState('');
  const [annivInput, setAnnivInput] = useState('');
  const [saving, setSaving] = useState(false);

  const upcoming = useMemo<CelebrationItem[]>(() => {
    const list: CelebrationItem[] = [];
    for (const c of customers) {
      const dob = daysUntilAnnualDate(c.dob);
      if (dob && dob.days <= 30) {
        list.push({
          key: `${c.id}-dob`,
          customer: c,
          type: 'birthday',
          dateStr: c.dob || '',
          daysUntil: dob.days,
          labelDate: dob.label,
        });
      }
      const anniv = daysUntilAnnualDate(c.anniversary);
      if (anniv && anniv.days <= 30) {
        list.push({
          key: `${c.id}-anniv`,
          customer: c,
          type: 'anniversary',
          dateStr: c.anniversary || '',
          daysUntil: anniv.days,
          labelDate: anniv.label,
        });
      }
    }
    return list.sort((a, b) => a.daysUntil - b.daysUntil);
  }, [customers]);

  const effectiveCoupon = selectedCouponCode || activeCoupons[0]?.code || '';

  const startEdit = (customer: Customer) => {
    setEditingCustomerId(customer.id);
    setDobInput(customer.dob || '');
    setAnnivInput(customer.anniversary || '');
  };

  const handleSave = async () => {
    if (!editingCustomerId) return;
    setSaving(true);
    try {
      await onUpdateCustomerMeta(editingCustomerId, {
        dob: dobInput.trim(),
        anniversary: annivInput.trim(),
      });
      setEditingCustomerId('');
    } finally {
      setSaving(false);
    }
  };

  const buildWishText = (item: CelebrationItem) => {
    const occasion = item.type === 'birthday' ? 'Happy Birthday' : 'Happy Anniversary';
    const couponLine = effectiveCoupon
      ? `\nUse special gift coupon *${effectiveCoupon}* on your next order with ${settings.storeName}!`
      : `\nVisit ${settings.storeName} for a special celebration offer waiting for you!`;
    return `${occasion} ${item.customer.name}!${couponLine}`;
  };

  const selectedEditCustomer = customers.find((c) => c.id === editingCustomerId);

  return (
    <div className="bg-white border border-stone-200/80 rounded-2xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-200/80 flex items-center justify-center text-rose-700">
            <Cake className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">Birthday & Anniversary Calendar</h3>
            <p className="text-xs text-stone-500">
              Next 30 days celebrations with 1-click WhatsApp offer wishes
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeCoupons.length > 0 && (
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-stone-600 bg-stone-50 border border-stone-200 rounded-xl px-2.5 py-1.5">
              <Tag className="w-3 h-3 text-emerald-700" />
              <select
                value={effectiveCoupon}
                onChange={(e) => setSelectedCouponCode(e.target.value)}
                className="bg-transparent text-stone-900 font-semibold focus:outline-none"
              >
                <option value="">No coupon</option>
                {activeCoupons.map((cp) => (
                  <option key={cp.id} value={cp.code}>
                    {cp.code} ({cp.discountType === 'percent' ? `${cp.discountValue}%` : `₹${cp.discountValue}`})
                  </option>
                ))}
              </select>
            </label>
          )}
          <select
            value={editingCustomerId}
            onChange={(e) => {
              const cust = customers.find((c) => c.id === e.target.value);
              if (cust) startEdit(cust);
              else setEditingCustomerId('');
            }}
            className="text-xs border border-stone-200 rounded-xl px-2.5 py-1.5 bg-stone-50 text-stone-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          >
            <option value="">+ Add / Edit customer dates</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.dob || c.anniversary ? '✓' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {editingCustomerId && selectedEditCustomer && (
        <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 flex flex-wrap items-end gap-3">
          <div className="min-w-[140px]">
            <p className="text-[11px] font-bold text-stone-900">{selectedEditCustomer.name}</p>
            <p className="text-[11px] text-stone-500">{selectedEditCustomer.phone}</p>
          </div>
          <label className="text-[11px] font-medium text-stone-600">
            Birthday
            <input
              type="date"
              value={dobInput}
              onChange={(e) => setDobInput(e.target.value)}
              className="mt-1 block px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-900"
            />
          </label>
          <label className="text-[11px] font-medium text-stone-600">
            Anniversary
            <input
              type="date"
              value={annivInput}
              onChange={(e) => setAnnivInput(e.target.value)}
              className="mt-1 block px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-900"
            />
          </label>
          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => setEditingCustomerId('')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-stone-700 text-xs font-semibold whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              Cancel
            </button>
          </div>
        </div>
      )}

      {upcoming.length === 0 ? (
        <p className="text-xs text-stone-500 py-5 text-center bg-stone-50 rounded-xl border border-dashed border-stone-200">
          No customer birthdays or anniversaries in the next 30 days. Select a customer above to save dates.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {upcoming.map((item) => {
            const isToday = item.daysUntil === 0;
            const waUrl = item.customer.phone
              ? buildWhatsAppLink(item.customer.phone, buildWishText(item))
              : '';
            return (
              <div
                key={item.key}
                className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${
                  isToday
                    ? 'border-rose-300 bg-rose-50/70'
                    : 'border-stone-200/80 bg-stone-50/50'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      item.type === 'birthday'
                        ? 'bg-rose-100 text-rose-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {item.type === 'birthday' ? (
                      <Cake className="w-4 h-4" />
                    ) : (
                      <Heart className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-stone-900 truncate">
                      {item.customer.name}
                    </p>
                    <p className="text-[11px] text-stone-600 tabular-nums">
                      {item.type === 'birthday' ? 'Birthday' : 'Anniversary'} · {item.labelDate}{' '}
                      <span className={isToday ? 'text-rose-700 font-bold' : 'text-stone-500'}>
                        ({isToday ? 'Today!' : `in ${item.daysUntil}d`})
                      </span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(item.customer)}
                    className="p-1.5 rounded-lg border border-stone-200 bg-white text-stone-600 hover:text-stone-900"
                    title="Edit dates"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold whitespace-nowrap"
                    >
                      <MessageCircle className="w-3 h-3" />
                      Send Wish
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
