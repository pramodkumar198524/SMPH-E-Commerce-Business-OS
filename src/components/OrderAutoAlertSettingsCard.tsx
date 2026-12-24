import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  MessageCircle,
  MessageSquare,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Send,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import type {
  OrderAlertRecipient,
  OrderAutoAlertConfig,
} from '../types/commerce';
import { buildWhatsAppLink } from '../utils/commerceHelpers';
import {
  buildMailtoAlertLink,
  buildSmsAlertLink,
  clearOrderAlertLogs,
  DEFAULT_ORDER_AUTO_ALERT_CONFIG,
  dispatchOrderAlertNotifications,
  formatOrderAlertTextMessage,
  isValidAlertEmail,
  isValidAlertPhone,
  loadOrderAlertLogs,
  MAX_ALERT_RECIPIENTS,
  normalizeOrderAutoAlertConfig,
  type OrderAlertHistoryEntry,
} from '../utils/orderAutoAlert';

interface OrderAutoAlertSettingsCardProps {
  initialConfig?: OrderAutoAlertConfig;
  storeName?: string;
  defaultEmail?: string;
  defaultPhone?: string;
  onSaveConfig: (next: OrderAutoAlertConfig | null) => Promise<void>;
}

const TEMPLATE_PLACEHOLDERS = [
  '{orderNumber}',
  '{customerName}',
  '{customerPhone}',
  '{amount}',
  '{paymentMethod}',
  '{address}',
  '{items}',
  '{statusLabel}',
];

export function OrderAutoAlertSettingsCard({
  initialConfig,
  storeName,
  defaultEmail,
  defaultPhone,
  onSaveConfig,
}: OrderAutoAlertSettingsCardProps) {
  const [draft, setDraft] = useState<OrderAutoAlertConfig>(() =>
    normalizeOrderAutoAlertConfig(initialConfig),
  );
  const [editingSettings, setEditingSettings] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [testResult, setTestResult] = useState<{
    emailDetails: string;
    smsDetails: string;
    messageText: string;
  } | null>(null);
  const [logs, setLogs] = useState<OrderAlertHistoryEntry[]>(() => loadOrderAlertLogs());

  const [rcpId, setRcpId] = useState<string | null>(null);
  const [rcpChannel, setRcpChannel] = useState<'email' | 'sms'>('sms');
  const [rcpLabel, setRcpLabel] = useState('');
  const [rcpValue, setRcpValue] = useState('');

  useEffect(() => {
    setDraft(normalizeOrderAutoAlertConfig(initialConfig));
  }, [initialConfig]);

  const previewText = useMemo(
    () =>
      formatOrderAlertTextMessage(draft.messageTemplate, {
        orderNumber: 'ORD-DEMO-2048',
        customerName: 'Amit Verma',
        customerPhone: '9876543210',
        address: 'Main Market, Sector 12, New Delhi',
        pincode: '110020',
        paymentMethod: 'cod',
        grandTotal: 1499,
        storeName: storeName || 'VyaparBazaar',
        trigger: 'auto_accepted',
        items: [
          {
            productId: 'p1',
            sku: 'SKU-1',
            name: 'Sample Product',
            hsnCode: '0000',
            qty: 2,
            price: 749.5,
            gstRate: 0,
            lineTotal: 1499,
          },
        ],
      }),
    [draft.messageTemplate, storeName],
  );

  const activeEmails = draft.recipients
    .filter((r) => r.enabled && r.channel === 'email')
    .map((r) => r.value);
  const activePhones = draft.recipients
    .filter((r) => r.enabled && r.channel === 'sms')
    .map((r) => r.value);

  const formatSaveErr = (err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err || '');
    if (msg.toLowerCase().includes('permission')) {
      return 'Permission denied. Please sign in with an Admin account.';
    }
    return 'Unable to save settings. Please try again.';
  };

  const persist = async (next: OrderAutoAlertConfig, okMessage: string) => {
    setSaving(true);
    setNotice(null);
    const cleaned = normalizeOrderAutoAlertConfig({
      ...next,
      updatedAtIso: new Date().toISOString(),
    });
    try {
      await onSaveConfig(cleaned);
      setDraft(cleaned);
      setNotice({ kind: 'ok', text: okMessage });
      return true;
    } catch (err) {
      setNotice({ kind: 'err', text: formatSaveErr(err) });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRecipient = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = rcpValue.trim();
    if (rcpChannel === 'email' && !isValidAlertEmail(val)) {
      setNotice({ kind: 'err', text: 'Please enter a valid email address (e.g., owner@store.com).' });
      return;
    }
    if (rcpChannel === 'sms' && !isValidAlertPhone(val)) {
      setNotice({ kind: 'err', text: 'Please enter a valid 10–15 digit mobile number.' });
      return;
    }
    if (!rcpId && draft.recipients.length >= MAX_ALERT_RECIPIENTS) {
      setNotice({ kind: 'err', text: `Maximum ${MAX_ALERT_RECIPIENTS} recipients allowed.` });
      return;
    }

    const nextItem: OrderAlertRecipient = {
      id: rcpId || `rcp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: rcpLabel.trim().slice(0, 60) || undefined,
      channel: rcpChannel,
      value: val,
      enabled: true,
    };

    const nextRecipients = rcpId
      ? draft.recipients.map((r) => (r.id === rcpId ? { ...nextItem, enabled: r.enabled } : r))
      : [...draft.recipients, nextItem];

    const ok = await persist(
      { ...draft, recipients: nextRecipients },
      rcpId ? 'Recipient updated.' : 'New recipient added.',
    );
    if (ok) {
      setRcpId(null);
      setRcpLabel('');
      setRcpValue('');
    }
  };

  const handleToggleRecipient = async (item: OrderAlertRecipient) => {
    const nextRecipients = draft.recipients.map((r) =>
      r.id === item.id ? { ...r, enabled: !r.enabled } : r,
    );
    await persist(
      { ...draft, recipients: nextRecipients },
      !item.enabled ? `"${item.value}" enabled.` : `"${item.value}" disabled.`,
    );
  };

  const handleDeleteRecipient = async (item: OrderAlertRecipient) => {
    const nextRecipients = draft.recipients.filter((r) => r.id !== item.id);
    const ok = await persist(
      { ...draft, recipients: nextRecipients },
      `"${item.value}" deleted.`,
    );
    if (ok) {
      setConfirmDeleteId(null);
      if (rcpId === item.id) {
        setRcpId(null);
        setRcpLabel('');
        setRcpValue('');
      }
    }
  };

  const handleResetAll = async () => {
    setSaving(true);
    setNotice(null);
    try {
      await onSaveConfig(null);
      setDraft(normalizeOrderAutoAlertConfig(DEFAULT_ORDER_AUTO_ALERT_CONFIG));
      setConfirmReset(false);
      setEditingSettings(false);
      setNotice({ kind: 'ok', text: 'Custom auto-accept and alert settings reset to defaults.' });
    } catch (err) {
      setNotice({ kind: 'err', text: formatSaveErr(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    setSendingTest(true);
    setNotice(null);
    setTestResult(null);
    try {
      const res = await dispatchOrderAlertNotifications({
        config: draft,
        order: {
          orderNumber: 'ORD-TEST-999',
          customerName: 'Test Customer',
          customerPhone: '9876543210',
          address: 'Main Market Road, New Delhi',
          pincode: '110020',
          paymentMethod: 'cod',
          grandTotal: 999,
          storeName: storeName || 'VyaparBazaar',
          trigger: 'test',
        },
      });
      setTestResult({
        emailDetails: res.email.details,
        smsDetails: res.sms.details,
        messageText: res.messageText,
      });
      setLogs(loadOrderAlertLogs());
    } finally {
      setSendingTest(false);
    }
  };

  const handleQuickAddDefaults = async () => {
    const additions: OrderAlertRecipient[] = [];
    if (defaultEmail && isValidAlertEmail(defaultEmail)) {
      additions.push({
        id: `rcp_email_${Date.now()}`,
        label: 'Owner Email',
        channel: 'email',
        value: defaultEmail.trim(),
        enabled: true,
      });
    }
    if (defaultPhone && isValidAlertPhone(defaultPhone)) {
      additions.push({
        id: `rcp_sms_${Date.now() + 1}`,
        label: 'Owner Mobile',
        channel: 'sms',
        value: defaultPhone.trim(),
        enabled: true,
      });
    }
    if (additions.length === 0) {
      setNotice({ kind: 'err', text: 'No default email or mobile found. Please add manually.' });
      return;
    }
    await persist(
      { ...draft, recipients: [...draft.recipients, ...additions] },
      'Registered email and mobile number added.',
    );
  };

  return (
    <div
      id="order-auto-alert-settings-card"
      className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/50 via-white to-emerald-50/40 p-4 space-y-4 text-xs"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200/80 pb-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Clock className="w-4 h-4 text-indigo-800 shrink-0" />
            <h3 className="text-sm font-bold text-stone-900">
              Auto-Accept Timer + Registered Email &amp; SMS Alerts
            </h3>
            <span
              className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                draft.autoAcceptEnabled
                  ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                  : 'border-stone-300 bg-stone-100 text-stone-600'
              }`}
            >
              {draft.autoAcceptEnabled
                ? `Auto-Accept ON (${draft.autoAcceptSeconds}s)`
                : 'Auto-Accept OFF'}
            </span>
          </div>
          <p className="text-[11px] text-stone-600">
            If an incoming order alert is neither accepted nor rejected before the countdown ends, the order is automatically accepted and text alerts are dispatched to registered emails and mobile numbers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void persist(
                { ...draft, autoAcceptEnabled: !draft.autoAcceptEnabled },
                !draft.autoAcceptEnabled
                  ? 'Auto-accept on timeout enabled.'
                  : 'Auto-accept disabled.',
              )
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
              draft.autoAcceptEnabled
                ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                : 'border-emerald-300 bg-emerald-700 text-white hover:bg-emerald-800'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            {draft.autoAcceptEnabled ? 'Turn Off' : 'Turn On'}
          </button>

          <button
            type="button"
            onClick={() => setEditingSettings((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
          >
            <Pencil className="w-3.5 h-3.5" />
            {editingSettings ? 'Close Editor' : 'Edit Timer / Template'}
          </button>

          {confirmReset ? (
            <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1">
              <span className="text-[11px] font-semibold text-rose-800">Reset all?</span>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleResetAll()}
                className="rounded bg-rose-700 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-800"
              >
                Yes
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmReset(false)}
                className="rounded border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700"
              >
                No
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Inline notice */}
      {notice && (
        <div
          className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
            notice.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span className="flex items-start gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            {notice.text}
          </span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Close">
            <X className="w-3.5 h-3.5 text-stone-500" />
          </button>
        </div>
      )}

      {/* Channel quick toggles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        <button
          type="button"
          disabled={saving}
          onClick={() =>
            void persist(
              { ...draft, emailAlertsEnabled: !draft.emailAlertsEnabled },
              !draft.emailAlertsEnabled ? 'Email alerts enabled.' : 'Email alerts disabled.',
            )
          }
          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 font-semibold transition-colors ${
            draft.emailAlertsEnabled
              ? 'border-sky-300 bg-sky-50 text-sky-950'
              : 'border-stone-200 bg-stone-50 text-stone-600'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5" />
            Email Alerts
          </span>
          <span className="text-[10px] font-bold">
            {draft.emailAlertsEnabled ? `ON (${activeEmails.length})` : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() =>
            void persist(
              { ...draft, smsAlertsEnabled: !draft.smsAlertsEnabled },
              !draft.smsAlertsEnabled ? 'Mobile SMS alerts enabled.' : 'Mobile SMS alerts disabled.',
            )
          }
          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 font-semibold transition-colors ${
            draft.smsAlertsEnabled
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : 'border-stone-200 bg-stone-50 text-stone-600'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5" />
            SMS Alerts
          </span>
          <span className="text-[10px] font-bold">
            {draft.smsAlertsEnabled ? `ON (${activePhones.length})` : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() =>
            void persist(
              { ...draft, sendOnNewOrder: !draft.sendOnNewOrder },
              !draft.sendOnNewOrder ? 'New order alert enabled.' : 'New order alert disabled.',
            )
          }
          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 font-semibold transition-colors ${
            draft.sendOnNewOrder
              ? 'border-indigo-300 bg-indigo-50 text-indigo-950'
              : 'border-stone-200 bg-stone-50 text-stone-600'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <BellRing className="w-3.5 h-3.5" />
            On New Order
          </span>
          <span className="text-[10px] font-bold">{draft.sendOnNewOrder ? 'ON' : 'OFF'}</span>
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() =>
            void persist(
              { ...draft, sendOnAutoAccept: !draft.sendOnAutoAccept },
              !draft.sendOnAutoAccept ? 'Auto-accept alert enabled.' : 'Auto-accept alert disabled.',
            )
          }
          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 font-semibold transition-colors ${
            draft.sendOnAutoAccept
              ? 'border-amber-300 bg-amber-50 text-amber-950'
              : 'border-stone-200 bg-stone-50 text-stone-600'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            On Auto-Accept
          </span>
          <span className="text-[10px] font-bold">{draft.sendOnAutoAccept ? 'ON' : 'OFF'}</span>
        </button>
      </div>

      {/* Edit Timer & Message Template */}
      {editingSettings && (
        <div className="rounded-xl border border-indigo-200 bg-white p-3.5 space-y-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-semibold text-stone-800">
                Auto-Accept Countdown (seconds)
              </label>
              <span className="font-mono font-bold text-indigo-900">{draft.autoAcceptSeconds}s</span>
            </div>
            <input
              type="range"
              min={10}
              max={180}
              step={5}
              value={Math.min(180, Math.max(10, draft.autoAcceptSeconds))}
              onChange={(e) => setDraft({ ...draft, autoAcceptSeconds: Number(e.target.value) })}
              className="w-full accent-indigo-700"
            />
            <div className="flex flex-wrap gap-1.5">
              {[15, 30, 45, 60, 90, 120].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setDraft({ ...draft, autoAcceptSeconds: sec })}
                  className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                    draft.autoAcceptSeconds === sec
                      ? 'bg-indigo-800 text-white border-indigo-800'
                      : 'bg-stone-50 text-stone-700 border-stone-300'
                  }`}
                >
                  {sec === 60 ? '60s (1 min)' : `${sec}s`}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-semibold text-stone-800">
              Order Message Template (Email &amp; SMS)
            </label>
            <textarea
              rows={4}
              maxLength={600}
              value={draft.messageTemplate}
              onChange={(e) => setDraft({ ...draft, messageTemplate: e.target.value })}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs font-mono"
            />
            <div className="flex flex-wrap gap-1">
              {TEMPLATE_PLACEHOLDERS.map((ph) => (
                <button
                  key={ph}
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      messageTemplate: `${d.messageTemplate} ${ph}`.slice(0, 600),
                    }))
                  }
                  className="rounded border border-stone-200 bg-stone-50 px-1.5 py-0.5 text-[10px] font-mono text-stone-700 hover:bg-indigo-50"
                >
                  +{ph}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setDraft(normalizeOrderAutoAlertConfig(initialConfig));
                setEditingSettings(false);
              }}
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-semibold text-stone-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                const ok = await persist(draft, 'Timer and message template saved.');
                if (ok) setEditingSettings(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-800 px-4 py-1.5 font-semibold text-white hover:bg-indigo-900 disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              Save Settings
            </button>
          </div>
        </div>
      )}

      {/* Registered Emails & Mobile Numbers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 space-y-3">
          <form
            onSubmit={handleSaveRecipient}
            className="rounded-xl border border-stone-200 bg-white p-3 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-stone-900">
                {rcpId ? 'Edit Email / Mobile' : 'Add Registered Email or Mobile'}
              </h4>
              {draft.recipients.length === 0 && (defaultEmail || defaultPhone) && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleQuickAddDefaults()}
                  className="text-[11px] font-semibold text-indigo-800 underline hover:text-indigo-950"
                >
                  + Add default email &amp; phone
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <select
                value={rcpChannel}
                onChange={(e) => setRcpChannel(e.target.value === 'email' ? 'email' : 'sms')}
                className="sm:col-span-3 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="sms">Mobile (SMS)</option>
                <option value="email">Email</option>
              </select>
              <input
                value={rcpLabel}
                onChange={(e) => setRcpLabel(e.target.value)}
                placeholder="Label (e.g., Owner / Manager)"
                className="sm:col-span-3 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
              />
              <input
                required
                type={rcpChannel === 'email' ? 'email' : 'tel'}
                value={rcpValue}
                onChange={(e) => setRcpValue(e.target.value)}
                placeholder={rcpChannel === 'email' ? 'owner@store.com' : '+91 98765 43210'}
                className="sm:col-span-4 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                disabled={saving}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {rcpId ? 'Update' : 'Add'}
              </button>
            </div>
            {rcpId && (
              <button
                type="button"
                onClick={() => {
                  setRcpId(null);
                  setRcpLabel('');
                  setRcpValue('');
                }}
                className="text-[11px] text-stone-600 underline"
              >
                Cancel edit
              </button>
            )}
          </form>

          {draft.recipients.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50 p-4 text-center text-[11px] text-stone-600">
              No registered email or mobile recipients yet. Add one above.
            </div>
          ) : (
            <div className="space-y-2">
              {draft.recipients.map((item) => {
                const isDel = confirmDeleteId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                      item.enabled ? 'border-stone-200 bg-white' : 'border-stone-200 bg-stone-50 opacity-75'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          item.channel === 'email'
                            ? 'bg-sky-100 text-sky-900'
                            : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {item.channel === 'email' ? (
                          <Mail className="w-3 h-3" />
                        ) : (
                          <Smartphone className="w-3 h-3" />
                        )}
                        {item.channel === 'email' ? 'EMAIL' : 'SMS'}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-900 truncate">{item.value}</p>
                        {item.label && <p className="text-[10px] text-stone-500">{item.label}</p>}
                      </div>
                    </div>

                    {isDel ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-rose-800">Delete?</span>
                        <button
                          type="button"
                          onClick={() => void handleDeleteRecipient(item)}
                          className="rounded bg-rose-700 px-2 py-0.5 text-[10px] font-semibold text-white"
                        >
                          Yes
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded border border-stone-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-stone-700"
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleToggleRecipient(item)}
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                            item.enabled
                              ? 'border-amber-200 bg-amber-50 text-amber-900'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          }`}
                        >
                          {item.enabled ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRcpId(item.id);
                            setRcpChannel(item.channel);
                            setRcpLabel(item.label || '');
                            setRcpValue(item.value);
                          }}
                          className="rounded-md border border-stone-200 bg-white p-1 text-stone-600 hover:text-stone-900"
                          title="Edit"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="rounded-md border border-rose-200 bg-rose-50 p-1 text-rose-700 hover:bg-rose-100"
                          title="Delete"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Preview + Test Send + 1-click Fallback */}
        <div className="lg:col-span-5 rounded-xl border border-stone-200 bg-white p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-stone-900 flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-indigo-700" />
              Message Preview
            </h4>
            <button
              type="button"
              disabled={sendingTest}
              onClick={() => void handleSendTest()}
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-800 disabled:opacity-50"
            >
              {sendingTest ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
              Send Test
            </button>
          </div>

          <pre className="whitespace-pre-wrap rounded-lg border border-stone-200 bg-stone-50 p-2.5 text-[11px] text-stone-800 font-sans leading-relaxed">
            {previewText}
          </pre>

          <div className="flex flex-wrap gap-1.5">
            {activeEmails.length > 0 && (
              <a
                href={buildMailtoAlertLink(
                  activeEmails,
                  `Order Alert: ${storeName || 'Store'}`,
                  previewText,
                )}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-900 hover:bg-sky-100"
              >
                <Mail className="w-3 h-3" />
                1-Click Email
              </a>
            )}
            {activePhones[0] && (
              <>
                <a
                  href={buildSmsAlertLink(activePhones[0], previewText)}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-stone-50 px-2.5 py-1 text-[11px] font-semibold text-stone-800 hover:bg-stone-100"
                >
                  <Smartphone className="w-3 h-3" />
                  1-Click SMS
                </a>
                <a
                  href={buildWhatsAppLink(activePhones[0], previewText)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                >
                  <MessageCircle className="w-3 h-3" />
                  WhatsApp
                </a>
              </>
            )}
          </div>

          {testResult && (
            <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-2.5 text-[11px] space-y-1 text-stone-800">
              <p>
                <strong>Email Status:</strong> {testResult.emailDetails}
              </p>
              <p>
                <strong>SMS Status:</strong> {testResult.smsDetails}
              </p>
            </div>
          )}

          {logs.length > 0 && (
            <div className="border-t border-stone-100 pt-2 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-stone-600">Recent Alerts ({logs.length})</span>
                <button
                  type="button"
                  onClick={() => {
                    clearOrderAlertLogs();
                    setLogs([]);
                  }}
                  className="text-[10px] text-rose-700 hover:underline"
                >
                  Clear
                </button>
              </div>
              <div className="max-h-28 overflow-y-auto space-y-1">
                {logs.slice(0, 5).map((log) => (
                  <div
                    key={log.id}
                    className="rounded border border-stone-200 bg-stone-50 px-2 py-1 text-[10px] flex items-center justify-between gap-2"
                  >
                    <span className="font-semibold text-stone-800 truncate">
                      {log.orderNumber} ({log.trigger})
                    </span>
                    <span className="text-stone-500 shrink-0">
                      E:{log.emailStatus} · S:{log.smsStatus}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
