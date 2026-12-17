import type { ObjectRotation } from '../map-editor';
import type { SavedRegrowingNode } from '../save/types';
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
  const elapsedSec = Math.max(0, (nowMs - entry.felledAtMs) / 1000);
  const totalSec = entry.sproutAfterSec + entry.adultAfterSproutSec;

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

  if (elapsedSec >= entry.sproutAfterSec) {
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
    secondsToSprout: Math.max(0, Math.ceil(entry.sproutAfterSec - elapsedSec)),
    secondsToAdult: Math.max(0, Math.ceil(totalSec - elapsedSec)),
    progressPercent: Math.min(99, Math.round((elapsedSec / Math.max(1, totalSec)) * 100)),
    playerMessage: 'Este árbol fue talado hace poco. Pronto comenzará a brotar de nuevo.',
  };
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
