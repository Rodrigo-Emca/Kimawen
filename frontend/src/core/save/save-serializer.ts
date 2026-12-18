import {
  createPlayerCharacterProfile,
  createStarterEquipmentState,
  EQUIPMENT_SLOTS,
  findInventoryItemById,
  getCharacterSpeciesById,
  getItemQty,
  STARTER_TRAVEL_BAG,
  type CharacterGender,
  type EquipmentSlotId,
  type InventoryItemDefinition,
  type PlayerCharacterProfile,
  type PlayerEquipmentState,
} from '../characters';
import { ensureBagItemsPlacedInPockets } from '../gameplay/spatial-inventory';
import type { ObjectRotation } from '../map-editor';
import {
  MAX_PLAYER_MARKERS,
  sanitizePlayerMarkers,
  type PlayerWorldDiscoveryState,
} from '../world-atlas';
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  DEFAULT_SAVE_MAP_ID,
  type KimawenSavePayloadV1,
  type SavedChestContainer,
  type SavedEconomyData,
  type SavedHomesteadData,
  type SavedInventoryData,
  type SavedLocationData,
  type SavedQuestsData,
  type SavedWorldFlags,
  type SavedWorldProgressData,
} from './types';

const VALID_GENDERS = new Set<CharacterGender>(['femenino', 'masculino', 'no-binario']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function toStringArray(value: unknown, maxItems = 500): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.trim()) {
      result.push(item.trim());
      if (result.length >= maxItems) break;
    }
  }
  return result;
}

function toFiniteNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return null;
}

export function serializeEquipmentToSaveInventory(
  equipment: PlayerEquipmentState,
  existingChests: Readonly<Record<string, SavedChestContainer>> = {}
): SavedInventoryData {
  const equippedIds: Partial<Record<EquipmentSlotId, string | null>> = {};
  for (const slotMeta of EQUIPMENT_SLOTS) {
    equippedIds[slotMeta.id] = equipment.equipped[slotMeta.id]?.id ?? null;
  }

  return {
    equippedIds,
    bagItemIds: equipment.bagItems.map((item) => item.id),
    bagStacks: equipment.bagItems.map((item) => ({
      itemId: item.id,
      qty: getItemQty(item),
      ...(typeof item.gridX === 'number' ? { gridX: item.gridX } : {}),
      ...(typeof item.gridY === 'number' ? { gridY: item.gridY } : {}),
    })),
    chests: existingChests,
  };
}

export function restoreEquipmentFromSaveInventory(
  saved: SavedInventoryData | null | undefined
): PlayerEquipmentState {
  if (!saved) {
    return createStarterEquipmentState();
  }

  const hasExplicitEquipped =
    saved.equippedIds && Object.keys(saved.equippedIds).length > 0;
  const hasBagData =
    (Array.isArray(saved.bagStacks) && saved.bagStacks.length > 0) ||
    saved.bagItemIds.length > 0;
  const hasChestData = Boolean(saved.chests && Object.keys(saved.chests).length > 0);
  if (!hasExplicitEquipped && !hasBagData && !hasChestData) {
    return createStarterEquipmentState();
  }

  const equipped: Record<EquipmentSlotId, InventoryItemDefinition | null> = {
    head: null,
    body: null,
    feet: null,
    hand: null,
    accessory: null,
    bag: STARTER_TRAVEL_BAG,
  };

  for (const slotMeta of EQUIPMENT_SLOTS) {
    const itemId = saved.equippedIds?.[slotMeta.id];
    if (typeof itemId === 'string' && itemId.trim()) {
      const resolved = findInventoryItemById(itemId.trim());
      if (resolved && resolved.slot === slotMeta.id) {
        equipped[slotMeta.id] = resolved;
      }
    } else if (slotMeta.id !== 'bag') {
      equipped[slotMeta.id] = null;
    }
  }

  if (!equipped.bag) {
    equipped.bag = STARTER_TRAVEL_BAG;
  }

  const bagItems: InventoryItemDefinition[] = [];
  if (Array.isArray(saved.bagStacks) && saved.bagStacks.length > 0) {
    for (const stack of saved.bagStacks) {
      const resolved = findInventoryItemById(stack.itemId, stack.qty);
      if (resolved) {
        bagItems.push({
          ...resolved,
          ...(typeof stack.gridX === 'number' ? { gridX: stack.gridX } : {}),
          ...(typeof stack.gridY === 'number' ? { gridY: stack.gridY } : {}),
        });
      }
    }
  } else {
    for (const id of saved.bagItemIds) {
      const resolved = findInventoryItemById(id);
      if (resolved) {
        bagItems.push(resolved);
      }
    }
  }

  return { equipped, bagItems: ensureBagItemsPlacedInPockets(bagItems) };
}

export function createEmptySavePayload(
  character: PlayerCharacterProfile,
  options: {
    mapId?: string;
    equipment?: PlayerEquipmentState;
    discovery?: PlayerWorldDiscoveryState | null;
    location?: Partial<SavedLocationData>;
  } = {}
): KimawenSavePayloadV1 {
  const mapId = options.mapId?.trim() || DEFAULT_SAVE_MAP_ID;
  const equipment = options.equipment ?? createStarterEquipmentState();
  const discovery = options.discovery ?? null;

  return {
    schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
    character: {
      name: character.name,
      gender: character.gender,
      speciesId: character.speciesId,
      createdAt: character.createdAt,
    },
    location: {
      mapId,
      x: toFiniteNumberOrNull(options.location?.x),
      z: toFiniteNumberOrNull(options.location?.z),
      facingRad:
        typeof options.location?.facingRad === 'number' &&
        Number.isFinite(options.location.facingRad)
          ? options.location.facingRad
          : 0,
    },
    inventory: serializeEquipmentToSaveInventory(equipment),
    economy: {
      coins: 0,
    },
    world: {
      currentSettlementId: discovery?.currentSettlementId ?? null,
      unlockedRegionIds: [...(discovery?.unlockedRegionIds ?? [])],
      discoveredSettlementIds: [...(discovery?.discoveredSettlementIds ?? [])],
      mentionedSettlementIds: [...(discovery?.mentionedSettlementIds ?? [])],
      customMarkers: [...(discovery?.customMarkers ?? [])].slice(0, MAX_PLAYER_MARKERS),
    },
    homestead: {
      mapId,
      tileOverrides: [],
      placedObjects: [],
      removedObjectIds: [],
      crops: [],
      regrowingNodes: [],
    },
    quests: {
      active: {},
      completed: [],
    },
    worldFlags: {},
  };
}

function normalizeInventory(raw: unknown): SavedInventoryData {
  if (!isRecord(raw)) {
    return serializeEquipmentToSaveInventory(createStarterEquipmentState());
  }

  const equippedIds: Partial<Record<EquipmentSlotId, string | null>> = {};
  if (isRecord(raw.equippedIds)) {
    for (const slotMeta of EQUIPMENT_SLOTS) {
      const val = raw.equippedIds[slotMeta.id];
      if (typeof val === 'string' && val.trim()) {
        equippedIds[slotMeta.id] = val.trim();
      } else if (val === null) {
        equippedIds[slotMeta.id] = null;
      }
    }
  }

  const bagItemIds = toStringArray(raw.bagItemIds, 200);
  const bagStacks = Array.isArray(raw.bagStacks)
    ? raw.bagStacks
        .filter(
          (entry): entry is { itemId: string; qty: number; gridX?: number; gridY?: number } =>
            isRecord(entry) &&
            typeof entry.itemId === 'string' &&
            entry.itemId.trim().length > 0 &&
            typeof entry.qty === 'number' &&
            Number.isFinite(entry.qty) &&
            entry.qty > 0
        )
        .slice(0, 200)
        .map((entry) => ({
          itemId: entry.itemId.trim(),
          qty: Math.floor(entry.qty),
          ...(typeof entry.gridX === 'number' && Number.isInteger(entry.gridX) && entry.gridX >= 0
            ? { gridX: entry.gridX }
            : {}),
          ...(typeof entry.gridY === 'number' && Number.isInteger(entry.gridY) && entry.gridY >= 0
            ? { gridY: entry.gridY }
            : {}),
        }))
    : undefined;
  const chests: Record<string, SavedChestContainer> = {};
  if (isRecord(raw.chests)) {
    for (const [chestId, chestRaw] of Object.entries(raw.chests)) {
      if (!isRecord(chestRaw) || !Array.isArray(chestRaw.items)) continue;
      const items = chestRaw.items
        .filter(
          (entry): entry is { itemId: string; qty: number; gridX?: number; gridY?: number } =>
            isRecord(entry) &&
            typeof entry.itemId === 'string' &&
            entry.itemId.trim().length > 0 &&
            typeof entry.qty === 'number' &&
            Number.isFinite(entry.qty) &&
            entry.qty > 0
        )
        .map((entry) => ({
          itemId: entry.itemId.trim(),
          qty: Math.floor(entry.qty),
          ...(typeof entry.gridX === 'number' && Number.isInteger(entry.gridX) && entry.gridX >= 0
            ? { gridX: entry.gridX }
            : {}),
          ...(typeof entry.gridY === 'number' && Number.isInteger(entry.gridY) && entry.gridY >= 0
            ? { gridY: entry.gridY }
            : {}),
        }));
      chests[chestId] = {
        ...(typeof chestRaw.label === 'string' ? { label: chestRaw.label.trim() } : {}),
        items,
      };
    }
  }

  return {
    equippedIds,
    bagItemIds,
    ...(bagStacks ? { bagStacks } : {}),
    chests,
  };
}

function normalizeEconomy(raw: unknown): SavedEconomyData {
  if (!isRecord(raw)) return { coins: 0 };
  const coins =
    typeof raw.coins === 'number' && Number.isFinite(raw.coins) && raw.coins >= 0
      ? Math.floor(raw.coins)
      : 0;
  return { coins };
}

function normalizeWorldProgress(raw: unknown): SavedWorldProgressData {
  if (!isRecord(raw)) {
    return {
      currentSettlementId: null,
      unlockedRegionIds: [],
      discoveredSettlementIds: [],
      mentionedSettlementIds: [],
      customMarkers: [],
    };
  }
  return {
    currentSettlementId:
      typeof raw.currentSettlementId === 'string' && raw.currentSettlementId.trim()
        ? raw.currentSettlementId.trim()
        : null,
    unlockedRegionIds: toStringArray(raw.unlockedRegionIds),
    discoveredSettlementIds: toStringArray(raw.discoveredSettlementIds),
    mentionedSettlementIds: toStringArray(raw.mentionedSettlementIds),
    customMarkers: sanitizePlayerMarkers(raw.customMarkers),
  };
}

function normalizeHomestead(raw: unknown, fallbackMapId: string): SavedHomesteadData {
  if (!isRecord(raw)) {
    return {
      mapId: fallbackMapId,
      tileOverrides: [],
      placedObjects: [],
      removedObjectIds: [],
      crops: [],
      regrowingNodes: [],
    };
  }

  const tileOverrides = Array.isArray(raw.tileOverrides)
    ? raw.tileOverrides
        .filter(
          (t): t is { x: number; y: number; terrainId: string } =>
            isRecord(t) &&
            typeof t.x === 'number' &&
            typeof t.y === 'number' &&
            typeof t.terrainId === 'string' &&
            t.terrainId.trim().length > 0
        )
        .map((t) => ({ x: Math.floor(t.x), y: Math.floor(t.y), terrainId: t.terrainId.trim() }))
    : [];

  const placedObjects = Array.isArray(raw.placedObjects)
    ? raw.placedObjects
        .filter(
          (o): o is { id: string; assetId: string; x: number; y: number; variant?: string } =>
            isRecord(o) &&
            typeof o.id === 'string' &&
            typeof o.assetId === 'string' &&
            typeof o.x === 'number' &&
            typeof o.y === 'number'
        )
        .map((o) => ({
          id: o.id.trim(),
          assetId: o.assetId.trim(),
          x: Math.floor(o.x),
          y: Math.floor(o.y),
          ...(typeof o.variant === 'string' && o.variant.trim()
            ? { variant: o.variant.trim() }
            : {}),
        }))
    : [];

  const crops = Array.isArray(raw.crops)
    ? raw.crops
        .filter(
          (c): c is {
            plotKey: string;
            cropId: string;
            stage: number;
            wateredAt: string | null;
            plantedAt: string;
            growthSec?: number;
            lastUpdatedAt?: string;
          } =>
            isRecord(c) &&
            typeof c.plotKey === 'string' &&
            typeof c.cropId === 'string' &&
            typeof c.stage === 'number' &&
            typeof c.plantedAt === 'string'
        )
        .map((c) => ({
          plotKey: c.plotKey.trim(),
          cropId: c.cropId.trim(),
          stage: Math.max(0, Math.floor(c.stage)),
          wateredAt: typeof c.wateredAt === 'string' ? c.wateredAt : null,
          plantedAt: c.plantedAt,
          ...(typeof c.growthSec === 'number' && Number.isFinite(c.growthSec) && c.growthSec >= 0
            ? { growthSec: Math.round(c.growthSec * 100) / 100 }
            : {}),
          ...(typeof c.lastUpdatedAt === 'string' && c.lastUpdatedAt
            ? { lastUpdatedAt: c.lastUpdatedAt }
            : {}),
        }))
    : [];

  const regrowingNodes = Array.isArray(raw.regrowingNodes)
    ? raw.regrowingNodes
        .filter(
          (n): n is {
            originalUid: string;
            placeholderUid: string;
            originalAssetId: string;
            originalX: number;
            originalY: number;
            originalRotation?: number;
            stumpX: number;
            stumpY: number;
            felledAt: string;
            sproutAfterSec: number;
            adultAfterSproutSec: number;
          } =>
            isRecord(n) &&
            typeof n.originalUid === 'string' &&
            typeof n.placeholderUid === 'string' &&
            typeof n.originalAssetId === 'string' &&
            typeof n.originalX === 'number' &&
            typeof n.originalY === 'number' &&
            typeof n.stumpX === 'number' &&
            typeof n.stumpY === 'number' &&
            typeof n.felledAt === 'string'
        )
        .map((n) => {
          const rot = n.originalRotation;
          const validRots = [0, 45, 90, 135, 180, 225, 270, 315];
          const safeRot: ObjectRotation =
            typeof rot === 'number' && validRots.includes(rot)
              ? (rot as ObjectRotation)
              : 0;
          return {
            originalUid: n.originalUid.trim(),
            placeholderUid: n.placeholderUid.trim(),
            originalAssetId: n.originalAssetId.trim(),
            originalX: Math.floor(n.originalX),
            originalY: Math.floor(n.originalY),
            originalRotation: safeRot,
            stumpX: Math.floor(n.stumpX),
            stumpY: Math.floor(n.stumpY),
            felledAt: n.felledAt,
            sproutAfterSec:
              typeof n.sproutAfterSec === 'number' && n.sproutAfterSec >= 1
                ? Math.round(n.sproutAfterSec)
                : 300,
            adultAfterSproutSec:
              typeof n.adultAfterSproutSec === 'number' && n.adultAfterSproutSec >= 1
                ? Math.round(n.adultAfterSproutSec)
                : 300,
          };
        })
    : [];

  return {
    mapId:
      typeof raw.mapId === 'string' && raw.mapId.trim() ? raw.mapId.trim() : fallbackMapId,
    tileOverrides,
    placedObjects,
    removedObjectIds: toStringArray(raw.removedObjectIds),
    crops,
    regrowingNodes,
  };
}

function normalizeQuests(raw: unknown): SavedQuestsData {
  if (!isRecord(raw)) {
    return { active: {}, completed: [] };
  }

  const active: Record<string, { status: 'active' | 'completed'; step: number; startedAt?: string; updatedAt?: string }> = {};
  if (isRecord(raw.active)) {
    for (const [questId, entry] of Object.entries(raw.active)) {
      if (!isRecord(entry)) continue;
      const status = entry.status === 'completed' ? 'completed' : 'active';
      const step =
        typeof entry.step === 'number' && Number.isFinite(entry.step) && entry.step >= 0
          ? Math.floor(entry.step)
          : 0;
      active[questId] = {
        status,
        step,
        ...(typeof entry.startedAt === 'string' ? { startedAt: entry.startedAt } : {}),
        ...(typeof entry.updatedAt === 'string' ? { updatedAt: entry.updatedAt } : {}),
      };
    }
  }

  return {
    active,
    completed: toStringArray(raw.completed),
  };
}

function normalizeWorldFlags(raw: unknown): SavedWorldFlags {
  if (!isRecord(raw)) return {};
  const flags: Record<string, boolean | number | string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (
      typeof value === 'boolean' ||
      (typeof value === 'number' && Number.isFinite(value)) ||
      typeof value === 'string'
    ) {
      flags[key] = value;
    }
  }
  return flags;
}

/**
 * Valida y normaliza cualquier payload de partida (incluyendo versiones parciales o previas)
 * al contrato vigente `KimawenSavePayloadV1`, completando secciones futuras con valores por defecto.
 */
export function normalizeSavePayload(raw: unknown): KimawenSavePayloadV1 | null {
  if (!isRecord(raw) || !isRecord(raw.character)) {
    return null;
  }

  const charRaw = raw.character;
  const name = typeof charRaw.name === 'string' ? charRaw.name.trim() : '';
  const speciesId = typeof charRaw.speciesId === 'string' ? charRaw.speciesId.trim() : '';
  const gender = charRaw.gender as CharacterGender;

  if (!name || !speciesId || !VALID_GENDERS.has(gender)) {
    return null;
  }

  const species = getCharacterSpeciesById(speciesId);
  if (!species || !species.playable) {
    return null;
  }

  const locationRaw = isRecord(raw.location) ? raw.location : {};
  const mapId =
    typeof locationRaw.mapId === 'string' && locationRaw.mapId.trim()
      ? locationRaw.mapId.trim()
      : DEFAULT_SAVE_MAP_ID;

  const schemaVersion =
    typeof raw.schemaVersion === 'number' && Number.isInteger(raw.schemaVersion) && raw.schemaVersion >= 1
      ? raw.schemaVersion
      : CURRENT_SAVE_SCHEMA_VERSION;

  return {
    schemaVersion,
    character: {
      name,
      gender,
      speciesId,
      createdAt:
        typeof charRaw.createdAt === 'string' && charRaw.createdAt
          ? charRaw.createdAt
          : new Date().toISOString(),
    },
    location: {
      mapId,
      x: toFiniteNumberOrNull(locationRaw.x),
      z: toFiniteNumberOrNull(locationRaw.z),
      facingRad:
        typeof locationRaw.facingRad === 'number' && Number.isFinite(locationRaw.facingRad)
          ? locationRaw.facingRad
          : 0,
    },
    inventory: normalizeInventory(raw.inventory),
    economy: normalizeEconomy(raw.economy),
    world: normalizeWorldProgress(raw.world),
    homestead: normalizeHomestead(raw.homestead, mapId),
    quests: normalizeQuests(raw.quests),
    worldFlags: normalizeWorldFlags(raw.worldFlags),
  };
}

export function extractCharacterProfileFromSave(
  payload: KimawenSavePayloadV1
): PlayerCharacterProfile | null {
  const species = getCharacterSpeciesById(payload.character.speciesId);
  if (!species || !species.playable) return null;
  return createPlayerCharacterProfile({
    name: payload.character.name,
    gender: payload.character.gender,
    speciesId: payload.character.speciesId,
    createdAt: payload.character.createdAt,
  });
}
