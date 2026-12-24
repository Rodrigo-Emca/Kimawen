import { getAssetById } from '../../assets/library/catalog';
import {
  getRotatedFootprint,
  getTerrainAt,
  isInBounds,
  type DiagonalTileOverlay,
  type MapDocument,
  type TileSplitCorner,
} from '../map-editor';

export interface SolidBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface WorldCollisionMap {
  readonly width: number;
  readonly height: number;
  /** 1 = transitable en base a terreno/muelle/objetos de tile completo, 0 = bloqueado. */
  readonly tileWalkable: Uint8Array;
  /** Elevación de superficie por tile (0 en suelo, >0 en puentes/muelles transitables). */
  readonly tileElevation: Float32Array;
  /** Cajas sólidas sub-tile (ej. troncos centrados de árboles 2×2 para permitir pasar bajo la copa). */
  readonly subTileColliders: readonly SolidBox[];
  /** Tiles con división diagonal donde solo una mitad triangular es agua (sin puente encima). */
  readonly diagonalWaterByCell: ReadonlyMap<number, { waterCorner: TileSplitCorner; isBaseWater: boolean }>;
}

const DECK_ELEVATION_BY_ASSET: Readonly<Record<string, number>> = {
  'dock-fishing': 0.13,
  'dock-trade': 0.17,
  'bridge-wood': 0.21,
};

function isWalkableTerrainId(terrainId: string | null): boolean {
  if (!terrainId) return false;
  const asset = getAssetById(terrainId);
  return asset ? asset.walkable : true;
}

function isPointInsideCornerTriangle(fx: number, fz: number, corner: TileSplitCorner): boolean {
  switch (corner) {
    case 'nw':
      return fx + fz <= 1;
    case 'se':
      return fx + fz >= 1;
    case 'ne':
      return fz <= fx;
    case 'sw':
      return fz >= fx;
  }
}

/**
 * Construye una grilla optimizada de transitabilidad, colisiones y elevaciones a partir
 * de un `MapDocument` real y el catálogo de assets (`walkable`).
 *
 * Reglas clave:
 * - El agua (`terrain-water-pond`, `terrain-water-river`) bloquea el paso.
 * - Puentes y muelles transitables (`bridge-wood`, `dock-fishing`, `dock-trade`)
 *   habilitan el paso **incluso sobre agua** y elevan suavemente al personaje sobre las tablas.
 * - Estructuras y props sólidos (`walkable: false`) bloquean su footprint completo;
 *   los árboles billboard 2×2 bloquean un tronco sólido centrado para caminar con naturalidad
 *   bajo los bordes de su copa.
 */
export function buildWorldCollisionMap(map: MapDocument): WorldCollisionMap {
  const totalCells = map.width * map.height;
  const tileWalkable = new Uint8Array(totalCells);
  const tileElevation = new Float32Array(totalCells);
  const deckOverride = new Uint8Array(totalCells);
  const subTileColliders: SolidBox[] = [];
  const diagonalWaterByCell = new Map<
    number,
    { waterCorner: TileSplitCorner; isBaseWater: boolean }
  >();

  // 1. Terreno base
  for (let y = 0; y < map.height; y += 1) {
    for (let x = 0; x < map.width; x += 1) {
      const idx = y * map.width + x;
      const terrainId = getTerrainAt(map, x, y);
      tileWalkable[idx] = isWalkableTerrainId(terrainId) ? 1 : 0;
    }
  }

  // 2. Diagonales de costa (mitad tierra / mitad agua)
  for (const diag of map.diagonalTiles ?? []) {
    if (!isInBounds(map, diag.x, diag.y)) continue;
    const idx = diag.y * map.width + diag.x;
    const baseWalkable = isWalkableTerrainId(getTerrainAt(map, diag.x, diag.y));
    const overlayWalkable = isWalkableTerrainId(diag.terrainId);

    if (baseWalkable !== overlayWalkable) {
      // Marcamos el tile como transitable a nivel grueso y filtramos exactamente por triángulo
      tileWalkable[idx] = 1;
      diagonalWaterByCell.set(idx, {
        waterCorner: diag.corner,
        isBaseWater: !baseWalkable,
      });
    } else {
      tileWalkable[idx] = baseWalkable ? 1 : 0;
    }
  }

  // 3. Primero aplicamos cubiertas transitables (puentes y muelles) que habilitan paso sobre agua
  for (const obj of map.objects) {
    const asset = getAssetById(obj.assetId);
    if (!asset || !asset.walkable) continue;
    const deckHeight = DECK_ELEVATION_BY_ASSET[asset.id];
    if (deckHeight === undefined) continue;

    const span = getRotatedFootprint(asset.footprint, obj.rotation);
    for (let dy = 0; dy < span.height; dy += 1) {
      for (let dx = 0; dx < span.width; dx += 1) {
        const tx = obj.x + dx;
        const ty = obj.y + dy;
        if (!isInBounds(map, tx, ty)) continue;
        const idx = ty * map.width + tx;
        tileWalkable[idx] = 1;
        deckOverride[idx] = 1;
        tileElevation[idx] = Math.max(tileElevation[idx], deckHeight);
        diagonalWaterByCell.delete(idx);
      }
    }
  }

  // 4. Luego aplicamos objetos sólidos (`walkable: false`)
  for (const obj of map.objects) {
    const asset = getAssetById(obj.assetId);
    if (!asset || asset.walkable) continue;

    const span = getRotatedFootprint(asset.footprint, obj.rotation);

    // Árboles billboard grandes (2×2+): colisionador centrado en el tronco (permite rodear la copa)
    if (
      asset.category === 'arboles' &&
      asset.renderStyle === 'billboard' &&
      span.width >= 2 &&
      span.height >= 2
    ) {
      const cx = obj.x + span.width / 2;
      const cz = obj.y + span.height / 2;
      const halfTrunk = 0.42;
      subTileColliders.push({
        minX: cx - halfTrunk,
        maxX: cx + halfTrunk,
        minZ: cz - halfTrunk,
        maxZ: cz + halfTrunk,
      });
      continue;
    }

    for (let dy = 0; dy < span.height; dy += 1) {
      for (let dx = 0; dx < span.width; dx += 1) {
        const tx = obj.x + dx;
        const ty = obj.y + dy;
        if (!isInBounds(map, tx, ty)) continue;
        const idx = ty * map.width + tx;
        // Un objeto sólido siempre bloquea incluso sobre un muelle
        tileWalkable[idx] = 0;
        if (!deckOverride[idx]) {
          diagonalWaterByCell.delete(idx);
        }
      }
    }
  }

  return {
    width: map.width,
    height: map.height,
    tileWalkable,
    tileElevation,
    subTileColliders,
    diagonalWaterByCell,
  };
}

/**
 * Consulta rápida de transitabilidad a nivel de tile completo (útil para búsqueda de spawn).
 */
export function isTileWalkable(collision: WorldCollisionMap, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= collision.width || ty >= collision.height) return false;
  const idx = ty * collision.width + tx;
  if (collision.tileWalkable[idx] === 0) return false;
  if (collision.diagonalWaterByCell.has(idx)) return false;

  const cx = tx + 0.5;
  const cz = ty + 0.5;
  for (const box of collision.subTileColliders) {
    if (cx >= box.minX && cx <= box.maxX && cz >= box.minZ && cz <= box.maxZ) {
      return false;
    }
  }
  return true;
}

/**
 * Comprueba si un punto continuo `(x, z)` cae sobre agua diagonal no cubierta por puente.
 */
function isPointInDiagonalWater(collision: WorldCollisionMap, x: number, z: number): boolean {
  const tx = Math.floor(x);
  const ty = Math.floor(z);
  if (tx < 0 || ty < 0 || tx >= collision.width || ty >= collision.height) return true;
  const diag = collision.diagonalWaterByCell.get(ty * collision.width + tx);
  if (!diag) return false;

  const fx = x - tx;
  const fz = z - ty;
  const insideOverlay = isPointInsideCornerTriangle(fx, fz, diag.waterCorner);
  return diag.isBaseWater ? !insideOverlay : insideOverlay;
}

/**
 * Devuelve la elevación del suelo bajo `(x, z)` (0 en terreno normal, >0 en puentes/muelles).
 */
export function getSurfaceElevationAt(
  collision: WorldCollisionMap,
  x: number,
  z: number
): number {
  const tx = Math.floor(x);
  const ty = Math.floor(z);
  if (tx < 0 || ty < 0 || tx >= collision.width || ty >= collision.height) return 0;
  return collision.tileElevation[ty * collision.width + tx];
}

function pushCircleOutOfBox(
  cx: number,
  cz: number,
  radius: number,
  box: SolidBox
): { x: number; z: number } {
  const closestX = Math.max(box.minX, Math.min(cx, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(cz, box.maxZ));
  const dx = cx - closestX;
  const dz = cz - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return { x: cx, z: cz };
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist;
    return {
      x: cx + (dx / dist) * push,
      z: cz + (dz / dist) * push,
    };
  }

  // El centro del círculo cayó dentro de la caja: expulsar por el eje de menor penetración
  const penLeft = cx - box.minX;
  const penRight = box.maxX - cx;
  const penTop = cz - box.minZ;
  const penBottom = box.maxZ - cz;
  const minPen = Math.min(penLeft, penRight, penTop, penBottom);

  if (minPen === penLeft) return { x: box.minX - radius, z: cz };
  if (minPen === penRight) return { x: box.maxX + radius, z: cz };
  if (minPen === penTop) return { x: cx, z: box.minZ - radius };
  return { x: cx, z: box.maxZ + radius };
}

function resolveSingleStep(
  collision: WorldCollisionMap,
  fromX: number,
  fromZ: number,
  targetX: number,
  targetZ: number,
  radius: number
): { x: number; z: number } {
  let x = Math.max(radius, Math.min(collision.width - radius, targetX));
  let z = Math.max(radius, Math.min(collision.height - radius, targetZ));

  const minTx = Math.max(0, Math.floor(x - radius) - 1);
  const maxTx = Math.min(collision.width - 1, Math.floor(x + radius) + 1);
  const minTy = Math.max(0, Math.floor(z - radius) - 1);
  const maxTy = Math.min(collision.height - 1, Math.floor(z + radius) + 1);

  // Dos pasadas garantizan deslizamiento limpio en esquinas en L
  for (let pass = 0; pass < 2; pass += 1) {
    for (let ty = minTy; ty <= maxTy; ty += 1) {
      for (let tx = minTx; tx <= maxTx; tx += 1) {
        if (collision.tileWalkable[ty * collision.width + tx] === 0) {
          const resolved = pushCircleOutOfBox(x, z, radius, {
            minX: tx,
            maxX: tx + 1,
            minZ: ty,
            maxZ: ty + 1,
          });
          x = resolved.x;
          z = resolved.z;
        }
      }
    }

    for (const box of collision.subTileColliders) {
      if (
        x + radius < box.minX ||
        x - radius > box.maxX ||
        z + radius < box.minZ ||
        z - radius > box.maxZ
      ) {
        continue;
      }
      const resolved = pushCircleOutOfBox(x, z, radius, box);
      x = resolved.x;
      z = resolved.z;
    }
  }

  // Protección adicional contra orillas diagonales de agua: deslizar en X o Z por separado
  const hitsDiagonalWater = (px: number, pz: number): boolean =>
    isPointInDiagonalWater(collision, px, pz) ||
    isPointInDiagonalWater(collision, px + radius * 0.65, pz) ||
    isPointInDiagonalWater(collision, px - radius * 0.65, pz) ||
    isPointInDiagonalWater(collision, px, pz + radius * 0.65) ||
    isPointInDiagonalWater(collision, px, pz - radius * 0.65);

  if (hitsDiagonalWater(x, z)) {
    if (!hitsDiagonalWater(x, fromZ)) {
      z = fromZ;
    } else if (!hitsDiagonalWater(fromX, z)) {
      x = fromX;
    } else {
      x = fromX;
      z = fromZ;
    }
  }

  return {
    x: Math.max(radius, Math.min(collision.width - radius, x)),
    z: Math.max(radius, Math.min(collision.height - radius, z)),
  };
}

/**
 * Resuelve el desplazamiento continuo de un personaje circular sobre la grilla de colisiones,
 * subdividiendo pasos largos para evitar atravesar cercas o muros en picos de fotogramas
 * y ofreciendo deslizamiento suave contra bordes y esquinas.
 */
export function resolveCircleMovement(
  collision: WorldCollisionMap,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  radius: number
): { x: number; z: number } {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const distance = Math.hypot(dx, dz);
  const maxStep = 0.22;
  const steps = Math.max(1, Math.ceil(distance / maxStep));

  let curX = fromX;
  let curZ = fromZ;
  for (let i = 1; i <= steps; i += 1) {
    const nextX = curX + dx / steps;
    const nextZ = curZ + dz / steps;
    const resolved = resolveSingleStep(collision, curX, curZ, nextX, nextZ, radius);
    curX = resolved.x;
    curZ = resolved.z;
  }

  return { x: curX, z: curZ };
}

export type { DiagonalTileOverlay };
