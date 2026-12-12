import { describe, expect, it } from 'vitest';
import { ASSET_CATALOG } from '../src/assets/library';
import {
  createStarterValleyMap,
  parseMapDocument,
  serializeMapDocument,
} from '../src/core/map-editor';
import { hasStructureModel } from '../src/scenes/editor/structure-models';
import { isWaterTerrainId } from '../src/scenes/editor/terrain-mesh';
import {
  CAMERA_ORBIT_DISTANCE,
  clampTargetToMap,
  clampZoomHalfHeight,
  computeIsometricCameraPosition,
  DEFAULT_YAW_RAD,
  footprintCenterToWorld,
  getCameraPanBasis,
  getCompassAngleDeg,
  ISO_PITCH_RAD,
  MAX_VIEW_HALF_HEIGHT,
  MIN_VIEW_HALF_HEIGHT,
  worldToTile,
  worldToTileHit,
} from '../src/scenes/editor/camera-math';

describe('Cámara HD-2D isométrica (ángulo vertical fijo + rotación horizontal Q/E)', () => {
  it('mantiene constante la altura vertical (pitch fijo) al rotar horizontalmente 360°', () => {
    const expectedY = Math.sin(ISO_PITCH_RAD) * CAMERA_ORBIT_DISTANCE;
    const expectedHoriz = Math.cos(ISO_PITCH_RAD) * CAMERA_ORBIT_DISTANCE;

    for (const deg of [0, 45, 90, 135, 180, 270, 315]) {
      const rad = (deg * Math.PI) / 180;
      const pos = computeIsometricCameraPosition(40, 40, rad);
      expect(pos.y).toBeCloseTo(expectedY, 6);
      const horizDist = Math.hypot(pos.x - 40, pos.z - 40);
      expect(horizDist).toBeCloseTo(expectedHoriz, 6);
    }
  });

  it('genera vectores WASD ortogonales y unitarios en el plano XZ para cualquier yaw', () => {
    for (const yaw of [0, DEFAULT_YAW_RAD, Math.PI / 2, Math.PI, -Math.PI / 3]) {
      const basis = getCameraPanBasis(yaw);
      expect(basis.forward.y).toBe(0);
      expect(basis.right.y).toBe(0);

      const forwardLen = Math.hypot(basis.forward.x, basis.forward.z);
      const rightLen = Math.hypot(basis.right.x, basis.right.z);
      const dot = basis.forward.x * basis.right.x + basis.forward.z * basis.right.z;

      expect(forwardLen).toBeCloseTo(1, 6);
      expect(rightLen).toBeCloseTo(1, 6);
      expect(dot).toBeCloseTo(0, 6);
    }
  });

  it('limita correctamente objetivo, zoom y conversiones mundo <-> tile', () => {
    expect(clampTargetToMap(-12, 95, 80, 80)).toEqual({ x: 0, z: 80 });
    expect(clampZoomHalfHeight(1)).toBe(MIN_VIEW_HALF_HEIGHT);
    expect(clampZoomHalfHeight(120)).toBe(MAX_VIEW_HALF_HEIGHT);
    expect(worldToTile(39.9, 40.01)).toEqual({ x: 39, y: 40 });
    expect(footprintCenterToWorld(38, 35, 4, 3)).toEqual({ x: 40, z: 36.5 });
    expect(getCompassAngleDeg(DEFAULT_YAW_RAD)).toBe(45);
    expect(getCompassAngleDeg(-Math.PI / 2)).toBe(270);

    expect(worldToTileHit(10.2, 5.2)).toEqual({ x: 10, y: 5, corner: 'nw' });
    expect(worldToTileHit(10.8, 5.2)).toEqual({ x: 10, y: 5, corner: 'ne' });
    expect(worldToTileHit(10.2, 5.8)).toEqual({ x: 10, y: 5, corner: 'sw' });
    expect(worldToTileHit(10.8, 5.8)).toEqual({ x: 10, y: 5, corner: 'se' });
  });
});

describe('Mapa inicial de demostración 80×80 (Parcela Inicial del Valle)', () => {
  it('genera un mapa 80×80 válido con cabaña, muelles, puente, huerta, diagonales y bosque serializable', () => {
    const map = createStarterValleyMap();

    expect(map.width).toBe(80);
    expect(map.height).toBe(80);
    expect(map.terrainCells.length).toBe(6400);
    expect(map.objects.length).toBeGreaterThan(80);
    expect((map.diagonalTiles ?? []).length).toBeGreaterThan(20);
    expect(map.objects.some((o) => o.rotation === 45)).toBe(true);

    const placedIds = new Set(map.objects.map((o) => o.assetId));
    expect(placedIds.has('struct-cabin-ruined')).toBe(true);
    expect(placedIds.has('dock-fishing')).toBe(true);
    expect(placedIds.has('dock-trade')).toBe(true);
    expect(placedIds.has('bridge-wood')).toBe(true);
    expect(placedIds.has('farm-sprouts')).toBe(true);

    const roundTrip = parseMapDocument(serializeMapDocument(map));
    expect(roundTrip.ok).toBe(true);
  });

  it('todos los recursos de tipo structure del catálogo cuentan con modelo 3D anclado', () => {
    const structures = ASSET_CATALOG.filter((asset) => asset.renderStyle === 'structure');
    expect(structures.length).toBeGreaterThanOrEqual(12);

    for (const asset of structures) {
      expect(hasStructureModel(asset.id)).toBe(true);
    }

    expect(isWaterTerrainId('terrain-water-pond')).toBe(true);
    expect(isWaterTerrainId('terrain-water-river')).toBe(true);
    expect(isWaterTerrainId('terrain-grass-warm')).toBe(false);
  });
});
