import { getAssetById } from '../../assets/library/catalog';
import { getRotatedFootprint, type MapDocument } from '../map-editor';
import {
  getSurfaceElevationAt,
  isTileWalkable,
  resolveCircleMovement,
  type WorldCollisionMap,
} from './collision';

export const PLAYER_COLLISION_RADIUS = 0.3;
export const PLAYER_WALK_SPEED = 4.6; // tiles / segundo
export const PLAYER_RUN_SPEED = 6.8; // tiles / segundo con Shift

export interface MovementInput {
  /** -1 atrás (S / ↓), +1 adelante (W / ↑) relativo a la cámara. */
  forward: number;
  /** -1 izquierda (A / ←), +1 derecha (D / →) relativo a la cámara. */
  right: number;
  /** True si el jugador corre (Shift en PC). */
  sprint?: boolean;
}

export interface PlayerState {
  x: number;
  z: number;
  y: number;
  /** Orientación horizontal del personaje en radianes (0 = +Z hacia el sur). */
  facingRad: number;
  isMoving: boolean;
  isSprinting: boolean;
  walkCycle: number;
}

function shortestAngleDelta(fromRad: number, toRad: number): number {
  let diff = (toRad - fromRad) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Busca el punto de aparición más seguro y acogedor para el personaje:
 * - Si el mapa define `spawnPoint` (ej. Cráter de Caída en El Claro del Árbol-Refugio), nace allí.
 * - Si tiene un Árbol-Refugio o cabaña, prioriza un tile transitable frente a su fachada.
 * - En caso contrario, busca en espiral desde el centro del mapa el primer tile libre.
 */
export function findSafeSpawnPoint(
  map: MapDocument,
  collision: WorldCollisionMap
): { x: number; z: number; y: number } {
  let anchorTx = Math.floor(map.width / 2);
  let anchorTy = Math.floor(map.height / 2);

  if (map.spawnPoint) {
    anchorTx = map.spawnPoint.x;
    anchorTy = map.spawnPoint.y;
  } else {
    const landmark = map.objects.find(
      (obj) =>
        obj.assetId === 'struct-tree-refuge-abandoned' ||
        obj.assetId === 'struct-tree-refuge-repaired' ||
        obj.assetId === 'struct-cabin-ruined' ||
        obj.assetId === 'struct-cabin-ruined-alt'
    );
    if (landmark) {
      const asset = getAssetById(landmark.assetId);
      const span = asset
        ? getRotatedFootprint(asset.footprint, landmark.rotation)
        : { width: 4, height: 3 };
      anchorTx = Math.floor(landmark.x + span.width / 2);
      anchorTy = Math.min(map.height - 2, landmark.y + span.height + 1);
    }
  }

  const maxRadius = Math.max(map.width, map.height);
  for (let r = 0; r <= maxRadius; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const tx = anchorTx + dx;
        const ty = anchorTy + dy;
        if (isTileWalkable(collision, tx, ty)) {
          const sx = tx + 0.5;
          const sz = ty + 0.5;
          return {
            x: sx,
            z: sz,
            y: getSurfaceElevationAt(collision, sx, sz),
          };
        }
      }
    }
  }

  const fallbackX = Math.max(1, map.width / 2);
  const fallbackZ = Math.max(1, map.height / 2);
  return { x: fallbackX, z: fallbackZ, y: 0 };
}

export function createInitialPlayerState(
  map: MapDocument,
  collision: WorldCollisionMap
): PlayerState {
  const spawn = findSafeSpawnPoint(map, collision);
  return {
    x: spawn.x,
    z: spawn.z,
    y: spawn.y,
    facingRad: 0,
    isMoving: false,
    isSprinting: false,
    walkCycle: 0,
  };
}

/**
 * Avanza la simulación del personaje un paso `dtSec`, proyectando el vector de entrada
 * sobre la orientación actual de la cámara (`cameraYawRad`) y resolviendo colisiones reales.
 */
export function stepPlayerState(
  state: PlayerState,
  input: MovementInput,
  cameraYawRad: number,
  dtSec: number,
  collision: WorldCollisionMap
): PlayerState {
  const safeDt = Math.max(0, Math.min(dtSec, 0.1));
  const rawMag = Math.hypot(input.right, input.forward);

  if (rawMag < 0.01 || safeDt === 0) {
    const targetY = getSurfaceElevationAt(collision, state.x, state.z);
    const smoothY = state.y + (targetY - state.y) * Math.min(1, safeDt * 14);
    return {
      ...state,
      y: smoothY,
      isMoving: false,
      isSprinting: false,
    };
  }

  // Permite velocidad analógica suave con joystick (magnitud entre 0 y 1)
  const clampedMag = Math.min(1, rawMag);
  const normRight = (input.right / rawMag) * clampedMag;
  const normForward = (input.forward / rawMag) * clampedMag;

  // Base horizontal relativa a la cámara (idéntica a getCameraPanBasis)
  const sinYaw = Math.sin(cameraYawRad);
  const cosYaw = Math.cos(cameraYawRad);
  const worldDirX = -sinYaw * normForward + cosYaw * normRight;
  const worldDirZ = -cosYaw * normForward - sinYaw * normRight;

  const isSprinting = Boolean(input.sprint) && clampedMag > 0.5;
  const speed = isSprinting ? PLAYER_RUN_SPEED : PLAYER_WALK_SPEED;
  const desiredX = state.x + worldDirX * speed * safeDt;
  const desiredZ = state.z + worldDirZ * speed * safeDt;

  const resolved = resolveCircleMovement(
    collision,
    state.x,
    state.z,
    desiredX,
    desiredZ,
    PLAYER_COLLISION_RADIUS
  );

  const movedDist = Math.hypot(resolved.x - state.x, resolved.z - state.z);
  const targetFacing = Math.atan2(worldDirX, worldDirZ);
  const turnAlpha = Math.min(1, safeDt * 14);
  const facingRad = state.facingRad + shortestAngleDelta(state.facingRad, targetFacing) * turnAlpha;

  const targetY = getSurfaceElevationAt(collision, resolved.x, resolved.z);
  const smoothY = state.y + (targetY - state.y) * Math.min(1, safeDt * 14);

  const actuallyMoved = movedDist > 0.0005;
  const cycleSpeed = isSprinting ? 12.5 : 8.8;
  const walkCycle = actuallyMoved ? state.walkCycle + safeDt * cycleSpeed * clampedMag : state.walkCycle;

  return {
    x: resolved.x,
    z: resolved.z,
    y: smoothY,
    facingRad,
    isMoving: actuallyMoved,
    isSprinting: actuallyMoved && isSprinting,
    walkCycle,
  };
}
