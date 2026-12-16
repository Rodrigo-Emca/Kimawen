import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createAppServer } from '../src/app.js';
import { loadConfig } from '../src/config/index.js';
import { MemoryWorldRepository } from '../src/modules/world/world.repository.js';
import { computeTravelQuote } from '../src/modules/world/world.travel.js';

function createFixtureAtlas() {
  return {
    schemaVersion: 'kimawen-world-atlas-v1',
    updatedAt: '2026-12-08T00:00:00.000Z',
    world: {
      name: 'Mundo de Prueba',
      subtitle: 'Atlas en memoria',
      history: 'Historia inicial',
      notes: '',
      azgaarVersion: '1.161.0',
      seed: '889299812',
      imageWidth: 7668,
      imageHeight: 5460,
      graphWidth: 1278,
      graphHeight: 910,
      distanceScaleKmPerPx: 4,
      widthKm: 5112,
      heightKm: 3640,
      totalAreaKm2: 18607680,
      landAreaKm2: 3917984,
    },
    layers: [{ id: 'biomas', label: 'Biomas', url: './world/layers/mundo-biomas.webp', description: '' }],
    continents: [
      {
        id: 'cont-1',
        name: 'Continente Norte',
        originalName: 'Continente Norte',
        x: 0.3,
        y: 0.3,
        area: 1000,
        areaKm2: 16000,
        history: '',
        resources: ['Madera'],
        relevantData: '',
        notes: '',
      },
    ],
    regions: [
      {
        id: 'region-1',
        continentId: 'cont-1',
        azgaarStateId: 1,
        name: 'Valle Inicial',
        originalName: 'Grigoz',
        title: 'Valle Inicial',
        color: '#7ca37a',
        x: 0.2,
        y: 0.2,
        area: 500,
        areaKm2: 8000,
        capitalSettlementId: 'settlement-1',
        status: 'disponible',
        releaseOrder: 1,
        history: '',
        resources: ['Trigo'],
        relevantData: '',
        notes: '',
      },
      {
        id: 'region-2',
        continentId: 'cont-1',
        azgaarStateId: 2,
        name: 'Tierras Lejanas',
        originalName: 'Braguz',
        title: 'Tierras Lejanas',
        color: '#557799',
        x: 0.7,
        y: 0.7,
        area: 700,
        areaKm2: 11200,
        capitalSettlementId: 'settlement-3',
        status: 'planificada',
        releaseOrder: 2,
        history: '',
        resources: [],
        relevantData: '',
        notes: '',
      },
    ],
    settlements: [
      {
        id: 'settlement-1',
        regionId: 'region-1',
        name: 'Pueblo Inicial',
        originalName: 'Cowgarden',
        kind: 'aldea',
        x: 0.1,
        y: 0.1,
        population: 95,
        areaKm2: 0.13,
        hasPort: true,
        hasWalls: false,
        hasCitadel: false,
        status: 'disponible',
        history: '',
        resources: ['Trigo'],
        relevantData: '',
        notes: '',
        planId: null,
        linkedMapIds: [],
      },
      {
        id: 'settlement-2',
        regionId: 'region-1',
        name: 'Puerto Claro',
        originalName: 'Clearport',
        kind: 'ciudad',
        x: 0.2,
        y: 0.1,
        population: 6000,
        areaKm2: 2.68,
        hasPort: true,
        hasWalls: true,
        hasCitadel: false,
        status: 'disponible',
        history: '',
        resources: ['Pesca'],
        relevantData: '',
        notes: '',
        planId: null,
        linkedMapIds: [],
      },
      {
        id: 'settlement-3',
        regionId: 'region-2',
        name: 'Isla Bruma',
        originalName: 'Mistisle',
        kind: 'capital',
        x: 0.3,
        y: 0.2,
        population: 12000,
        areaKm2: 4.5,
        hasPort: true,
        hasWalls: true,
        hasCitadel: true,
        status: 'planificada',
        history: '',
        resources: ['Hierro'],
        relevantData: '',
        notes: '',
        planId: null,
        linkedMapIds: [],
      },
    ],
    routes: [
      {
        id: 'route-road',
        azgaarRouteId: 1,
        routeType: 'road_primary',
        lengthKm: 511.2,
        fromSettlementId: 'settlement-1',
        toSettlementId: 'settlement-2',
        connectedSettlementIds: ['settlement-1', 'settlement-2'],
        points: [
          [0.1, 0.1, 100],
          [0.2, 0.1, 101],
        ],
        isEnabled: true,
        costMultiplier: 1,
        notes: '',
      },
      {
        id: 'route-sea',
        azgaarRouteId: 2,
        routeType: 'sea_route',
        lengthKm: 627.5,
        fromSettlementId: 'settlement-2',
        toSettlementId: 'settlement-3',
        connectedSettlementIds: ['settlement-2', 'settlement-3'],
        points: [
          [0.2, 0.1, 101],
          [0.3, 0.2, 205],
        ],
        isEnabled: true,
        costMultiplier: 1,
        notes: '',
      },
    ],
    settlementPlans: [],
  };
}

describe('Módulo HTTP del Mundo y Motor de Viajes (100% en memoria)', () => {
  let server;
  let baseUrl;
  let repo;

  before(async () => {
    repo = new MemoryWorldRepository(createFixtureAtlas());
    const config = { ...loadConfig({}, { loadDotEnv: false }), host: '127.0.0.1', port: 0 };
    server = createAppServer({ config, worldRepository: repo });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('GET /api/world?scope=dev devuelve el atlas completo y ?scope=playable filtra a regiones disponibles', async () => {
    const devRes = await fetch(`${baseUrl}/api/world?scope=dev`);
    assert.equal(devRes.status, 200);
    const devData = await devRes.json();
    assert.equal(devData.atlas.regions.length, 2);
    assert.equal(devData.atlas.settlements.length, 3);

    const playableRes = await fetch(`${baseUrl}/api/world?scope=playable`);
    assert.equal(playableRes.status, 200);
    const playableData = await playableRes.json();
    assert.equal(playableData.atlas.regions.length, 1);
    assert.equal(playableData.atlas.regions[0].id, 'region-1');
    assert.equal(playableData.atlas.settlements.length, 2);
  });

  it('GET /api/world/routes filtra por tipo y localidad', async () => {
    const res = await fetch(`${baseUrl}/api/world/routes?type=sea_route&settlementId=settlement-2`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.count, 1);
    assert.equal(data.routes[0].id, 'route-sea');
  });

  it('GET /api/world/travel/quote calcula ruta Dijkstra multi-tramo (tierra + mar) y respeta allowSea=false', async () => {
    const res = await fetch(`${baseUrl}/api/world/travel/quote?from=settlement-1&to=settlement-3`);
    assert.equal(res.status, 200);
    const { quote } = await res.json();
    assert.equal(quote.reachable, true);
    assert.ok(quote.totalDistanceKm > 1000);
    assert.ok(quote.distanceByType.road_primary > 0);
    assert.ok(quote.distanceByType.sea_route > 0);
    assert.deepEqual(quote.visitedSettlementIds, ['settlement-1', 'settlement-2', 'settlement-3']);

    const noSeaRes = await fetch(
      `${baseUrl}/api/world/travel/quote?from=settlement-1&to=settlement-3&allowSea=false`
    );
    const noSeaData = await noSeaRes.json();
    assert.equal(noSeaData.quote.reachable, false);

    // Prueba unitaria directa del motor puro
    const direct = computeTravelQuote(createFixtureAtlas(), 'settlement-1', 'settlement-2');
    assert.equal(direct.reachable, true);
    assert.equal(direct.segments.length, 1);
  });

  it('PATCH /api/world/meta, regions/:id y settlements/:id persisten historia, recursos y datos relevantes sin alterar métricas fijas', async () => {
    const metaRes = await fetch(`${baseUrl}/api/world/meta`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Aethelgard', history: 'Forjado tras la era glacial.' }),
    });
    assert.equal(metaRes.status, 200);
    const metaData = await metaRes.json();
    assert.equal(metaData.world.name, 'Aethelgard');
    assert.equal(metaData.world.widthKm, 5112);

    const setRes = await fetch(`${baseUrl}/api/world/settlements/settlement-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Aldea del Arroyo',
        history: 'Fundada por agricultores locales.',
        resources: ['Trigo', 'Madera', 'Miel'],
        relevantData: 'Contiene la granja inicial.',
      }),
    });
    assert.equal(setRes.status, 200);
    const setData = await setRes.json();
    assert.equal(setData.settlement.name, 'Aldea del Arroyo');
    assert.deepEqual(setData.settlement.resources, ['Trigo', 'Madera', 'Miel']);
    assert.equal(setData.settlement.areaKm2, 0.13);
  });

  it('GET/PUT /api/world/discovery/:playerId guarda y recupera el estado de descubrimiento y marcadores personales (≤25)', async () => {
    const putRes = await fetch(`${baseUrl}/api/world/discovery/player-1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentSettlementId: 'settlement-1',
        unlockedRegionIds: ['region-1'],
        discoveredSettlementIds: ['settlement-1'],
        mentionedSettlementIds: ['settlement-2'],
        customMarkers: [
          {
            id: 'mk-1',
            x: 0.215,
            y: 0.362,
            category: 'treasure',
            title: 'Cofre oculto bajo el puente del norte largo',
          },
        ],
      }),
    });
    assert.equal(putRes.status, 200);

    const getRes = await fetch(`${baseUrl}/api/world/discovery/player-1`);
    assert.equal(getRes.status, 200);
    const { discovery } = await getRes.json();
    assert.deepEqual(discovery.discoveredSettlementIds, ['settlement-1']);
    assert.deepEqual(discovery.mentionedSettlementIds, ['settlement-2']);
    assert.equal(discovery.customMarkers.length, 1);
    assert.equal(discovery.customMarkers[0].category, 'treasure');
    assert.equal(discovery.customMarkers[0].title.length, 25);

    const overflowMarkers = Array.from({ length: 26 }, (_, i) => ({
      id: `mk-${i + 1}`,
      x: 0.2,
      y: 0.3,
      category: 'note',
      title: `Marca ${i + 1}`,
    }));
    const overflowRes = await fetch(`${baseUrl}/api/world/discovery/player-1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentSettlementId: 'settlement-1',
        unlockedRegionIds: ['region-1'],
        discoveredSettlementIds: ['settlement-1'],
        mentionedSettlementIds: [],
        customMarkers: overflowMarkers,
      }),
    });
    assert.equal(overflowRes.status, 400);
  });
});
