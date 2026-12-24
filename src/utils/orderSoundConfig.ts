/**
 * Order-received ringtone library, custom melody/music manager,
 * IndexedDB audio blob store (keeps Firestore documents small),
 * and timed playback controller with live countdown updates.
 */

export type OrderToneWaveform = 'sine' | 'triangle' | 'square' | 'sawtooth';
export type OrderToneSourceType = 'synth' | 'url' | 'upload';

export interface OrderToneItem {
  id: string;
  name: string;
  sourceType: OrderToneSourceType;
  isBuiltIn?: boolean;
  // Synthesized melody options
  waveform?: OrderToneWaveform;
  notes?: number[];
  noteDurationMs?: number;
  stepGapMs?: number;
  // External HTTPS/HTTP audio URL option
  audioUrl?: string;
  // Uploaded local audio file metadata (binary blob stored in IndexedDB)
  uploadFileName?: string;
  uploadMimeType?: string;
  uploadSizeBytes?: number;
}

export interface OrderSoundConfig {
  enabled: boolean;
  activeToneId: string;
  /** How many seconds the ringtone keeps playing when an order arrives (1..120) */
  durationSeconds: number;
  /** Volume 0.05..1 */
  volume: number;
  /** Repeat the tune continuously until durationSeconds expires */
  loop: boolean;
  /** Pause in ms between repeats when loop is enabled (0..5000) */
  repeatGapMs: number;
  tones: OrderToneItem[];
}

export interface OrderSoundPlaybackState {
  isPlaying: boolean;
  toneId: string | null;
  toneName: string;
  totalSeconds: number;
  remainingSeconds: number;
  isPreview: boolean;
}

export const ORDER_SOUND_STORAGE_KEY = 'vb_order_sound_config_v1';
const IDB_NAME = 'vyaparbazaar_order_sounds_db';
const IDB_VERSION = 1;
const IDB_STORE = 'audioBlobs';
const MAX_TONES = 24;
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB local IndexedDB limit

export const MUSICAL_NOTE_PRESETS: Array<{ label: string; freq: number }> = [
  { label: 'C5', freq: 523.25 },
  { label: 'D5', freq: 587.33 },
  { label: 'E5', freq: 659.25 },
  { label: 'F5', freq: 698.46 },
  { label: 'G5', freq: 783.99 },
  { label: 'A5', freq: 880 },
  { label: 'B5', freq: 987.77 },
  { label: 'C6', freq: 1046.5 },
  { label: 'D6', freq: 1174.66 },
  { label: 'E6', freq: 1318.51 },
  { label: 'G6', freq: 1567.98 },
  { label: 'A6', freq: 1760 },
];

export const BUILT_IN_ORDER_TONES: OrderToneItem[] = [
  {
    id: 'chime_classic',
    name: 'Classic Retail Chime',
    sourceType: 'synth',
    isBuiltIn: true,
    waveform: 'triangle',
    notes: [880, 1174.66, 1318.51],
    noteDurationMs: 420,
    stepGapMs: 120,
  },
  {
    id: 'cash_register',
    name: 'Cash Register Cha-Ching',
    sourceType: 'synth',
    isBuiltIn: true,
    waveform: 'sine',
    notes: [987.77, 1318.51, 1567.98, 2093],
    noteDurationMs: 360,
    stepGapMs: 90,
  },
  {
    id: 'urgent_double_bell',
    name: 'Urgent Store Bell',
    sourceType: 'synth',
    isBuiltIn: true,
    waveform: 'triangle',
    notes: [1046.5, 1318.51, 1046.5, 1318.51, 1567.98],
    noteDurationMs: 240,
    stepGapMs: 110,
  },
  {
    id: 'soft_marimba',
    name: 'Soft Luxury Marimba',
    sourceType: 'synth',
    isBuiltIn: true,
    waveform: 'sine',
    notes: [523.25, 659.25, 783.99, 1046.5, 783.99],
    noteDurationMs: 340,
    stepGapMs: 130,
  },
  {
    id: 'digital_ping',
    name: 'Crisp Digital Alert',
    sourceType: 'synth',
    isBuiltIn: true,
    waveform: 'square',
    notes: [880, 880, 1318.51],
    noteDurationMs: 160,
    stepGapMs: 130,
  },
];

export const DURATION_PRESETS_SEC = [3, 5, 10, 15, 30, 60];

export function sanitizeAudioUrl(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
    return '';
  } catch {
    return '';
  }
}

export function createDefaultOrderSoundConfig(): OrderSoundConfig {
  return {
    enabled: true,
    activeToneId: BUILT_IN_ORDER_TONES[0].id,
    durationSeconds: 10,
    volume: 0.75,
    loop: true,
    repeatGapMs: 650,
    tones: BUILT_IN_ORDER_TONES.map((t) => ({ ...t, notes: t.notes ? [...t.notes] : undefined })),
  };
}

function clamp(num: number, min: number, max: number, fallback: number): number {
  const parsed = Number(num);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function sanitizeToneItem(raw: Partial<OrderToneItem>, fallbackIndex = 0): OrderToneItem {
  const sourceType: OrderToneSourceType =
    raw.sourceType === 'url' || raw.sourceType === 'upload' ? raw.sourceType : 'synth';
  const safeId =
    String(raw.id || `tone_${Date.now()}_${fallbackIndex}`)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 64) || `tone_${fallbackIndex}`;
  const safeName = String(raw.name || 'Custom Tune').trim().slice(0, 60) || 'Custom Tune';

  if (sourceType === 'url') {
    return {
      id: safeId,
      name: safeName,
      sourceType: 'url',
      isBuiltIn: false,
      audioUrl: sanitizeAudioUrl(raw.audioUrl),
    };
  }

  if (sourceType === 'upload') {
    return {
      id: safeId,
      name: safeName,
      sourceType: 'upload',
      isBuiltIn: false,
      uploadFileName: String(raw.uploadFileName || 'custom-audio').slice(0, 120),
      uploadMimeType: String(raw.uploadMimeType || 'audio/mpeg').slice(0, 80),
      uploadSizeBytes: Math.round(clamp(raw.uploadSizeBytes ?? 0, 0, MAX_UPLOAD_BYTES, 0)),
    };
  }

  const waveform: OrderToneWaveform =
    raw.waveform === 'sine' ||
    raw.waveform === 'square' ||
    raw.waveform === 'sawtooth' ||
    raw.waveform === 'triangle'
      ? raw.waveform
      : 'triangle';
  const rawNotes = Array.isArray(raw.notes) ? raw.notes : [880, 1174.66, 1318.51];
  const notes = rawNotes
    .map((n) => Math.round(clamp(Number(n), 120, 4000, 880) * 100) / 100)
    .slice(0, 16);

  return {
    id: safeId,
    name: safeName,
    sourceType: 'synth',
    isBuiltIn: Boolean(raw.isBuiltIn),
    waveform,
    notes: notes.length > 0 ? notes : [880, 1174.66, 1318.51],
    noteDurationMs: Math.round(clamp(raw.noteDurationMs ?? 380, 60, 1200, 380)),
    stepGapMs: Math.round(clamp(raw.stepGapMs ?? 120, 40, 1000, 120)),
  };
}

export function normalizeOrderSoundConfig(raw?: Partial<OrderSoundConfig> | null): OrderSoundConfig {
  const def = createDefaultOrderSoundConfig();
  if (!raw || typeof raw !== 'object') return def;

  const tonesRaw = Array.isArray(raw.tones) ? raw.tones.slice(0, MAX_TONES) : def.tones;
  const tones =
    tonesRaw.length > 0
      ? tonesRaw.map((t, idx) => sanitizeToneItem(t || {}, idx))
      : def.tones;

  const activeToneId =
    typeof raw.activeToneId === 'string' && tones.some((t) => t.id === raw.activeToneId)
      ? raw.activeToneId
      : tones[0].id;

  return {
    enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : def.enabled,
    activeToneId,
    durationSeconds: Math.round(clamp(raw.durationSeconds ?? def.durationSeconds, 1, 120, def.durationSeconds)),
    volume: Math.round(clamp(raw.volume ?? def.volume, 0.05, 1, def.volume) * 100) / 100,
    loop: raw.loop !== undefined ? Boolean(raw.loop) : def.loop,
    repeatGapMs: Math.round(clamp(raw.repeatGapMs ?? def.repeatGapMs, 0, 5000, def.repeatGapMs)),
    tones,
  };
}

export function loadLocalOrderSoundConfig(): OrderSoundConfig {
  try {
    const raw = window.localStorage.getItem(ORDER_SOUND_STORAGE_KEY);
    if (!raw) return createDefaultOrderSoundConfig();
    return normalizeOrderSoundConfig(JSON.parse(raw) as Partial<OrderSoundConfig>);
  } catch {
    return createDefaultOrderSoundConfig();
  }
}

export function saveLocalOrderSoundConfig(cfg: OrderSoundConfig): void {
  try {
    window.localStorage.setItem(ORDER_SOUND_STORAGE_KEY, JSON.stringify(normalizeOrderSoundConfig(cfg)));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatNotesLabel(notes?: number[]): string {
  if (!notes || notes.length === 0) return 'A5 · D6 · E6';
  return notes
    .map((freq) => {
      const closest = MUSICAL_NOTE_PRESETS.reduce((best, item) =>
        Math.abs(item.freq - freq) < Math.abs(best.freq - freq) ? item : best,
      );
      return Math.abs(closest.freq - freq) <= 12 ? closest.label : `${Math.round(freq)}Hz`;
    })
    .join(' · ');
}

export function formatBytesCompact(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getMaxUploadBytes(): number {
  return MAX_UPLOAD_BYTES;
}

/* ---------------- IndexedDB Storage for Uploaded Music/Ringtones ---------------- */

function openSoundDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function saveUploadedToneBlob(toneId: string, blob: Blob): Promise<void> {
  const db = await openSoundDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, toneId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to store audio'));
    });
  } finally {
    db.close();
  }
}

export async function loadUploadedToneBlob(toneId: string): Promise<Blob | null> {
  try {
    const db = await openSoundDb();
    try {
      return await new Promise<Blob | null>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(toneId);
        req.onsuccess = () => resolve((req.result as Blob | undefined) || null);
        req.onerror = () => reject(req.error || new Error('Failed to read audio'));
      });
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function deleteUploadedToneBlob(toneId: string): Promise<void> {
  try {
    const db = await openSoundDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(toneId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Failed to delete audio'));
      });
    } finally {
      db.close();
    }
  } catch {
    // Ignore cleanup errors
  }
}

export async function listUploadedToneIds(): Promise<Set<string>> {
  try {
    const db = await openSoundDb();
    try {
      return await new Promise<Set<string>>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).getAllKeys();
        req.onsuccess = () => resolve(new Set((req.result as IDBValidKey[]).map(String)));
        req.onerror = () => reject(req.error || new Error('Failed to list audio'));
      });
    } finally {
      db.close();
    }
  } catch {
    return new Set();
  }
}

/* ---------------- Live Timed Playback Engine ---------------- */

type PlaybackListener = (state: OrderSoundPlaybackState) => void;

const IDLE_STATE: OrderSoundPlaybackState = {
  isPlaying: false,
  toneId: null,
  toneName: '',
  totalSeconds: 0,
  remainingSeconds: 0,
  isPreview: false,
};

let activeState: OrderSoundPlaybackState = IDLE_STATE;
const listeners = new Set<PlaybackListener>();

let activeAudioCtx: AudioContext | null = null;
let activeMasterGain: GainNode | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeStopTimer: number | null = null;
let activeLoopTimer: number | null = null;
let activeTickTimer: number | null = null;
let activeSessionToken = 0;

function emitPlaybackState(next: OrderSoundPlaybackState): void {
  activeState = next;
  listeners.forEach((fn) => {
    try {
      fn(next);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function getOrderSoundPlaybackState(): OrderSoundPlaybackState {
  return activeState;
}

export function subscribeOrderSoundPlayback(listener: PlaybackListener): () => void {
  listeners.add(listener);
  listener(activeState);
  return () => {
    listeners.delete(listener);
  };
}

export function stopOrderAlertPlayback(): void {
  activeSessionToken += 1;

  if (activeStopTimer !== null) {
    window.clearTimeout(activeStopTimer);
    activeStopTimer = null;
  }
  if (activeLoopTimer !== null) {
    window.clearTimeout(activeLoopTimer);
    activeLoopTimer = null;
  }
  if (activeTickTimer !== null) {
    window.clearInterval(activeTickTimer);
    activeTickTimer = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
      activeAudioEl.src = '';
    } catch {
      // Ignore pause errors
    }
    activeAudioEl = null;
  }
  if (activeObjectUrl) {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {
      // Ignore revoke errors
    }
    activeObjectUrl = null;
  }
  if (activeMasterGain) {
    try {
      activeMasterGain.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    activeMasterGain = null;
  }
  if (activeAudioCtx) {
    try {
      void activeAudioCtx.close();
    } catch {
      // Ignore close errors
    }
    activeAudioCtx = null;
  }

  if (activeState.isPlaying) {
    emitPlaybackState(IDLE_STATE);
  }
}

/**
 * Updates loudness (0.05..1) immediately on any currently playing ringtone or preview.
 */
export function setLiveOrderAlertVolume(nextVolume: number): void {
  const safeVol = clamp(nextVolume, 0.05, 1, 0.75);
  if (activeAudioEl) {
    try {
      activeAudioEl.volume = safeVol;
    } catch {
      // Ignore volume assignment errors
    }
  }
  if (activeAudioCtx && activeMasterGain) {
    try {
      activeMasterGain.gain.setTargetAtTime(safeVol, activeAudioCtx.currentTime, 0.02);
    } catch {
      // Ignore scheduling errors
    }
  }
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function playSynthSequenceOnce(
  ctx: AudioContext,
  tone: OrderToneItem,
  volume: number,
  destination?: AudioNode,
): number {
  const notes = tone.notes && tone.notes.length > 0 ? tone.notes : [880, 1174.66, 1318.51];
  const noteDurSec = Math.max(0.06, Math.min(1.2, (tone.noteDurationMs ?? 380) / 1000));
  const stepGapSec = Math.max(0.04, Math.min(1.0, (tone.stepGapMs ?? 120) / 1000));
  const wave: OscillatorType = tone.waveform || 'triangle';
  // When routed through masterGain, keep per-note peak normalized so masterGain scales loudness cleanly
  const peakGain = destination ? 0.34 : Math.max(0.02, Math.min(0.45, volume * 0.34));
  const outNode: AudioNode = destination || ctx.destination;
  const startBase = ctx.currentTime + 0.01;

  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t0 = startBase + idx * stepGapSec;
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.0008, t0);
    gain.gain.exponentialRampToValueAtTime(peakGain, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + noteDurSec);
    osc.connect(gain);
    gain.connect(outNode);
    osc.start(t0);
    osc.stop(t0 + noteDurSec + 0.04);
  });

  const totalSeqMs = Math.max(
    250,
    Math.round(((notes.length - 1) * stepGapSec + noteDurSec) * 1000),
  );
  return totalSeqMs;
}

export function playSingleNotePreview(freq: number, waveform: OrderToneWaveform = 'triangle', volume = 0.7): void {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = waveform;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    const peak = Math.max(0.02, Math.min(0.4, volume * 0.3));
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(peak, ctx.currentTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.3);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 450);
  } catch {
    // Ignore autoplay errors
  }
}

export interface StartPlaybackOptions {
  toneOverride?: OrderToneItem;
  durationOverrideSec?: number;
  volumeOverride?: number;
  loopOverride?: boolean;
  repeatGapOverrideMs?: number;
  isPreview?: boolean;
}

function startSynthFallbackLoop(
  sessionToken: number,
  tone: OrderToneItem,
  volume: number,
  loop: boolean,
  repeatGapMs: number,
  endAtMs: number,
): void {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) {
    stopOrderAlertPlayback();
    return;
  }

  let ctx: AudioContext;
  try {
    ctx = new AudioCtx();
  } catch {
    stopOrderAlertPlayback();
    return;
  }
  activeAudioCtx = ctx;
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(clamp(volume, 0.05, 1, 0.75), ctx.currentTime);
  masterGain.connect(ctx.destination);
  activeMasterGain = masterGain;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }

  const runCycle = () => {
    if (sessionToken !== activeSessionToken || !activeAudioCtx) return;
    if (Date.now() >= endAtMs) {
      stopOrderAlertPlayback();
      return;
    }
    const seqMs = playSynthSequenceOnce(ctx, tone, volume, masterGain);
    if (!loop) {
      activeLoopTimer = window.setTimeout(() => {
        if (sessionToken === activeSessionToken) stopOrderAlertPlayback();
      }, Math.min(seqMs + 80, Math.max(0, endAtMs - Date.now())));
      return;
    }
    const nextDelay = seqMs + Math.max(0, repeatGapMs);
    activeLoopTimer = window.setTimeout(runCycle, nextDelay);
  };

  runCycle();
}

export async function startOrderAlertPlayback(
  configInput?: Partial<OrderSoundConfig> | null,
  options?: StartPlaybackOptions,
): Promise<void> {
  const cfg = configInput ? normalizeOrderSoundConfig(configInput) : loadLocalOrderSoundConfig();
  const tone =
    options?.toneOverride ||
    cfg.tones.find((t) => t.id === cfg.activeToneId) ||
    cfg.tones[0] ||
    BUILT_IN_ORDER_TONES[0];

  const totalSeconds = Math.round(
    clamp(options?.durationOverrideSec ?? cfg.durationSeconds, 1, 120, 10),
  );
  const volume = clamp(options?.volumeOverride ?? cfg.volume, 0.05, 1, 0.75);
  const loop = options?.loopOverride ?? cfg.loop;
  const repeatGapMs = Math.round(clamp(options?.repeatGapOverrideMs ?? cfg.repeatGapMs, 0, 5000, 650));

  stopOrderAlertPlayback();
  const sessionToken = activeSessionToken;
  const endAtMs = Date.now() + totalSeconds * 1000;

  emitPlaybackState({
    isPlaying: true,
    toneId: tone.id,
    toneName: tone.name,
    totalSeconds,
    remainingSeconds: totalSeconds,
    isPreview: Boolean(options?.isPreview),
  });

  // Countdown ticker
  activeTickTimer = window.setInterval(() => {
    if (sessionToken !== activeSessionToken) return;
    const rem = Math.max(0, Math.ceil((endAtMs - Date.now()) / 1000));
    emitPlaybackState({
      isPlaying: rem > 0,
      toneId: tone.id,
      toneName: tone.name,
      totalSeconds,
      remainingSeconds: rem,
      isPreview: Boolean(options?.isPreview),
    });
    if (rem <= 0) {
      stopOrderAlertPlayback();
    }
  }, 250);

  // Hard timer cutoff strictly matching durationSeconds
  activeStopTimer = window.setTimeout(() => {
    if (sessionToken === activeSessionToken) {
      stopOrderAlertPlayback();
    }
  }, totalSeconds * 1000);

  // Resolve audio source for url / upload tones
  let mediaSrc: string | null = null;
  if (tone.sourceType === 'upload') {
    const blob = await loadUploadedToneBlob(tone.id);
    if (sessionToken !== activeSessionToken) return;
    if (blob) {
      activeObjectUrl = URL.createObjectURL(blob);
      mediaSrc = activeObjectUrl;
    }
  } else if (tone.sourceType === 'url') {
    const safeUrl = sanitizeAudioUrl(tone.audioUrl);
    if (safeUrl) mediaSrc = safeUrl;
  }

  if (mediaSrc) {
    try {
      const audio = new Audio(mediaSrc);
      audio.volume = volume;
      audio.preload = 'auto';
      audio.loop = loop && repeatGapMs === 0;
      activeAudioEl = audio;

      audio.onended = () => {
        if (sessionToken !== activeSessionToken) return;
        if (!loop) {
          stopOrderAlertPlayback();
          return;
        }
        if (Date.now() >= endAtMs) {
          stopOrderAlertPlayback();
          return;
        }
        if (repeatGapMs > 0) {
          activeLoopTimer = window.setTimeout(() => {
            if (sessionToken !== activeSessionToken || !activeAudioEl) return;
            if (Date.now() >= endAtMs) {
              stopOrderAlertPlayback();
              return;
            }
            activeAudioEl.currentTime = 0;
            void activeAudioEl.play().catch(() => {
              startSynthFallbackLoop(
                sessionToken,
                BUILT_IN_ORDER_TONES[0],
                volume,
                loop,
                repeatGapMs,
                endAtMs,
              );
            });
          }, repeatGapMs);
        }
      };

      audio.onerror = () => {
        if (sessionToken !== activeSessionToken) return;
        activeAudioEl = null;
        startSynthFallbackLoop(
          sessionToken,
          BUILT_IN_ORDER_TONES[0],
          volume,
          loop,
          repeatGapMs,
          endAtMs,
        );
      };

      await audio.play();
      return;
    } catch {
      if (sessionToken !== activeSessionToken) return;
      activeAudioEl = null;
    }
  }

  // Default synthesized playback (or reliable fallback when custom file/URL unavailable)
  const synthTone = tone.sourceType === 'synth' ? tone : BUILT_IN_ORDER_TONES[0];
  startSynthFallbackLoop(sessionToken, synthTone, volume, loop, repeatGapMs, endAtMs);
}

/* ---------------- Custom Ringtone Generator & WAV Exporter ---------------- */

export type RingtonePresetCategory = 'all' | 'retail' | 'urgent' | 'soft' | 'digital';

export const RINGTONE_PRESET_CATEGORIES: Array<{
  id: RingtonePresetCategory;
  label: string;
  labelHi: string;
}> = [
  { id: 'all', label: 'All', labelHi: 'सभी' },
  { id: 'retail', label: 'Retail & Cash', labelHi: 'रिटेल व कैश' },
  { id: 'urgent', label: 'Urgent', labelHi: 'तेज़ अलर्ट' },
  { id: 'soft', label: 'Soft & VIP', labelHi: 'सॉफ्ट व VIP' },
  { id: 'digital', label: 'Digital', labelHi: 'डिजिटल' },
];

export interface RingtoneGeneratorPreset {
  id: string;
  category: Exclude<RingtonePresetCategory, 'all'>;
  label: string;
  labelHi: string;
  waveform: OrderToneWaveform;
  notes: number[];
  noteDurationMs: number;
  stepGapMs: number;
}

export const RINGTONE_GENERATOR_PRESETS: RingtoneGeneratorPreset[] = [
  // Retail & Cash
  {
    id: 'cash_ding',
    category: 'retail',
    label: 'Cash Register',
    labelHi: 'कैश रजिस्टर',
    waveform: 'sine',
    notes: [987.77, 1318.51, 1567.98, 2093],
    noteDurationMs: 360,
    stepGapMs: 85,
  },
  {
    id: 'counter_bell',
    category: 'retail',
    label: 'Counter Ding',
    labelHi: 'काउंटर बेल',
    waveform: 'triangle',
    notes: [1318.51, 1567.98, 1318.51],
    noteDurationMs: 340,
    stepGapMs: 130,
  },
  {
    id: 'coin_drop',
    category: 'retail',
    label: 'Coin Drop',
    labelHi: 'कॉइन ड्रॉप',
    waveform: 'sine',
    notes: [1174.66, 1567.98, 1760, 2093],
    noteDurationMs: 220,
    stepGapMs: 75,
  },
  // Urgent Alerts
  {
    id: 'urgent_bell',
    category: 'urgent',
    label: 'Urgent Bell',
    labelHi: 'तेज़ बेल',
    waveform: 'triangle',
    notes: [1046.5, 1318.51, 1046.5, 1318.51, 1567.98, 1760],
    noteDurationMs: 200,
    stepGapMs: 95,
  },
  {
    id: 'double_alarm',
    category: 'urgent',
    label: 'Double Alarm',
    labelHi: 'डबल अलार्म',
    waveform: 'sawtooth',
    notes: [1318.51, 1760, 1318.51, 1760],
    noteDurationMs: 180,
    stepGapMs: 105,
  },
  {
    id: 'rush_ring',
    category: 'urgent',
    label: 'Rush Alert',
    labelHi: 'फास्ट ऑर्डर अलर्ट',
    waveform: 'square',
    notes: [1046.5, 1567.98, 1046.5, 1567.98, 1760],
    noteDurationMs: 140,
    stepGapMs: 90,
  },
  // Soft & VIP
  {
    id: 'vip_chime',
    category: 'soft',
    label: 'VIP Chime',
    labelHi: 'VIP चाइम',
    waveform: 'triangle',
    notes: [659.25, 783.99, 987.77, 1318.51, 1567.98],
    noteDurationMs: 420,
    stepGapMs: 130,
  },
  {
    id: 'soft_marimba',
    category: 'soft',
    label: 'Soft Marimba',
    labelHi: 'सॉफ्ट मरिम्बा',
    waveform: 'sine',
    notes: [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5],
    noteDurationMs: 320,
    stepGapMs: 120,
  },
  {
    id: 'warm_harp',
    category: 'soft',
    label: 'Warm Harp',
    labelHi: 'वार्म हार्प',
    waveform: 'sine',
    notes: [523.25, 659.25, 783.99, 987.77, 1318.51],
    noteDurationMs: 460,
    stepGapMs: 110,
  },
  // Digital & Modern
  {
    id: 'retro_beep',
    category: 'digital',
    label: 'Retro Beep',
    labelHi: 'रेट्रो बीप',
    waveform: 'square',
    notes: [880, 1174.66, 880, 1567.98],
    noteDurationMs: 150,
    stepGapMs: 110,
  },
  {
    id: 'app_pop',
    category: 'digital',
    label: 'App Pop',
    labelHi: 'ऐप पॉप',
    waveform: 'triangle',
    notes: [587.33, 880, 1174.66],
    noteDurationMs: 190,
    stepGapMs: 85,
  },
  {
    id: 'modern_pulse',
    category: 'digital',
    label: 'Modern Pulse',
    labelHi: 'मॉडर्न पल्स',
    waveform: 'square',
    notes: [659.25, 987.77, 1318.51, 987.77],
    noteDurationMs: 160,
    stepGapMs: 100,
  },
];

export function generateRandomRingtonePattern(
  preferredWaveform?: OrderToneWaveform,
): {
  waveform: OrderToneWaveform;
  notes: number[];
  noteDurationMs: number;
  stepGapMs: number;
} {
  const pentatonicPool = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98];
  const waves: OrderToneWaveform[] = ['triangle', 'sine', 'square', 'sawtooth'];
  const waveform = preferredWaveform || waves[Math.floor(Math.random() * 2)]; // favor pleasant triangle/sine
  const length = 4 + Math.floor(Math.random() * 4); // 4..7 notes
  const notes: number[] = [];
  for (let i = 0; i < length; i += 1) {
    const pick = pentatonicPool[Math.floor(Math.random() * pentatonicPool.length)];
    notes.push(pick);
  }
  // End on a resolving higher note
  if (notes[notes.length - 1] < 880) {
    notes[notes.length - 1] = 1046.5;
  }
  const noteDurationMs = [220, 280, 340, 400][Math.floor(Math.random() * 4)];
  const stepGapMs = [90, 110, 130, 160][Math.floor(Math.random() * 4)];
  return { waveform, notes, noteDurationMs, stepGapMs };
}

function sampleWaveform(type: OrderToneWaveform, phase: number): number {
  const p = phase - Math.floor(phase);
  switch (type) {
    case 'triangle':
      return p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4;
    case 'square':
      return p < 0.5 ? 0.6 : -0.6;
    case 'sawtooth':
      return (2 * p - 1) * 0.7;
    case 'sine':
    default:
      return Math.sin(2 * Math.PI * p);
  }
}

/**
 * Renders a synthesized order tone directly into a downloadable 16-bit mono PCM WAV Blob.
 */
export function renderSynthToneToWavBlob(
  tone: Pick<OrderToneItem, 'waveform' | 'notes' | 'noteDurationMs' | 'stepGapMs'>,
  options?: { volume?: number; repeats?: number; repeatGapMs?: number },
): Blob {
  const sampleRate = 22050;
  const wave: OrderToneWaveform = tone.waveform || 'triangle';
  const notes = tone.notes && tone.notes.length > 0 ? tone.notes : [880, 1174.66, 1318.51];
  const noteDurSec = Math.max(0.06, Math.min(1.2, (tone.noteDurationMs ?? 360) / 1000));
  const stepGapSec = Math.max(0.04, Math.min(1.0, (tone.stepGapMs ?? 120) / 1000));
  const repeats = Math.max(1, Math.min(8, Math.round(options?.repeats ?? 1)));
  const repeatGapSec = Math.max(0, Math.min(3, (options?.repeatGapMs ?? 450) / 1000));
  const peakAmp = Math.max(0.1, Math.min(0.85, (options?.volume ?? 0.75) * 0.65));

  const cycleDurSec = (notes.length - 1) * stepGapSec + noteDurSec;
  const totalDurSec = repeats * cycleDurSec + (repeats - 1) * repeatGapSec + 0.08;
  const totalSamples = Math.max(1, Math.ceil(totalDurSec * sampleRate));
  const mix = new Float32Array(totalSamples);

  for (let r = 0; r < repeats; r += 1) {
    const cycleStartSec = r * (cycleDurSec + repeatGapSec);
    notes.forEach((freq, idx) => {
      const startSample = Math.floor((cycleStartSec + idx * stepGapSec) * sampleRate);
      const durSamples = Math.floor(noteDurSec * sampleRate);
      const attackSamples = Math.max(1, Math.floor(0.015 * sampleRate));
      for (let i = 0; i < durSamples; i += 1) {
        const pos = startSample + i;
        if (pos >= totalSamples) break;
        const env =
          i < attackSamples
            ? i / attackSamples
            : Math.pow(1 - (i - attackSamples) / Math.max(1, durSamples - attackSamples), 1.8);
        const phase = (i / sampleRate) * freq;
        mix[pos] += sampleWaveform(wave, phase) * env * peakAmp;
      }
    });
  }

  // Write RIFF/WAVE header + 16-bit PCM samples
  const dataSize = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < totalSamples; i += 1) {
    const clamped = Math.max(-1, Math.min(1, mix[i]));
    view.setInt16(offset, Math.round(clamped * 32767), true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

