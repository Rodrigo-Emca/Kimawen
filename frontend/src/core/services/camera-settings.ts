import type { StorageLike } from '../types';

export interface WorldCameraSettings {
  /** Multiplicador de velocidad de rotación (teclas Q/E y clic en la rueda). Rango [0.3, 2.0]. */
  rotationSpeed: number;
  /** Multiplicador de velocidad de paneo/ojeada de cámara (clic derecho). Rango [0.3, 2.0]. */
  panSpeed: number;
  /** Multiplicador de velocidad de zoom (rueda y botones +/-). Rango [0.3, 2.0]. */
  zoomSpeed: number;
}

const CAMERA_SETTINGS_STORAGE_KEY = 'kimawen_camera_settings_v1';
const LEGACY_CAMERA_SETTINGS_STORAGE_KEY = 'kymos_camera_settings_v1';

export const MIN_CAMERA_SPEED = 0.3;
export const MAX_CAMERA_SPEED = 2.0;

export const DEFAULT_CAMERA_SETTINGS: Readonly<WorldCameraSettings> = {
  rotationSpeed: 1.0,
  panSpeed: 1.0,
  zoomSpeed: 1.0,
};

export function clampCameraSpeed(value: number): number {
  if (!Number.isFinite(value)) {
    return 1.0;
  }
  const clamped = Math.max(MIN_CAMERA_SPEED, Math.min(MAX_CAMERA_SPEED, value));
  return Math.round(clamped * 100) / 100;
}

/**
 * Almacén desacoplado (sin DOM) para las preferencias de sensibilidad de cámara y zoom
 * en modo juego, persistido automáticamente en `localStorage`.
 */
export class CameraSettingsStore {
  private readonly storage: StorageLike | null;
  private settings: WorldCameraSettings;

  constructor(storage: StorageLike | null = getBrowserStorage()) {
    this.storage = storage;
    this.settings = this.load();
  }

  public getSettings(): Readonly<WorldCameraSettings> {
    return { ...this.settings };
  }

  public update(partial: Partial<WorldCameraSettings>): Readonly<WorldCameraSettings> {
    this.settings = {
      rotationSpeed:
        partial.rotationSpeed !== undefined
          ? clampCameraSpeed(partial.rotationSpeed)
          : this.settings.rotationSpeed,
      panSpeed:
        partial.panSpeed !== undefined
          ? clampCameraSpeed(partial.panSpeed)
          : this.settings.panSpeed,
      zoomSpeed:
        partial.zoomSpeed !== undefined
          ? clampCameraSpeed(partial.zoomSpeed)
          : this.settings.zoomSpeed,
    };
    this.save();
    return this.getSettings();
  }

  public resetDefaults(): Readonly<WorldCameraSettings> {
    this.settings = { ...DEFAULT_CAMERA_SETTINGS };
    this.save();
    return this.getSettings();
  }

  private load(): WorldCameraSettings {
    if (!this.storage) {
      return { ...DEFAULT_CAMERA_SETTINGS };
    }

    try {
      const raw =
        this.storage.getItem(CAMERA_SETTINGS_STORAGE_KEY) ??
        this.storage.getItem(LEGACY_CAMERA_SETTINGS_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_CAMERA_SETTINGS };

      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        return { ...DEFAULT_CAMERA_SETTINGS };
      }

      const rec = parsed as Record<string, unknown>;
      return {
        rotationSpeed:
          typeof rec.rotationSpeed === 'number'
            ? clampCameraSpeed(rec.rotationSpeed)
            : DEFAULT_CAMERA_SETTINGS.rotationSpeed,
        panSpeed:
          typeof rec.panSpeed === 'number'
            ? clampCameraSpeed(rec.panSpeed)
            : DEFAULT_CAMERA_SETTINGS.panSpeed,
        zoomSpeed:
          typeof rec.zoomSpeed === 'number'
            ? clampCameraSpeed(rec.zoomSpeed)
            : DEFAULT_CAMERA_SETTINGS.zoomSpeed,
      };
    } catch {
      return { ...DEFAULT_CAMERA_SETTINGS };
    }
  }

  private save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(CAMERA_SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignora si el almacenamiento está restringido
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
