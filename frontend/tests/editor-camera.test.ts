import { describe, expect, it } from 'vitest';
import { ASSET_CATALOG, getAssetById } from '../src/assets/library';
import {
  createMapDocument,
  createStarterValleyMap,
  ELEVATION_STEP_Y,
  getElevationAt,
  getHexPolygonVerticesXZ,
  isTileInsideMapShape,
  parseMapDocument,
  serializeMapDocument,
  setElevationTile,
  setRampTile,
} from '../src/core/map-editor';
import { CameraSettingsStore } from '../src/core/services/camera-settings';
import {
  buildWorldCollisionMap,
  canStepBetweenTiles,
  findSafeSpawnPoint,
  findWorldPath,
  getSurfaceElevationAt,
  isTileWalkable,
} from '../src/core/world';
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

describe('Mapa inicial hexagonal 80×80 (El Claro del Árbol-Refugio · #025)', () => {
  it('genera un mapa hexagonal 80×80 con cráter de spawn, Árbol-Refugio, fogata, riscos, rampas, río y puente roto', () => {
    const map = createStarterValleyMap();

    expect(map.shape).toBe('hex');
    expect(map.width).toBe(80);
    expect(map.height).toBe(80);
    expect(map.terrainCells.length).toBe(6400);
    expect(map.elevationCells?.length).toBe(6400);
    expect(map.objects.length).toBeGreaterThan(80);
    expect((map.diagonalTiles ?? []).length).toBeGreaterThan(20);
    expect((map.ramps ?? []).length).toBeGreaterThanOrEqual(1);
    expect(map.spawnPoint).toBeDefined();

    // Los 6 vértices del hexágono quedan estrictamente dentro de [0..80]
    const verts = getHexPolygonVerticesXZ(80, 80);
    expect(verts).toHaveLength(6);
    for (const v of verts) {
      expect(v.x).toBeGreaterThan(0);
      expect(v.x).toBeLessThan(80);
      expect(v.z).toBeGreaterThan(0);
      expect(v.z).toBeLessThan(80);
    }
    expect(isTileInsideMapShape(map, 0, 0)).toBe(false);
    expect(isTileInsideMapShape(map, 40, 40)).toBe(true);

    const placedIds = new Set(map.objects.map((o) => o.assetId));
    expect(placedIds.has('struct-tree-refuge-abandoned')).toBe(true);
    expect(placedIds.has('prop-campfire')).toBe(true);
    expect(placedIds.has('struct-chest-wood-mossy')).toBe(true);
    expect(placedIds.has('bridge-wood-broken')).toBe(true);
    expect(placedIds.has('struct-cabin-ruined')).toBe(true);
    expect(placedIds.has('prop-lantern-post')).toBe(true);
    expect(placedIds.has('farm-sprouts')).toBe(true);
    expect(placedIds.has('dock-fishing')).toBe(true);

    // El spawn ocurre dentro del cráter hundido (nivel -1) y conecta vía rampa con la fogata
    const collision = buildWorldCollisionMap(map);
    const spawn = findSafeSpawnPoint(map, collision);
    expect(getElevationAt(map, Math.floor(spawn.x), Math.floor(spawn.z))).toBe(-1);

    const fire = map.objects.find((o) => o.assetId === 'prop-campfire')!;
    const pathToFire = findWorldPath(map, collision, spawn.x, spawn.z, fire.x + 1.5, fire.y + 0.5);
    expect(pathToFire.ok).toBe(true);

    // El río ancho + puente roto bloquean el cruce hacia la cabaña de la orilla opuesta
    const farCabin = map.objects.find((o) => o.assetId === 'struct-cabin-ruined')!;
    const pathAcrossRiver = findWorldPath(
      map,
      collision,
      spawn.x,
      spawn.z,
      farCabin.x - 1.5,
      farCabin.y + 1.5
    );
    expect(pathAcrossRiver.ok).toBe(false);

    const roundTrip = parseMapDocument(serializeMapDocument(map));
    expect(roundTrip.ok).toBe(true);
    if (roundTrip.ok) {
      expect(roundTrip.map.shape).toBe('hex');
      expect(roundTrip.map.spawnPoint).toEqual(map.spawnPoint);
      expect(roundTrip.map.ramps?.length).toBe(map.ramps?.length);
    }
  });

  it('bloquea pasos directos por riscos y permite subir suavemente por rampas', () => {
    const map = createMapDocument({
      name: 'Test Relieve',
      width: 24,
      height: 24,
      shape: 'rect',
      baseTerrainId: 'terrain-grass-warm',
    });
    // Meseta +1 en x >= 12
    for (let y = 6; y <= 14; y += 1) {
      for (let x = 12; x <= 18; x += 1) {
        setElevationTile(map, x, y, 1);
      }
    }
    // Rampa en (11, 10) subiendo hacia el este ('e')
    setRampTile(map, 11, 10, 'e');

    const collision = buildWorldCollisionMap(map);
    // Risco puro en y = 8 bloquea cruce directo 11 -> 12
    expect(canStepBetweenTiles(collision, 11, 8, 12, 8)).toBe(false);
    // Rampa en y = 10 permite subir 11 -> 12 y bajar 12 -> 11
    expect(canStepBetweenTiles(collision, 11, 10, 12, 10)).toBe(true);
    expect(canStepBetweenTiles(collision, 12, 10, 11, 10)).toBe(true);
    // Interpolación continua de altura sobre la rampa
    expect(getSurfaceElevationAt(collision, 11.5, 10.5)).toBeCloseTo(ELEVATION_STEP_Y * 0.5, 4);
    // A* rodea el risco usando la rampa para llegar arriba
    const pathUp = findWorldPath(map, collision, 9.5, 8.5, 14.5, 8.5);
    expect(pathUp.ok).toBe(true);
  });

  it('conserva estructuras multicapa sobre agua y pasa el resto a sprites 2D con colisión intacta', () => {
    const structures = ASSET_CATALOG.filter((asset) => asset.renderStyle === 'structure');
    const structureIds = structures.map((s) => s.id).sort();
    expect(structureIds).toEqual(['bridge-wood', 'bridge-wood-broken', 'dock-fishing', 'dock-trade']);

    for (const asset of structures) {
      expect(hasStructureModel(asset.id)).toBe(true);
    }

    expect(getAssetById('struct-tree-refuge-abandoned')?.renderStyle).toBe('billboard');
    expect(getAssetById('prop-campfire')?.renderStyle).toBe('billboard');
    expect(getAssetById('struct-cabin-ruined')?.renderStyle).toBe('billboard');
    expect(getAssetById('plant-bush-lush')?.renderStyle).toBe('billboard');

    // El Árbol-Refugio 5×4 bloquea el tronco circular central y deja transitable el claro frontal
    const map = createStarterValleyMap();
    const collision = buildWorldCollisionMap(map);
    const tree = map.objects.find((o) => o.assetId === 'struct-tree-refuge-abandoned');
    expect(tree).toBeDefined();
    if (tree) {
      expect(collision.subTileCircles.length).toBeGreaterThanOrEqual(1);
      expect(isTileWalkable(collision, tree.x + 1, tree.y + 1)).toBe(false);
      expect(isTileWalkable(collision, tree.x + 2, tree.y + 1)).toBe(false);
      expect(isTileWalkable(collision, tree.x + tree.footprint.width - 1, tree.y + tree.footprint.height - 1)).toBe(true);
    }

    expect(isWaterTerrainId('terrain-water-pond')).toBe(true);
    expect(isWaterTerrainId('terrain-water-river')).toBe(true);
    expect(isWaterTerrainId('terrain-grass-warm')).toBe(false);
  });
});
