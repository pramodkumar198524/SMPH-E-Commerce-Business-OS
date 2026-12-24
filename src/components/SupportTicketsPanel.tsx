import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  LifeBuoy,
  MessageCircle,
  Send,
  Trash2,
} from 'lucide-react';
import {
  PublicStoreSettings,
  SupportTicket,
  SupportTicketStatus,
} from '../types/commerce';
import { buildWhatsAppLink, parseOrderDate } from '../utils/commerceHelpers';

interface SupportTicketsPanelProps {
  tickets: SupportTicket[];
  settings: PublicStoreSettings;
  isAdmin: boolean;
  onUpdateTicket: (
    ticket: SupportTicket,
    updates: { status: SupportTicketStatus; adminReply?: string },
  ) => Promise<boolean>;
  onDeleteTicket: (ticketId: string) => Promise<void>;
}

const CATEGORY_LABELS: Record<SupportTicket['category'], string> = {
  order_delay: 'Order Delay',
  damaged: 'Damaged Item',
  wrong_item: 'Wrong Item',
  payment: 'Payment Issue',
  refund: 'Refund / Return',
  other: 'General Query',
};

const STATUS_BADGES: Record<SupportTicketStatus, string> = {
  open: 'bg-rose-50 text-rose-800 border-rose-200',
  in_progress: 'bg-amber-50 text-amber-900 border-amber-200',
  resolved: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  closed: 'bg-stone-100 text-stone-700 border-stone-200',
};

export function SupportTicketsPanel({
  tickets,
  settings,
  isAdmin,
  onUpdateTicket,
  onDeleteTicket,
}: SupportTicketsPanelProps) {
  const [filterStatus, setFilterStatus] = useState<'all' | SupportTicketStatus>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, SupportTicketStatus>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const counts = useMemo(
    () => ({
      open: tickets.filter((t) => t.status === 'open').length,
      in_progress: tickets.filter((t) => t.status === 'in_progress').length,
      resolved: tickets.filter((t) => t.status === 'resolved' || t.status === 'closed').length,
    }),
    [tickets],
  );

  const visible = useMemo(() => {
    const list =
      filterStatus === 'all' ? tickets : tickets.filter((t) => t.status === filterStatus);
    return [...list].sort(
      (a, b) => parseOrderDate(b.createdAt).getTime() - parseOrderDate(a.createdAt).getTime(),
    );
  }, [tickets, filterStatus]);

  const handleSave = async (ticket: SupportTicket) => {
    const nextStatus = statusDrafts[ticket.id] || ticket.status;
    const reply = (replyDrafts[ticket.id] ?? ticket.adminReply ?? '').trim();
    setSavingId(ticket.id);
    try {
      const ok = await onUpdateTicket(ticket, {
        status: nextStatus,
        ...(reply ? { adminReply: reply } : {}),
      });
      if (ok) {
        setReplyDrafts((prev) => {
          const next = { ...prev };
          delete next[ticket.id];
          return next;
        });
      }
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-900">
              <LifeBuoy className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-stone-900">Customer Support Tickets</h2>
              <p className="text-xs text-stone-500">
                Track order issues, damaged item reports, and reply directly to buyers.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
            <div className="px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200">
              <p className="font-bold text-rose-900">{counts.open}</p>
              <p className="text-[10px] text-rose-700">Open</p>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200">
              <p className="font-bold text-amber-950">{counts.in_progress}</p>
              <p className="text-[10px] text-amber-800">In Progress</p>
            </div>
            <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200">
              <p className="font-bold text-emerald-900">{counts.resolved}</p>
              <p className="text-[10px] text-emerald-800">Resolved</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {(['all', 'open', 'in_progress', 'resolved', 'closed'] as const).map((st) => {
            const active = filterStatus === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold capitalize whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-emerald-900 text-white border-emerald-900'
                    : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            );
          })}
        </div>

        {visible.length === 0 ? (
          <div className="flex items-center justify-center gap-2 text-xs text-stone-600 border border-dashed border-stone-200 rounded-xl py-10">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <span>No support tickets match this filter.</span>
          </div>
        ) : (
          <div className="space-y-3">
            {visible.map((t) => {
              const draftReply = replyDrafts[t.id] ?? t.adminReply ?? '';
              const draftStatus = statusDrafts[t.id] ?? t.status;
              return (
                <div
                  key={t.id}
                  className="border border-stone-200 rounded-xl p-4 space-y-3 bg-stone-50/40 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-stone-900">
                          {t.ticketNumber}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold uppercase ${STATUS_BADGES[t.status]}`}
                        >
                          {t.status.replace('_', ' ')}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-white border border-stone-200 text-[10px] font-semibold text-stone-700">
                          {CATEGORY_LABELS[t.category] || t.category}
                        </span>
                        {t.orderNumber && (
                          <span className="font-mono text-[11px] text-emerald-900 font-semibold">
                            Order {t.orderNumber}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-stone-900">{t.subject}</p>
                      <p className="text-stone-700 leading-relaxed">{t.message}</p>
                      <p className="text-[11px] text-stone-500">
                        From <span className="font-semibold text-stone-800">{t.customerName}</span>
                        {t.customerPhone ? ` · ${t.customerPhone}` : ''} ·{' '}
                        {parseOrderDate(t.createdAt).toLocaleString('en-IN')}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {t.customerPhone && (
                        <a
                          href={buildWhatsAppLink(
                            t.customerPhone,
                            `Namaste ${t.customerName}, regarding your support ticket ${t.ticketNumber}${t.orderNumber ? ` (Order ${t.orderNumber})` : ''} from ${settings.storeName}: `,
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-emerald-300 bg-emerald-50 text-emerald-950 font-semibold rounded-lg hover:bg-emerald-100 whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5 text-emerald-800" />
                          WhatsApp
                        </a>
                      )}
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => onDeleteTicket(t.id)}
                          aria-label="Delete ticket"
                          className="p-1.5 text-stone-400 hover:text-rose-700 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-stone-200">
                    <select
                      value={draftStatus}
                      onChange={(e) =>
                        setStatusDrafts((prev) => ({
                          ...prev,
                          [t.id]: e.target.value as SupportTicketStatus,
                        }))
                      }
                      aria-label="Ticket status"
                      className="sm:col-span-3 px-2.5 py-1.5 border border-stone-300 rounded-lg bg-white text-stone-900"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                    <input
                      value={draftReply}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                      }
                      placeholder="Write your reply visible to buyer in Track Order..."
                      className="sm:col-span-6 px-3 py-1.5 border border-stone-300 rounded-lg bg-white text-stone-900"
                    />
                    <button
                      type="button"
                      disabled={savingId === t.id}
                      onClick={() => handleSave(t)}
                      className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-emerald-900 text-white font-semibold rounded-lg hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {savingId === t.id ? 'Saving...' : 'Save Reply'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
