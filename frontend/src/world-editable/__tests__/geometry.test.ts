import { describe, expect, it } from 'vitest';
import {
  applyCoastPushBrush,
  clampCameraToWorld,
  computeLandClearance,
  computePolygonArea,
  computePolylineLengthKm,
  computeViewportZoomBounds,
  computeWorldMetrics,
  findNearestCoastEdge,
  findNearestCoastNode,
  fitStampToLand,
  insertCoastNode,
  isPointOnLand,
  MAX_EDITOR_ZOOM,
  pointInPolygon,
  reconcileStampsWithCoastlines,
  removeCoastNode,
} from '../geometry';
import { UndoHistory } from '../history';
import type { CoastlinePolygon, EditableWorldDocument } from '../types';

function makeMinimalDoc(coastlines: CoastlinePolygon[]): EditableWorldDocument {
  return {
    schemaVersion: 'kimawen-editable-world-v1',
    updatedAt: '2026-12-15T00:00:00.000Z',
    world: {
      name: 'Mundo Test',
      subtitle: '',
      history: '',
      notes: '',
      graphWidth: 100,
      graphHeight: 100,
      distanceScaleKmPerPx: 4,
      widthKm: 400,
      heightKm: 400,
      totalAreaKm2: 160000,
      landAreaKm2: 0,
    },
    coastlines,
    biomeStrokes: [],
    stamps: [],
    rivers: [],
    continents: [],
    regions: [],
    stateBorderPaths: [],
    settlements: [],
    routes: [
      {
        id: 'r1',
        name: 'Camino Real',
        routeType: 'road_primary',
        lengthKm: 40,
        fromSettlementId: null,
        toSettlementId: null,
        blocked: false,
        points: [
          [0, 0],
          [10, 0],
        ],
      },
    ],
    blockedZones: [],
    events: [],
  };
}

describe('world-editable geometry & live metrics', () => {
  it('computes polygon area and recalculates land minus lakes in km2', () => {
    const island: CoastlinePolygon = {
      id: 'island-1',
      kind: 'land',
      name: 'Isla',
      continentId: null,
      points: [
        [0, 0],
        [50, 0],
        [50, 50],
        [0, 50],
      ],
    };
    const lake: CoastlinePolygon = {
      id: 'lake-1',
      kind: 'lake',
      name: 'Lago',
      continentId: null,
      points: [
        [10, 10],
        [20, 10],
        [20, 20],
        [10, 20],
      ],
    };

    expect(computePolygonArea(island.points)).toBe(2500);
    const metrics = computeWorldMetrics(makeMinimalDoc([island, lake]));
    // (2500 - 100) * 16 km2/px2 = 38400 km2
    expect(metrics.landAreaKm2).toBe(38400);
    expect(metrics.totalAreaKm2).toBe(160000);
    expect(metrics.landPercent).toBe(24);
    expect(metrics.islandsCount).toBe(1);
    expect(metrics.lakesCount).toBe(1);
    expect(metrics.totalCoastlineNodes).toBe(8);
  });

  it('finds, inserts, and removes coastline nodes cleanly', () => {
    const island: CoastlinePolygon = {
      id: 'c1',
      kind: 'land',
      name: 'Costa',
      continentId: null,
      points: [
        [0, 0],
        [40, 0],
        [40, 40],
        [0, 40],
      ],
    };

    const nodeHit = findNearestCoastNode([island], 39, 1, 5);
    expect(nodeHit?.nodeIndex).toBe(1);

    const edgeHit = findNearestCoastEdge([island], 20, 1, 5);
    expect(edgeHit?.insertIndex).toBe(1);
    expect(edgeHit?.point).toEqual([20, 0]);

    insertCoastNode(island, edgeHit!.insertIndex, edgeHit!.point);
    expect(island.points.length).toBe(5);
    expect(island.points[1]).toEqual([20, 0]);

    expect(removeCoastNode(island, 1)).toBe(true);
    expect(island.points.length).toBe(4);
  });

  it('pushes nearby coastline nodes smoothly with applyCoastPushBrush', () => {
    const island: CoastlinePolygon = {
      id: 'c1',
      kind: 'land',
      name: 'Costa',
      continentId: null,
      points: [
        [10, 10],
        [50, 10],
        [50, 50],
        [10, 50],
      ],
    };

    const changed = applyCoastPushBrush([island], 50, 10, 10, 0, 20, 100, 100);
    expect(changed).toBe(true);
    // Pushed vertex advances to x=60 and stretched edges subdivide smoothly
    expect(Math.max(...island.points.map((p) => p[0]))).toBe(60);
    expect(island.points.length).toBeGreaterThan(4);
    // Distant node outside brush radius stays untouched
    expect(island.points).toContainEqual([10, 50]);
  });

  it('checks pointInPolygon and polyline length in km', () => {
    const sq: [number, number][] = [
      [0, 0],
      [20, 0],
      [20, 20],
      [0, 20],
    ];
    expect(pointInPolygon(10, 10, sq)).toBe(true);
    expect(pointInPolygon(25, 10, sq)).toBe(false);
    expect(computePolylineLengthKm([[0, 0], [3, 4]], 4)).toBe(20);
  });

  it('supports undo and redo history snapshots', () => {
    const hist = new UndoHistory<{ count: number }>(5);
    let state = { count: 1 };
    hist.pushSnapshot(state);
    state = { count: 2 };
    hist.pushSnapshot(state);
    state = { count: 3 };

    const u1 = hist.undo(state);
    expect(u1).toEqual({ count: 2 });
    const u2 = hist.undo(u1!);
    expect(u2).toEqual({ count: 1 });
    const r1 = hist.redo(u2!);
    expect(r1).toEqual({ count: 2 });
  });

  it('computes dynamic per-screen fitZoom/minZoom and clamps camera within world', () => {
    const bounds1080 = computeViewportZoomBounds(1360, 980, 1278, 910);
    expect(bounds1080.fitZoom).toBeGreaterThan(1.0);
    expect(bounds1080.minZoom).toBeCloseTo(bounds1080.fitZoom, 2);
    expect(bounds1080.maxZoom).toBe(MAX_EDITOR_ZOOM);

    const boundsSmall = computeViewportZoomBounds(780, 760, 1278, 910);
    expect(boundsSmall.fitZoom).toBeCloseTo((780 - 8) / 1278, 2);
    expect(boundsSmall.minZoom).toBeLessThanOrEqual(boundsSmall.fitZoom);

    // Pan clamping prevents dragging off-screen into empty void
    const clampedAtFit = clampCameraToWorld(0, 0, boundsSmall.fitZoom, 780, 760, 1278, 910);
    expect(clampedAtFit.cx).toBeCloseTo(639, 1);
    expect(clampedAtFit.cy).toBeCloseTo(455, 1);

    const clampedZoomed = clampCameraToWorld(-500, 9999, 4, 800, 600, 1278, 910);
    expect(clampedZoomed.cx).toBe(100);
    expect(clampedZoomed.cy).toBe(910 - 75);
  });

  it('enforces land-only placement, auto-resizes near shore, and allows caves anywhere (Punto 7)', () => {
    const island: CoastlinePolygon = {
      id: 'isl',
      kind: 'land',
      name: 'Isla',
      continentId: null,
      points: [
        [0, 0],
        [40, 0],
        [40, 40],
        [0, 40],
      ],
    };
    const lake: CoastlinePolygon = {
      id: 'lk',
      kind: 'lake',
      name: 'Lago',
      continentId: null,
      points: [
        [25, 25],
        [35, 25],
        [35, 35],
        [25, 35],
      ],
    };
    const coastlines = [island, lake];

    expect(isPointOnLand(10, 10, coastlines)).toBe(true);
    expect(isPointOnLand(30, 30, coastlines)).toBe(false); // inside lake
    expect(isPointOnLand(50, 10, coastlines)).toBe(false); // in ocean
    expect(computeLandClearance(10, 10, coastlines)).toBeCloseTo(10, 1);

    // Forest in ocean is blocked
    expect(fitStampToLand('forest-pine', 60, 10, 1.0, coastlines).allowed).toBe(false);
    // Mountain in lake is blocked
    expect(fitStampToLand('mountain-snow', 30, 30, 1.0, coastlines).allowed).toBe(false);
    // Caves (all variants: rock, forest, snow, sea) are allowed in ocean and land!
    for (const caveKind of ['cave', 'cave-forest', 'cave-snow', 'cave-sea'] as const) {
      const caveSea = fitStampToLand(caveKind, 60, 10, 0.78, coastlines);
      expect(caveSea.allowed).toBe(true);
      expect(caveSea.scale).toBe(0.78);
    }

    // Forest close to left shore (clearance 4.5) gets auto-resized smaller so it never spills into sea
    const forestNearShore = fitStampToLand('forest-pine', 4.5, 20, 1.0, coastlines);
    expect(forestNearShore.allowed).toBe(true);
    expect(forestNearShore.scale).toBeLessThan(0.6);

    // Forest near NORTHERN shore (y=6, bottom is safely inside at y=9, but full-size top canopy rises to y=-9!)
    // Must shrink so even the top canopy stays inside y >= 0 (fixes 10.1.png top clipping!)
    const forestNearNorthShore = fitStampToLand('forest-pine', 20, 6.5, 1.0, coastlines);
    expect(forestNearNorthShore.allowed).toBe(true);
    expect(forestNearNorthShore.scale).toBeLessThan(0.46);
    // Too close to northern edge (y=3): even minScale top rises out of land -> rejected
    expect(fitStampToLand('forest-pine', 20, 3, 1.0, coastlines).allowed).toBe(false);

    // Reconcile drops forest stranded far in sea, keeps cave in sea, resizes coastal forest
    const reconciled = reconcileStampsWithCoastlines(
      [
        { id: 's1', kind: 'forest-pine', x: 80, y: 80, scale: 1.0, label: '' },
        { id: 's2', kind: 'cave', x: 80, y: 80, scale: 0.85, label: 'Cueva Marina' },
        { id: 's3', kind: 'forest-pine', x: 4.5, y: 20, scale: 1.0, label: '' },
      ],
      coastlines
    );
    expect(reconciled.find((s) => s.id === 's1')).toBeUndefined();
    expect(reconciled.find((s) => s.id === 's2')?.scale).toBe(0.85);
    expect(reconciled.find((s) => s.id === 's3')?.scale).toBeLessThan(0.6);
  });
});
