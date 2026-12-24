import React, { useState } from 'react';
import { Gift, MessageCircle, Plus, Power, Trash2, X } from 'lucide-react';
import { GiftCard } from '../types/commerce';
import { buildWhatsAppLink, formatINR } from '../utils/commerceHelpers';

interface GiftCardsAdminCardProps {
  giftCards: GiftCard[];
  storeName: string;
  onCreateGiftCard: (payload: {
    code: string;
    initialAmount: number;
    recipientName?: string;
    recipientPhone?: string;
    occasion?: string;
    expiryDate?: string;
  }) => Promise<boolean>;
  onToggleActive: (card: GiftCard) => Promise<void>;
  onDeleteGiftCard: (id: string) => Promise<void>;
}

function makeVoucherCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let part = '';
  for (let i = 0; i < 6; i += 1) part += chars[Math.floor(Math.random() * chars.length)];
  return `GIFT-${part}`;
}

export function GiftCardsAdminCard({
  giftCards,
  storeName,
  onCreateGiftCard,
  onToggleActive,
  onDeleteGiftCard,
}: GiftCardsAdminCardProps) {
  const [showForm, setShowForm] = useState(false);
  const [code, setCode] = useState(makeVoucherCode());
  const [amount, setAmount] = useState('500');
  const [recipientName, setRecipientName] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [occasion, setOccasion] = useState('Diwali / Festival');
  const [expiryDate, setExpiryDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    const amt = Number(amount);
    if (cleanCode.length < 4 || !Number.isFinite(amt) || amt <= 0) {
      setError('Enter a valid voucher code and positive amount.');
      return;
    }
    setError('');
    setSaving(true);
    const ok = await onCreateGiftCard({
      code: cleanCode,
      initialAmount: amt,
      recipientName: recipientName.trim() || undefined,
      recipientPhone: recipientPhone.trim() || undefined,
      occasion: occasion.trim() || undefined,
      expiryDate: expiryDate || undefined,
    });
    setSaving(false);
    if (ok) {
      setCode(makeVoucherCode());
      setAmount('500');
      setRecipientName('');
      setRecipientPhone('');
      setExpiryDate('');
      setShowForm(false);
    }
  };

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-pink-50 text-pink-600">
            <Gift className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">
              Gift Cards &amp; Festival E-Vouchers
            </h3>
            <p className="text-xs text-zinc-500">
              Issue prepaid voucher codes buyers can redeem directly in checkout bag summary
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
        >
          {showForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showForm ? 'Cancel' : 'Issue Gift Card'}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="mt-3 space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-xs">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={32}
              placeholder="Voucher Code"
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-mono font-semibold"
            />
            <input
              type="number"
              min={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount (INR)"
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 tabular-nums"
            />
            <input
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              title="Optional expiry date"
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 tabular-nums"
            />
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              maxLength={100}
              placeholder="Recipient name (optional)"
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
            />
            <input
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
              maxLength={24}
              placeholder="WhatsApp phone (optional)"
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 tabular-nums"
            />
            <input
              value={occasion}
              onChange={(e) => setOccasion(e.target.value)}
              maxLength={60}
              placeholder="Occasion (e.g. Diwali)"
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5"
            />
          </div>
          {error && <p className="font-medium text-rose-600">{error}</p>}
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? 'Issuing...' : 'Create E-Voucher'}
            </button>
          </div>
        </form>
      )}

      <div className="mt-3 space-y-2">
        {giftCards.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 py-6 text-center text-xs text-zinc-500">
            No gift cards issued yet.
          </div>
        ) : (
          giftCards.map((gc) => {
            const msg = `Namaste${gc.recipientName ? ` ${gc.recipientName}` : ''}! You received a ${formatINR(gc.initialAmount)} Gift E-Voucher for ${storeName}${gc.occasion ? ` (${gc.occasion})` : ''}. Code: *${gc.code}*${gc.expiryDate ? ` · Valid till ${gc.expiryDate}` : ''}. Apply it at checkout!`;
            return (
              <div
                key={gc.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-100 bg-zinc-50/70 px-3 py-2 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-zinc-900">{gc.code}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                        gc.active && gc.balance > 0
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      {gc.balance <= 0 ? 'Used' : gc.active ? 'Active' : 'Paused'}
                    </span>
                    {gc.occasion && (
                      <span className="text-[10px] text-zinc-500">{gc.occasion}</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                    Balance: <strong className="text-zinc-900">{formatINR(gc.balance)}</strong> of{' '}
                    {formatINR(gc.initialAmount)}
                    {gc.recipientName ? ` · To ${gc.recipientName}` : ''}
                    {gc.expiryDate ? ` · Exp ${gc.expiryDate}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  {gc.recipientPhone && (
                    <a
                      href={buildWhatsAppLink(gc.recipientPhone, msg)}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-md border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100"
                      title="Send voucher via WhatsApp"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void onToggleActive(gc)}
                    className="rounded-md border border-zinc-200 bg-white p-1.5 text-zinc-600 hover:bg-zinc-100"
                    title={gc.active ? 'Pause voucher' : 'Activate voucher'}
                  >
                    <Power className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteGiftCard(gc.id)}
                    className="rounded-md border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                    title="Delete gift card"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
