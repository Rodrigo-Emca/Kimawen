import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  addPlayerMarker,
  clampCoord01,
  cloneWorldAtlas,
  computeRegionsBounds,
  computeTravelQuote,
  computeWorldProgressStats,
  createCustomContinent,
  createCustomSettlement,
  createInitialDiscoveryState,
  createPlanZone,
  discoverSettlement,
  estimateSettlementAreaKm2,
  filterSettlements,
  findNearestRegionId,
  findSettlementPlan,
  formatAreaKm2,
  getRoutesForSettlement,
  getSettlementVisibility,
  MAX_MARKER_TITLE_LENGTH,
  MAX_PLAYER_MARKERS,
  mentionSettlement,
  normalizeMarkerTitle,
  parseResourcesInput,
  removePlayerMarker,
  sanitizePlayerMarkers,
  updatePlayerMarker,
  validateWorldAtlas,
  WORLD_MAP_MAX_ZOOM,
  type WorldAtlasDocument,
} from '../src/core/world-atlas';

const atlasFilePath = resolve(process.cwd(), 'public', 'world', 'world-atlas.json');

function loadRealAtlas(): WorldAtlasDocument {
  const raw = readFileSync(atlasFilePath, 'utf8');
  return JSON.parse(raw) as WorldAtlasDocument;
}

describe('world-atlas core', () => {
  it('valida correctamente public/world/world-atlas.json con dimensiones reales y 641 rutas', () => {
    const atlas = loadRealAtlas();
    const check = validateWorldAtlas(atlas);
    expect(check.valid).toBe(true);
    expect(check.errors).toEqual([]);
    expect(atlas.layers.length).toBe(13);
    expect(atlas.continents.length).toBe(6);
    expect(atlas.regions.length).toBe(35);
    expect(atlas.settlements.length).toBe(615);
    expect(atlas.routes.length).toBe(641);
    expect(atlas.settlementPlans.length).toBeGreaterThanOrEqual(1);

    // Dimensiones globales exactas a 4 km/px sobre 1278×910
    expect(atlas.world.distanceScaleKmPerPx).toBe(4);
    expect(atlas.world.widthKm).toBe(5112);
    expect(atlas.world.heightKm).toBe(3640);
    expect(atlas.world.totalAreaKm2).toBe(18607680);
    expect(atlas.world.landAreaKm2).toBe(3917984);

    // Superficie exacta de continentes, regiones y asentamientos + integridad referencial
    const sureste = atlas.continents.find((c) => c.id === 'cont-sureste');
    expect(sureste?.areaKm2).toBe(1765888);
    const regionIds = new Set(atlas.regions.map((r) => r.id));
    expect(atlas.regions.every((r) => r.areaKm2 > 0 && r.continentId !== null)).toBe(true);
    expect(atlas.settlements.every((s) => s.areaKm2 > 0 && regionIds.has(s.regionId))).toBe(true);
  });

  it('rechaza documentos con schemaVersion o campos obligatorios inválidos', () => {
    expect(validateWorldAtlas(null).valid).toBe(false);
    const bad = cloneWorldAtlas(loadRealAtlas());
    bad.world.name = '   ';
    expect(validateWorldAtlas(bad).valid).toBe(false);
  });

  it('calcula métricas de progreso, rutas y kilómetros totales', () => {
    const atlas = loadRealAtlas();
    const stats = computeWorldProgressStats(atlas);
    expect(stats.totalRegions).toBe(35);
    expect(stats.regionsByStatus.en_desarrollo).toBeGreaterThanOrEqual(1);
    expect(stats.settlementsWithPlan).toBeGreaterThanOrEqual(1);
    expect(stats.settlementsWithPlayableMap).toBeGreaterThanOrEqual(1);
    expect(stats.totalRoutes).toBe(641);
    expect(stats.routesByType.road_primary).toBe(24);
    expect(stats.routesByType.road_secondary).toBe(410);
    expect(stats.routesByType.sea_route).toBe(207);
    expect(stats.totalRoutesKm).toBeGreaterThan(100000);
  });

  it('calcula distancias reales en km y cotizaciones de viaje Dijkstra entre asentamientos conectados', () => {
    const atlas = loadRealAtlas();
    const roadRoute = atlas.routes.find(
      (r) => r.routeType === 'road_primary' && r.connectedSettlementIds.length >= 2
    );
    expect(roadRoute).toBeDefined();

    const fromId = roadRoute!.connectedSettlementIds[0];
    const toId = roadRoute!.connectedSettlementIds[roadRoute!.connectedSettlementIds.length - 1];
    const quote = computeTravelQuote(atlas, fromId, toId);

    expect(quote.reachable).toBe(true);
    expect(quote.totalDistanceKm).toBeGreaterThan(0);
    expect(quote.estimatedCostGold).toBeGreaterThan(0);
    expect(quote.visitedSettlementIds[0]).toBe(fromId);
    expect(quote.visitedSettlementIds[quote.visitedSettlementIds.length - 1]).toBe(toId);

    const same = computeTravelQuote(atlas, fromId, fromId);
    expect(same.reachable).toBe(true);
    expect(same.totalDistanceKm).toBe(0);

    const routesOfOrigin = getRoutesForSettlement(atlas, fromId);
    expect(routesOfOrigin.length).toBeGreaterThanOrEqual(1);
  });

  it('gestiona descubrimiento estilo Genshin (unknown -> mentioned -> discovered) y límites de región', () => {
    const atlas = loadRealAtlas();
    const initial = createInitialDiscoveryState(atlas);
    expect(initial.currentSettlementId).toBeTruthy();
    expect(initial.unlockedRegionIds.length).toBeGreaterThanOrEqual(1);
    expect(getSettlementVisibility(initial.currentSettlementId!, initial)).toBe('discovered');

    const other = atlas.settlements.find((s) => s.id !== initial.currentSettlementId)!;
    expect(getSettlementVisibility(other.id, initial)).toBe('unknown');

    const afterMention = mentionSettlement(initial, other.id);
    expect(getSettlementVisibility(other.id, afterMention)).toBe('mentioned');

    const afterDiscover = discoverSettlement(afterMention, other.id);
    expect(getSettlementVisibility(other.id, afterDiscover)).toBe('discovered');
    expect(afterDiscover.mentionedSettlementIds.includes(other.id)).toBe(false);

    const bounds = computeRegionsBounds(atlas, initial.unlockedRegionIds);
    expect(bounds.width).toBeGreaterThan(0);
    expect(bounds.height).toBeGreaterThan(0);
  });

  it('filtra asentamientos y calcula superficie urbana determinista y recursos', () => {
    const atlas = loadRealAtlas();
    const withPlan = filterSettlements(atlas, { onlyWithPlan: true });
    expect(withPlan.length).toBe(1);
    expect(withPlan[0].planId).toBe('pueblo-inicial');

    const plan = findSettlementPlan(atlas, withPlan[0].planId);
    expect(plan).not.toBeNull();
    expect(plan?.zones.some((z) => z.category === 'granja')).toBe(true);

    const capitals = filterSettlements(atlas, { kinds: ['capital'] });
    expect(capitals.length).toBe(35);

    const villageArea = estimateSettlementAreaKm2({
      kind: 'aldea',
      population: 95,
      hasPort: false,
      hasWalls: false,
      hasCitadel: false,
    });
    expect(villageArea).toBeGreaterThanOrEqual(0.08);
    expect(formatAreaKm2(villageArea)).toContain('ha');
    expect(parseResourcesInput('Madera, Trigo, Madera,  Hierro ')).toEqual([
      'Madera',
      'Trigo',
      'Hierro',
    ]);
  });

  it('crea continentes, pueblos y zonas de plano con coordenadas acotadas 0..1', () => {
    const atlas = loadRealAtlas();
    const nearest = findNearestRegionId(atlas, 0.2, 0.3);
    const customSettlement = createCustomSettlement(atlas, {
      name: 'Aldea del Arroyo',
      regionId: nearest,
      x: 1.4,
      y: -0.2,
      kind: 'aldea',
    });
    expect(customSettlement.x).toBe(1);
    expect(customSettlement.y).toBe(0);
    expect(customSettlement.regionId).toBe(nearest);
    expect(customSettlement.areaKm2).toBeGreaterThan(0);

    const cont = createCustomContinent({ name: 'Archipiélago Nuevo', x: 0.5, y: 0.5 });
    expect(cont.name).toBe('Archipiélago Nuevo');

    const zone = createPlanZone({ name: 'Herrería', category: 'comercio', x: 0.55, y: 0.48 });
    expect(zone.category).toBe('comercio');
    expect(clampCoord01(Number.NaN)).toBe(0.5);
  });

  it('gestiona marcadores personales del jugador con tope de 25, título ≤ 25 chars y zoom calibrado a 115%', () => {
    expect(WORLD_MAP_MAX_ZOOM).toBe(1.15);
    expect(MAX_PLAYER_MARKERS).toBe(25);
    expect(MAX_MARKER_TITLE_LENGTH).toBe(25);

    const atlas = loadRealAtlas();
    let state = createInitialDiscoveryState(atlas);
    expect(state.customMarkers).toEqual([]);

    // Rechaza título vacío
    const emptyRes = addPlayerMarker(state, {
      x: 0.25,
      y: 0.35,
      category: 'treasure',
      title: '   ',
    });
    expect(emptyRes.ok).toBe(false);

    // Recorta título a 25 caracteres y acota coordenadas 0..1
    const firstRes = addPlayerMarker(state, {
      x: 1.4,
      y: -0.2,
      category: 'creature',
      title: '  Lobo   plateado del bosque del norte antiguo  ',
    });
    expect(firstRes.ok).toBe(true);
    if (firstRes.ok) {
      state = firstRes.state;
      expect(firstRes.marker.x).toBe(1);
      expect(firstRes.marker.y).toBe(0);
      expect(firstRes.marker.title.length).toBe(25);
      expect(firstRes.marker.title).toBe(normalizeMarkerTitle('Lobo plateado del bosque del norte antiguo'));

      // Editar y eliminar
      state = updatePlayerMarker(state, firstRes.marker.id, {
        category: 'dungeon',
        title: 'Cueva del Norte',
      });
      expect(state.customMarkers[0].category).toBe('dungeon');
      expect(state.customMarkers[0].title).toBe('Cueva del Norte');

      state = removePlayerMarker(state, firstRes.marker.id);
      expect(state.customMarkers).toHaveLength(0);
    }

    // Límite estricto de 25 marcadores
    for (let i = 1; i <= 25; i++) {
      const added = addPlayerMarker(state, {
        x: 0.1 + i * 0.01,
        y: 0.2,
        category: 'resource',
        title: `Hierba ${i}`,
      });
      expect(added.ok).toBe(true);
      if (added.ok) state = added.state;
    }
    expect(state.customMarkers).toHaveLength(25);

    const overLimit = addPlayerMarker(state, {
      x: 0.5,
      y: 0.5,
      category: 'note',
      title: 'Marcador 26',
    });
    expect(overLimit).toEqual({ ok: false, reason: 'limit' });

    // Sanitización de payload corrupto o con más de 25 elementos
    const sanitized = sanitizePlayerMarkers([
      ...state.customMarkers,
      { id: 'extra', x: 0.5, y: 0.5, category: 'invalid', title: 'Sobrante' },
    ]);
    expect(sanitized).toHaveLength(25);
  });
});
