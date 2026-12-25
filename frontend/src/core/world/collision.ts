import { getAssetById } from '../../assets/library/catalog';
import {
  ELEVATION_STEP_Y,
  getElevationAt,
  getRotatedFootprint,
  getTerrainAt,
  isInBounds,
  isTileInsideMapShape,
  type DiagonalTileOverlay,
  type MapDocument,
  type RampDirection,
  type TileSplitCorner,
} from '../map-editor';

export interface SolidBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface SolidCircle {
  cx: number;
  cz: number;
  radius: number;
}

export interface WorldCollisionMap {
  readonly width: number;
  readonly height: number;
  /** 1 = transitable en base a terreno/muelle/objetos de tile completo, 0 = bloqueado. */
  readonly tileWalkable: Uint8Array;
  /** Nivel entero discreto de elevación por tile (0 valle, -1 cráter, +1/+2 riscos). */
  readonly elevationLevels: Int8Array;
  /** Elevación base en unidades Three.js (nivel * ELEVATION_STEP_Y + cubierta de puente/muelle). */
  readonly tileElevation: Float32Array;
  /** Rampas caminables indexadas por celda `y * width + x`. */
  readonly rampsByCell: ReadonlyMap<number, RampDirection>;
  /** Cajas sólidas sub-tile (ej. troncos centrados de árboles 2×2 para permitir pasar bajo la copa). */
  readonly subTileColliders: readonly SolidBox[];
  /** Colisionadores circulares suaves (ej. tronco del Gran Árbol-Refugio sin esquinas invisibles). */
  readonly subTileCircles: readonly SolidCircle[];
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
  const elevationLevels = new Int8Array(totalCells);
  const tileElevation = new Float32Array(totalCells);
  const deckOverride = new Uint8Array(totalCells);
  const rampsByCell = new Map<number, RampDirection>();
  const subTileColliders: SolidBox[] = [];
  const subTileCircles: SolidCircle[] = [];
  const diagonalWaterByCell = new Map<
    number,
    { waterCorner: TileSplitCorner; isBaseWater: boolean }
  >();

  // 1. Terreno base, silueta hexagonal y niveles de relieve
  const protectHexRim = map.shape === 'hex' && map.width >= 20 && map.height >= 20;
  for (let y = 0; y < map.height; y += 1) {
    for (let x = 0; x < map.width; x += 1) {
      const idx = y * map.width + x;
      const elev = getElevationAt(map, x, y);
      elevationLevels[idx] = elev;
      tileElevation[idx] = elev * ELEVATION_STEP_Y;
      if (!isTileInsideMapShape(map, x, y)) {
        tileWalkable[idx] = 0;
        continue;
      }
      if (protectHexRim) {
        const isOnOuterRim =
          !isTileInsideMapShape(map, x - 1, y) ||
          !isTileInsideMapShape(map, x + 1, y) ||
          !isTileInsideMapShape(map, x, y - 1) ||
          !isTileInsideMapShape(map, x, y + 1) ||
          !isTileInsideMapShape(map, x - 1, y - 1) ||
          !isTileInsideMapShape(map, x + 1, y - 1) ||
          !isTileInsideMapShape(map, x - 1, y + 1) ||
          !isTileInsideMapShape(map, x + 1, y + 1);
        if (isOnOuterRim) {
          tileWalkable[idx] = 0;
          continue;
        }
      }
      const terrainId = getTerrainAt(map, x, y);
      tileWalkable[idx] = isWalkableTerrainId(terrainId) ? 1 : 0;
    }
  }

  for (const ramp of map.ramps ?? []) {
    if (!isTileInsideMapShape(map, ramp.x, ramp.y)) continue;
    rampsByCell.set(ramp.y * map.width + ramp.x, ramp.upDir);
  }

  // 2. Diagonales de costa (mitad tierra / mitad agua)
  for (const diag of map.diagonalTiles ?? []) {
    if (!isTileInsideMapShape(map, diag.x, diag.y)) continue;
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
        tileElevation[idx] = Math.max(
          tileElevation[idx],
          elevationLevels[idx] * ELEVATION_STEP_Y + deckHeight
        );
        diagonalWaterByCell.delete(idx);
      }
    }
  }

  // 4. Luego aplicamos objetos sólidos (`walkable: false`)
  for (const obj of map.objects) {
    const asset = getAssetById(obj.assetId);
    if (!asset || asset.walkable) continue;

    const span = getRotatedFootprint(asset.footprint, obj.rotation);

    // Gran Árbol-Refugio (5×4): contorno orgánico de 3 círculos siguiendo el tronco y las raíces
    // laterales izquierda/derecha, dejando libre el claro frontal entre las raíces y la fogata
    if (
      asset.id === 'struct-tree-refuge-abandoned' ||
      asset.id === 'struct-tree-refuge-repaired'
    ) {
      const baseX = obj.x + span.width / 2;
      const baseZ = obj.y + span.height / 2;
      subTileCircles.push(
        { cx: baseX - 0.55, cz: baseZ - 0.55, radius: 1.45 },
        { cx: baseX - 1.55, cz: baseZ + 0.45, radius: 1.05 },
        { cx: baseX + 0.45, cz: baseZ - 1.55, radius: 1.05 }
      );
      continue;
    }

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
    elevationLevels,
    tileElevation,
    rampsByCell,
    subTileColliders,
    subTileCircles,
    diagonalWaterByCell,
  };
}

function getRampDirVector(dir: RampDirection): [number, number] {
  switch (dir) {
    case 'n':
      return [0, -1];
    case 's':
      return [0, 1];
    case 'e':
      return [1, 0];
    case 'w':
      return [-1, 0];
  }
}

/**
 * Comprueba si el personaje puede pasar directamente entre dos tiles adyacentes `(ax, ay) <-> (bx, by)`
 * respetando desniveles de relieve (riscos bloquean, rampas conectan `h` con `h + 1`).
 */
export function canStepBetweenTiles(
  collision: WorldCollisionMap,
  ax: number,
  ay: number,
  bx: number,
  by: number
): boolean {
  if (
    ax < 0 ||
    ay < 0 ||
    bx < 0 ||
    by < 0 ||
    ax >= collision.width ||
    ay >= collision.height ||
    bx >= collision.width ||
    by >= collision.height
  ) {
    return false;
  }
  const idxA = ay * collision.width + ax;
  const idxB = by * collision.width + bx;
  const hA = collision.elevationLevels[idxA];
  const hB = collision.elevationLevels[idxB];
  if (hA === hB) return true;
  if (Math.abs(hA - hB) > 1) return false;

  // Subiendo de nivel h -> h+1: el tile inferior debe ser rampa apuntando hacia el superior
  const lowIdx = hA < hB ? idxA : idxB;
  const lowX = hA < hB ? ax : bx;
  const lowY = hA < hB ? ay : by;
  const highX = hA < hB ? bx : ax;
  const highY = hA < hB ? by : ay;

  const rampDir = collision.rampsByCell.get(lowIdx);
  if (!rampDir) return false;
  const [rx, ry] = getRampDirVector(rampDir);
  return (highX - lowX) * rx + (highY - lowY) * ry > 0;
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
  for (const circle of collision.subTileCircles) {
    const dx = cx - circle.cx;
    const dz = cz - circle.cz;
    if (dx * dx + dz * dz < circle.radius * circle.radius) {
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
  const idx = ty * collision.width + tx;
  const rampDir = collision.rampsByCell.get(idx);
  if (rampDir) {
    const fx = Math.max(0, Math.min(1, x - tx));
    const fz = Math.max(0, Math.min(1, z - ty));
    const t =
      rampDir === 'n' ? 1 - fz : rampDir === 's' ? fz : rampDir === 'e' ? fx : 1 - fx;
    return (collision.elevationLevels[idx] + t) * ELEVATION_STEP_Y;
  }
  return collision.tileElevation[idx];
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

function pushCircleOutOfCircle(
  cx: number,
  cz: number,
  radius: number,
  obstacle: SolidCircle
): { x: number; z: number } {
  const dx = cx - obstacle.cx;
  const dz = cz - obstacle.cz;
  const minDist = radius + obstacle.radius;
  const distSq = dx * dx + dz * dz;

  if (distSq >= minDist * minDist) {
    return { x: cx, z: cz };
  }

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    return {
      x: obstacle.cx + (dx / dist) * minDist,
      z: obstacle.cz + (dz / dist) * minDist,
    };
  }

  return {
    x: obstacle.cx + minDist * Math.SQRT1_2,
    z: obstacle.cz + minDist * Math.SQRT1_2,
  };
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

  const originTx = Math.max(0, Math.min(collision.width - 1, Math.floor(fromX)));
  const originTy = Math.max(0, Math.min(collision.height - 1, Math.floor(fromZ)));

  // Dos pasadas garantizan deslizamiento limpio en esquinas en L y bordes de riscos
  for (let pass = 0; pass < 2; pass += 1) {
    for (let ty = minTy; ty <= maxTy; ty += 1) {
      for (let tx = minTx; tx <= maxTx; tx += 1) {
        const blockedByTile = collision.tileWalkable[ty * collision.width + tx] === 0;
        const blockedByCliff =
          !blockedByTile &&
          (tx !== originTx || ty !== originTy) &&
          !canStepBetweenTiles(collision, originTx, originTy, tx, ty);
        if (blockedByTile || blockedByCliff) {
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

    for (const circle of collision.subTileCircles) {
      const reach = radius + circle.radius;
      if (Math.abs(x - circle.cx) > reach || Math.abs(z - circle.cz) > reach) {
        continue;
      }
      const resolved = pushCircleOutOfCircle(x, z, radius, circle);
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
