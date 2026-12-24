import { AiHubBaseVoice, AiHubConfig, AiHubTab, CustomVoiceProfile } from '../types/commerce';

export const AI_HUB_VOICE_OPTIONS: readonly AiHubBaseVoice[] = [
  'Zephyr',
  'Kore',
  'Puck',
  'Charon',
  'Fenrir',
] as const;

export const AI_HUB_TRANSLATE_LANGUAGES = [
  { code: 'hi', label: 'Hindi (हिन्दी)' },
  { code: 'en', label: 'English' },
  { code: 'mr', label: 'Marathi (मराठी)' },
  { code: 'gu', label: 'Gujarati (ગુજરાતી)' },
  { code: 'bn', label: 'Bengali (বাংলা)' },
  { code: 'ta', label: 'Tamil (தமிழ்)' },
  { code: 'te', label: 'Telugu (తెలుగు)' },
  { code: 'kn', label: 'Kannada (ಕನ್ನಡ)' },
  { code: 'pa', label: 'Punjabi (ਪੰਜਾਬੀ)' },
  { code: 'ur', label: 'Urdu (اردو)' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'ar', label: 'Arabic' },
] as const;

export const DEFAULT_AI_HUB_CONFIG: AiHubConfig = {
  enabled: true,
  voiceEnabled: true,
  translateEnabled: true,
  mapsEnabled: true,
  buttonLabel: 'Voice & Maps',
  title: 'Voice Assistant, Live Translate & Maps',
  subtitle: 'Real-time speech conversation, 13-language interpreter & Google Maps lookup',
  defaultTab: 'voice',
  defaultVoice: 'Zephyr',
  defaultTranslateVoice: 'mirror',
  defaultTargetLang: 'hi',
  voiceSystemPrompt:
    'You are the friendly real-time voice assistant for VyaparBazaar, an Indian e-commerce storefront and retail Business OS. Speak clearly, concisely, and naturally in the user’s language (Hindi, Hinglish, or English). Help shoppers with orders, products, GST invoices, Khata ledger, and help store owners with billing, inventory, delivery tracking, and customer follow-ups.',
  voiceWelcomeText: 'Tap Start Voice Call to talk live with VyaparBazaar',
  translateHelperText: 'Talk with suppliers, riders, or buyers across Indian & global languages',
  mapsPlaceholder: 'e.g. wholesale packaging suppliers or courier hubs in Jaipur',
  mapsSystemPrompt:
    'You are a helpful local business and logistics guide inside VyaparBazaar. Give concise, practical answers grounded in real Google Maps places (wholesale markets, courier hubs, packaging suppliers, banks, landmarks).',
  customVoices: [],
};

const VALID_BASE_VOICES = new Set<AiHubBaseVoice>(AI_HUB_VOICE_OPTIONS);
const VALID_TABS = new Set<AiHubTab>(['voice', 'translate', 'maps']);
const VALID_LANGS = new Set<string>(AI_HUB_TRANSLATE_LANGUAGES.map((l) => l.code));

export function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n * 100) / 100));
}

export function sanitizeCustomVoice(raw: Partial<CustomVoiceProfile>, fallbackIdx = 0): CustomVoiceProfile {
  const id = String(raw.id || `cv_${Date.now()}_${fallbackIdx}`)
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 48) || `cv_${fallbackIdx}`;
  const baseVoice: AiHubBaseVoice =
    raw.baseVoice && VALID_BASE_VOICES.has(raw.baseVoice) ? raw.baseVoice : 'Zephyr';
  return {
    id,
    label: String(raw.label || 'Custom Voice').trim().slice(0, 48) || 'Custom Voice',
    baseVoice,
    styleInstruction: String(raw.styleInstruction || '').trim().slice(0, 240),
    browserVoiceUri: String(raw.browserVoiceUri || '').trim().slice(0, 160),
    rate: clampNum(raw.rate, 0.7, 1.4, 1),
    pitch: clampNum(raw.pitch, 0.7, 1.4, 1),
    sampleText: String(raw.sampleText || '').trim().slice(0, 160),
  };
}

export function resolveAiHubConfig(raw?: Partial<AiHubConfig> | null): AiHubConfig {
  if (!raw) return { ...DEFAULT_AI_HUB_CONFIG, customVoices: [] };
  const customVoices = Array.isArray(raw.customVoices)
    ? raw.customVoices.slice(0, 10).map((cv, i) => sanitizeCustomVoice(cv, i))
    : [];
  const customIds = new Set(customVoices.map((cv) => `custom:${cv.id}`));

  const rawDefaultVoice = String(raw.defaultVoice || DEFAULT_AI_HUB_CONFIG.defaultVoice);
  const defaultVoice =
    VALID_BASE_VOICES.has(rawDefaultVoice as AiHubBaseVoice) || customIds.has(rawDefaultVoice)
      ? rawDefaultVoice
      : DEFAULT_AI_HUB_CONFIG.defaultVoice;

  const rawTranslateVoice = String(
    raw.defaultTranslateVoice || DEFAULT_AI_HUB_CONFIG.defaultTranslateVoice,
  );
  const defaultTranslateVoice =
    rawTranslateVoice === 'mirror' ||
    VALID_BASE_VOICES.has(rawTranslateVoice as AiHubBaseVoice) ||
    customIds.has(rawTranslateVoice)
      ? rawTranslateVoice
      : 'mirror';

  const defaultTab: AiHubTab =
    raw.defaultTab && VALID_TABS.has(raw.defaultTab)
      ? raw.defaultTab
      : DEFAULT_AI_HUB_CONFIG.defaultTab;

  const defaultTargetLang = VALID_LANGS.has(String(raw.defaultTargetLang || ''))
    ? String(raw.defaultTargetLang)
    : DEFAULT_AI_HUB_CONFIG.defaultTargetLang;

  return {
    enabled: raw.enabled !== false,
    voiceEnabled: raw.voiceEnabled !== false,
    translateEnabled: raw.translateEnabled !== false,
    mapsEnabled: raw.mapsEnabled !== false,
    buttonLabel: String(raw.buttonLabel ?? DEFAULT_AI_HUB_CONFIG.buttonLabel).trim().slice(0, 32) || 'Voice & Maps',
    title: String(raw.title ?? DEFAULT_AI_HUB_CONFIG.title).trim().slice(0, 80) || DEFAULT_AI_HUB_CONFIG.title,
    subtitle: String(raw.subtitle ?? DEFAULT_AI_HUB_CONFIG.subtitle).trim().slice(0, 160) || DEFAULT_AI_HUB_CONFIG.subtitle,
    defaultTab,
    defaultVoice,
    defaultTranslateVoice,
    defaultTargetLang,
    voiceSystemPrompt:
      String(raw.voiceSystemPrompt ?? DEFAULT_AI_HUB_CONFIG.voiceSystemPrompt).trim().slice(0, 600) ||
      DEFAULT_AI_HUB_CONFIG.voiceSystemPrompt,
    voiceWelcomeText:
      String(raw.voiceWelcomeText ?? DEFAULT_AI_HUB_CONFIG.voiceWelcomeText).trim().slice(0, 140) ||
      DEFAULT_AI_HUB_CONFIG.voiceWelcomeText,
    translateHelperText:
      String(raw.translateHelperText ?? DEFAULT_AI_HUB_CONFIG.translateHelperText).trim().slice(0, 140) ||
      DEFAULT_AI_HUB_CONFIG.translateHelperText,
    mapsPlaceholder:
      String(raw.mapsPlaceholder ?? DEFAULT_AI_HUB_CONFIG.mapsPlaceholder).trim().slice(0, 120) ||
      DEFAULT_AI_HUB_CONFIG.mapsPlaceholder,
    mapsSystemPrompt:
      String(raw.mapsSystemPrompt ?? DEFAULT_AI_HUB_CONFIG.mapsSystemPrompt).trim().slice(0, 500) ||
      DEFAULT_AI_HUB_CONFIG.mapsSystemPrompt,
    customVoices,
  };
}

export function resolveVoiceSelection(
  voiceSelection: string,
  customVoices: CustomVoiceProfile[],
): {
  baseVoice: AiHubBaseVoice | 'mirror';
  styleInstruction: string;
  customProfile: CustomVoiceProfile | null;
} {
  if (voiceSelection === 'mirror') {
    return { baseVoice: 'mirror', styleInstruction: '', customProfile: null };
  }
  if (voiceSelection.startsWith('custom:')) {
    const id = voiceSelection.slice('custom:'.length);
    const profile = customVoices.find((cv) => cv.id === id) || null;
    if (profile) {
      return {
        baseVoice: profile.baseVoice,
        styleInstruction: profile.styleInstruction || '',
        customProfile: profile,
      };
    }
  }
  if (VALID_BASE_VOICES.has(voiceSelection as AiHubBaseVoice)) {
    return { baseVoice: voiceSelection as AiHubBaseVoice, styleInstruction: '', customProfile: null };
  }
  return { baseVoice: 'Zephyr', styleInstruction: '', customProfile: null };
}

export function getFirstEnabledAiTab(config: AiHubConfig, preferred?: AiHubTab): AiHubTab | null {
  const order: AiHubTab[] = [];
  if (preferred) order.push(preferred);
  if (config.defaultTab && !order.includes(config.defaultTab)) order.push(config.defaultTab);
  for (const t of ['voice', 'translate', 'maps'] as AiHubTab[]) {
    if (!order.includes(t)) order.push(t);
  }
  for (const t of order) {
    if (t === 'voice' && config.voiceEnabled) return t;
    if (t === 'translate' && config.translateEnabled) return t;
    if (t === 'maps' && config.mapsEnabled) return t;
  }
  return null;
}

export function stopBrowserSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function speakWithCustomVoice(
  text: string,
  profile?: CustomVoiceProfile | null,
  onDone?: () => void,
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  const clean = text.trim();
  if (!clean) return false;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    const voices = window.speechSynthesis.getVoices();
    if (profile?.browserVoiceUri) {
      const matched = voices.find((v) => v.voiceURI === profile.browserVoiceUri);
      if (matched) utterance.voice = matched;
    } else {
      const hindiOrEn = voices.find((v) => /^hi/i.test(v.lang)) || voices.find((v) => /^en-IN/i.test(v.lang));
      if (hindiOrEn) utterance.voice = hindiOrEn;
    }
    utterance.rate = clampNum(profile?.rate, 0.7, 1.4, 1);
    utterance.pitch = clampNum(profile?.pitch, 0.7, 1.4, 1);
    if (onDone) {
      utterance.onend = onDone;
      utterance.onerror = onDone;
    }
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onDone?.();
    return false;
  }
}
