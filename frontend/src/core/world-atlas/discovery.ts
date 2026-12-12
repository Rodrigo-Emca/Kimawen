import type {
  PlayerSettlementVisibility,
  PlayerWorldDiscoveryState,
  WorldAtlasDocument,
  WorldRegion,
  WorldSettlement,
} from './types';

export interface NormalizedBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  centerX: number;
  centerY: number;
  width: number;
  height: number;
}

export function getPlayableRegions(doc: WorldAtlasDocument): WorldRegion[] {
  const released = doc.regions.filter((r) => r.status === 'disponible');
  if (released.length > 0) return released;
  const inProgress = doc.regions.filter((r) => r.status === 'en_desarrollo');
  if (inProgress.length > 0) return inProgress;
  return doc.regions.slice(0, 1);
}

export function findStarterSettlement(doc: WorldAtlasDocument): WorldSettlement | null {
  return (
    doc.settlements.find((s) => Boolean(s.planId)) ??
    doc.settlements.find((s) => s.status === 'disponible') ??
    doc.settlements.find((s) => s.status === 'en_desarrollo') ??
    doc.settlements[0] ??
    null
  );
}

export function createInitialDiscoveryState(doc: WorldAtlasDocument): PlayerWorldDiscoveryState {
  const playableRegions = getPlayableRegions(doc);
  const starter = findStarterSettlement(doc);
  const unlockedRegionIds = playableRegions.map((r) => r.id);
  if (starter && !unlockedRegionIds.includes(starter.regionId)) {
    unlockedRegionIds.push(starter.regionId);
  }

  return {
    currentSettlementId: starter?.id ?? null,
    unlockedRegionIds,
    discoveredSettlementIds: starter ? [starter.id] : [],
    mentionedSettlementIds: [],
    customMarkers: [],
  };
}

export function getSettlementVisibility(
  settlementId: string,
  state: PlayerWorldDiscoveryState
): PlayerSettlementVisibility {
  if (state.discoveredSettlementIds.includes(settlementId)) return 'discovered';
  if (state.mentionedSettlementIds.includes(settlementId)) return 'mentioned';
  return 'unknown';
}

export function discoverSettlement(
  state: PlayerWorldDiscoveryState,
  settlementId: string
): PlayerWorldDiscoveryState {
  if (state.discoveredSettlementIds.includes(settlementId)) return state;
  return {
    ...state,
    discoveredSettlementIds: [...state.discoveredSettlementIds, settlementId],
    mentionedSettlementIds: state.mentionedSettlementIds.filter((id) => id !== settlementId),
  };
}

export function mentionSettlement(
  state: PlayerWorldDiscoveryState,
  settlementId: string
): PlayerWorldDiscoveryState {
  if (
    state.discoveredSettlementIds.includes(settlementId) ||
    state.mentionedSettlementIds.includes(settlementId)
  ) {
    return state;
  }
  return {
    ...state,
    mentionedSettlementIds: [...state.mentionedSettlementIds, settlementId],
  };
}

export function computeRegionsBounds(
  doc: WorldAtlasDocument,
  regionIds: readonly string[],
  padding = 0.035
): NormalizedBounds {
  const idSet = new Set(regionIds);
  const points: Array<{ x: number; y: number }> = [];

  for (const r of doc.regions) {
    if (idSet.has(r.id)) points.push({ x: r.x, y: r.y });
  }
  for (const s of doc.settlements) {
    if (idSet.has(s.regionId)) points.push({ x: s.x, y: s.y });
  }

  if (points.length === 0) {
    return {
      minX: 0,
      maxX: 1,
      minY: 0,
      maxY: 1,
      centerX: 0.5,
      centerY: 0.5,
      width: 1,
      height: 1,
    };
  }

  let minX = 1;
  let maxX = 0;
  let minY = 1;
  let maxY = 0;

  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  minX = Math.max(0, minX - padding);
  maxX = Math.min(1, maxX + padding);
  minY = Math.max(0, minY - padding);
  maxY = Math.min(1, maxY + padding);

  return {
    minX,
    maxX,
    minY,
    maxY,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
    width: Math.max(0.05, maxX - minX),
    height: Math.max(0.05, maxY - minY),
  };
}
