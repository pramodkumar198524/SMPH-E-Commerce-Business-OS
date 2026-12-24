import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  Languages,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  Navigation,
  Power,
  Search,
  Send,
  Settings2,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { AiHubConfig, AiHubTab } from '../types/commerce';
import {
  AI_HUB_TRANSLATE_LANGUAGES,
  AI_HUB_VOICE_OPTIONS,
  resolveAiHubConfig,
  resolveVoiceSelection,
  getFirstEnabledAiTab,
  speakWithCustomVoice,
  stopBrowserSpeech,
} from '../utils/aiHubConfig';
import { float32ToPcm16Base64, Pcm24kPlayer } from '../utils/pcmAudio';
import { AiHubSettingsCard } from './AiHubSettingsCard';

interface TranscriptLine {
  id: string;
  speaker: 'you' | 'ai';
  text: string;
}

interface MapsPlace {
  name?: string;
  url: string;
  reviewSnippets?: string[];
}

interface VyaparAiHubModalProps {
  open: boolean;
  initialTab?: AiHubTab;
  config?: AiHubConfig;
  isAdmin?: boolean;
  onSaveConfig?: (next: AiHubConfig) => Promise<void>;
  onClose: () => void;
}

export function VyaparAiHubModal({
  open,
  initialTab = 'voice',
  config,
  isAdmin = false,
  onSaveConfig,
  onClose,
}: VyaparAiHubModalProps) {
  const cfg = useMemo(() => resolveAiHubConfig(config), [config]);

  const [tab, setTab] = useState<AiHubTab>(initialTab);
  const [editMode, setEditMode] = useState(false);

  // Shared live audio session refs (never rely on stale closures in onaudioprocess)
  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playerRef = useRef<Pcm24kPlayer | null>(null);
  const sessionActiveRef = useRef<boolean>(false);

  // Voice chat state
  const [voiceSelection, setVoiceSelection] = useState<string>(cfg.defaultVoice);
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [voiceError, setVoiceError] = useState('');
  const [voiceLog, setVoiceLog] = useState<TranscriptLine[]>([]);
  const [voiceTextDraft, setVoiceTextDraft] = useState('');

  // Live Translate state
  const [targetLang, setTargetLang] = useState<string>(cfg.defaultTargetLang);
  const [translateVoice, setTranslateVoice] = useState<string>(cfg.defaultTranslateVoice);
  const [translateStatus, setTranslateStatus] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [translateError, setTranslateError] = useState('');
  const [translateLog, setTranslateLog] = useState<TranscriptLine[]>([]);

  // Maps Grounding state
  const [mapsQuery, setMapsQuery] = useState('');
  const [mapsLoading, setMapsLoading] = useState(false);
  const [mapsError, setMapsError] = useState('');
  const [mapsAnswer, setMapsAnswer] = useState('');
  const [mapsPlaces, setMapsPlaces] = useState<MapsPlace[]>([]);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locLoading, setLocLoading] = useState(false);

  // Read aloud state
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  // Sync defaults when opening modal or config changes
  useEffect(() => {
    if (open) {
      const nextTab = getFirstEnabledAiTab(cfg, initialTab);
      if (nextTab) setTab(nextTab);
      setEditMode(false);
    }
  }, [initialTab, open]);

  useEffect(() => {
    setVoiceSelection(cfg.defaultVoice);
    setTranslateVoice(cfg.defaultTranslateVoice);
    setTargetLang(cfg.defaultTargetLang);
    const currentEnabled =
      (tab === 'voice' && cfg.voiceEnabled) ||
      (tab === 'translate' && cfg.translateEnabled) ||
      (tab === 'maps' && cfg.mapsEnabled);
    if (!currentEnabled) {
      const fallback = getFirstEnabledAiTab(cfg);
      if (fallback) setTab(fallback);
    }
  }, [cfg, tab]);

  const stopLiveSession = () => {
    sessionActiveRef.current = false;
    stopBrowserSpeech();
    setSpeakingId(null);
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (inputCtxRef.current && inputCtxRef.current.state !== 'closed') {
      void inputCtxRef.current.close().catch(() => {});
    }
    inputCtxRef.current = null;
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    playerRef.current?.close();
    playerRef.current = null;
    setVoiceStatus('idle');
    setTranslateStatus('idle');
  };

  useEffect(() => {
    if (!open) {
      stopLiveSession();
    }
    return () => {
      stopLiveSession();
    };
  }, [open]);

  const handleSwitchTab = (next: AiHubTab) => {
    setEditMode(false);
    if (next !== tab) {
      stopLiveSession();
      setTab(next);
    }
  };

  const handleToggleEditMode = () => {
    if (!editMode) stopLiveSession();
    setEditMode((prev) => !prev);
  };

  const handleReadAloud = (id: string, text: string, voiceKey: string) => {
    if (speakingId === id) {
      stopBrowserSpeech();
      setSpeakingId(null);
      return;
    }
    const resolved = resolveVoiceSelection(voiceKey, cfg.customVoices);
    setSpeakingId(id);
    const ok = speakWithCustomVoice(text, resolved.customProfile, () => setSpeakingId(null));
    if (!ok) setSpeakingId(null);
  };

  const appendTranscript = (
    setter: React.Dispatch<React.SetStateAction<TranscriptLine[]>>,
    speaker: 'you' | 'ai',
    chunk: string,
  ) => {
    const clean = chunk;
    if (!clean) return;
    setter((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.speaker === speaker && last.text.length < 400) {
        return [
          ...prev.slice(0, -1),
          { ...last, text: `${last.text}${clean}` },
        ];
      }
      return [
        ...prev.slice(-29),
        { id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, speaker, text: clean },
      ];
    });
  };

  const startLiveAudio = async (mode: 'voice' | 'translate') => {
    if (!cfg.enabled) return;
    if (mode === 'voice' && !cfg.voiceEnabled) return;
    if (mode === 'translate' && !cfg.translateEnabled) return;

    stopLiveSession();
    const setStatus = mode === 'voice' ? setVoiceStatus : setTranslateStatus;
    const setError = mode === 'voice' ? setVoiceError : setTranslateError;
    const setLog = mode === 'voice' ? setVoiceLog : setTranslateLog;

    setError('');
    setStatus('connecting');

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone access is not supported in this browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const resolvedVoice = resolveVoiceSelection(
        mode === 'voice' ? voiceSelection : translateVoice,
        cfg.customVoices,
      );
      const params = new URLSearchParams();
      if (mode === 'voice') {
        params.set('voice', resolvedVoice.baseVoice === 'mirror' ? 'Zephyr' : resolvedVoice.baseVoice);
        if (cfg.voiceSystemPrompt.trim()) {
          params.set('prompt', cfg.voiceSystemPrompt.trim().slice(0, 600));
        }
        if (resolvedVoice.styleInstruction.trim()) {
          params.set('style', resolvedVoice.styleInstruction.trim().slice(0, 240));
        }
      } else {
        params.set('target', targetLang);
        params.set('voice', resolvedVoice.baseVoice);
      }

      const wsPath = mode === 'voice' ? '/ws/live-voice' : '/ws/live-translate';
      const ws = new WebSocket(`${proto}//${window.location.host}${wsPath}?${params.toString()}`);
      wsRef.current = ws;

      const player = new Pcm24kPlayer();
      playerRef.current = player;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as {
            ready?: boolean;
            audio?: string;
            inputTranscript?: string;
            outputTranscript?: string;
            interrupted?: boolean;
            error?: string;
            closed?: boolean;
          };
          if (msg.error) {
            setError(msg.error);
            stopLiveSession();
            return;
          }
          if (msg.ready) {
            setStatus('live');
            sessionActiveRef.current = true;
          }
          if (msg.inputTranscript) {
            appendTranscript(setLog, 'you', msg.inputTranscript);
          }
          if (msg.outputTranscript) {
            appendTranscript(setLog, 'ai', msg.outputTranscript);
          }
          if (msg.audio) {
            player.enqueue(msg.audio);
          }
          if (msg.interrupted) {
            player.interrupt();
          }
          if (msg.closed) {
            stopLiveSession();
          }
        } catch {
          // ignore invalid frame
        }
      };

      ws.onerror = () => {
        setError('Live connection failed. Check your network and try again.');
        stopLiveSession();
      };

      ws.onclose = () => {
        if (sessionActiveRef.current) {
          stopLiveSession();
        }
      };

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const inputCtx = new AudioCtx({ sampleRate: 16000 });
      inputCtxRef.current = inputCtx;
      const source = inputCtx.createMediaStreamSource(stream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      source.connect(processor);
      processor.connect(inputCtx.destination);

      processor.onaudioprocess = (e) => {
        if (!sessionActiveRef.current || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
          return;
        }
        const pcmBase64 = float32ToPcm16Base64(e.inputBuffer.getChannelData(0));
        wsRef.current.send(JSON.stringify({ audio: pcmBase64 }));
      };
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Unable to start microphone session.';
      setError(msg);
      stopLiveSession();
    }
  };

  const handleSendVoiceText = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = voiceTextDraft.trim();
    if (!txt || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ text: txt }));
    setVoiceLog((prev) => [
      ...prev.slice(-29),
      { id: `t_${Date.now()}`, speaker: 'you', text: txt },
    ]);
    setVoiceTextDraft('');
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setMapsError('Geolocation is not supported in this browser.');
      return;
    }
    setLocLoading(true);
    setMapsError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocLoading(false);
      },
      () => {
        setMapsError('Could not access your GPS location. You can still search by city name.');
        setLocLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleMapsSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = mapsQuery.trim();
    if (!q || !cfg.enabled || !cfg.mapsEnabled) return;
    setMapsLoading(true);
    setMapsError('');
    setMapsAnswer('');
    setMapsPlaces([]);

    try {
      const res = await fetch('/api/maps/grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          ...(cfg.mapsSystemPrompt.trim() ? { systemPrompt: cfg.mapsSystemPrompt.trim() } : {}),
          ...(userCoords ? { latitude: userCoords.lat, longitude: userCoords.lng } : {}),
        }),
      });
      const data = (await res.json()) as {
        text?: string;
        places?: MapsPlace[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      setMapsAnswer(data.text || '');
      setMapsPlaces(Array.isArray(data.places) ? data.places : []);
    } catch (error: unknown) {
      setMapsError(
        error instanceof Error ? error.message : 'Unable to fetch Google Maps data.',
      );
    } finally {
      setMapsLoading(false);
    }
  };

  if (!open) return null;

  const visibleTabs = [
    cfg.voiceEnabled ? ({ id: 'voice', label: 'Voice Chat', icon: Mic } as const) : null,
    cfg.translateEnabled ? ({ id: 'translate', label: 'Live Translate', icon: Languages } as const) : null,
    cfg.mapsEnabled ? ({ id: 'maps', label: 'Nearby Maps', icon: MapPin } as const) : null,
  ].filter(Boolean) as Array<{ id: AiHubTab; label: string; icon: React.ComponentType<{ className?: string }> }>;

  const activeVoiceProfile = resolveVoiceSelection(voiceSelection, cfg.customVoices).customProfile;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <div className="flex max-h-[92dvh] w-full max-w-full flex-col overflow-hidden rounded-t-2xl border border-zinc-200 bg-white shadow-2xl sm:max-w-xl sm:rounded-2xl lg:max-w-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-950 px-3 py-3 text-white sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-xs font-semibold sm:text-sm">{cfg.title}</h2>
              <p className="hidden truncate text-[11px] text-zinc-400 sm:block">{cfg.subtitle}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {isAdmin && onSaveConfig && (
              <button
                type="button"
                onClick={handleToggleEditMode}
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 text-[11px] font-semibold transition sm:px-2.5 ${
                  editMode
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                }`}
                title="ON/OFF, Edit Labels & Custom Voices"
                data-testid="ai-hub-edit-toggle"
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{editMode ? 'Back to Hub' : 'Edit / Voice'}</span>
                <span className="sm:hidden">{editMode ? 'Back' : 'Edit'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                stopLiveSession();
                onClose();
              }}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tab Bar (hidden in edit mode) */}
        {!editMode && cfg.enabled && visibleTabs.length > 0 && (
          <div className="flex overflow-x-auto no-scrollbar border-b border-zinc-200 bg-zinc-50 px-2 pt-1.5 sm:px-3 sm:pt-2">
            {visibleTabs.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSwitchTab(t.id)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? 'border-emerald-600 text-emerald-700'
                      : 'border-transparent text-zinc-500 hover:text-zinc-800'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4">
          {editMode && isAdmin && onSaveConfig ? (
            <AiHubSettingsCard
              config={cfg}
              isAdmin={isAdmin}
              compact
              onSaveConfig={onSaveConfig}
            />
          ) : !cfg.enabled || visibleTabs.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-6 py-12 text-center">
              <Power className="mb-2 h-8 w-8 text-zinc-400" />
              <p className="text-sm font-semibold text-zinc-900">
                {!cfg.enabled
                  ? 'Voice Assistant, Live Translate & Maps is Turned OFF'
                  : 'All Modules Are Currently Turned OFF'}
              </p>
              <p className="mt-1 max-w-sm text-xs text-zinc-500">
                {isAdmin
                  ? 'Click Edit / Voice above or visit Business OS → Settings to turn modules back ON.'
                  : 'The store owner has temporarily disabled this feature.'}
              </p>
              {isAdmin && onSaveConfig && (
                <button
                  type="button"
                  onClick={() => setEditMode(true)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  Open Controls &amp; Custom Voices
                </button>
              )}
            </div>
          ) : (
            <>
              {tab === 'voice' && cfg.voiceEnabled && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Volume2 className="h-4 w-4 text-zinc-500" />
                      <label className="text-xs font-medium text-zinc-700">Voice</label>
                      <select
                        value={voiceSelection}
                        disabled={voiceStatus !== 'idle'}
                        onChange={(e) => setVoiceSelection(e.target.value)}
                        className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs disabled:opacity-60"
                      >
                        <optgroup label="Built-in Voices">
                          {AI_HUB_VOICE_OPTIONS.map((v) => (
                            <option key={v} value={v}>
                              {v}
                            </option>
                          ))}
                        </optgroup>
                        {cfg.customVoices.length > 0 && (
                          <optgroup label="Custom Voices">
                            {cfg.customVoices.map((cv) => (
                              <option key={cv.id} value={`custom:${cv.id}`}>
                                ★ {cv.label} ({cv.baseVoice})
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>

                      {activeVoiceProfile && (
                        <button
                          type="button"
                          onClick={() =>
                            handleReadAloud(
                              'voice-preview',
                              activeVoiceProfile.sampleText ||
                                `Namaste! Main ${activeVoiceProfile.label} hoon.`,
                              voiceSelection,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                        >
                          {speakingId === 'voice-preview' ? (
                            <Square className="h-2.5 w-2.5" />
                          ) : (
                            <Volume2 className="h-3 w-3" />
                          )}
                          {speakingId === 'voice-preview' ? 'Stop' : 'Test'}
                        </button>
                      )}
                    </div>

                    {voiceStatus === 'idle' ? (
                      <button
                        type="button"
                        onClick={() => void startLiveAudio('voice')}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Mic className="h-3.5 w-3.5" />
                        Start Voice Call
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopLiveSession}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        {voiceStatus === 'connecting' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <MicOff className="h-3.5 w-3.5" />
                        )}
                        {voiceStatus === 'connecting' ? 'Connecting...' : 'End Call'}
                      </button>
                    )}
                  </div>

                  {activeVoiceProfile?.styleInstruction && (
                    <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 px-3 py-1.5 text-[11px] text-emerald-900">
                      <span className="font-semibold">Custom Voice Style:</span>{' '}
                      {activeVoiceProfile.styleInstruction}
                    </div>
                  )}

                  {voiceError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {voiceError}
                    </div>
                  )}

                  <div className="min-h-[210px] max-h-[300px] space-y-2 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-3">
                    {voiceLog.length === 0 ? (
                      <div className="flex h-44 flex-col items-center justify-center text-center text-xs text-zinc-500">
                        <Mic className="mb-2 h-7 w-7 text-zinc-300" />
                        <p className="font-medium text-zinc-700">
                          {voiceStatus === 'live'
                            ? 'Listening — speak in Hindi, Hinglish, or English!'
                            : cfg.voiceWelcomeText}
                        </p>
                        <p className="mt-1 text-[11px] text-zinc-400">
                          Ask about GST billing, order tracking, Khata reminders, or stock checks.
                        </p>
                      </div>
                    ) : (
                      voiceLog.map((line) => (
                        <div
                          key={line.id}
                          className={`rounded-lg px-3 py-2 text-xs ${
                            line.speaker === 'you'
                              ? 'ml-8 bg-zinc-100 text-zinc-800'
                              : 'mr-8 bg-emerald-50 text-emerald-950'
                          }`}
                        >
                          <div className="mb-0.5 flex items-center justify-between">
                            <span className="text-[10px] font-semibold uppercase text-zinc-400">
                              {line.speaker === 'you' ? 'You' : activeVoiceProfile?.label || 'VyaparBazaar'}
                            </span>
                            {line.speaker === 'ai' && (
                              <button
                                type="button"
                                onClick={() => handleReadAloud(line.id, line.text, voiceSelection)}
                                className="inline-flex items-center gap-0.5 text-[10px] font-medium text-emerald-700 hover:text-emerald-900"
                                title="Read aloud with selected custom voice"
                              >
                                {speakingId === line.id ? (
                                  <Square className="h-2.5 w-2.5" />
                                ) : (
                                  <Volume2 className="h-3 w-3" />
                                )}
                                {speakingId === line.id ? 'Stop' : 'Speak'}
                              </button>
                            )}
                          </div>
                          {line.text}
                        </div>
                      ))
                    )}
                  </div>

                  {voiceStatus === 'live' && (
                    <form onSubmit={handleSendVoiceText} className="flex gap-2">
                      <input
                        type="text"
                        value={voiceTextDraft}
                        onChange={(e) => setVoiceTextDraft(e.target.value)}
                        placeholder="Or type a message while speaking..."
                        className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-zinc-900 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Send
                      </button>
                    </form>
                  )}
                </div>
              )}

              {tab === 'translate' && cfg.translateEnabled && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                        Translate Into
                      </label>
                      <select
                        value={targetLang}
                        disabled={translateStatus !== 'idle'}
                        onChange={(e) => setTargetLang(e.target.value)}
                        className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs disabled:opacity-60"
                      >
                        {AI_HUB_TRANSLATE_LANGUAGES.map((l) => (
                          <option key={l.code} value={l.code}>
                            {l.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-zinc-600">
                        Output Voice
                      </label>
                      <select
                        value={translateVoice}
                        disabled={translateStatus !== 'idle'}
                        onChange={(e) => setTranslateVoice(e.target.value)}
                        className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs disabled:opacity-60"
                      >
                        <option value="mirror">Mirror Speaker Voice</option>
                        <optgroup label="Built-in Voices">
                          {AI_HUB_VOICE_OPTIONS.map((v) => (
                            <option key={v} value={v}>
                              Preset: {v}
                            </option>
                          ))}
                        </optgroup>
                        {cfg.customVoices.length > 0 && (
                          <optgroup label="Custom Voices">
                            {cfg.customVoices.map((cv) => (
                              <option key={cv.id} value={`custom:${cv.id}`}>
                                ★ {cv.label} ({cv.baseVoice})
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>

                    <div className="flex items-end sm:col-span-2 lg:col-span-1">
                      {translateStatus === 'idle' ? (
                        <button
                          type="button"
                          onClick={() => void startLiveAudio('translate')}
                          className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <Languages className="h-3.5 w-3.5" />
                          Start Interpreter
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={stopLiveSession}
                          className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                          {translateStatus === 'connecting' ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <MicOff className="h-3.5 w-3.5" />
                          )}
                          {translateStatus === 'connecting' ? 'Connecting...' : 'Stop'}
                        </button>
                      )}
                    </div>
                  </div>

                  {translateError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {translateError}
                    </div>
                  )}

                  <div className="min-h-[210px] max-h-[300px] space-y-2 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-3">
                    {translateLog.length === 0 ? (
                      <div className="flex h-44 flex-col items-center justify-center text-center text-xs text-zinc-500">
                        <Languages className="mb-2 h-7 w-7 text-zinc-300" />
                        <p className="font-medium text-zinc-700">
                          {translateStatus === 'live'
                            ? 'Listening — speak naturally for instant voice translation!'
                            : cfg.translateHelperText}
                        </p>
                        <p className="mt-1 text-[11px] text-zinc-400">
                          Live 16kHz PCM speech-to-speech translation with transcripts.
                        </p>
                      </div>
                    ) : (
                      translateLog.map((line) => (
                        <div
                          key={line.id}
                          className={`rounded-lg px-3 py-2 text-xs ${
                            line.speaker === 'you'
                              ? 'bg-zinc-100 text-zinc-800'
                              : 'bg-blue-50 text-blue-950'
                          }`}
                        >
                          <div className="mb-0.5 flex items-center justify-between">
                            <span className="text-[10px] font-semibold uppercase text-zinc-400">
                              {line.speaker === 'you' ? 'Heard' : 'Translated'}
                            </span>
                            {line.speaker === 'ai' && (
                              <button
                                type="button"
                                onClick={() => handleReadAloud(line.id, line.text, translateVoice)}
                                className="inline-flex items-center gap-0.5 text-[10px] font-medium text-blue-700 hover:text-blue-900"
                              >
                                {speakingId === line.id ? (
                                  <Square className="h-2.5 w-2.5" />
                                ) : (
                                  <Volume2 className="h-3 w-3" />
                                )}
                                {speakingId === line.id ? 'Stop' : 'Speak'}
                              </button>
                            )}
                          </div>
                          {line.text}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {tab === 'maps' && cfg.mapsEnabled && (
                <div className="space-y-4">
                  <form onSubmit={handleMapsSearch} className="space-y-2">
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <div className="relative flex-1 min-w-0">
                        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                        <input
                          type="text"
                          value={mapsQuery}
                          onChange={(e) => setMapsQuery(e.target.value)}
                          placeholder={cfg.mapsPlaceholder}
                          className="w-full rounded-lg border border-zinc-300 py-2 pr-3 pl-8 text-xs"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={mapsLoading || !mapsQuery.trim()}
                        className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 sm:w-auto"
                      >
                        {mapsLoading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <MapPin className="h-3.5 w-3.5" />
                        )}
                        Search
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
                      <button
                        type="button"
                        onClick={handleUseMyLocation}
                        disabled={locLoading}
                        className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-medium text-zinc-700 hover:bg-zinc-100"
                      >
                        <Navigation className="h-3 w-3 text-emerald-600" />
                        {locLoading
                          ? 'Detecting GPS...'
                          : userCoords
                            ? `GPS Active (${userCoords.lat.toFixed(3)}, ${userCoords.lng.toFixed(3)})`
                            : 'Use My GPS Location'}
                      </button>
                      <span>Grounded with live Google Maps place data</span>
                    </div>
                  </form>

                  {mapsError && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {mapsError}
                    </div>
                  )}

                  {mapsAnswer && (
                    <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
                          Maps Guide Answer
                        </span>
                        <button
                          type="button"
                          onClick={() => handleReadAloud('maps-answer', mapsAnswer, voiceSelection)}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-zinc-700 hover:bg-zinc-100"
                        >
                          {speakingId === 'maps-answer' ? (
                            <Square className="h-2.5 w-2.5 text-rose-600" />
                          ) : (
                            <Volume2 className="h-3 w-3 text-emerald-700" />
                          )}
                          {speakingId === 'maps-answer' ? 'Stop' : 'Read Aloud'}
                        </button>
                      </div>
                      <p className="text-xs leading-relaxed whitespace-pre-wrap text-zinc-800">
                        {mapsAnswer}
                      </p>
                    </div>
                  )}

                  {mapsPlaces.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">
                        Google Maps Sources ({mapsPlaces.length})
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {mapsPlaces.map((p) => (
                          <a
                            key={p.url}
                            href={p.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group rounded-xl border border-zinc-200 bg-white p-3 transition hover:border-emerald-300 hover:bg-emerald-50/30"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-zinc-900 group-hover:text-emerald-800">
                                {p.name || 'View on Google Maps'}
                              </p>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-400 group-hover:text-emerald-600" />
                            </div>
                            {p.reviewSnippets && p.reviewSnippets.length > 0 && (
                              <p className="mt-1 line-clamp-2 text-[11px] text-zinc-500">
                                &ldquo;{p.reviewSnippets[0]}&rdquo;
                              </p>
                            )}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
