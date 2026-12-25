import {
  createPlayerCharacterProfile,
  getDefaultPlayableCharacter,
  type PlayerCharacterProfile,
} from '../characters';
import type { StorageLike } from '../types';

export interface DevSettings {
  /**
   * Solo entorno DEV: si es `true` (por defecto), «Iniciar aventura» ejecuta el Test del Viajero
   * y la creación de personaje. Si es `false`, entra directo al mapa jugable con un personaje
   * de prueba preconfigurado para acelerar iteraciones locales.
   */
  enableOnboardingFlow: boolean;
}

const DEV_SETTINGS_STORAGE_KEY = 'kimawen_dev_settings_v1';

export const DEV_QUICK_START_CHARACTER_NAME = 'Kaelo';

export const DEFAULT_DEV_SETTINGS: Readonly<DevSettings> = {
  enableOnboardingFlow: true,
};

/**
 * Preferencias exclusivas de desarrollo local (persistidas en `localStorage`, sin DOM).
 * Solo debe instanciarse bajo `import.meta.env.DEV`.
 */
export class DevSettingsStore {
  private readonly storage: StorageLike | null;
  private settings: DevSettings;

  constructor(storage: StorageLike | null = getBrowserStorage()) {
    this.storage = storage;
    this.settings = this.load();
  }

  public getSettings(): Readonly<DevSettings> {
    return { ...this.settings };
  }

  public setEnableOnboardingFlow(enabled: boolean): Readonly<DevSettings> {
    this.settings = {
      ...this.settings,
      enableOnboardingFlow: Boolean(enabled),
    };
    this.save();
    return this.getSettings();
  }

  private load(): DevSettings {
    if (!this.storage) return { ...DEFAULT_DEV_SETTINGS };
    try {
      const raw = this.storage.getItem(DEV_SETTINGS_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_DEV_SETTINGS };
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_DEV_SETTINGS };
      const rec = parsed as Record<string, unknown>;
      return {
        enableOnboardingFlow:
          typeof rec.enableOnboardingFlow === 'boolean'
            ? rec.enableOnboardingFlow
            : DEFAULT_DEV_SETTINGS.enableOnboardingFlow,
      };
    } catch {
      return { ...DEFAULT_DEV_SETTINGS };
    }
  }

  private save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(DEV_SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignora si el almacenamiento está restringido
    }
  }
}

export function createDevQuickStartProfile(): PlayerCharacterProfile {
  const defaultSpecies = getDefaultPlayableCharacter();
  return createPlayerCharacterProfile({
    name: DEV_QUICK_START_CHARACTER_NAME,
    gender: 'no-binario',
    speciesId: defaultSpecies.id,
  });
}

function getBrowserStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}
