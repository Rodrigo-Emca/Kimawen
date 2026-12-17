import {
  addItemToBag,
  findInventoryItemById,
  getItemQty,
  type InventoryItemDefinition,
  type PlayerEquipmentState,
} from '../characters/equipment';
import type { SavedChestContainer } from '../save/types';
import { getObjectInteractivityConfig } from './catalog';
import {
  DEFAULT_CHEST_GRID_COLS,
  DEFAULT_CHEST_GRID_ROWS,
  countUsedGridCells,
  ensureItemsPlacedInGrid,
  moveOrMergeItemInGrid,
  packItemsIntoGrid,
  resolveItemBagPocket,
} from './spatial-inventory';
import type { BagPocketId } from './types';

export const DEFAULT_CHEST_CAPACITY_ITEMS = 500;
export const HOMESTEAD_MAIN_CHEST_UID = 'obj-homestead-chest-main';
export const HOMESTEAD_MAIN_CHEST_STORAGE_ID = 'homestead-chest-main';

export interface ChestStorageState {
  readonly id: string;
  readonly label: string;
  /** Referencia orientativa de volumen mixto (~500 unidades en 12×8). El límite real lo define la cuadrícula espacial. */
  readonly capacityItems: number;
  readonly gridCols: number;
  readonly gridRows: number;
  readonly items: readonly InventoryItemDefinition[];
}

export interface ChestTransferResult {
  readonly equipment: PlayerEquipmentState;
  readonly chest: ChestStorageState;
  readonly movedQty: number;
  readonly item: InventoryItemDefinition | null;
  readonly targetPocket?: BagPocketId;
  readonly message?: string;
}

export interface ChestBulkDepositResult {
  readonly equipment: PlayerEquipmentState;
  readonly chest: ChestStorageState;
  readonly movedTotal: number;
  readonly movedStacks: number;
  readonly message?: string;
}

export function resolveChestStorageId(objectUid: string, assetId: string): string {
  if (objectUid === HOMESTEAD_MAIN_CHEST_UID) {
    return HOMESTEAD_MAIN_CHEST_STORAGE_ID;
  }
  if (assetId === 'struct-chest-wood-mossy' && !objectUid.trim()) {
    return HOMESTEAD_MAIN_CHEST_STORAGE_ID;
  }
  return objectUid.trim() || HOMESTEAD_MAIN_CHEST_STORAGE_ID;
}

export function createEmptyChestStorage(
  id: string,
  options: {
    label?: string;
    capacityItems?: number;
    gridCols?: number;
    gridRows?: number;
    assetId?: string;
  } = {}
): ChestStorageState {
  const cfg = options.assetId ? getObjectInteractivityConfig(options.assetId) : null;
  const capacityItems = Math.max(
    1,
    Math.floor(options.capacityItems ?? cfg?.storage?.capacityItems ?? DEFAULT_CHEST_CAPACITY_ITEMS)
  );
  const gridCols = Math.max(
    4,
    Math.floor(options.gridCols ?? cfg?.storage?.gridCols ?? DEFAULT_CHEST_GRID_COLS)
  );
  const gridRows = Math.max(
    4,
    Math.floor(options.gridRows ?? cfg?.storage?.gridRows ?? DEFAULT_CHEST_GRID_ROWS)
  );
  const label = options.label?.trim() || cfg?.storage?.defaultLabel || 'Cofre de la Cabaña';
  return {
    id,
    label,
    capacityItems,
    gridCols,
    gridRows,
    items: [],
  };
}

export function countChestTotalItems(chest: ChestStorageState): number {
  let total = 0;
  for (const item of chest.items) {
    total += getItemQty(item);
  }
  return total;
}

export function countChestUsedCells(chest: ChestStorageState): number {
  return countUsedGridCells(chest.items);
}

export function getChestTotalCells(chest: ChestStorageState): number {
  return chest.gridCols * chest.gridRows;
}

export function getChestRemainingCapacity(chest: ChestStorageState): number {
  return Math.max(0, getChestTotalCells(chest) - countChestUsedCells(chest));
}

export function addItemToChest(
  chest: ChestStorageState,
  itemId: string,
  qty = 1,
  preferredPos?: { x: number; y: number }
): { chest: ChestStorageState; added: number; overflow: number; message?: string } {
  const template = findInventoryItemById(itemId, 1);
  if (!template) {
    return { chest, added: 0, overflow: qty, message: `Ítem desconocido: ${itemId}` };
  }

  const wanted = Math.max(1, Math.floor(qty));
  const packed = packItemsIntoGrid(
    chest.gridCols,
    chest.gridRows,
    chest.items,
    template,
    wanted,
    preferredPos
  );

  if (packed.added <= 0) {
    return {
      chest,
      added: 0,
      overflow: wanted,
      message: `No hay espacio libre en la cuadrícula del cofre (${chest.gridCols}×${chest.gridRows}).`,
    };
  }

  return {
    chest: {
      ...chest,
      items: packed.items,
    },
    added: packed.added,
    overflow: packed.overflow,
    ...(packed.overflow > 0
      ? {
          message: `Espacio insuficiente en el cofre: se guardaron ${packed.added} de ${wanted}.`,
        }
      : {}),
  };
}

/**
 * Mueve un bloque dentro de la cuadrícula del cofre o fusiona stacks iguales.
 */
export function moveChestItemInGrid(
  chest: ChestStorageState,
  chestIndex: number,
  targetX: number,
  targetY: number
): { chest: ChestStorageState; moved: boolean; merged: boolean } {
  const res = moveOrMergeItemInGrid(
    chest.gridCols,
    chest.gridRows,
    chest.items,
    chestIndex,
    targetX,
    targetY
  );
  if (!res.moved) {
    return { chest, moved: false, merged: false };
  }
  return {
    chest: {
      ...chest,
      items: res.items,
    },
    moved: true,
    merged: res.merged,
  };
}

/**
 * Transfiere un ítem (grupo entero al arrastrar o cantidad exacta al clic) desde la mochila al cofre.
 */
export function depositBagItemToChest(
  equipment: PlayerEquipmentState,
  chest: ChestStorageState,
  bagIndex: number,
  requestedQty?: number,
  preferredChestPos?: { x: number; y: number }
): ChestTransferResult {
  if (bagIndex < 0 || bagIndex >= equipment.bagItems.length) {
    return { equipment, chest, movedQty: 0, item: null };
  }

  const sourceItem = equipment.bagItems[bagIndex];
  const available = getItemQty(sourceItem);
  const wanted =
    typeof requestedQty === 'number' && Number.isFinite(requestedQty)
      ? Math.max(1, Math.min(available, Math.floor(requestedQty)))
      : available;

  const addedRes = addItemToChest(chest, sourceItem.id, wanted, preferredChestPos);
  if (addedRes.added <= 0) {
    return {
      equipment,
      chest,
      movedQty: 0,
      item: sourceItem,
      message: addedRes.message,
    };
  }

  const nextBag = [...equipment.bagItems];
  const leftInBag = available - addedRes.added;
  if (leftInBag <= 0) {
    nextBag.splice(bagIndex, 1);
  } else {
    nextBag[bagIndex] = { ...sourceItem, qty: leftInBag };
  }

  return {
    equipment: {
      ...equipment,
      bagItems: nextBag,
    },
    chest: addedRes.chest,
    movedQty: addedRes.added,
    item: sourceItem,
    ...(addedRes.message ? { message: addedRes.message } : {}),
  };
}

/**
 * Transfiere un ítem (grupo entero al arrastrar o cantidad exacta al clic) desde el cofre a la mochila,
 * ubicándolo automáticamente en el bolsillo que le corresponde.
 */
export function withdrawChestItemToBag(
  equipment: PlayerEquipmentState,
  chest: ChestStorageState,
  chestIndex: number,
  requestedQty?: number,
  preferredBagPos?: { x: number; y: number }
): ChestTransferResult {
  if (chestIndex < 0 || chestIndex >= chest.items.length) {
    return { equipment, chest, movedQty: 0, item: null };
  }

  const sourceItem = chest.items[chestIndex];
  const available = getItemQty(sourceItem);
  const wanted =
    typeof requestedQty === 'number' && Number.isFinite(requestedQty)
      ? Math.max(1, Math.min(available, Math.floor(requestedQty)))
      : available;

  const targetPocket = resolveItemBagPocket(sourceItem);
  const bagRes = addItemToBag(equipment, sourceItem.id, wanted, preferredBagPos);
  if (bagRes.added <= 0) {
    return {
      equipment,
      chest,
      movedQty: 0,
      item: sourceItem,
      targetPocket,
      message: bagRes.message ?? 'Tu mochila no tiene espacio libre en ese bolsillo.',
    };
  }

  const nextChestItems = [...chest.items];
  const leftInChest = available - bagRes.added;
  if (leftInChest <= 0) {
    nextChestItems.splice(chestIndex, 1);
  } else {
    nextChestItems[chestIndex] = { ...sourceItem, qty: leftInChest };
  }

  return {
    equipment: bagRes.state,
    chest: {
      ...chest,
      items: nextChestItems,
    },
    movedQty: bagRes.added,
    item: sourceItem,
    targetPocket,
    ...(bagRes.message ? { message: bagRes.message } : {}),
  };
}

/**
 * Guarda rápidamente recursos recolectados y cosechas de la mochila en el cofre,
 * manteniendo herramientas, equipamiento y semillas a mano en la mochila.
 */
export function depositResourcesFromBagToChest(
  equipment: PlayerEquipmentState,
  chest: ChestStorageState
): ChestBulkDepositResult {
  let curEq = equipment;
  let curChest = chest;
  let movedTotal = 0;
  let movedStacks = 0;
  let lastMessage: string | undefined;

  for (let i = curEq.bagItems.length - 1; i >= 0; i -= 1) {
    const item = curEq.bagItems[i];
    if (item.category !== 'resource' && item.category !== 'consumable') {
      continue;
    }
    const res = depositBagItemToChest(curEq, curChest, i);
    if (res.movedQty > 0) {
      curEq = res.equipment;
      curChest = res.chest;
      movedTotal += res.movedQty;
      movedStacks += 1;
    }
    if (res.message) {
      lastMessage = res.message;
    }
  }

  return {
    equipment: curEq,
    chest: curChest,
    movedTotal,
    movedStacks,
    ...(lastMessage ? { message: lastMessage } : {}),
  };
}

const CATEGORY_ORDER: Record<InventoryItemDefinition['category'], number> = {
  resource: 0,
  seed: 1,
  consumable: 2,
  equipment: 3,
};

/**
 * Ordena y compacta los bloques dentro de la cuadrícula del cofre (los más grandes primero
 * para empaquetar sin desperdiciar huecos).
 */
export function sortAndCompactChest(chest: ChestStorageState): ChestStorageState {
  let rebuilt = createEmptyChestStorage(chest.id, {
    label: chest.label,
    capacityItems: chest.capacityItems,
    gridCols: chest.gridCols,
    gridRows: chest.gridRows,
  });

  const sortedRaw = [...chest.items].sort((a, b) => {
    const catDiff = (CATEGORY_ORDER[a.category] ?? 9) - (CATEGORY_ORDER[b.category] ?? 9);
    if (catDiff !== 0) return catDiff;
    return a.name.localeCompare(b.name, 'es');
  });

  for (const item of sortedRaw) {
    rebuilt = addItemToChest(rebuilt, item.id, getItemQty(item)).chest;
  }

  return rebuilt;
}

export function serializeChestsToSave(
  chests: ReadonlyMap<string, ChestStorageState>
): Record<string, SavedChestContainer> {
  const result: Record<string, SavedChestContainer> = {};
  for (const [chestId, state] of chests.entries()) {
    const placed = ensureItemsPlacedInGrid(state.gridCols, state.gridRows, state.items);
    result[chestId] = {
      label: state.label,
      items: placed.map((item) => ({
        itemId: item.id,
        qty: getItemQty(item),
        ...(typeof item.gridX === 'number' ? { gridX: item.gridX } : {}),
        ...(typeof item.gridY === 'number' ? { gridY: item.gridY } : {}),
      })),
    };
  }
  return result;
}

export function restoreChestsFromSave(
  savedChests: Readonly<Record<string, SavedChestContainer>> | null | undefined,
  defaultCapacity = DEFAULT_CHEST_CAPACITY_ITEMS
): Map<string, ChestStorageState> {
  const result = new Map<string, ChestStorageState>();
  if (!savedChests) return result;

  for (const [chestId, saved] of Object.entries(savedChests)) {
    let chest = createEmptyChestStorage(chestId, {
      label: saved.label || 'Cofre de la Cabaña',
      capacityItems: defaultCapacity,
      gridCols: DEFAULT_CHEST_GRID_COLS,
      gridRows: DEFAULT_CHEST_GRID_ROWS,
    });
    for (const entry of saved.items ?? []) {
      if (!entry?.itemId || entry.qty <= 0) continue;
      const preferred =
        typeof entry.gridX === 'number' && typeof entry.gridY === 'number'
          ? { x: entry.gridX, y: entry.gridY }
          : undefined;
      chest = addItemToChest(chest, entry.itemId, entry.qty, preferred).chest;
    }
    result.set(chestId, chest);
  }

  return result;
}
