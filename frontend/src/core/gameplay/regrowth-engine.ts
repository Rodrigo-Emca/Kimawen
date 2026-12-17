import type { ObjectRotation, PlacedObject } from '../map-editor';
import type { SavedHomesteadPlacedObject, SavedRegrowingNode } from '../save/types';
import { getObjectInteractivityConfig } from './catalog';
import type { ObjectRegrowthConfig } from './types';

export type TreeRegrowthStage = 'stump' | 'sapling' | 'adult';

export interface RegrowingObjectRuntimeState {
  /** UID del árbol original talado (clave estable). */
  readonly originalUid: string;
  /** UID del objeto marcador (tocón) actualmente visible en el mapa mientras regenera. */
  readonly placeholderUid: string;
  readonly originalAssetId: string;
  /** Coordenadas de origen del árbol adulto original. */
  readonly originalX: number;
  readonly originalY: number;
  readonly originalRotation: ObjectRotation;
  /** Coordenadas del tocón centrado sobre el footprint del árbol. */
  readonly stumpX: number;
  readonly stumpY: number;
  readonly felledAtMs: number;
  readonly sproutAfterSec: number;
  readonly adultAfterSproutSec: number;
}

export interface RegrowingObjectInspection {
  readonly stage: TreeRegrowthStage;
  readonly elapsedSec: number;
  readonly secondsToSprout: number;
  readonly secondsToAdult: number;
  readonly progressPercent: number;
  readonly playerMessage: string;
}

export function createRegrowingObjectState(params: {
  originalUid: string;
  placeholderUid: string;
  originalAssetId: string;
  originalX: number;
  originalY: number;
  originalRotation: ObjectRotation;
  stumpX: number;
  stumpY: number;
  regrowth: ObjectRegrowthConfig;
  felledAtMs?: number;
}): RegrowingObjectRuntimeState {
  return {
    originalUid: params.originalUid,
    placeholderUid: params.placeholderUid,
    originalAssetId: params.originalAssetId,
    originalX: params.originalX,
    originalY: params.originalY,
    originalRotation: params.originalRotation,
    stumpX: params.stumpX,
    stumpY: params.stumpY,
    felledAtMs: params.felledAtMs ?? Date.now(),
    sproutAfterSec: Math.max(1, Math.round(params.regrowth.sproutAfterSec)),
    adultAfterSproutSec: Math.max(1, Math.round(params.regrowth.adultAfterSproutSec)),
  };
}

export function inspectRegrowingObject(
  entry: RegrowingObjectRuntimeState,
  nowMs: number = Date.now()
): RegrowingObjectInspection {
  const liveRegrowth = getObjectInteractivityConfig(entry.originalAssetId)?.regrowth;
  const sproutAfterSec =
    liveRegrowth?.enabled && liveRegrowth.sproutAfterSec >= 1
      ? Math.round(liveRegrowth.sproutAfterSec)
      : entry.sproutAfterSec;
  const adultAfterSproutSec =
    liveRegrowth?.enabled && liveRegrowth.adultAfterSproutSec >= 1
      ? Math.round(liveRegrowth.adultAfterSproutSec)
      : entry.adultAfterSproutSec;

  const elapsedSec = Math.max(0, (nowMs - entry.felledAtMs) / 1000);
  const totalSec = sproutAfterSec + adultAfterSproutSec;

  if (elapsedSec >= totalSec) {
    return {
      stage: 'adult',
      elapsedSec,
      secondsToSprout: 0,
      secondsToAdult: 0,
      progressPercent: 100,
      playerMessage: 'Este árbol ha vuelto a crecer por completo.',
    };
  }

  if (elapsedSec >= sproutAfterSec) {
    return {
      stage: 'sapling',
      elapsedSec,
      secondsToSprout: 0,
      secondsToAdult: Math.max(0, Math.ceil(totalSec - elapsedSec)),
      progressPercent: Math.min(99, Math.round((elapsedSec / Math.max(1, totalSec)) * 100)),
      playerMessage: 'Este árbol aún está creciendo. Dale tiempo.',
    };
  }

  return {
    stage: 'stump',
    elapsedSec,
    secondsToSprout: Math.max(0, Math.ceil(sproutAfterSec - elapsedSec)),
    secondsToAdult: Math.max(0, Math.ceil(totalSec - elapsedSec)),
    progressPercent: Math.min(99, Math.round((elapsedSec / Math.max(1, totalSec)) * 100)),
    playerMessage: 'Este árbol fue talado hace poco. Pronto comenzará a brotar de nuevo.',
  };
}

/**
 * Adopta tocones de árboles talados en partidas previas (cuando aún no existía `regrowingNodes`)
 * vinculando `rep_<originalUid>_<ts>` contra el mapa base original para que también regeneren.
 */
export function recoverOrphanRegrowingStumps(
  baseMapObjects: readonly PlacedObject[],
  removedObjectIds: ReadonlySet<string>,
  placedObjects: readonly SavedHomesteadPlacedObject[],
  existingRegrowing: ReadonlyMap<string, RegrowingObjectRuntimeState>,
  nowMs: number = Date.now()
): RegrowingObjectRuntimeState[] {
  const recovered: RegrowingObjectRuntimeState[] = [];
  const baseByUid = new Map(baseMapObjects.map((o) => [o.uid, o]));
  const alreadyTrackedOriginals = new Set(
    Array.from(existingRegrowing.values()).map((r) => r.originalUid)
  );

  for (const placed of placedObjects) {
    if (placed.assetId !== 'res-stump') continue;
    if (existingRegrowing.has(placed.id)) continue;
    if (!placed.id.startsWith('rep_')) continue;

    // Formato generado: `rep_${removed.uid}_${timestampBase36}`
    const rest = placed.id.slice(4);
    const lastUnderscore = rest.lastIndexOf('_');
    if (lastUnderscore <= 0) continue;
    const originalUid = rest.slice(0, lastUnderscore);
    if (!removedObjectIds.has(originalUid) || alreadyTrackedOriginals.has(originalUid)) continue;

    const originalObj = baseByUid.get(originalUid);
    if (!originalObj) continue;
    const cfg = getObjectInteractivityConfig(originalObj.assetId);
    if (!cfg?.regrowth?.enabled) continue;

    const tsStr = rest.slice(lastUnderscore + 1);
    const parsedMs = Number.parseInt(tsStr, 36);
    const felledAtMs =
      Number.isFinite(parsedMs) && parsedMs > 1_600_000_000_000 && parsedMs <= nowMs
        ? parsedMs
        : nowMs;

    recovered.push(
      createRegrowingObjectState({
        originalUid,
        placeholderUid: placed.id,
        originalAssetId: originalObj.assetId,
        originalX: originalObj.x,
        originalY: originalObj.y,
        originalRotation: originalObj.rotation,
        stumpX: placed.x,
        stumpY: placed.y,
        regrowth: cfg.regrowth,
        felledAtMs,
      })
    );
    alreadyTrackedOriginals.add(originalUid);
  }

  return recovered;
}

export function serializeRegrowingObjectsToSave(
  nodes: Iterable<RegrowingObjectRuntimeState>
): SavedRegrowingNode[] {
  const out: SavedRegrowingNode[] = [];
  for (const n of nodes) {
    out.push({
      originalUid: n.originalUid,
      placeholderUid: n.placeholderUid,
      originalAssetId: n.originalAssetId,
      originalX: n.originalX,
      originalY: n.originalY,
      originalRotation: n.originalRotation,
      stumpX: n.stumpX,
      stumpY: n.stumpY,
      felledAt: new Date(n.felledAtMs).toISOString(),
      sproutAfterSec: n.sproutAfterSec,
      adultAfterSproutSec: n.adultAfterSproutSec,
    });
  }
  return out;
}

export function restoreRegrowingObjectsFromSave(
  savedNodes: readonly SavedRegrowingNode[] | null | undefined,
  nowMs: number = Date.now()
): {
  active: Map<string, RegrowingObjectRuntimeState>;
  maturedOriginalUids: string[];
} {
  const active = new Map<string, RegrowingObjectRuntimeState>();
  const maturedOriginalUids: string[] = [];
  if (!savedNodes) return { active, maturedOriginalUids };

  for (const raw of savedNodes) {
    const felledAtMs = Date.parse(raw.felledAt);
    if (!Number.isFinite(felledAtMs)) continue;
    const cfg = getObjectInteractivityConfig(raw.originalAssetId);
    const sproutAfterSec =
      typeof raw.sproutAfterSec === 'number' && raw.sproutAfterSec >= 1
        ? raw.sproutAfterSec
        : cfg?.regrowth?.sproutAfterSec ?? 300;
    const adultAfterSproutSec =
      typeof raw.adultAfterSproutSec === 'number' && raw.adultAfterSproutSec >= 1
        ? raw.adultAfterSproutSec
        : cfg?.regrowth?.adultAfterSproutSec ?? 300;

    const entry: RegrowingObjectRuntimeState = {
      originalUid: raw.originalUid,
      placeholderUid: raw.placeholderUid,
      originalAssetId: raw.originalAssetId,
      originalX: raw.originalX,
      originalY: raw.originalY,
      originalRotation: raw.originalRotation,
      stumpX: raw.stumpX,
      stumpY: raw.stumpY,
      felledAtMs,
      sproutAfterSec,
      adultAfterSproutSec,
    };

    const inspection = inspectRegrowingObject(entry, nowMs);
    if (inspection.stage === 'adult') {
      maturedOriginalUids.push(entry.originalUid);
    } else {
      active.set(entry.placeholderUid, entry);
    }
  }

  return { active, maturedOriginalUids };
}
