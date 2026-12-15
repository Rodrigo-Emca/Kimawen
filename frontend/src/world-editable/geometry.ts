import { STAMP_BY_KIND } from './palette';
import type {
  CoastlinePolygon,
  ComputedWorldMetrics,
  EditableWorldDocument,
  MapStamp,
  StampKind,
  Vec2,
} from './types';

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Shoelace area in world graph units squared.
 */
export function computePolygonArea(points: readonly Vec2[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) * 0.5;
}

export function computePolygonCentroid(points: readonly Vec2[]): Vec2 {
  if (points.length === 0) return [0, 0];
  let sx = 0;
  let sy = 0;
  for (const [x, y] of points) {
    sx += x;
    sy += y;
  }
  return [round2(sx / points.length), round2(sy / points.length)];
}

export function computePolylineLengthKm(points: readonly Vec2[], kmPerPx: number): number {
  if (points.length < 2) return 0;
  let pxLen = 0;
  for (let i = 1; i < points.length; i++) {
    pxLen += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  return round2(pxLen * kmPerPx);
}

/**
 * Ray-casting point-in-polygon check.
 */
export function pointInPolygon(x: number, y: number, points: readonly Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const xi = points[i][0];
    const yi = points[i][1];
    const xj = points[j][0];
    const yj = points[j][1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointToSegmentProjection(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { dist: number; x: number; y: number; t: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) {
    return { dist: Math.hypot(px - ax, py - ay), x: ax, y: ay, t: 0 };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const x = ax + t * dx;
  const y = ay + t * dy;
  return { dist: Math.hypot(px - x, py - y), x, y, t };
}

export interface CoastNodeHit {
  coastId: string;
  nodeIndex: number;
  dist: number;
  point: Vec2;
}

export function findNearestCoastNode(
  coastlines: readonly CoastlinePolygon[],
  wx: number,
  wy: number,
  maxDistWorld: number,
  preferredCoastId?: string | null
): CoastNodeHit | null {
  let best: CoastNodeHit | null = null;
  const ordered = preferredCoastId
    ? [...coastlines].sort((a, b) => (a.id === preferredCoastId ? -1 : b.id === preferredCoastId ? 1 : 0))
    : coastlines;

  for (const coast of ordered) {
    for (let i = 0; i < coast.points.length; i++) {
      const pt = coast.points[i];
      const dist = Math.hypot(pt[0] - wx, pt[1] - wy);
      if (dist <= maxDistWorld && (!best || dist < best.dist)) {
        best = { coastId: coast.id, nodeIndex: i, dist, point: pt };
      }
    }
  }
  return best;
}

export interface CoastEdgeHit {
  coastId: string;
  insertIndex: number;
  dist: number;
  point: Vec2;
}

export function findNearestCoastEdge(
  coastlines: readonly CoastlinePolygon[],
  wx: number,
  wy: number,
  maxDistWorld: number,
  preferredCoastId?: string | null
): CoastEdgeHit | null {
  let best: CoastEdgeHit | null = null;
  const ordered = preferredCoastId
    ? [...coastlines].sort((a, b) => (a.id === preferredCoastId ? -1 : b.id === preferredCoastId ? 1 : 0))
    : coastlines;

  for (const coast of ordered) {
    const pts = coast.points;
    if (pts.length < 2) continue;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const proj = pointToSegmentProjection(wx, wy, a[0], a[1], b[0], b[1]);
      if (proj.dist <= maxDistWorld && (!best || proj.dist < best.dist)) {
        best = {
          coastId: coast.id,
          insertIndex: i + 1,
          dist: proj.dist,
          point: [round2(proj.x), round2(proj.y)],
        };
      }
    }
  }
  return best;
}

export function insertCoastNode(coast: CoastlinePolygon, insertIndex: number, pt: Vec2): number {
  const clamped = Math.max(0, Math.min(coast.points.length, insertIndex));
  coast.points.splice(clamped, 0, [round2(pt[0]), round2(pt[1])]);
  return clamped;
}

export function removeCoastNode(coast: CoastlinePolygon, nodeIndex: number): boolean {
  if (coast.points.length <= 3) return false;
  if (nodeIndex < 0 || nodeIndex >= coast.points.length) return false;
  coast.points.splice(nodeIndex, 1);
  return true;
}

/**
 * Smooth Gaussian coastline push brush: displaces all coastline vertices within `radius`
 * along `(dx, dy)` weighted by smooth falloff, and auto-subdivides overly stretched segments
 * so pulling out a peninsula stays smooth and organic.
 */
export function applyCoastPushBrush(
  coastlines: CoastlinePolygon[],
  cx: number,
  cy: number,
  dx: number,
  dy: number,
  radius: number,
  graphWidth: number,
  graphHeight: number
): boolean {
  if (Math.hypot(dx, dy) < 0.01) return false;
  let changed = false;
  const r2 = radius * radius;

  for (const coast of coastlines) {
    const pts = coast.points;
    let coastTouched = false;
    for (let i = 0; i < pts.length; i++) {
      const vx = pts[i][0] - cx;
      const vy = pts[i][1] - cy;
      const d2 = vx * vx + vy * vy;
      if (d2 >= r2) continue;
      const t = 1 - Math.sqrt(d2) / radius;
      const weight = t * t * (3 - 2 * t); // smoothstep falloff
      pts[i] = [
        round2(Math.max(2, Math.min(graphWidth - 2, pts[i][0] + dx * weight))),
        round2(Math.max(2, Math.min(graphHeight - 2, pts[i][1] + dy * weight))),
      ];
      coastTouched = true;
      changed = true;
    }

    // Auto-subdivide any edge stretched beyond a comfortable threshold inside the brush zone
    if (coastTouched && pts.length < 1800) {
      const maxEdge = Math.max(8, radius * 0.45);
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) > maxEdge) {
          const midX = (a[0] + b[0]) * 0.5;
          const midY = (a[1] + b[1]) * 0.5;
          if (Math.hypot(midX - cx, midY - cy) <= radius * 1.2) {
            pts.splice(i + 1, 0, [round2(midX), round2(midY)]);
            i++;
          }
        }
      }
    }
  }

  return changed;
}

/**
 * Traces a smooth closed quadratic midpoint curve through polygon vertices on Canvas2D.
 */
export function traceSmoothClosedPath(ctx: CanvasRenderingContext2D, points: readonly Vec2[]): void {
  const n = points.length;
  if (n < 3) return;
  const firstMidX = (points[n - 1][0] + points[0][0]) * 0.5;
  const firstMidY = (points[n - 1][1] + points[0][1]) * 0.5;
  ctx.moveTo(firstMidX, firstMidY);
  for (let i = 0; i < n; i++) {
    const curr = points[i];
    const next = points[(i + 1) % n];
    const midX = (curr[0] + next[0]) * 0.5;
    const midY = (curr[1] + next[1]) * 0.5;
    ctx.quadraticCurveTo(curr[0], curr[1], midX, midY);
  }
  ctx.closePath();
}

export const MAX_EDITOR_ZOOM = 10;

export interface ViewportZoomBounds {
  fitZoom: number;
  minZoom: number;
  maxZoom: number;
}

/**
 * Computes dynamic per-screen fitZoom (fills full available viewport width without side margins)
 * and minZoom (prevents zooming out smaller than the framed map on any monitor).
 */
export function computeViewportZoomBounds(
  viewW: number,
  viewH: number,
  graphW: number,
  graphH: number
): ViewportZoomBounds {
  const safeW = Math.max(200, viewW);
  const safeH = Math.max(200, viewH);
  const padX = 4;
  const padY = 4;
  const widthZoom = (safeW - padX * 2) / graphW;
  const heightZoom = (safeH - padY * 2) / graphH;
  const containZoom = Math.min(widthZoom, heightZoom);

  // Fill the full available width (avoiding left/right dark margins), capped slightly on extreme ultrawide
  const fitZoom = Math.max(containZoom, Math.min(widthZoom, heightZoom * 1.18));
  const minZoom = containZoom;

  return {
    fitZoom: Math.max(0.25, Math.min(MAX_EDITOR_ZOOM, fitZoom)),
    minZoom: Math.max(0.25, Math.min(fitZoom, minZoom)),
    maxZoom: MAX_EDITOR_ZOOM,
  };
}

/**
 * Keeps camera center within the map bounds so panning never exposes empty void beyond the map edges.
 */
export function clampCameraToWorld(
  cx: number,
  cy: number,
  zoom: number,
  viewW: number,
  viewH: number,
  graphW: number,
  graphH: number
): { cx: number; cy: number } {
  const halfVisibleW = viewW / (2 * Math.max(0.1, zoom));
  const halfVisibleH = viewH / (2 * Math.max(0.1, zoom));

  let nextCx = cx;
  let nextCy = cy;

  if (halfVisibleW * 2 >= graphW) {
    nextCx = graphW * 0.5;
  } else {
    nextCx = Math.max(halfVisibleW, Math.min(graphW - halfVisibleW, cx));
  }

  if (halfVisibleH * 2 >= graphH) {
    nextCy = graphH * 0.5;
  } else {
    nextCy = Math.max(halfVisibleH, Math.min(graphH - halfVisibleH, cy));
  }

  return { cx: nextCx, cy: nextCy };
}

/**
 * Returns true if `(x, y)` lies inside at least one landmass and NOT inside any lake.
 */
export function isPointOnLand(
  x: number,
  y: number,
  coastlines: readonly CoastlinePolygon[]
): boolean {
  let inLand = false;
  for (const c of coastlines) {
    if (c.points.length < 3) continue;
    if (c.kind === 'land' && !inLand && pointInPolygon(x, y, c.points)) {
      inLand = true;
    } else if (c.kind === 'lake' && pointInPolygon(x, y, c.points)) {
      return false;
    }
  }
  return inLand;
}

/**
 * Returns the minimum distance from `(x, y)` to the nearest coastline or lake shore.
 * Returns `-1` if the point is in the ocean or inside a lake.
 */
export function computeLandClearance(
  x: number,
  y: number,
  coastlines: readonly CoastlinePolygon[]
): number {
  if (!isPointOnLand(x, y, coastlines)) return -1;
  let minDist = Infinity;
  for (const c of coastlines) {
    const pts = c.points;
    if (pts.length < 3) continue;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const d = pointToSegmentProjection(x, y, a[0], a[1], b[0], b[1]).dist;
      if (d < minDist) minDist = d;
    }
  }
  return minDist === Infinity ? 0 : minDist;
}

export interface StampFitResult {
  allowed: boolean;
  scale: number;
  clearance: number;
}

/**
 * Checks whether the full 2D visual silhouette of a stamp (top peak/canopy, upper sides,
 * mid sides, base sides, and bottom) lies strictly inside land (and outside lakes).
 */
export function isStampFootprintOnLand(
  kind: StampKind,
  x: number,
  y: number,
  scale: number,
  coastlines: readonly CoastlinePolygon[]
): boolean {
  const meta = STAMP_BY_KIND[kind];
  if (!meta || meta.placement === 'any') return true;
  const w = meta.baseWidth * scale;
  const h = w * meta.aspectRatio;
  const topY = y - h * meta.anchorY;
  const botY = y + h * (1 - meta.anchorY);
  const halfW = w * 0.45;

  const samplePoints: ReadonlyArray<[number, number]> = [
    [x, y],
    [x, topY],
    [x - halfW * 0.72, topY + h * 0.25],
    [x + halfW * 0.72, topY + h * 0.25],
    [x - halfW, y - h * 0.26],
    [x + halfW, y - h * 0.26],
    [x - halfW * 0.85, y],
    [x + halfW * 0.85, y],
    [x, botY],
  ];

  for (const [px, py] of samplePoints) {
    if (!isPointOnLand(px, py, coastlines)) return false;
  }
  return true;
}

/**
 * Validates whether a stamp of `kind` can be placed at `(x, y)` and automatically
 * scales down `land-only` stamps (forests, mountains, hills, etc.) near coastlines
 * so NEITHER the bottom NOR the top canopy/peak ever crosses into water or gets clipped.
 * Caves (`placement === 'any'`) are allowed anywhere.
 */
export function fitStampToLand(
  kind: StampKind,
  x: number,
  y: number,
  desiredScale: number,
  coastlines: readonly CoastlinePolygon[]
): StampFitResult {
  const meta = STAMP_BY_KIND[kind];
  if (!meta || meta.placement === 'any') {
    return { allowed: true, scale: round2(desiredScale), clearance: Infinity };
  }

  const clearance = computeLandClearance(x, y, coastlines);
  if (clearance < 1.0) {
    return { allowed: false, scale: 0, clearance };
  }

  const target = Math.max(meta.minScale, desiredScale);
  if (isStampFootprintOnLand(kind, x, y, target, coastlines)) {
    return { allowed: true, scale: round2(target), clearance };
  }

  if (!isStampFootprintOnLand(kind, x, y, meta.minScale, coastlines)) {
    return { allowed: false, scale: 0, clearance };
  }

  // Binary search largest scale where full top+sides+bottom silhouette stays strictly on land
  let lo = meta.minScale;
  let hi = target;
  for (let iter = 0; iter < 9; iter++) {
    const mid = (lo + hi) * 0.5;
    if (isStampFootprintOnLand(kind, x, y, mid, coastlines)) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  return { allowed: true, scale: round2(lo), clearance };
}

/**
 * Reconciles all stamps against current coastlines:
 * - Caves (`placement === 'any'`) are preserved everywhere.
 * - Land-only stamps (forests, mountains, hills, volcanos, mesas, fortresses) are resized
 *   or gently nudged inland if close to a shoreline, and removed if stranded in water.
 */
export function reconcileStampsWithCoastlines(
  stamps: readonly MapStamp[],
  coastlines: readonly CoastlinePolygon[]
): MapStamp[] {
  const nudgeOffsets: ReadonlyArray<[number, number]> = [
    [3, 0],
    [-3, 0],
    [0, 3],
    [0, -3],
    [2.5, 2.5],
    [-2.5, 2.5],
    [2.5, -2.5],
    [-2.5, -2.5],
    [6, 0],
    [-6, 0],
    [0, 6],
    [0, -6],
  ];

  const out: MapStamp[] = [];
  for (const st of stamps) {
    const meta = STAMP_BY_KIND[st.kind];
    if (!meta || meta.placement === 'any') {
      out.push(st);
      continue;
    }

    const fit = fitStampToLand(st.kind, st.x, st.y, st.scale, coastlines);
    if (fit.allowed) {
      out.push(fit.scale === st.scale ? st : { ...st, scale: fit.scale });
      continue;
    }

    // Try nudging slightly inland toward the island interior if just barely too close to shore
    let bestCandidate: { x: number; y: number; scale: number; clearance: number } | null = null;
    for (const [ox, oy] of nudgeOffsets) {
      const nx = round2(st.x + ox);
      const ny = round2(st.y + oy);
      const cand = fitStampToLand(st.kind, nx, ny, st.scale, coastlines);
      if (cand.allowed && (!bestCandidate || cand.clearance > bestCandidate.clearance)) {
        bestCandidate = { x: nx, y: ny, scale: cand.scale, clearance: cand.clearance };
      }
    }

    if (bestCandidate) {
      out.push({ ...st, x: bestCandidate.x, y: bestCandidate.y, scale: bestCandidate.scale });
    }
  }
  return out;
}

/**
 * Recomputes all live KPIs for the world (surface areas, percentages, route lengths, counts).
 */
export function computeWorldMetrics(doc: EditableWorldDocument): ComputedWorldMetrics {
  const kmPerPx = doc.world.distanceScaleKmPerPx || 4;
  const km2PerPx2 = kmPerPx * kmPerPx;
  const widthKm = Math.round(doc.world.graphWidth * kmPerPx);
  const heightKm = Math.round(doc.world.graphHeight * kmPerPx);
  const totalAreaKm2 = widthKm * heightKm;

  let landPx2 = 0;
  let islandsCount = 0;
  let lakesCount = 0;
  let totalCoastlineNodes = 0;

  for (const c of doc.coastlines) {
    totalCoastlineNodes += c.points.length;
    const area = computePolygonArea(c.points);
    if (c.kind === 'land') {
      landPx2 += area;
      islandsCount++;
    } else {
      landPx2 -= area;
      lakesCount++;
    }
  }

  const landAreaKm2 = Math.max(0, Math.min(totalAreaKm2, Math.round(landPx2 * km2PerPx2)));
  const oceanAreaKm2 = Math.max(0, totalAreaKm2 - landAreaKm2);
  const landPercent = totalAreaKm2 > 0 ? Math.round((landAreaKm2 / totalAreaKm2) * 1000) / 10 : 0;

  let totalRoutesKm = 0;
  let primaryRoutesCount = 0;
  let secondaryRoutesCount = 0;
  let seaRoutesCount = 0;
  for (const r of doc.routes) {
    totalRoutesKm += r.lengthKm || computePolylineLengthKm(r.points, kmPerPx);
    if (r.routeType === 'road_primary') primaryRoutesCount++;
    else if (r.routeType === 'sea_route') seaRoutesCount++;
    else secondaryRoutesCount++;
  }

  let regionsAvailable = 0;
  let regionsInDev = 0;
  let regionsPlanned = 0;
  for (const reg of doc.regions) {
    if (reg.status === 'disponible') regionsAvailable++;
    else if (reg.status === 'en_desarrollo') regionsInDev++;
    else regionsPlanned++;
  }

  return {
    widthKm,
    heightKm,
    totalAreaKm2,
    landAreaKm2,
    oceanAreaKm2,
    landPercent,
    islandsCount,
    lakesCount,
    totalCoastlineNodes,
    totalRoutesCount: doc.routes.length,
    totalRoutesKm: Math.round(totalRoutesKm),
    primaryRoutesCount,
    secondaryRoutesCount,
    seaRoutesCount,
    regionsAvailable,
    regionsInDev,
    regionsPlanned,
    settlementsCount: doc.settlements.length,
    stampsCount: doc.stamps.length,
    riversCount: doc.rivers.length,
    activeEventsCount: doc.events.filter((e) => e.active).length,
    activeBlockedZonesCount: doc.blockedZones.filter((z) => z.active).length,
  };
}
