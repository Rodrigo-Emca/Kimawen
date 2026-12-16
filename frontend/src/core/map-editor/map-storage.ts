import type { StorageLike } from '../types';
import { cloneMapDocument, generateMapId } from './map-factory';
import { parseMapDocument, serializeMapDocument, type MapParseResult } from './map-serializer';
import type { MapDocument } from './types';

export const MAP_STORAGE_INDEX_KEY = 'kimawen_dev_maps_index_v1';
export const MAP_STORAGE_ITEM_PREFIX = 'kimawen_dev_map_v1:';
export const MAP_STORAGE_LAST_ID_KEY = 'kimawen_dev_last_map_id_v1';
const LEGACY_MAP_STORAGE_INDEX_KEY = 'kymos_dev_maps_index_v1';
const LEGACY_MAP_STORAGE_ITEM_PREFIX = 'kymos_dev_map_v1:';
const LEGACY_MAP_STORAGE_LAST_ID_KEY = 'kymos_dev_last_map_id_v1';

export interface SavedMapSummary {
  id: string;
  name: string;
  width: number;
  height: number;
  objectCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SaveMapResult {
  ok: true;
  summary: SavedMapSummary;
  map: MapDocument;
}

export interface SaveMapError {
  ok: false;
  error: string;
}

export type MapSaveOutcome = SaveMapResult | SaveMapError;

/**
 * Genera un nombre de archivo `.json` limpio para versionar mapas en `public/maps/`.
 * Cuando se indica `mapVersion` (ej. `"0.2.2"`), incluye `-vX.Y.Z` en el nombre.
 */
export function buildMapExportFilename(name: string, mapVersion?: string): string {
  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const cleanVer = (mapVersion ?? '').trim().replace(/^v/i, '');
  const versionSuffix = /^\d+\.\d+\.\d+/.test(cleanVer) ? `-v${cleanVer}` : '';
  return `${normalized || 'mapa-kimawen'}${versionSuffix}.json`;
}

function toSummary(map: MapDocument): SavedMapSummary {
  return {
    id: map.id,
    name: map.name.trim() || 'Mapa sin nombre',
    width: map.width,
    height: map.height,
    objectCount: map.objects.length,
    createdAt: map.createdAt,
    updatedAt: map.updatedAt,
  };
}

function isSavedMapSummary(value: unknown): value is SavedMapSummary {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const rec = value as Record<string, unknown>;
  return (
    typeof rec.id === 'string' &&
    rec.id.trim().length > 0 &&
    typeof rec.name === 'string' &&
    typeof rec.width === 'number' &&
    typeof rec.height === 'number' &&
    typeof rec.objectCount === 'number' &&
    typeof rec.createdAt === 'string' &&
    typeof rec.updatedAt === 'string'
  );
}

/**
 * Servicio puro (sin DOM) de persistencia multimapa sobre `StorageLike` (`localStorage`).
 * Permite guardar múltiples escenarios independientes por `id`, listarlos, abrirlos,
 * renombrarlos, duplicarlos, eliminarlos e importar/exportar archivos `kimawen-map-v1`.
 */
export class MapStorageService {
  private readonly storage: StorageLike | null;

  constructor(storage: StorageLike | null = MapStorageService.getDefaultStorage()) {
    this.storage = storage;
  }

  private static getDefaultStorage(): StorageLike | null {
    try {
      return typeof globalThis !== 'undefined' && 'localStorage' in globalThis
        ? globalThis.localStorage
        : null;
    } catch {
      return null;
    }
  }

  public isAvailable(): boolean {
    return this.storage !== null;
  }

  public listMaps(): SavedMapSummary[] {
    if (!this.storage) return [];
    const index = this.readIndex();
    return [...index].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  public getLastActiveMapId(): string | null {
    if (!this.storage) return null;
    try {
      const id =
        this.storage.getItem(MAP_STORAGE_LAST_ID_KEY) ??
        this.storage.getItem(LEGACY_MAP_STORAGE_LAST_ID_KEY);
      return id && id.trim() ? id.trim() : null;
    } catch {
      return null;
    }
  }

  public setLastActiveMapId(id: string | null): void {
    if (!this.storage) return;
    try {
      if (!id) {
        this.removeKey(MAP_STORAGE_LAST_ID_KEY);
      } else {
        this.storage.setItem(MAP_STORAGE_LAST_ID_KEY, id);
      }
    } catch {
      // Ignoramos errores silenciosos de storage bloqueado
    }
  }

  public loadMap(id: string): MapDocument | null {
    if (!this.storage || !id.trim()) return null;
    try {
      const raw =
        this.storage.getItem(this.itemKey(id)) ??
        this.storage.getItem(`${LEGACY_MAP_STORAGE_ITEM_PREFIX}${id}`);
      if (!raw) return null;
      const parsed = parseMapDocument(raw);
      return parsed.ok ? parsed.map : null;
    } catch {
      return null;
    }
  }

  public loadLastActiveMap(): MapDocument | null {
    const lastId = this.getLastActiveMapId();
    if (!lastId) return null;
    return this.loadMap(lastId);
  }

  public saveMap(map: MapDocument, nowIso?: string): MapSaveOutcome {
    if (!this.storage) {
      return { ok: false, error: 'El almacenamiento local no está disponible en este navegador.' };
    }

    const cloned = cloneMapDocument(map);
    const cleanName = cloned.name.trim();
    if (!cleanName) {
      return { ok: false, error: 'El mapa debe tener un nombre antes de guardarse.' };
    }

    cloned.name = cleanName;
    cloned.updatedAt = nowIso ?? new Date().toISOString();
    const summary = toSummary(cloned);

    try {
      this.storage.setItem(this.itemKey(cloned.id), serializeMapDocument(cloned));
      const index = this.readIndex().filter((entry) => entry.id !== cloned.id);
      index.push(summary);
      this.writeIndex(index);
      this.storage.setItem(MAP_STORAGE_LAST_ID_KEY, cloned.id);
      return { ok: true, summary, map: cloned };
    } catch {
      return {
        ok: false,
        error:
          'No se pudo guardar el mapa en localStorage (espacio insuficiente o almacenamiento bloqueado). Exporta en .json para no perder cambios.',
      };
    }
  }

  public renameMap(id: string, nextName: string, nowIso?: string): SavedMapSummary | null {
    const clean = nextName.trim();
    if (!clean) return null;

    const existing = this.loadMap(id);
    if (!existing) return null;

    existing.name = clean;
    const saved = this.saveMap(existing, nowIso);
    return saved.ok ? saved.summary : null;
  }

  public duplicateMap(
    id: string,
    nowIso?: string
  ): { map: MapDocument; summary: SavedMapSummary } | null {
    const existing = this.loadMap(id);
    if (!existing) return null;

    const timestamp = nowIso ?? new Date().toISOString();
    const copy = cloneMapDocument(existing);
    copy.id = generateMapId('map');
    copy.name = `${existing.name} (copia)`.slice(0, 48);
    copy.createdAt = timestamp;
    copy.updatedAt = timestamp;

    const saved = this.saveMap(copy, timestamp);
    if (!saved.ok) return null;
    return { map: saved.map, summary: saved.summary };
  }

  public deleteMap(id: string): boolean {
    if (!this.storage || !id.trim()) return false;
    const index = this.readIndex();
    const nextIndex = index.filter((entry) => entry.id !== id);
    if (nextIndex.length === index.length) {
      return false;
    }

    try {
      this.removeKey(this.itemKey(id));
      this.writeIndex(nextIndex);
      if (this.getLastActiveMapId() === id) {
        this.setLastActiveMapId(nextIndex[0]?.id ?? null);
      }
      return true;
    } catch {
      return false;
    }
  }

  public importMapJson(rawJson: string, nowIso?: string): MapParseResult {
    const parsed = parseMapDocument(rawJson);
    if (!parsed.ok) return parsed;

    const imported = parsed.map;
    // Si ya existe otro mapa local con el mismo id pero distinto nombre, generamos un id nuevo
    // para evitar pisar accidentalmente un borrador diferente.
    const existing = this.loadMap(imported.id);
    if (existing && existing.name !== imported.name) {
      imported.id = generateMapId('map');
    }

    const saved = this.saveMap(imported, nowIso);
    if (!saved.ok) {
      return { ok: false, error: saved.error };
    }
    return { ok: true, map: saved.map };
  }

  private itemKey(id: string): string {
    return `${MAP_STORAGE_ITEM_PREFIX}${id}`;
  }

  private readIndex(): SavedMapSummary[] {
    if (!this.storage) return [];
    try {
      const raw =
        this.storage.getItem(MAP_STORAGE_INDEX_KEY) ??
        this.storage.getItem(LEGACY_MAP_STORAGE_INDEX_KEY);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(isSavedMapSummary);
    } catch {
      return [];
    }
  }

  private writeIndex(entries: SavedMapSummary[]): void {
    if (!this.storage) return;
    this.storage.setItem(MAP_STORAGE_INDEX_KEY, JSON.stringify(entries));
  }

  private removeKey(key: string): void {
    if (!this.storage) return;
    if (typeof this.storage.removeItem === 'function') {
      this.storage.removeItem(key);
    } else {
      this.storage.setItem(key, '');
    }
  }
}
