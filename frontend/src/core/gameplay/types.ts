import type { SfxId } from '../audio';
import type { CharacterStatKey } from '../characters/types';

export type GameplayToolKind = 'axe' | 'pickaxe' | 'watering-can' | 'hoe';
export type RequiredToolKind = 'none' | 'any' | 'axe' | 'pickaxe';
export type GameplayItemCategory = 'tool' | 'resource' | 'seed' | 'consumable';
export type ObjectInteractivityMode = 'none' | 'harvestable' | 'farm-plot' | 'storage' | 'inspect';
export type RarityTier = 1 | 2 | 3 | 4 | 5;
export type BagPocketId = 'main' | 'front' | 'side-left' | 'side-right';

export interface ItemToolStats {
  readonly toolKind: GameplayToolKind;
  /** Puntos de salud (PS) que quita cada golpe/uso de la herramienta. */
  readonly attackDamage: number;
  /** Velocidad de golpes por segundo (ej. 1.0 = 1 golpe cada 1.0 s). */
  readonly hitsPerSecond: number;
}

export interface CropSeedProfile {
  /** Cada cuántos segundos de crecimiento húmedo la planta vuelve a pedir riego. */
  readonly waterIntervalSec: number;
  /** Segundos de crecimiento efectivo (regado) hasta brotar. */
  readonly sproutAfterSec: number;
  /** Segundos de crecimiento efectivo (regado) posteriores al brote hasta dar fruto. */
  readonly fruitAfterSec: number;
  /** ID del ítem recolectado al cosechar el fruto. */
  readonly harvestItemId: string;
  readonly harvestQtyMin: number;
  readonly harvestQtyMax: number;
  /** Si es true, tras cosechar vuelve a etapa brote en lugar de vaciar la parcela. */
  readonly regrows: boolean;
  /** Color de acento visual para la planta/fruto en la escena 3D. */
  readonly accentColor?: string;
}

export interface GameplayItemDefinition {
  readonly id: string;
  readonly name: string;
  readonly icon: string;
  readonly category: GameplayItemCategory;
  readonly description: string;
  readonly stackable: boolean;
  readonly maxStack: number;
  /** Ancho en casilleros de cuadrícula (ej. tronco 2×1 -> gridW=2, semilla 1×1 -> gridW=1). */
  readonly gridW?: number;
  /** Alto en casilleros de cuadrícula (ej. hacha 1×2 -> gridH=2, semilla 1×1 -> gridH=1). */
  readonly gridH?: number;
  /** Bolsillo al que se auto-organiza el ítem en la mochila del jugador. */
  readonly pocket?: BagPocketId;
  readonly starterQty?: number;
  /** Nivel de calidad / rareza de 1 a 5 estrellas (opcional). */
  readonly rarityTier?: RarityTier;
  readonly statModifiers?: Readonly<Partial<Record<CharacterStatKey, number>>>;
  readonly toolStats?: ItemToolStats;
  readonly cropProfile?: CropSeedProfile;
}

export interface ObjectDropEntry {
  readonly itemId: string;
  readonly minQty: number;
  readonly maxQty: number;
  /** Probabilidad en rango [0..1] (ej. 1 = 100 %). */
  readonly chance: number;
}

export interface FarmPlotConfig {
  readonly fertile: boolean;
  readonly allowSeeds: boolean;
}

export interface StorageContainerConfig {
  /** Capacidad orientativa de referencia (ej. 500 ítems mixtos calculados sobre la cuadrícula). */
  readonly capacityItems: number;
  /** Columnas de la cuadrícula espacial del cofre (por defecto 12). */
  readonly gridCols?: number;
  /** Filas de la cuadrícula espacial del cofre (por defecto 8). */
  readonly gridRows?: number;
  /** Título por defecto al abrir el modal del cofre. */
  readonly defaultLabel?: string;
}

export interface ObjectRegrowthConfig {
  readonly enabled: boolean;
  /** Segundos reales tras talar hasta que el tocón muestre un brote (ej. 300 s = 5 min). */
  readonly sproutAfterSec: number;
  /** Segundos reales adicionales tras el brote hasta volver a ser adulto (ej. 300 s = 5 min). */
  readonly adultAfterSproutSec: number;
}

export type ObjectSoundSlotValue = SfxId | 'none';

export type ObjectAudioActionKey =
  | 'onHitSfx'
  | 'onDestroySfx'
  | 'onOpenSfx'
  | 'onCloseSfx'
  | 'onPlantSfx'
  | 'onWaterSfx'
  | 'onHarvestSfx'
  | 'onInspectSfx';

export interface ObjectAudioConfig {
  readonly onHitSfx?: ObjectSoundSlotValue;
  readonly onDestroySfx?: ObjectSoundSlotValue;
  readonly onOpenSfx?: ObjectSoundSlotValue;
  readonly onCloseSfx?: ObjectSoundSlotValue;
  readonly onPlantSfx?: ObjectSoundSlotValue;
  readonly onWaterSfx?: ObjectSoundSlotValue;
  readonly onHarvestSfx?: ObjectSoundSlotValue;
  readonly onInspectSfx?: ObjectSoundSlotValue;
}

export interface ObjectInteractivityConfig {
  readonly assetId: string;
  readonly mode: ObjectInteractivityMode;
  readonly actionLabel: string;
  readonly actionIcon: string;
  /** Rareza / Tier de 1 a 5 estrellas (ej. árboles: 1 común .. 5 legendario). */
  readonly rarityTier?: RarityTier;
  /** Vida total en PS del objeto recolectable (ej. 50 PS para un árbol). */
  readonly maxHp: number;
  readonly requiredToolKind: RequiredToolKind;
  /** Daño opcional si el jugador intenta recolectar sin la herramienta ideal (0 = exige herramienta). */
  readonly bareHandDamage: number;
  readonly drops: readonly ObjectDropEntry[];
  /** Asset opcional que reemplaza al objeto al destruirse (ej. "res-stump" o null para desaparecer). */
  readonly leaveAssetId: string | null;
  /** Configuración opcional de regeneración (Tocón → Brote → Adulto). */
  readonly regrowth?: ObjectRegrowthConfig;
  readonly farmPlot?: FarmPlotConfig;
  readonly storage?: StorageContainerConfig;
  /** Sonidos SFX personalizados por acción de este objeto (opcional; vacío usa valores automáticos). */
  readonly sounds?: ObjectAudioConfig;
  readonly inspectText?: string;
}

export interface GameplayConfigDocument {
  readonly schemaVersion: 1;
  readonly items: readonly GameplayItemDefinition[];
  readonly objects: Readonly<Record<string, ObjectInteractivityConfig>>;
}

export interface GameplayValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}
