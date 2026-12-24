import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  MessageCircle,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  PublicStoreSettings,
  Subscription,
  SubscriptionStatus,
} from '../types/commerce';
import {
  buildWhatsAppLink,
  formatINR,
  SUBSCRIPTION_FREQUENCY_LABELS,
} from '../utils/commerceHelpers';

interface SubscriptionsPanelProps {
  subscriptions: Subscription[];
  settings: PublicStoreSettings;
  isAdmin: boolean;
  onGenerateOrder: (sub: Subscription) => Promise<boolean>;
  onUpdateStatus: (sub: Subscription, status: SubscriptionStatus) => Promise<boolean>;
  onDeleteSubscription: (subId: string) => Promise<void>;
}

const STATUS_BADGES: Record<SubscriptionStatus, string> = {
  active: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  paused: 'bg-amber-50 text-amber-900 border-amber-200',
  cancelled: 'bg-stone-100 text-stone-600 border-stone-200',
};

export function SubscriptionsPanel({
  subscriptions,
  settings,
  isAdmin,
  onGenerateOrder,
  onUpdateStatus,
  onDeleteSubscription,
}: SubscriptionsPanelProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'due_today' | SubscriptionStatus>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [flashMsg, setFlashMsg] = useState('');

  const todayStr = new Date().toISOString().slice(0, 10);

  const counts = useMemo(() => {
    const active = subscriptions.filter((s) => s.status === 'active').length;
    const dueToday = subscriptions.filter(
      (s) => s.status === 'active' && s.nextDeliveryDate <= todayStr,
    ).length;
    const paused = subscriptions.filter((s) => s.status === 'paused').length;
    const monthlyEst = subscriptions
      .filter((s) => s.status === 'active')
      .reduce((sum, s) => {
        const mult =
          s.frequency === 'daily'
            ? 30
            : s.frequency === 'alternate_days'
              ? 15
              : s.frequency === 'weekly'
                ? 4
                : s.frequency === 'biweekly'
                  ? 2
                  : 1;
        return sum + s.unitPrice * s.qty * mult;
      }, 0);
    return { active, dueToday, paused, monthlyEst };
  }, [subscriptions, todayStr]);

  const filtered = useMemo(() => {
    return [...subscriptions]
      .filter((s) => {
        if (statusFilter === 'all') return true;
        if (statusFilter === 'due_today') {
          return s.status === 'active' && s.nextDeliveryDate <= todayStr;
        }
        return s.status === statusFilter;
      })
      .sort((a, b) => a.nextDeliveryDate.localeCompare(b.nextDeliveryDate));
  }, [subscriptions, statusFilter, todayStr]);

  const handleGenerate = async (sub: Subscription) => {
    setBusyId(sub.id);
    setFlashMsg('');
    try {
      const ok = await onGenerateOrder(sub);
      if (ok) {
        setFlashMsg(`Order generated for ${sub.subscriptionNumber} (${sub.customerName}).`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleStatus = async (sub: Subscription, status: SubscriptionStatus) => {
    setBusyId(sub.id);
    try {
      await onUpdateStatus(sub, status);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-stone-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center">
            <CalendarClock className="w-5 h-5 text-emerald-900" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-stone-900">Recurring Subscriptions</h2>
            <p className="text-xs text-stone-500">
              Manage daily, weekly, and monthly staple repeat orders and dispatch today&apos;s runs in one click.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['all', `All (${subscriptions.length})`],
              ['due_today', `Due Today (${counts.dueToday})`],
              ['active', `Active (${counts.active})`],
              ['paused', `Paused (${counts.paused})`],
              ['cancelled', 'Cancelled'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap ${
                statusFilter === key
                  ? 'bg-emerald-900 text-white border-emerald-900'
                  : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-stone-500">Active Plans</p>
          <p className="text-2xl font-bold text-stone-900 tabular-nums mt-1">{counts.active}</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-stone-500">Due Today / Overdue</p>
          <p className="text-2xl font-bold text-amber-800 tabular-nums mt-1">{counts.dueToday}</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-stone-500">Paused</p>
          <p className="text-2xl font-bold text-stone-700 tabular-nums mt-1">{counts.paused}</p>
        </div>
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <p className="text-[11px] font-medium text-stone-500">Est. Monthly Value</p>
          <p className="text-2xl font-bold text-emerald-900 tabular-nums mt-1 font-mono">
            {formatINR(counts.monthlyEst)}
          </p>
        </div>
      </div>

      {flashMsg && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{flashMsg}</span>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-xl p-10 text-center space-y-2">
          <RefreshCw className="w-6 h-6 text-stone-300 mx-auto" />
          <p className="text-sm font-semibold text-stone-700">No subscriptions found</p>
          <p className="text-xs text-stone-500">
            Customers can subscribe directly from any product detail modal on the storefront.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((sub) => {
            const isDue = sub.status === 'active' && sub.nextDeliveryDate <= todayStr;
            const waText = `Hi ${sub.customerName}, your ${settings.storeName} subscription ${sub.subscriptionNumber} for ${sub.qty} x ${sub.productName} (${SUBSCRIPTION_FREQUENCY_LABELS[sub.frequency]}) is scheduled for ${sub.nextDeliveryDate}. Total: ${formatINR(sub.unitPrice * sub.qty)}.`;
            const isBusy = busyId === sub.id;

            return (
              <div
                key={sub.id}
                className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-stone-900">
                      {sub.subscriptionNumber}
                    </span>
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded border ${STATUS_BADGES[sub.status]}`}
                    >
                      {sub.status}
                    </span>
                    <span className="px-2 py-0.5 text-[10px] font-semibold rounded bg-stone-100 text-stone-700 border border-stone-200">
                      {SUBSCRIPTION_FREQUENCY_LABELS[sub.frequency]}
                    </span>
                    {isDue && (
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-amber-100 text-amber-900 border border-amber-300">
                        Due {sub.nextDeliveryDate === todayStr ? 'Today' : sub.nextDeliveryDate}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-stone-900">
                    {sub.qty} × {sub.productName}
                    {sub.variantLabel ? ` (${sub.variantLabel})` : ''}
                    <span className="ml-2 font-mono text-emerald-900 tabular-nums">
                      {formatINR(sub.unitPrice * sub.qty)} / run
                    </span>
                  </p>
                  <p className="text-xs text-stone-600">
                    {sub.customerName} · {sub.customerPhone || 'No phone'} · {sub.address}
                    {sub.city ? `, ${sub.city}` : ''} - {sub.pincode}
                  </p>
                  <p className="text-[11px] text-stone-500 tabular-nums">
                    Next Delivery: <strong className="text-stone-800">{sub.nextDeliveryDate}</strong>
                    {sub.deliveryTimeSlot ? ` (${sub.deliveryTimeSlot})` : ''} · Orders Generated:{' '}
                    <strong className="text-stone-800">{sub.ordersGeneratedCount}</strong>
                    {sub.lastOrderNumber ? ` · Last: ${sub.lastOrderNumber}` : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {sub.status === 'active' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleGenerate(sub)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-950 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {isBusy ? 'Working...' : "Generate Order"}
                    </button>
                  )}
                  {sub.status === 'active' ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatus(sub, 'paused')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 whitespace-nowrap"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      Pause
                    </button>
                  ) : sub.status === 'paused' ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatus(sub, 'active')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 text-xs font-semibold hover:bg-emerald-100 whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Resume
                    </button>
                  ) : null}
                  {sub.status !== 'cancelled' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatus(sub, 'cancelled')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 text-stone-600 text-xs font-semibold hover:bg-stone-50 whitespace-nowrap"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                  )}
                  {sub.customerPhone && (
                    <a
                      href={buildWhatsAppLink(sub.customerPhone, waText)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 text-emerald-800 text-xs font-semibold hover:bg-emerald-50 whitespace-nowrap"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Notify
                    </a>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onDeleteSubscription(sub.id)}
                      className="p-1.5 rounded-lg border border-stone-200 text-stone-400 hover:text-rose-700 hover:border-rose-200"
                      aria-label="Delete subscription"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
