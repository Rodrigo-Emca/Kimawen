import {
  createStarterValleyMap,
  parseMapDocument,
  type MapDocument,
  type SavedMapSummary,
} from '../map-editor';

export interface PublishedMapEntry extends SavedMapSummary {
  filename: string;
}

export interface WorldMapLoadResult {
  map: MapDocument;
  source: 'disk' | 'fallback';
  filename?: string;
  availableMaps: PublishedMapEntry[];
  warning?: string;
}

export interface LoadWorldMapOptions {
  /** Nombre de archivo relativo dentro de `public/maps/` (ej. `parcela-inicial.json`). */
  filename?: string;
  /** Ruta base desde donde servir `index.json` y los archivos `.json` de mapas. */
  baseUrl?: string;
  /** Implementación de `fetch` inyectable para pruebas unitarias sin red. */
  fetchImpl?: typeof fetch;
}

const DEFAULT_MAPS_BASE_URL = './maps';

function isPublishedMapEntry(value: unknown): value is PublishedMapEntry {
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
    typeof rec.updatedAt === 'string' &&
    typeof rec.filename === 'string' &&
    rec.filename.trim().endsWith('.json')
  );
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

/**
 * Ordena los mapas publicados priorizando mapas con escenarios poblados (`objectCount > 0`)
 * y luego por fecha de actualización más reciente.
 */
export function sortPublishedMaps(entries: readonly PublishedMapEntry[]): PublishedMapEntry[] {
  return [...entries].sort((a, b) => {
    const aPopulated = a.objectCount > 0 ? 1 : 0;
    const bPopulated = b.objectCount > 0 ? 1 : 0;
    if (aPopulated !== bPopulated) {
      return bPopulated - aPopulated;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

/**
 * Lee el catálogo de mapas publicados en `public/maps/index.json` (`kimawen-maps-index-v1`).
 */
export async function fetchPublishedMapsIndex(
  options: Pick<LoadWorldMapOptions, 'baseUrl' | 'fetchImpl'> = {}
): Promise<PublishedMapEntry[]> {
  const fetchFn = options.fetchImpl ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
  if (!fetchFn) return [];

  const baseUrl = normalizeBaseUrl(options.baseUrl ?? DEFAULT_MAPS_BASE_URL);
  try {
    const response = await fetchFn(`${baseUrl}/index.json`, { cache: 'no-cache' });
    if (!response.ok) return [];
    const payload = (await response.json()) as { maps?: unknown };
    if (!payload || !Array.isArray(payload.maps)) return [];
    const valid = payload.maps.filter(isPublishedMapEntry);
    return sortPublishedMaps(valid);
  } catch {
    return [];
  }
}

/**
 * Carga y valida un mapa oficial de Kimawen (`kimawen-map-v1`) desde `public/maps/` para el juego real.
 * Si no hay mapas en disco o el archivo falla/es inválido, recurre automáticamente al mapa inicial
 * de respaldo (`createStarterValleyMap()`) sin bloquear el inicio de la aventura.
 */
export async function loadWorldMap(
  options: LoadWorldMapOptions = {}
): Promise<WorldMapLoadResult> {
  const fetchFn = options.fetchImpl ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
  const baseUrl = normalizeBaseUrl(options.baseUrl ?? DEFAULT_MAPS_BASE_URL);
  const availableMaps = await fetchPublishedMapsIndex({ baseUrl, fetchImpl: fetchFn ?? undefined });

  const requestedFilename = options.filename?.trim();
  const chosenEntry = requestedFilename
    ? availableMaps.find((entry) => entry.filename === requestedFilename)
    : availableMaps[0];
  const targetFilename = requestedFilename || chosenEntry?.filename;

  if (!fetchFn || !targetFilename) {
    return {
      map: createStarterValleyMap(),
      source: 'fallback',
      availableMaps,
      warning: 'No se encontraron mapas en public/maps/; se cargó el valle inicial por defecto.',
    };
  }

  try {
    const response = await fetchFn(`${baseUrl}/${encodeURIComponent(targetFilename)}`, {
      cache: 'no-cache',
    });
    if (!response.ok) {
      return {
        map: createStarterValleyMap(),
        source: 'fallback',
        availableMaps,
        warning: `No se pudo leer "${targetFilename}" (HTTP ${response.status}); se cargó el valle inicial.`,
      };
    }

    const rawText = await response.text();
    const parsed = parseMapDocument(rawText);
    if (!parsed.ok) {
      return {
        map: createStarterValleyMap(),
        source: 'fallback',
        availableMaps,
        warning: `El mapa "${targetFilename}" es inválido (${parsed.error}); se cargó el valle inicial.`,
      };
    }

    return {
      map: parsed.map,
      source: 'disk',
      filename: targetFilename,
      availableMaps,
    };
  } catch {
    return {
      map: createStarterValleyMap(),
      source: 'fallback',
      availableMaps,
      warning: `Error de red al cargar "${targetFilename}"; se cargó el valle inicial.`,
    };
  }
}
