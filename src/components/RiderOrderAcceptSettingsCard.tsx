import React, { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  Pencil,
  Power,
  RotateCcw,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  DeliveryBoy,
  Order,
  RiderOrderAcceptPopupConfig,
} from '../types/commerce';
import type { OrderSoundConfig } from '../utils/orderSoundConfig';
import {
  buildSamplePreviewOrder,
  DEFAULT_RIDER_ACCEPT_POPUP_CONFIG,
  getActiveRiders,
  getAvailableRiderTones,
  normalizeRiderAcceptPopupConfig,
  startRiderPopupRingtone,
  stopRiderPopupRingtone,
} from '../utils/riderAcceptPopup';
import { RiderOrderAcceptPopup } from './RiderOrderAcceptPopup';

interface RiderOrderAcceptSettingsCardProps {
  initialConfig?: RiderOrderAcceptPopupConfig;
  orderSoundConfig?: OrderSoundConfig;
  deliveryBoys: DeliveryBoy[];
  storeName?: string;
  storeHubAddress?: string;
  sampleOrder?: Order | null;
  onSaveConfig: (next: RiderOrderAcceptPopupConfig | null) => Promise<void>;
  onTriggerTestBroadcast?: () => void;
}

export function RiderOrderAcceptSettingsCard({
  initialConfig,
  orderSoundConfig,
  deliveryBoys,
  storeName,
  storeHubAddress,
  sampleOrder,
  onSaveConfig,
  onTriggerTestBroadcast,
}: RiderOrderAcceptSettingsCardProps) {
  const [draft, setDraft] = useState<RiderOrderAcceptPopupConfig>(() =>
    normalizeRiderAcceptPopupConfig(initialConfig),
  );
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [livePreviewModalOpen, setLivePreviewModalOpen] = useState(false);
  const [testingRingtone, setTestingRingtone] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setDraft(normalizeRiderAcceptPopupConfig(initialConfig));
  }, [initialConfig]);

  useEffect(() => {
    return () => {
      stopRiderPopupRingtone();
    };
  }, []);

  const activeRiders = useMemo(() => getActiveRiders(deliveryBoys), [deliveryBoys]);
  const availableTones = useMemo(
    () => getAvailableRiderTones(orderSoundConfig),
    [orderSoundConfig],
  );
  const previewOrder = useMemo(
    () => sampleOrder || buildSamplePreviewOrder(storeName, storeHubAddress),
    [sampleOrder, storeName, storeHubAddress],
  );

  const hasSavedCustomConfig = Boolean(initialConfig);

  const formatSaveErr = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err || '');
    if (msg.toLowerCase().includes('permission')) {
      return 'Permission denied. Please sign in with an Admin account.';
    }
    return 'Unable to save settings. Please try again.';
  };

  const handleToggleMaster = async () => {
    setSaving(true);
    setNotice(null);
    const next: RiderOrderAcceptPopupConfig = {
      ...draft,
      enabled: !draft.enabled,
      updatedAtIso: new Date().toISOString(),
    };
    try {
      setDraft(next);
      await onSaveConfig(next);
      setNotice({
        kind: 'ok',
        text: next.enabled
          ? 'Rider order accept popup enabled.'
          : 'Rider order accept popup disabled.',
      });
    } catch (err) {
      setDraft(normalizeRiderAcceptPopupConfig(initialConfig));
      setNotice({ kind: 'err', text: formatSaveErr(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    setNotice(null);
    const normalized = normalizeRiderAcceptPopupConfig({
      ...draft,
      updatedAtIso: new Date().toISOString(),
    });
    try {
      await onSaveConfig(normalized);
      setDraft(normalized);
      setIsEditing(false);
      setNotice({
        kind: 'ok',
        text: 'Popup and ringtone settings saved. All active riders will use this configuration.',
      });
    } catch (err) {
      setNotice({ kind: 'err', text: formatSaveErr(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteReset = async () => {
    setSaving(true);
    setNotice(null);
    stopRiderPopupRingtone();
    setTestingRingtone(false);
    try {
      await onSaveConfig(null);
      setDraft(normalizeRiderAcceptPopupConfig(DEFAULT_RIDER_ACCEPT_POPUP_CONFIG));
      setConfirmDelete(false);
      setIsEditing(false);
      setNotice({
        kind: 'ok',
        text: 'Custom popup settings deleted and reset to default (1 min + ringtone).',
      });
    } catch (err) {
      setNotice({ kind: 'err', text: formatSaveErr(err) });
    } finally {
      setSaving(false);
    }
  };

  const handleTestRingtone = () => {
    if (testingRingtone) {
      stopRiderPopupRingtone();
      setTestingRingtone(false);
      return;
    }
    setTestingRingtone(true);
    startRiderPopupRingtone({ ...draft, ringtoneEnabled: true }, orderSoundConfig, 5);
    window.setTimeout(() => {
      setTestingRingtone(false);
    }, 5200);
  };

  return (
    <div
      id="rider-order-accept-settings-card"
      className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/60 via-white to-sky-50/40 p-4 space-y-4 text-xs"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200/80 pb-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <BellRing className="w-4 h-4 text-emerald-800 shrink-0" />
            <h3 className="text-sm font-bold text-stone-900">
              Rider Order Accept Popup (Ringtone + Countdown Timer)
            </h3>
            <span
              className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                draft.enabled
                  ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                  : 'border-stone-300 bg-stone-100 text-stone-600'
              }`}
            >
              {draft.enabled ? 'ON' : 'OFF'}
            </span>
          </div>
          <p className="text-[11px] text-stone-600 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-sky-700" />
              Active riders: <strong className="text-stone-900">{activeRiders.length}</strong>
            </span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-700" />
              Timer: <strong className="text-stone-900">{draft.timerSeconds}s</strong>
            </span>
            <span>·</span>
            <span>
              Ringtone: <strong className="text-stone-900">{draft.ringtoneEnabled ? 'On' : 'Off'}</strong>
            </span>
          </p>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleToggleMaster()}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
              draft.enabled
                ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                : 'border-emerald-300 bg-emerald-700 text-white hover:bg-emerald-800'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            {draft.enabled ? 'Turn Off' : 'Turn On'}
          </button>

          <button
            type="button"
            onClick={() => setLivePreviewModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-800"
          >
            <Eye className="w-3.5 h-3.5" />
            Live Preview
          </button>

          <button
            type="button"
            onClick={() => setIsEditing((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
          >
            <Pencil className="w-3.5 h-3.5" />
            {isEditing ? 'Close Editor' : 'Edit'}
          </button>

          {confirmDelete ? (
            <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1">
              <span className="text-[11px] font-semibold text-rose-800">Reset?</span>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDeleteReset()}
                className="rounded bg-rose-700 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-800"
              >
                {saving ? '...' : 'Yes'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmDelete(false)}
                className="rounded border border-stone-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-stone-700"
              >
                No
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => setConfirmDelete(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
              title={hasSavedCustomConfig ? 'Delete custom settings' : 'Reset to defaults'}
            >
              {hasSavedCustomConfig ? (
                <Trash2 className="w-3.5 h-3.5" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5" />
              )}
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Inline Status Notice */}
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
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-stone-500 hover:text-stone-900"
            aria-label="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Side-by-side Editor & Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className={`${isEditing ? 'xl:col-span-7' : 'xl:col-span-6'} space-y-3`}>
          {isEditing ? (
            <form
              onSubmit={handleSave}
              className="rounded-xl border border-stone-200 bg-white p-3.5 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    Popup Title
                  </label>
                  <input
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    maxLength={80}
                    className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    Subtitle
                  </label>
                  <input
                    value={draft.subtitle}
                    onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                    maxLength={160}
                    className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    Accept Button Label
                  </label>
                  <input
                    value={draft.acceptButtonLabel}
                    onChange={(e) => setDraft({ ...draft, acceptButtonLabel: e.target.value })}
                    maxLength={48}
                    className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    Reject Button Label
                  </label>
                  <input
                    value={draft.rejectButtonLabel}
                    onChange={(e) => setDraft({ ...draft, rejectButtonLabel: e.target.value })}
                    maxLength={48}
                    className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              {/* Timer */}
              <div className="rounded-lg border border-stone-200 bg-stone-50 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-[11px] font-semibold text-stone-800 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-700" />
                    Auto-Close Timer (seconds)
                  </label>
                  <span className="font-mono font-bold text-emerald-900">
                    {draft.timerSeconds}s ({Math.floor(draft.timerSeconds / 60)}:
                    {String(draft.timerSeconds % 60).padStart(2, '0')})
                  </span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={180}
                  step={5}
                  value={Math.min(180, Math.max(15, draft.timerSeconds))}
                  onChange={(e) => setDraft({ ...draft, timerSeconds: Number(e.target.value) })}
                  className="w-full accent-emerald-700"
                />
                <div className="flex flex-wrap gap-1.5">
                  {[30, 60, 90, 120].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setDraft({ ...draft, timerSeconds: sec })}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                        draft.timerSeconds === sec
                          ? 'bg-emerald-800 text-white border-emerald-800'
                          : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-100'
                      }`}
                    >
                      {sec === 60 ? '60s (1 min)' : `${sec}s`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ringtone controls */}
              <div className="rounded-lg border border-stone-200 bg-stone-50 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 font-semibold text-stone-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.ringtoneEnabled}
                      onChange={(e) => setDraft({ ...draft, ringtoneEnabled: e.target.checked })}
                      className="rounded border-stone-300 text-emerald-700"
                    />
                    Play ringtone with popup
                  </label>
                  <button
                    type="button"
                    onClick={handleTestRingtone}
                    className="inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-sky-900 hover:bg-sky-50"
                  >
                    {testingRingtone ? (
                      <VolumeX className="w-3.5 h-3.5 text-rose-700" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-sky-700" />
                    )}
                    {testingRingtone ? 'Stop' : 'Test Ringtone'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 mb-1">
                      Ringtone
                    </label>
                    <select
                      value={draft.ringtoneToneId}
                      onChange={(e) => setDraft({ ...draft, ringtoneToneId: e.target.value })}
                      className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs"
                    >
                      {availableTones.map((tone) => (
                        <option key={tone.id} value={tone.id}>
                          {tone.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-medium text-stone-600 mb-1">
                      <span>Volume</span>
                      <span className="font-mono font-bold text-stone-800">
                        {Math.round(draft.ringtoneVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={draft.ringtoneVolume}
                      onChange={(e) =>
                        setDraft({ ...draft, ringtoneVolume: Number(e.target.value) })
                      }
                      className="w-full accent-emerald-700 mt-1.5"
                    />
                  </div>
                </div>
              </div>

              {/* Visibility toggles */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                {(
                  [
                    ['autoBroadcastNewOrders', 'Auto-broadcast new orders'],
                    ['showPickupLocation', 'Pickup location'],
                    ['showDropLocation', 'Drop zone'],
                    ['showAmountAndCod', 'Amount & COD'],
                    ['showItemsSummary', 'Items summary'],
                    ['showCustomerPhone', 'Phone (after accept)'],
                    ['showDistance', 'Distance (km)'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50/70 px-2.5 py-1.5 cursor-pointer font-medium text-stone-800"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(draft[key])}
                      onChange={(e) => setDraft({ ...draft, [key]: e.target.checked })}
                      className="rounded border-stone-300 text-emerald-700"
                    />
                    <span className="leading-tight">{label}</span>
                  </label>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => {
                    setDraft(normalizeRiderAcceptPopupConfig(initialConfig));
                    setIsEditing(false);
                  }}
                  className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  Save Settings
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-3">
              <div className="space-y-1">
                <p className="text-xs font-bold text-stone-900">Current Popup Summary</p>
                <p className="text-[11px] text-stone-600 leading-relaxed">
                  New unassigned orders broadcast to <strong>all {activeRiders.length || ''} active riders</strong> with a ringtone alert.
                  Customer phone numbers and exact street addresses stay hidden until a rider clicks <strong>{draft.acceptButtonLabel}</strong>.
                  The popup auto-closes after <strong>{draft.timerSeconds}s</strong> or as soon as one rider accepts.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg bg-stone-50 border border-stone-200 px-2.5 py-2">
                  <span className="text-stone-500 block">Title</span>
                  <span className="font-semibold text-stone-900">{draft.title}</span>
                </div>
                <div className="rounded-lg bg-stone-50 border border-stone-200 px-2.5 py-2">
                  <span className="text-stone-500 block">Timer &amp; Ringtone</span>
                  <span className="font-semibold text-stone-900">
                    {draft.timerSeconds}s · {draft.ringtoneEnabled ? `${Math.round(draft.ringtoneVolume * 100)}%` : 'Mute'}
                  </span>
                </div>
                <div className="rounded-lg bg-stone-50 border border-stone-200 px-2.5 py-2">
                  <span className="text-stone-500 block">Pickup / Drop</span>
                  <span className="font-semibold text-stone-900">
                    {draft.showPickupLocation ? 'Pickup ON' : 'Pickup OFF'} · {draft.showDropLocation ? 'Drop ON' : 'Drop OFF'}
                  </span>
                </div>
                <div className="rounded-lg bg-stone-50 border border-stone-200 px-2.5 py-2">
                  <span className="text-stone-500 block">Auto-Broadcast</span>
                  <span className="font-semibold text-stone-900">
                    {draft.autoBroadcastNewOrders ? 'On (all active riders)' : 'Off'}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Details
                </button>
                <button
                  type="button"
                  onClick={handleTestRingtone}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100"
                >
                  {testingRingtone ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                  {testingRingtone ? 'Stop Ringtone' : 'Test Ringtone'}
                </button>
                {onTriggerTestBroadcast && (
                  <button
                    type="button"
                    onClick={onTriggerTestBroadcast}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    Test Broadcast
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right: Embedded Live Preview */}
        <div className={`${isEditing ? 'xl:col-span-5' : 'xl:col-span-6'} flex flex-col items-center gap-2`}>
          <p className="text-[11px] font-bold text-stone-700 self-start flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-sky-700" />
            Admin Live Preview (Rider View)
          </p>
          <RiderOrderAcceptPopup
            order={previewOrder}
            config={draft}
            orderSoundConfig={orderSoundConfig}
            storeName={storeName}
            storeHubAddress={storeHubAddress}
            activeRiders={activeRiders}
            mode="preview"
            isDemo={!sampleOrder}
          />
        </div>
      </div>

      {/* Interactive Fullscreen Preview Modal */}
      {livePreviewModalOpen && (
        <RiderOrderAcceptPopup
          order={previewOrder}
          config={draft}
          orderSoundConfig={orderSoundConfig}
          storeName={storeName}
          storeHubAddress={storeHubAddress}
          activeRiders={activeRiders}
          mode="modal"
          isDemo
          onClosePreview={() => setLivePreviewModalOpen(false)}
          onTimeout={() => {
            setLivePreviewModalOpen(false);
            setNotice({ kind: 'ok', text: `Preview timer (${draft.timerSeconds}s) completed and popup closed automatically.` });
          }}
          onAccept={(_ord, rider) => {
            setLivePreviewModalOpen(false);
            setNotice({
              kind: 'ok',
              text: `Preview accepted by "${rider?.name || 'Active Rider'}" — popup closed for all other riders.`,
            });
          }}
          onReject={() => {
            setLivePreviewModalOpen(false);
            setNotice({ kind: 'ok', text: 'Preview order rejected and ringtone stopped.' });
          }}
        />
      )}
    </div>
  );
}
