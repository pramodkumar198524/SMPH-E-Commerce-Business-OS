import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  Globe,
  Loader2,
  Music,
  Pencil,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Save,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useAppLang } from '../utils/i18n';
import {
  BUILT_IN_ORDER_TONES,
  createDefaultOrderSoundConfig,
  deleteUploadedToneBlob,
  DURATION_PRESETS_SEC,
  formatBytesCompact,
  formatNotesLabel,
  getMaxUploadBytes,
  listUploadedToneIds,
  MUSICAL_NOTE_PRESETS,
  normalizeOrderSoundConfig,
  OrderSoundConfig,
  OrderSoundPlaybackState,
  OrderToneItem,
  OrderToneSourceType,
  OrderToneWaveform,
  playSingleNotePreview,
  sanitizeAudioUrl,
  saveLocalOrderSoundConfig,
  saveUploadedToneBlob,
  startOrderAlertPlayback,
  stopOrderAlertPlayback,
  subscribeOrderSoundPlayback,
} from '../utils/orderSoundConfig';

interface OrderRingtoneSettingsCardProps {
  initialEnabled: boolean;
  initialConfig?: OrderSoundConfig;
  onSaveToCloud: (nextConfig: OrderSoundConfig) => Promise<void>;
  onClose: () => void;
}

interface EditorDraft {
  editingId: string | null;
  name: string;
  sourceType: OrderToneSourceType;
  waveform: OrderToneWaveform;
  notes: number[];
  noteDurationMs: number;
  stepGapMs: number;
  audioUrl: string;
  pendingFile: File | null;
  existingUploadName?: string;
  existingUploadMime?: string;
  existingUploadSize?: number;
}

function makeEmptyDraft(): EditorDraft {
  return {
    editingId: null,
    name: '',
    sourceType: 'synth',
    waveform: 'triangle',
    notes: [880, 1174.66, 1318.51],
    noteDurationMs: 360,
    stepGapMs: 120,
    audioUrl: '',
    pendingFile: null,
  };
}

function draftFromTone(tone: OrderToneItem): EditorDraft {
  return {
    editingId: tone.id,
    name: tone.name,
    sourceType: tone.sourceType,
    waveform: tone.waveform || 'triangle',
    notes: tone.notes && tone.notes.length > 0 ? [...tone.notes] : [880, 1174.66, 1318.51],
    noteDurationMs: tone.noteDurationMs ?? 360,
    stepGapMs: tone.stepGapMs ?? 120,
    audioUrl: tone.audioUrl || '',
    pendingFile: null,
    existingUploadName: tone.uploadFileName,
    existingUploadMime: tone.uploadMimeType,
    existingUploadSize: tone.uploadSizeBytes,
  };
}

export const OrderRingtoneSettingsCard: React.FC<OrderRingtoneSettingsCardProps> = ({
  initialEnabled,
  initialConfig,
  onSaveToCloud,
  onClose,
}) => {
  const [lang] = useAppLang();
  const hi = lang === 'hi';

  const [draft, setDraft] = useState<OrderSoundConfig>(() => {
    const base = normalizeOrderSoundConfig(initialConfig);
    return { ...base, enabled: initialConfig ? base.enabled : initialEnabled };
  });
  const [playback, setPlayback] = useState<OrderSoundPlaybackState>({
    isPlaying: false,
    toneId: null,
    toneName: '',
    totalSeconds: 0,
    remainingSeconds: 0,
    isPreview: false,
  });
  const [localUploadIds, setLocalUploadIds] = useState<Set<string>>(new Set());
  const [editorOpen, setEditorOpen] = useState(false);
  const [editor, setEditor] = useState<EditorDraft>(makeEmptyDraft());
  const [editorError, setEditorError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const unsub = subscribeOrderSoundPlayback(setPlayback);
    return () => {
      unsub();
      stopOrderAlertPlayback();
    };
  }, []);

  useEffect(() => {
    void listUploadedToneIds().then(setLocalUploadIds);
  }, []);

  const activeTone =
    draft.tones.find((t) => t.id === draft.activeToneId) || draft.tones[0] || BUILT_IN_ORDER_TONES[0];

  const handlePlayTone = (tone: OrderToneItem) => {
    if (playback.isPlaying && playback.toneId === tone.id) {
      stopOrderAlertPlayback();
      return;
    }
    void startOrderAlertPlayback(draft, { toneOverride: tone, isPreview: true });
  };

  const handleOpenAdd = (initialSource: OrderToneSourceType = 'synth') => {
    setEditor({ ...makeEmptyDraft(), sourceType: initialSource });
    setEditorError('');
    setEditorOpen(true);
  };

  const handleOpenEdit = (tone: OrderToneItem) => {
    setEditor(draftFromTone(tone));
    setEditorError('');
    setEditorOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|webm|aac)$/i.test(file.name)) {
      setEditorError(
        hi
          ? 'कृपया केवल ऑडियो फ़ाइल (MP3, WAV, OGG, M4A) चुनें।'
          : 'Please select a valid audio file (MP3, WAV, OGG, M4A).',
      );
      return;
    }
    if (file.size > getMaxUploadBytes()) {
      setEditorError(
        hi
          ? 'ऑडियो फ़ाइल 8 MB से छोटी होनी चाहिए।'
          : 'Audio file must be smaller than 8 MB.',
      );
      return;
    }
    setEditorError('');
    setEditor((prev) => ({
      ...prev,
      sourceType: 'upload',
      pendingFile: file,
      name: prev.name.trim() || file.name.replace(/\.[^.]+$/, '').slice(0, 48),
    }));
  };

  const handleSaveEditorTone = async () => {
    setEditorError('');
    const cleanName = editor.name.trim().slice(0, 60);
    if (!cleanName) {
      setEditorError(hi ? 'कृपया ट्यून का नाम लिखें।' : 'Please enter a ringtone name.');
      return;
    }

    const toneId =
      editor.editingId ||
      `tone_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    let newItem: OrderToneItem;

    if (editor.sourceType === 'url') {
      const safeUrl = sanitizeAudioUrl(editor.audioUrl);
      if (!safeUrl) {
        setEditorError(
          hi
            ? 'कृपया सही http:// या https:// ऑडियो लिंक डालें।'
            : 'Please enter a valid http:// or https:// audio URL.',
        );
        return;
      }
      newItem = {
        id: toneId,
        name: cleanName,
        sourceType: 'url',
        isBuiltIn: false,
        audioUrl: safeUrl,
      };
    } else if (editor.sourceType === 'upload') {
      if (editor.pendingFile) {
        try {
          await saveUploadedToneBlob(toneId, editor.pendingFile);
          setLocalUploadIds((prev) => {
            const next = new Set(prev);
            next.add(toneId);
            return next;
          });
        } catch {
          setEditorError(
            hi
              ? 'इस ब्राउज़र में ऑडियो फ़ाइल सेव नहीं हो सकी।'
              : 'Could not save audio file in this browser.',
          );
          return;
        }
        newItem = {
          id: toneId,
          name: cleanName,
          sourceType: 'upload',
          isBuiltIn: false,
          uploadFileName: editor.pendingFile.name.slice(0, 120),
          uploadMimeType: (editor.pendingFile.type || 'audio/mpeg').slice(0, 80),
          uploadSizeBytes: editor.pendingFile.size,
        };
      } else if (editor.editingId && editor.existingUploadName) {
        newItem = {
          id: toneId,
          name: cleanName,
          sourceType: 'upload',
          isBuiltIn: false,
          uploadFileName: editor.existingUploadName,
          uploadMimeType: editor.existingUploadMime || 'audio/mpeg',
          uploadSizeBytes: editor.existingUploadSize || 0,
        };
      } else {
        setEditorError(
          hi
            ? 'कृपया अपने डिवाइस से एक ऑडियो फ़ाइल चुनें।'
            : 'Please choose an audio file from your device.',
        );
        return;
      }
    } else {
      const notes = editor.notes.length > 0 ? editor.notes : [880, 1174.66, 1318.51];
      newItem = {
        id: toneId,
        name: cleanName,
        sourceType: 'synth',
        isBuiltIn: editor.editingId
          ? Boolean(draft.tones.find((t) => t.id === editor.editingId)?.isBuiltIn)
          : false,
        waveform: editor.waveform,
        notes,
        noteDurationMs: editor.noteDurationMs,
        stepGapMs: editor.stepGapMs,
      };
    }

    setDraft((prev) => {
      const exists = prev.tones.some((t) => t.id === newItem.id);
      if (!exists && prev.tones.length >= 24) {
        return prev;
      }
      const nextTones = exists
        ? prev.tones.map((t) => (t.id === newItem.id ? newItem : t))
        : [...prev.tones, newItem];
      return {
        ...prev,
        activeToneId: newItem.id,
        tones: nextTones,
      };
    });

    setEditorOpen(false);
    setFeedback({
      kind: 'ok',
      text: hi
        ? `"${cleanName}" जोड़ा/अपडेट किया गया। बदलाव सुरक्षित करने के लिए Save दबाएँ।`
        : `"${cleanName}" saved to list. Click Save Ringtone Settings to apply everywhere.`,
    });
  };

  const handleDeleteTone = async (tone: OrderToneItem) => {
    if (draft.tones.length <= 1) {
      setFeedback({
        kind: 'err',
        text: hi
          ? 'कम से कम एक रिंगटोन लिस्ट में रहना ज़रूरी है।'
          : 'At least one ringtone must remain in the library.',
      });
      setConfirmDeleteId(null);
      return;
    }
    if (playback.isPlaying && playback.toneId === tone.id) {
      stopOrderAlertPlayback();
    }
    if (tone.sourceType === 'upload') {
      await deleteUploadedToneBlob(tone.id);
      setLocalUploadIds((prev) => {
        const next = new Set(prev);
        next.delete(tone.id);
        return next;
      });
    }
    setDraft((prev) => {
      const nextTones = prev.tones.filter((t) => t.id !== tone.id);
      const nextActive =
        prev.activeToneId === tone.id ? (nextTones[0]?.id || BUILT_IN_ORDER_TONES[0].id) : prev.activeToneId;
      return { ...prev, tones: nextTones, activeToneId: nextActive };
    });
    setConfirmDeleteId(null);
    setFeedback({
      kind: 'ok',
      text: hi ? `"${tone.name}" हटाया गया।` : `"${tone.name}" deleted.`,
    });
  };

  const handleRestoreDefaults = () => {
    setDraft((prev) => {
      const customOnes = prev.tones.filter((t) => !t.isBuiltIn);
      const merged = [
        ...BUILT_IN_ORDER_TONES.map((t) => ({ ...t, notes: t.notes ? [...t.notes] : undefined })),
        ...customOnes,
      ].slice(0, 24);
      return {
        ...createDefaultOrderSoundConfig(),
        enabled: prev.enabled,
        durationSeconds: prev.durationSeconds,
        volume: prev.volume,
        loop: prev.loop,
        repeatGapMs: prev.repeatGapMs,
        activeToneId: merged[0].id,
        tones: merged,
      };
    });
    setFeedback({
      kind: 'ok',
      text: hi
        ? 'डिफ़ॉल्ट ट्यून्स वापस जोड़े गए। सेव करने के लिए नीचे बटन दबाएँ।'
        : 'Default built-in tunes restored. Click Save to persist.',
    });
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const clean = normalizeOrderSoundConfig(draft);
      saveLocalOrderSoundConfig(clean);
      await onSaveToCloud(clean);
      setDraft(clean);
      setFeedback({
        kind: 'ok',
        text: hi
          ? 'ऑर्डर रिंगटोन और टाइमर सेटिंग सफलतापूर्वक सेव हो गई।'
          : 'Order ringtone & timer settings saved successfully.',
      });
    } catch (err) {
      console.error('Ringtone settings save failed:', err);
      const rawMsg = err instanceof Error ? err.message : '';
      const isPerm = rawMsg.toLowerCase().includes('permission');
      const isOffline =
        rawMsg.toLowerCase().includes('offline') ||
        rawMsg.toLowerCase().includes('unavailable');
      setFeedback({
        kind: 'err',
        text: hi
          ? isPerm
            ? 'एडमिन अनुमति नहीं मिली — कृपया एडमिन Google अकाउंट से लॉगिन करें।'
            : isOffline
              ? 'इंटरनेट / सर्वर कनेक्शन अभी उपलब्ध नहीं है। सेटिंग लोकल में सेव है, थोड़ी देर में दोबारा सेव करें।'
              : 'सेटिंग सेव करने में दिक्कत आई। कृपया दोबारा कोशिश करें।'
          : isPerm
            ? 'Admin permission required to save cloud ringtone settings.'
            : isOffline
              ? 'Cloud connection unavailable right now. Saved locally — please retry when online.'
              : 'Failed to save ringtone settings. Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const progressPct =
    playback.isPlaying && playback.totalSeconds > 0
      ? Math.max(0, Math.min(100, (playback.remainingSeconds / playback.totalSeconds) * 100))
      : 0;

  return (
    <div className="bg-white border-2 border-emerald-200 rounded-2xl shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 bg-gradient-to-r from-emerald-950 to-emerald-900 text-white">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Music className="w-5 h-5 text-emerald-200" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold truncate">
              {hi
                ? 'ऑर्डर रिंगटोन, म्यूज़िक और टाइमर सेटिंग'
                : 'Order Ringtone, Music & Duration Timer'}
            </h3>
            <p className="text-xs text-emerald-200/90 truncate">
              {hi
                ? 'ट्यून बदलें, एडिट करें, नया म्यूज़िक अपलोड करें या डिलीट करें — और बजने का समय (टाइमर) सेट करें'
                : 'Change, edit, add, upload music or delete tunes — and control how long the alert rings'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer text-xs font-semibold">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => setDraft((prev) => ({ ...prev, enabled: e.target.checked }))}
              className="accent-emerald-400 w-3.5 h-3.5"
            />
            {draft.enabled ? (hi ? 'साउंड चालू' : 'Sound ON') : hi ? 'साउंड बंद' : 'Sound OFF'}
          </label>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
            aria-label={hi ? 'बंद करें' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {/* Live Playback Countdown Bar */}
        {playback.isPlaying && (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                <Bell className="w-4 h-4 text-amber-700 animate-bounce" />
                <span>
                  {hi
                    ? `अभी बज रहा है: ${playback.toneName} — ${playback.remainingSeconds} सेकंड बाकी`
                    : `Playing: ${playback.toneName} — ${playback.remainingSeconds}s remaining`}
                </span>
              </div>
              <button
                type="button"
                onClick={stopOrderAlertPlayback}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-700 text-white text-xs font-bold hover:bg-rose-800"
              >
                <Square className="w-3 h-3 fill-current" />
                {hi ? 'तुरंत बंद करें' : 'Stop Now'}
              </button>
            </div>
            <div className="w-full h-1.5 bg-amber-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-amber-600 transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Section 1: Duration Timer, Loop & Volume */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 p-4 rounded-xl bg-stone-50 border border-stone-200">
          {/* Play Duration Timer */}
          <div className="space-y-2.5 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-900">
                <Clock className="w-4 h-4 text-emerald-800" />
                {hi
                  ? 'रिंगटोन कितने समय तक बजे (टाइमर / सेकंड में)'
                  : 'Ringtone Play Duration Timer (seconds)'}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={draft.durationSeconds}
                  onChange={(e) => {
                    const val = Math.min(120, Math.max(1, Number(e.target.value) || 1));
                    setDraft((prev) => ({ ...prev, durationSeconds: val }));
                  }}
                  className="w-16 px-2 py-1 text-center font-mono text-xs font-bold border border-stone-300 rounded-lg bg-white"
                />
                <span className="text-xs font-semibold text-stone-600">{hi ? 'सेकंड' : 'sec'}</span>
              </div>
            </div>
            <input
              type="range"
              min={1}
              max={120}
              step={1}
              value={draft.durationSeconds}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, durationSeconds: Number(e.target.value) || 10 }))
              }
              className="w-full accent-emerald-800"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {DURATION_PRESETS_SEC.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, durationSeconds: sec }))}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                    draft.durationSeconds === sec
                      ? 'bg-emerald-900 border-emerald-900 text-white'
                      : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-100'
                  }`}
                >
                  {sec}s
                </button>
              ))}
              <button
                type="button"
                onClick={() => handlePlayTone(activeTone)}
                className={`ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  playback.isPlaying && playback.toneId === activeTone.id
                    ? 'bg-rose-700 text-white hover:bg-rose-800'
                    : 'bg-emerald-800 text-white hover:bg-emerald-900'
                }`}
              >
                {playback.isPlaying && playback.toneId === activeTone.id ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    {hi ? 'रोकें' : 'Stop'} ({playback.remainingSeconds}s)
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    {hi ? `टेस्ट करें (${draft.durationSeconds}s)` : `Test Active (${draft.durationSeconds}s)`}
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Volume & Loop */}
          <div className="space-y-3 border-t lg:border-t-0 lg:border-l border-stone-200 pt-3 lg:pt-0 lg:pl-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-stone-800">
                <span className="inline-flex items-center gap-1">
                  <Volume2 className="w-3.5 h-3.5 text-emerald-800" />
                  {hi ? 'आवाज़ (Volume)' : 'Volume'}
                </span>
                <span className="font-mono">{Math.round(draft.volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                step={5}
                value={Math.round(draft.volume * 100)}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    volume: Math.max(0.05, Math.min(1, Number(e.target.value) / 100)),
                  }))
                }
                className="w-full accent-emerald-800"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-stone-800 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.loop}
                onChange={(e) => setDraft((prev) => ({ ...prev, loop: e.target.checked }))}
                className="accent-emerald-800 w-3.5 h-3.5"
              />
              <Repeat className="w-3.5 h-3.5 text-emerald-800" />
              {hi ? 'टाइमर तक लगातार दोहराएँ' : 'Repeat until timer ends'}
            </label>

            {draft.loop && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-stone-600">
                  <span>{hi ? 'दोहराव के बीच अंतराल' : 'Pause between repeats'}</span>
                  <span className="font-mono">{(draft.repeatGapMs / 1000).toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5000}
                  step={150}
                  value={draft.repeatGapMs}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, repeatGapMs: Number(e.target.value) }))
                  }
                  className="w-full accent-emerald-800"
                />
              </div>
            )}
          </div>
        </div>

        {/* Section 2: Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleOpenAdd('synth')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-bold hover:bg-emerald-950"
            >
              <Plus className="w-3.5 h-3.5" />
              {hi ? 'नई ट्यून बनाएँ' : 'Create Melody'}
            </button>
            <button
              type="button"
              onClick={() => handleOpenAdd('upload')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-100 border border-amber-300 text-amber-950 text-xs font-bold hover:bg-amber-200"
            >
              <Upload className="w-3.5 h-3.5" />
              {hi ? 'म्यूज़िक / रिंगटोन अपलोड' : 'Upload Music'}
            </button>
            <button
              type="button"
              onClick={() => handleOpenAdd('url')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-stone-300 text-stone-800 text-xs font-semibold hover:bg-stone-50"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-800" />
              {hi ? 'ऑडियो लिंक (URL) जोड़ें' : 'Add Audio URL'}
            </button>
          </div>
          <button
            type="button"
            onClick={handleRestoreDefaults}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-stone-600 hover:text-stone-900 hover:bg-stone-100"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {hi ? 'डिफ़ॉल्ट ट्यून्स वापस लाएँ' : 'Restore Defaults'}
          </button>
        </div>

        {/* Section 3: Add / Edit Form */}
        {editorOpen && (
          <div className="p-4 rounded-xl bg-emerald-50/70 border-2 border-emerald-300 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-emerald-950">
                {editor.editingId
                  ? hi ? 'रिंगटोन एडिट करें' : 'Edit Ringtone'
                  : hi ? 'नया रिंगटोन / म्यूज़िक जोड़ें' : 'Add New Ringtone / Music'}
              </h4>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="text-stone-500 hover:text-stone-900 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  {hi ? 'रिंगटोन का नाम' : 'Ringtone Name'}
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={editor.name}
                  onChange={(e) => setEditor((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder={hi ? 'जैसे: सुबह का ऑर्डर बेल' : 'e.g., Morning Order Bell'}
                  className="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  {hi ? 'स्रोत (Type)' : 'Source Type'}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['synth', 'upload', 'url'] as OrderToneSourceType[]).map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => {
                        setEditorError('');
                        setEditor((prev) => ({ ...prev, sourceType: src }));
                      }}
                      className={`px-2 py-2 rounded-lg text-[11px] font-bold border transition-colors ${
                        editor.sourceType === src
                          ? 'bg-emerald-900 border-emerald-900 text-white'
                          : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      {src === 'synth'
                        ? hi ? 'मेलोडी' : 'Melody'
                        : src === 'upload'
                          ? hi ? 'अपलोड' : 'Upload'
                          : 'URL'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {editor.sourceType === 'synth' && (
              <div className="space-y-3 bg-white p-3.5 rounded-lg border border-emerald-200">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                      {hi ? 'साउंड स्टाइल (Waveform)' : 'Sound Style'}
                    </label>
                    <select
                      value={editor.waveform}
                      onChange={(e) =>
                        setEditor((prev) => ({
                          ...prev,
                          waveform: e.target.value as OrderToneWaveform,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="triangle">{hi ? 'बेल / चाइम (Triangle)' : 'Bell / Chime (Triangle)'}</option>
                      <option value="sine">{hi ? 'सॉफ्ट मेलोडी (Sine)' : 'Soft Melody (Sine)'}</option>
                      <option value="square">{hi ? 'डिजिटल बीप (Square)' : 'Digital Beep (Square)'}</option>
                      <option value="sawtooth">{hi ? 'तेज़ अलार्म (Sawtooth)' : 'Sharp Alert (Sawtooth)'}</option>
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-stone-600 mb-1">
                      <span>{hi ? 'नोट की लंबाई' : 'Note Length'}</span>
                      <span className="font-mono">{editor.noteDurationMs}ms</span>
                    </div>
                    <input
                      type="range"
                      min={60}
                      max={1000}
                      step={20}
                      value={editor.noteDurationMs}
                      onChange={(e) =>
                        setEditor((prev) => ({ ...prev, noteDurationMs: Number(e.target.value) }))
                      }
                      className="w-full accent-emerald-800"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-stone-600 mb-1">
                      <span>{hi ? 'स्पीड (नोट अंतराल)' : 'Speed (Step Gap)'}</span>
                      <span className="font-mono">{editor.stepGapMs}ms</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={600}
                      step={10}
                      value={editor.stepGapMs}
                      onChange={(e) =>
                        setEditor((prev) => ({ ...prev, stepGapMs: Number(e.target.value) }))
                      }
                      className="w-full accent-emerald-800"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-semibold text-stone-700">
                      {hi
                        ? 'सुर (Notes) जोड़ने के लिए बटन दबाएँ (अधिकतम 16):'
                        : 'Tap notes to add to melody (max 16):'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditor((prev) => ({ ...prev, notes: [] }))}
                      className="text-[11px] font-semibold text-rose-700 hover:underline"
                    >
                      {hi ? 'सभी हटाएँ' : 'Clear Notes'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {MUSICAL_NOTE_PRESETS.map((n) => (
                      <button
                        key={n.label}
                        type="button"
                        onClick={() => {
                          playSingleNotePreview(n.freq, editor.waveform, draft.volume);
                          setEditor((prev) => ({
                            ...prev,
                            notes: prev.notes.length < 16 ? [...prev.notes, n.freq] : prev.notes,
                          }));
                        }}
                        className="px-2 py-1 text-[11px] font-mono font-bold rounded-md bg-stone-100 border border-stone-300 hover:bg-emerald-100 hover:border-emerald-400 text-stone-800"
                      >
                        +{n.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 min-h-[28px]">
                    {editor.notes.length === 0 ? (
                      <span className="text-[11px] text-stone-400">
                        {hi ? 'कोई नोट नहीं चुना गया (डिफ़ॉल्ट A5 · D6 · E6 बजेगा)' : 'No notes yet (uses default A5 · D6 · E6)'}
                      </span>
                    ) : (
                      editor.notes.map((freq, idx) => {
                        const label = formatNotesLabel([freq]);
                        return (
                          <button
                            key={`${freq}_${idx}`}
                            type="button"
                            onClick={() =>
                              setEditor((prev) => ({
                                ...prev,
                                notes: prev.notes.filter((_, i) => i !== idx),
                              }))
                            }
                            title={hi ? 'हटाने के लिए क्लिक करें' : 'Click to remove note'}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-950 text-[11px] font-mono font-bold hover:bg-rose-100 hover:text-rose-900"
                          >
                            {label}
                            <X className="w-2.5 h-2.5" />
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            )}

            {editor.sourceType === 'upload' && (
              <div className="space-y-2.5 bg-white p-3.5 rounded-lg border border-emerald-200">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-5 px-4 border-2 border-dashed border-emerald-300 rounded-xl bg-emerald-50/40 hover:bg-emerald-50 text-center flex flex-col items-center gap-1.5"
                >
                  <Upload className="w-5 h-5 text-emerald-800" />
                  <span className="text-xs font-bold text-emerald-950">
                    {editor.pendingFile
                      ? `${editor.pendingFile.name} (${formatBytesCompact(editor.pendingFile.size)})`
                      : editor.existingUploadName
                        ? `${editor.existingUploadName} (${formatBytesCompact(editor.existingUploadSize)}) — ${hi ? 'बदलने के लिए क्लिक करें' : 'Click to replace'}`
                        : hi
                          ? 'डिवाइस से MP3, WAV, OGG या M4A फ़ाइल चुनें (अधिकतम 8 MB)'
                          : 'Choose MP3, WAV, OGG, or M4A from your device (max 8 MB)'}
                  </span>
                </button>
                <p className="text-[11px] text-stone-600">
                  {hi
                    ? 'नोट: अपलोड की गई म्यूज़िक फ़ाइल तेज़ प्लेबैक के लिए इस डिवाइस/ब्राउज़र में सुरक्षित रहती है। सभी डिवाइस पर सिंक करने के लिए ऑडियो URL या मेलोडी चुनें।'
                    : 'Note: Uploaded audio files are stored in this browser for fast playback. Use Melody or Audio URL to sync across all devices.'}
                </p>
              </div>
            )}

            {editor.sourceType === 'url' && (
              <div className="space-y-2 bg-white p-3.5 rounded-lg border border-emerald-200">
                <label className="block text-[11px] font-semibold text-stone-700">
                  {hi ? 'सीधा ऑडियो लिंक (HTTPS MP3 / WAV / OGG)' : 'Direct Audio URL (HTTPS MP3 / WAV / OGG)'}
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={editor.audioUrl}
                  onChange={(e) => setEditor((prev) => ({ ...prev, audioUrl: e.target.value }))}
                  placeholder="https://example.com/order-ringtone.mp3"
                  className="w-full px-3 py-2 text-xs font-mono border border-stone-300 rounded-lg"
                />
              </div>
            )}

            {editorError && (
              <p className="text-xs font-semibold text-rose-700">{editorError}</p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              {editor.sourceType === 'synth' && (
                <button
                  type="button"
                  onClick={() => {
                    const previewTone: OrderToneItem = {
                      id: 'preview_tmp',
                      name: editor.name || 'Preview',
                      sourceType: 'synth',
                      waveform: editor.waveform,
                      notes: editor.notes.length > 0 ? editor.notes : [880, 1174.66, 1318.51],
                      noteDurationMs: editor.noteDurationMs,
                      stepGapMs: editor.stepGapMs,
                    };
                    void startOrderAlertPlayback(draft, {
                      toneOverride: previewTone,
                      durationOverrideSec: Math.min(draft.durationSeconds, 6),
                      isPreview: true,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-900 text-xs font-bold hover:bg-emerald-100"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  {hi ? 'सुनकर देखें' : 'Preview Tone'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-white border border-stone-300 text-stone-700 text-xs font-semibold hover:bg-stone-50"
              >
                {hi ? 'रद्द करें' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveEditorTone()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-bold hover:bg-emerald-950"
              >
                <Check className="w-3.5 h-3.5" />
                {editor.editingId
                  ? hi ? 'ट्यून अपडेट करें' : 'Update Tone'
                  : hi ? 'लिस्ट में जोड़ें' : 'Add to Library'}
              </button>
            </div>
          </div>
        )}

        {/* Section 4: Ringtone Library List */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-stone-700">
            <span>
              {hi
                ? `उपलब्ध रिंगटोन लाइब्रेरी (${draft.tones.length})`
                : `Ringtone Library (${draft.tones.length})`}
            </span>
            <span className="text-[11px] font-medium text-stone-500">
              {hi ? 'चुनने के लिए किसी भी ट्यून पर क्लिक करें' : 'Select a tone to activate for new orders'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {draft.tones.map((tone) => {
              const isActive = tone.id === draft.activeToneId;
              const isTonePlaying = playback.isPlaying && playback.toneId === tone.id;
              const missingLocalBlob =
                tone.sourceType === 'upload' && !localUploadIds.has(tone.id);

              return (
                <div
                  key={tone.id}
                  onClick={() => setDraft((prev) => ({ ...prev, activeToneId: tone.id }))}
                  className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex flex-col gap-2 ${
                    isActive
                      ? 'bg-emerald-50 border-emerald-600 shadow-xs'
                      : 'bg-white border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`mt-0.5 w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                          isActive ? 'border-emerald-700 bg-emerald-700' : 'border-stone-300 bg-white'
                        }`}
                      >
                        {isActive && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-stone-900 truncate">
                            {tone.name}
                          </span>
                          <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-stone-100 text-stone-600">
                            {tone.sourceType === 'synth'
                              ? hi ? 'मेलोडी' : 'Melody'
                              : tone.sourceType === 'upload'
                                ? hi ? 'म्यूज़िक फ़ाइल' : 'Upload'
                                : 'URL'}
                          </span>
                          {isActive && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-700 text-white">
                              {hi ? 'चुना गया' : 'ACTIVE'}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-stone-500 mt-0.5 truncate">
                          {tone.sourceType === 'synth'
                            ? `${tone.waveform || 'triangle'} · ${formatNotesLabel(tone.notes)}`
                            : tone.sourceType === 'url'
                              ? tone.audioUrl || '—'
                              : `${tone.uploadFileName || 'audio'} (${formatBytesCompact(tone.uploadSizeBytes)})`}
                        </p>
                        {missingLocalBlob && (
                          <p className="text-[10px] font-semibold text-amber-800 mt-0.5">
                            {hi
                              ? 'इस ब्राउज़र में फ़ाइल नहीं मिली — Edit से फिर से अपलोड करें (तब तक डिफ़ॉल्ट बेल बजेगी)'
                              : 'File not found on this device — re-upload via Edit (falls back to default chime)'}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex items-center justify-end gap-1.5 pt-1 border-t border-stone-100"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handlePlayTone(tone)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                        isTonePlaying
                          ? 'bg-rose-700 text-white hover:bg-rose-800'
                          : 'bg-emerald-100 text-emerald-950 hover:bg-emerald-200'
                      }`}
                    >
                      {isTonePlaying ? (
                        <>
                          <Square className="w-3 h-3 fill-current" />
                          {hi ? 'बंद करें' : 'Stop'} ({playback.remainingSeconds}s)
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3 fill-current" />
                          {hi ? 'सुनें' : 'Play'}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(tone)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-stone-100 text-stone-800 hover:bg-stone-200"
                    >
                      <Pencil className="w-3 h-3" />
                      {hi ? 'एडिट' : 'Edit'}
                    </button>
                    {confirmDeleteId === tone.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleDeleteTone(tone)}
                          className="px-2 py-1 rounded-lg text-[11px] font-bold bg-rose-700 text-white hover:bg-rose-800"
                        >
                          {hi ? 'हटाएँ' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-stone-200 text-stone-700"
                        >
                          {hi ? 'नहीं' : 'No'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(tone.id)}
                        disabled={draft.tones.length <= 1}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                      >
                        <Trash2 className="w-3 h-3" />
                        {hi ? 'डिलीट' : 'Delete'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Save Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-stone-200">
          <div className="text-xs font-medium min-h-[18px]">
            {feedback && (
              <span className={feedback.kind === 'ok' ? 'text-emerald-800' : 'text-rose-700'}>
                {feedback.text}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              {hi ? 'बंद करें' : 'Close'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveAll()}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-900 text-white text-xs font-bold hover:bg-emerald-950 disabled:opacity-60 shadow-sm"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {hi ? 'रिंगटोन सेटिंग सेव करें' : 'Save Ringtone Settings'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
