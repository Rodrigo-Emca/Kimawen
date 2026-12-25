import { describe, expect, it } from 'vitest';
import { getAssetById } from '../src/assets/library/catalog';
import {
  BORDER_TREE_IDS,
  BORDER_UNDERGROWTH_IDS,
} from '../src/scenes/world/world-horizon-layer';
import {
  createMapDocument,
  isTileInsideMapShape,
  paintTerrainTile,
  paintTerrainTriangle,
  placeObject,
  serializeMapDocument,
  type MapDocument,
  type ObjectRotation,
} from '../src/core/map-editor';
import {
  CameraSettingsStore,
  clampCameraSpeed,
  DEFAULT_CAMERA_SETTINGS,
  MAX_CAMERA_SPEED,
  MIN_CAMERA_SPEED,
} from '../src/core/services/camera-settings';
import {
  DEFAULT_WORLD_UI_SETTINGS,
  WorldUiSettingsStore,
} from '../src/core/services/world-ui-settings';
import {
  IDLE_EMOTE_DURATION_SEC,
  IDLE_EMOTE_MAX_DELAY_SEC,
  IDLE_EMOTE_MIN_DELAY_SEC,
  buildObjectInteractionMenu,
  buildWorldCollisionMap,
  createInitialIdleEmoteState,
  createInitialJumpState,
  createInitialPlayerState,
  findApproachTileForObject,
  findSafeSpawnPoint,
  findWorldPath,
  getSurfaceElevationAt,
  getValleyBoundaryMessage,
  isInteractiveWorldAsset,
  isOutsidePlayableValley,
  isPushingAgainstValleyBoundary,
  isTileWalkable,
  loadWorldMap,
  PLAYER_COLLISION_RADIUS,
  VALLEY_BOUNDARY_MESSAGES,
  resetIdleEmoteState,
  stepIdleEmoteState,
  stepPlayerJump,
  triggerPlayerJump,
  resolveCircleMovement,
  sortPublishedMaps,
  stepPlayerState,
  type PublishedMapEntry,
} from '../src/core/world';

function makeTestMap(name: string, width = 20, height = 20): MapDocument {
  return createMapDocument({
    name,
    width,
    height,
    baseTerrainId: 'terrain-grass-warm',
  });
}

function addProp(
  map: MapDocument,
  assetId: string,
  x: number,
  y: number,
  rotation: ObjectRotation = 0
): void {
  const asset = getAssetById(assetId);
  if (!asset) throw new Error(`Asset desconocido en test: ${assetId}`);
  placeObject(map, { assetId, x, y, rotation, footprint: asset.footprint });
}

function createMockFetch(routes: Record<string, { status: number; body: string }>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    const match = routes[url];
    if (!match) {
      return new Response('Not Found', { status: 404 });
    }
    return new Response(match.body, {
      status: match.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
}

describe('MapLoader (T-013)', () => {
  it('prioriza mapas poblados sobre mapas vacíos al ordenar el catálogo', () => {
    const entries: PublishedMapEntry[] = [
      {
        id: 'empty-new',
        name: 'Arena Vacía',
        width: 50,
        height: 50,
        objectCount: 0,
        createdAt: '2026-12-06T02:14:00.000Z',
        updatedAt: '2026-12-06T02:15:00.000Z',
        filename: 'arena.json',
      },
      {
        id: 'valley-rich',
        name: 'Valle Inicial',
        width: 80,
        height: 80,
        objectCount: 420,
        createdAt: '2026-12-06T01:00:00.000Z',
        updatedAt: '2026-12-06T02:00:00.000Z',
        filename: 'valle.json',
      },
    ];

    const sorted = sortPublishedMaps(entries);
    expect(sorted[0].filename).toBe('valle.json');
    expect(sorted[1].filename).toBe('arena.json');
  });

  it('carga y valida un mapa real publicado desde ./maps/index.json', async () => {
    const customMap = makeTestMap('Aldea del Arroyo', 20, 20);
    addProp(customMap, 'struct-cabin-ruined', 6, 6);

    const indexJson = JSON.stringify({
      formatVersion: 'kimawen-maps-index-v1',
      updatedAt: customMap.updatedAt,
      maps: [
        {
          id: customMap.id,
          name: customMap.name,
          width: customMap.width,
          height: customMap.height,
          objectCount: customMap.objects.length,
          createdAt: customMap.createdAt,
          updatedAt: customMap.updatedAt,
          filename: 'aldea-del-arroyo.json',
        },
      ],
    });

    const mockFetch = createMockFetch({
      './maps/index.json': { status: 200, body: indexJson },
      './maps/aldea-del-arroyo.json': { status: 200, body: serializeMapDocument(customMap) },
    });

    const result = await loadWorldMap({ fetchImpl: mockFetch });
    expect(result.source).toBe('disk');
    expect(result.filename).toBe('aldea-del-arroyo.json');
    expect(result.map.name).toBe('Aldea del Arroyo');
    expect(result.map.objects).toHaveLength(1);
    expect(result.warning).toBeUndefined();
  });

  it('recurre al valle inicial integrado si el archivo está corrupto o no existe', async () => {
    const mockFetch = createMockFetch({
      './maps/index.json': {
        status: 200,
        body: JSON.stringify({
          formatVersion: 'kimawen-maps-index-v1',
          updatedAt: '2026-12-06T00:00:00.000Z',
          maps: [
            {
              id: 'broken',
              name: 'Mapa Roto',
              width: 10,
              height: 10,
              objectCount: 5,
              createdAt: '2026-12-06T00:00:00.000Z',
              updatedAt: '2026-12-06T00:00:00.000Z',
              filename: 'roto.json',
            },
          ],
        }),
      },
      './maps/roto.json': { status: 200, body: '{ json invalido' },
    });

    const result = await loadWorldMap({ fetchImpl: mockFetch });
    expect(result.source).toBe('fallback');
    expect(result.map.width).toBeGreaterThan(0);
    expect(result.warning).toContain('roto.json');
  });
});

describe('Colisiones y transitabilidad del mundo (T-004)', () => {
  it('bloquea agua y objetos sólidos, pero permite cruzar puentes y muelles sobre agua', () => {
    const map = makeTestMap('Test Colisiones', 16, 16);
    // Río vertical en x=6..7
    for (let y = 0; y < 16; y += 1) {
      paintTerrainTile(map, 6, y, 'terrain-water-river');
      paintTerrainTile(map, 7, y, 'terrain-water-river');
    }
    // Puente 2x1 cruzando el río en (6, 8)
    addProp(map, 'bridge-wood', 6, 8, 0);
    // Cerca sólida en (3, 8) y huerta transitable en (4, 8)
    addProp(map, 'struct-fence-wood', 3, 8);
    addProp(map, 'terrain-soil-tilled', 4, 8);
    addProp(map, 'farm-sprouts', 4, 8);

    const collision = buildWorldCollisionMap(map);

    expect(isTileWalkable(collision, 6, 4)).toBe(false); // agua bloquea
    expect(isTileWalkable(collision, 6, 8)).toBe(true); // puente habilita sobre agua
    expect(isTileWalkable(collision, 7, 8)).toBe(true);
    expect(getSurfaceElevationAt(collision, 6.5, 8.5)).toBeGreaterThan(0.15);
    expect(getSurfaceElevationAt(collision, 4.5, 8.5)).toBe(0);
    expect(isTileWalkable(collision, 3, 8)).toBe(false); // cerca bloquea
    expect(isTileWalkable(collision, 4, 8)).toBe(true); // tierra arada + brotes son transitables
  });

  it('impide atravesar una pared de cercas, permitiendo deslizarse por el borde', () => {
    const map = makeTestMap('Test Deslizamiento', 16, 16);
    addProp(map, 'struct-fence-wood', 6, 5);
    addProp(map, 'struct-fence-wood', 6, 6);
    addProp(map, 'struct-fence-wood', 6, 7);

    const collision = buildWorldCollisionMap(map);
    // Intenta atravesar el muro de cercas en x=6..7 moviéndose en diagonal hacia +X y +Z
    const resolved = resolveCircleMovement(
      collision,
      5.5,
      6.0,
      8.0,
      6.8,
      PLAYER_COLLISION_RADIUS
    );

    // No debe haber atravesado x=6 hacia la derecha mientras choca contra la pared de cercas
    expect(resolved.x).toBeLessThanOrEqual(6 - PLAYER_COLLISION_RADIUS + 0.01);
    // Pero sí deslizó suavemente a lo largo del eje Z
    expect(resolved.z).toBeGreaterThan(6.4);
  });

  it('respeta la mitad de agua en tiles diagonales de costa', () => {
    const map = makeTestMap('Test Costa Diagonal', 16, 16);
    // Mitad SE es agua en (5, 5), mitad NW sigue siendo pasto
    paintTerrainTriangle(map, 5, 5, 'se', 'terrain-water-pond');
    const collision = buildWorldCollisionMap(map);

    // Entrando desde (5.15, 5.15) hacia la esquina de agua (5.85, 5.85) debe frenar antes de entrar al agua
    const resolved = resolveCircleMovement(
      collision,
      5.15,
      5.15,
      5.85,
      5.85,
      PLAYER_COLLISION_RADIUS
    );
    expect(resolved.x + resolved.z).toBeLessThan(11.35);
  });

  it('bloquea el tronco central de un árbol 2x2 y permite rodearlo por el borde exterior', () => {
    const map = makeTestMap('Test Árbol', 16, 16);
    addProp(map, 'tree-pine-deep', 4, 4); // centro en (5, 5)
    const collision = buildWorldCollisionMap(map);

    // El centro del tronco (5, 5) rechaza el paso
    const blocked = resolveCircleMovement(collision, 3.8, 5.0, 5.0, 5.0, PLAYER_COLLISION_RADIUS);
    expect(blocked.x).toBeLessThan(4.6);

    // Borde exterior de la copa (4.15, 4.15) sigue siendo caminable
    const rim = resolveCircleMovement(collision, 3.5, 4.1, 4.15, 4.15, PLAYER_COLLISION_RADIUS);
    expect(rim.x).toBeCloseTo(4.15, 1);
  });
});

describe('Controlador del personaje (T-004)', () => {
  it('aparece frente a la cabaña en un tile seguro y camina relativo a la cámara', () => {
    const map = makeTestMap('Test Personaje', 24, 24);
    addProp(map, 'struct-cabin-ruined', 10, 10); // ocupa x:10..13, y:10..12

    const collision = buildWorldCollisionMap(map);
    const spawn = findSafeSpawnPoint(map, collision);

    expect(isTileWalkable(collision, Math.floor(spawn.x), Math.floor(spawn.z))).toBe(true);
    // Frente a la cabaña (y >= 13)
    expect(spawn.z).toBeGreaterThanOrEqual(13);

    const initial = createInitialPlayerState(map, collision);
    const moved = stepPlayerState(
      initial,
      { forward: 1, right: 0, sprint: true },
      Math.PI / 4,
      0.1,
      collision
    );

    expect(moved.isMoving).toBe(true);
    expect(moved.isSprinting).toBe(true);
    expect(moved.walkCycle).toBeGreaterThan(0);
    // A yaw = 45°, avanzar (W) reduce X y Z por igual
    expect(moved.x).toBeLessThan(initial.x);
    expect(moved.z).toBeLessThan(initial.z);
  });
});

describe('Preferencias de velocidad de cámara y zoom (CameraSettingsStore)', () => {
  it('limita valores al rango válido y persiste cambios en StorageLike', () => {
    const memory = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memory.set(k, v);
      },
    };

    expect(clampCameraSpeed(0.05)).toBe(MIN_CAMERA_SPEED);
    expect(clampCameraSpeed(5.0)).toBe(MAX_CAMERA_SPEED);

    const store = new CameraSettingsStore(mockStorage);
    expect(store.getSettings()).toEqual(DEFAULT_CAMERA_SETTINGS);

    store.update({ rotationSpeed: 0.6, panSpeed: 1.4, zoomSpeed: 0.8 });

    const reloaded = new CameraSettingsStore(mockStorage);
    expect(reloaded.getSettings()).toEqual({
      rotationSpeed: 0.6,
      panSpeed: 1.4,
      zoomSpeed: 0.8,
    });

    reloaded.resetDefaults();
    expect(reloaded.getSettings()).toEqual(DEFAULT_CAMERA_SETTINGS);
  });
});

describe('Pathfinding A*, diagnóstico de obstáculos e interacciones estilo Los Sims', () => {
  it('encuentra ruta óptima rodeando obstáculos y cruzando un puente sobre el río', () => {
    const map = makeTestMap('Test A* Puente', 16, 16);
    // Río vertical completo en x=7..8
    for (let y = 0; y < 16; y += 1) {
      paintTerrainTile(map, 7, y, 'terrain-water-river');
      paintTerrainTile(map, 8, y, 'terrain-water-river');
    }
    // Puente único en y=11 cruzando x=7..8
    addProp(map, 'bridge-wood', 7, 11, 0);

    const collision = buildWorldCollisionMap(map);
    const result = findWorldPath(map, collision, 3.5, 4.5, 12.5, 4.5);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.waypoints.length).toBeGreaterThan(1);
      const last = result.waypoints[result.waypoints.length - 1];
      expect(last.x).toBeCloseTo(12.5, 2);
      expect(last.z).toBeCloseTo(4.5, 2);
      // Debe pasar por la altura del puente (y ≈ 11.5)
      expect(result.waypoints.some((wp) => Math.floor(wp.z) === 11)).toBe(true);
    }
  });

  it('informa "Obstáculo: Río" cuando se intenta cruzar un río sin puente', () => {
    const map = makeTestMap('Test Río Bloqueado', 16, 16);
    for (let y = 0; y < 16; y += 1) {
      paintTerrainTile(map, 7, y, 'terrain-water-river');
      paintTerrainTile(map, 8, y, 'terrain-water-river');
    }

    const collision = buildWorldCollisionMap(map);
    const result = findWorldPath(map, collision, 3.5, 6.5, 12.5, 6.5);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.obstacleLabel).toBe('Río');
      expect(result.message).toBe('No es posible llegar ahí por ahora (Obstáculo: Río)');
    }
  });

  it('informa "Obstáculo: Cerca" cuando el destino está encerrado por cercas sin salida', () => {
    const map = makeTestMap('Test Corral Cerrado', 16, 16);
    // Anillo de cercas alrededor de (10, 10)
    for (let y = 9; y <= 11; y += 1) {
      for (let x = 9; x <= 11; x += 1) {
        if (x === 10 && y === 10) continue;
        addProp(map, 'struct-fence-wood', x, y);
      }
    }

    const collision = buildWorldCollisionMap(map);
    const result = findWorldPath(map, collision, 3.5, 10.5, 10.5, 10.5);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.obstacleLabel).toBe('Cerca');
      expect(result.message).toContain('Obstáculo: Cerca');
    }
  });

  it('genera menú contextual estilo Los Sims (Ir aquí + Talar) y calcula aproximación accesible', () => {
    const map = makeTestMap('Test Interacción Árbol', 16, 16);
    addProp(map, 'tree-pine-deep', 8, 8);
    const treeObj = map.objects[0];
    const treeAsset = getAssetById(treeObj.assetId)!;
    const bridgeAsset = getAssetById('bridge-wood')!;

    expect(isInteractiveWorldAsset(treeAsset)).toBe(true);
    expect(isInteractiveWorldAsset(bridgeAsset)).toBe(false);

    const menu = buildObjectInteractionMenu(treeAsset, treeObj);
    expect(menu.actions.some((a) => a.label === 'Ir aquí' && a.kind === 'walk-here')).toBe(true);
    expect(menu.actions.some((a) => a.label === 'Talar')).toBe(true);

    const collision = buildWorldCollisionMap(map);
    const approach = findApproachTileForObject(map, collision, treeObj, 3.5, 8.5);
    expect(approach).not.toBeNull();
    if (approach) {
      expect(isTileWalkable(collision, Math.floor(approach.x), Math.floor(approach.z))).toBe(true);
    }
  });
});

describe('Salto corto cosmético con Space (T-025)', () => {
  it('completa un arco vertical corto sin doble salto en el aire y dispara justLanded al tocar suelo', () => {
    let jump = createInitialJumpState();
    expect(jump.isJumping).toBe(false);
    expect(jump.height).toBe(0);

    jump = triggerPlayerJump(jump);
    expect(jump.isJumping).toBe(true);
    expect(jump.justJumped).toBe(true);

    // No debe permitir doble salto estando ya en el aire
    const midairRetry = triggerPlayerJump(jump);
    expect(midairRetry.justJumped).toBe(false);

    let maxHeight = 0;
    let landedCount = 0;
    for (let i = 0; i < 40; i += 1) {
      jump = stepPlayerJump(jump, 0.02);
      if (jump.height > maxHeight) maxHeight = jump.height;
      if (jump.justLanded) landedCount += 1;
    }

    expect(maxHeight).toBeGreaterThan(0.35);
    expect(maxHeight).toBeLessThan(0.7);
    expect(landedCount).toBe(1);
    expect(jump.isJumping).toBe(false);
    expect(jump.height).toBe(0);
    expect(jump.landingSquash).toBe(0);
  });

  it('respeta el enfriamiento tras aterrizar y permite saltar de nuevo al finalizar', () => {
    let jump = triggerPlayerJump(createInitialJumpState());
    while (jump.isJumping) {
      jump = stepPlayerJump(jump, 0.02);
    }
    expect(jump.justLanded).toBe(true);
    expect(jump.cooldownSec).toBeGreaterThan(0);

    // Durante el cooldown inmediato no vuelve a despegar
    const blocked = triggerPlayerJump(jump);
    expect(blocked.isJumping).toBe(false);

    // Tras superar el cooldown vuelve a saltar limpiamente
    jump = stepPlayerJump(jump, 0.1);
    const secondJump = triggerPlayerJump(jump);
    expect(secondJump.isJumping).toBe(true);
    expect(secondJump.justJumped).toBe(true);
  });
});

describe('Animaciones de inactividad a los 15-20 s (T-024) y etiqueta de nombre (T-028)', () => {
  it('activa un emote tras 15-20 s quieto, alterna sin repetir inmediatamente y cancela al moverse', () => {
    const fixedRng = () => 0.4; // delay = 17s
    let idle = createInitialIdleEmoteState(fixedRng);
    expect(idle.activeEmote).toBe('none');
    expect(idle.nextTriggerSec).toBeGreaterThanOrEqual(IDLE_EMOTE_MIN_DELAY_SEC);
    expect(idle.nextTriggerSec).toBeLessThanOrEqual(IDLE_EMOTE_MAX_DELAY_SEC);

    // 14 segundos quieto -> todavía en reposo normal
    for (let i = 0; i < 70; i += 1) {
      idle = stepIdleEmoteState(idle, 0.2, false, fixedRng);
    }
    expect(idle.activeEmote).toBe('none');

    // 4 segundos más (total 18s > 17s) -> activa un emote
    for (let i = 0; i < 20; i += 1) {
      idle = stepIdleEmoteState(idle, 0.2, false, fixedRng);
    }
    const firstEmote = idle.activeEmote;
    expect(['sleep', 'whistle', 'play']).toContain(firstEmote);

    // Al moverse o hacer clic se cancela instantáneamente
    idle = stepIdleEmoteState(idle, 0.1, true, fixedRng);
    expect(idle.activeEmote).toBe('none');
    expect(idle.inactivitySec).toBe(0);

    // Si vuelve a quedarse quieto, elige un emote distinto al anterior
    idle = resetIdleEmoteState(idle, () => 0); // 15s exactos
    for (let i = 0; i < 80; i += 1) {
      idle = stepIdleEmoteState(idle, 0.2, false, () => 0);
    }
    expect(idle.activeEmote).not.toBe('none');
    expect(idle.activeEmote).not.toBe(firstEmote);

    // Al agotar la duración del emote regresa a reposo breve antes del siguiente
    const stepsToEnd = Math.ceil(IDLE_EMOTE_DURATION_SEC / 0.2) + 2;
    for (let i = 0; i < stepsToEnd; i += 1) {
      idle = stepIdleEmoteState(idle, 0.2, false, () => 0.5);
    }
    expect(idle.activeEmote).toBe('none');
  });

  it('persiste la preferencia de mostrar/ocultar nombre sobre el personaje', () => {
    const memory = new Map<string, string>();
    const storage = {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memory.set(k, v);
      },
    };

    const store = new WorldUiSettingsStore(storage);
    expect(store.getSettings()).toEqual(DEFAULT_WORLD_UI_SETTINGS);

    store.setShowPlayerNameplate(false);
    expect(store.getSettings().showPlayerNameplate).toBe(false);

    const reloaded = new WorldUiSettingsStore(storage);
    expect(reloaded.getSettings().showPlayerNameplate).toBe(false);
  });
});

describe('Colisión circular del Gran Árbol-Refugio (#026)', () => {
  it('bloquea el tronco y raíces laterales y deja transitable el claro frontal entre las raíces y la fogata', () => {
    const map = makeTestMap('Test Árbol-Refugio', 24, 24);
    addProp(map, 'struct-tree-refuge-abandoned', 8, 8, 0);
    addProp(map, 'prop-campfire', 12, 12, 0);

    const collision = buildWorldCollisionMap(map);
    expect(collision.subTileCircles.length).toBe(3);

    // Núcleo del tronco y raíces laterales izquierda/derecha bloqueados
    expect(isTileWalkable(collision, 9, 9)).toBe(false);
    expect(isTileWalkable(collision, 10, 9)).toBe(false);
    expect(isTileWalkable(collision, 8, 10)).toBe(false);
    expect(isTileWalkable(collision, 11, 8)).toBe(false);

    // Claro frontal dentro del antiguo rectángulo 5×4 (8..12, 8..11) ahora es caminable
    expect(isTileWalkable(collision, 12, 11)).toBe(true);
    expect(isTileWalkable(collision, 11, 11)).toBe(true);
    expect(isTileWalkable(collision, 10, 11)).toBe(true);
    expect(isTileWalkable(collision, 11, 10)).toBe(true);

    // A* encuentra ruta desde la derecha de la fogata hacia el claro frente a la entrada del árbol
    const path = findWorldPath(map, collision, 14.5, 12.5, 10.5, 11.5);
    expect(path.ok).toBe(true);

    // Movimiento manual circular desliza suavemente sin atravesar el tronco ni las raíces
    const moved = resolveCircleMovement(collision, 12.5, 11.5, 9.9, 9.4, 0.32);
    for (const circle of collision.subTileCircles) {
      const distToRoot = Math.hypot(moved.x - circle.cx, moved.z - circle.cz);
      expect(distToRoot).toBeGreaterThanOrEqual(circle.radius + 0.32 - 1e-3);
    }
  });

  it('protege el anillo exterior de 1 tile en mapas hexagonales grandes (#027)', () => {
    const hexMap = createMapDocument({
      name: 'Hex Borde',
      width: 24,
      height: 24,
      baseTerrainId: 'terrain-grass-warm',
      shape: 'hex',
    });
    const collision = buildWorldCollisionMap(hexMap);
    // El centro es caminable
    expect(isTileWalkable(collision, 12, 12)).toBe(true);
    // Buscar un tile exactamente sobre el perímetro interior del hexágono (con vecino fuera)
    let foundRim = false;
    for (let y = 1; y < hexMap.height - 1 && !foundRim; y += 1) {
      for (let x = 1; x < hexMap.width - 1 && !foundRim; x += 1) {
        if (
          isTileInsideMapShape(hexMap, x, y) &&
          !isTileInsideMapShape(hexMap, x - 1, y)
        ) {
          expect(isTileWalkable(collision, x, y)).toBe(false);
          foundRim = true;
        }
      }
    }
    expect(foundRim).toBe(true);
  });

  it('muestra aviso cálido de límite del valle al intentar cruzar por clic o empuje manual (#028)', () => {
    const hexMap = createMapDocument({
      name: 'Hex Limite',
      width: 24,
      height: 24,
      baseTerrainId: 'terrain-grass-warm',
      shape: 'hex',
    });
    const collision = buildWorldCollisionMap(hexMap);

    // Clic fuera del hexágono devuelve mensaje narrativo sin tecnicismos
    const blocked = findWorldPath(hexMap, collision, 12.5, 12.5, 0.5, 0.5);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.obstacleLabel).toBe('Límite del valle');
      expect(blocked.message).toContain('No podemos ir más allá');
    }

    // Encontrar un tile caminable adyacente al límite oeste del hexágono
    let edgeX = -1;
    let edgeY = -1;
    for (let y = 4; y < hexMap.height - 4 && edgeX === -1; y += 1) {
      for (let x = 2; x < hexMap.width - 2 && edgeX === -1; x += 1) {
        if (isTileWalkable(collision, x, y) && isOutsidePlayableValley(hexMap, x - 1, y)) {
          edgeX = x;
          edgeY = y;
        }
      }
    }
    expect(edgeX).toBeGreaterThan(0);

    // Empujando hacia afuera (-X) sin avanzar -> dispara aviso de límite
    const pushed = isPushingAgainstValleyBoundary(
      hexMap,
      edgeX + 0.35,
      edgeY + 0.5,
      -1,
      0,
      edgeX + 0.33,
      edgeY + 0.5,
      0.15
    );
    expect(pushed).toBe(true);

    // Caminando hacia adentro (+X) con avance normal -> no dispara aviso
    const walkingInward = isPushingAgainstValleyBoundary(
      hexMap,
      edgeX + 0.35,
      edgeY + 0.5,
      1,
      0,
      edgeX + 0.5,
      edgeY + 0.5,
      0.15
    );
    expect(walkingInward).toBe(false);

    expect(VALLEY_BOUNDARY_MESSAGES.length).toBeGreaterThanOrEqual(3);
    expect(getValleyBoundaryMessage(0)).toBe(VALLEY_BOUNDARY_MESSAGES[0]);
    expect(getValleyBoundaryMessage(VALLEY_BOUNDARY_MESSAGES.length)).toBe(
      VALLEY_BOUNDARY_MESSAGES[0]
    );

    // Todos los sprites del bosque perimetral deben existir en el catálogo con textura válida
    for (const id of [...BORDER_TREE_IDS, ...BORDER_UNDERGROWTH_IDS]) {
      const asset = getAssetById(id);
      expect(asset, `Asset de horizonte inexistente: ${id}`).toBeDefined();
      expect(asset?.spriteUrl).toBeTruthy();
    }
  });
});
