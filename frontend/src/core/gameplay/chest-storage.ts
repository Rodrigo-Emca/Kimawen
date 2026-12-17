import {
  addItemToBag,
  findInventoryItemById,
  getItemQty,
  type InventoryItemDefinition,
  type PlayerEquipmentState,
} from '../characters/equipment';
import type { SavedChestContainer } from '../save/types';
import { getObjectInteractivityConfig } from './catalog';

export const DEFAULT_CHEST_CAPACITY_ITEMS = 500;
export const HOMESTEAD_MAIN_CHEST_UID = 'obj-homestead-chest-main';
export const HOMESTEAD_MAIN_CHEST_STORAGE_ID = 'homestead-chest-main';

export interface ChestStorageState {
  readonly id: string;
  readonly label: string;
  readonly capacityItems: number;
  readonly items: readonly InventoryItemDefinition[];
}

export interface ChestTransferResult {
  readonly equipment: PlayerEquipmentState;
  readonly chest: ChestStorageState;
  readonly movedQty: number;
  readonly item: InventoryItemDefinition | null;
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
  options: { label?: string; capacityItems?: number; assetId?: string } = {}
): ChestStorageState {
  const cfg = options.assetId ? getObjectInteractivityConfig(options.assetId) : null;
  const capacityItems = Math.max(
    1,
    Math.floor(options.capacityItems ?? cfg?.storage?.capacityItems ?? DEFAULT_CHEST_CAPACITY_ITEMS)
  );
  const label = options.label?.trim() || cfg?.storage?.defaultLabel || 'Cofre de la Cabaña';
  return {
    id,
    label,
    capacityItems,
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

export function getChestRemainingCapacity(chest: ChestStorageState): number {
  return Math.max(0, chest.capacityItems - countChestTotalItems(chest));
}

export function addItemToChest(
  chest: ChestStorageState,
  itemId: string,
  qty = 1
): { chest: ChestStorageState; added: number; overflow: number; message?: string } {
  const template = findInventoryItemById(itemId, 1);
  if (!template) {
    return { chest, added: 0, overflow: qty, message: `Ítem desconocido: ${itemId}` };
  }

  const wanted = Math.max(1, Math.floor(qty));
  const freeCapacity = getChestRemainingCapacity(chest);
  if (freeCapacity <= 0) {
    return {
      chest,
      added: 0,
      overflow: wanted,
      message: `El cofre está lleno (${chest.capacityItems}/${chest.capacityItems} ítems).`,
    };
  }

  const allowedToAdd = Math.min(wanted, freeCapacity);
  let remaining = allowedToAdd;
  const nextItems = [...chest.items];
  const isStackable = Boolean(template.stackable);
  const maxStack = template.maxStack ?? (isStackable ? 99 : 1);

  if (isStackable) {
    for (let i = 0; i < nextItems.length && remaining > 0; i += 1) {
      const existing = nextItems[i];
      if (existing.id !== itemId) continue;
      const cur = getItemQty(existing);
      const space = Math.max(0, maxStack - cur);
      if (space <= 0) continue;
      const chunk = Math.min(space, remaining);
      nextItems[i] = { ...existing, qty: cur + chunk };
      remaining -= chunk;
    }
  }

  while (remaining > 0) {
    const chunk = isStackable ? Math.min(maxStack, remaining) : 1;
    nextItems.push({ ...template, qty: chunk });
    remaining -= chunk;
  }

  const added = allowedToAdd - remaining;
  const overflow = wanted - added;

  return {
    chest: {
      ...chest,
      items: nextItems,
    },
    added,
    overflow,
    ...(overflow > 0
      ? {
          message: `El cofre alcanzó su límite (${chest.capacityItems} ítems): se guardaron ${added} de ${wanted}.`,
        }
      : {}),
  };
}

/**
 * Transfiere un ítem (o una cantidad específica de un stack) desde la mochila del jugador hacia el cofre.
 */
export function depositBagItemToChest(
  equipment: PlayerEquipmentState,
  chest: ChestStorageState,
  bagIndex: number,
  requestedQty?: number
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

  const addedRes = addItemToChest(chest, sourceItem.id, wanted);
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
 * Transfiere un ítem (o una cantidad específica de un stack) desde el cofre hacia la mochila del jugador.
 */
export function withdrawChestItemToBag(
  equipment: PlayerEquipmentState,
  chest: ChestStorageState,
  chestIndex: number,
  requestedQty?: number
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

  const bagRes = addItemToBag(equipment, sourceItem.id, wanted);
  if (bagRes.added <= 0) {
    return {
      equipment,
      chest,
      movedQty: 0,
      item: sourceItem,
      message: bagRes.message ?? 'Tu mochila está llena.',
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
    ...(bagRes.message ? { message: bagRes.message } : {}),
  };
}

/**
 * Guarda rápidamente todos los recursos recolectados y cosechas apilables de la mochila en el cofre,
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
    if (getChestRemainingCapacity(curChest) <= 0) {
      break;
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
 * Ordena y compacta stacks repetidos dentro del cofre por categoría y nombre.
 */
export function sortAndCompactChest(chest: ChestStorageState): ChestStorageState {
  let rebuilt = createEmptyChestStorage(chest.id, {
    label: chest.label,
    capacityItems: chest.capacityItems,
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
    result[chestId] = {
      label: state.label,
      items: state.items.map((item) => ({
        itemId: item.id,
        qty: getItemQty(item),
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
    });
    for (const entry of saved.items ?? []) {
      if (!entry?.itemId || entry.qty <= 0) continue;
      chest = addItemToChest(chest, entry.itemId, entry.qty).chest;
    }
    result.set(chestId, chest);
  }

  return result;
}
