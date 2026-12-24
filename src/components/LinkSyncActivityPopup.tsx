import React, { useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellOff,
  CheckCircle2,
  ExternalLink,
  Link2,
  Pencil,
  Save,
  Settings2,
  X,
} from 'lucide-react';
import { formatINR } from '../utils/commerceCore';
import { LinkSyncActivityLog, LinkSyncPopupConfig } from '../utils/linkSync';

interface LinkSyncActivityPopupProps {
  unreadLogs: LinkSyncActivityLog[];
  popupConfig: LinkSyncPopupConfig;
  onMarkReadAndClose: (logIds: string[]) => Promise<void>;
  onSavePopupConfig: (next: LinkSyncPopupConfig) => Promise<void>;
  onOpenLinkSyncTab?: () => void;
}

function safeHref(raw: string): string | null {
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export const LinkSyncActivityPopup: React.FC<LinkSyncActivityPopupProps> = ({
  unreadLogs,
  popupConfig,
  onMarkReadAndClose,
  onSavePopupConfig,
  onOpenLinkSyncTab,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<LinkSyncPopupConfig>(popupConfig);
  const [closing, setClosing] = useState(false);
  const [saving, setSaving] = useState(false);

  if (!popupConfig.enabled || unreadLogs.length === 0) return null;

  const totalChanges = unreadLogs.reduce((sum, log) => sum + (log.changes?.length || 0), 0);

  const handleOpenEdit = () => {
    setDraft(popupConfig);
    setEditing((v) => !v);
  };

  const handleSaveConfig = async () => {
    setSaving(true);
    try {
      await onSavePopupConfig({
        ...draft,
        title: draft.title.trim() || 'ऑटो-अपडेट सूचना: प्राइस/स्टॉक परिवर्तन',
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDisablePopup = async () => {
    await onSavePopupConfig({ ...popupConfig, enabled: false });
  };

  const handleReadAndClose = async () => {
    setClosing(true);
    try {
      await onMarkReadAndClose(unreadLogs.map((l) => l.id));
    } finally {
      setClosing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-stone-950/55 p-3 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={popupConfig.title}
    >
      <div className="w-full max-w-2xl rounded-2xl border border-emerald-200 bg-white shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 bg-emerald-950 text-white px-4 sm:px-5 py-3.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-800/80 text-emerald-200 flex items-center justify-center shrink-0 mt-0.5">
              <Bell className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold leading-snug truncate">
                {popupConfig.title}
              </h3>
              <p className="text-xs text-emerald-200 mt-0.5">
                {unreadLogs.length} अपडेट बैच · कुल {totalChanges} प्रोडक्ट में परिवर्तन
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenEdit}
              title="पॉपअप एडिट करें"
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1.5 text-[11px] font-semibold transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">एडिट</span>
            </button>
            <button
              type="button"
              onClick={handleDisablePopup}
              title="यह पॉपअप बंद (Disable) करें"
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-amber-600/80 px-2.5 py-1.5 text-[11px] font-semibold transition-colors"
            >
              <BellOff className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">बंद करें</span>
            </button>
            <button
              type="button"
              onClick={handleReadAndClose}
              aria-label="पढ़ लिया और बंद करें"
              className="rounded-lg p-1.5 hover:bg-white/15 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Inline Popup Editor */}
        {editing && (
          <div className="bg-emerald-50 border-b border-emerald-200 px-4 sm:px-5 py-3 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <p className="font-bold text-emerald-950 flex items-center gap-1.5">
                <Settings2 className="w-3.5 h-3.5" />
                पॉपअप सेटिंग्स एडिट करें
              </p>
              <label className="inline-flex items-center gap-1.5 font-semibold text-stone-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.enabled}
                  onChange={(e) => setDraft((d) => ({ ...d, enabled: e.target.checked }))}
                />
                पॉपअप चालू रखें
              </label>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-stone-700 mb-1">
                पॉपअप शीर्षक (Title)
              </label>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                maxLength={140}
                className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.showOldVsNewPrice}
                  onChange={(e) => setDraft((d) => ({ ...d, showOldVsNewPrice: e.target.checked }))}
                />
                पुराना/नया दाम
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.showStockChanges}
                  onChange={(e) => setDraft((d) => ({ ...d, showStockChanges: e.target.checked }))}
                />
                स्टॉक परिवर्तन
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.showMatchReason}
                  onChange={(e) => setDraft((d) => ({ ...d, showMatchReason: e.target.checked }))}
                />
                मैच कारण
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.showSourceLink}
                  onChange={(e) => setDraft((d) => ({ ...d, showSourceLink: e.target.checked }))}
                />
                सोर्स लिंक
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.showTimestamp}
                  onChange={(e) => setDraft((d) => ({ ...d, showTimestamp: e.target.checked }))}
                />
                समय दिखाएँ
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.autoSound}
                  onChange={(e) => setDraft((d) => ({ ...d, autoSound: e.target.checked }))}
                />
                अलर्ट साउंड
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700"
              >
                रद्द करें
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveConfig}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-950 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'सेव हो रहा...' : 'सेटिंग्स सेव करें'}
              </button>
            </div>
          </div>
        )}

        {/* Change Details Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {unreadLogs.map((log) => {
            const safeUrl = safeHref(log.sourceUrl);
            const timeLabel = log.createdAtIso
              ? new Date(log.createdAtIso).toLocaleString('hi-IN', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : '';
            return (
              <div
                key={log.id}
                className="rounded-xl border border-stone-200 bg-stone-50/70 overflow-hidden"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-white border-b border-stone-200">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
                      <span className="truncate">{log.watcherLabel}</span>
                      <span className="text-[10px] font-semibold text-emerald-900 bg-emerald-100 px-1.5 py-0.5 rounded shrink-0">
                        {log.mode === 'auto' ? 'ऑटो-अपडेट' : 'मैन्युअल अपडेट'}
                      </span>
                    </p>
                    <p className="text-[11px] text-stone-600 mt-0.5">{log.summary}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[11px] text-stone-500">
                    {popupConfig.showTimestamp && timeLabel && <span>{timeLabel}</span>}
                    {popupConfig.showSourceLink && safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-800 font-semibold hover:underline"
                      >
                        लिंक खोलें
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-stone-100 text-[11px] text-stone-600 border-b border-stone-200">
                      <tr>
                        <th className="py-2 px-3 font-semibold">प्रोडक्ट</th>
                        {popupConfig.showMatchReason && (
                          <th className="py-2 px-3 font-semibold">मैच आधार</th>
                        )}
                        {popupConfig.showOldVsNewPrice && (
                          <th className="py-2 px-3 font-semibold text-right">प्राइस परिवर्तन</th>
                        )}
                        {popupConfig.showStockChanges && (
                          <th className="py-2 px-3 font-semibold text-right">स्टॉक परिवर्तन</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200 bg-white">
                      {log.changes.map((c, idx) => {
                        const isImported = c.changeType === 'imported';
                        const priceChanged = c.oldPrice !== c.newPrice;
                        const priceUp = c.newPrice > c.oldPrice;
                        const stockChanged = c.oldStock !== c.newStock;
                        const diffPct =
                          !isImported && c.oldPrice > 0
                            ? Math.round(((c.newPrice - c.oldPrice) / c.oldPrice) * 100)
                            : 0;
                        return (
                          <tr
                            key={`${log.id}-${c.productId}-${idx}`}
                            className={`tabular-nums ${isImported ? 'bg-emerald-50/40' : ''}`}
                          >
                            <td className="py-2 px-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="font-semibold text-stone-900">{c.productName}</p>
                                {isImported && (
                                  <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">
                                    नया लाइव उत्पाद
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-stone-500">
                                {c.sku} · {c.category}
                              </p>
                            </td>
                            {popupConfig.showMatchReason && (
                              <td className="py-2 px-3 text-[11px] text-stone-700">
                                {c.matchReason}
                              </td>
                            )}
                            {popupConfig.showOldVsNewPrice && (
                              <td className="py-2 px-3 text-right">
                                {isImported ? (
                                  <span className="font-bold text-emerald-900">
                                    नया लाइव: {formatINR(c.newPrice)}
                                  </span>
                                ) : priceChanged ? (
                                  <div className="inline-flex flex-col items-end">
                                    <span className="inline-flex items-center gap-1 font-semibold">
                                      <span className="text-stone-400 line-through">
                                        {formatINR(c.oldPrice)}
                                      </span>
                                      <ArrowRight className="w-3 h-3 text-stone-400" />
                                      <span className={priceUp ? 'text-rose-700' : 'text-emerald-800'}>
                                        {formatINR(c.newPrice)}
                                      </span>
                                    </span>
                                    {diffPct !== 0 && (
                                      <span
                                        className={`text-[10px] font-semibold ${
                                          priceUp ? 'text-rose-600' : 'text-emerald-700'
                                        }`}
                                      >
                                        {diffPct > 0 ? `+${diffPct}%` : `${diffPct}%`}
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-stone-500">{formatINR(c.newPrice)}</span>
                                )}
                              </td>
                            )}
                            {popupConfig.showStockChanges && (
                              <td className="py-2 px-3 text-right">
                                {isImported ? (
                                  <span className="font-semibold text-emerald-900">
                                    स्टॉक: {c.newStock}
                                  </span>
                                ) : stockChanged ? (
                                  <span className="inline-flex items-center gap-1 font-semibold">
                                    <span className="text-stone-400 line-through">{c.oldStock}</span>
                                    <ArrowRight className="w-3 h-3 text-stone-400" />
                                    <span
                                      className={
                                        c.newStock < c.oldStock ? 'text-amber-700' : 'text-emerald-800'
                                      }
                                    >
                                      {c.newStock}
                                    </span>
                                  </span>
                                ) : (
                                  <span className="text-stone-500">{c.newStock}</span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 bg-stone-50 px-4 sm:px-5 py-3">
          {onOpenLinkSyncTab ? (
            <button
              type="button"
              onClick={onOpenLinkSyncTab}
              className="text-xs font-semibold text-emerald-900 hover:underline"
            >
              लिंक एक्सट्रैक्टर मैनेजर खोलें →
            </button>
          ) : (
            <span />
          )}
          <button
            type="button"
            disabled={closing}
            onClick={handleReadAndClose}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 hover:bg-emerald-950 text-white px-4 py-2 text-xs font-bold disabled:opacity-50 transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            {closing ? 'बंद हो रहा है...' : 'पढ़ लिया और बंद करें'}
          </button>
        </div>
      </div>
    </div>
  );
};
