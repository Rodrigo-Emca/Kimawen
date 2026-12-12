import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ASSET_CATALOG,
  ASSET_CATEGORIES,
  getAssetById,
  getAssetsByCategory,
  getPropAssets,
  getTerrainAssets,
  searchAssets,
} from '../src/assets/library';

describe('assets/library (Fase 2 · T-009)', () => {
  it('mantiene IDs únicos y cubre todas las temáticas registradas', () => {
    const ids = new Set(ASSET_CATALOG.map((item) => item.id));
    expect(ids.size).toBe(ASSET_CATALOG.length);
    expect(ASSET_CATALOG.length).toBeGreaterThanOrEqual(30);

    for (const category of ASSET_CATEGORIES) {
      const assets = getAssetsByCategory(category.id);
      expect(assets.length).toBeGreaterThan(0);
    }

    expect(getTerrainAssets()).toHaveLength(7);
    expect(getPropAssets().length).toBe(ASSET_CATALOG.length - 7);
    expect(getAssetById('terrain-soil-tilled')?.kind).toBe('prop');
    expect(getAssetById('terrain-soil-tilled')?.category).toBe('estructuras');
    expect(getAssetById('terrain-soil-tilled')?.canHostCrops).toBe(true);
    expect(getAssetById('farm-sprouts')?.isCrop).toBe(true);
  });

  it('tiene un archivo PNG real y no vacío en public/ para cada recurso del catálogo', () => {
    const publicDir = resolve(process.cwd(), 'public');

    for (const asset of ASSET_CATALOG) {
      expect(asset.spriteUrl).toBeTruthy();
      const relative = asset.spriteUrl!.replace(/^\.\//, '');
      const fullPath = resolve(publicDir, relative);
      expect(existsSync(fullPath), `Falta archivo de recurso: ${fullPath}`).toBe(true);
      expect(statSync(fullPath).size, `Archivo vacío: ${fullPath}`).toBeGreaterThan(500);
    }
  });

  it('permite buscar recursos por nombre, etiqueta y categoría', () => {
    expect(getAssetById('terrain-grass-warm')?.kind).toBe('terrain');
    expect(getAssetById('struct-cabin-ruined')?.footprint).toEqual({ width: 4, height: 3 });

    const docks = searchAssets('muelle');
    expect(docks.length).toBeGreaterThanOrEqual(2);

    const pines = searchAssets('pino', 'arboles');
    expect(pines.length).toBe(2);
  });
});
