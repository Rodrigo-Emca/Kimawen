import type { AssetDefinition } from './types';

export interface LoadedAssetSprite {
  id: string;
  image: HTMLImageElement;
}

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

export function loadAssetImage(spriteUrl: string): Promise<HTMLImageElement | null> {
  const cached = imageCache.get(spriteUrl);
  if (cached) return cached;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = spriteUrl;
  });

  imageCache.set(spriteUrl, promise);
  return promise;
}

export async function preloadAssetSprites(
  assets: readonly AssetDefinition[]
): Promise<Map<string, HTMLImageElement>> {
  const entries = await Promise.all(
    assets.map(async (asset) => {
      if (!asset.spriteUrl) return [asset.id, null] as const;
      const img = await loadAssetImage(asset.spriteUrl);
      return [asset.id, img] as const;
    })
  );

  const loaded = new Map<string, HTMLImageElement>();
  for (const [id, img] of entries) {
    if (img) loaded.set(id, img);
  }
  return loaded;
}

export function clearSpriteCache(): void {
  imageCache.clear();
}
