import type {
  WorldAtlasDocument,
  WorldContinent,
  WorldRegion,
  WorldRoute,
  WorldRoutePoint,
  WorldSettlement,
} from '../core/world-atlas';
import type { EditableWorldDocument } from './types';

/**
 * Escala de coordenadas del lienzo del Mapa del Jugador sobre `graphWidth × graphHeight`
 * (conserva exactamente `7668 × 5460` para preservar el zoom del jugador `75%–125%`,
 * los radios de niebla de exploración y los marcadores personales guardados en `0..1`).
 */
export const PLAYER_WORLD_CANVAS_SCALE = 6;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.max(0, Math.min(1, value));
}

/**
 * Convierte el documento único del Mapamundi Editable (`editable-world.json`)
 * al contrato `WorldAtlasDocument` consumido por el Mapa del Jugador (`M` / Guía del Viajero),
 * el sistema de niebla de exploración (`discovery.ts`) y el cálculo de viajes (`travel.ts`).
 */
export function editableWorldToAtlas(doc: EditableWorldDocument): WorldAtlasDocument {
  const gw = Math.max(1, doc.world.graphWidth || 1278);
  const gh = Math.max(1, doc.world.graphHeight || 910);

  const continents: WorldContinent[] = doc.continents.map((c) => ({
    id: c.id,
    name: c.name,
    originalName: c.originalName ?? c.name,
    x: clamp01(Number.isFinite(c.x) ? c.x : c.wx / gw),
    y: clamp01(Number.isFinite(c.y) ? c.y : c.wy / gh),
    area: c.area ?? 0,
    areaKm2: c.areaKm2 ?? 0,
    history: c.history ?? '',
    resources: [...(c.resources ?? [])],
    relevantData: c.relevantData ?? '',
    notes: c.notes ?? '',
  }));

  const regions: WorldRegion[] = doc.regions.map((r) => ({
    id: r.id,
    continentId: r.continentId ?? null,
    azgaarStateId: r.azgaarStateId ?? null,
    name: r.name,
    originalName: r.originalName ?? r.name,
    title: r.title || r.name,
    color: r.color || '#66c2a5',
    x: clamp01(Number.isFinite(r.x) ? r.x : r.wx / gw),
    y: clamp01(Number.isFinite(r.y) ? r.y : r.wy / gh),
    area: r.area ?? 0,
    areaKm2: r.areaKm2 ?? 0,
    capitalSettlementId: r.capitalSettlementId ?? null,
    status: r.status,
    releaseOrder: r.releaseOrder ?? null,
    history: r.history ?? '',
    resources: [...(r.resources ?? [])],
    relevantData: r.relevantData ?? '',
    notes: r.notes ?? '',
  }));

  const settlements: WorldSettlement[] = doc.settlements.map((s) => ({
    id: s.id,
    regionId: s.regionId,
    name: s.name,
    originalName: s.originalName ?? s.name,
    kind: s.kind,
    x: clamp01(Number.isFinite(s.x) ? s.x : s.wx / gw),
    y: clamp01(Number.isFinite(s.y) ? s.y : s.wy / gh),
    population: s.population ?? 0,
    areaKm2: s.areaKm2 ?? 0,
    hasPort: Boolean(s.hasPort),
    hasWalls: Boolean(s.hasWalls),
    hasCitadel: Boolean(s.hasCitadel),
    status: s.status,
    history: s.history ?? '',
    resources: [...(s.resources ?? [])],
    relevantData: s.relevantData ?? '',
    notes: s.notes ?? '',
    planId: s.planId ?? null,
    linkedMapIds: [],
  }));

  const routes: WorldRoute[] = doc.routes.map((rt, idx) => {
    const connected: string[] = [];
    if (rt.fromSettlementId) connected.push(rt.fromSettlementId);
    if (rt.toSettlementId && !connected.includes(rt.toSettlementId)) {
      connected.push(rt.toSettlementId);
    }

    const points: WorldRoutePoint[] = rt.points.map(([wx, wy]) => [
      clamp01(wx / gw),
      clamp01(wy / gh),
      0,
    ]);

    return {
      id: rt.id,
      azgaarRouteId: idx,
      routeType: rt.routeType,
      lengthKm: rt.lengthKm ?? 0,
      fromSettlementId: rt.fromSettlementId ?? null,
      toSettlementId: rt.toSettlementId ?? null,
      connectedSettlementIds: connected,
      points,
      isEnabled: !rt.blocked,
      costMultiplier: 1,
      notes: rt.name ?? '',
    };
  });

  return {
    schemaVersion: 'kimawen-world-atlas-v1',
    updatedAt: doc.updatedAt,
    world: {
      name: doc.world.name,
      subtitle: doc.world.subtitle ?? '',
      history: doc.world.history ?? '',
      notes: doc.world.notes ?? '',
      azgaarVersion: 'editable-v1',
      seed: doc.world.seed ?? '',
      imageWidth: Math.round(gw * PLAYER_WORLD_CANVAS_SCALE),
      imageHeight: Math.round(gh * PLAYER_WORLD_CANVAS_SCALE),
      graphWidth: gw,
      graphHeight: gh,
      distanceScaleKmPerPx: doc.world.distanceScaleKmPerPx || 4,
      widthKm: doc.world.widthKm,
      heightKm: doc.world.heightKm,
      totalAreaKm2: doc.world.totalAreaKm2,
      landAreaKm2: doc.world.landAreaKm2,
    },
    layers: [],
    continents,
    regions,
    settlements,
    routes,
    settlementPlans: [],
  };
}
