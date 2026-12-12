import {
  cloneMapDocument,
  generateMapId,
  MapStorageService,
  parseMapDocument,
  type MapDocument,
  type MapParseResult,
  type MapSaveOutcome,
  type SavedMapSummary,
} from '../../core/map-editor';

const DEV_MAPS_ENDPOINT = '/__dev/maps';

export interface SavedMapDiskSummary extends SavedMapSummary {
  filename?: string;
}

export type DiskSaveOutcome =
  | (Extract<MapSaveOutcome, { ok: true }> & { filename?: string; persistedToDisk: boolean })
  | Extract<MapSaveOutcome, { ok: false }>;

/**
 * Repositorio de mapas del Modo Desarrollador:
 * guarda y lee directamente archivos `.json` físicos en `Kymos-Frontend/public/maps/`
 * a través del middleware solo-dev de Vite (`/__dev/maps`), usando `localStorage`
 * como respaldo automático y para recordar el último mapa abierto.
 */
export class DevMapRepository {
  private readonly fallbackStorage: MapStorageService;

  constructor(fallbackStorage = new MapStorageService()) {
    this.fallbackStorage = fallbackStorage;
  }

  public getLastActiveMapId(): string | null {
    return this.fallbackStorage.getLastActiveMapId();
  }

  public setLastActiveMapId(id: string | null): void {
    this.fallbackStorage.setLastActiveMapId(id);
  }

  public async listMaps(): Promise<SavedMapDiskSummary[]> {
    try {
      const res = await fetch(DEV_MAPS_ENDPOINT, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; maps?: SavedMapDiskSummary[] };
        if (data.ok && Array.isArray(data.maps)) {
          return data.maps;
        }
      }
    } catch {
      // Fallback silencioso a localStorage si el middleware dev no responde
    }
    return this.fallbackStorage.listMaps();
  }

  public async loadMap(id: string): Promise<MapDocument | null> {
    try {
      const res = await fetch(`${DEV_MAPS_ENDPOINT}/${encodeURIComponent(id)}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; map?: unknown };
        if (data.ok && data.map) {
          const parsed = parseMapDocument(JSON.stringify(data.map));
          if (parsed.ok) return parsed.map;
        }
      }
    } catch {
      // Fallback a localStorage
    }
    return this.fallbackStorage.loadMap(id);
  }

  public async loadLastActiveMap(): Promise<MapDocument | null> {
    const lastId = this.getLastActiveMapId();
    if (!lastId) return null;
    return this.loadMap(lastId);
  }

  public async saveMap(map: MapDocument): Promise<DiskSaveOutcome> {
    const cloned = cloneMapDocument(map);
    const cleanName = cloned.name.trim();
    if (!cleanName) {
      return { ok: false, error: 'El mapa debe tener un nombre antes de guardarse.' };
    }
    cloned.name = cleanName;
    cloned.updatedAt = new Date().toISOString();

    try {
      const res = await fetch(`${DEV_MAPS_ENDPOINT}/${encodeURIComponent(cloned.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cloned),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        map?: MapDocument;
        summary?: SavedMapDiskSummary;
        filename?: string;
        error?: string;
      };
      if (res.ok && data.ok && data.summary && data.map) {
        this.fallbackStorage.setLastActiveMapId(cloned.id);
        return {
          ok: true,
          summary: data.summary,
          map: data.map,
          filename: data.filename,
          persistedToDisk: true,
        };
      }
      return {
        ok: false,
        error: data.error ?? 'No se pudo guardar el mapa en public/maps/.',
      };
    } catch {
      // Fallback a localStorage si el servidor dev no estuviera disponible
      const localRes = this.fallbackStorage.saveMap(cloned, cloned.updatedAt);
      if (!localRes.ok) return localRes;
      return { ...localRes, persistedToDisk: false };
    }
  }

  public async renameMap(id: string, nextName: string): Promise<SavedMapDiskSummary | null> {
    const clean = nextName.trim();
    if (!clean) return null;
    const existing = await this.loadMap(id);
    if (!existing) return null;
    existing.name = clean;
    const saved = await this.saveMap(existing);
    return saved.ok ? { ...saved.summary, filename: saved.filename } : null;
  }

  public async duplicateMap(
    id: string
  ): Promise<{ map: MapDocument; summary: SavedMapDiskSummary } | null> {
    const existing = await this.loadMap(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    const copy = cloneMapDocument(existing);
    copy.id = generateMapId('map');
    copy.name = `${existing.name} (copia)`.slice(0, 48);
    copy.createdAt = nowIso;
    copy.updatedAt = nowIso;

    const saved = await this.saveMap(copy);
    if (!saved.ok) return null;
    return { map: saved.map, summary: { ...saved.summary, filename: saved.filename } };
  }

  public async deleteMap(id: string): Promise<boolean> {
    let deletedOnDisk = false;
    try {
      const res = await fetch(`${DEV_MAPS_ENDPOINT}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        deletedOnDisk = true;
      }
    } catch {
      // Continuamos para limpiar también respaldo local
    }

    const deletedLocal = this.fallbackStorage.deleteMap(id);
    if (this.getLastActiveMapId() === id) {
      this.setLastActiveMapId(null);
    }
    return deletedOnDisk || deletedLocal;
  }

  public async importMapJson(rawJson: string): Promise<MapParseResult> {
    const parsed = parseMapDocument(rawJson);
    if (!parsed.ok) return parsed;

    const imported = parsed.map;
    const existing = await this.loadMap(imported.id);
    if (existing && existing.name !== imported.name) {
      imported.id = generateMapId('map');
    }

    const saved = await this.saveMap(imported);
    if (!saved.ok) {
      return { ok: false, error: saved.error };
    }
    return { ok: true, map: saved.map };
  }
}
