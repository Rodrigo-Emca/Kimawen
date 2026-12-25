import { isInBounds, isTileInsideMapShape, type MapDocument } from '../map-editor';

/**
 * Mensajes narrativos cálidos al intentar cruzar el límite natural del valle.
 */
export const VALLEY_BOUNDARY_MESSAGES: readonly string[] = [
  'No podemos ir más allá: la espesura del valle cierra el camino por ahora.',
  'El sendero termina aquí… conviene quedarnos dentro del valle por ahora.',
  'Más allá de este límite el bosque se vuelve demasiado denso para avanzar.',
  'Todavía no es momento de alejarse tanto del claro.',
];

export function getValleyBoundaryMessage(index = 0): string {
  const safeIdx = Math.abs(Math.floor(index)) % VALLEY_BOUNDARY_MESSAGES.length;
  return VALLEY_BOUNDARY_MESSAGES[safeIdx];
}

/**
 * Indica si un tile `(tx, ty)` pertenece al anillo exterior protegido de 1 tile
 * en mapas hexagonales grandes (`>= 20×20`), donde comienza la frontera natural del valle.
 */
export function isOuterHexRimTile(
  map: Pick<MapDocument, 'width' | 'height' | 'shape'>,
  tx: number,
  ty: number
): boolean {
  if (map.shape !== 'hex' || map.width < 20 || map.height < 20) return false;
  if (!isTileInsideMapShape(map, tx, ty)) return false;

  return (
    !isTileInsideMapShape(map, tx - 1, ty) ||
    !isTileInsideMapShape(map, tx + 1, ty) ||
    !isTileInsideMapShape(map, tx, ty - 1) ||
    !isTileInsideMapShape(map, tx, ty + 1) ||
    !isTileInsideMapShape(map, tx - 1, ty - 1) ||
    !isTileInsideMapShape(map, tx + 1, ty - 1) ||
    !isTileInsideMapShape(map, tx - 1, ty + 1) ||
    !isTileInsideMapShape(map, tx + 1, ty + 1)
  );
}

/**
 * Indica si una coordenada de tile `(tx, ty)` cae fuera del área jugable permitida del valle
 * (fuera de los límites del mapa, fuera del hexágono o en el anillo perimetral bloqueado).
 */
export function isOutsidePlayableValley(
  map: Pick<MapDocument, 'width' | 'height' | 'shape'>,
  tx: number,
  ty: number
): boolean {
  if (!isInBounds(map, tx, ty) || !isTileInsideMapShape(map, tx, ty)) {
    return true;
  }
  return isOuterHexRimTile(map, tx, ty);
}

/**
 * Detecta si el jugador está empujando activamente contra el límite exterior del valle
 * (teclado, joystick o mantener clic izquierdo) y su avance fue frenado por dicha frontera.
 */
export function isPushingAgainstValleyBoundary(
  map: Pick<MapDocument, 'width' | 'height' | 'shape'>,
  fromX: number,
  fromZ: number,
  intendedDirX: number,
  intendedDirZ: number,
  resolvedX: number,
  resolvedZ: number,
  expectedStepDist: number
): boolean {
  const dirLen = Math.hypot(intendedDirX, intendedDirZ);
  if (dirLen < 1e-4 || expectedStepDist <= 1e-4) return false;

  const nx = intendedDirX / dirLen;
  const nz = intendedDirZ / dirLen;

  // Comprobar si el avance real a lo largo de la dirección deseada fue bloqueado significativamente
  const actualProgress = (resolvedX - fromX) * nx + (resolvedZ - fromZ) * nz;
  if (actualProgress > expectedStepDist * 0.62) {
    return false;
  }

  // Sondear un paso corto (0.55 y 1.05 tiles) en la dirección en la que el jugador intenta avanzar
  const probeNearX = Math.floor(resolvedX + nx * 0.55);
  const probeNearZ = Math.floor(resolvedZ + nz * 0.55);
  if (isOutsidePlayableValley(map, probeNearX, probeNearZ)) {
    return true;
  }

  const probeMidX = Math.floor(resolvedX + nx * 1.05);
  const probeMidZ = Math.floor(resolvedZ + nz * 1.05);
  return isOutsidePlayableValley(map, probeMidX, probeMidZ);
}
