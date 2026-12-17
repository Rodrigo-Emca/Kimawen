import {
  applyGameplayConfigUpdates,
  cloneGameplayConfig,
  getGameplayConfig,
  type GameplayConfigDocument,
} from '../../core/gameplay';

const DEV_INTERACTIONS_API = '/__dev/interactions';

export type SaveGameplayConfigResult =
  | { ok: true; config: GameplayConfigDocument }
  | { ok: false; error: string };

/**
 * Repositorio exclusivo de desarrollo (`npm run dev`) para leer y guardar
 * `frontend/src/core/gameplay/gameplay-data.json` directamente en disco.
 */
export class DevInteractionsRepository {
  public async loadConfig(): Promise<GameplayConfigDocument> {
    try {
      const response = await fetch(DEV_INTERACTIONS_API, { cache: 'no-store' });
      if (response.ok) {
        const json = (await response.json()) as {
          ok?: boolean;
          config?: GameplayConfigDocument;
        };
        if (json.ok && json.config) {
          applyGameplayConfigUpdates(json.config);
          return cloneGameplayConfig(json.config);
        }
      }
    } catch {
      // Respaldo con el JSON importado en memoria
    }
    return cloneGameplayConfig(getGameplayConfig());
  }

  public async saveConfig(config: GameplayConfigDocument): Promise<SaveGameplayConfigResult> {
    try {
      const response = await fetch(DEV_INTERACTIONS_API, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config }),
      });
      const json = (await response.json()) as {
        ok?: boolean;
        config?: GameplayConfigDocument;
        error?: string;
      };
      if (!response.ok || !json.ok || !json.config) {
        return {
          ok: false,
          error: json.error ?? `Error HTTP ${response.status} al guardar gameplay-data.json.`,
        };
      }
      applyGameplayConfigUpdates(json.config);
      return { ok: true, config: cloneGameplayConfig(json.config) };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'No se pudo conectar con /__dev/interactions (requiere `npm run dev`).',
      };
    }
  }
}
