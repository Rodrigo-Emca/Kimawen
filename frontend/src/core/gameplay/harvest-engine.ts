import type { InventoryItemDefinition, PlayerEquipmentState } from '../characters/equipment';
import { getGameplayItemById, computeHitsToHarvest } from './catalog';
import type { ObjectDropEntry, ObjectInteractivityConfig, RequiredToolKind } from './types';

export interface ObjectRuntimeHealth {
  readonly uid: string;
  readonly assetId: string;
  readonly currentHp: number;
  readonly maxHp: number;
  readonly lastHitAtMs: number;
}

export interface ResolvedHarvestTool {
  readonly ok: boolean;
  /** Herramienta utilizada (null si es mano desnuda o sin herramienta requerida). */
  readonly toolItem: InventoryItemDefinition | null;
  /** Índice en bolsa si la herramienta estaba en la bolsa y conviene auto-equiparla. */
  readonly bagIndexToAutoEquip: number | null;
  /** Daño efectivo en PS por golpe. */
  readonly attackDamage: number;
  /** Cadencia en golpes por segundo. */
  readonly hitsPerSecond: number;
  /** Motivo amigable si no puede recolectar (ej. falta un hacha). */
  readonly reason?: string;
}

export interface HarvestDropResult {
  readonly itemId: string;
  readonly itemName: string;
  readonly itemIcon: string;
  readonly qty: number;
}

export interface HarvestHitOutcome {
  readonly uid: string;
  readonly damageDealt: number;
  readonly previousHp: number;
  readonly currentHp: number;
  readonly maxHp: number;
  readonly destroyed: boolean;
  readonly hitsRemaining: number;
  readonly drops: readonly HarvestDropResult[];
  readonly leaveAssetId: string | null;
}

const TOOL_KIND_LABELS: Record<RequiredToolKind, string> = {
  none: 'sin herramienta',
  any: 'cualquier herramienta',
  axe: 'un hacha',
  pickaxe: 'un pico',
};

function matchesRequiredTool(
  item: InventoryItemDefinition | null | undefined,
  required: RequiredToolKind
): boolean {
  if (!item?.toolStats) return false;
  if (item.toolStats.attackDamage <= 0) return false;
  if (required === 'any' || required === 'none') return true;
  return item.toolStats.toolKind === required;
}

/**
 * Resuelve qué herramienta usa el jugador para golpear un objeto recolectable:
 * 1. Si tiene una herramienta compatible equipada en `hand`, usa esa (respetando su `attackDamage` y `hitsPerSecond`).
 * 2. Si no la tiene en mano pero tiene una compatible en la bolsa, elige la de mayor ataque y sugiere auto-equiparla.
 * 3. Si el objeto permite recolección sin herramienta (`requiredToolKind === 'none'` o `bareHandDamage > 0`), usa mano desnuda.
 * 4. Si exige herramienta y no tiene ninguna, devuelve `ok: false` con mensaje claro.
 */
export function resolveHarvestTool(
  equipment: PlayerEquipmentState,
  config: ObjectInteractivityConfig
): ResolvedHarvestTool {
  const handItem = equipment.equipped.hand;

  if (matchesRequiredTool(handItem, config.requiredToolKind) && handItem?.toolStats) {
    return {
      ok: true,
      toolItem: handItem,
      bagIndexToAutoEquip: null,
      attackDamage: handItem.toolStats.attackDamage,
      hitsPerSecond: handItem.toolStats.hitsPerSecond,
    };
  }

  // Buscar la mejor herramienta compatible en la bolsa
  let bestIdx = -1;
  let bestItem: InventoryItemDefinition | null = null;
  for (let i = 0; i < equipment.bagItems.length; i += 1) {
    const candidate = equipment.bagItems[i];
    if (!matchesRequiredTool(candidate, config.requiredToolKind)) continue;
    if (
      !bestItem ||
      (candidate.toolStats?.attackDamage ?? 0) > (bestItem.toolStats?.attackDamage ?? 0)
    ) {
      bestItem = candidate;
      bestIdx = i;
    }
  }

  if (bestItem?.toolStats) {
    return {
      ok: true,
      toolItem: bestItem,
      bagIndexToAutoEquip: bestIdx,
      attackDamage: bestItem.toolStats.attackDamage,
      hitsPerSecond: bestItem.toolStats.hitsPerSecond,
    };
  }

  if (config.requiredToolKind === 'none' || config.bareHandDamage > 0) {
    const dmg = Math.max(1, config.bareHandDamage || 10);
    return {
      ok: true,
      toolItem: null,
      bagIndexToAutoEquip: null,
      attackDamage: dmg,
      hitsPerSecond: 1.2,
    };
  }

  return {
    ok: false,
    toolItem: null,
    bagIndexToAutoEquip: null,
    attackDamage: 0,
    hitsPerSecond: 1,
    reason: `Necesitás ${TOOL_KIND_LABELS[config.requiredToolKind]} para esta acción.`,
  };
}

export function rollObjectDrops(
  drops: readonly ObjectDropEntry[],
  rng: () => number = Math.random
): HarvestDropResult[] {
  const results: HarvestDropResult[] = [];
  for (const entry of drops) {
    if (entry.chance <= 0) continue;
    if (entry.chance < 1 && rng() > entry.chance) continue;
    const min = Math.max(1, Math.floor(entry.minQty));
    const max = Math.max(min, Math.floor(entry.maxQty));
    const qty = min === max ? min : min + Math.floor(rng() * (max - min + 1));
    const itemDef = getGameplayItemById(entry.itemId);
    results.push({
      itemId: entry.itemId,
      itemName: itemDef?.name ?? entry.itemId,
      itemIcon: itemDef?.icon ?? '📦',
      qty,
    });
  }
  return results;
}

/**
 * Aplica un golpe/hachazo a una instancia de objeto recolectable.
 * Actualiza el mapa de vidas activas (`healthMap`) y devuelve el resultado exacto en PS.
 */
export function applyHarvestHit(
  healthMap: Map<string, ObjectRuntimeHealth>,
  uid: string,
  config: ObjectInteractivityConfig,
  attackDamage: number,
  nowMs: number = Date.now(),
  rng: () => number = Math.random
): HarvestHitOutcome {
  const maxHp = Math.max(1, Math.round(config.maxHp));
  const existing = healthMap.get(uid);
  const previousHp = existing ? Math.min(maxHp, existing.currentHp) : maxHp;
  const effectiveDamage = Math.max(1, Math.round(attackDamage));
  const nextHp = Math.max(0, previousHp - effectiveDamage);
  const destroyed = nextHp <= 0;

  if (destroyed) {
    healthMap.delete(uid);
  } else {
    healthMap.set(uid, {
      uid,
      assetId: config.assetId,
      currentHp: nextHp,
      maxHp,
      lastHitAtMs: nowMs,
    });
  }

  const hitsRemaining = destroyed ? 0 : (computeHitsToHarvest(nextHp, effectiveDamage) ?? 0);
  const drops = destroyed ? rollObjectDrops(config.drops, rng) : [];

  return {
    uid,
    damageDealt: effectiveDamage,
    previousHp,
    currentHp: nextHp,
    maxHp,
    destroyed,
    hitsRemaining,
    drops,
    leaveAssetId: destroyed ? config.leaveAssetId : null,
  };
}

export function getObjectCurrentHp(
  healthMap: ReadonlyMap<string, ObjectRuntimeHealth>,
  uid: string,
  config: ObjectInteractivityConfig
): { currentHp: number; maxHp: number } {
  const maxHp = Math.max(1, Math.round(config.maxHp));
  const existing = healthMap.get(uid);
  return {
    currentHp: existing ? Math.min(maxHp, existing.currentHp) : maxHp,
    maxHp,
  };
}
