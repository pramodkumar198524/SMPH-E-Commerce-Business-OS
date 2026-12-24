import React, { useState } from 'react';
import { CalendarClock, Pause, Play, XCircle } from 'lucide-react';
import { Subscription, SubscriptionFrequency, SubscriptionStatus } from '../types/commerce';
import { formatINR, SUBSCRIPTION_FREQUENCY_LABELS } from '../utils/commerceCore';

interface BuyerSubscriptionsCardProps {
  subscriptions: Subscription[];
  onUpdateSubscription?: (
    sub: Subscription,
    updates: { status?: SubscriptionStatus; frequency?: SubscriptionFrequency },
  ) => Promise<boolean>;
}

const BADGE_CLASS: Record<SubscriptionStatus, string> = {
  active: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  paused: 'bg-amber-50 text-amber-900 border-amber-200',
  cancelled: 'bg-stone-100 text-stone-600 border-stone-200',
};

export function BuyerSubscriptionsCard({
  subscriptions,
  onUpdateSubscription,
}: BuyerSubscriptionsCardProps) {
  const [busyId, setBusyId] = useState<string | null>(null);

  if (subscriptions.length === 0) return null;

  const handleUpdate = async (
    sub: Subscription,
    updates: { status?: SubscriptionStatus; frequency?: SubscriptionFrequency },
  ) => {
    if (!onUpdateSubscription) return;
    setBusyId(sub.id);
    try {
      await onUpdateSubscription(sub, updates);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center">
          <CalendarClock className="w-4 h-4 text-emerald-900" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-stone-900">My Recurring Subscriptions</h3>
          <p className="text-[11px] text-stone-500">
            Pause, resume, change delivery frequency, or cancel anytime.
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        {subscriptions.map((sub) => (
          <div
            key={sub.id}
            className="p-3.5 rounded-lg border border-stone-200 bg-stone-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-stone-900">
                  {sub.subscriptionNumber}
                </span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-semibold uppercase rounded border ${BADGE_CLASS[sub.status]}`}
                >
                  {sub.status}
                </span>
              </div>
              <p className="text-xs font-semibold text-stone-900">
                {sub.qty} × {sub.productName}
                {sub.variantLabel ? ` (${sub.variantLabel})` : ''} ·{' '}
                <span className="font-mono text-emerald-900 tabular-nums">
                  {formatINR(sub.unitPrice * sub.qty)}
                </span>
              </p>
              <p className="text-[11px] text-stone-500 tabular-nums">
                {SUBSCRIPTION_FREQUENCY_LABELS[sub.frequency]} · Next delivery:{' '}
                <strong className="text-stone-700">{sub.nextDeliveryDate}</strong>
              </p>
            </div>

            {onUpdateSubscription && sub.status !== 'cancelled' && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <select
                  value={sub.frequency}
                  disabled={busyId === sub.id}
                  onChange={(e) =>
                    handleUpdate(sub, { frequency: e.target.value as SubscriptionFrequency })
                  }
                  aria-label="Subscription frequency"
                  className="px-2 py-1.5 rounded-lg border border-stone-200 bg-white text-[11px] font-medium text-stone-800"
                >
                  {(Object.keys(SUBSCRIPTION_FREQUENCY_LABELS) as SubscriptionFrequency[]).map((f) => (
                    <option key={f} value={f}>
                      {SUBSCRIPTION_FREQUENCY_LABELS[f]}
                    </option>
                  ))}
                </select>
                {sub.status === 'active' ? (
                  <button
                    type="button"
                    disabled={busyId === sub.id}
                    onClick={() => handleUpdate(sub, { status: 'paused' })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-[11px] font-semibold hover:bg-amber-100 whitespace-nowrap"
                  >
                    <Pause className="w-3 h-3" />
                    Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === sub.id}
                    onClick={() => handleUpdate(sub, { status: 'active' })}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 text-[11px] font-semibold hover:bg-emerald-100 whitespace-nowrap"
                  >
                    <Play className="w-3 h-3" />
                    Resume
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyId === sub.id}
                  onClick={() => handleUpdate(sub, { status: 'cancelled' })}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-stone-600 text-[11px] font-semibold hover:bg-stone-100 whitespace-nowrap"
                >
                  <XCircle className="w-3 h-3" />
                  Cancel
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
