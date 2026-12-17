import type { SavedHomesteadCrop } from '../save/types';
import { getGameplayItemById } from './catalog';
import type { CropSeedProfile, GameplayItemDefinition } from './types';

export type FarmCropStage = 'seed' | 'sprout' | 'mature';

export interface FarmPlotRuntimeState {
  /** Clave única de la parcela en el mapa: `"${x},${y}"`. */
  readonly plotKey: string;
  readonly x: number;
  readonly y: number;
  /** ID de la semilla plantada (`seed-*`). */
  readonly seedItemId: string;
  readonly plantedAtMs: number;
  /** Último instante en que se regó (null si aún nunca se regó o pide riego). */
  readonly wateredAtMs: number | null;
  /** Tiempo de crecimiento efectivo acumulado (solo suma mientras estuvo húmeda). */
  readonly growthSec: number;
  /** Último timestamp en el que se actualizó `growthSec`. */
  readonly lastUpdatedAtMs: number;
}

export interface FarmPlotInspection {
  readonly plot: FarmPlotRuntimeState;
  readonly seedItem: GameplayItemDefinition | null;
  readonly harvestItem: GameplayItemDefinition | null;
  readonly profile: CropSeedProfile | null;
  readonly stage: FarmCropStage;
  readonly stageIndex: 0 | 1 | 2;
  readonly stageLabel: string;
  readonly needsWater: boolean;
  readonly waterRemainingSec: number;
  readonly totalRequiredSec: number;
  readonly progressPercent: number;
  readonly secondsToSprout: number;
  readonly secondsToHarvest: number;
}

export interface FarmHarvestResult {
  readonly plotKey: string;
  readonly itemId: string;
  readonly itemName: string;
  readonly itemIcon: string;
  readonly qty: number;
  readonly regrew: boolean;
  /** Nuevo estado si la planta rebrota, o null si la parcela queda vacía. */
  readonly nextPlot: FarmPlotRuntimeState | null;
}

export function makeFarmPlotKey(x: number, y: number): string {
  return `${Math.floor(x)},${Math.floor(y)}`;
}

export function parseFarmPlotKey(plotKey: string): { x: number; y: number } | null {
  const parts = plotKey.split(',');
  if (parts.length !== 2) return null;
  const x = Number(parts[0]);
  const y = Number(parts[1]);
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  return { x, y };
}

export function createPlantedFarmPlot(
  x: number,
  y: number,
  seedItemId: string,
  nowMs: number = Date.now()
): FarmPlotRuntimeState {
  return {
    plotKey: makeFarmPlotKey(x, y),
    x: Math.floor(x),
    y: Math.floor(y),
    seedItemId,
    plantedAtMs: nowMs,
    // Comienza pidiendo su primer riego para activar el crecimiento
    wateredAtMs: null,
    growthSec: 0,
    lastUpdatedAtMs: nowMs,
  };
}

/**
 * Avanza determinísticamente el crecimiento de una parcela hasta `nowMs`.
 * Solo acumula tiempo de crecimiento durante la ventana húmeda `[wateredAtMs, wateredAtMs + waterIntervalSec]`.
 */
export function advanceFarmPlot(
  plot: FarmPlotRuntimeState,
  nowMs: number = Date.now()
): FarmPlotRuntimeState {
  const safeNow = Math.max(plot.lastUpdatedAtMs, nowMs);
  const seedItem = getGameplayItemById(plot.seedItemId);
  const profile = seedItem?.cropProfile;
  if (!profile) {
    return { ...plot, lastUpdatedAtMs: safeNow };
  }

  const totalRequiredSec = profile.sproutAfterSec + profile.fruitAfterSec;
  if (plot.growthSec >= totalRequiredSec) {
    return {
      ...plot,
      growthSec: totalRequiredSec,
      lastUpdatedAtMs: safeNow,
    };
  }

  let nextGrowth = plot.growthSec;
  let nextWateredAt = plot.wateredAtMs;

  if (plot.wateredAtMs !== null) {
    const dryAtMs = plot.wateredAtMs + profile.waterIntervalSec * 1000;
    const effectiveStartMs = Math.max(plot.lastUpdatedAtMs, plot.wateredAtMs);
    const effectiveEndMs = Math.min(safeNow, dryAtMs);
    if (effectiveEndMs > effectiveStartMs) {
      const gainedSec = (effectiveEndMs - effectiveStartMs) / 1000;
      nextGrowth = Math.min(totalRequiredSec, nextGrowth + gainedSec);
    }
    if (safeNow >= dryAtMs) {
      nextWateredAt = null;
    }
  }

  const roundedGrowth = Math.round(nextGrowth * 1000) / 1000;
  const snappedGrowth =
    roundedGrowth >= totalRequiredSec - 0.002 ? totalRequiredSec : roundedGrowth;

  return {
    ...plot,
    growthSec: snappedGrowth,
    wateredAtMs: snappedGrowth >= totalRequiredSec ? null : nextWateredAt,
    lastUpdatedAtMs: safeNow,
  };
}

export function waterFarmPlot(
  plot: FarmPlotRuntimeState,
  nowMs: number = Date.now()
): FarmPlotRuntimeState {
  const advanced = advanceFarmPlot(plot, nowMs);
  const seedItem = getGameplayItemById(advanced.seedItemId);
  const profile = seedItem?.cropProfile;
  if (profile && advanced.growthSec >= profile.sproutAfterSec + profile.fruitAfterSec) {
    return advanced;
  }
  return {
    ...advanced,
    wateredAtMs: nowMs,
    lastUpdatedAtMs: nowMs,
  };
}

export function inspectFarmPlot(
  plot: FarmPlotRuntimeState,
  nowMs: number = Date.now()
): FarmPlotInspection {
  const current = advanceFarmPlot(plot, nowMs);
  const seedItem = getGameplayItemById(current.seedItemId) ?? null;
  const profile = seedItem?.cropProfile ?? null;
  const harvestItem = profile ? (getGameplayItemById(profile.harvestItemId) ?? null) : null;

  if (!profile) {
    return {
      plot: current,
      seedItem,
      harvestItem: null,
      profile: null,
      stage: 'seed',
      stageIndex: 0,
      stageLabel: 'Semilla',
      needsWater: true,
      waterRemainingSec: 0,
      totalRequiredSec: 1,
      progressPercent: 0,
      secondsToSprout: 0,
      secondsToHarvest: 0,
    };
  }

  const totalRequiredSec = profile.sproutAfterSec + profile.fruitAfterSec;
  let stage: FarmCropStage = 'seed';
  let stageIndex: 0 | 1 | 2 = 0;
  let stageLabel = 'Semilla';

  if (current.growthSec >= totalRequiredSec) {
    stage = 'mature';
    stageIndex = 2;
    stageLabel = 'Listo para cosechar';
  } else if (current.growthSec >= profile.sproutAfterSec) {
    stage = 'sprout';
    stageIndex = 1;
    stageLabel = 'Brote en crecimiento';
  }

  const waterRemainingSec =
    stage === 'mature' || current.wateredAtMs === null
      ? 0
      : Math.max(
          0,
          Math.ceil((current.wateredAtMs + profile.waterIntervalSec * 1000 - nowMs) / 1000)
        );
  const needsWater = stage !== 'mature' && waterRemainingSec <= 0;

  return {
    plot: current,
    seedItem,
    harvestItem,
    profile,
    stage,
    stageIndex,
    stageLabel,
    needsWater,
    waterRemainingSec,
    totalRequiredSec,
    progressPercent: Math.min(100, Math.round((current.growthSec / Math.max(1, totalRequiredSec)) * 100)),
    secondsToSprout: Math.max(0, Math.ceil(profile.sproutAfterSec - current.growthSec)),
    secondsToHarvest: Math.max(0, Math.ceil(totalRequiredSec - current.growthSec)),
  };
}

export function harvestFarmPlot(
  plot: FarmPlotRuntimeState,
  nowMs: number = Date.now(),
  rng: () => number = Math.random
): FarmHarvestResult | null {
  const info = inspectFarmPlot(plot, nowMs);
  if (info.stage !== 'mature' || !info.profile) return null;

  const min = Math.max(1, Math.floor(info.profile.harvestQtyMin));
  const max = Math.max(min, Math.floor(info.profile.harvestQtyMax));
  const qty = min === max ? min : min + Math.floor(rng() * (max - min + 1));

  const nextPlot: FarmPlotRuntimeState | null = info.profile.regrows
    ? {
        ...info.plot,
        growthSec: info.profile.sproutAfterSec,
        wateredAtMs: null,
        lastUpdatedAtMs: nowMs,
      }
    : null;

  return {
    plotKey: info.plot.plotKey,
    itemId: info.profile.harvestItemId,
    itemName: info.harvestItem?.name ?? info.profile.harvestItemId,
    itemIcon: info.harvestItem?.icon ?? '🌾',
    qty,
    regrew: info.profile.regrows,
    nextPlot,
  };
}

export function formatDurationShort(totalSec: number): string {
  const s = Math.max(0, Math.ceil(totalSec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem === 0 ? `${m}m` : `${m}m ${rem}s`;
}

export function serializeFarmPlotsToSave(
  plots: Iterable<FarmPlotRuntimeState>,
  nowMs: number = Date.now()
): SavedHomesteadCrop[] {
  const result: SavedHomesteadCrop[] = [];
  for (const plot of plots) {
    const info = inspectFarmPlot(plot, nowMs);
    result.push({
      plotKey: info.plot.plotKey,
      cropId: info.plot.seedItemId,
      stage: info.stageIndex,
      wateredAt: info.plot.wateredAtMs !== null ? new Date(info.plot.wateredAtMs).toISOString() : null,
      plantedAt: new Date(info.plot.plantedAtMs).toISOString(),
      growthSec: info.plot.growthSec,
      lastUpdatedAt: new Date(info.plot.lastUpdatedAtMs).toISOString(),
    });
  }
  return result;
}

export function restoreFarmPlotsFromSave(
  crops: readonly SavedHomesteadCrop[] | null | undefined,
  nowMs: number = Date.now()
): Map<string, FarmPlotRuntimeState> {
  const map = new Map<string, FarmPlotRuntimeState>();
  if (!crops) return map;

  for (const entry of crops) {
    const coords = parseFarmPlotKey(entry.plotKey);
    if (!coords) continue;
    const seedItem = getGameplayItemById(entry.cropId);
    if (!seedItem?.cropProfile) continue;

    const plantedAtMs = Date.parse(entry.plantedAt) || nowMs;
    const wateredAtMs = entry.wateredAt ? Date.parse(entry.wateredAt) || null : null;
    const lastUpdatedAtMs = entry.lastUpdatedAt
      ? Date.parse(entry.lastUpdatedAt) || plantedAtMs
      : plantedAtMs;

    let growthSec = typeof entry.growthSec === 'number' && Number.isFinite(entry.growthSec)
      ? Math.max(0, entry.growthSec)
      : entry.stage >= 2
        ? seedItem.cropProfile.sproutAfterSec + seedItem.cropProfile.fruitAfterSec
        : entry.stage === 1
          ? seedItem.cropProfile.sproutAfterSec
          : 0;

    const restored = advanceFarmPlot(
      {
        plotKey: makeFarmPlotKey(coords.x, coords.y),
        x: coords.x,
        y: coords.y,
        seedItemId: seedItem.id,
        plantedAtMs,
        wateredAtMs,
        growthSec,
        lastUpdatedAtMs,
      },
      nowMs
    );
    map.set(restored.plotKey, restored);
  }

  return map;
}
