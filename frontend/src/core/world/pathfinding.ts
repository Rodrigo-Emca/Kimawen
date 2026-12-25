import { getAssetById } from '../../assets/library/catalog';
import {
  findObjectsAt,
  getElevationAt,
  getRotatedFootprint,
  getTerrainAt,
  isInBounds,
  type MapDocument,
  type PlacedObject,
} from '../map-editor';
import { canStepBetweenTiles, isTileWalkable, type WorldCollisionMap } from './collision';
import { getValleyBoundaryMessage, isOutsidePlayableValley } from './valley-boundary';

export interface Waypoint {
  x: number;
  z: number;
}

export interface PathResultSuccess {
  ok: true;
  waypoints: Waypoint[];
}

export interface PathResultBlocked {
  ok: false;
  obstacleLabel: string;
  message: string;
}

export type PathResult = PathResultSuccess | PathResultBlocked;

const SQRT2 = Math.SQRT2;
const NEIGHBORS_8: readonly [number, number, number][] = [
  [0, -1, 1],
  [1, 0, 1],
  [0, 1, 1],
  [-1, 0, 1],
  [1, -1, SQRT2],
  [1, 1, SQRT2],
  [-1, 1, SQRT2],
  [-1, -1, SQRT2],
];

/** Cola de prioridad binaria mínima ligera para A* sobre grillas de hasta 160×160. */
class MinHeap {
  private readonly ids: number[] = [];
  private readonly scores: number[] = [];

  public get size(): number {
    return this.ids.length;
  }

  public push(id: number, score: number): void {
    this.ids.push(id);
    this.scores.push(score);
    this.bubbleUp(this.ids.length - 1);
  }

  public pop(): number {
    const topId = this.ids[0];
    const lastId = this.ids.pop()!;
    const lastScore = this.scores.pop()!;
    if (this.ids.length > 0) {
      this.ids[0] = lastId;
      this.scores[0] = lastScore;
      this.sinkDown(0);
    }
    return topId;
  }

  private bubbleUp(idx: number): void {
    let i = idx;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.scores[i] >= this.scores[parent]) break;
      this.swap(i, parent);
      i = parent;
    }
  }

  private sinkDown(idx: number): void {
    const len = this.ids.length;
    let i = idx;
    while (true) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      if (left < len && this.scores[left] < this.scores[smallest]) smallest = left;
      if (right < len && this.scores[right] < this.scores[smallest]) smallest = right;
      if (smallest === i) break;
      this.swap(i, smallest);
      i = smallest;
    }
  }

  private swap(a: number, b: number): void {
    const tmpId = this.ids[a];
    this.ids[a] = this.ids[b];
    this.ids[b] = tmpId;
    const tmpScore = this.scores[a];
    this.scores[a] = this.scores[b];
    this.scores[b] = tmpScore;
  }
}

function octileHeuristic(ax: number, ay: number, bx: number, by: number): number {
  const dx = Math.abs(ax - bx);
  const dy = Math.abs(ay - by);
  const minD = Math.min(dx, dy);
  const maxD = Math.max(dx, dy);
  return maxD + (SQRT2 - 1) * minD;
}

/**
 * Traduce un tile bloqueado `(tx, ty)` a un nombre claro y natural para el jugador
 * (ej. "Río", "Estanque", "Cerca", "Cabaña", "Árbol", "Roca").
 */
export function describeObstacleAtTile(map: MapDocument, tx: number, ty: number): string {
  if (isOutsidePlayableValley(map, tx, ty)) {
    return 'Límite del valle';
  }

  const objects = findObjectsAt(map, tx, ty);
  for (let i = objects.length - 1; i >= 0; i -= 1) {
    const asset = getAssetById(objects[i].assetId);
    if (!asset || asset.walkable) continue;
    if (asset.category === 'arboles') return 'Árbol';
    if (asset.id.startsWith('struct-tree-refuge')) return 'Árbol-Refugio';
    if (asset.id.startsWith('struct-cabin')) return 'Cabaña';
    if (asset.id.startsWith('bridge-wood-broken')) return 'Puente roto';
    if (asset.id.startsWith('struct-fence')) return 'Cerca';
    if (asset.id.startsWith('res-rock')) return 'Roca';
    if (asset.id.startsWith('res-log')) return 'Tronco';
    if (asset.id.startsWith('res-stump')) return 'Tocón';
    if (asset.id.startsWith('res-crate')) return 'Cajón';
    if (asset.id.startsWith('plant-bush')) return 'Arbusto';
    return asset.name;
  }

  const terrainId = getTerrainAt(map, tx, ty);
  if (terrainId === 'terrain-water-river') return 'Río';
  if (terrainId === 'terrain-water-pond') return 'Estanque';

  // Revisar si tiene mitad diagonal de agua
  const diag = map.diagonalTiles?.find((d) => d.x === tx && d.y === ty);
  if (diag) {
    if (diag.terrainId === 'terrain-water-river') return 'Río';
    if (diag.terrainId === 'terrain-water-pond') return 'Estanque';
  }

  if (getElevationAt(map, tx, ty) !== 0) {
    return 'Risco';
  }

  return 'Obstáculo';
}

function buildBlockedMessage(obstacleLabel: string): string {
  if (obstacleLabel === 'Límite del valle') {
    return getValleyBoundaryMessage(0);
  }
  return `No es posible llegar ahí por ahora (Obstáculo: ${obstacleLabel})`;
}

/**
 * Comprueba si existe línea directa caminable entre dos puntos en tiles (muestreo fino)
 * para suavizar el camino de A* y evitar movimiento en zig-zag innecesario.
 */
function hasWalkableLineOfSight(
  collision: WorldCollisionMap,
  ax: number,
  az: number,
  bx: number,
  bz: number
): boolean {
  const dist = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(2, Math.ceil(dist * 3.5));
  const clearance = 0.24;

  let prevTx = Math.floor(ax);
  let prevTy = Math.floor(az);

  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    const px = ax + (bx - ax) * t;
    const pz = az + (bz - az) * t;
    const curTx = Math.floor(px);
    const curTy = Math.floor(pz);
    if (
      !isTileWalkable(collision, curTx, curTy) ||
      !isTileWalkable(collision, Math.floor(px + clearance), Math.floor(pz)) ||
      !isTileWalkable(collision, Math.floor(px - clearance), Math.floor(pz)) ||
      !isTileWalkable(collision, Math.floor(px), Math.floor(pz + clearance)) ||
      !isTileWalkable(collision, Math.floor(px), Math.floor(pz - clearance))
    ) {
      return false;
    }
    if ((curTx !== prevTx || curTy !== prevTy) && !canStepBetweenTiles(collision, prevTx, prevTy, curTx, curTy)) {
      return false;
    }
    prevTx = curTx;
    prevTy = curTy;
  }
  return true;
}

function smoothWaypoints(collision: WorldCollisionMap, raw: Waypoint[]): Waypoint[] {
  if (raw.length <= 2) return raw;
  const smoothed: Waypoint[] = [raw[0]];
  let anchorIdx = 0;

  while (anchorIdx < raw.length - 1) {
    let farthest = anchorIdx + 1;
    for (let test = raw.length - 1; test > anchorIdx + 1; test -= 1) {
      if (
        hasWalkableLineOfSight(
          collision,
          raw[anchorIdx].x,
          raw[anchorIdx].z,
          raw[test].x,
          raw[test].z
        )
      ) {
        farthest = test;
        break;
      }
    }
    smoothed.push(raw[farthest]);
    anchorIdx = farthest;
  }

  return smoothed;
}

function findNearestWalkableTile(
  collision: WorldCollisionMap,
  originTx: number,
  originTy: number,
  maxRadius = 2
): { x: number; y: number } | null {
  if (isTileWalkable(collision, originTx, originTy)) {
    return { x: originTx, y: originTy };
  }
  for (let r = 1; r <= maxRadius; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        if (isTileWalkable(collision, originTx + dx, originTy + dy)) {
          return { x: originTx + dx, y: originTy + dy };
        }
      }
    }
  }
  return null;
}

/**
 * Calcula la ruta óptima desde `(startX, startZ)` hasta `(goalX, goalZ)` usando A* (8 direcciones
 * sin corte de esquinas) + suavizado de línea de vista.
 * Si el destino está bloqueado o aislado (ej. al otro lado de un río sin puente o dentro de cercas),
 * analiza la frontera bloqueada más cercana al destino e informa qué obstáculo impide el paso.
 */
export function findWorldPath(
  map: MapDocument,
  collision: WorldCollisionMap,
  startX: number,
  startZ: number,
  goalX: number,
  goalZ: number
): PathResult {
  const goalTx = Math.floor(goalX);
  const goalTy = Math.floor(goalZ);

  if (!isInBounds(map, goalTx, goalTy)) {
    const label = 'Límite del mapa';
    return { ok: false, obstacleLabel: label, message: buildBlockedMessage(label) };
  }

  if (!isTileWalkable(collision, goalTx, goalTy)) {
    const label = describeObstacleAtTile(map, goalTx, goalTy);
    return { ok: false, obstacleLabel: label, message: buildBlockedMessage(label) };
  }

  const startTile = findNearestWalkableTile(collision, Math.floor(startX), Math.floor(startZ), 2);
  if (!startTile) {
    const label = 'Terreno bloqueado';
    return { ok: false, obstacleLabel: label, message: buildBlockedMessage(label) };
  }

  const width = collision.width;
  const height = collision.height;
  const startIdx = startTile.y * width + startTile.x;
  const goalIdx = goalTy * width + goalTx;

  if (startIdx === goalIdx) {
    return {
      ok: true,
      waypoints: [{ x: goalTx + 0.5, z: goalTy + 0.5 }],
    };
  }

  const total = width * height;
  const gScore = new Float32Array(total);
  gScore.fill(Infinity);
  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);
  const closed = new Uint8Array(total);

  const open = new MinHeap();
  gScore[startIdx] = 0;
  open.push(startIdx, octileHeuristic(startTile.x, startTile.y, goalTx, goalTy));

  // Registramos el obstáculo adyacente a la frontera alcanzada más cercano al destino
  // para explicar con precisión por qué no se puede cruzar (ej. Río, Estanque, Cerca).
  let bestBarrierDist = Infinity;
  let bestBarrierTile: { x: number; y: number } | null = null;

  let found = false;

  while (open.size > 0) {
    const current = open.pop();
    if (closed[current]) continue;
    closed[current] = 1;

    if (current === goalIdx) {
      found = true;
      break;
    }

    const cx = current % width;
    const cy = (current - cx) / width;
    const currentG = gScore[current];

    for (let i = 0; i < NEIGHBORS_8.length; i += 1) {
      const [dx, dy, stepCost] = NEIGHBORS_8[i];
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;

      const nIdx = ny * width + nx;
      if (closed[nIdx]) continue;

      if (!isTileWalkable(collision, nx, ny) || !canStepBetweenTiles(collision, cx, cy, nx, ny)) {
        // Solo evaluamos vecinos cardinales bloqueados para diagnosticar la barrera real
        if (dx === 0 || dy === 0) {
          const distToGoal = Math.hypot(nx - goalTx, ny - goalTy);
          if (distToGoal < bestBarrierDist) {
            bestBarrierDist = distToGoal;
            bestBarrierTile = { x: nx, y: ny };
          }
        }
        continue;
      }

      // Evita cortar esquinas en movimientos diagonales o trepar riscos por la esquina
      if (dx !== 0 && dy !== 0) {
        if (
          !isTileWalkable(collision, cx + dx, cy) ||
          !isTileWalkable(collision, cx, cy + dy) ||
          !canStepBetweenTiles(collision, cx, cy, cx + dx, cy) ||
          !canStepBetweenTiles(collision, cx, cy, cx, cy + dy) ||
          !canStepBetweenTiles(collision, cx + dx, cy, nx, ny) ||
          !canStepBetweenTiles(collision, cx, cy + dy, nx, ny)
        ) {
          continue;
        }
      }

      const tentativeG = currentG + stepCost;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        const fScore = tentativeG + octileHeuristic(nx, ny, goalTx, goalTy);
        open.push(nIdx, fScore);
      }
    }
  }

  if (!found) {
    const label = bestBarrierTile
      ? describeObstacleAtTile(map, bestBarrierTile.x, bestBarrierTile.y)
      : 'Camino bloqueado';
    return {
      ok: false,
      obstacleLabel: label,
      message: buildBlockedMessage(label),
    };
  }

  // Reconstruir ruta de tiles y aplicar suavizado orgánico
  const reversed: Waypoint[] = [];
  let trace = goalIdx;
  while (trace !== -1 && trace !== startIdx) {
    const tx = trace % width;
    const ty = (trace - tx) / width;
    reversed.push({ x: tx + 0.5, z: ty + 0.5 });
    trace = cameFrom[trace];
  }
  reversed.reverse();

  const fullChain: Waypoint[] = [{ x: startX, z: startZ }, ...reversed];
  const smoothed = smoothWaypoints(collision, fullChain);
  // Quitamos el punto inicial (donde ya está el jugador)
  return {
    ok: true,
    waypoints: smoothed.slice(1),
  };
}

/**
 * Encuentra el mejor punto caminable para acercarse a un objeto (opción «Ir aquí» del menú contextual):
 * - Si el objeto es transitable (ej. muelle o parcela de huerta), prioriza su centro/tile.
 * - Si es sólido (ej. árbol, cabaña, roca, cerca), busca el tile libre perimetral más cercano al jugador.
 */
export function findApproachTileForObject(
  map: MapDocument,
  collision: WorldCollisionMap,
  object: PlacedObject,
  fromX: number,
  fromZ: number
): Waypoint | null {
  const asset = getAssetById(object.assetId);
  const span = asset
    ? getRotatedFootprint(asset.footprint, object.rotation)
    : { width: 1, height: 1 };

  const candidates: { x: number; y: number; dist: number }[] = [];

  if (asset?.walkable) {
    for (let dy = 0; dy < span.height; dy += 1) {
      for (let dx = 0; dx < span.width; dx += 1) {
        const tx = object.x + dx;
        const ty = object.y + dy;
        if (isTileWalkable(collision, tx, ty)) {
          candidates.push({
            x: tx,
            y: ty,
            dist: Math.hypot(tx + 0.5 - fromX, ty + 0.5 - fromZ),
          });
        }
      }
    }
  }

  if (candidates.length === 0) {
    // Buscamos un anillo alrededor del footprint del objeto
    for (let ty = object.y - 1; ty <= object.y + span.height; ty += 1) {
      for (let tx = object.x - 1; tx <= object.x + span.width; tx += 1) {
        const inside =
          tx >= object.x &&
          tx < object.x + span.width &&
          ty >= object.y &&
          ty < object.y + span.height;
        if (inside && !isTileWalkable(collision, tx, ty)) continue;
        if (!isInBounds(map, tx, ty) || !isTileWalkable(collision, tx, ty)) continue;
        candidates.push({
          x: tx,
          y: ty,
          dist: Math.hypot(tx + 0.5 - fromX, ty + 0.5 - fromZ),
        });
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.dist - b.dist);

  // Elegimos el primer candidato realmente alcanzable por A*
  for (const cand of candidates) {
    const attempt = findWorldPath(map, collision, fromX, fromZ, cand.x + 0.5, cand.y + 0.5);
    if (attempt.ok) {
      return { x: cand.x + 0.5, z: cand.y + 0.5 };
    }
  }

  // Ninguno alcanzable: devolvemos el más cercano para que findWorldPath diagnostique el obstáculo real
  return { x: candidates[0].x + 0.5, z: candidates[0].y + 0.5 };
}

export interface FrontApproachSuccess {
  ok: true;
  alreadyInFront: boolean;
  waypoint: Waypoint;
  waypoints: Waypoint[];
}

export interface FrontApproachBlocked {
  ok: false;
  obstacleLabel: string;
  message: string;
}

export type FrontApproachResult = FrontApproachSuccess | FrontApproachBlocked;

/**
 * Devuelve los tiles ubicados directamente frente a la cara frontal (+Z local rotado)
 * de un objeto según su footprint y rotación (0°=Sur, 90°=Oeste, 180°=Norte, 270°=Este).
 * Aplica tanto a cofres grandes (2×1) como a cofres chicos de tesoro (1×1) en cualquier mapa.
 */
export function getObjectFrontTiles(object: PlacedObject): { x: number; y: number }[] {
  const asset = getAssetById(object.assetId);
  const span = asset
    ? getRotatedFootprint(asset.footprint, object.rotation)
    : { width: Math.max(1, object.footprint?.width ?? 1), height: Math.max(1, object.footprint?.height ?? 1) };

  const normalizedRot = ((object.rotation % 360) + 360) % 360;
  const tiles: { x: number; y: number }[] = [];

  if (normalizedRot === 0) {
    // Frente hacia +Z (Sur)
    for (let dx = 0; dx < span.width; dx += 1) {
      tiles.push({ x: object.x + dx, y: object.y + span.height });
    }
    return tiles;
  }
  if (normalizedRot === 90) {
    // Frente hacia -X (Oeste)
    for (let dy = 0; dy < span.height; dy += 1) {
      tiles.push({ x: object.x - 1, y: object.y + dy });
    }
    return tiles;
  }
  if (normalizedRot === 180) {
    // Frente hacia -Z (Norte)
    for (let dx = 0; dx < span.width; dx += 1) {
      tiles.push({ x: object.x + dx, y: object.y - 1 });
    }
    return tiles;
  }
  if (normalizedRot === 270) {
    // Frente hacia +X (Este)
    for (let dy = 0; dy < span.height; dy += 1) {
      tiles.push({ x: object.x + span.width, y: object.y + dy });
    }
    return tiles;
  }

  // Rotaciones diagonales (45°/135°/225°/315°): proyectar vector frontal local (+Z) rotado por -rotRad
  const rotRad = -(normalizedRot * Math.PI) / 180;
  const fx = Math.sin(rotRad);
  const fz = Math.cos(rotRad);
  const cx = object.x + span.width * 0.5;
  const cz = object.y + span.height * 0.5;
  const reachX = span.width * 0.5 + 0.65;
  const reachZ = span.height * 0.5 + 0.65;

  const primaryTx = Math.floor(cx + fx * reachX);
  const primaryTy = Math.floor(cz + fz * reachZ);
  const seen = new Set<string>();
  const addUnique = (x: number, y: number): void => {
    const inside =
      x >= object.x && x < object.x + span.width && y >= object.y && y < object.y + span.height;
    if (inside) return;
    const key = `${x},${y}`;
    if (!seen.has(key)) {
      seen.add(key);
      tiles.push({ x, y });
    }
  };
  addUnique(primaryTx, primaryTy);
  addUnique(Math.floor(cx + Math.sign(fx) * reachX), Math.floor(cz));
  addUnique(Math.floor(cx), Math.floor(cz + Math.sign(fz) * reachZ));
  return tiles;
}

/**
 * Exige que el jugador pueda pararse directamente frente al objeto (ej. frente al cierre de un cofre).
 * - Si ya está parado sobre un tile frontal caminable, habilita la interacción en el acto.
 * - Si está lejos o de costado/espaldas, calcula ruta A* únicamente hacia los tiles frontales.
 * - Si todos los tiles frontales están ocupados o inaccesibles por obstáculos, bloquea la apertura.
 */
export function findFrontApproachForObject(
  map: MapDocument,
  collision: WorldCollisionMap,
  object: PlacedObject,
  fromX: number,
  fromZ: number
): FrontApproachResult {
  const frontTiles = getObjectFrontTiles(object);
  if (frontTiles.length === 0) {
    return {
      ok: false,
      obstacleLabel: 'Obstáculo',
      message: 'No es posible acercarse frente a este objeto.',
    };
  }

  const playerTx = Math.floor(fromX);
  const playerTy = Math.floor(fromZ);

  // 1. Si el jugador ya está parado sobre uno de los tiles frontales caminables
  for (const tile of frontTiles) {
    if (!isInBounds(map, tile.x, tile.y) || !isTileWalkable(collision, tile.x, tile.y)) {
      continue;
    }
    const txCenter = tile.x + 0.5;
    const tzCenter = tile.y + 0.5;
    const sameTile = playerTx === tile.x && playerTy === tile.y;
    const veryClose = Math.hypot(txCenter - fromX, tzCenter - fromZ) <= 0.62;
    if (sameTile || veryClose) {
      return {
        ok: true,
        alreadyInFront: true,
        waypoint: { x: txCenter, z: tzCenter },
        waypoints: [],
      };
    }
  }

  // 2. Probar tiles frontales caminables ordenados del más cercano al más lejano
  const walkableFront = frontTiles
    .filter((tile) => isInBounds(map, tile.x, tile.y) && isTileWalkable(collision, tile.x, tile.y))
    .map((tile) => ({
      ...tile,
      dist: Math.hypot(tile.x + 0.5 - fromX, tile.y + 0.5 - fromZ),
    }))
    .sort((a, b) => a.dist - b.dist);

  let lastBlockedReason: { obstacleLabel: string; message: string } | null = null;

  for (const cand of walkableFront) {
    const goal = { x: cand.x + 0.5, z: cand.y + 0.5 };
    const path = findWorldPath(map, collision, fromX, fromZ, goal.x, goal.z);
    if (path.ok) {
      return {
        ok: true,
        alreadyInFront: false,
        waypoint: goal,
        waypoints: path.waypoints,
      };
    }
    if (!lastBlockedReason) {
      lastBlockedReason = { obstacleLabel: path.obstacleLabel, message: path.message };
    }
  }

  // 3. Todos los tiles frontales están bloqueados por obstáculos o el camino hacia ellos está cortado
  if (lastBlockedReason) {
    return {
      ok: false,
      obstacleLabel: lastBlockedReason.obstacleLabel,
      message: `No podés abrir el cofre: hay un obstáculo impidiendo ponerse frente a él (${lastBlockedReason.obstacleLabel}).`,
    };
  }

  const firstFront = frontTiles[0];
  const obstacleLabel = describeObstacleAtTile(map, firstFront.x, firstFront.y);
  return {
    ok: false,
    obstacleLabel,
    message: `No podés abrir el cofre: hay un obstáculo frente a él (${obstacleLabel}).`,
  };
}
