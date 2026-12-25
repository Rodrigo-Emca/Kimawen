import {
  clampPointToMapShape,
  type MapShape,
  type TileCoord,
  type TileSplitCorner,
} from '../../core/map-editor';

export interface TileCornerHit extends TileCoord {
  corner: TileSplitCorner;
}

/**
 * Ángulo vertical fijo isométrico clásico (~35.264° = arctan(1 / √2))
 * y ángulo horizontal diagonal fijo (45° = π/4) sin rotación 360° (cámara fija estilo Sea of Stars / HD-2D).
 */
export const ISO_PITCH_RAD = Math.atan(1 / Math.sqrt(2));
export const DEFAULT_YAW_RAD = Math.PI / 4; // 45° isométrico diagonal fijo
export const FIXED_ISOMETRIC_YAW_RAD = DEFAULT_YAW_RAD;
export const CAMERA_ORBIT_DISTANCE = 120;

export const MIN_VIEW_HALF_HEIGHT = 4.5;
export const MAX_VIEW_HALF_HEIGHT = 42;
export const DEFAULT_VIEW_HALF_HEIGHT = 13.5;

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface PanBasis {
  /** Vector horizontal unitario hacia "arriba" de la pantalla (tecla W / ↑). */
  forward: Vec3Tuple;
  /** Vector horizontal unitario hacia "la derecha" de la pantalla (tecla D / →). */
  right: Vec3Tuple;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function normalizeAngleRad(rad: number): number {
  const twoPi = Math.PI * 2;
  return ((rad % twoPi) + twoPi) % twoPi;
}

export function getCompassAngleDeg(yawRad: number): number {
  return Math.round((normalizeAngleRad(yawRad) * 180) / Math.PI) % 360;
}

/**
 * Calcula los vectores unitarios en el plano XZ para que WASD se mueva siempre
 * relativo a la orientación horizontal actual de la cámara.
 */
export function getCameraPanBasis(yawRad: number): PanBasis {
  const sinYaw = Math.sin(yawRad);
  const cosYaw = Math.cos(yawRad);
  return {
    forward: { x: -sinYaw, y: 0, z: -cosYaw },
    right: { x: cosYaw, y: 0, z: -sinYaw },
  };
}

/**
 * Posición 3D de la cámara ortográfica a partir de su objetivo en el suelo (targetX, 0, targetZ)
 * y su ángulo horizontal `yawRad`, manteniendo siempre `ISO_PITCH_RAD` fijo.
 */
export function computeIsometricCameraPosition(
  targetX: number,
  targetZ: number,
  yawRad: number,
  distance = CAMERA_ORBIT_DISTANCE
): Vec3Tuple {
  const horiz = Math.cos(ISO_PITCH_RAD) * distance;
  const vert = Math.sin(ISO_PITCH_RAD) * distance;
  return {
    x: targetX + Math.sin(yawRad) * horiz,
    y: vert,
    z: targetZ + Math.cos(yawRad) * horiz,
  };
}

export function clampTargetToMap(
  targetX: number,
  targetZ: number,
  mapWidth: number,
  mapHeight: number,
  shape: MapShape = 'rect'
): { x: number; z: number } {
  return clampPointToMapShape(targetX, targetZ, mapWidth, mapHeight, shape);
}

export function clampZoomHalfHeight(halfHeight: number): number {
  return clamp(halfHeight, MIN_VIEW_HALF_HEIGHT, MAX_VIEW_HALF_HEIGHT);
}

/**
 * Convierte una coordenada del plano del suelo (worldX, worldZ) al índice de tile (x, y).
 * Cada tile (x, y) ocupa el cuadrado [x, x+1) × [y, y+1).
 */
export function worldToTile(worldX: number, worldZ: number): TileCoord {
  return {
    x: Math.floor(worldX),
    y: Math.floor(worldZ),
  };
}

/**
 * Devuelve la coordenada de tile y la mitad triangular más cercana (`nw`, `ne`, `sw`, `se`)
 * según el cuadrante interno donde apunta el cursor dentro del cuadrado [0..1) × [0..1).
 */
export function worldToTileHit(worldX: number, worldZ: number): TileCornerHit {
  const x = Math.floor(worldX);
  const y = Math.floor(worldZ);
  const fx = worldX - x;
  const fz = worldZ - y;

  let corner: TileSplitCorner;
  if (fx < 0.5 && fz < 0.5) {
    corner = 'nw';
  } else if (fx >= 0.5 && fz < 0.5) {
    corner = 'ne';
  } else if (fx < 0.5 && fz >= 0.5) {
    corner = 'sw';
  } else {
    corner = 'se';
  }

  return { x, y, corner };
}

/**
 * Devuelve el centro en mundo de un bloque de tiles (footprint) con esquina superior-izquierda (x, y).
 */
export function footprintCenterToWorld(
  x: number,
  y: number,
  width: number,
  height: number
): { x: number; z: number } {
  return {
    x: x + width / 2,
    z: y + height / 2,
  };
}
