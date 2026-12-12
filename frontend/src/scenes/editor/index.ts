export {
  CAMERA_ORBIT_DISTANCE,
  clamp,
  clampTargetToMap,
  clampZoomHalfHeight,
  computeIsometricCameraPosition,
  DEFAULT_VIEW_HALF_HEIGHT,
  DEFAULT_YAW_RAD,
  footprintCenterToWorld,
  getCameraPanBasis,
  getCompassAngleDeg,
  ISO_PITCH_RAD,
  MAX_VIEW_HALF_HEIGHT,
  MIN_VIEW_HALF_HEIGHT,
  normalizeAngleRad,
  worldToTile,
  worldToTileHit,
} from './camera-math';
export type { PanBasis, TileCornerHit, Vec3Tuple } from './camera-math';
export { IsometricCameraController } from './camera';
export type { CameraSnapshot, IsometricCameraOptions } from './camera';
export { EditorTextureCache } from './texture-cache';
export { PixelMaterialPalette } from './pixel-textures';
export { buildRuinedCabinModel } from './cabin-model';
export { buildPlantModel, PLANT_3D_IDS } from './plant-models';
export {
  buildStructureModel,
  disposeObject3DGeometries,
  hasStructureModel,
  SUPPORTED_STRUCTURE_IDS,
} from './structure-models';
export { isWaterTerrainId, TerrainMeshLayer, WATER_SURFACE_Y } from './terrain-mesh';
export { PropsRenderLayer } from './props-layer';
export type {
  CarriedPreviewEntry,
  ObjectHoverTone,
  SelectionHighlightRect,
} from './props-layer';
export { MapEditorViewport } from './editor-viewport';
export type { MapEditorViewportOptions } from './editor-viewport';
