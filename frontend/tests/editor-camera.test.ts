import { describe, expect, it } from 'vitest';
import { ASSET_CATALOG, getAssetById } from '../src/assets/library';
import {
  createStarterValleyMap,
  parseMapDocument,
  serializeMapDocument,
} from '../src/core/map-editor';
import { CameraSettingsStore } from '../src/core/services/camera-settings';
import { buildWorldCollisionMap, isTileWalkable } from '../src/core/world';
import { hasStructureModel } from '../src/scenes/editor/structure-models';
import { isWaterTerrainId } from '../src/scenes/editor/terrain-mesh';
import {
  CAMERA_ORBIT_DISTANCE,
  clampTargetToMap,
  clampZoomHalfHeight,
  computeIsometricCameraPosition,
  DEFAULT_YAW_RAD,
  FIXED_ISOMETRIC_YAW_RAD,
  footprintCenterToWorld,
  getCameraPanBasis,
  getCompassAngleDeg,
  ISO_PITCH_RAD,
  MAX_VIEW_HALF_HEIGHT,
  MIN_VIEW_HALF_HEIGHT,
  worldToTile,
  worldToTileHit,
} from '../src/scenes/editor/camera-math';

describe('Cámara HD-2D isométrica diagonal fija (#024)', () => {
  it('mantiene ángulo isométrico diagonal fijo (45° y pitch ~35.264°)', () => {
    const expectedY = Math.sin(ISO_PITCH_RAD) * CAMERA_ORBIT_DISTANCE;
    const expectedHoriz = Math.cos(ISO_PITCH_RAD) * CAMERA_ORBIT_DISTANCE;

    expect(FIXED_ISOMETRIC_YAW_RAD).toBeCloseTo(DEFAULT_YAW_RAD, 8);
    expect(getCompassAngleDeg(FIXED_ISOMETRIC_YAW_RAD)).toBe(45);

    const pos = computeIsometricCameraPosition(40, 40, FIXED_ISOMETRIC_YAW_RAD);
    expect(pos.y).toBeCloseTo(expectedY, 6);
    const horizDist = Math.hypot(pos.x - 40, pos.z - 40);
    expect(horizDist).toBeCloseTo(expectedHoriz, 6);
  });

  it('genera vectores WASD ortogonales y unitarios alineados a la pantalla en el ángulo fijo', () => {
    const basis = getCameraPanBasis(FIXED_ISOMETRIC_YAW_RAD);
    expect(basis.forward.y).toBe(0);
    expect(basis.right.y).toBe(0);

    const forwardLen = Math.hypot(basis.forward.x, basis.forward.z);
    const rightLen = Math.hypot(basis.right.x, basis.right.z);
    const dot = basis.forward.x * basis.right.x + basis.forward.z * basis.right.z;

    expect(forwardLen).toBeCloseTo(1, 6);
    expect(rightLen).toBeCloseTo(1, 6);
    expect(dot).toBeCloseTo(0, 6);
    // W apunta hacia arriba visual (-X, -Z) y D hacia derecha visual (+X, -Z)
    expect(basis.forward.x).toBeLessThan(0);
    expect(basis.forward.z).toBeLessThan(0);
    expect(basis.right.x).toBeGreaterThan(0);
    expect(basis.right.z).toBeLessThan(0);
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

  it('mantiene lectura retrocompatible de rotationSpeed desde localStorage y preserva zoomSpeed', () => {
    const memory = new Map<string, string>();
    memory.set(
      'kimawen_camera_settings_v1',
      JSON.stringify({ rotationSpeed: 1.6, panSpeed: 0.8, zoomSpeed: 1.4 })
    );
    const storage = {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memory.set(k, v);
      },
    };
    const store = new CameraSettingsStore(storage);
    expect(store.getSettings()).toEqual({ rotationSpeed: 1.6, panSpeed: 0.8, zoomSpeed: 1.4 });
    const updated = store.update({ panSpeed: 1.2, zoomSpeed: 1.5 });
    expect(updated.rotationSpeed).toBe(1.6);
    expect(updated.panSpeed).toBe(1.2);
    expect(updated.zoomSpeed).toBe(1.5);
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

  it('conserva estructuras multicapa transitables sobre agua y pasa el resto a sprites 2D con colisión intacta', () => {
    const structures = ASSET_CATALOG.filter((asset) => asset.renderStyle === 'structure');
    const structureIds = structures.map((s) => s.id).sort();
    expect(structureIds).toEqual(['bridge-wood', 'dock-fishing', 'dock-trade']);

    for (const asset of structures) {
      expect(hasStructureModel(asset.id)).toBe(true);
      expect(asset.walkable).toBe(true);
    }

    // Cabaña y arbustos ahora renderizan como sprites 2D pixel art en ángulo fijo
    expect(getAssetById('struct-cabin-ruined')?.renderStyle).toBe('billboard');
    expect(getAssetById('plant-bush-lush')?.renderStyle).toBe('billboard');

    // La cabaña 4×3 conserva colisión completa de footprint (no se reduce a tronco como los árboles)
    const map = createStarterValleyMap();
    const collision = buildWorldCollisionMap(map);
    const cabin = map.objects.find((o) => o.assetId === 'struct-cabin-ruined');
    expect(cabin).toBeDefined();
    if (cabin) {
      for (let dy = 0; dy < cabin.footprint.height; dy += 1) {
        for (let dx = 0; dx < cabin.footprint.width; dx += 1) {
          expect(isTileWalkable(collision, cabin.x + dx, cabin.y + dy)).toBe(false);
        }
      }
    }

    expect(isWaterTerrainId('terrain-water-pond')).toBe(true);
    expect(isWaterTerrainId('terrain-water-river')).toBe(true);
    expect(isWaterTerrainId('terrain-grass-warm')).toBe(false);
  });
});
