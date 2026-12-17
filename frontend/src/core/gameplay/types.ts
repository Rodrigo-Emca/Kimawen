import type { CharacterStatKey } from '../characters/types';

export type GameplayToolKind = 'axe' | 'pickaxe' | 'watering-can' | 'hoe';
export type RequiredToolKind = 'none' | 'any' | 'axe' | 'pickaxe';
export type GameplayItemCategory = 'tool' | 'resource' | 'seed' | 'consumable';
export type ObjectInteractivityMode = 'none' | 'harvestable' | 'farm-plot' | 'inspect';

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
  readonly starterQty?: number;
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

export interface ObjectInteractivityConfig {
  readonly assetId: string;
  readonly mode: ObjectInteractivityMode;
  readonly actionLabel: string;
  readonly actionIcon: string;
  /** Vida total en PS del objeto recolectable (ej. 50 PS para un árbol). */
  readonly maxHp: number;
  readonly requiredToolKind: RequiredToolKind;
  /** Daño opcional si el jugador intenta recolectar sin la herramienta ideal (0 = exige herramienta). */
  readonly bareHandDamage: number;
  readonly drops: readonly ObjectDropEntry[];
  /** Asset opcional que reemplaza al objeto al destruirse (ej. "res-stump" o null para desaparecer). */
  readonly leaveAssetId: string | null;
  readonly farmPlot?: FarmPlotConfig;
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
