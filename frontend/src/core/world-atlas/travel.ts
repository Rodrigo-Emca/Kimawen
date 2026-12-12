import type {
  SettlementKind,
  TravelQuote,
  TravelSegment,
  WorldAtlasDocument,
  WorldRoute,
  WorldRouteType,
} from './types';

export const ROUTE_TYPE_META: ReadonlyArray<{
  value: WorldRouteType;
  label: string;
  shortLabel: string;
  color: string;
  baseCostPerKm: number;
  speedWeight: number;
}> = [
  {
    value: 'road_primary',
    label: 'Camino principal',
    shortLabel: 'Principal',
    color: '#f97316',
    baseCostPerKm: 0.35,
    speedWeight: 1.0,
  },
  {
    value: 'road_secondary',
    label: 'Camino secundario',
    shortLabel: 'Secundario',
    color: '#fbbf24',
    baseCostPerKm: 0.5,
    speedWeight: 1.35,
  },
  {
    value: 'sea_route',
    label: 'Ruta marítima',
    shortLabel: 'Marítima',
    color: '#38bdf8',
    baseCostPerKm: 0.45,
    speedWeight: 1.15,
  },
];

export function getRouteTypeMeta(routeType: WorldRouteType) {
  return ROUTE_TYPE_META.find((item) => item.value === routeType) ?? ROUTE_TYPE_META[1];
}

export function estimateSettlementAreaKm2(input: {
  kind: SettlementKind;
  population: number;
  hasPort: boolean;
  hasWalls: boolean;
  hasCitadel: boolean;
}): number {
  const pop = Math.max(20, Number(input.population) || 0);
  const densityByKind: Record<SettlementKind, number> = {
    aldea: 750,
    pueblo: 1400,
    ciudad: 2400,
    capital: 2800,
  };
  const minByKind: Record<SettlementKind, number> = {
    aldea: 0.08,
    pueblo: 0.35,
    ciudad: 1.5,
    capital: 3.0,
  };

  let area = Math.max(minByKind[input.kind], pop / densityByKind[input.kind]);
  if (input.hasWalls) area = area * 0.9 + 0.15;
  if (input.hasPort) area += 0.18;
  if (input.hasCitadel) area += 0.22;

  return Math.round(area * 100) / 100;
}

export function formatAreaKm2(areaKm2: number): string {
  if (!Number.isFinite(areaKm2) || areaKm2 <= 0) return '0 km²';
  if (areaKm2 < 1) {
    const hectares = Math.round(areaKm2 * 100);
    return `${areaKm2.toFixed(2).replace('.', ',')} km² (${hectares} ha)`;
  }
  if (areaKm2 < 20) {
    return `${areaKm2.toFixed(2).replace('.', ',')} km²`;
  }
  return `${Math.round(areaKm2).toLocaleString('es-AR')} km²`;
}

export function formatDistanceKm(km: number): string {
  if (!Number.isFinite(km) || km <= 0) return '0 km';
  if (km < 100) {
    return `${(Math.round(km * 10) / 10).toLocaleString('es-AR')} km`;
  }
  return `${Math.round(km).toLocaleString('es-AR')} km`;
}

export function getRoutesForSettlement(
  doc: WorldAtlasDocument,
  settlementId: string
): WorldRoute[] {
  return doc.routes.filter(
    (r) =>
      r.fromSettlementId === settlementId ||
      r.toSettlementId === settlementId ||
      r.connectedSettlementIds.includes(settlementId)
  );
}

interface GraphEdge {
  to: string;
  routeId: string;
  routeType: WorldRouteType;
  distanceKm: number;
  weight: number;
  costGold: number;
}

function segmentDistanceKm(
  pts: readonly [number, number, number][],
  fromIdx: number,
  toIdx: number,
  widthKm: number,
  heightKm: number
): number {
  const start = Math.min(fromIdx, toIdx);
  const end = Math.max(fromIdx, toIdx);
  let total = 0;
  for (let i = start; i < end; i++) {
    const dx = (pts[i + 1][0] - pts[i][0]) * widthKm;
    const dy = (pts[i + 1][1] - pts[i][1]) * heightKm;
    total += Math.hypot(dx, dy);
  }
  return Math.round(total * 10) / 10;
}

function buildTravelGraph(doc: WorldAtlasDocument, allowSea: boolean): Map<string, GraphEdge[]> {
  const adj = new Map<string, GraphEdge[]>();
  const settlementById = new Map(doc.settlements.map((s) => [s.id, s]));
  const widthKm = doc.world.widthKm || 5112;
  const heightKm = doc.world.heightKm || 3640;

  const addUndirected = (a: string, b: string, route: WorldRoute, distanceKm: number) => {
    if (a === b) return;
    const dist = Math.max(0.5, distanceKm);
    const meta = getRouteTypeMeta(route.routeType);
    const mult = route.costMultiplier > 0 ? route.costMultiplier : 1;
    const costGold = Math.round(dist * meta.baseCostPerKm * mult * 10) / 10;
    const weight = dist * meta.speedWeight;

    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a)!.push({ to: b, routeId: route.id, routeType: route.routeType, distanceKm: dist, weight, costGold });
    adj.get(b)!.push({ to: a, routeId: route.id, routeType: route.routeType, distanceKm: dist, weight, costGold });
  };

  // Detect shared cell junctions across routes so branch trails connect cleanly to primary roads
  const cellRouteCount = new Map<number, number>();
  for (const route of doc.routes) {
    if (!route.isEnabled) continue;
    if (!allowSea && route.routeType === 'sea_route') continue;
    const seenCells = new Set<number>();
    for (const pt of route.points) {
      if (pt[2] > 0 && !seenCells.has(pt[2])) {
        seenCells.add(pt[2]);
        cellRouteCount.set(pt[2], (cellRouteCount.get(pt[2]) ?? 0) + 1);
      }
    }
  }

  for (const route of doc.routes) {
    if (!route.isEnabled) continue;
    if (!allowSea && route.routeType === 'sea_route') continue;
    const pts = route.points;

    if (pts.length < 2) {
      if (route.connectedSettlementIds.length >= 2) {
        const perHop = route.lengthKm / (route.connectedSettlementIds.length - 1);
        for (let i = 0; i < route.connectedSettlementIds.length - 1; i++) {
          addUndirected(route.connectedSettlementIds[i], route.connectedSettlementIds[i + 1], route, perHop);
        }
      }
      continue;
    }

    // Locate anchor points (settlements + shared cell junctions) ordered along polyline
    const anchors: Array<{ nodeId: string; ptIdx: number }> = [];
    const usedPtIdx = new Map<number, string>();

    for (const sid of route.connectedSettlementIds) {
      const s = settlementById.get(sid);
      if (!s) continue;
      let bestIdx = 0;
      let bestD = Infinity;
      for (let i = 0; i < pts.length; i++) {
        const d = Math.hypot((pts[i][0] - s.x) * widthKm, (pts[i][1] - s.y) * heightKm);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
      anchors.push({ nodeId: sid, ptIdx: bestIdx });
      usedPtIdx.set(bestIdx, sid);
    }

    for (let i = 0; i < pts.length; i++) {
      const cellId = pts[i][2];
      if (cellId > 0 && (cellRouteCount.get(cellId) ?? 0) >= 2 && !usedPtIdx.has(i)) {
        anchors.push({ nodeId: `junction:${cellId}`, ptIdx: i });
      }
    }

    anchors.sort((a, b) => a.ptIdx - b.ptIdx);

    for (let i = 0; i < anchors.length - 1; i++) {
      const cur = anchors[i];
      const next = anchors[i + 1];
      if (cur.nodeId === next.nodeId) continue;
      const distKm = segmentDistanceKm(pts, cur.ptIdx, next.ptIdx, widthKm, heightKm);
      addUndirected(cur.nodeId, next.nodeId, route, distKm);
    }
  }

  return adj;
}

export function computeTravelQuote(
  doc: WorldAtlasDocument,
  fromSettlementId: string,
  toSettlementId: string,
  options?: { allowSea?: boolean }
): TravelQuote {
  const emptyByType: Record<WorldRouteType, number> = {
    road_primary: 0,
    road_secondary: 0,
    sea_route: 0,
  };

  if (fromSettlementId === toSettlementId) {
    return {
      reachable: true,
      fromSettlementId,
      toSettlementId,
      totalDistanceKm: 0,
      estimatedCostGold: 0,
      distanceByType: emptyByType,
      visitedSettlementIds: [fromSettlementId],
      segments: [],
    };
  }

  const allowSea = options?.allowSea ?? true;
  const adj = buildTravelGraph(doc, allowSea);

  if (!adj.has(fromSettlementId) || !adj.has(toSettlementId)) {
    return {
      reachable: false,
      fromSettlementId,
      toSettlementId,
      totalDistanceKm: 0,
      estimatedCostGold: 0,
      distanceByType: emptyByType,
      visitedSettlementIds: [],
      segments: [],
    };
  }

  // Dijkstra over small graph (~1500 nodes)
  const dist = new Map<string, number>([[fromSettlementId, 0]]);
  const prev = new Map<string, { from: string; edge: GraphEdge }>();
  const visited = new Set<string>();
  const queue: Array<{ node: string; weight: number }> = [{ node: fromSettlementId, weight: 0 }];

  while (queue.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].weight < queue[bestIdx].weight) bestIdx = i;
    }
    const current = queue.splice(bestIdx, 1)[0];
    if (visited.has(current.node)) continue;
    visited.add(current.node);
    if (current.node === toSettlementId) break;

    const edges = adj.get(current.node);
    if (!edges) continue;
    for (const edge of edges) {
      if (visited.has(edge.to)) continue;
      const alt = current.weight + edge.weight;
      if (alt < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, alt);
        prev.set(edge.to, { from: current.node, edge });
        queue.push({ node: edge.to, weight: alt });
      }
    }
  }

  if (!prev.has(toSettlementId)) {
    return {
      reachable: false,
      fromSettlementId,
      toSettlementId,
      totalDistanceKm: 0,
      estimatedCostGold: 0,
      distanceByType: emptyByType,
      visitedSettlementIds: [],
      segments: [],
    };
  }

  const segments: TravelSegment[] = [];
  let cursor = toSettlementId;
  while (cursor !== fromSettlementId) {
    const step = prev.get(cursor);
    if (!step) break;
    segments.push({
      routeId: step.edge.routeId,
      routeType: step.edge.routeType,
      fromNodeId: step.from,
      toNodeId: cursor,
      fromSettlementId: step.from.startsWith('junction:') ? null : step.from,
      toSettlementId: cursor.startsWith('junction:') ? null : cursor,
      distanceKm: step.edge.distanceKm,
      estimatedCostGold: step.edge.costGold,
    });
    cursor = step.from;
  }
  segments.reverse();

  const distanceByType: Record<WorldRouteType, number> = {
    road_primary: 0,
    road_secondary: 0,
    sea_route: 0,
  };
  let totalDistanceKm = 0;
  let estimatedCostGold = 0;
  const visitedSettlementIds: string[] = [fromSettlementId];

  for (const seg of segments) {
    totalDistanceKm += seg.distanceKm;
    estimatedCostGold += seg.estimatedCostGold;
    distanceByType[seg.routeType] += seg.distanceKm;
    if (seg.toSettlementId && visitedSettlementIds[visitedSettlementIds.length - 1] !== seg.toSettlementId) {
      visitedSettlementIds.push(seg.toSettlementId);
    }
  }

  return {
    reachable: true,
    fromSettlementId,
    toSettlementId,
    totalDistanceKm: Math.round(totalDistanceKm * 10) / 10,
    estimatedCostGold: Math.max(1, Math.round(estimatedCostGold)),
    distanceByType: {
      road_primary: Math.round(distanceByType.road_primary * 10) / 10,
      road_secondary: Math.round(distanceByType.road_secondary * 10) / 10,
      sea_route: Math.round(distanceByType.sea_route * 10) / 10,
    },
    visitedSettlementIds,
    segments,
  };
}
