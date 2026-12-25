import rawGameplayData from './gameplay-data.json';
import { getAssetById } from '../../assets/library';
import { AUDIO_CATALOG, type SfxId } from '../audio';
import type {
  GameplayConfigDocument,
  GameplayItemDefinition,
  GameplayToolKind,
  GameplayValidationResult,
  ObjectAudioActionKey,
  ObjectInteractivityConfig,
  RarityTier,
} from './types';

export const RARITY_TIER_META: Readonly<
  Record<
    RarityTier,
    {
      readonly tier: RarityTier;
      readonly label: string;
      readonly color: string;
      readonly defaultSproutSec: number;
      readonly defaultAdultSec: number;
    }
  >
> = {
  1: { tier: 1, label: 'Común', color: '#cfc4b2', defaultSproutSec: 300, defaultAdultSec: 300 },
  2: { tier: 2, label: 'Poco común', color: '#8fd98a', defaultSproutSec: 420, defaultAdultSec: 420 },
  3: { tier: 3, label: 'Raro', color: '#f3c75a', defaultSproutSec: 600, defaultAdultSec: 600 },
  4: { tier: 4, label: 'Épico', color: '#c894f5', defaultSproutSec: 900, defaultAdultSec: 900 },
  5: { tier: 5, label: 'Legendario', color: '#ff9666', defaultSproutSec: 1200, defaultAdultSec: 1200 },
};

export function formatRarityStars(tier?: RarityTier): string {
  const safe = tier && tier >= 1 && tier <= 5 ? tier : 1;
  return `${'★'.repeat(safe)}${'☆'.repeat(5 - safe)}`;
}

export function getRarityLabel(tier?: RarityTier): string {
  const safe: RarityTier = tier && tier >= 1 && tier <= 5 ? tier : 1;
  return RARITY_TIER_META[safe].label;
}

function cloneItem(item: GameplayItemDefinition): GameplayItemDefinition {
  return {
    ...item,
    ...(item.statModifiers ? { statModifiers: { ...item.statModifiers } } : {}),
    ...(item.toolStats ? { toolStats: { ...item.toolStats } } : {}),
    ...(item.cropProfile ? { cropProfile: { ...item.cropProfile } } : {}),
  };
}

function cloneObjectConfig(cfg: ObjectInteractivityConfig): ObjectInteractivityConfig {
  return {
    ...cfg,
    drops: cfg.drops.map((d) => ({ ...d })),
    ...(cfg.regrowth ? { regrowth: { ...cfg.regrowth } } : {}),
    ...(cfg.farmPlot ? { farmPlot: { ...cfg.farmPlot } } : {}),
    ...(cfg.storage ? { storage: { ...cfg.storage } } : {}),
    ...(cfg.sounds ? { sounds: { ...cfg.sounds } } : {}),
  };
}

/**
 * Resuelve qué SFX debe sonar para una acción sobre un objeto dado:
 * - Si el desarrollador configuró `'none'`, retorna `null` (silencio explícito).
 * - Si configuró un `SfxId` válido del catálogo, retorna ese ID.
 * - Si no configuró nada, retorna `fallback`.
 */
export function resolveObjectActionSfx(
  config: ObjectInteractivityConfig | null | undefined,
  action: ObjectAudioActionKey,
  fallback: SfxId | null
): SfxId | null {
  const configured = config?.sounds?.[action];
  if (configured === 'none') {
    return null;
  }
  if (configured && configured in AUDIO_CATALOG && AUDIO_CATALOG[configured].channel === 'sfx') {
    return configured;
  }
  return fallback;
}

export function cloneGameplayConfig(doc: GameplayConfigDocument): GameplayConfigDocument {
  const objects: Record<string, ObjectInteractivityConfig> = {};
  for (const [assetId, cfg] of Object.entries(doc.objects)) {
    objects[assetId] = cloneObjectConfig(cfg);
  }
  return {
    schemaVersion: 1,
    items: doc.items.map(cloneItem),
    objects,
  };
}

let liveGameplayConfig: GameplayConfigDocument = cloneGameplayConfig(
  rawGameplayData as unknown as GameplayConfigDocument
);

export function getGameplayConfig(): GameplayConfigDocument {
  return liveGameplayConfig;
}

export function getDefaultGameplayConfig(): GameplayConfigDocument {
  return cloneGameplayConfig(rawGameplayData as unknown as GameplayConfigDocument);
}

export function getGameplayItems(): readonly GameplayItemDefinition[] {
  return liveGameplayConfig.items;
}

export function getGameplayItemById(id: string): GameplayItemDefinition | undefined {
  return liveGameplayConfig.items.find((item) => item.id === id);
}

export function getGameplayTools(toolKind?: GameplayToolKind): readonly GameplayItemDefinition[] {
  return liveGameplayConfig.items.filter(
    (item) =>
      item.category === 'tool' &&
      Boolean(item.toolStats) &&
      (!toolKind || item.toolStats?.toolKind === toolKind)
  );
}

export function getGameplaySeeds(): readonly GameplayItemDefinition[] {
  return liveGameplayConfig.items.filter(
    (item) => item.category === 'seed' && Boolean(item.cropProfile)
  );
}

export function getObjectInteractivityConfig(assetId: string): ObjectInteractivityConfig | null {
  return liveGameplayConfig.objects[assetId] ?? null;
}

export function createDefaultObjectInteractivityConfig(assetId: string): ObjectInteractivityConfig {
  const asset = getAssetById(assetId);
  const isFarmPlot = Boolean(asset?.canHostCrops);
  return {
    assetId,
    mode: isFarmPlot ? 'farm-plot' : 'none',
    actionLabel: isFarmPlot ? 'Cultivar huerta' : 'Observar',
    actionIcon: isFarmPlot ? '🌱' : '👁',
    maxHp: 0,
    requiredToolKind: 'none',
    bareHandDamage: 0,
    drops: [],
    leaveAssetId: null,
    ...(isFarmPlot ? { farmPlot: { fertile: true, allowSeeds: true } } : {}),
    inspectText: asset ? `Observas «${asset.name}».` : '',
  };
}

/**
 * Calcula cuántos golpes necesita una herramienta con `attackDamage` PS por golpe
 * para talar/recolectar un objeto con `maxHp` PS.
 */
export function computeHitsToHarvest(maxHp: number, attackDamage: number): number | null {
  if (!Number.isFinite(maxHp) || maxHp <= 0) return null;
  if (!Number.isFinite(attackDamage) || attackDamage <= 0) return null;
  return Math.ceil(maxHp / attackDamage);
}

/**
 * Calcula el tiempo total estimado (en segundos) para completar la tala/recolección
 * dada la vida PS del objeto, el ataque de la herramienta y sus golpes por segundo.
 */
export function computeSecondsToHarvest(
  maxHp: number,
  attackDamage: number,
  hitsPerSecond: number
): number | null {
  const hits = computeHitsToHarvest(maxHp, attackDamage);
  if (hits === null || !Number.isFinite(hitsPerSecond) || hitsPerSecond <= 0) return null;
  return Math.round((hits / hitsPerSecond) * 10) / 10;
}

export function validateGameplayConfig(doc: GameplayConfigDocument): GameplayValidationResult {
  const errors: string[] = [];
  if (!doc || typeof doc !== 'object') {
    return { valid: false, errors: ['Documento de configuración inválido.'] };
  }
  if (doc.schemaVersion !== 1) {
    errors.push('schemaVersion debe ser 1.');
  }
  if (!Array.isArray(doc.items) || doc.items.length === 0) {
    errors.push('Debe existir al menos un ítem en el catálogo.');
  }

  const itemIds = new Set<string>();
  for (const item of doc.items ?? []) {
    if (!item.id?.trim()) {
      errors.push('Hay un ítem sin identificador (id).');
      continue;
    }
    if (itemIds.has(item.id)) {
      errors.push(`ID de ítem duplicado: "${item.id}".`);
    }
    itemIds.add(item.id);
    if (!item.name?.trim()) {
      errors.push(`El ítem "${item.id}" requiere nombre.`);
    }
    if (!Number.isInteger(item.maxStack) || item.maxStack < 1 || item.maxStack > 999) {
      errors.push(`maxStack inválido en "${item.id}" (1..999).`);
    }
    if (item.category === 'tool') {
      if (!item.toolStats) {
        errors.push(`La herramienta "${item.id}" requiere toolStats.`);
      } else {
        if (!Number.isFinite(item.toolStats.attackDamage) || item.toolStats.attackDamage < 0) {
          errors.push(`attackDamage inválido en "${item.id}".`);
        }
        if (
          !Number.isFinite(item.toolStats.hitsPerSecond) ||
          item.toolStats.hitsPerSecond <= 0 ||
          item.toolStats.hitsPerSecond > 10
        ) {
          errors.push(`hitsPerSecond inválido en "${item.id}" (0.1..10).`);
        }
      }
    }
    if (item.category === 'seed') {
      if (!item.cropProfile) {
        errors.push(`La semilla "${item.id}" requiere cropProfile.`);
      } else {
        const cp = item.cropProfile;
        if (!Number.isFinite(cp.waterIntervalSec) || cp.waterIntervalSec < 1) {
          errors.push(`waterIntervalSec inválido en semilla "${item.id}" (>= 1 s).`);
        }
        if (!Number.isFinite(cp.sproutAfterSec) || cp.sproutAfterSec < 1) {
          errors.push(`sproutAfterSec inválido en semilla "${item.id}" (>= 1 s).`);
        }
        if (!Number.isFinite(cp.fruitAfterSec) || cp.fruitAfterSec < 1) {
          errors.push(`fruitAfterSec inválido en semilla "${item.id}" (>= 1 s).`);
        }
        if (!cp.harvestItemId?.trim()) {
          errors.push(`La semilla "${item.id}" requiere harvestItemId.`);
        }
        if (
          !Number.isInteger(cp.harvestQtyMin) ||
          !Number.isInteger(cp.harvestQtyMax) ||
          cp.harvestQtyMin < 1 ||
          cp.harvestQtyMax < cp.harvestQtyMin
        ) {
          errors.push(`Cantidades de cosecha inválidas en semilla "${item.id}".`);
        }
      }
    }
  }

  // Validar referencias cruzadas de harvestItemId en semillas
  for (const item of doc.items ?? []) {
    if (item.category === 'seed' && item.cropProfile?.harvestItemId) {
      if (!itemIds.has(item.cropProfile.harvestItemId)) {
        errors.push(
          `La semilla "${item.id}" referencia un fruto inexistente: "${item.cropProfile.harvestItemId}".`
        );
      }
    }
  }

  if (!doc.objects || typeof doc.objects !== 'object') {
    errors.push('Falta el mapa de objetos.');
  } else {
    for (const [assetId, cfg] of Object.entries(doc.objects)) {
      if (cfg.assetId !== assetId) {
        errors.push(`assetId desalineado en objeto "${assetId}".`);
      }
      if (cfg.mode === 'harvestable') {
        if (!Number.isFinite(cfg.maxHp) || cfg.maxHp <= 0) {
          errors.push(`El objeto recolectable "${assetId}" requiere maxHp > 0 PS.`);
        }
        if (cfg.rarityTier !== undefined && (!Number.isInteger(cfg.rarityTier) || cfg.rarityTier < 1 || cfg.rarityTier > 5)) {
          errors.push(`rarityTier inválido en "${assetId}" (debe ser 1..5).`);
        }
        if (cfg.regrowth?.enabled) {
          if (!Number.isFinite(cfg.regrowth.sproutAfterSec) || cfg.regrowth.sproutAfterSec < 1) {
            errors.push(`sproutAfterSec inválido en "${assetId}" (>= 1 s).`);
          }
          if (!Number.isFinite(cfg.regrowth.adultAfterSproutSec) || cfg.regrowth.adultAfterSproutSec < 1) {
            errors.push(`adultAfterSproutSec inválido en "${assetId}" (>= 1 s).`);
          }
        }
        if (!Number.isFinite(cfg.bareHandDamage) || cfg.bareHandDamage < 0) {
          errors.push(`bareHandDamage inválido en "${assetId}".`);
        }
        for (const drop of cfg.drops) {
          if (!itemIds.has(drop.itemId)) {
            errors.push(`Drop en "${assetId}" referencia ítem inexistente "${drop.itemId}".`);
          }
          if (
            !Number.isInteger(drop.minQty) ||
            !Number.isInteger(drop.maxQty) ||
            drop.minQty < 1 ||
            drop.maxQty < drop.minQty
          ) {
            errors.push(`Cantidad de drop inválida en "${assetId}" (${drop.itemId}).`);
          }
          if (!Number.isFinite(drop.chance) || drop.chance < 0 || drop.chance > 1) {
            errors.push(`Probabilidad de drop inválida en "${assetId}" (${drop.itemId}).`);
          }
        }
      }
      if (cfg.mode === 'storage') {
        const cap = cfg.storage?.capacityItems;
        if (!Number.isInteger(cap) || (cap ?? 0) < 1) {
          errors.push(`El almacenamiento "${assetId}" requiere storage.capacityItems >= 1.`);
        }
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function applyGameplayConfigUpdates(nextConfig: GameplayConfigDocument): void {
  const check = validateGameplayConfig(nextConfig);
  if (!check.valid) {
    throw new Error(`Configuración de interactividad inválida: ${check.errors[0]}`);
  }
  liveGameplayConfig = cloneGameplayConfig(nextConfig);
}
