import type { AudioSettings, StorageLike } from '../types';

export type { AudioSettings, StorageLike };

const AUDIO_SETTINGS_STORAGE_KEY = 'kimawen_audio_settings';
const LEGACY_AUDIO_SETTINGS_STORAGE_KEY = 'kymos_audio_settings';

export const DEFAULT_AUDIO_SETTINGS: Readonly<AudioSettings> = {
  sfxVolume: 0.7,
  musicVolume: 0.35,
  ambientVolume: 0.4,
};

export type AudioSettingsListener = (settings: Readonly<AudioSettings>) => void;

/**
 * Limita un volumen normalizado al rango [0, 1] con precisión de dos decimales.
 */
export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  const clamped = Math.max(0, Math.min(1, value));
  return Math.round(clamped * 100) / 100;
}

export class AudioSettingsStore {
  private readonly storage: StorageLike | null;
  private settings: AudioSettings;
  private readonly listeners = new Set<AudioSettingsListener>();

  constructor(storage: StorageLike | null = getBrowserStorage()) {
    this.storage = storage;
    this.settings = this.load();
  }

  public getSettings(): Readonly<AudioSettings> {
    return { ...this.settings };
  }

  public subscribe(listener: AudioSettingsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setSfxVolume(volume: number): Readonly<AudioSettings> {
    return this.update({ sfxVolume: volume });
  }

  public setMusicVolume(volume: number): Readonly<AudioSettings> {
    return this.update({ musicVolume: volume });
  }

  public setAmbientVolume(volume: number): Readonly<AudioSettings> {
    return this.update({ ambientVolume: volume });
  }

  public update(patch: Partial<AudioSettings>): Readonly<AudioSettings> {
    this.settings = {
      sfxVolume:
        patch.sfxVolume !== undefined ? clampVolume(patch.sfxVolume) : this.settings.sfxVolume,
      musicVolume:
        patch.musicVolume !== undefined
          ? clampVolume(patch.musicVolume)
          : this.settings.musicVolume,
      ambientVolume:
        patch.ambientVolume !== undefined
          ? clampVolume(patch.ambientVolume)
          : this.settings.ambientVolume,
    };
    this.save();
    this.emit();
    return this.getSettings();
  }

  public resetDefaults(): Readonly<AudioSettings> {
    this.settings = { ...DEFAULT_AUDIO_SETTINGS };
    this.save();
    this.emit();
    return this.getSettings();
  }

  private emit(): void {
    const snapshot = this.getSettings();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private load(): AudioSettings {
    if (!this.storage) {
      return { ...DEFAULT_AUDIO_SETTINGS };
    }

    try {
      const raw =
        this.storage.getItem(AUDIO_SETTINGS_STORAGE_KEY) ??
        this.storage.getItem(LEGACY_AUDIO_SETTINGS_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };

      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        return { ...DEFAULT_AUDIO_SETTINGS };
      }

      const candidate = parsed as Record<string, unknown>;
      const sfxVolume =
        typeof candidate.sfxVolume === 'number' && Number.isFinite(candidate.sfxVolume)
          ? clampVolume(candidate.sfxVolume)
          : DEFAULT_AUDIO_SETTINGS.sfxVolume;

      const musicVolume =
        typeof candidate.musicVolume === 'number' && Number.isFinite(candidate.musicVolume)
          ? clampVolume(candidate.musicVolume)
          : DEFAULT_AUDIO_SETTINGS.musicVolume;

      const ambientVolume =
        typeof candidate.ambientVolume === 'number' && Number.isFinite(candidate.ambientVolume)
          ? clampVolume(candidate.ambientVolume)
          : DEFAULT_AUDIO_SETTINGS.ambientVolume;

      return { sfxVolume, musicVolume, ambientVolume };
    } catch {
      return { ...DEFAULT_AUDIO_SETTINGS };
    }
  }

  private save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(AUDIO_SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignora si el almacenamiento no está disponible
    }
  }
}

let sharedAudioSettingsStore: AudioSettingsStore | null = null;

/**
 * Instancia compartida para sincronizar en vivo `Ajustes > Audio` (pantalla inicial y libro)
 * con el motor de audio del navegador.
 */
export function getAudioSettingsStore(): AudioSettingsStore {
  if (!sharedAudioSettingsStore) {
    sharedAudioSettingsStore = new AudioSettingsStore();
  }
  return sharedAudioSettingsStore;
}

function getBrowserStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}
