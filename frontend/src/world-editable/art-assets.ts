import { STAMP_CATALOG } from './palette';
import type { StampKind } from './types';

export interface LoadedArtAssets {
  oceanTexture: HTMLImageElement | null;
  landTexture: HTMLImageElement | null;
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
  const [oceanTexture, landTexture, ...stampResults] = await Promise.all([
    loadImage(`${base}/ocean-texture.png`),
    loadImage(`${base}/land-texture.png`),
    ...STAMP_CATALOG.map(async (item) => {
      const img = await loadImage(`${base}/stamps/${item.file}`);
      return [item.kind, img] as const;
    }),
  ]);

  const stamps: Partial<Record<StampKind, HTMLImageElement>> = {};
  for (const [kind, img] of stampResults) {
    if (img) stamps[kind] = img;
  }

  return {
    oceanTexture,
    landTexture,
    stamps,
    ready: true,
  };
}
