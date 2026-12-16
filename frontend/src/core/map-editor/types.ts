import type { TileFootprint } from '../../assets/library/types';

export const MAP_FORMAT_VERSION = 'kimawen-map-v1' as const;
export const LEGACY_MAP_FORMAT_VERSION = 'kymos-map-v1' as const;

export const MIN_MAP_SIZE = 16;
export const MAX_MAP_SIZE = 160;
export const DEFAULT_MAP_SIZE = 80;
export const MAP_SIZE_PRESETS = [32, 48, 64, 80, 100] as const;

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
  baseTerrainId: string;
  /** Tabla de IDs de terreno usados en este mapa (evita repetir strings 6400+ veces). */
  terrainPalette: string[];
  /** Celdas en orden fila-columna (índice = y * width + x) apuntando a terrainPalette. */
  terrainCells: number[];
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
