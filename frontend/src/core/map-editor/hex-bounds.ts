import type { MapDocument, MapShape } from './types';

export interface PointXZ {
  x: number;
  z: number;
}

const SQRT3 = Math.sqrt(3);
const SQRT3_HALF = SQRT3 / 2;
/** Factor máximo |u|+|v| = R * (0.5 + √3/2) para que los 6 vértices entren holgados en el cuadrado. */
const HEX_INSCRIBE_FACTOR = 0.5 + SQRT3_HALF; // ~1.3660254

export interface HexBoundsMetrics {
  cx: number;
  cz: number;
  radiusU: number;
  apothemV: number;
}

/**
 * Calcula las métricas de un hexágono regular alineado a la vista isométrica diagonal fija (45°),
 * donde `u = ((x-cx)-(z-cz))/√2` es el eje horizontal de pantalla y `v = ((x-cx)+(z-cz))/√2` el vertical.
 * Todos sus vértices quedan dentro de `[1, width-1] × [1, height-1]`.
 */
export function computeHexBoundsMetrics(
  width: number,
  height: number,
  inset = 0
): HexBoundsMetrics {
  const cx = width * 0.5;
  const cz = height * 0.5;
  const halfSpan = Math.max(2, Math.min(width, height) * 0.5 - 1 - inset);
  const radiusU = (halfSpan * Math.SQRT2) / HEX_INSCRIBE_FACTOR;
  const apothemV = radiusU * SQRT3_HALF;
  return { cx, cz, radiusU, apothemV };
}

/**
 * Devuelve los 6 vértices ordenados en sentido antihorario (visto desde +Y) del hexágono
 * en coordenadas de mundo `(x, z)`.
 */
export function getHexPolygonVerticesXZ(
  width: number,
  height: number,
  inset = 0
): PointXZ[] {
  const { cx, cz, radiusU, apothemV } = computeHexBoundsMetrics(width, height, inset);
  const uvVerts: ReadonlyArray<[number, number]> = [
    [radiusU, 0],
    [radiusU * 0.5, apothemV],
    [-radiusU * 0.5, apothemV],
    [-radiusU, 0],
    [-radiusU * 0.5, -apothemV],
    [radiusU * 0.5, -apothemV],
  ];

  return uvVerts.map(([u, v]) => ({
    x: cx + (u + v) * Math.SQRT1_2,
    z: cz + (v - u) * Math.SQRT1_2,
  }));
}

/**
 * Comprueba si un punto continuo `(x, z)` cae dentro del polígono hexagonal regular
 * alineado a la cámara isométrica diagonal fija.
 */
export function isPointInsideHexBounds(
  x: number,
  z: number,
  width: number,
  height: number,
  inset = 0
): boolean {
  const { cx, cz, apothemV } = computeHexBoundsMetrics(width, height, inset);
  const dx = x - cx;
  const dz = z - cz;
  const absU = Math.abs((dx - dz) * Math.SQRT1_2);
  const absV = Math.abs((dx + dz) * Math.SQRT1_2);

  if (absV > apothemV) return false;
  return 0.5 * absV + SQRT3_HALF * absU <= apothemV;
}

/**
 * Comprueba si el tile `(tx, ty)` pertenece al área jugable del mapa (rectangular o hexagonal).
 */
export function isTileInsideMapShape(
  map: Pick<MapDocument, 'width' | 'height' | 'shape'>,
  tx: number,
  ty: number
): boolean {
  if (!Number.isInteger(tx) || !Number.isInteger(ty)) return false;
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return false;
  if (map.shape !== 'hex') return true;
  return isPointInsideHexBounds(tx + 0.5, ty + 0.5, map.width, map.height);
}

/**
 * Acota un punto objetivo (ej. cámara) dentro de la silueta del mapa (`rect` o `hex`).
 */
export function clampPointToMapShape(
  x: number,
  z: number,
  width: number,
  height: number,
  shape: MapShape = 'rect'
): PointXZ {
  if (shape !== 'hex') {
    return {
      x: Math.max(0, Math.min(width, x)),
      z: Math.max(0, Math.min(height, z)),
    };
  }

  const { cx, cz, apothemV } = computeHexBoundsMetrics(width, height);
  const dx = x - cx;
  const dz = z - cz;
  let u = (dx - dz) * Math.SQRT1_2;
  let v = (dx + dz) * Math.SQRT1_2;

  const absU = Math.abs(u);
  const absV = Math.abs(v);
  const k1 = absV / Math.max(1e-6, apothemV);
  const k2 = (0.5 * absV + SQRT3_HALF * absU) / Math.max(1e-6, apothemV);
  const maxK = Math.max(k1, k2);
  if (maxK > 1) {
    u /= maxK;
    v /= maxK;
  }

  return {
    x: cx + (u + v) * Math.SQRT1_2,
    z: cz + (v - u) * Math.SQRT1_2,
  };
}
