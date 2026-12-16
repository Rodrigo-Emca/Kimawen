import { describe, expect, it } from 'vitest';
import { formatVersionedMapFilename, normalizeMapVersion } from '../../config/app-version';
import { createInitialDiscoveryState, getPlayableRegions } from '../../core/world-atlas';
import { buildMapExportFilename } from '../../core/map-editor/map-storage';
import { editableWorldToAtlas, PLAYER_WORLD_CANVAS_SCALE } from '../atlas-adapter';
import type { EditableWorldDocument } from '../types';

function createSampleEditableDoc(): EditableWorldDocument {
  return {
    schemaVersion: 'kimawen-editable-world-v1',
    mapVersion: '0.2.2',
    updatedAt: '2026-12-15T23:00:00.000Z',
    world: {
      name: 'Mundo de Kimawen',
      subtitle: 'Mapamundi oficial',
      history: 'Historia del mundo',
      notes: '',
      seed: 'kimawen',
      graphWidth: 1278,
      graphHeight: 910,
      distanceScaleKmPerPx: 4,
      widthKm: 5112,
      heightKm: 3640,
      totalAreaKm2: 18607680,
      landAreaKm2: 5200000,
    },
    coastlines: [],
    biomeStrokes: [],
    stamps: [],
    rivers: [],
    continents: [
      {
        id: 'continent-1',
        name: 'Continente Norte',
        x: 0.5,
        y: 0.5,
        wx: 639,
        wy: 455,
        areaKm2: 4000000,
        history: '',
        resources: [],
        relevantData: '',
        notes: '',
      },
    ],
    regions: [
      {
        id: 'region-14',
        continentId: 'continent-1',
        name: 'Valle Inicial',
        title: 'Valle Inicial',
        color: '#66c2a5',
        x: 0.25,
        y: 0.5,
        wx: 319.5,
        wy: 455,
        areaKm2: 120000,
        capitalSettlementId: 'settlement-42',
        status: 'en_desarrollo',
        releaseOrder: 1,
        history: '',
        resources: ['Madera'],
        relevantData: '',
        notes: '',
        svgPath: '',
      },
    ],
    stateBorderPaths: [],
    settlements: [
      {
        id: 'settlement-42',
        regionId: 'region-14',
        name: 'Pueblo Inicial',
        kind: 'pueblo',
        x: 0.25,
        y: 0.5,
        wx: 319.5,
        wy: 455,
        population: 600,
        areaKm2: 0.6,
        hasPort: false,
        hasWalls: false,
        hasCitadel: false,
        status: 'en_desarrollo',
        history: 'Punto de partida',
        resources: ['Trigo'],
        relevantData: '',
        notes: '',
        planId: 'pueblo-inicial',
      },
      {
        id: 'settlement-99',
        regionId: 'region-14',
        name: 'Aldea Vecina',
        kind: 'aldea',
        x: 0.3,
        y: 0.52,
        wx: 383.4,
        wy: 473.2,
        population: 120,
        areaKm2: 0.2,
        hasPort: false,
        hasWalls: false,
        hasCitadel: false,
        status: 'planificada',
        history: '',
        resources: [],
        relevantData: '',
        notes: '',
        planId: null,
      },
    ],
    routes: [
      {
        id: 'route-1',
        name: 'Camino del Valle',
        routeType: 'road_primary',
        lengthKm: 28,
        fromSettlementId: 'settlement-42',
        toSettlementId: 'settlement-99',
        blocked: false,
        points: [
          [319.5, 455],
          [383.4, 473.2],
        ],
      },
      {
        id: 'route-blocked',
        name: 'Paso Cerrado',
        routeType: 'road_secondary',
        lengthKm: 15,
        fromSettlementId: 'settlement-42',
        toSettlementId: 'settlement-99',
        blocked: true,
        points: [
          [319.5, 455],
          [350, 460],
        ],
      },
    ],
    blockedZones: [],
    events: [],
  };
}

describe('editableWorldToAtlas & map versioning', () => {
  it('convierte EditableWorldDocument preservando escala 6x, regiones jugables y estado inicial de exploración', () => {
    const doc = createSampleEditableDoc();
    const atlas = editableWorldToAtlas(doc);

    expect(atlas.world.imageWidth).toBe(1278 * PLAYER_WORLD_CANVAS_SCALE);
    expect(atlas.world.imageHeight).toBe(910 * PLAYER_WORLD_CANVAS_SCALE);
    expect(getPlayableRegions(atlas).map((r) => r.id)).toEqual(['region-14']);

    const discovery = createInitialDiscoveryState(atlas);
    expect(discovery.currentSettlementId).toBe('settlement-42');
    expect(discovery.discoveredSettlementIds).toEqual(['settlement-42']);
    expect(discovery.unlockedRegionIds).toEqual(['region-14']);
  });

  it('normaliza puntos de rutas al rango 0..1 y respeta rutas bloqueadas como deshabilitadas', () => {
    const doc = createSampleEditableDoc();
    const atlas = editableWorldToAtlas(doc);

    const openRoute = atlas.routes.find((r) => r.id === 'route-1');
    const blockedRoute = atlas.routes.find((r) => r.id === 'route-blocked');

    expect(openRoute?.isEnabled).toBe(true);
    expect(openRoute?.connectedSettlementIds).toEqual(['settlement-42', 'settlement-99']);
    expect(openRoute?.points[0][0]).toBeCloseTo(0.25, 3);
    expect(openRoute?.points[0][1]).toBeCloseTo(0.5, 3);
    expect(blockedRoute?.isEnabled).toBe(false);
  });

  it('normaliza versiones SemVer de mapas y genera nombres de archivo versionados', () => {
    expect(normalizeMapVersion('v0.2.2', '0.2.1')).toBe('0.2.2');
    expect(normalizeMapVersion('invalid', '0.2.1')).toBe('0.2.1');
    expect(formatVersionedMapFilename('Mundo de Kimawen', '0.2.2')).toBe('mundo-de-kimawen-v0.2.2.json');
    expect(buildMapExportFilename('Parcela Inicial del Valle')).toBe('parcela-inicial-del-valle.json');
    expect(buildMapExportFilename('Parcela Inicial del Valle', '0.2.2')).toBe(
      'parcela-inicial-del-valle-v0.2.2.json'
    );
  });
});
