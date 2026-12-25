import type { TileFootprint } from '../../assets/library/types';

export const MAP_FORMAT_VERSION = 'kimawen-map-v1' as const;
export const LEGACY_MAP_FORMAT_VERSION = 'kymos-map-v1' as const;

export const MIN_MAP_SIZE = 16;
export const MAX_MAP_SIZE = 160;
export const DEFAULT_MAP_SIZE = 80;
export const MAP_SIZE_PRESETS = [32, 48, 64, 80, 100] as const;

export const MIN_ELEVATION_LEVEL = -2;
export const MAX_ELEVATION_LEVEL = 4;
/** Altura en unidades Three.js de cada nivel discreto de relieve (riscos, mesetas, cráter). */
export const ELEVATION_STEP_Y = 0.85;

export type MapShape = 'rect' | 'hex';
export type RampDirection = 'n' | 's' | 'e' | 'w';

export interface RampTile {
  x: number;
  y: number;
  /** Dirección hacia la que SUBE la rampa ('n' = -Y, 's' = +Y, 'e' = +X, 'w' = -X). */
  upDir: RampDirection;
}

export type ObjectRotation = 0 | 45 | 90 | 135 | 180 | 225 | 270 | 315;
export type BrushSize = 1 | 3 | 5;

/**
 * Mitad triangular de un tile cuadrado [x, x+1] × [y, y+1]:
 * - 'nw' / 'se': corte diagonal `/` (SW ↔ NE)
 * - 'ne' / 'sw': corte diagonal `\` (NW ↔ SE)
 */
export type TileSplitCorner = 'nw' | 'ne' | 'sw' | 'se';

export interface DiagonalTileOverlay {
  x: number;
  y: number;
  corner: TileSplitCorner;
  terrainId: string;
}

export interface TileCoord {
  x: number;
  y: number;
}

export interface PlacedObject {
  uid: string;
  assetId: string;
  x: number;
  y: number;
  rotation: ObjectRotation;
  footprint: TileFootprint;
}

export interface MapDocument {
  formatVersion: typeof MAP_FORMAT_VERSION;
  /** Versión SemVer sincronizada con la publicación objetivo del juego (ej. "0.2.2"). */
  mapVersion?: string;
  id: string;
  name: string;
  width: number;
  height: number;
  /** Silueta externa del mapa ('hex' = hexágono regular isométrico, 'rect' = cuadrado heredado). */
  shape?: MapShape;
  baseTerrainId: string;
  /** Tabla de IDs de terreno usados en este mapa (evita repetir strings 6400+ veces). */
  terrainPalette: string[];
  /** Celdas en orden fila-columna (índice = y * width + x) apuntando a terrainPalette. */
  terrainCells: number[];
  /** Niveles enteros de relieve por tile (`y * width + x`), en [-2..4]. Opcional (default 0). */
  elevationCells?: number[];
  /** Rampas caminables que conectan suavemente un nivel `h` con `h + 1` en dirección `upDir`. */
  ramps?: RampTile[];
  /** Punto inicial opcional de aparición del personaje (ej. Cráter de Caída). */
  spawnPoint?: TileCoord;
  /** Divisiones diagonales opcionales (medios tiles triangulares) para curvas, ríos y caminos a 45°. */
  diagonalTiles?: DiagonalTileOverlay[];
  objects: PlacedObject[];
  createdAt: string;
  updatedAt: string;
}

export interface CreateMapOptions {
  id?: string;
  name: string;
  width: number;
  height: number;
  shape?: MapShape;
  baseTerrainId: string;
  nowIso?: string;
}

export interface PlaceObjectInput {
  uid?: string;
  assetId: string;
  x: number;
  y: number;
  footprint: TileFootprint;
  rotation?: ObjectRotation;
}
