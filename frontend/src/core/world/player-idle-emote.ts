export type ActiveIdleEmoteKind = 'sleep' | 'whistle' | 'play';
export type IdleEmoteKind = 'none' | ActiveIdleEmoteKind;

export const IDLE_EMOTE_MIN_DELAY_SEC = 15;
export const IDLE_EMOTE_MAX_DELAY_SEC = 20;
export const IDLE_EMOTE_BETWEEN_MIN_SEC = 5;
export const IDLE_EMOTE_BETWEEN_MAX_SEC = 8;
export const IDLE_EMOTE_DURATION_SEC = 7.5;

const EMOTE_POOL: readonly ActiveIdleEmoteKind[] = ['sleep', 'whistle', 'play'] as const;

export interface PlayerIdleEmoteState {
  readonly inactivitySec: number;
  readonly nextTriggerSec: number;
  readonly activeEmote: IdleEmoteKind;
  readonly emoteElapsedSec: number;
  readonly emoteDurationSec: number;
  readonly lastEmote: ActiveIdleEmoteKind | null;
}

function randomInRange(min: number, max: number, rng: () => number): number {
  const t = Math.max(0, Math.min(0.999999, rng()));
  return min + (max - min) * t;
}

function pickNextEmote(
  lastEmote: ActiveIdleEmoteKind | null,
  rng: () => number
): ActiveIdleEmoteKind {
  const candidates = lastEmote
    ? EMOTE_POOL.filter((item) => item !== lastEmote)
    : EMOTE_POOL;
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * candidates.length);
  return candidates[idx];
}

export function createInitialIdleEmoteState(
  rng: () => number = Math.random
): PlayerIdleEmoteState {
  return {
    inactivitySec: 0,
    nextTriggerSec: randomInRange(IDLE_EMOTE_MIN_DELAY_SEC, IDLE_EMOTE_MAX_DELAY_SEC, rng),
    activeEmote: 'none',
    emoteElapsedSec: 0,
    emoteDurationSec: IDLE_EMOTE_DURATION_SEC,
    lastEmote: null,
  };
}

/**
 * Cancela inmediatamente cualquier animación de inactividad y reinicia el reloj
 * (15–20 s) al detectar movimiento, salto, clic o interacción del jugador.
 */
export function resetIdleEmoteState(
  state: PlayerIdleEmoteState,
  rng: () => number = Math.random
): PlayerIdleEmoteState {
  return {
    inactivitySec: 0,
    nextTriggerSec: randomInRange(IDLE_EMOTE_MIN_DELAY_SEC, IDLE_EMOTE_MAX_DELAY_SEC, rng),
    activeEmote: 'none',
    emoteElapsedSec: 0,
    emoteDurationSec: IDLE_EMOTE_DURATION_SEC,
    lastEmote: state.lastEmote,
  };
}

/**
 * Avanza la máquina de estados de inactividad expresiva (`T-024`):
 * - Si `isPlayerActive` es true (movimiento, salto o acción), cancela y reinicia el reloj.
 * - Tras 15–20 s quieto, activa `sleep` (dormirse), `whistle` (silbar) o `play` (distraerse).
 * - Al terminar cada micro-animación descansa 5–8 s y alterna a otra distinta si sigue AFK.
 */
export function stepIdleEmoteState(
  state: PlayerIdleEmoteState,
  dtSec: number,
  isPlayerActive: boolean,
  rng: () => number = Math.random
): PlayerIdleEmoteState {
  if (isPlayerActive) {
    if (state.inactivitySec === 0 && state.activeEmote === 'none') {
      return state;
    }
    return resetIdleEmoteState(state, rng);
  }

  const safeDt = Math.max(0, Math.min(dtSec, 0.25));
  if (safeDt === 0) return state;

  if (state.activeEmote !== 'none') {
    const nextElapsed = state.emoteElapsedSec + safeDt;
    if (nextElapsed >= state.emoteDurationSec) {
      return {
        inactivitySec: 0,
        nextTriggerSec: randomInRange(IDLE_EMOTE_BETWEEN_MIN_SEC, IDLE_EMOTE_BETWEEN_MAX_SEC, rng),
        activeEmote: 'none',
        emoteElapsedSec: 0,
        emoteDurationSec: IDLE_EMOTE_DURATION_SEC,
        lastEmote: state.activeEmote,
      };
    }

    return {
      ...state,
      emoteElapsedSec: nextElapsed,
    };
  }

  const nextInactivity = state.inactivitySec + safeDt;
  if (nextInactivity >= state.nextTriggerSec) {
    const picked = pickNextEmote(state.lastEmote, rng);
    return {
      inactivitySec: nextInactivity,
      nextTriggerSec: state.nextTriggerSec,
      activeEmote: picked,
      emoteElapsedSec: 0,
      emoteDurationSec: IDLE_EMOTE_DURATION_SEC,
      lastEmote: picked,
    };
  }

  return {
    ...state,
    inactivitySec: nextInactivity,
  };
}
