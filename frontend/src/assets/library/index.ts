export { ASSET_CATEGORIES } from './categories';
export {
  ASSET_CATALOG,
  getAssetById,
  getAssetsByCategory,
  getPropAssets,
  getTerrainAssets,
  searchAssets,
} from './catalog';
export {
  clearSpriteCache,
  loadAssetImage,
  preloadAssetSprites,
} from './sprite-loader';
export type { LoadedAssetSprite } from './sprite-loader';
export type {
  AssetCategory,
  AssetCategoryId,
  AssetDefinition,
  AssetKind,
  RenderStyle3D,
  TileFootprint,
} from './types';
