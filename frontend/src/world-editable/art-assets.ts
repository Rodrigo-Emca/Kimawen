import { STAMP_CATALOG, type TerrainTextureFamily } from './palette';
import type { StampKind } from './types';

export interface LoadedArtAssets {
  oceanTexture: HTMLImageElement | null;
  landTexture: HTMLImageElement | null;
  terrainTextures: Partial<Record<TerrainTextureFamily, HTMLImageElement>>;
  canopyTextures: {
    evergreenDense: HTMLImageElement | null;
    evergreenSparse: HTMLImageElement | null;
    autumnDense: HTMLImageElement | null;
    autumnSparse: HTMLImageElement | null;
  };
  stamps: Partial<Record<StampKind, HTMLImageElement>>;
  ready: boolean;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function loadEditableWorldArtAssets(): Promise<LoadedArtAssets> {
  const base = './world-editable/assets';
  const [
    oceanTexture,
    landTexture,
    grassTex,
    sandTex,
    forestTex,
    rockTex,
    canopyEvergreenDense,
    canopyEvergreenSparse,
    canopyAutumnDense,
    canopyAutumnSparse,
    ...stampResults
  ] = await Promise.all([
    loadImage(`${base}/ocean-texture.png`),
    loadImage(`${base}/land-texture.png`),
    loadImage(`${base}/terrain-grass.png`),
    loadImage(`${base}/terrain-sand.png`),
    loadImage(`${base}/terrain-forest.png`),
    loadImage(`${base}/terrain-rock.png`),
    loadImage(`${base}/canopy-evergreen.png`),
    loadImage(`${base}/canopy-sparse.png`),
    loadImage(`${base}/canopy-autumn.png`),
    loadImage(`${base}/canopy-autumn-sparse.png`),
    ...STAMP_CATALOG.map(async (item) => {
      const img = await loadImage(`${base}/stamps/${item.file}`);
      return [item.kind, img] as const;
    }),
  ]);

  const terrainTextures: Partial<Record<TerrainTextureFamily, HTMLImageElement>> = {};
  if (grassTex) terrainTextures.grass = grassTex;
  if (sandTex) terrainTextures.sand = sandTex;
  if (forestTex) terrainTextures.forest = forestTex;
  if (rockTex) terrainTextures.rock = rockTex;

  const stamps: Partial<Record<StampKind, HTMLImageElement>> = {};
  for (const [kind, img] of stampResults) {
    if (img) stamps[kind] = img;
  }

  return {
    oceanTexture,
    landTexture,
    terrainTextures,
    canopyTextures: {
      evergreenDense: canopyEvergreenDense,
      evergreenSparse: canopyEvergreenSparse,
      autumnDense: canopyAutumnDense,
      autumnSparse: canopyAutumnSparse,
    },
    stamps,
    ready: true,
  };
}
