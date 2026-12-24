import React, { useState } from 'react';
import { Check, LifeBuoy, Send } from 'lucide-react';
import {
  Order,
  SupportTicket,
  SupportTicketCategory,
} from '../types/commerce';
import { parseOrderDate } from '../utils/commerceCore';

interface BuyerSupportTicketsCardProps {
  orders: Order[];
  tickets: SupportTicket[];
  onCreateTicket: (payload: {
    orderId?: string;
    orderNumber?: string;
    category: SupportTicketCategory;
    subject: string;
    message: string;
  }) => Promise<boolean>;
}

const STATUS_STYLES: Record<SupportTicket['status'], string> = {
  open: 'bg-rose-50 text-rose-800 border-rose-200',
  in_progress: 'bg-amber-50 text-amber-900 border-amber-200',
  resolved: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  closed: 'bg-stone-100 text-stone-700 border-stone-200',
};

export function BuyerSupportTicketsCard({
  orders,
  tickets,
  onCreateTicket,
}: BuyerSupportTicketsCardProps) {
  const [formOpen, setFormOpen] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [category, setCategory] = useState<SupportTicketCategory>('order_delay');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (subject.trim().length < 3 || message.trim().length < 4) return;
    setSubmitting(true);
    setSuccessMsg('');
    try {
      const matchedOrder = orders.find((o) => o.id === orderId);
      const ok = await onCreateTicket({
        ...(matchedOrder ? { orderId: matchedOrder.id, orderNumber: matchedOrder.orderNumber } : {}),
        category,
        subject: subject.trim(),
        message: message.trim(),
      });
      if (ok) {
        setSubject('');
        setMessage('');
        setOrderId('');
        setFormOpen(false);
        setSuccessMsg('Support ticket submitted! Seller replies will appear right here.');
        window.setTimeout(() => setSuccessMsg(''), 4000);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-900">
            <LifeBuoy className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-stone-900">Need Help? Support Tickets</h3>
            <p className="text-xs text-stone-500">
              Report an order delay, damaged item, or payment issue directly to the store.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen((o) => !o)}
          className="px-3 py-1.5 bg-emerald-900 text-white text-xs font-semibold rounded-lg hover:bg-emerald-950 whitespace-nowrap"
        >
          {formOpen ? 'Close Form' : 'Raise Support Ticket'}
        </button>
      </div>

      {successMsg && (
        <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 inline-flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5" />
          {successMsg}
        </p>
      )}

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
            >
              <option value="">General Query (No specific order)</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  Order {o.orderNumber} — {o.status.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
              className="px-2.5 py-2 border border-stone-300 rounded-lg bg-white"
            >
              <option value="order_delay">Order Delay</option>
              <option value="damaged">Damaged Product</option>
              <option value="wrong_item">Wrong Item Received</option>
              <option value="payment">Payment / Billing Issue</option>
              <option value="refund">Refund / Return Query</option>
              <option value="other">Other</option>
            </select>
          </div>
          <input
            required
            minLength={3}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject (e.g. Package not delivered yet)"
            className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
          />
          <textarea
            required
            minLength={4}
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe your issue briefly..."
            className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            {submitting ? 'Submitting...' : 'Submit Ticket'}
          </button>
        </form>
      )}

      {tickets.length === 0 ? (
        <p className="text-xs text-stone-500">You have no open support tickets.</p>
      ) : (
        <div className="space-y-2.5">
          {tickets.map((t) => (
            <div
              key={t.id}
              className="border border-stone-200 rounded-xl p-3 text-xs space-y-1.5 bg-stone-50/40"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-stone-900">{t.ticketNumber}</span>
                  <span
                    className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold uppercase ${STATUS_STYLES[t.status]}`}
                  >
                    {t.status.replace('_', ' ')}
                  </span>
                  {t.orderNumber && (
                    <span className="font-mono text-[11px] text-stone-500">
                      Order {t.orderNumber}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-stone-500">
                  {parseOrderDate(t.createdAt).toLocaleDateString('en-IN')}
                </span>
              </div>
              <p className="font-semibold text-stone-900">{t.subject}</p>
              <p className="text-stone-600">{t.message}</p>
              {t.adminReply && (
                <p className="text-emerald-950 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 mt-1">
                  <span className="font-semibold">Store Reply:</span> {t.adminReply}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
