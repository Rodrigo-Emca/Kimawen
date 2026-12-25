import {
  EMPTY_AUDIO_MANIFEST,
  parseAudioManifest,
  type AudioManifest,
} from '../../core/audio';
import { getAudioEngine } from '../../platform/audio';

const DEV_AUDIO_API = '/__dev/audio';

export interface DevAudioDiskFile {
  readonly path: string;
  readonly sizeKb: number;
}

export interface DevAudioDiskState {
  readonly manifest: AudioManifest;
  readonly files: readonly DevAudioDiskFile[];
}

export type SaveAudioManifestResult =
  | { ok: true; manifest: AudioManifest; files: readonly DevAudioDiskFile[] }
  | { ok: false; error: string };

/**
 * Repositorio exclusivo de desarrollo (`npm run dev`) para escanear archivos en `public/audio/`
 * y leer/guardar `public/audio/manifest.json` sincronizando en vivo con `KimawenAudioEngine`.
 */
export class DevAudioRepository {
  public async loadState(): Promise<DevAudioDiskState> {
    try {
      const response = await fetch(DEV_AUDIO_API, { cache: 'no-store' });
      if (response.ok) {
        const json = (await response.json()) as {
          ok?: boolean;
          manifest?: unknown;
          files?: DevAudioDiskFile[];
        };
        if (json.ok) {
          const manifest = parseAudioManifest(json.manifest);
          const files = Array.isArray(json.files) ? json.files : [];
          return { manifest, files };
        }
      }
    } catch {
      // Fallback en memoria si el middleware dev no responde
    }
    return {
      manifest: getAudioEngine().getManifest() ?? EMPTY_AUDIO_MANIFEST,
      files: [],
    };
  }

  public async saveManifest(manifest: AudioManifest): Promise<SaveAudioManifestResult> {
    try {
      const response = await fetch(DEV_AUDIO_API, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ manifest }),
      });
      const json = (await response.json()) as {
        ok?: boolean;
        manifest?: unknown;
        files?: DevAudioDiskFile[];
        error?: string;
      };
      if (!response.ok || !json.ok) {
        return {
          ok: false,
          error: json.error ?? `Error HTTP ${response.status} al guardar public/audio/manifest.json.`,
        };
      }
      const saved = parseAudioManifest(json.manifest);
      await getAudioEngine().reloadManifest(saved);
      return {
        ok: true,
        manifest: saved,
        files: Array.isArray(json.files) ? json.files : [],
      };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'No se pudo conectar con /__dev/audio (requiere `npm run dev`).',
      };
    }
  }
}
