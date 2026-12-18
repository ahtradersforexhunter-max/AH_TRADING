import { useEffect, useState } from 'react';

export interface VoiceSettingsConfig {
  enabled: boolean;
  autoReadAiReplies: boolean;
  voiceURI: string;
  rate: number;
  pitch: number;
  volume: number;
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettingsConfig = {
  enabled: true,
  autoReadAiReplies: false,
  voiceURI: '',
  rate: 1.0,
  pitch: 1.0,
  volume: 0.9,
};

const STORAGE_KEY = 'ah_voice_settings_v1';
const VOICE_EVENT = 'ah-voice-settings-changed';

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Number(num.toFixed(2))));
}

export function sanitizeVoiceSettings(raw: Partial<VoiceSettingsConfig> | null | undefined): VoiceSettingsConfig {
  return {
    enabled: raw?.enabled !== undefined ? Boolean(raw.enabled) : DEFAULT_VOICE_SETTINGS.enabled,
    autoReadAiReplies: Boolean(raw?.autoReadAiReplies),
    voiceURI: typeof raw?.voiceURI === 'string' ? raw.voiceURI.slice(0, 200) : '',
    rate: clampNumber(raw?.rate, 0.6, 1.6, DEFAULT_VOICE_SETTINGS.rate),
    pitch: clampNumber(raw?.pitch, 0.7, 1.4, DEFAULT_VOICE_SETTINGS.pitch),
    volume: clampNumber(raw?.volume, 0, 1, DEFAULT_VOICE_SETTINGS.volume),
  };
}

export function loadVoiceSettings(): VoiceSettingsConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_VOICE_SETTINGS;
    return sanitizeVoiceSettings(JSON.parse(raw) as Partial<VoiceSettingsConfig>);
  } catch {
    return DEFAULT_VOICE_SETTINGS;
  }
}

export function saveVoiceSettings(next: VoiceSettingsConfig): VoiceSettingsConfig {
  const clean = sanitizeVoiceSettings(next);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent(VOICE_EVENT, { detail: clean }));
  return clean;
}

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

export function listAvailableVoices(): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  try {
    const voices = window.speechSynthesis.getVoices();
    return [...voices].sort((a, b) => {
      const aEn = a.lang.toLowerCase().startsWith('en') ? 0 : 1;
      const bEn = b.lang.toLowerCase().startsWith('en') ? 0 : 1;
      if (aEn !== bEn) return aEn - bEn;
      return a.name.localeCompare(b.name);
    });
  } catch {
    return [];
  }
}

function cleanTextForSpeech(rawText: string): string {
  return String(rawText || '')
    .replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\)/g, '$1')
    .replace(/https?:\/\/[^\s)>\]]+/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/[`*_#>~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1800);
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore cancel errors
  }
}

export function speakText(
  rawText: string,
  options?: {
    overrideSettings?: VoiceSettingsConfig;
    force?: boolean;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (reason: string) => void;
  }
): boolean {
  if (!isSpeechSynthesisSupported()) {
    options?.onError?.('Browser speech synthesis is unavailable in this environment.');
    return false;
  }
  const settings = options?.overrideSettings || loadVoiceSettings();
  if (!settings.enabled && !options?.force) {
    return false;
  }
  const clean = cleanTextForSpeech(rawText);
  if (!clean) {
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    const voices = listAvailableVoices();
    if (settings.voiceURI) {
      const matched = voices.find((v) => v.voiceURI === settings.voiceURI || v.name === settings.voiceURI);
      if (matched) utterance.voice = matched;
    } else if (voices.length > 0) {
      const defaultEnglish = voices.find((v) => v.default && v.lang.toLowerCase().startsWith('en')) || voices[0];
      if (defaultEnglish) utterance.voice = defaultEnglish;
    }

    utterance.rate = settings.rate;
    utterance.pitch = settings.pitch;
    utterance.volume = settings.volume;
    utterance.onstart = () => options?.onStart?.();
    utterance.onend = () => options?.onEnd?.();
    utterance.onerror = (evt) => {
      const err = (evt as SpeechSynthesisErrorEvent)?.error;
      if (err === 'canceled' || err === 'interrupted') {
        options?.onEnd?.();
        return;
      }
      options?.onError?.(err ? `Voice playback error: ${err}` : 'Voice playback failed.');
    };

    window.speechSynthesis.speak(utterance);
    return true;
  } catch (err) {
    options?.onError?.(err instanceof Error ? err.message : 'Unable to start voice playback.');
    return false;
  }
}

export function useVoiceSettings() {
  const [voiceSettings, setVoiceSettingsState] = useState<VoiceSettingsConfig>(() => loadVoiceSettings());
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => listAvailableVoices());
  const supported = isSpeechSynthesisSupported();

  useEffect(() => {
    const onSettingsChanged = (evt: Event) => {
      const detail = (evt as CustomEvent<VoiceSettingsConfig>).detail;
      setVoiceSettingsState(detail || loadVoiceSettings());
    };
    const onStorage = (evt: StorageEvent) => {
      if (evt.key === STORAGE_KEY) {
        setVoiceSettingsState(loadVoiceSettings());
      }
    };
    window.addEventListener(VOICE_EVENT, onSettingsChanged);
    window.addEventListener('storage', onStorage);

    let voicesHandler: (() => void) | null = null;
    if (supported) {
      voicesHandler = () => setVoices(listAvailableVoices());
      window.speechSynthesis.addEventListener?.('voiceschanged', voicesHandler);
      // Initial retry for browsers populating voices asynchronously
      setVoices(listAvailableVoices());
    }

    return () => {
      window.removeEventListener(VOICE_EVENT, onSettingsChanged);
      window.removeEventListener('storage', onStorage);
      if (supported && voicesHandler) {
        window.speechSynthesis.removeEventListener?.('voiceschanged', voicesHandler);
      }
    };
  }, [supported]);

  const updateVoiceSettings = (
    updater: VoiceSettingsConfig | ((prev: VoiceSettingsConfig) => VoiceSettingsConfig)
  ) => {
    const current = loadVoiceSettings();
    const next = typeof updater === 'function' ? updater(current) : updater;
    const saved = saveVoiceSettings(next);
    setVoiceSettingsState(saved);
    return saved;
  };

  return {
    voiceSettings,
    updateVoiceSettings,
    voices,
    speechSupported: supported,
  };
}
