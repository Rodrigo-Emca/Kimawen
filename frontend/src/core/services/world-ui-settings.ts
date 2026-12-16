import type { StorageLike } from '../types';

export interface WorldUiSettings {
  /** Muestra una etiqueta sutil con el nombre del viajero sobre el personaje en el mapa. */
  showPlayerNameplate: boolean;
}

const WORLD_UI_SETTINGS_KEY = 'kimawen_world_ui_settings_v1';
const LEGACY_WORLD_UI_SETTINGS_KEY = 'kymos_world_ui_settings_v1';

export const DEFAULT_WORLD_UI_SETTINGS: Readonly<WorldUiSettings> = {
  showPlayerNameplate: true,
};

/**
 * Preferencias persistentes de la interfaz dentro del valle (sin DOM).
 */
export class WorldUiSettingsStore {
  private readonly storage: StorageLike | null;
  private settings: WorldUiSettings;

  constructor(storage: StorageLike | null = getBrowserStorage()) {
    this.storage = storage;
    this.settings = this.load();
  }

  public getSettings(): Readonly<WorldUiSettings> {
    return { ...this.settings };
  }

  public setShowPlayerNameplate(show: boolean): Readonly<WorldUiSettings> {
    this.settings = {
      ...this.settings,
      showPlayerNameplate: Boolean(show),
    };
    this.save();
    return this.getSettings();
  }

  public resetDefaults(): Readonly<WorldUiSettings> {
    this.settings = { ...DEFAULT_WORLD_UI_SETTINGS };
    this.save();
    return this.getSettings();
  }

  private load(): WorldUiSettings {
    if (!this.storage) return { ...DEFAULT_WORLD_UI_SETTINGS };
    try {
      const raw =
        this.storage.getItem(WORLD_UI_SETTINGS_KEY) ??
        this.storage.getItem(LEGACY_WORLD_UI_SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_WORLD_UI_SETTINGS };
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_WORLD_UI_SETTINGS };
      const rec = parsed as Record<string, unknown>;
      return {
        showPlayerNameplate:
          typeof rec.showPlayerNameplate === 'boolean'
            ? rec.showPlayerNameplate
            : DEFAULT_WORLD_UI_SETTINGS.showPlayerNameplate,
      };
    } catch {
      return { ...DEFAULT_WORLD_UI_SETTINGS };
    }
  }

  private save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(WORLD_UI_SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignora si localStorage está restringido
    }
  }
}

function getBrowserStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}
