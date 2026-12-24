import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Info,
  X,
  XCircle,
} from 'lucide-react';
import {
  type FeedbackItem,
  notifyError,
  subscribeFeedback,
} from '../utils/feedbackToast';

const MAX_VISIBLE = 4;

export function GlobalFeedbackHost() {
  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismiss = (id: string) => {
    const t = timersRef.current.get(id);
    if (t) {
      window.clearTimeout(t);
      timersRef.current.delete(id);
    }
    setItems((prev) => prev.filter((it) => it.id !== id));
    setExpandedId((prev) => (prev === id ? null : prev));
  };

  useEffect(() => {
    const unsubscribe = subscribeFeedback((item) => {
      setItems((prev) => [item, ...prev].slice(0, MAX_VISIBLE));
    });

    const onUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const msg = reason instanceof Error ? reason.message : String(reason || '');
      // Ignore noisy aborted fetches or HMR WebSocket disconnects
      if (/aborted|websocket|hmr|resizeobserver/i.test(msg)) return;
      notifyError(reason, 'Unexpected Error');
    };

    window.addEventListener('unhandledrejection', onUnhandledRejection);
    return () => {
      unsubscribe();
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      for (const t of timersRef.current.values()) {
        window.clearTimeout(t);
      }
      timersRef.current.clear();
    };
  }, []);

  // Manage auto-dismiss timers (paused while user hovers or expands error details)
  useEffect(() => {
    for (const it of items) {
      const isPaused = hoveredId === it.id || expandedId === it.id;
      const hasTimer = timersRef.current.has(it.id);
      if (isPaused && hasTimer) {
        window.clearTimeout(timersRef.current.get(it.id)!);
        timersRef.current.delete(it.id);
      } else if (!isPaused && !hasTimer) {
        const timer = window.setTimeout(() => {
          dismiss(it.id);
        }, it.durationMs);
        timersRef.current.set(it.id, timer);
      }
    }
  }, [items, hoveredId, expandedId]);

  if (items.length === 0) return null;

  const handleCopy = async (item: FeedbackItem) => {
    const text = `${item.title}: ${item.message}${item.details ? `\n${item.details}` : ''}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 1500);
    } catch {
      // ignore clipboard error
    }
  };

  return (
    <div
      className="fixed top-3 right-3 left-3 sm:left-auto sm:top-4 sm:right-4 sm:w-[400px] z-[140] flex flex-col gap-2.5 pointer-events-none"
      aria-live="assertive"
      aria-atomic="false"
    >
      {items.map((item) => {
        const isExpanded = expandedId === item.id;
        const theme =
          item.kind === 'success'
            ? {
                card: 'bg-emerald-950/95 border-emerald-400 text-white ring-2 ring-emerald-500/35',
                iconWrap: 'bg-emerald-500/20 text-emerald-300',
                bar: 'bg-emerald-400',
                Icon: CheckCircle2,
              }
            : item.kind === 'error'
              ? {
                  card: 'bg-rose-950/95 border-rose-400 text-white ring-2 ring-rose-500/40',
                  iconWrap: 'bg-rose-500/20 text-rose-300',
                  bar: 'bg-rose-400',
                  Icon: XCircle,
                }
              : item.kind === 'warning'
                ? {
                    card: 'bg-amber-950/95 border-amber-400 text-white ring-2 ring-amber-500/35',
                    iconWrap: 'bg-amber-500/20 text-amber-300',
                    bar: 'bg-amber-400',
                    Icon: AlertTriangle,
                  }
                : {
                    card: 'bg-stone-900/95 border-sky-400 text-white ring-2 ring-sky-500/30',
                    iconWrap: 'bg-sky-500/20 text-sky-300',
                    bar: 'bg-sky-400',
                    Icon: Info,
                  };
        const Icon = theme.Icon;

        return (
          <div
            key={item.id}
            role={item.kind === 'error' ? 'alert' : 'status'}
            onMouseEnter={() => setHoveredId(item.id)}
            onMouseLeave={() => setHoveredId((prev) => (prev === item.id ? null : prev))}
            className={`pointer-events-auto relative overflow-hidden rounded-xl border-2 shadow-2xl backdrop-blur-sm ${theme.card}`}
          >
            <div className="p-3.5 flex items-start gap-3">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${theme.iconWrap}`}>
                <Icon className="w-5 h-5" />
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-xs font-extrabold tracking-wide uppercase opacity-95">
                  {item.title}
                </p>
                <p className="text-xs sm:text-[13px] font-medium text-white/95 leading-snug mt-0.5 break-words">
                  {item.message}
                </p>

                {(item.details || item.kind === 'error') && (
                  <div className="flex items-center gap-3 mt-2 text-[11px]">
                    {item.details && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : item.id)}
                        className="inline-flex items-center gap-1 text-white/80 hover:text-white font-semibold underline-offset-2 hover:underline"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        {isExpanded ? 'Hide details' : 'View details'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopy(item)}
                      className="inline-flex items-center gap-1 text-white/80 hover:text-white font-semibold"
                    >
                      <Copy className="w-3 h-3" />
                      {copiedId === item.id ? 'Copied' : 'Copy error'}
                    </button>
                  </div>
                )}

                {isExpanded && item.details && (
                  <pre className="mt-2 p-2 rounded-lg bg-black/40 border border-white/15 text-[10px] font-mono text-white/85 whitespace-pre-wrap break-all max-h-36 overflow-y-auto">
                    {item.details}
                  </pre>
                )}
              </div>

              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(item.id)}
                className="p-1 rounded-md text-white/70 hover:text-white hover:bg-white/10 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className={`h-1 w-full ${theme.bar} opacity-80`} />
          </div>
        );
      })}
    </div>
  );
}
