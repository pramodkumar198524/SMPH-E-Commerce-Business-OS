import React, { useEffect, useState } from 'react';
import {
  Check,
  Edit3,
  Languages,
  Loader2,
  MapPin,
  Mic,
  Play,
  Plus,
  Power,
  RotateCcw,
  Save,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { AiHubBaseVoice, AiHubConfig, AiHubTab, CustomVoiceProfile } from '../types/commerce';
import {
  AI_HUB_TRANSLATE_LANGUAGES,
  AI_HUB_VOICE_OPTIONS,
  DEFAULT_AI_HUB_CONFIG,
  resolveAiHubConfig,
  sanitizeCustomVoice,
  speakWithCustomVoice,
  stopBrowserSpeech,
} from '../utils/aiHubConfig';
import { CollapsibleGroup } from './CollapsibleGroup';

interface AiHubSettingsCardProps {
  config: AiHubConfig;
  isAdmin: boolean;
  compact?: boolean;
  onSaveConfig: (next: AiHubConfig) => Promise<void>;
  onOpenHub?: (tab?: AiHubTab) => void;
}

const EMPTY_VOICE_DRAFT = (): CustomVoiceProfile => ({
  id: `cv_${Date.now().toString(36)}`,
  label: '',
  baseVoice: 'Zephyr',
  styleInstruction: '',
  browserVoiceUri: '',
  rate: 1,
  pitch: 1,
  sampleText: 'Namaste! Main VyaparBazaar ka aapka custom voice assistant hoon.',
});

export function AiHubSettingsCard({
  config,
  isAdmin,
  compact = false,
  onSaveConfig,
  onOpenHub,
}: AiHubSettingsCardProps) {
  const [draft, setDraft] = useState<AiHubConfig>(() => resolveAiHubConfig(config));
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [errorNotice, setErrorNotice] = useState('');

  // Custom voice editor state
  const [voiceFormOpen, setVoiceFormOpen] = useState(false);
  const [voicesGroupOpen, setVoicesGroupOpen] = useState(false);
  const [editingVoiceId, setEditingVoiceId] = useState<string | null>(null);
  const [voiceDraft, setVoiceDraft] = useState<CustomVoiceProfile>(EMPTY_VOICE_DRAFT);
  const [browserVoices, setBrowserVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [testingVoiceId, setTestingVoiceId] = useState<string | null>(null);

  useEffect(() => {
    setDraft(resolveAiHubConfig(config));
  }, [config]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const loadVoices = () => {
      try {
        const list = window.speechSynthesis.getVoices();
        const seen = new Set<string>();
        const unique = list.filter((v) => {
          const id = `${v.voiceURI}|${v.name}|${v.lang}`;
          if (seen.has(id)) return false;
          seen.add(id);
          return true;
        });
        const sorted = unique.sort((a, b) => {
          const aScore = /^hi/i.test(a.lang) ? 0 : /^en-IN/i.test(a.lang) ? 1 : /^en/i.test(a.lang) ? 2 : 3;
          const bScore = /^hi/i.test(b.lang) ? 0 : /^en-IN/i.test(b.lang) ? 1 : /^en/i.test(b.lang) ? 2 : 3;
          return aScore - bScore || a.name.localeCompare(b.name);
        });
        setBrowserVoices(sorted);
      } catch {
        // ignore
      }
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
      stopBrowserSpeech();
    };
  }, []);

  const flashSaved = (msg: string) => {
    setSavedNotice(msg);
    setErrorNotice('');
    window.setTimeout(() => setSavedNotice(''), 2800);
  };

  const persistConfig = async (nextRaw: AiHubConfig, message = 'Voice & Maps settings saved.') => {
    if (!isAdmin) return;
    setSaving(true);
    setErrorNotice('');
    try {
      const cleaned = resolveAiHubConfig(nextRaw);
      await onSaveConfig(cleaned);
      setDraft(cleaned);
      flashSaved(message);
    } catch (err) {
      setErrorNotice(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickToggle = async (
    field: 'enabled' | 'voiceEnabled' | 'translateEnabled' | 'mapsEnabled',
  ) => {
    const next = { ...draft, [field]: !draft[field] };
    setDraft(next);
    if (isAdmin) {
      await persistConfig(
        next,
        field === 'enabled'
          ? next.enabled
            ? 'Voice & Maps system turned ON.'
            : 'Voice & Maps system turned OFF.'
          : 'Module setting updated.',
      );
    }
  };

  const handleStartAddVoice = () => {
    setEditingVoiceId(null);
    setVoiceDraft(EMPTY_VOICE_DRAFT());
    setVoiceFormOpen(true);
    setVoicesGroupOpen(true);
  };

  const handleStartEditVoice = (cv: CustomVoiceProfile) => {
    setEditingVoiceId(cv.id);
    setVoiceDraft({ ...cv });
    setVoiceFormOpen(true);
    setVoicesGroupOpen(true);
  };

  const handleSaveVoiceProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = voiceDraft.label.trim();
    if (!label) {
      setErrorNotice('Please enter a name for the custom voice.');
      return;
    }
    const cleanProfile = sanitizeCustomVoice({
      ...voiceDraft,
      id: editingVoiceId || `cv_${Date.now().toString(36)}`,
      label,
    });
    const exists = draft.customVoices.some((cv) => cv.id === cleanProfile.id);
    if (!exists && draft.customVoices.length >= 10) {
      setErrorNotice('You can save up to 10 custom voices.');
      return;
    }
    const nextVoices = exists
      ? draft.customVoices.map((cv) => (cv.id === cleanProfile.id ? cleanProfile : cv))
      : [...draft.customVoices, cleanProfile];
    const nextConfig: AiHubConfig = { ...draft, customVoices: nextVoices };
    setVoiceFormOpen(false);
    setEditingVoiceId(null);
    await persistConfig(
      nextConfig,
      exists ? `Updated custom voice "${cleanProfile.label}".` : `Added custom voice "${cleanProfile.label}".`,
    );
  };

  const handleDeleteVoiceProfile = async (id: string) => {
    const nextVoices = draft.customVoices.filter((cv) => cv.id !== id);
    const customKey = `custom:${id}`;
    const nextConfig: AiHubConfig = {
      ...draft,
      customVoices: nextVoices,
      defaultVoice: draft.defaultVoice === customKey ? 'Zephyr' : draft.defaultVoice,
      defaultTranslateVoice:
        draft.defaultTranslateVoice === customKey ? 'mirror' : draft.defaultTranslateVoice,
    };
    await persistConfig(nextConfig, 'Custom voice removed.');
  };

  const handleTestVoice = (profile: CustomVoiceProfile, testKey: string) => {
    if (testingVoiceId === testKey) {
      stopBrowserSpeech();
      setTestingVoiceId(null);
      return;
    }
    setTestingVoiceId(testKey);
    const sample =
      profile.sampleText?.trim() ||
      `Namaste! Main ${profile.label || profile.baseVoice} hoon. VyaparBazaar mein aapka swagat hai.`;
    const ok = speakWithCustomVoice(sample, profile, () => setTestingVoiceId(null));
    if (!ok) {
      setTestingVoiceId(null);
      setErrorNotice('Speech preview is not supported in this browser.');
    }
  };

  const handleResetDefaults = () => {
    setDraft({ ...DEFAULT_AI_HUB_CONFIG, customVoices: draft.customVoices });
    setErrorNotice('');
    setSavedNotice('Defaults loaded. Click Save Settings to apply.');
  };

  const activeCount = [draft.voiceEnabled, draft.translateEnabled, draft.mapsEnabled].filter(Boolean).length;

  return (
    <div className="w-full min-w-0 space-y-3">
      {!compact && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50/70 px-3.5 py-2.5">
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                draft.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
              }`}
            >
              {draft.enabled ? `ON · ${activeCount}/3 modules` : 'OFF'}
            </span>
            <span className="text-[11px] text-stone-500">
              {draft.customVoices.length} custom voice{draft.customVoices.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenHub && draft.enabled && (
              <button
                type="button"
                onClick={() => onOpenHub(draft.defaultTab)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100"
              >
                <Play className="h-3.5 w-3.5 text-emerald-700" />
                Open Live Hub
              </button>
            )}
            <button
              type="button"
              disabled={!isAdmin || saving}
              onClick={() => void handleQuickToggle('enabled')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
                draft.enabled
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'bg-stone-200 text-stone-700 hover:bg-stone-300'
              }`}
              data-testid="ai-hub-master-toggle"
            >
              <Power className="h-3.5 w-3.5" />
              {draft.enabled ? 'System ON' : 'System OFF'}
            </button>
          </div>
        </div>
      )}

      {savedNotice && (
        <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}
      {errorNotice && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
          {errorNotice}
        </div>
      )}

      {/* Group 1: ON / OFF Module Switches */}
      <CollapsibleGroup
        title="ON / OFF Module Controls"
        subtitle="Turn the full system or individual Voice, Translate & Maps tabs ON or OFF"
        badge={draft.enabled ? `${activeCount}/3 ON` : 'OFF'}
        badgeTone={draft.enabled ? 'emerald' : 'rose'}
        icon={Power}
        compact
        defaultOpen
      >
        <div className="space-y-2.5">
          {compact && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-stone-900">
                  Master System Power
                </p>
                <p className="text-[11px] text-stone-500">
                  Turn OFF to hide the floating button from the storefront
                </p>
              </div>
              <button
                type="button"
                disabled={!isAdmin || saving}
                onClick={() => void handleQuickToggle('enabled')}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${
                  draft.enabled
                    ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                    : 'bg-stone-200 text-stone-700 hover:bg-stone-300'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                {draft.enabled ? 'ON' : 'OFF'}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                {
                  key: 'voiceEnabled' as const,
                  title: 'Voice Chat',
                  desc: 'Live speech in Hindi, Hinglish & English',
                  icon: Mic,
                },
                {
                  key: 'translateEnabled' as const,
                  title: 'Live Translate',
                  desc: '13-language voice-to-voice interpreter',
                  icon: Languages,
                },
                {
                  key: 'mapsEnabled' as const,
                  title: 'Nearby Maps',
                  desc: 'Google Maps lookup for markets & couriers',
                  icon: MapPin,
                },
              ] as const
            ).map((mod) => {
              const Icon = mod.icon;
              const isOn = draft[mod.key];
              return (
                <div
                  key={mod.key}
                  className={`flex items-start justify-between gap-2 rounded-xl border p-3 transition ${
                    isOn && draft.enabled
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-stone-200 bg-stone-50/60'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isOn && draft.enabled ? 'text-emerald-700' : 'text-stone-400'
                        }`}
                      />
                      <span className="truncate text-xs font-semibold text-stone-900">
                        {mod.title}
                      </span>
                    </div>
                    <p className="text-[11px] leading-snug text-stone-500">{mod.desc}</p>
                  </div>
                  <button
                    type="button"
                    disabled={!isAdmin || saving}
                    onClick={() => void handleQuickToggle(mod.key)}
                    className={`shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-60 ${
                      isOn
                        ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                        : 'bg-stone-200 text-stone-700 hover:bg-stone-300'
                    }`}
                  >
                    {isOn ? 'ON' : 'OFF'}
                  </button>
                </div>
              );
            })}
          </div>

          {!draft.enabled && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
              System is OFF — the floating button is hidden for shoppers. Turn it back ON anytime from Business OS → Settings.
            </p>
          )}
        </div>
      </CollapsibleGroup>

      {/* Group 2: Labels & Default Options */}
      <CollapsibleGroup
        title="Edit Labels & Default Options"
        subtitle="Button label, popup title, default tab, language & default voices"
        icon={Edit3}
        compact
        defaultOpen={false}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-stone-600">
              Floating Button Label
            </label>
            <input
              type="text"
              maxLength={32}
              value={draft.buttonLabel}
              onChange={(e) => setDraft((p) => ({ ...p, buttonLabel: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-stone-600">
              Default Open Tab
            </label>
            <select
              value={draft.defaultTab}
              onChange={(e) => setDraft((p) => ({ ...p, defaultTab: e.target.value as AiHubTab }))}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
            >
              <option value="voice">Voice Chat</option>
              <option value="translate">Live Translate</option>
              <option value="maps">Nearby Maps</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-stone-600">
              Default Translate Language
            </label>
            <select
              value={draft.defaultTargetLang}
              onChange={(e) => setDraft((p) => ({ ...p, defaultTargetLang: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
            >
              {AI_HUB_TRANSLATE_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-stone-600">
              Default Voice Chat Voice
            </label>
            <select
              value={draft.defaultVoice}
              onChange={(e) => setDraft((p) => ({ ...p, defaultVoice: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
            >
              <optgroup label="Built-in Voices">
                {AI_HUB_VOICE_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </optgroup>
              {draft.customVoices.length > 0 && (
                <optgroup label="Custom Voices">
                  {draft.customVoices.map((cv) => (
                    <option key={cv.id} value={`custom:${cv.id}`}>
                      {cv.label} ({cv.baseVoice})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-stone-600">
              Default Translate Output Voice
            </label>
            <select
              value={draft.defaultTranslateVoice}
              onChange={(e) => setDraft((p) => ({ ...p, defaultTranslateVoice: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
            >
              <option value="mirror">Mirror Speaker Voice</option>
              <optgroup label="Built-in Voices">
                {AI_HUB_VOICE_OPTIONS.map((v) => (
                  <option key={v} value={v}>
                    Preset: {v}
                  </option>
                ))}
              </optgroup>
              {draft.customVoices.length > 0 && (
                <optgroup label="Custom Voices">
                  {draft.customVoices.map((cv) => (
                    <option key={cv.id} value={`custom:${cv.id}`}>
                      Custom: {cv.label}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>

          <div className="sm:col-span-2 lg:col-span-1">
            <label className="mb-1 block text-[11px] font-medium text-stone-600">
              Modal Title
            </label>
            <input
              type="text"
              maxLength={80}
              value={draft.title}
              onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="mb-1 block text-[11px] font-medium text-stone-600">
              Modal Subtitle
            </label>
            <input
              type="text"
              maxLength={160}
              value={draft.subtitle}
              onChange={(e) => setDraft((p) => ({ ...p, subtitle: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
            />
          </div>
        </div>
      </CollapsibleGroup>

      {/* Group 3: Voice, Translate & Maps Prompts */}
      <CollapsibleGroup
        title="Advanced Prompts & Helper Texts"
        subtitle="Customize AI instructions, welcome hints & Maps search placeholder"
        icon={Languages}
        compact
        defaultOpen={false}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-stone-600">
              Voice Chat Welcome Text
            </label>
            <input
              type="text"
              maxLength={140}
              value={draft.voiceWelcomeText}
              onChange={(e) => setDraft((p) => ({ ...p, voiceWelcomeText: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-stone-600">
              Live Translate Helper Text
            </label>
            <input
              type="text"
              maxLength={140}
              value={draft.translateHelperText}
              onChange={(e) => setDraft((p) => ({ ...p, translateHelperText: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-stone-600">
              Voice Assistant Instructions (Persona &amp; Language Rules)
            </label>
            <textarea
              rows={3}
              maxLength={600}
              value={draft.voiceSystemPrompt}
              onChange={(e) => setDraft((p) => ({ ...p, voiceSystemPrompt: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
            />
            <p className="mt-0.5 text-right text-[10px] text-stone-400 tabular-nums">
              {draft.voiceSystemPrompt.length}/600
            </p>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-stone-600">
              Nearby Maps Search Placeholder
            </label>
            <input
              type="text"
              maxLength={120}
              value={draft.mapsPlaceholder}
              onChange={(e) => setDraft((p) => ({ ...p, mapsPlaceholder: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-xs"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-stone-600">
              Nearby Maps Guide Prompt
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={draft.mapsSystemPrompt}
              onChange={(e) => setDraft((p) => ({ ...p, mapsSystemPrompt: e.target.value }))}
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
            />
            <p className="mt-0.5 text-right text-[10px] text-stone-400 tabular-nums">
              {draft.mapsSystemPrompt.length}/500
            </p>
          </div>
        </div>
      </CollapsibleGroup>

      {/* Group 4: Custom Voices */}
      <CollapsibleGroup
        title="Custom Voices (कस्टम वॉइस)"
        subtitle="Create up to 10 custom voice profiles with tone, pitch, speed & preview"
        badge={`${draft.customVoices.length}/10`}
        badgeTone={draft.customVoices.length > 0 ? 'emerald' : 'stone'}
        icon={Volume2}
        compact
        open={voicesGroupOpen}
        onToggle={setVoicesGroupOpen}
        headerAction={
          !voiceFormOpen && (
            <button
              type="button"
              disabled={!isAdmin || draft.customVoices.length >= 10}
              onClick={handleStartAddVoice}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-stone-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
            >
              <Plus className="h-3 w-3" />
              Add Voice
            </button>
          )
        }
      >
        <div className="space-y-3">
          {voiceFormOpen && (
            <form
              onSubmit={(e) => void handleSaveVoiceProfile(e)}
              className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/30 p-3 sm:p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-stone-900">
                  {editingVoiceId ? 'Edit Custom Voice' : 'New Custom Voice'}
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    stopBrowserSpeech();
                    setTestingVoiceId(null);
                    setVoiceFormOpen(false);
                  }}
                  className="text-xs font-medium text-stone-500 hover:text-stone-800"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-stone-600">
                    Voice Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={48}
                    value={voiceDraft.label}
                    onChange={(e) => setVoiceDraft((p) => ({ ...p, label: e.target.value }))}
                    placeholder="e.g. Warm Hindi Host"
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-stone-600">
                    Gemini Live Base Voice
                  </label>
                  <select
                    value={voiceDraft.baseVoice}
                    onChange={(e) =>
                      setVoiceDraft((p) => ({ ...p, baseVoice: e.target.value as AiHubBaseVoice }))
                    }
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                  >
                    {AI_HUB_VOICE_OPTIONS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-medium text-stone-600">
                    Custom Tone / Style Instruction (Live Voice Chat)
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={voiceDraft.styleInstruction}
                    onChange={(e) =>
                      setVoiceDraft((p) => ({ ...p, styleInstruction: e.target.value }))
                    }
                    placeholder="e.g. Speak politely in Hinglish, calm pace, short clear answers"
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-medium text-stone-600">
                    Browser Voice (Test &amp; Read Aloud playback)
                  </label>
                  <select
                    value={voiceDraft.browserVoiceUri || ''}
                    onChange={(e) =>
                      setVoiceDraft((p) => ({ ...p, browserVoiceUri: e.target.value }))
                    }
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="">Auto (Hindi / Indian English if available)</option>
                    {browserVoices.map((v, idx) => (
                      <option key={`${v.voiceURI}__${v.lang}__${idx}`} value={v.voiceURI}>
                        {v.name} ({v.lang})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-stone-600">
                    <span>Speed (Rate)</span>
                    <span className="font-semibold text-stone-800 tabular-nums">
                      {(voiceDraft.rate ?? 1).toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.7}
                    max={1.4}
                    step={0.05}
                    value={voiceDraft.rate ?? 1}
                    onChange={(e) =>
                      setVoiceDraft((p) => ({ ...p, rate: Number(e.target.value) }))
                    }
                    className="w-full accent-emerald-700"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-stone-600">
                    <span>Pitch</span>
                    <span className="font-semibold text-stone-800 tabular-nums">
                      {(voiceDraft.pitch ?? 1).toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.7}
                    max={1.4}
                    step={0.05}
                    value={voiceDraft.pitch ?? 1}
                    onChange={(e) =>
                      setVoiceDraft((p) => ({ ...p, pitch: Number(e.target.value) }))
                    }
                    className="w-full accent-emerald-700"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[11px] font-medium text-stone-600">
                    Sample Test Line
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={voiceDraft.sampleText || ''}
                    onChange={(e) => setVoiceDraft((p) => ({ ...p, sampleText: e.target.value }))}
                    placeholder="Text spoken when clicking Test Voice"
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleTestVoice(voiceDraft, 'draft')}
                  className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 sm:w-auto"
                >
                  {testingVoiceId === 'draft' ? (
                    <Square className="h-3 w-3 text-rose-600" />
                  ) : (
                    <Play className="h-3 w-3 text-emerald-700" />
                  )}
                  {testingVoiceId === 'draft' ? 'Stop Preview' : 'Test Voice'}
                </button>

                <button
                  type="submit"
                  disabled={!isAdmin || saving}
                  className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 sm:w-auto"
                >
                  {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  {editingVoiceId ? 'Update Voice' : 'Save Custom Voice'}
                </button>
              </div>
            </form>
          )}

          {draft.customVoices.length === 0 && !voiceFormOpen ? (
            <div className="rounded-xl border border-dashed border-stone-300 bg-stone-50/50 p-5 text-center text-xs text-stone-500">
              No custom voices added yet. Click <strong>Add Voice</strong> to create your own voice name, tone, speed, and pitch.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {draft.customVoices.map((cv) => {
                const isDefaultVoice = draft.defaultVoice === `custom:${cv.id}`;
                return (
                  <div
                    key={cv.id}
                    className={`min-w-0 space-y-2 rounded-xl border p-3 ${
                      isDefaultVoice ? 'border-emerald-300 bg-emerald-50/30' : 'border-stone-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-stone-900">{cv.label}</p>
                        <p className="text-[10px] text-stone-500 tabular-nums">
                          Base: {cv.baseVoice} · {(cv.rate ?? 1).toFixed(2)}x · Pitch {(cv.pitch ?? 1).toFixed(2)}x
                        </p>
                      </div>
                      {isDefaultVoice && (
                        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                          Default
                        </span>
                      )}
                    </div>

                    {cv.styleInstruction && (
                      <p className="line-clamp-2 text-[11px] text-stone-600">
                        {cv.styleInstruction}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleTestVoice(cv, cv.id)}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-100"
                      >
                        {testingVoiceId === cv.id ? (
                          <Square className="h-3 w-3 text-rose-600" />
                        ) : (
                          <Play className="h-3 w-3 text-emerald-700" />
                        )}
                        {testingVoiceId === cv.id ? 'Stop' : 'Test'}
                      </button>

                      {!isDefaultVoice && isAdmin && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() =>
                            void persistConfig(
                              { ...draft, defaultVoice: `custom:${cv.id}` },
                              `"${cv.label}" set as default voice.`,
                            )
                          }
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                        >
                          <Check className="h-3 w-3" />
                          Set Default
                        </button>
                      )}

                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStartEditVoice(cv)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                          >
                            <Edit3 className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleDeleteVoiceProfile(cv.id)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-rose-200 bg-white px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                            aria-label={`Delete ${cv.label}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </CollapsibleGroup>

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={handleResetDefaults}
          className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 sm:w-auto"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Defaults
        </button>
        <button
          type="button"
          disabled={!isAdmin || saving}
          onClick={() => void persistConfig(draft)}
          className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 sm:w-auto"
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Save Settings
        </button>
      </div>
    </div>
  );
}
