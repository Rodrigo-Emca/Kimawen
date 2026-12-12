const ROUTE_TYPE_CONFIG = {
  road_primary: { baseCostPerKm: 0.35, speedWeight: 1.0 },
  road_secondary: { baseCostPerKm: 0.5, speedWeight: 1.35 },
  sea_route: { baseCostPerKm: 0.45, speedWeight: 1.15 },
};

function getRouteConfig(routeType) {
  return ROUTE_TYPE_CONFIG[routeType] ?? ROUTE_TYPE_CONFIG.road_secondary;
}

function segmentDistanceKm(pts, fromIdx, toIdx, widthKm, heightKm) {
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

function buildTravelGraph(atlas, allowSea) {
  const adj = new Map();
  const settlementById = new Map((atlas.settlements ?? []).map((s) => [s.id, s]));
  const widthKm = atlas.world?.widthKm || 5112;
  const heightKm = atlas.world?.heightKm || 3640;

  const addUndirected = (a, b, route, distanceKm) => {
    if (a === b) return;
    const dist = Math.max(0.5, distanceKm);
    const cfg = getRouteConfig(route.routeType);
    const mult = route.costMultiplier > 0 ? route.costMultiplier : 1;
    const costGold = Math.round(dist * cfg.baseCostPerKm * mult * 10) / 10;
    const weight = dist * cfg.speedWeight;

    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a).push({ to: b, routeId: route.id, routeType: route.routeType, distanceKm: dist, weight, costGold });
    adj.get(b).push({ to: a, routeId: route.id, routeType: route.routeType, distanceKm: dist, weight, costGold });
  };

  const cellRouteCount = new Map();
  for (const route of atlas.routes ?? []) {
    if (route.isEnabled === false) continue;
    if (!allowSea && route.routeType === 'sea_route') continue;
    const seenCells = new Set();
    for (const pt of route.points ?? []) {
      if (pt[2] > 0 && !seenCells.has(pt[2])) {
        seenCells.add(pt[2]);
        cellRouteCount.set(pt[2], (cellRouteCount.get(pt[2]) ?? 0) + 1);
      }
    }
  }

  for (const route of atlas.routes ?? []) {
    if (route.isEnabled === false) continue;
    if (!allowSea && route.routeType === 'sea_route') continue;
    const pts = route.points ?? [];
    const connected = route.connectedSettlementIds ?? [];

    if (pts.length < 2) {
      if (connected.length >= 2) {
        const perHop = (Number(route.lengthKm) || 0) / (connected.length - 1);
        for (let i = 0; i < connected.length - 1; i++) {
          addUndirected(connected[i], connected[i + 1], route, perHop);
        }
      }
      continue;
    }

    const anchors = [];
    const usedPtIdx = new Map();
    for (const sid of connected) {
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

export function computeTravelQuote(atlas, fromSettlementId, toSettlementId, { allowSea = true } = {}) {
  const emptyByType = { road_primary: 0, road_secondary: 0, sea_route: 0 };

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

  const adj = buildTravelGraph(atlas, allowSea);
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

  const dist = new Map([[fromSettlementId, 0]]);
  const prev = new Map();
  const visited = new Set();
  const queue = [{ node: fromSettlementId, weight: 0 }];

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

  const segments = [];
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

  const distanceByType = { road_primary: 0, road_secondary: 0, sea_route: 0 };
  let totalDistanceKm = 0;
  let estimatedCostGold = 0;
  const visitedSettlementIds = [fromSettlementId];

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
