import { getBackendApiBaseUrl } from '../../core/api-config';
import {
  cloneWorldAtlas,
  computeTravelQuote,
  validateWorldAtlas,
  type TravelQuote,
  type WorldAtlasDocument,
} from '../../core/world-atlas';

const DEV_WORLD_ENDPOINT = '/__dev/world';
const PUBLIC_ATLAS_URL = './world/world-atlas.json';

export type WorldAtlasSource = 'database' | 'disk' | 'static';

export interface LoadedWorldAtlas {
  atlas: WorldAtlasDocument;
  source: WorldAtlasSource;
}

export type SaveWorldAtlasOutcome =
  | {
      ok: true;
      atlas: WorldAtlasDocument;
      persistedToDatabase: boolean;
      persistedToDisk: boolean;
    }
  | { ok: false; error: string };

/**
 * Repositorio exclusivo de desarrollo (`import.meta.env.DEV`) para leer y guardar
 * el Atlas del Mundo contra Kimawen-Backend (Supabase `dev`) manteniendo respaldo
 * local en `public/world/world-atlas.json` vía `/__dev/world`.
 */
export class DevWorldRepository {
  public async loadAtlasWithSource(): Promise<LoadedWorldAtlas | null> {
    const apiBase = getBackendApiBaseUrl();
    if (apiBase) {
      try {
        const res = await fetch(`${apiBase}/api/world?scope=dev`, { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as { ok?: boolean; atlas?: WorldAtlasDocument };
          if (data.ok && data.atlas) {
            return { atlas: cloneWorldAtlas(data.atlas), source: 'database' };
          }
        }
      } catch {
        // Fallback a disco local si Kimawen-Backend no está encendido
      }
    }

    try {
      const res = await fetch(DEV_WORLD_ENDPOINT, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; atlas?: WorldAtlasDocument };
        if (data.ok && data.atlas) {
          return { atlas: cloneWorldAtlas(data.atlas), source: 'disk' };
        }
      }
    } catch {
      // Fallback a archivo estático si el middleware dev no responde
    }

    try {
      const res = await fetch(PUBLIC_ATLAS_URL, { cache: 'no-store' });
      if (!res.ok) return null;
      const atlas = (await res.json()) as WorldAtlasDocument;
      return { atlas: cloneWorldAtlas(atlas), source: 'static' };
    } catch {
      return null;
    }
  }

  public async loadAtlas(): Promise<WorldAtlasDocument | null> {
    const loaded = await this.loadAtlasWithSource();
    return loaded?.atlas ?? null;
  }

  public async saveAtlas(atlas: WorldAtlasDocument): Promise<SaveWorldAtlasOutcome> {
    const cleaned = cloneWorldAtlas(atlas);
    cleaned.world.name = cleaned.world.name.trim();
    cleaned.world.subtitle = cleaned.world.subtitle.trim();
    cleaned.updatedAt = new Date().toISOString();

    const check = validateWorldAtlas(cleaned);
    if (!check.valid) {
      return { ok: false, error: check.errors[0] ?? 'Atlas inválido.' };
    }

    let persistedToDatabase = false;
    let persistedToDisk = false;
    let finalAtlas = cleaned;

    const apiBase = getBackendApiBaseUrl();
    if (apiBase) {
      try {
        const res = await fetch(`${apiBase}/api/world`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cleaned),
        });
        if (res.ok) {
          const data = (await res.json()) as { ok?: boolean; atlas?: WorldAtlasDocument };
          if (data.ok && data.atlas) {
            persistedToDatabase = true;
            finalAtlas = cloneWorldAtlas(data.atlas);
          }
        }
      } catch {
        // Si el backend no responde, intentamos guardar respaldo local en disco
      }
    }

    try {
      const res = await fetch(DEV_WORLD_ENDPOINT, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ atlas: finalAtlas }),
      });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; atlas?: WorldAtlasDocument };
        if (data.ok && data.atlas) {
          persistedToDisk = true;
          if (!persistedToDatabase) {
            finalAtlas = cloneWorldAtlas(data.atlas);
          }
        }
      }
    } catch {
      // Sin middleware dev activo
    }

    return {
      ok: true,
      atlas: finalAtlas,
      persistedToDatabase,
      persistedToDisk,
    };
  }

  public async quoteTravel(
    atlas: WorldAtlasDocument,
    fromSettlementId: string,
    toSettlementId: string,
    allowSea = true
  ): Promise<TravelQuote> {
    const apiBase = getBackendApiBaseUrl();
    if (apiBase) {
      try {
        const qs = new URLSearchParams({
          from: fromSettlementId,
          to: toSettlementId,
          allowSea: String(allowSea),
        });
        const res = await fetch(`${apiBase}/api/world/travel/quote?${qs.toString()}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const data = (await res.json()) as { ok?: boolean; quote?: TravelQuote };
          if (data.ok && data.quote) {
            return data.quote;
          }
        }
      } catch {
        // Fallback al motor Dijkstra puro local
      }
    }

    return computeTravelQuote(atlas, fromSettlementId, toSettlementId, { allowSea });
  }
}

export function downloadWorldAtlasJson(atlas: WorldAtlasDocument): void {
  const payload = JSON.stringify(atlas, null, 2) + '\n';
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'world-atlas.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
