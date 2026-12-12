import {
  CharacterNameRegistry,
  CharacterProfileStore,
  type PlayerCharacterProfile,
} from '../characters';
import type { StorageLike } from '../types';

export const PLAYER_WORLD_DISCOVERY_STORAGE_KEY = 'kimawen.player.world-discovery.v1';
export const LEGACY_PLAYER_WORLD_DISCOVERY_STORAGE_KEY = 'kymos.player.world-discovery.v1';

export type TitlePlayButtonId = 'nueva-partida' | 'continuar';

export interface TitleMenuPlayButtonModel {
  readonly id: TitlePlayButtonId;
  readonly label: string;
  readonly marker: string;
  readonly isPrimary: boolean;
  /** Deshabilitado nativamente (sin partida guardada para continuar). */
  readonly disabled: boolean;
  /** Bloqueado por ventana de mantenimiento activa (clickable para avisar al jugador). */
  readonly maintenanceBlocked: boolean;
  readonly tooltip: string;
}

export interface TitleMenuButtonsState {
  readonly hasSavedGame: boolean;
  readonly isMaintenanceActive: boolean;
  readonly order: readonly [TitlePlayButtonId, TitlePlayButtonId];
  readonly newAdventure: TitleMenuPlayButtonModel;
  readonly continueJourney: TitleMenuPlayButtonModel;
  readonly requiresOverwriteConfirmation: boolean;
}

/**
 * Calcula el estado, orden, etiquetas y bloqueos de los botones principales del menú
 * según exista o no una partida guardada (regla: 1 sola partida por jugador/email, #29 / T-038)
 * y si hay una ventana de mantenimiento activa (#28 / T-030).
 */
export function computeTitleMenuButtonsState(params: {
  hasSavedGame: boolean;
  isMaintenanceActive?: boolean;
}): TitleMenuButtonsState {
  const { hasSavedGame, isMaintenanceActive = false } = params;

  const order: readonly [TitlePlayButtonId, TitlePlayButtonId] = hasSavedGame
    ? ['continuar', 'nueva-partida']
    : ['nueva-partida', 'continuar'];

  const continueJourney: TitleMenuPlayButtonModel = {
    id: 'continuar',
    label: 'Continuar viaje',
    marker: hasSavedGame ? '✦' : '▸',
    isPrimary: hasSavedGame,
    disabled: !hasSavedGame,
    maintenanceBlocked: hasSavedGame && isMaintenanceActive,
    tooltip: !hasSavedGame
      ? 'Aún no tienes una partida iniciada. Elige «Iniciar aventura» para crear tu viajero.'
      : isMaintenanceActive
        ? 'Actualización de versión en progreso'
        : 'Retomar tu aventura actual en el valle de Kimawen',
  };

  const newAdventure: TitleMenuPlayButtonModel = {
    id: 'nueva-partida',
    label: hasSavedGame ? 'Iniciar nueva aventura' : 'Iniciar aventura',
    marker: hasSavedGame ? '↺' : '✦',
    isPrimary: !hasSavedGame,
    disabled: false,
    maintenanceBlocked: isMaintenanceActive,
    tooltip: isMaintenanceActive
      ? 'Actualización de versión en progreso'
      : hasSavedGame
        ? 'Comenzar desde cero (borrará tu partida y personaje actual)'
        : 'Comenzar una nueva aventura en el valle de Kimawen',
  };

  return {
    hasSavedGame,
    isMaintenanceActive,
    order,
    newAdventure,
    continueJourney,
    requiresOverwriteConfirmation: hasSavedGame,
  };
}

/**
 * Borra de forma limpia la partida local activa, su progreso de exploración en el mapa
 * y libera el nombre del personaje anterior para cumplir la regla de 1 sola partida por jugador.
 */
export function clearSavedAdventureLocalData(
  storage: StorageLike | null,
  previousProfile: PlayerCharacterProfile | null
): void {
  const profileStore = new CharacterProfileStore(storage);
  profileStore.clearActiveProfile();

  if (previousProfile?.name) {
    const nameRegistry = new CharacterNameRegistry({ storage });
    nameRegistry.releaseName(previousProfile.name);
  }

  if (!storage) return;
  try {
    if (storage.removeItem) {
      storage.removeItem(PLAYER_WORLD_DISCOVERY_STORAGE_KEY);
      storage.removeItem(LEGACY_PLAYER_WORLD_DISCOVERY_STORAGE_KEY);
    } else {
      storage.setItem(PLAYER_WORLD_DISCOVERY_STORAGE_KEY, '');
      storage.setItem(LEGACY_PLAYER_WORLD_DISCOVERY_STORAGE_KEY, '');
    }
  } catch {
    // Ignora si el almacenamiento está restringido
  }
}
