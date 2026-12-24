import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Download,
  Loader2,
  Music,
  Play,
  Shuffle,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useAppLang } from '../utils/i18n';
import {
  deleteUploadedToneBlob,
  DURATION_PRESETS_SEC,
  formatBytesCompact,
  formatNotesLabel,
  generateRandomRingtonePattern,
  getMaxUploadBytes,
  listUploadedToneIds,
  loadUploadedToneBlob,
  MUSICAL_NOTE_PRESETS,
  normalizeOrderSoundConfig,
  OrderSoundConfig,
  OrderSoundPlaybackState,
  OrderToneItem,
  OrderToneWaveform,
  playSingleNotePreview,
  renderSynthToneToWavBlob,
  RINGTONE_GENERATOR_PRESETS,
  RINGTONE_PRESET_CATEGORIES,
  RingtonePresetCategory,
  saveLocalOrderSoundConfig,
  saveUploadedToneBlob,
  setLiveOrderAlertVolume,
  startOrderAlertPlayback,
  stopOrderAlertPlayback,
  subscribeOrderSoundPlayback,
} from '../utils/orderSoundConfig';

interface OrderSoundQuickStudioProps {
  enabled: boolean;
  config?: OrderSoundConfig;
  onToggleEnabled: (next: boolean) => void;
  onSaveConfig: (nextConfig: OrderSoundConfig) => Promise<void>;
  onOpenFullManager: () => void;
  fullManagerOpen: boolean;
}

export const OrderSoundQuickStudio: React.FC<OrderSoundQuickStudioProps> = ({
  enabled,
  config,
  onToggleEnabled,
  onSaveConfig,
  onOpenFullManager,
  fullManagerOpen,
}) => {
  const [lang] = useAppLang();
  const hi = lang === 'hi';

  const normalized = useMemo(() => {
    const base = normalizeOrderSoundConfig(config);
    return { ...base, enabled: config ? base.enabled : enabled };
  }, [config, enabled]);

  const [playback, setPlayback] = useState<OrderSoundPlaybackState>({
    isPlaying: false,
    toneId: null,
    toneName: '',
    totalSeconds: 0,
    remainingSeconds: 0,
    isPreview: false,
  });

  // Upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [localUploadIds, setLocalUploadIds] = useState<Set<string>>(new Set());
  const [uploadBusy, setUploadBusy] = useState(false);
  const [durationSec, setDurationSec] = useState<number>(normalized.durationSeconds);
  const [volume, setVolume] = useState<number>(normalized.volume);

  // Generator state
  const [genName, setGenName] = useState<string>(hi ? 'कस्टम ऑर्डर रिंगटोन' : 'Custom Order Alert');
  const [genWaveform, setGenWaveform] = useState<OrderToneWaveform>('triangle');
  const [genNotes, setGenNotes] = useState<number[]>([987.77, 1318.51, 1567.98, 2093]);
  const [genNoteDurationMs, setGenNoteDurationMs] = useState<number>(320);
  const [genStepGapMs, setGenStepGapMs] = useState<number>(105);
  const [presetCategory, setPresetCategory] = useState<RingtonePresetCategory>('all');
  const [selectedPresetId, setSelectedPresetId] = useState<string>('cash_ding');
  const [genSaving, setGenSaving] = useState(false);
  const [activeBarIdx, setActiveBarIdx] = useState<number>(-1);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const barTimerRef = useRef<number[]>([]);
  const barLoopTimerRef = useRef<number | null>(null);
  const uploadAudioRef = useRef<HTMLAudioElement | null>(null);
  const genAudioRef = useRef<HTMLAudioElement | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string>('');
  const [generatedWavUrl, setGeneratedWavUrl] = useState<string>('');

  useEffect(() => {
    const unsub = subscribeOrderSoundPlayback(setPlayback);
    return () => {
      unsub();
      barTimerRef.current.forEach((id) => window.clearTimeout(id));
      barTimerRef.current = [];
      if (barLoopTimerRef.current !== null) {
        window.clearTimeout(barLoopTimerRef.current);
        barLoopTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setDurationSec(normalized.durationSeconds);
    setVolume(normalized.volume);
  }, [normalized.durationSeconds, normalized.volume]);

  useEffect(() => {
    if (uploadAudioRef.current) uploadAudioRef.current.volume = volume;
    if (genAudioRef.current) genAudioRef.current.volume = volume;
  }, [volume, uploadedPreviewUrl, generatedWavUrl]);

  const handleVolumeChange = (nextPct: number) => {
    const nextVol = Math.round(Math.max(5, Math.min(100, nextPct))) / 100;
    setVolume(nextVol);
    setLiveOrderAlertVolume(nextVol);
    if (uploadAudioRef.current) uploadAudioRef.current.volume = nextVol;
    if (genAudioRef.current) genAudioRef.current.volume = nextVol;
  };

  const volumeDbLabel =
    volume <= 0.05 ? '-26.0 dB' : `${(20 * Math.log10(volume)).toFixed(1)} dB`;

  useEffect(() => {
    void listUploadedToneIds().then(setLocalUploadIds);
  }, [normalized.tones.length]);

  const uploadedTones = useMemo(
    () => normalized.tones.filter((t) => t.sourceType === 'upload'),
    [normalized.tones],
  );
  const activeTone =
    normalized.tones.find((t) => t.id === normalized.activeToneId) || normalized.tones[0];

  const latestUploadTone = useMemo(() => {
    const activeUpload = uploadedTones.find((t) => t.id === normalized.activeToneId);
    return activeUpload || uploadedTones[uploadedTones.length - 1] || null;
  }, [uploadedTones, normalized.activeToneId]);

  useEffect(() => {
    let revoked = false;
    let url = '';
    if (!latestUploadTone || !localUploadIds.has(latestUploadTone.id)) {
      setUploadedPreviewUrl('');
      return undefined;
    }
    void loadUploadedToneBlob(latestUploadTone.id).then((blob) => {
      if (revoked || !blob) return;
      url = URL.createObjectURL(blob);
      setUploadedPreviewUrl(url);
    });
    return () => {
      revoked = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [latestUploadTone, localUploadIds]);

  useEffect(() => {
    const blob = renderSynthToneToWavBlob(
      {
        waveform: genWaveform,
        notes: genNotes.length > 0 ? genNotes : [880, 1174.66, 1318.51],
        noteDurationMs: genNoteDurationMs,
        stepGapMs: genStepGapMs,
      },
      { volume, repeats: 2, repeatGapMs: normalized.repeatGapMs },
    );
    const url = URL.createObjectURL(blob);
    setGeneratedWavUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [genWaveform, genNotes, genNoteDurationMs, genStepGapMs, volume, normalized.repeatGapMs]);

  const clearBarTimers = () => {
    barTimerRef.current.forEach((id) => window.clearTimeout(id));
    barTimerRef.current = [];
    if (barLoopTimerRef.current !== null) {
      window.clearTimeout(barLoopTimerRef.current);
      barLoopTimerRef.current = null;
    }
    setActiveBarIdx(-1);
  };

  const animateBarsForDuration = (
    notes: number[],
    stepGapMs: number,
    noteDurationMs: number,
    totalDurationSec: number,
    shouldLoop: boolean,
  ) => {
    clearBarTimers();
    if (notes.length === 0) return;
    const endAtMs = Date.now() + totalDurationSec * 1000;
    const cycleMs = Math.max(250, (notes.length - 1) * stepGapMs + noteDurationMs);
    const repeatGapMs = shouldLoop ? Math.max(0, normalized.repeatGapMs) : 0;

    const runCycle = () => {
      if (Date.now() >= endAtMs) {
        setActiveBarIdx(-1);
        return;
      }
      notes.forEach((_, idx) => {
        const delay = idx * stepGapMs;
        if (Date.now() + delay >= endAtMs) return;
        const id = window.setTimeout(() => {
          setActiveBarIdx(idx);
        }, delay);
        barTimerRef.current.push(id);
      });
      const clearId = window.setTimeout(() => {
        setActiveBarIdx(-1);
      }, Math.min(cycleMs, Math.max(50, endAtMs - Date.now())));
      barTimerRef.current.push(clearId);

      if (shouldLoop && Date.now() + cycleMs + repeatGapMs < endAtMs) {
        barLoopTimerRef.current = window.setTimeout(runCycle, cycleMs + repeatGapMs);
      }
    };

    runCycle();
  };

  const handleStopAllPreviews = () => {
    stopOrderAlertPlayback();
    clearBarTimers();
    if (genAudioRef.current) {
      genAudioRef.current.pause();
      genAudioRef.current.currentTime = 0;
    }
    if (uploadAudioRef.current) {
      uploadAudioRef.current.pause();
      uploadAudioRef.current.currentTime = 0;
    }
  };

  const persistSoundUpdate = async (next: OrderSoundConfig, okText: string) => {
    const clean = normalizeOrderSoundConfig(next);
    saveLocalOrderSoundConfig(clean);
    await onSaveConfig(clean);
    setStatusMsg({ kind: 'ok', text: okText });
  };

  const handleUploadFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|webm|aac)$/i.test(file.name)) {
      setStatusMsg({
        kind: 'err',
        text: hi
          ? 'कृपया केवल ऑडियो फ़ाइल (MP3, WAV, OGG, M4A, AAC) चुनें।'
          : 'Please choose a valid audio file (MP3, WAV, OGG, M4A, AAC).',
      });
      return;
    }
    if (file.size > getMaxUploadBytes()) {
      setStatusMsg({
        kind: 'err',
        text: hi ? 'ऑडियो फ़ाइल 8 MB से छोटी होनी चाहिए।' : 'Audio file must be smaller than 8 MB.',
      });
      return;
    }

    setUploadBusy(true);
    setStatusMsg(null);
    try {
      const toneId = `upload_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await saveUploadedToneBlob(toneId, file);
      setLocalUploadIds((prev) => {
        const next = new Set(prev);
        next.add(toneId);
        return next;
      });
      const cleanName = file.name.replace(/\.[^.]+$/, '').trim().slice(0, 50) || 'Uploaded Ringtone';
      const newTone: OrderToneItem = {
        id: toneId,
        name: cleanName,
        sourceType: 'upload',
        isBuiltIn: false,
        uploadFileName: file.name.slice(0, 120),
        uploadMimeType: (file.type || 'audio/mpeg').slice(0, 80),
        uploadSizeBytes: file.size,
      };
      const nextTones = [...normalized.tones.slice(0, 23), newTone];
      await persistSoundUpdate(
        {
          ...normalized,
          enabled: true,
          activeToneId: toneId,
          durationSeconds: durationSec,
          volume,
          tones: nextTones,
        },
        hi
          ? `"${cleanName}" अपलोड होकर सक्रिय हो गया!`
          : `"${cleanName}" uploaded and set as your active incoming order alert!`,
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch {
      setStatusMsg({
        kind: 'err',
        text: hi
          ? 'ऑडियो फ़ाइल सेव नहीं हो सकी। कृपया दोबारा प्रयास करें।'
          : 'Could not save the uploaded audio file. Please try again.',
      });
    } finally {
      setUploadBusy(false);
    }
  };

  const handleRemoveUpload = async (tone: OrderToneItem) => {
    setStatusMsg(null);
    if (playback.isPlaying && playback.toneId === tone.id) {
      stopOrderAlertPlayback();
    }
    await deleteUploadedToneBlob(tone.id);
    setLocalUploadIds((prev) => {
      const next = new Set(prev);
      next.delete(tone.id);
      return next;
    });
    const nextTones = normalized.tones.filter((t) => t.id !== tone.id);
    const fallbackId = nextTones[0]?.id || 'chime_classic';
    await persistSoundUpdate(
      {
        ...normalized,
        tones: nextTones.length > 0 ? nextTones : normalized.tones,
        activeToneId: normalized.activeToneId === tone.id ? fallbackId : normalized.activeToneId,
      },
      hi ? `"${tone.name}" हटाया गया।` : `"${tone.name}" removed.`,
    );
  };

  const handlePlayGenerator = () => {
    const notes = genNotes.length > 0 ? genNotes : [880, 1174.66, 1318.51];
    const previewSec = Math.max(1, Math.min(durationSec, 15));
    const tmpTone: OrderToneItem = {
      id: 'gen_preview',
      name: genName.trim() || 'Generated Preview',
      sourceType: 'synth',
      waveform: genWaveform,
      notes,
      noteDurationMs: genNoteDurationMs,
      stepGapMs: genStepGapMs,
    };
    if (genAudioRef.current) {
      genAudioRef.current.pause();
      genAudioRef.current.currentTime = 0;
    }
    animateBarsForDuration(notes, genStepGapMs, genNoteDurationMs, previewSec, normalized.loop);
    void startOrderAlertPlayback(normalized, {
      toneOverride: tmpTone,
      durationOverrideSec: previewSec,
      volumeOverride: volume,
      isPreview: true,
    });
  };

  const handleRandomGenerate = () => {
    const pattern = generateRandomRingtonePattern();
    setGenWaveform(pattern.waveform);
    setGenNotes(pattern.notes);
    setGenNoteDurationMs(pattern.noteDurationMs);
    setGenStepGapMs(pattern.stepGapMs);
    const previewTone: OrderToneItem = {
      id: 'gen_preview',
      name: genName.trim() || 'Generated Alert',
      sourceType: 'synth',
      ...pattern,
    };
    animateBarsForDuration(pattern.notes, pattern.stepGapMs, pattern.noteDurationMs, 4, false);
    void startOrderAlertPlayback(normalized, {
      toneOverride: previewTone,
      durationOverrideSec: 4,
      volumeOverride: volume,
      loopOverride: false,
      isPreview: true,
    });
  };

  const handleSaveGeneratedTone = async () => {
    const cleanName = genName.trim().slice(0, 60);
    if (!cleanName) {
      setStatusMsg({
        kind: 'err',
        text: hi ? 'कृपया जनरेट की गई रिंगटोन का नाम लिखें।' : 'Please enter a name for the generated ringtone.',
      });
      return;
    }
    setGenSaving(true);
    setStatusMsg(null);
    try {
      const toneId = `gen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const notes = genNotes.length > 0 ? genNotes : [880, 1174.66, 1318.51];
      const newTone: OrderToneItem = {
        id: toneId,
        name: cleanName,
        sourceType: 'synth',
        isBuiltIn: false,
        waveform: genWaveform,
        notes,
        noteDurationMs: genNoteDurationMs,
        stepGapMs: genStepGapMs,
      };
      const nextTones = [...normalized.tones.slice(0, 23), newTone];
      await persistSoundUpdate(
        {
          ...normalized,
          enabled: true,
          activeToneId: toneId,
          durationSeconds: durationSec,
          volume,
          tones: nextTones,
        },
        hi
          ? `"${cleanName}" सेव होकर ऑर्डर अलर्ट के लिए चालू हो गया!`
          : `"${cleanName}" saved and set as active order alert ringtone!`,
      );
    } finally {
      setGenSaving(false);
    }
  };

  const handleDownloadWav = () => {
    const blob = renderSynthToneToWavBlob(
      {
        waveform: genWaveform,
        notes: genNotes.length > 0 ? genNotes : [880, 1174.66, 1318.51],
        noteDurationMs: genNoteDurationMs,
        stepGapMs: genStepGapMs,
      },
      { volume, repeats: 2, repeatGapMs: normalized.repeatGapMs },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeSlug = (genName.trim() || 'order-ringtone').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.href = url;
    link.download = `${safeSlug}.wav`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatusMsg({
      kind: 'ok',
      text: hi ? '.WAV रिंगटोन फ़ाइल डाउनलोड हो गई।' : 'Generated .WAV ringtone downloaded.',
    });
  };

  const isGenPlaying = playback.isPlaying && playback.toneId === 'gen_preview';

  return (
    <section
      id="order-sound-config-section"
      className="pt-2 space-y-3 border-t border-stone-200"
    >
      {/* Top toggle row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-stone-900">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => onToggleEnabled(e.target.checked)}
            className="accent-emerald-800 w-3.5 h-3.5"
          />
          {hi
            ? 'नया ऑर्डर आने पर रिंगटोन और मैसेज अलर्ट बजाएँ'
            : 'Play Chime Sound & Message Toast on Incoming Orders'}
        </label>
        <div className="flex items-center gap-2">
          {activeTone && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-900">
              <Music className="w-3 h-3" />
              {hi ? 'सक्रिय:' : 'Active:'} {activeTone.name} ({durationSec}s)
            </span>
          )}
          <button
            type="button"
            onClick={onOpenFullManager}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-violet-50 border border-violet-300 text-violet-950 text-[11px] font-semibold hover:bg-violet-100 whitespace-nowrap"
          >
            <Music className="w-3.5 h-3.5" />
            {hi
              ? fullManagerOpen ? 'पूरी लाइब्रेरी बंद करें' : 'पूरी रिंगटोन लाइब्रेरी और टाइमर'
              : fullManagerOpen ? 'Hide Full Library' : 'Full Ringtone Library & Timer'}
          </button>
        </div>
      </div>

      {/* Side-by-side Audio File Upload + Custom Ringtone Preview Generator */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {/* Panel A: Audio File Upload */}
        <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-900 text-white flex items-center justify-center shrink-0">
                <Upload className="w-3.5 h-3.5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-stone-900">
                  {hi ? 'ऑडियो फ़ाइल अपलोड (MP3 / WAV / OGG / M4A)' : 'Upload Order Alert Audio File'}
                </h4>
                <p className="text-[11px] text-stone-500">
                  {hi
                    ? 'अधिकतम 8 MB — इस ब्राउज़र में तुरंत प्लेबैक के लिए सेव होती है'
                    : 'Max 8 MB (MP3, WAV, OGG, M4A) — stored locally for instant alert playback'}
                </p>
              </div>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm,.aac"
            onChange={(e) => void handleUploadFile(e.target.files?.[0])}
            className="hidden"
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void handleUploadFile(e.dataTransfer.files?.[0]);
            }}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`cursor-pointer rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
              dragging
                ? 'border-emerald-600 bg-emerald-50'
                : 'border-stone-300 bg-white hover:border-emerald-400 hover:bg-emerald-50/40'
            }`}
          >
            {uploadBusy ? (
              <div className="flex flex-col items-center gap-1.5 text-emerald-900">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span className="text-xs font-semibold">{hi ? 'अपलोड हो रहा है...' : 'Uploading audio...'}</span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1">
                <Upload className="w-5 h-5 text-emerald-800" />
                <span className="text-xs font-bold text-stone-800">
                  {hi
                    ? 'ऑडियो फ़ाइल यहाँ ड्रॉप करें या क्लिक करके चुनें'
                    : 'Drop audio file here or click to browse'}
                </span>
                <span className="text-[11px] text-stone-500">
                  {hi
                    ? 'अपलोड होते ही यह नया ऑर्डर अलर्ट रिंगटोन बन जाएगा'
                    : 'Uploaded file is previewable and immediately activated for new orders'}
                </span>
              </div>
            )}
          </div>

          {/* Uploaded Audio Files List */}
          {uploadedTones.length > 0 && (
            <div className="space-y-1.5">
              {uploadedTones.map((tone) => {
                const isActive = normalized.activeToneId === tone.id;
                const isPlaying = playback.isPlaying && playback.toneId === tone.id;
                const hasLocal = localUploadIds.has(tone.id);
                return (
                  <div
                    key={tone.id}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs ${
                      isActive ? 'bg-emerald-50 border-emerald-400' : 'bg-white border-stone-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-stone-900 truncate">
                        {tone.name}{' '}
                        {isActive && (
                          <span className="text-[10px] font-bold text-emerald-800">
                            • {hi ? 'सक्रिय' : 'Active'}
                          </span>
                        )}
                      </p>
                      <p className="text-[10px] text-stone-500 truncate">
                        {tone.uploadFileName} · {formatBytesCompact(tone.uploadSizeBytes)}
                        {!hasLocal ? (hi ? ' (इस डिवाइस पर उपलब्ध नहीं)' : ' (missing on this device)') : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (isPlaying) {
                            stopOrderAlertPlayback();
                          } else {
                            void startOrderAlertPlayback(normalized, {
                              toneOverride: tone,
                              durationOverrideSec: Math.min(durationSec, 15),
                              volumeOverride: volume,
                              isPreview: true,
                            });
                          }
                        }}
                        className={`p-1.5 rounded-md ${
                          isPlaying
                            ? 'bg-rose-700 text-white'
                            : 'bg-emerald-100 text-emerald-900 hover:bg-emerald-200'
                        }`}
                        title={isPlaying ? 'Stop' : 'Preview'}
                      >
                        {isPlaying ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                      </button>
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() =>
                            void persistSoundUpdate(
                              { ...normalized, activeToneId: tone.id },
                              hi ? `"${tone.name}" सक्रिय किया गया।` : `"${tone.name}" set as active.`,
                            )
                          }
                          className="px-2 py-1 rounded-md bg-stone-900 text-white text-[10px] font-bold hover:bg-stone-800"
                        >
                          {hi ? 'चुनें' : 'Use'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleRemoveUpload(tone)}
                        className="p-1.5 rounded-md text-rose-700 hover:bg-rose-50"
                        title={hi ? 'हटाएँ' : 'Remove'}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {uploadedPreviewUrl && latestUploadTone && (
            <div className="rounded-lg bg-white border border-emerald-200 p-2 space-y-1">
              <p className="text-[10px] font-semibold text-emerald-900 truncate">
                {hi ? 'अपलोड प्रीव्यू प्लेयर:' : 'Uploaded Audio Preview:'} {latestUploadTone.name}
              </p>
              <audio
                ref={uploadAudioRef}
                controls
                preload="metadata"
                src={uploadedPreviewUrl}
                className="w-full h-8"
              />
            </div>
          )}

          {/* Quick Timer & Volume controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-stone-200">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-stone-700">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-emerald-800" />
                  {hi ? 'अलर्ट समय (टाइमर)' : 'Alert Duration'}
                </span>
                <span className="font-mono font-bold">{durationSec}s</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {DURATION_PRESETS_SEC.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setDurationSec(sec)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                      durationSec === sec
                        ? 'bg-emerald-900 border-emerald-900 text-white'
                        : 'bg-white border-stone-300 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-stone-700">
                <span className="inline-flex items-center gap-1">
                  <Volume2 className="w-3 h-3 text-emerald-800" />
                  {hi ? 'आवाज़' : 'Volume'}
                </span>
                <span className="font-mono font-bold">{Math.round(volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                step={5}
                value={Math.round(volume * 100)}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="w-full accent-emerald-800"
              />
            </div>
          </div>
        </div>

        {/* Panel B: Custom Ringtone Preview Generator */}
        <div className="rounded-xl border border-violet-200 bg-violet-50/40 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-violet-800 text-white flex items-center justify-center shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-stone-900">
                  {hi ? 'कस्टम रिंगटोन प्रीव्यू जनरेटर' : 'Custom Ringtone Preview Generator'}
                </h4>
                <p className="text-[11px] text-stone-500">
                  {hi
                    ? 'प्रीसेट चुनें या रैंडम ट्यून बनाएँ, सुनें, .WAV डाउनलोड करें और सक्रिय करें'
                    : 'Generate from presets or random notes, preview live, download .WAV, or activate'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRandomGenerate}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-800 text-white text-[11px] font-bold hover:bg-violet-900"
            >
              <Shuffle className="w-3 h-3" />
              {hi ? 'रैंडम बनाएँ' : 'Randomize'}
            </button>
          </div>

          {/* Quick-Select Preset Categories & Presets */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label={hi ? 'रिंगटोन कैटेगरी' : 'Ringtone preset categories'}>
              {RINGTONE_PRESET_CATEGORIES.map((cat) => {
                const active = presetCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPresetCategory(cat.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                      active
                        ? 'bg-violet-800 text-white shadow-xs'
                        : 'bg-white/80 text-violet-900 border border-violet-200 hover:bg-violet-100'
                    }`}
                  >
                    {hi ? cat.labelHi : cat.label}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {RINGTONE_GENERATOR_PRESETS.filter(
                (p) => presetCategory === 'all' || p.category === presetCategory,
              ).map((preset) => {
                const isSelected = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setSelectedPresetId(preset.id);
                      setGenName(hi ? preset.labelHi : preset.label);
                      setGenWaveform(preset.waveform);
                      setGenNotes([...preset.notes]);
                      setGenNoteDurationMs(preset.noteDurationMs);
                      setGenStepGapMs(preset.stepGapMs);
                      animateBarsForDuration(preset.notes, preset.stepGapMs, preset.noteDurationMs, 4, false);
                      void startOrderAlertPlayback(normalized, {
                        toneOverride: {
                          id: 'gen_preview',
                          name: preset.label,
                          sourceType: 'synth',
                          waveform: preset.waveform,
                          notes: preset.notes,
                          noteDurationMs: preset.noteDurationMs,
                          stepGapMs: preset.stepGapMs,
                        },
                        durationOverrideSec: 4,
                        volumeOverride: volume,
                        loopOverride: false,
                        isPreview: true,
                      });
                    }}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                      isSelected
                        ? 'bg-violet-100 border-violet-600 text-violet-950 ring-1 ring-violet-400'
                        : 'bg-white border-violet-200 text-violet-950 hover:bg-violet-100'
                    }`}
                  >
                    {hi ? preset.labelHi : preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Visual Pitch Bar Preview */}
          <div className="bg-white rounded-lg border border-violet-200 p-2.5 space-y-2">
            <div className="flex items-end justify-center gap-1.5 h-14 px-2">
              {(genNotes.length > 0 ? genNotes : [880, 1174.66, 1318.51]).map((freq, idx) => {
                const heightPct = Math.max(20, Math.min(100, ((freq - 420) / 1700) * 100));
                const isLit = activeBarIdx === idx;
                return (
                  <button
                    key={`${freq}_${idx}`}
                    type="button"
                    onClick={() => {
                      playSingleNotePreview(freq, genWaveform, volume);
                      setGenNotes((prev) => prev.filter((_, i) => i !== idx));
                    }}
                    title={hi ? 'नोट हटाने के लिए क्लिक करें' : 'Click to remove note'}
                    className={`flex-1 max-w-[34px] rounded-t-md transition-all flex flex-col items-center justify-end pb-0.5 text-[9px] font-mono font-bold ${
                      isLit
                        ? 'bg-emerald-600 text-white scale-y-105'
                        : 'bg-violet-600/85 hover:bg-rose-600 text-white'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  >
                    {formatNotesLabel([freq])}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[10px] text-stone-500">
              <span className="font-mono truncate">
                {genWaveform} · {formatNotesLabel(genNotes)}
              </span>
              {genNotes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setGenNotes([])}
                  className="inline-flex items-center gap-0.5 text-rose-700 font-semibold hover:underline shrink-0"
                >
                  <X className="w-2.5 h-2.5" />
                  {hi ? 'साफ़ करें' : 'Clear'}
                </button>
              )}
            </div>
            {generatedWavUrl && (
              <div className="pt-1.5 border-t border-violet-100">
                <audio
                  ref={genAudioRef}
                  controls
                  preload="metadata"
                  src={generatedWavUrl}
                  className="w-full h-8"
                />
              </div>
            )}
          </div>

          {/* Note keypad */}
          <div className="flex flex-wrap gap-1">
            {MUSICAL_NOTE_PRESETS.map((n) => (
              <button
                key={n.label}
                type="button"
                onClick={() => {
                  playSingleNotePreview(n.freq, genWaveform, volume);
                  setGenNotes((prev) => (prev.length < 16 ? [...prev, n.freq] : prev));
                }}
                className="px-1.5 py-0.5 rounded bg-white border border-stone-300 text-[10px] font-mono font-bold text-stone-800 hover:bg-violet-100 hover:border-violet-400"
              >
                +{n.label}
              </button>
            ))}
          </div>

          {/* Name / Wave / Speed row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <input
              type="text"
              maxLength={60}
              value={genName}
              onChange={(e) => setGenName(e.target.value)}
              placeholder={hi ? 'ट्यून का नाम' : 'Ringtone name'}
              className="col-span-2 px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg text-xs"
            />
            <select
              value={genWaveform}
              onChange={(e) => setGenWaveform(e.target.value as OrderToneWaveform)}
              className="px-2 py-1.5 bg-white border border-stone-300 rounded-lg text-xs"
            >
              <option value="triangle">Chime</option>
              <option value="sine">Soft</option>
              <option value="square">Beep</option>
              <option value="sawtooth">Sharp</option>
            </select>
            <input
              type="number"
              min={50}
              max={600}
              step={10}
              value={genStepGapMs}
              onChange={(e) =>
                setGenStepGapMs(Math.min(600, Math.max(50, Number(e.target.value) || 110)))
              }
              title={hi ? 'नोट के बीच गति (ms)' : 'Tempo gap in ms'}
              className="px-2 py-1.5 bg-white border border-stone-300 rounded-lg text-xs font-mono"
            />
          </div>

          {/* Dedicated Gain / Volume Loudness Control */}
          <div className="rounded-lg bg-white border border-violet-200 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <label
                htmlFor="order-ringtone-gain-slider"
                className="inline-flex items-center gap-1.5 font-bold text-stone-800"
              >
                <Volume2 className="w-3.5 h-3.5 text-violet-800" />
                {hi ? 'प्लेबैक गेन / आवाज़ (Loudness)' : 'Playback Gain / Volume'}
              </label>
              <div className="flex items-center gap-1.5">
                <span className="font-mono font-bold text-violet-950 bg-violet-100 px-1.5 py-0.5 rounded">
                  {Math.round(volume * 100)}%
                </span>
                <span className="font-mono text-[10px] text-stone-500">
                  {volumeDbLabel}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void persistSoundUpdate(
                      { ...normalized, volume, durationSeconds: durationSec },
                      hi
                        ? `प्लेबैक गेन ${Math.round(volume * 100)}% सेव हो गया।`
                        : `Playback volume saved at ${Math.round(volume * 100)}%.`,
                    )
                  }
                  className="px-2 py-0.5 rounded bg-violet-100 hover:bg-violet-200 text-violet-950 text-[10px] font-bold border border-violet-300"
                >
                  {hi ? 'वॉल्यूम सेव' : 'Save Level'}
                </button>
              </div>
            </div>
            <input
              id="order-ringtone-gain-slider"
              type="range"
              min={5}
              max={100}
              step={5}
              value={Math.round(volume * 100)}
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              aria-label={hi ? 'रिंगटोन प्लेबैक गेन और आवाज़ स्तर' : 'Custom ringtone playback gain and volume'}
              className="w-full accent-violet-800 cursor-pointer"
            />
            <div className="flex flex-wrap items-center justify-between gap-1">
              {[
                { pct: 25, label: hi ? 'धीमा 25%' : 'Quiet 25%' },
                { pct: 50, label: hi ? 'सामान्य 50%' : 'Medium 50%' },
                { pct: 75, label: hi ? 'तेज़ 75%' : 'Loud 75%' },
                { pct: 100, label: hi ? 'फुल 100%' : 'Max 100%' },
              ].map((preset) => (
                <button
                  key={preset.pct}
                  type="button"
                  onClick={() => handleVolumeChange(preset.pct)}
                  className={`flex-1 min-w-[68px] px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                    Math.round(volume * 100) === preset.pct
                      ? 'bg-violet-800 border-violet-800 text-white'
                      : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-violet-50 hover:border-violet-300'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Live status indicator */}
          {playback.isPlaying && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-violet-900">
                <span className="truncate">
                  {hi
                    ? `बज रहा है: ${playback.toneName} (${playback.remainingSeconds}s बाकी)`
                    : `Playing: ${playback.toneName} (${playback.remainingSeconds}s remaining)`}
                </span>
              </div>
              <div className="w-full h-1.5 bg-violet-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-violet-700 transition-all duration-200"
                  style={{
                    width: `${
                      playback.totalSeconds > 0
                        ? Math.max(0, Math.min(100, (playback.remainingSeconds / playback.totalSeconds) * 100))
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Action buttons: dedicated Play & Stop controls */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handlePlayGenerator}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-violet-800 text-white hover:bg-violet-900"
              aria-label={hi ? 'कस्टम रिंगटोन प्रीव्यू चलाएँ' : 'Play custom ringtone preview'}
            >
              <Play className="w-3 h-3 fill-current" />
              {hi
                ? isGenPlaying ? 'फिर से चलाएँ' : 'प्ले प्रीव्यू'
                : isGenPlaying ? 'Replay' : 'Play'}
            </button>
            <button
              type="button"
              onClick={handleStopAllPreviews}
              disabled={!playback.isPlaying}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-700 text-white hover:bg-rose-800 disabled:bg-stone-200 disabled:text-stone-500 disabled:cursor-not-allowed"
              aria-label={hi ? 'रिंगटोन प्रीव्यू बंद करें' : 'Stop ringtone preview'}
            >
              <Square className="w-3 h-3 fill-current" />
              {hi ? 'स्टॉप' : 'Stop'}
            </button>
            <button
              type="button"
              onClick={handleDownloadWav}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-stone-300 text-stone-800 text-xs font-semibold hover:bg-stone-50"
            >
              <Download className="w-3.5 h-3.5" />
              .WAV
            </button>
            <button
              type="button"
              disabled={genSaving}
              onClick={() => void handleSaveGeneratedTone()}
              className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-bold hover:bg-emerald-950 disabled:opacity-60"
            >
              {genSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              {hi ? 'सेव व सक्रिय करें' : 'Save & Activate'}
            </button>
          </div>
        </div>
      </div>

      {statusMsg && (
        <p
          className={`text-xs font-semibold px-3 py-1.5 rounded-lg border ${
            statusMsg.kind === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {statusMsg.text}
        </p>
      )}
    </section>
  );
};
