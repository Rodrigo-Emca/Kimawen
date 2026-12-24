import {
  ELEVATION_STEP_Y,
  MAP_FORMAT_VERSION,
  MAX_MAP_SIZE,
  MIN_MAP_SIZE,
  type CreateMapOptions,
  type MapDocument,
  type RampTile,
} from './types';

export function isValidMapDimension(size: number): boolean {
  return Number.isInteger(size) && size >= MIN_MAP_SIZE && size <= MAX_MAP_SIZE;
}

export function generateMapId(prefix = 'map'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function createMapDocument(options: CreateMapOptions): MapDocument {
  const trimmedName = options.name.trim();
  if (!trimmedName) {
    throw new Error('El nombre del mapa no puede estar vacío.');
  }

  if (!isValidMapDimension(options.width) || !isValidMapDimension(options.height)) {
    throw new Error(
      `Las dimensiones deben ser enteros entre ${MIN_MAP_SIZE} y ${MAX_MAP_SIZE} tiles.`
    );
  }

  const baseTerrainId = options.baseTerrainId.trim();
  if (!baseTerrainId) {
    throw new Error('Debe indicarse un terreno base válido.');
  }

  const now = options.nowIso ?? new Date().toISOString();
  const totalCells = options.width * options.height;

  return {
    formatVersion: MAP_FORMAT_VERSION,
    id: options.id ?? generateMapId('kimawen-map'),
    name: trimmedName,
    width: options.width,
    height: options.height,
    shape: options.shape ?? 'rect',
    baseTerrainId,
    terrainPalette: [baseTerrainId],
    terrainCells: new Array<number>(totalCells).fill(0),
    elevationCells: new Array<number>(totalCells).fill(0),
    ramps: [],
    diagonalTiles: [],
    objects: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function cloneMapDocument(map: MapDocument): MapDocument {
  return {
    ...map,
    terrainPalette: [...map.terrainPalette],
    terrainCells: [...map.terrainCells],
    elevationCells: map.elevationCells ? [...map.elevationCells] : undefined,
    ramps: map.ramps ? map.ramps.map((r) => ({ ...r })) : undefined,
    spawnPoint: map.spawnPoint ? { ...map.spawnPoint } : undefined,
    diagonalTiles: (map.diagonalTiles ?? []).map((entry) => ({ ...entry })),
    objects: map.objects.map((obj) => ({
      ...obj,
      footprint: { ...obj.footprint },
    })),
  };
}

export function isInBounds(map: Pick<MapDocument, 'width' | 'height'>, x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < map.width && y < map.height;
}

export function getTerrainAt(map: MapDocument, x: number, y: number): string | null {
  if (!isInBounds(map, x, y)) return null;
  const paletteIndex = map.terrainCells[y * map.width + x];
  return map.terrainPalette[paletteIndex] ?? null;
}

export function getElevationAt(map: MapDocument, x: number, y: number): number {
  if (!isInBounds(map, x, y) || !map.elevationCells) return 0;
  return map.elevationCells[y * map.width + x] ?? 0;
}

export function getElevationYAt(map: MapDocument, x: number, y: number): number {
  return getElevationAt(map, x, y) * ELEVATION_STEP_Y;
}

export function getRampAt(map: MapDocument, x: number, y: number): RampTile | null {
  if (!map.ramps || map.ramps.length === 0) return null;
  return map.ramps.find((r) => r.x === x && r.y === y) ?? null;
}
