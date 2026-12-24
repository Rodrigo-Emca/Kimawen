import { getAssetById } from '../../assets/library/catalog';
import type { TileFootprint } from '../../assets/library/types';
import { isTileInsideMapShape } from './hex-bounds';
import { generateMapId, getElevationAt, getTerrainAt, isInBounds } from './map-factory';
import {
  MAX_ELEVATION_LEVEL,
  MIN_ELEVATION_LEVEL,
  type BrushSize,
  type DiagonalTileOverlay,
  type MapDocument,
  type ObjectRotation,
  type PlacedObject,
  type PlaceObjectInput,
  type RampDirection,
  type TileSplitCorner,
} from './types';

export function getOppositeCorner(corner: TileSplitCorner): TileSplitCorner {
  switch (corner) {
    case 'nw':
      return 'se';
    case 'se':
      return 'nw';
    case 'ne':
      return 'sw';
    case 'sw':
      return 'ne';
  }
}

export function getDiagonalTileAt(
  map: MapDocument,
  x: number,
  y: number
): DiagonalTileOverlay | null {
  const list = map.diagonalTiles;
  if (!list || list.length === 0) return null;
  return list.find((entry) => entry.x === x && entry.y === y) ?? null;
}

export function clearDiagonalTileAt(map: MapDocument, x: number, y: number): boolean {
  const list = map.diagonalTiles;
  if (!list || list.length === 0) return false;
  const idx = list.findIndex((entry) => entry.x === x && entry.y === y);
  if (idx === -1) return false;
  list.splice(idx, 1);
  return true;
}

function ensurePaletteIndex(map: MapDocument, terrainId: string): number {
  const existing = map.terrainPalette.indexOf(terrainId);
  if (existing !== -1) return existing;
  map.terrainPalette.push(terrainId);
  return map.terrainPalette.length - 1;
}

function touchUpdatedAt(map: MapDocument, nowIso?: string): void {
  map.updatedAt = nowIso ?? new Date().toISOString();
}

export function paintTerrainTile(
  map: MapDocument,
  x: number,
  y: number,
  terrainId: string,
  nowIso?: string
): boolean {
  if (!isTileInsideMapShape(map, x, y) || !terrainId.trim()) return false;

  const cellIndex = y * map.width + x;
  const targetPaletteIndex = ensurePaletteIndex(map, terrainId);
  const clearedDiagonal = clearDiagonalTileAt(map, x, y);
  if (map.terrainCells[cellIndex] === targetPaletteIndex && !clearedDiagonal) return false;

  map.terrainCells[cellIndex] = targetPaletteIndex;
  touchUpdatedAt(map, nowIso);
  return true;
}

/**
 * Pinta únicamente la mitad triangular (`nw`, `ne`, `sw` o `se`) de un tile cuadrado.
 * - Si coincide con el terreno base del tile, limpia la división diagonal.
 * - Si el triángulo opuesto ya tenía el mismo terreno, fusiona ambos en un tile completo.
 */
export function paintTerrainTriangle(
  map: MapDocument,
  x: number,
  y: number,
  corner: TileSplitCorner,
  terrainId: string,
  nowIso?: string
): boolean {
  const cleanId = terrainId.trim();
  if (!isTileInsideMapShape(map, x, y) || !cleanId) return false;

  const baseTerrain = getTerrainAt(map, x, y);
  const existing = getDiagonalTileAt(map, x, y);

  if (baseTerrain === cleanId) {
    if (!existing) return false;
    clearDiagonalTileAt(map, x, y);
    touchUpdatedAt(map, nowIso);
    return true;
  }

  if (existing && existing.corner === getOppositeCorner(corner) && existing.terrainId === cleanId) {
    return paintTerrainTile(map, x, y, cleanId, nowIso);
  }

  if (existing && existing.corner === corner && existing.terrainId === cleanId) {
    return false;
  }

  ensurePaletteIndex(map, cleanId);
  if (!map.diagonalTiles) {
    map.diagonalTiles = [];
  }

  if (existing) {
    existing.corner = corner;
    existing.terrainId = cleanId;
  } else {
    map.diagonalTiles.push({ x, y, corner, terrainId: cleanId });
  }

  touchUpdatedAt(map, nowIso);
  return true;
}

export function paintTerrainBrush(
  map: MapDocument,
  centerX: number,
  centerY: number,
  terrainId: string,
  brushSize: BrushSize = 1,
  nowIso?: string
): number {
  if (!terrainId.trim()) return 0;

  const radius = Math.floor(brushSize / 2);
  let changed = 0;

  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      if (paintTerrainTile(map, centerX + dx, centerY + dy, terrainId, nowIso)) {
        changed += 1;
      }
    }
  }

  return changed;
}

export function paintTerrainRect(
  map: MapDocument,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  terrainId: string,
  nowIso?: string
): number {
  if (!terrainId.trim()) return 0;

  const minX = Math.max(0, Math.min(x0, x1));
  const maxX = Math.min(map.width - 1, Math.max(x0, x1));
  const minY = Math.max(0, Math.min(y0, y1));
  const maxY = Math.min(map.height - 1, Math.max(y0, y1));
  let changed = 0;

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (paintTerrainTile(map, x, y, terrainId, nowIso)) {
        changed += 1;
      }
    }
  }

  return changed;
}

export function floodFillTerrain(
  map: MapDocument,
  startX: number,
  startY: number,
  terrainId: string,
  nowIso?: string
): number {
  if (!isTileInsideMapShape(map, startX, startY) || !terrainId.trim()) return 0;

  const sourceTerrain = getTerrainAt(map, startX, startY);
  if (!sourceTerrain || sourceTerrain === terrainId) return 0;

  const sourceIndex = map.terrainPalette.indexOf(sourceTerrain);
  const targetIndex = ensurePaletteIndex(map, terrainId);
  const visited = new Uint8Array(map.width * map.height);
  const queue: number[] = [startY * map.width + startX];
  let head = 0;
  let changed = 0;

  while (head < queue.length) {
    const idx = queue[head];
    head += 1;

    if (visited[idx] === 1) continue;
    visited[idx] = 1;

    const cx = idx % map.width;
    const cy = Math.floor(idx / map.width);
    if (!isTileInsideMapShape(map, cx, cy)) continue;
    if (map.terrainCells[idx] !== sourceIndex) continue;

    map.terrainCells[idx] = targetIndex;
    changed += 1;

    if (cx > 0) queue.push(idx - 1);
    if (cx + 1 < map.width) queue.push(idx + 1);
    if (cy > 0) queue.push(idx - map.width);
    if (cy + 1 < map.height) queue.push(idx + map.width);
  }

  if (changed > 0) touchUpdatedAt(map, nowIso);
  return changed;
}

function ensureElevationCells(map: MapDocument): number[] {
  const total = map.width * map.height;
  if (!map.elevationCells || map.elevationCells.length !== total) {
    map.elevationCells = new Array<number>(total).fill(0);
  }
  return map.elevationCells;
}

export function setElevationTile(
  map: MapDocument,
  x: number,
  y: number,
  level: number,
  nowIso?: string
): boolean {
  if (!isTileInsideMapShape(map, x, y)) return false;
  const clamped = Math.max(MIN_ELEVATION_LEVEL, Math.min(MAX_ELEVATION_LEVEL, Math.round(level)));
  const cells = ensureElevationCells(map);
  const idx = y * map.width + x;
  if (cells[idx] === clamped) return false;
  cells[idx] = clamped;
  touchUpdatedAt(map, nowIso);
  return true;
}

export function adjustElevationBrush(
  map: MapDocument,
  centerX: number,
  centerY: number,
  delta: number,
  brushSize: BrushSize = 1,
  nowIso?: string
): number {
  const radius = Math.floor(brushSize / 2);
  let changed = 0;
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const tx = centerX + dx;
      const ty = centerY + dy;
      if (!isTileInsideMapShape(map, tx, ty)) continue;
      const current = getElevationAt(map, tx, ty);
      if (setElevationTile(map, tx, ty, current + delta, nowIso)) {
        changed += 1;
      }
    }
  }
  return changed;
}

export function setRampTile(
  map: MapDocument,
  x: number,
  y: number,
  upDir: RampDirection,
  nowIso?: string
): boolean {
  if (!isTileInsideMapShape(map, x, y)) return false;
  if (!map.ramps) map.ramps = [];
  const existing = map.ramps.find((r) => r.x === x && r.y === y);
  if (existing) {
    if (existing.upDir === upDir) return false;
    existing.upDir = upDir;
  } else {
    map.ramps.push({ x, y, upDir });
  }
  touchUpdatedAt(map, nowIso);
  return true;
}

export function clearRampTile(map: MapDocument, x: number, y: number, nowIso?: string): boolean {
  if (!map.ramps || map.ramps.length === 0) return false;
  const idx = map.ramps.findIndex((r) => r.x === x && r.y === y);
  if (idx === -1) return false;
  map.ramps.splice(idx, 1);
  touchUpdatedAt(map, nowIso);
  return true;
}

export function getRotatedFootprint(
  footprint: TileFootprint,
  rotation: ObjectRotation
): TileFootprint {
  if (rotation === 90 || rotation === 270) {
    return { width: footprint.height, height: footprint.width };
  }
  return { width: footprint.width, height: footprint.height };
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function canObjectsCoexist(assetIdA?: string, assetIdB?: string): boolean {
  if (!assetIdA || !assetIdB || assetIdA === assetIdB) return false;
  const a = getAssetById(assetIdA);
  const b = getAssetById(assetIdB);
  if (!a || !b) return false;
  return Boolean((a.canHostCrops && b.isCrop) || (b.canHostCrops && a.isCrop));
}

export function findObjectsAt(map: MapDocument, x: number, y: number): PlacedObject[] {
  const hits: PlacedObject[] = [];
  for (let i = 0; i < map.objects.length; i += 1) {
    const obj = map.objects[i];
    const span = getRotatedFootprint(obj.footprint, obj.rotation);
    if (x >= obj.x && x < obj.x + span.width && y >= obj.y && y < obj.y + span.height) {
      hits.push(obj);
    }
  }
  return hits;
}

export function findObjectAt(map: MapDocument, x: number, y: number): PlacedObject | null {
  for (let i = map.objects.length - 1; i >= 0; i -= 1) {
    const obj = map.objects[i];
    const span = getRotatedFootprint(obj.footprint, obj.rotation);
    if (x >= obj.x && x < obj.x + span.width && y >= obj.y && y < obj.y + span.height) {
      return obj;
    }
  }
  return null;
}

/**
 * Encuentra todos los objetos conectados (vecindad de 8 direcciones entre footprints)
 * del mismo `assetId` que el objeto de origen.
 * Si el objeto pertenece a parcelas cultivables (`canHostCrops`), también incluye
 * los cultivos (`isCrop`) plantados directamente encima de esas parcelas.
 */
export function findConnectedObjectsOfSameType(
  map: MapDocument,
  seed: PlacedObject
): PlacedObject[] {
  const sameType = map.objects.filter((obj) => obj.assetId === seed.assetId);
  const visited = new Set<string>([seed.uid]);
  const queue: PlacedObject[] = [seed];
  const cluster: PlacedObject[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    cluster.push(current);
    const spanA = getRotatedFootprint(current.footprint, current.rotation);

    for (const candidate of sameType) {
      if (visited.has(candidate.uid)) continue;
      const spanB = getRotatedFootprint(candidate.footprint, candidate.rotation);
      // Adyacencia 8-direccional (incluye diagonales para cercas a 45° y esquinas)
      const touches =
        current.x - 1 < candidate.x + spanB.width &&
        current.x + spanA.width + 1 > candidate.x &&
        current.y - 1 < candidate.y + spanB.height &&
        current.y + spanA.height + 1 > candidate.y;
      if (touches) {
        visited.add(candidate.uid);
        queue.push(candidate);
      }
    }
  }

  const seedAsset = getAssetById(seed.assetId);
  if (seedAsset?.canHostCrops) {
    for (const obj of map.objects) {
      if (visited.has(obj.uid)) continue;
      const asset = getAssetById(obj.assetId);
      if (!asset?.isCrop) continue;
      const cropSpan = getRotatedFootprint(obj.footprint, obj.rotation);
      const sitsOnCluster = cluster.some((plot) => {
        const plotSpan = getRotatedFootprint(plot.footprint, plot.rotation);
        return rectsOverlap(
          obj.x,
          obj.y,
          cropSpan.width,
          cropSpan.height,
          plot.x,
          plot.y,
          plotSpan.width,
          plotSpan.height
        );
      });
      if (sitsOnCluster) {
        visited.add(obj.uid);
        cluster.push(obj);
      }
    }
  }

  return cluster;
}

export function canPlaceObject(
  map: MapDocument,
  x: number,
  y: number,
  footprint: TileFootprint,
  rotation: ObjectRotation = 0,
  assetId?: string
): boolean {
  if (footprint.width < 1 || footprint.height < 1) return false;
  const span = getRotatedFootprint(footprint, rotation);

  if (
    !isInBounds(map, x, y) ||
    !isInBounds(map, x + span.width - 1, y + span.height - 1)
  ) {
    return false;
  }

  if (map.shape === 'hex') {
    for (let dy = 0; dy < span.height; dy += 1) {
      for (let dx = 0; dx < span.width; dx += 1) {
        if (!isTileInsideMapShape(map, x + dx, y + dy)) {
          return false;
        }
      }
    }
  }

  for (const existing of map.objects) {
    const existingSpan = getRotatedFootprint(existing.footprint, existing.rotation);
    if (
      rectsOverlap(
        x,
        y,
        span.width,
        span.height,
        existing.x,
        existing.y,
        existingSpan.width,
        existingSpan.height
      )
    ) {
      if (canObjectsCoexist(assetId, existing.assetId)) {
        continue;
      }
      return false;
    }
  }

  return true;
}

export function placeObject(
  map: MapDocument,
  input: PlaceObjectInput,
  nowIso?: string
): PlacedObject | null {
  const rotation: ObjectRotation = input.rotation ?? 0;
  if (!input.assetId.trim()) return null;
  if (!canPlaceObject(map, input.x, input.y, input.footprint, rotation, input.assetId)) return null;

  const placed: PlacedObject = {
    uid: input.uid ?? generateMapId('obj'),
    assetId: input.assetId,
    x: input.x,
    y: input.y,
    rotation,
    footprint: { width: input.footprint.width, height: input.footprint.height },
  };

  map.objects.push(placed);
  touchUpdatedAt(map, nowIso);
  return placed;
}

export function removeObjectAt(
  map: MapDocument,
  x: number,
  y: number,
  nowIso?: string
): PlacedObject | null {
  const target = findObjectAt(map, x, y);
  if (!target) return null;

  const index = map.objects.findIndex((item) => item.uid === target.uid);
  if (index === -1) return null;

  map.objects.splice(index, 1);
  touchUpdatedAt(map, nowIso);
  return target;
}

export function removeObjectByUid(map: MapDocument, uid: string, nowIso?: string): boolean {
  const index = map.objects.findIndex((item) => item.uid === uid);
  if (index === -1) return false;

  map.objects.splice(index, 1);
  touchUpdatedAt(map, nowIso);
  return true;
}
