import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Mail,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  clearOrderAlertLogs,
  loadOrderAlertLogs,
  type OrderAlertHistoryEntry,
} from '../utils/orderAutoAlert';
import { authFetch } from '../utils/authFetch';
import {
  clearPersistentAlertLogs,
  fetchPersistentAlertLogs,
  syncServerEventsToFirestore,
  type PersistentAlertLog,
} from '../utils/alertLogsStore';

interface ProvidersStatus {
  email: { configured: boolean; provider: string };
  sms: { configured: boolean; provider: string };
  whatsapp: { configured: boolean; provider: string; templateName: string };
}

interface GatewaysStatus {
  razorpay: { configured: boolean; webhookConfigured: boolean };
  cashfree: { configured: boolean; webhookConfigured: boolean; env: string };
}

interface ServerEvent {
  id: string;
  channel: 'email' | 'sms' | 'whatsapp' | 'webhook_razorpay' | 'webhook_cashfree';
  status: 'sent' | 'verified' | 'unconfigured' | 'failed';
  reference: string;
  summary: string;
  atIso: string;
}

type LogFilter = 'all' | 'email' | 'sms' | 'whatsapp' | 'webhooks';

export function UnifiedAlertsLogTab() {
  const [providers, setProviders] = useState<ProvidersStatus | null>(null);
  const [gateways, setGateways] = useState<GatewaysStatus | null>(null);
  const [serverEvents, setServerEvents] = useState<ServerEvent[]>([]);
  const [cloudLogs, setCloudLogs] = useState<PersistentAlertLog[]>([]);
  const [syncedCount, setSyncedCount] = useState(0);
  const [localLogs, setLocalLogs] = useState<OrderAlertHistoryEntry[]>(() => loadOrderAlertLogs());
  const [filter, setFilter] = useState<LogFilter>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  const refreshAll = async () => {
    setLoading(true);
    setLocalLogs(loadOrderAlertLogs());
    try {
      const [statusRes, eventsRes, storedLogs] = await Promise.all([
        fetch('/api/alerts/status', { cache: 'no-store' }),
        authFetch('/api/alerts/events', { cache: 'no-store' }),
        fetchPersistentAlertLogs(120),
      ]);
      if (statusRes.ok) {
        const s = (await statusRes.json()) as {
          providers?: ProvidersStatus;
          gateways?: GatewaysStatus;
        };
        if (s.providers) setProviders(s.providers);
        if (s.gateways) setGateways(s.gateways);
      }
      let fetchedServerEvents: ServerEvent[] = [];
      if (eventsRes.ok) {
        const e = (await eventsRes.json()) as { events?: ServerEvent[] };
        if (Array.isArray(e.events)) {
          fetchedServerEvents = e.events;
          setServerEvents(e.events);
        }
      }
      const existingIds = new Set(storedLogs.map((l) => l.id));
      const newlySynced = await syncServerEventsToFirestore(fetchedServerEvents, existingIds);
      if (newlySynced > 0) {
        setSyncedCount((c) => c + newlySynced);
        setCloudLogs(await fetchPersistentAlertLogs(120));
      } else {
        setCloudLogs(storedLogs);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refreshAll();
  }, []);

  const combinedRows = useMemo(() => {
    const rows: {
      id: string;
      channel: 'email' | 'sms' | 'whatsapp' | 'webhooks';
      label: string;
      reference: string;
      status: string;
      ok: boolean;
      summary: string;
      atIso: string;
      source: 'firestore' | 'server' | 'browser';
    }[] = [];

    const seenServerIds = new Set<string>();
    for (const log of cloudLogs) {
      if (log.id.startsWith('srv_')) {
        seenServerIds.add(log.id.slice(4));
      }
      const ch =
        log.channel === 'webhook_razorpay' || log.channel === 'webhook_cashfree'
          ? 'webhooks'
          : log.channel;
      rows.push({
        id: log.id,
        channel: ch,
        label:
          log.channel === 'webhook_razorpay'
            ? 'Razorpay Webhook'
            : log.channel === 'webhook_cashfree'
              ? 'Cashfree Webhook'
              : log.channel.toUpperCase(),
        reference: log.reference,
        status: log.status,
        ok: /sent|verified/i.test(log.status),
        summary: log.summary,
        atIso: log.atIso,
        source: 'firestore',
      });
    }

    for (const ev of serverEvents) {
      if (seenServerIds.has(ev.id)) continue;
      const ch =
        ev.channel === 'webhook_razorpay' || ev.channel === 'webhook_cashfree'
          ? 'webhooks'
          : ev.channel;
      rows.push({
        id: ev.id,
        channel: ch,
        label:
          ev.channel === 'webhook_razorpay'
            ? 'Razorpay Webhook'
            : ev.channel === 'webhook_cashfree'
              ? 'Cashfree Webhook'
              : ev.channel.toUpperCase(),
        reference: ev.reference,
        status: ev.status,
        ok: ev.status === 'sent' || ev.status === 'verified',
        summary: ev.summary,
        atIso: ev.atIso,
        source: 'server',
      });
    }

    for (const log of localLogs) {
      const isWa = log.smsStatus.startsWith('WA ');
      if (isWa) {
        rows.push({
          id: `${log.id}_wa`,
          channel: 'whatsapp',
          label: 'WhatsApp',
          reference: log.orderNumber,
          status: log.smsStatus,
          ok: /Sent/i.test(log.smsStatus),
          summary: log.messageText,
          atIso: log.atIso,
          source: 'browser',
        });
      } else {
        rows.push({
          id: `${log.id}_em`,
          channel: 'email',
          label: 'Email',
          reference: log.orderNumber,
          status: log.emailStatus,
          ok: /Sent/i.test(log.emailStatus),
          summary: log.messageText,
          atIso: log.atIso,
          source: 'browser',
        });
        rows.push({
          id: `${log.id}_sms`,
          channel: 'sms',
          label: 'SMS',
          reference: log.orderNumber,
          status: log.smsStatus,
          ok: /Sent/i.test(log.smsStatus),
          summary: log.messageText,
          atIso: log.atIso,
          source: 'browser',
        });
      }
    }

    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => (filter === 'all' ? true : r.channel === filter))
      .filter(
        (r) =>
          !q ||
          r.reference.toLowerCase().includes(q) ||
          r.summary.toLowerCase().includes(q) ||
          r.status.toLowerCase().includes(q),
      )
      .sort((a, b) => new Date(b.atIso).getTime() - new Date(a.atIso).getTime());
  }, [cloudLogs, serverEvents, localLogs, filter, search]);

  const handleClear = async () => {
    clearOrderAlertLogs();
    setLocalLogs([]);
    setServerEvents([]);
    setCloudLogs([]);
    await Promise.allSettled([
      clearPersistentAlertLogs(),
      authFetch('/api/alerts/events', { method: 'DELETE' }),
    ]);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-emerald-900 text-white flex items-center justify-center shrink-0">
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-stone-900">
              Unified Alerts &amp; Messaging Log
            </h2>
            <p className="text-xs text-stone-500">
              Monitor Email, SMS, WhatsApp Cloud API, and payment webhook readiness and dispatch history.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshAll()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-stone-800 hover:bg-stone-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleClear()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-white text-xs font-semibold text-rose-700 hover:bg-rose-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Logs
          </button>
        </div>
      </div>

      {/* Provider Readiness Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="bg-white border border-stone-200 rounded-xl p-3.5 space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-stone-800 inline-flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-stone-600" />
              Email Alerts
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                providers?.email.configured
                  ? 'bg-emerald-100 text-emerald-900'
                  : 'bg-amber-100 text-amber-900'
              }`}
            >
              {providers?.email.configured ? 'Connected' : 'Not Set'}
            </span>
          </div>
          <p className="text-[11px] text-stone-500">
            Provider: {providers?.email.provider || '—'}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-3.5 space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-stone-800 inline-flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-stone-600" />
              SMS Alerts
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                providers?.sms.configured
                  ? 'bg-emerald-100 text-emerald-900'
                  : 'bg-amber-100 text-amber-900'
              }`}
            >
              {providers?.sms.configured ? 'Connected' : 'Not Set'}
            </span>
          </div>
          <p className="text-[11px] text-stone-500">
            Provider: {providers?.sms.provider || '—'}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-3.5 space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-stone-800 inline-flex items-center gap-1.5">
              <MessageCircle className="w-4 h-4 text-emerald-700" />
              WhatsApp Cloud API
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                providers?.whatsapp.configured
                  ? 'bg-emerald-100 text-emerald-900'
                  : 'bg-amber-100 text-amber-900'
              }`}
            >
              {providers?.whatsapp.configured ? 'Connected' : 'Not Set'}
            </span>
          </div>
          <p className="text-[11px] text-stone-500 truncate">
            Template: {providers?.whatsapp.templateName || 'order_out_for_delivery'}
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-3.5 space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-stone-800 inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-800" />
              Payment Webhooks
            </span>
            <span
              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                gateways?.razorpay.webhookConfigured || gateways?.cashfree.webhookConfigured
                  ? 'bg-emerald-100 text-emerald-900'
                  : 'bg-amber-100 text-amber-900'
              }`}
            >
              {gateways?.razorpay.webhookConfigured || gateways?.cashfree.webhookConfigured
                ? 'Active'
                : 'Not Set'}
            </span>
          </div>
          <p className="text-[11px] text-stone-500">
            RZP: {gateways?.razorpay.webhookConfigured ? 'On' : 'Off'} · CF:{' '}
            {gateways?.cashfree.webhookConfigured ? 'On' : 'Off'}
          </p>
        </div>
      </div>

      {/* Filters & Log Feed */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-stone-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {(
              [
                ['all', 'All'],
                ['email', 'Email'],
                ['sms', 'SMS'],
                ['whatsapp', 'WhatsApp'],
                ['webhooks', 'Webhooks'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-2.5 py-1 rounded-md font-semibold border ${
                  filter === id
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order # or status..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-stone-200 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>
        </div>

        {combinedRows.length === 0 ? (
          <div className="p-8 text-center text-xs text-stone-500">
            No alert or webhook events recorded yet. Events appear automatically when orders are placed, dispatched, or webhooks fire.
          </div>
        ) : (
          <div className="divide-y divide-stone-100 max-h-[520px] overflow-y-auto">
            {combinedRows.slice(0, 120).map((row) => (
              <div
                key={row.id}
                className="px-4 py-3 flex flex-wrap items-start justify-between gap-2 text-xs hover:bg-stone-50/70"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold px-2 py-0.5 rounded bg-stone-100 text-stone-800 text-[10px]">
                      {row.label}
                    </span>
                    <span className="font-mono font-bold text-stone-900">{row.reference}</span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                        row.ok
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {row.ok && <CheckCircle2 className="w-3 h-3" />}
                      {row.status}
                    </span>
                    <span className="text-[10px] text-stone-400 uppercase">{row.source}</span>
                  </div>
                  <p className="text-[11px] text-stone-600 line-clamp-2">{row.summary}</p>
                </div>
                <span className="text-[10px] text-stone-500 tabular-nums whitespace-nowrap">
                  {new Date(row.atIso).toLocaleString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="text-[11px] text-stone-500">
        Alert and webhook events automatically sync to Firestore so history persists across restarts
        {syncedCount > 0 ? ` (${syncedCount} new server event${syncedCount === 1 ? '' : 's'} synced this session)` : ''}.
        Configure provider keys in Environment Secrets (never in client code).
      </p>
    </div>
  );
}
