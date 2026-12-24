import React, { useMemo } from 'react';
import { MessageSquareQuote, Star, ThumbsDown, ThumbsUp, TrendingUp } from 'lucide-react';
import { Order } from '../types/commerce';
import { parseOrderDate } from '../utils/commerceHelpers';

interface FeedbackNpsCardProps {
  orders: Order[];
}

export function FeedbackNpsCard({ orders }: FeedbackNpsCardProps) {
  const stats = useMemo(() => {
    const rated = orders
      .filter((o) => typeof o.customerRating === 'number' && o.customerRating >= 1 && o.customerRating <= 5)
      .sort((a, b) => parseOrderDate(b.createdAt).getTime() - parseOrderDate(a.createdAt).getTime());

    const total = rated.length;
    const counts = [0, 0, 0, 0, 0]; // index 0 -> 1 star, 4 -> 5 star
    let sum = 0;
    let promoters = 0;
    let passives = 0;
    let detractors = 0;

    for (const o of rated) {
      const r = Math.min(5, Math.max(1, Math.round(Number(o.customerRating))));
      counts[r - 1] += 1;
      sum += r;
      if (r === 5) promoters += 1;
      else if (r === 4) passives += 1;
      else detractors += 1;
    }

    const avg = total > 0 ? sum / total : 0;
    const nps = total > 0 ? Math.round(((promoters - detractors) / total) * 100) : 0;
    const recentComments = rated
      .filter((o) => (o.customerFeedback || '').trim().length > 0)
      .slice(0, 4);

    return { total, counts, avg, nps, promoters, passives, detractors, recentComments };
  }, [orders]);

  const npsTone =
    stats.total === 0
      ? 'bg-zinc-100 text-zinc-600'
      : stats.nps >= 50
        ? 'bg-emerald-50 text-emerald-700'
        : stats.nps >= 10
          ? 'bg-amber-50 text-amber-700'
          : 'bg-rose-50 text-rose-700';

  const npsLabel =
    stats.total === 0
      ? 'No Ratings Yet'
      : stats.nps >= 50
        ? 'Excellent'
        : stats.nps >= 10
          ? 'Good'
          : 'Needs Attention';

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">
              Post-Delivery Feedback & NPS
            </h3>
            <p className="text-xs text-zinc-500">
              Live customer satisfaction from rated orders
            </p>
          </div>
        </div>
        <span className={`rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums ${npsTone}`}>
          {stats.total > 0 ? `NPS ${stats.nps >= 0 ? '+' : ''}${stats.nps} · ${npsLabel}` : npsLabel}
        </span>
      </div>

      {stats.total === 0 ? (
        <div className="py-8 text-center">
          <MessageSquareQuote className="mx-auto mb-2 h-7 w-7 text-zinc-300" />
          <p className="text-sm font-medium text-zinc-700">No post-delivery ratings yet</p>
          <p className="mt-1 text-xs text-zinc-500">
            Buyers can rate delivered orders from the Track Order tab.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {/* Top KPI strip */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-lg border border-zinc-100 bg-zinc-50 p-2.5">
              <div className="flex items-center gap-1 text-[11px] font-medium text-zinc-500">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                Avg Rating
              </div>
              <p className="mt-1 text-lg font-bold text-zinc-900 tabular-nums">
                {stats.avg.toFixed(1)}
                <span className="text-xs font-normal text-zinc-400"> / 5</span>
              </p>
              <p className="text-[11px] text-zinc-500 tabular-nums">{stats.total} reviews</p>
            </div>

            <div className="rounded-lg border border-emerald-100 bg-emerald-50/60 p-2.5">
              <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                <ThumbsUp className="h-3.5 w-3.5" />
                Promoters (5★)
              </div>
              <p className="mt-1 text-lg font-bold text-emerald-800 tabular-nums">
                {Math.round((stats.promoters / stats.total) * 100)}%
              </p>
              <p className="text-[11px] text-emerald-700/80 tabular-nums">
                {stats.promoters} buyers
              </p>
            </div>

            <div className="rounded-lg border border-rose-100 bg-rose-50/60 p-2.5">
              <div className="flex items-center gap-1 text-[11px] font-medium text-rose-700">
                <ThumbsDown className="h-3.5 w-3.5" />
                Detractors (1–3★)
              </div>
              <p className="mt-1 text-lg font-bold text-rose-800 tabular-nums">
                {Math.round((stats.detractors / stats.total) * 100)}%
              </p>
              <p className="text-[11px] text-rose-700/80 tabular-nums">
                {stats.detractors} buyers
              </p>
            </div>
          </div>

          {/* Star histogram */}
          <div className="space-y-1.5">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = stats.counts[star - 1];
              const pct = stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-2 text-xs">
                  <span className="w-7 font-medium text-zinc-700 tabular-nums">{star}★</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        star >= 4 ? 'bg-emerald-500' : star === 3 ? 'bg-amber-400' : 'bg-rose-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-12 text-right text-zinc-500 tabular-nums">
                    {count} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>

          {/* Recent buyer comments */}
          {stats.recentComments.length > 0 && (
            <div className="space-y-2 border-t border-zinc-100 pt-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
                <TrendingUp className="h-3.5 w-3.5 text-zinc-400" />
                Recent Buyer Comments
              </div>
              <div className="space-y-2">
                {stats.recentComments.map((o) => (
                  <div
                    key={o.id}
                    className="rounded-lg border border-zinc-100 bg-zinc-50/70 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-zinc-800">{o.customerName}</span>
                      <span className="font-semibold text-amber-600 tabular-nums">
                        {'★'.repeat(Math.round(o.customerRating || 0))}
                        <span className="ml-1 text-[10px] font-normal text-zinc-400">
                          {o.orderNumber}
                        </span>
                      </span>
                    </div>
                    <p className="mt-0.5 text-zinc-600">{o.customerFeedback}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
