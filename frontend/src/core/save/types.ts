import type { CharacterGender, EquipmentSlotId } from '../characters';
import type { ObjectRotation } from '../map-editor';
import type { PlayerMapMarker } from '../world-atlas';

export const CURRENT_SAVE_SCHEMA_VERSION = 1;
export const DEFAULT_SAVE_MAP_ID = 'valle-inicial';

export interface SavedCharacterData {
  readonly name: string;
  readonly gender: CharacterGender;
  readonly speciesId: string;
  readonly createdAt: string;
}

export interface SavedLocationData {
  readonly mapId: string;
  readonly x: number | null;
  readonly z: number | null;
  readonly facingRad: number;
}

export interface SavedChestItemStack {
  readonly itemId: string;
  readonly qty: number;
  /** Coordenadas en la cuadrícula espacial 2D (agregado en #022; si faltan, se auto-ubica). */
  readonly gridX?: number;
  readonly gridY?: number;
}

export interface SavedChestContainer {
  readonly label?: string;
  readonly items: readonly SavedChestItemStack[];
}

export interface SavedInventoryData {
  readonly equippedIds: Readonly<Partial<Record<EquipmentSlotId, string | null>>>;
  readonly bagItemIds: readonly string[];
  /** Stacks con cantidad exacta por hueco (agregado en #021; compatible hacia atrás con `bagItemIds`). */
  readonly bagStacks?: readonly SavedChestItemStack[];
  readonly chests: Readonly<Record<string, SavedChestContainer>>;
}

export interface SavedEconomyData {
  readonly coins: number;
}

export interface SavedWorldProgressData {
  readonly currentSettlementId: string | null;
  readonly unlockedRegionIds: readonly string[];
  readonly discoveredSettlementIds: readonly string[];
  readonly mentionedSettlementIds: readonly string[];
  readonly customMarkers: readonly PlayerMapMarker[];
}

export interface SavedHomesteadTileOverride {
  readonly x: number;
  readonly y: number;
  readonly terrainId: string;
}

export interface SavedHomesteadPlacedObject {
  readonly id: string;
  readonly assetId: string;
  readonly x: number;
  readonly y: number;
  readonly variant?: string;
}

export interface SavedHomesteadCrop {
  readonly plotKey: string;
  readonly cropId: string;
  readonly stage: number;
  readonly wateredAt: string | null;
  readonly plantedAt: string;
  /** Tiempo de crecimiento efectivo acumulado en segundos (#021). */
  readonly growthSec?: number;
  readonly lastUpdatedAt?: string;
}

export interface SavedRegrowingNode {
  readonly originalUid: string;
  readonly placeholderUid: string;
  readonly originalAssetId: string;
  readonly originalX: number;
  readonly originalY: number;
  readonly originalRotation: ObjectRotation;
  readonly stumpX: number;
  readonly stumpY: number;
  readonly felledAt: string;
  readonly sproutAfterSec: number;
  readonly adultAfterSproutSec: number;
}

/**
 * Cambios propios (delta) sobre la parcela editable inicial del jugador.
 * El mapa base es compartido; aquí solo se guarda lo que modificó este jugador.
 */
export interface SavedHomesteadData {
  readonly mapId: string;
  readonly tileOverrides: readonly SavedHomesteadTileOverride[];
  readonly placedObjects: readonly SavedHomesteadPlacedObject[];
  readonly removedObjectIds: readonly string[];
  readonly crops: readonly SavedHomesteadCrop[];
  /** Árboles/recursos talados en proceso de rebrote (Tocón → Brote → Adulto). */
  readonly regrowingNodes?: readonly SavedRegrowingNode[];
}

export interface SavedQuestProgressEntry {
  readonly status: 'active' | 'completed';
  readonly step: number;
  readonly startedAt?: string;
  readonly updatedAt?: string;
}

export interface SavedQuestsData {
  readonly active: Readonly<Record<string, SavedQuestProgressEntry>>;
  readonly completed: readonly string[];
}

export type SavedWorldFlagValue = boolean | number | string;
export type SavedWorldFlags = Readonly<Record<string, SavedWorldFlagValue>>;

/**
 * Contrato extensible de partida de Kimawen (`schemaVersion: 1`).
 * Activos desde #018: character, location, inventory (equipo + bolsa), world (descubrimiento + marcadores).
 * Reservados y tipados para futuras etapas: economy, inventory.chests, homestead, quests y worldFlags.
 */
export interface KimawenSavePayloadV1 {
  readonly schemaVersion: number;
  readonly character: SavedCharacterData;
  readonly location: SavedLocationData;
  readonly inventory: SavedInventoryData;
  readonly economy: SavedEconomyData;
  readonly world: SavedWorldProgressData;
  readonly homestead: SavedHomesteadData;
  readonly quests: SavedQuestsData;
  readonly worldFlags: SavedWorldFlags;
}

export type SaveSyncStatus = 'synced' | 'local-only' | 'dirty' | 'conflict';

export interface SaveEnvelope {
  readonly playerId: string | null;
  readonly characterName: string;
  readonly saveVersion: number;
  readonly schemaVersion: number;
  readonly mapId: string;
  readonly payload: KimawenSavePayloadV1;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly syncStatus: SaveSyncStatus;
}

export interface RemoteSaveRecord {
  readonly playerId: string;
  readonly characterName: string;
  readonly characterNameNormalized?: string;
  readonly saveVersion: number;
  readonly schemaVersion: number;
  readonly mapId: string;
  readonly payload: unknown;
  readonly createdAt: string;
  readonly updatedAt: string;
}
