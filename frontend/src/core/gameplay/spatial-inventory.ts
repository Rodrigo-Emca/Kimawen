import type { BagPocketId } from './types';

export const BAG_CLOSED_SPRITE_URL = './assets/ui/bolso/bag-closed.png';

export const DEFAULT_CHEST_GRID_COLS = 12;
export const DEFAULT_CHEST_GRID_ROWS = 8;

export interface BagPocketSpec {
  readonly id: BagPocketId;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
  readonly cols: number;
  readonly rows: number;
  readonly spriteUrl: string;
}

/**
 * 4 bolsillos de la mochila del viajero (organización automática estilo Pokémon):
 * - Compartimento Principal (8×4 = 32): troncos, piedras y vestimenta grande.
 * - Bolsillo Delantero (6×3 = 18, horizontal): cosechas, frutas y fibras.
 * - Lateral Izquierdo (3×3 = 9): semillas y objetos diminutos.
 * - Lateral Derecho (3×3 = 9): herramientas de mano y accesorios.
 * Total equilibrado: 68 casilleros (vs. 96 casilleros del cofre inicial 12×8).
 */
export const BAG_POCKETS: readonly BagPocketSpec[] = [
  {
    id: 'main',
    label: 'Compartimento Principal',
    shortLabel: 'Principal',
    description: 'Materiales grandes (madera, piedra) y vestimenta.',
    cols: 8,
    rows: 4,
    spriteUrl: './assets/ui/bolso/bag-main.png',
  },
  {
    id: 'front',
    label: 'Bolsillo Delantero',
    shortLabel: 'Delantero',
    description: 'Cosechas, frutos, fibras y provisiones de viaje.',
    cols: 6,
    rows: 3,
    spriteUrl: './assets/ui/bolso/bag-front.png',
  },
  {
    id: 'side-left',
    label: 'Bolsillo Lateral Izq.',
    shortLabel: 'Semillas',
    description: 'Semillas y objetos pequeños (hasta 10 por casillero).',
    cols: 3,
    rows: 3,
    spriteUrl: './assets/ui/bolso/bag-side-left.png',
  },
  {
    id: 'side-right',
    label: 'Bolsillo Lateral Der.',
    shortLabel: 'Herramientas',
    description: 'Herramientas de mano y accesorios rápidos.',
    cols: 3,
    rows: 3,
    spriteUrl: './assets/ui/bolso/bag-side-right.png',
  },
] as const;

export const TOTAL_BAG_GRID_CELLS = BAG_POCKETS.reduce((acc, p) => acc + p.cols * p.rows, 0);

const POCKET_BY_ID = new Map<BagPocketId, BagPocketSpec>(BAG_POCKETS.map((p) => [p.id, p]));

export function getBagPocketSpec(pocketId: BagPocketId): BagPocketSpec {
  return POCKET_BY_ID.get(pocketId) ?? BAG_POCKETS[0];
}

export interface SpatialGridItemLike {
  readonly id: string;
  readonly category: 'equipment' | 'consumable' | 'resource' | 'seed';
  readonly slot?: string;
  readonly stackable?: boolean;
  readonly maxStack?: number;
  readonly qty?: number;
  readonly gridW?: number;
  readonly gridH?: number;
  readonly gridX?: number;
  readonly gridY?: number;
  readonly pocket?: BagPocketId;
  readonly toolStats?: unknown;
}

export function getSpatialItemQty(item: Pick<SpatialGridItemLike, 'qty'>): number {
  return typeof item.qty === 'number' && Number.isFinite(item.qty) && item.qty > 0
    ? Math.floor(item.qty)
    : 1;
}

/**
 * Devuelve las dimensiones realistas en cuadrícula (`w × h`) de cualquier ítem.
 */
export function getItemGridSize(item: SpatialGridItemLike): { w: number; h: number } {
  if (
    typeof item.gridW === 'number' &&
    item.gridW >= 1 &&
    typeof item.gridH === 'number' &&
    item.gridH >= 1
  ) {
    return { w: Math.floor(item.gridW), h: Math.floor(item.gridH) };
  }

  if (item.category === 'seed') return { w: 1, h: 1 };
  if (item.id.startsWith('res-wood-')) return { w: 2, h: 1 };
  if (item.id === 'crop-golden-wheat') return { w: 2, h: 1 };
  if (item.category === 'resource' || item.category === 'consumable') return { w: 1, h: 1 };

  // Equipamiento y herramientas
  if (item.slot === 'accessory') return { w: 1, h: 1 };
  if (item.id === 'hand-watering-can') return { w: 1, h: 1 };
  if (item.id === 'hand-basic-axe' || item.id === 'hand-iron-pickaxe') return { w: 1, h: 2 };
  if (item.slot === 'hand' || item.slot === 'feet' || item.slot === 'head') return { w: 2, h: 1 };
  if (item.slot === 'body') return { w: 2, h: 2 };
  return { w: 1, h: 1 };
}

/**
 * Tope realista de acumulación por bloque de cuadrícula (`1..10`).
 */
export function getItemMaxStack(item: SpatialGridItemLike): number {
  if (!item.stackable) return 1;
  if (typeof item.maxStack === 'number' && Number.isFinite(item.maxStack) && item.maxStack >= 1) {
    return Math.min(10, Math.floor(item.maxStack));
  }
  if (item.category === 'seed') return 10;
  if (item.id.startsWith('res-wood-') || item.id === 'res-stone-chunk') return 5;
  if (item.id === 'res-plant-fiber') return 10;
  if (item.id === 'crop-golden-wheat') return 6;
  return 8;
}

/**
 * Resuelve automáticamente en qué bolsillo de la mochila se guarda cada objeto.
 */
export function resolveItemBagPocket(item: SpatialGridItemLike): BagPocketId {
  if (item.pocket && POCKET_BY_ID.has(item.pocket)) {
    return item.pocket;
  }
  if (item.category === 'seed') {
    return 'side-left';
  }
  if (item.slot === 'accessory' || Boolean(item.toolStats)) {
    return 'side-right';
  }
  if (item.category === 'consumable' || item.id === 'res-plant-fiber') {
    return 'front';
  }
  return 'main';
}

export function buildGridOccupancy(
  cols: number,
  rows: number,
  items: readonly SpatialGridItemLike[],
  ignoreIndex = -1
): Int16Array {
  const grid = new Int16Array(cols * rows);
  grid.fill(-1);

  for (let i = 0; i < items.length; i += 1) {
    if (i === ignoreIndex) continue;
    const item = items[i];
    if (typeof item.gridX !== 'number' || typeof item.gridY !== 'number') continue;
    const { w, h } = getItemGridSize(item);
    for (let dy = 0; dy < h; dy += 1) {
      const cy = item.gridY + dy;
      if (cy < 0 || cy >= rows) continue;
      for (let dx = 0; dx < w; dx += 1) {
        const cx = item.gridX + dx;
        if (cx < 0 || cx >= cols) continue;
        grid[cy * cols + cx] = i;
      }
    }
  }

  return grid;
}

export function canPlaceInGrid(
  cols: number,
  rows: number,
  items: readonly SpatialGridItemLike[],
  x: number,
  y: number,
  w: number,
  h: number,
  ignoreIndex = -1
): boolean {
  if (x < 0 || y < 0 || x + w > cols || y + h > rows) {
    return false;
  }
  const occ = buildGridOccupancy(cols, rows, items, ignoreIndex);
  for (let dy = 0; dy < h; dy += 1) {
    for (let dx = 0; dx < w; dx += 1) {
      if (occ[(y + dy) * cols + (x + dx)] !== -1) {
        return false;
      }
    }
  }
  return true;
}

export function findFirstFreeSpotInGrid(
  cols: number,
  rows: number,
  items: readonly SpatialGridItemLike[],
  w: number,
  h: number,
  ignoreIndex = -1
): { x: number; y: number } | null {
  if (w > cols || h > rows) return null;
  const occ = buildGridOccupancy(cols, rows, items, ignoreIndex);
  for (let y = 0; y <= rows - h; y += 1) {
    for (let x = 0; x <= cols - w; x += 1) {
      let fits = true;
      for (let dy = 0; dy < h && fits; dy += 1) {
        for (let dx = 0; dx < w; dx += 1) {
          if (occ[(y + dy) * cols + (x + dx)] !== -1) {
            fits = false;
            break;
          }
        }
      }
      if (fits) return { x, y };
    }
  }
  return null;
}

export function countUsedGridCells(items: readonly SpatialGridItemLike[]): number {
  let cells = 0;
  for (const item of items) {
    const { w, h } = getItemGridSize(item);
    cells += w * h;
  }
  return cells;
}

/**
 * Garantiza que todos los ítems de una cuadrícula tengan coordenadas `(gridX, gridY)` válidas
 * y sin superposiciones (respeta posiciones ya guardadas y reubica las faltantes o en colisión).
 */
export function ensureItemsPlacedInGrid<T extends SpatialGridItemLike>(
  cols: number,
  rows: number,
  items: readonly T[]
): T[] {
  const placed: T[] = [];
  const pending: T[] = [];

  for (const item of items) {
    const { w, h } = getItemGridSize(item);
    if (
      typeof item.gridX === 'number' &&
      typeof item.gridY === 'number' &&
      Number.isInteger(item.gridX) &&
      Number.isInteger(item.gridY) &&
      canPlaceInGrid(cols, rows, placed, item.gridX, item.gridY, w, h)
    ) {
      placed.push(item);
    } else {
      pending.push(item);
    }
  }

  for (const item of pending) {
    const { w, h } = getItemGridSize(item);
    const spot = findFirstFreeSpotInGrid(cols, rows, placed, w, h);
    if (spot) {
      placed.push({ ...item, gridX: spot.x, gridY: spot.y });
    }
  }

  return placed;
}

/**
 * Asegura colocación 2D limpia dentro de cada uno de los 4 bolsillos de la mochila.
 */
export function ensureBagItemsPlacedInPockets<T extends SpatialGridItemLike>(
  items: readonly T[]
): T[] {
  const byPocket = new Map<BagPocketId, T[]>();
  for (const pocket of BAG_POCKETS) {
    byPocket.set(pocket.id, []);
  }

  for (const item of items) {
    const pocketId = resolveItemBagPocket(item);
    byPocket.get(pocketId)!.push(item);
  }

  const placedByRef = new Map<T, T>();
  for (const pocket of BAG_POCKETS) {
    const list = byPocket.get(pocket.id) ?? [];
    const placed = ensureItemsPlacedInGrid(pocket.cols, pocket.rows, list);
    // Reasignar en el orden relativo dentro de cada bolsillo
    for (let i = 0; i < placed.length; i += 1) {
      const orig = list[i];
      if (orig) placedByRef.set(orig, placed[i]);
    }
  }

  // Preservar el orden original de `items` (importante para tests y referencias por índice)
  const result: T[] = [];
  const usedPerPocket = new Map<BagPocketId, T[]>();
  for (const pocket of BAG_POCKETS) {
    usedPerPocket.set(pocket.id, []);
  }
  for (const item of items) {
    const pocketId = resolveItemBagPocket(item);
    const spec = getBagPocketSpec(pocketId);
    const bucket = usedPerPocket.get(pocketId)!;
    const { w, h } = getItemGridSize(item);
    if (
      typeof item.gridX === 'number' &&
      typeof item.gridY === 'number' &&
      canPlaceInGrid(spec.cols, spec.rows, bucket, item.gridX, item.gridY, w, h)
    ) {
      bucket.push(item);
      result.push(item);
    } else {
      const spot = findFirstFreeSpotInGrid(spec.cols, spec.rows, bucket, w, h);
      if (spot) {
        const nextItem = { ...item, gridX: spot.x, gridY: spot.y };
        bucket.push(nextItem);
        result.push(nextItem);
      }
    }
  }

  return result;
}

/**
 * Empaqueta `qty` unidades de `template` dentro de una cuadrícula `cols × rows`:
 * - Si `preferredPos` apunta a un stack existente del mismo `id`, intenta acumular ahí primero.
 * - Si `preferredPos` está libre para `w×h`, coloca el nuevo stack exactamente ahí.
 * - El resto se acumula en stacks existentes no llenos y luego crea nuevos bloques en huecos libres.
 */
export function packItemsIntoGrid<T extends SpatialGridItemLike>(
  cols: number,
  rows: number,
  items: readonly T[],
  template: T,
  qty: number,
  preferredPos?: { x: number; y: number }
): { items: T[]; added: number; overflow: number } {
  const wanted = Math.max(1, Math.floor(qty));
  let remaining = wanted;
  const nextItems = ensureItemsPlacedInGrid(cols, rows, items);
  const isStackable = Boolean(template.stackable);
  const maxStack = getItemMaxStack(template);
  const { w, h } = getItemGridSize(template);

  // 1. Si el usuario soltó sobre un casillero concreto
  if (preferredPos && preferredPos.x >= 0 && preferredPos.y >= 0) {
    const occ = buildGridOccupancy(cols, rows, nextItems);
    if (preferredPos.x < cols && preferredPos.y < rows) {
      const hitIdx = occ[preferredPos.y * cols + preferredPos.x];
      if (hitIdx !== -1 && isStackable && nextItems[hitIdx].id === template.id) {
        const existing = nextItems[hitIdx];
        const cur = getSpatialItemQty(existing);
        const space = Math.max(0, maxStack - cur);
        if (space > 0) {
          const chunk = Math.min(space, remaining);
          nextItems[hitIdx] = { ...existing, qty: cur + chunk };
          remaining -= chunk;
        }
      } else if (
        hitIdx === -1 &&
        canPlaceInGrid(cols, rows, nextItems, preferredPos.x, preferredPos.y, w, h)
      ) {
        const chunk = isStackable ? Math.min(maxStack, remaining) : 1;
        nextItems.push({
          ...template,
          qty: chunk,
          gridX: preferredPos.x,
          gridY: preferredPos.y,
        });
        remaining -= chunk;
      }
    }
  }

  // 2. Acumular en stacks existentes del mismo ítem
  if (isStackable && remaining > 0) {
    for (let i = 0; i < nextItems.length && remaining > 0; i += 1) {
      const existing = nextItems[i];
      if (existing.id !== template.id) continue;
      const cur = getSpatialItemQty(existing);
      const space = Math.max(0, maxStack - cur);
      if (space <= 0) continue;
      const chunk = Math.min(space, remaining);
      nextItems[i] = { ...existing, qty: cur + chunk };
      remaining -= chunk;
    }
  }

  // 3. Crear nuevos bloques en los primeros espacios libres de la cuadrícula
  while (remaining > 0) {
    const spot = findFirstFreeSpotInGrid(cols, rows, nextItems, w, h);
    if (!spot) break;
    const chunk = isStackable ? Math.min(maxStack, remaining) : 1;
    nextItems.push({
      ...template,
      qty: chunk,
      gridX: spot.x,
      gridY: spot.y,
    });
    remaining -= chunk;
  }

  const added = wanted - remaining;
  return {
    items: nextItems,
    added,
    overflow: remaining,
  };
}

/**
 * Mueve un bloque dentro de la misma cuadrícula a `(targetX, targetY)`, o fusiona stacks si se suelta
 * sobre otro grupo del mismo ítem con espacio libre.
 */
export function moveOrMergeItemInGrid<T extends SpatialGridItemLike>(
  cols: number,
  rows: number,
  items: readonly T[],
  itemIndex: number,
  targetX: number,
  targetY: number
): { items: T[]; moved: boolean; merged: boolean } {
  const nextItems = ensureItemsPlacedInGrid(cols, rows, items);
  if (itemIndex < 0 || itemIndex >= nextItems.length) {
    return { items: nextItems, moved: false, merged: false };
  }

  const moving = nextItems[itemIndex];
  const { w, h } = getItemGridSize(moving);

  // Verificar si se soltó encima de otro stack del mismo tipo para fusionar
  if (
    moving.stackable &&
    targetX >= 0 &&
    targetY >= 0 &&
    targetX < cols &&
    targetY < rows
  ) {
    const occ = buildGridOccupancy(cols, rows, nextItems, itemIndex);
    const hitIdx = occ[targetY * cols + targetX];
    if (hitIdx !== -1 && nextItems[hitIdx].id === moving.id) {
      const target = nextItems[hitIdx];
      const maxStack = getItemMaxStack(target);
      const targetQty = getSpatialItemQty(target);
      const movingQty = getSpatialItemQty(moving);
      const space = Math.max(0, maxStack - targetQty);
      if (space > 0) {
        const transfer = Math.min(space, movingQty);
        nextItems[hitIdx] = { ...target, qty: targetQty + transfer };
        const left = movingQty - transfer;
        if (left <= 0) {
          nextItems.splice(itemIndex, 1);
        } else {
          nextItems[itemIndex] = { ...moving, qty: left };
        }
        return { items: nextItems, moved: true, merged: true };
      }
    }
  }

  // Movimiento libre si el destino entra dentro de la cuadrícula sin colisión
  if (canPlaceInGrid(cols, rows, nextItems, targetX, targetY, w, h, itemIndex)) {
    nextItems[itemIndex] = { ...moving, gridX: targetX, gridY: targetY };
    return { items: nextItems, moved: true, merged: false };
  }

  return { items: nextItems, moved: false, merged: false };
}
