/**
 * Física vertical estrictamente cosmética para el salto corto (`Space`) del personaje (`T-025`).
 * No modifica el mapa de colisiones ni permite saltar ríos, cercas ni caer al agua.
 */
export const JUMP_INITIAL_VELOCITY = 5.4; // tiles / s
export const JUMP_GRAVITY = 28.0; // tiles / s² -> altura pico ~0.52 tiles, aire ~0.38 s
export const JUMP_COOLDOWN_SEC = 0.08;
export const LANDING_SQUASH_DECAY_RATE = 6.5;

export interface PlayerJumpState {
  /** Altura visual sobre el suelo/puente actual (>= 0, en tiles). */
  readonly height: number;
  /** Velocidad vertical instantánea (positiva subiendo, negativa bajando). */
  readonly velocityY: number;
  /** True mientras el personaje está en el aire. */
  readonly isJumping: boolean;
  /** Intensidad elástica de aterrizaje (1 -> 0) para dar sensación suave al caer. */
  readonly landingSquash: number;
  /** Pequeño enfriamiento tras aterrizar para evitar parpadeos al mantener Space. */
  readonly cooldownSec: number;
  /** Señal de 1 frame al iniciar el salto (útil para polvo de despegue). */
  readonly justJumped: boolean;
  /** Señal de 1 frame al tocar el suelo (útil para polvo de aterrizaje). */
  readonly justLanded: boolean;
}

export function createInitialJumpState(): PlayerJumpState {
  return {
    height: 0,
    velocityY: 0,
    isJumping: false,
    landingSquash: 0,
    cooldownSec: 0,
    justJumped: false,
    justLanded: false,
  };
}

/**
 * Inicia un salto corto si el personaje está en el suelo y sin enfriamiento activo.
 * Impide doble salto en el aire.
 */
export function triggerPlayerJump(state: PlayerJumpState): PlayerJumpState {
  if (state.isJumping || state.cooldownSec > 0) {
    return {
      ...state,
      justJumped: false,
      justLanded: false,
    };
  }

  return {
    height: 0.001,
    velocityY: JUMP_INITIAL_VELOCITY,
    isJumping: true,
    landingSquash: 0,
    cooldownSec: 0,
    justJumped: true,
    justLanded: false,
  };
}

/**
 * Avanza la animación vertical del salto y el decaimiento de la compresión al aterrizar.
 */
export function stepPlayerJump(state: PlayerJumpState, dtSec: number): PlayerJumpState {
  const safeDt = Math.max(0, Math.min(dtSec, 0.1));
  if (safeDt === 0) {
    return {
      ...state,
      justJumped: false,
      justLanded: false,
    };
  }

  if (state.isJumping) {
    const nextVelocity = state.velocityY - JUMP_GRAVITY * safeDt;
    const nextHeight = state.height + state.velocityY * safeDt - 0.5 * JUMP_GRAVITY * safeDt * safeDt;

    if (nextHeight <= 0) {
      return {
        height: 0,
        velocityY: 0,
        isJumping: false,
        landingSquash: 1,
        cooldownSec: JUMP_COOLDOWN_SEC,
        justJumped: false,
        justLanded: true,
      };
    }

    return {
      height: nextHeight,
      velocityY: nextVelocity,
      isJumping: true,
      landingSquash: 0,
      cooldownSec: 0,
      justJumped: false,
      justLanded: false,
    };
  }

  const nextSquash = Math.max(0, state.landingSquash - LANDING_SQUASH_DECAY_RATE * safeDt);
  const nextCooldown = Math.max(0, state.cooldownSec - safeDt);

  return {
    height: 0,
    velocityY: 0,
    isJumping: false,
    landingSquash: nextSquash,
    cooldownSec: nextCooldown,
    justJumped: false,
    justLanded: false,
  };
}
