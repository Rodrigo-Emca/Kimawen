export type SpriteFacingRow = 'front' | 'side' | 'back';
export type SpriteFrameCol = 0 | 1 | 2;

export interface SpriteFacingState {
  row: SpriteFacingRow;
  flipX: boolean;
}

export interface DirectionalSpritePose extends SpriteFacingState {
  rowIndex: 0 | 1 | 2;
  colIndex: SpriteFrameCol;
}

export const SPRITE_ROW_INDEX: Readonly<Record<SpriteFacingRow, 0 | 1 | 2>> = {
  front: 0,
  side: 1,
  back: 2,
};

/**
 * Margen de histéresis (6°) en los límites de 45° y 135° para evitar parpadeos
 * cuando el personaje camina justo en una diagonal exacta respecto a la cámara.
 */
const SECTOR_HYSTERESIS_RAD = (6 * Math.PI) / 180;
const FRONT_LIMIT_RAD = Math.PI / 4; // 45°
const BACK_LIMIT_RAD = (3 * Math.PI) / 4; // 135°
const WALK_GAIT_SEQUENCE: readonly SpriteFrameCol[] = [1, 0, 2, 0];

/**
 * Normaliza un ángulo en radianes al rango (-π, π].
 */
export function normalizeSignedAngleRad(rad: number): number {
  const twoPi = Math.PI * 2;
  let wrapped = ((rad % twoPi) + twoPi) % twoPi;
  if (wrapped > Math.PI) {
    wrapped -= twoPi;
  }
  return wrapped;
}

/**
 * Determina la orientación del spritesheet (`front`, `side`, `back`) y su espejado horizontal
 * (`flipX`) a partir del ángulo relativo entre hacia dónde mira el personaje (`playerFacingRad`)
 * y la rotación horizontal actual de la cámara (`cameraYawRad`).
 *
 * Convención de Kimawen:
 * - Cámara mira desde `(sin(yaw), cos(yaw))` hacia el personaje.
 * - `rel ≈ 0°` → mirando directo hacia la cámara (`front`).
 * - `rel ≈ ±180°` → de espaldas a la cámara (`back`).
 * - `rel ∈ (+45°, +135°)` → mirando hacia la derecha de la pantalla (`side`, `flipX: false`).
 * - `rel ∈ (-135°, -45°)` → mirando hacia la izquierda de la pantalla (`side`, `flipX: true`).
 */
export function resolveSpriteFacing(
  playerFacingRad: number,
  cameraYawRad: number,
  previous?: SpriteFacingState
): SpriteFacingState {
  const rel = normalizeSignedAngleRad(playerFacingRad - cameraYawRad);
  const absRel = Math.abs(rel);

  if (previous) {
    if (previous.row === 'front' && absRel <= FRONT_LIMIT_RAD + SECTOR_HYSTERESIS_RAD) {
      return previous;
    }
    if (previous.row === 'back' && absRel >= BACK_LIMIT_RAD - SECTOR_HYSTERESIS_RAD) {
      return previous;
    }
    if (previous.row === 'side') {
      const sideMin = FRONT_LIMIT_RAD - SECTOR_HYSTERESIS_RAD;
      const sideMax = BACK_LIMIT_RAD + SECTOR_HYSTERESIS_RAD;
      if (!previous.flipX && rel >= sideMin && rel <= sideMax) {
        return previous;
      }
      if (previous.flipX && rel <= -sideMin && rel >= -sideMax) {
        return previous;
      }
    }
  }

  if (absRel <= FRONT_LIMIT_RAD) {
    return { row: 'front', flipX: false };
  }
  if (absRel >= BACK_LIMIT_RAD) {
    return { row: 'back', flipX: false };
  }
  return { row: 'side', flipX: rel < 0 };
}

/**
 * Resuelve el frame de animación (columna 0..2) de la fila activa usando un ciclo
 * suave de 4 fases (`Paso A → Neutro → Paso B → Neutro`) al caminar o correr,
 * y regresa a la columna `0` (reposo) al detenerse.
 */
export function resolveWalkFrameColumn(isMoving: boolean, walkCycle: number): SpriteFrameCol {
  if (!isMoving) {
    return 0;
  }
  const twoPi = Math.PI * 2;
  const wrapped = ((walkCycle % twoPi) + twoPi) % twoPi;
  const phase = Math.floor((wrapped / twoPi) * WALK_GAIT_SEQUENCE.length) % WALK_GAIT_SEQUENCE.length;
  return WALK_GAIT_SEQUENCE[phase] ?? 0;
}

/**
 * Calcula la pose completa del spritesheet direccional 3×3 para el frame actual.
 */
export function computeDirectionalSpritePose(
  playerFacingRad: number,
  cameraYawRad: number,
  isMoving: boolean,
  walkCycle: number,
  previous?: SpriteFacingState
): DirectionalSpritePose {
  const facing = resolveSpriteFacing(playerFacingRad, cameraYawRad, previous);
  const colIndex = resolveWalkFrameColumn(isMoving, walkCycle);
  return {
    row: facing.row,
    rowIndex: SPRITE_ROW_INDEX[facing.row],
    colIndex,
    flipX: facing.flipX,
  };
}
