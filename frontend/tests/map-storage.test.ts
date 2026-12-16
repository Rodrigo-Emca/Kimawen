import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createDevMapsPlugin } from '../scripts/vite-dev-maps-plugin.mjs';
import {
  buildMapExportFilename,
  createMapDocument,
  createStarterValleyMap,
  findObjectAt,
  getDiagonalTileAt,
  getTerrainAt,
  MapStorageService,
  paintTerrainTriangle,
  placeObject,
  serializeMapDocument,
} from '../src/core/map-editor';
import type { StorageLike } from '../src/core/types';

function createMemoryStorage(): StorageLike & { dump(): Map<string, string> } {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    dump: () => store,
  };
}

describe('MapStorageService (Fase 5 · T-012)', () => {
  it('genera nombres de archivo .json limpios sin tildes ni caracteres especiales', () => {
    expect(buildMapExportFilename('Parcela Inicial del Valle')).toBe(
      'parcela-inicial-del-valle.json'
    );
    expect(buildMapExportFilename('  Bosque Norte — Estación #2!  ')).toBe(
      'bosque-norte-estacion-2.json'
    );
    expect(buildMapExportFilename('   ')).toBe('mapa-kimawen.json');
  });

  it('guarda y gestiona múltiples mapas por nombre, recuerda el último activo y conserva todo intacto', () => {
    const storage = new MapStorageService(createMemoryStorage());

    const mapA = createMapDocument({
      id: 'map-plaza',
      name: 'Plaza del Pueblo',
      width: 32,
      height: 32,
      baseTerrainId: 'terrain-grass-warm',
    });
    paintTerrainTriangle(mapA, 5, 5, 'nw', 'terrain-water-pond');
    placeObject(mapA, {
      assetId: 'terrain-soil-tilled',
      x: 10,
      y: 10,
      footprint: { width: 1, height: 1 },
      rotation: 0,
    });
    placeObject(mapA, {
      assetId: 'farm-sprouts',
      x: 10,
      y: 10,
      footprint: { width: 1, height: 1 },
      rotation: 0,
    });
    placeObject(mapA, {
      assetId: 'struct-fence-wood',
      x: 12,
      y: 12,
      footprint: { width: 1, height: 1 },
      rotation: 45,
    });

    const mapB = createStarterValleyMap(80, 80);
    mapB.id = 'map-valle';
    mapB.name = 'Valle Inicial 80x80';

    const saveA = storage.saveMap(mapA, '2026-12-05T10:00:00.000Z');
    const saveB = storage.saveMap(mapB, '2026-12-05T12:00:00.000Z');
    expect(saveA.ok).toBe(true);
    expect(saveB.ok).toBe(true);

    // Listado ordenado del más reciente al más antiguo
    const list = storage.listMaps();
    expect(list.map((m) => m.name)).toEqual(['Valle Inicial 80x80', 'Plaza del Pueblo']);
    expect(storage.loadLastActiveMap()?.id).toBe('map-valle');

    // Reabrir Plaza del Pueblo conserva triángulos, Tierra Arada + brotes y rotación 45°
    const reloadedA = storage.loadMap('map-plaza');
    expect(reloadedA).not.toBeNull();
    expect(getDiagonalTileAt(reloadedA!, 5, 5)?.corner).toBe('nw');
    expect(findObjectAt(reloadedA!, 10, 10)?.assetId).toBe('farm-sprouts');
    expect(findObjectAt(reloadedA!, 12, 12)?.rotation).toBe(45);
    expect(reloadedA!.objects).toHaveLength(3);
  });

  it('permite renombrar, duplicar como copia independiente y eliminar mapas guardados', () => {
    const storage = new MapStorageService(createMemoryStorage());

    const base = createMapDocument({
      id: 'map-bosque',
      name: 'Bosque Norte',
      width: 24,
      height: 24,
      baseTerrainId: 'terrain-grass-warm',
    });
    expect(storage.saveMap(base, '2026-12-05T10:00:00.000Z').ok).toBe(true);

    const renamed = storage.renameMap('map-bosque', 'Bosque Profundo', '2026-12-05T10:05:00.000Z');
    expect(renamed?.name).toBe('Bosque Profundo');
    expect(storage.loadMap('map-bosque')?.name).toBe('Bosque Profundo');

    const duplicated = storage.duplicateMap('map-bosque', '2026-12-05T10:10:00.000Z');
    expect(duplicated).not.toBeNull();
    expect(duplicated!.map.id).not.toBe('map-bosque');
    expect(duplicated!.summary.name).toBe('Bosque Profundo (copia)');
    expect(storage.listMaps()).toHaveLength(2);

    expect(storage.deleteMap(duplicated!.map.id)).toBe(true);
    expect(storage.listMaps()).toHaveLength(1);
    expect(storage.getLastActiveMapId()).toBe('map-bosque');
  });

  it('importa y exporta .json válidos (80x80) y rechaza archivos corruptos sin alterar mapas existentes', () => {
    const storage = new MapStorageService(createMemoryStorage());

    const demo = createStarterValleyMap(80, 80);
    const exportedJson = serializeMapDocument(demo);

    const imported = storage.importMapJson(exportedJson, '2026-12-05T15:00:00.000Z');
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.map.width).toBe(80);
      expect(imported.map.height).toBe(80);
      expect(imported.map.objects.length).toBe(demo.objects.length);
      expect(getTerrainAt(imported.map, 0, 0)).toBe('terrain-grass-warm');
    }

    // Importar JSON corrupto falla de forma segura
    const badJson = storage.importMapJson('{ no es json }');
    expect(badJson.ok).toBe(false);
    const badVersion = storage.importMapJson(JSON.stringify({ formatVersion: 'legacy-v0' }));
    expect(badVersion.ok).toBe(false);
    expect(storage.listMaps()).toHaveLength(1);
  });

  it('el plugin solo-dev de Vite guarda, renombra y elimina archivos .json reales en public/maps/ con index.json', async () => {
    const tempMapsDir = mkdtempSync(join(tmpdir(), 'kimawen-dev-maps-'));
    try {
      const plugin = createDevMapsPlugin(tempMapsDir);
      let middleware: ((req: unknown, res: unknown, next: () => void) => Promise<void>) | null =
        null;
      plugin.configureServer({
        middlewares: {
          use: (fn: (req: unknown, res: unknown, next: () => void) => Promise<void>) => {
            middleware = fn;
          },
        },
      });
      expect(middleware).not.toBeNull();

      const invoke = async (method: string, url: string, body?: unknown) => {
        const req = Readable.from(body !== undefined ? [JSON.stringify(body)] : []) as Readable & {
          method: string;
          url: string;
        };
        req.method = method;
        req.url = url;

        let statusCode = 200;
        let payload = '';
        const res = {
          set statusCode(code: number) {
            statusCode = code;
          },
          get statusCode() {
            return statusCode;
          },
          setHeader: () => {},
          end: (chunk = '') => {
            payload = String(chunk);
          },
        };

        await middleware!(req, res, () => {});
        return { statusCode, json: JSON.parse(payload) };
      };

      // 1. PUT guarda bosque-norte.json + index.json
      const map = createMapDocument({
        id: 'map-bosque-disk',
        name: 'Bosque Norte',
        width: 24,
        height: 24,
        baseTerrainId: 'terrain-grass-warm',
      });
      const putRes = await invoke('PUT', '/__dev/maps/map-bosque-disk', map);
      expect(putRes.statusCode).toBe(200);
      expect(putRes.json.filename).toBe('bosque-norte.json');
      expect(existsSync(join(tempMapsDir, 'bosque-norte.json'))).toBe(true);
      expect(existsSync(join(tempMapsDir, 'index.json'))).toBe(true);

      // 2. GET lista y lee el mapa desde disco
      const listRes = await invoke('GET', '/__dev/maps');
      expect(listRes.json.maps).toHaveLength(1);
      expect(listRes.json.maps[0].filename).toBe('bosque-norte.json');

      const getRes = await invoke('GET', '/__dev/maps/map-bosque-disk');
      expect(getRes.statusCode).toBe(200);
      expect(getRes.json.map.name).toBe('Bosque Norte');

      // 3. Renombrar reemplaza el archivo sin dejar huérfanos
      map.name = 'Bosque Encantado';
      const renameRes = await invoke('PUT', '/__dev/maps/map-bosque-disk', map);
      expect(renameRes.statusCode).toBe(200);
      expect(renameRes.json.filename).toBe('bosque-encantado.json');
      expect(existsSync(join(tempMapsDir, 'bosque-norte.json'))).toBe(false);
      expect(existsSync(join(tempMapsDir, 'bosque-encantado.json'))).toBe(true);

      const manifest = JSON.parse(readFileSync(join(tempMapsDir, 'index.json'), 'utf8'));
      expect(manifest.maps[0].filename).toBe('bosque-encantado.json');

      // 4. DELETE elimina el archivo físico y actualiza index.json
      const delRes = await invoke('DELETE', '/__dev/maps/map-bosque-disk');
      expect(delRes.statusCode).toBe(200);
      expect(existsSync(join(tempMapsDir, 'bosque-encantado.json'))).toBe(false);
      const afterManifest = JSON.parse(readFileSync(join(tempMapsDir, 'index.json'), 'utf8'));
      expect(afterManifest.maps).toHaveLength(0);
    } finally {
      rmSync(tempMapsDir, { recursive: true, force: true });
    }
  });
});
