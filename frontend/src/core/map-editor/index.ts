export {
  DEFAULT_MAP_SIZE,
  MAP_FORMAT_VERSION,
  MAP_SIZE_PRESETS,
  MAX_MAP_SIZE,
  MIN_MAP_SIZE,
} from './types';
export type {
  BrushSize,
  CreateMapOptions,
  DiagonalTileOverlay,
  MapDocument,
  ObjectRotation,
  PlacedObject,
  PlaceObjectInput,
  TileCoord,
  TileSplitCorner,
} from './types';
export {
  cloneMapDocument,
  createMapDocument,
  generateMapId,
  getTerrainAt,
  isInBounds,
  isValidMapDimension,
} from './map-factory';
export {
  canPlaceObject,
  clearDiagonalTileAt,
  findConnectedObjectsOfSameType,
  findObjectAt,
  findObjectsAt,
  floodFillTerrain,
  getDiagonalTileAt,
  getOppositeCorner,
  getRotatedFootprint,
  paintTerrainBrush,
  paintTerrainRect,
  paintTerrainTile,
  paintTerrainTriangle,
  placeObject,
  removeObjectAt,
  removeObjectByUid,
} from './map-operations';
export { HistoryStack } from './history-stack';
export { parseMapDocument, serializeMapDocument } from './map-serializer';
export type { MapParseResult } from './map-serializer';
export {
  buildMapExportFilename,
  MAP_STORAGE_INDEX_KEY,
  MAP_STORAGE_ITEM_PREFIX,
  MAP_STORAGE_LAST_ID_KEY,
  MapStorageService,
} from './map-storage';
export type { MapSaveOutcome, SavedMapSummary, SaveMapError, SaveMapResult } from './map-storage';
export { createStarterValleyMap } from './demo-map';
