export {
  DEFAULT_MAP_SIZE,
  ELEVATION_STEP_Y,
  MAP_FORMAT_VERSION,
  MAP_SIZE_PRESETS,
  MAX_ELEVATION_LEVEL,
  MAX_MAP_SIZE,
  MIN_ELEVATION_LEVEL,
  MIN_MAP_SIZE,
} from './types';
export type {
  BrushSize,
  CreateMapOptions,
  DiagonalTileOverlay,
  MapDocument,
  MapShape,
  ObjectRotation,
  PlacedObject,
  PlaceObjectInput,
  RampDirection,
  RampTile,
  TileCoord,
  TileSplitCorner,
} from './types';
export {
  clampPointToMapShape,
  computeHexBoundsMetrics,
  getHexPolygonVerticesXZ,
  isPointInsideHexBounds,
  isTileInsideMapShape,
} from './hex-bounds';
export type { HexBoundsMetrics, PointXZ } from './hex-bounds';
export {
  cloneMapDocument,
  createMapDocument,
  generateMapId,
  getElevationAt,
  getElevationYAt,
  getRampAt,
  getTerrainAt,
  isInBounds,
  isValidMapDimension,
} from './map-factory';
export {
  adjustElevationBrush,
  canPlaceObject,
  clearDiagonalTileAt,
  clearRampTile,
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
  setElevationTile,
  setRampTile,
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
