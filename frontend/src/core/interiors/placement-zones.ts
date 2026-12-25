import type { PlacementCellCoord, PlacementZone, ScenePoint2D } from './types';

export interface PlacementValidationResult {
  valid: boolean;
  reason?: 'out-of-bounds' | 'reserved-access' | 'occupied';
  cells: PlacementCellCoord[];
}

export function isCellInPlacementZone(zone: PlacementZone, col: number, row: number): boolean {
  return (
    Number.isInteger(col) &&
    Number.isInteger(row) &&
    col >= 0 &&
    row >= 0 &&
    col < zone.cols &&
    row < zone.rows
  );
}

export function isCellBlockedInZone(zone: PlacementZone, col: number, row: number): boolean {
  return zone.blockedCells.some((c) => c.col === col && c.row === row);
}

/**
 * Convierte una celda lógica `(col, row)` de una zona colocable a su centro en coordenadas de escena.
 */
export function placementCellToScenePoint(
  zone: PlacementZone,
  col: number,
  row: number
): ScenePoint2D {
  const c = col + 0.5;
  const r = row + 0.5;
  return {
    x: zone.origin.x + zone.colStep.x * c + zone.rowStep.x * r,
    y: zone.origin.y + zone.colStep.y * c + zone.rowStep.y * r,
  };
}

/**
 * Devuelve los 4 vértices en coordenadas de escena de la celda `(col, row)` (para grilla visual y selección).
 */
export function getPlacementCellCorners(
  zone: PlacementZone,
  col: number,
  row: number
): [ScenePoint2D, ScenePoint2D, ScenePoint2D, ScenePoint2D] {
  const pt = (c: number, r: number): ScenePoint2D => ({
    x: zone.origin.x + zone.colStep.x * c + zone.rowStep.x * r,
    y: zone.origin.y + zone.colStep.y * c + zone.rowStep.y * r,
  });
  return [pt(col, row), pt(col + 1, row), pt(col + 1, row + 1), pt(col, row + 1)];
}

/**
 * Convierte una coordenada de escena `(x, y)` a la celda lógica `(col, row)` correspondiente
 * dentro de una `PlacementZone` (resolviendo la matriz inversa 2×2 para grillas rectas o isométricas).
 */
export function scenePointToPlacementCell(
  zone: PlacementZone,
  x: number,
  y: number
): PlacementCellCoord | null {
  const dx = x - zone.origin.x;
  const dy = y - zone.origin.y;
  const det = zone.colStep.x * zone.rowStep.y - zone.colStep.y * zone.rowStep.x;
  if (Math.abs(det) < 1e-6) return null;

  const col = Math.floor((dx * zone.rowStep.y - dy * zone.rowStep.x) / det);
  const row = Math.floor((zone.colStep.x * dy - zone.colStep.y * dx) / det);

  if (!isCellInPlacementZone(zone, col, row)) return null;
  return { col, row };
}

/**
 * Valida si un objeto de tamaño `footprintCols × footprintRows` puede colocarse en `(col, row)`
 * dentro de una zona colocable sin salirse de los límites, sin bloquear puertas/escaleras
 * ni solaparse con celdas ya ocupadas.
 */
export function validateInteriorObjectPlacement(
  zone: PlacementZone,
  col: number,
  row: number,
  footprintCols = 1,
  footprintRows = 1,
  occupiedCellKeys: ReadonlySet<string> = new Set()
): PlacementValidationResult {
  const cells: PlacementCellCoord[] = [];
  const safeW = Math.max(1, Math.floor(footprintCols));
  const safeH = Math.max(1, Math.floor(footprintRows));

  for (let dr = 0; dr < safeH; dr += 1) {
    for (let dc = 0; dc < safeW; dc += 1) {
      const tc = col + dc;
      const tr = row + dr;
      cells.push({ col: tc, row: tr });

      if (!isCellInPlacementZone(zone, tc, tr)) {
        return { valid: false, reason: 'out-of-bounds', cells };
      }
      if (isCellBlockedInZone(zone, tc, tr)) {
        return { valid: false, reason: 'reserved-access', cells };
      }
      if (occupiedCellKeys.has(`${tc},${tr}`)) {
        return { valid: false, reason: 'occupied', cells };
      }
    }
  }

  return { valid: true, cells };
}

/**
 * Cuenta cuántas celdas libres disponibles para colocación tiene una zona (excluyendo accesos reservados).
 */
export function countAvailablePlacementCells(zone: PlacementZone): number {
  let count = 0;
  for (let r = 0; r < zone.rows; r += 1) {
    for (let c = 0; c < zone.cols; c += 1) {
      if (!isCellBlockedInZone(zone, c, r)) {
        count += 1;
      }
    }
  }
  return count;
}
