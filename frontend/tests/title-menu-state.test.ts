import { describe, expect, it } from 'vitest';
import {
  CharacterNameRegistry,
  CharacterProfileStore,
  createPlayerCharacterProfile,
  getDefaultPlayableCharacter,
} from '../src/core/characters';
import {
  PLAYER_WORLD_DISCOVERY_STORAGE_KEY,
  clearSavedAdventureLocalData,
  computeTitleMenuButtonsState,
} from '../src/core/services/title-menu-state';
import type { StorageLike } from '../src/core/types';

function createMemoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('Menú principal inteligente y límite de 1 partida por jugador (#29 / T-038)', () => {
  it('sin partida guardada: muestra Iniciar aventura primero y Continuar viaje deshabilitado', () => {
    const state = computeTitleMenuButtonsState({ hasSavedGame: false });

    expect(state.order).toEqual(['nueva-partida', 'continuar']);
    expect(state.newAdventure.label).toBe('Iniciar aventura');
    expect(state.newAdventure.isPrimary).toBe(true);
    expect(state.newAdventure.disabled).toBe(false);
    expect(state.continueJourney.label).toBe('Continuar viaje');
    expect(state.continueJourney.isPrimary).toBe(false);
    expect(state.continueJourney.disabled).toBe(true);
    expect(state.requiresOverwriteConfirmation).toBe(false);
  });

  it('con partida guardada: sube Continuar viaje al 1.er lugar y renombra el 2.º a Iniciar nueva aventura', () => {
    const state = computeTitleMenuButtonsState({ hasSavedGame: true });

    expect(state.order).toEqual(['continuar', 'nueva-partida']);
    expect(state.continueJourney.label).toBe('Continuar viaje');
    expect(state.continueJourney.isPrimary).toBe(true);
    expect(state.continueJourney.disabled).toBe(false);
    expect(state.newAdventure.label).toBe('Iniciar nueva aventura');
    expect(state.newAdventure.isPrimary).toBe(false);
    expect(state.newAdventure.disabled).toBe(false);
    expect(state.requiresOverwriteConfirmation).toBe(true);
  });

  it('durante ventana de mantenimiento activa: marca los botones activos como bloqueados sin perder el orden', () => {
    const withSave = computeTitleMenuButtonsState({
      hasSavedGame: true,
      isMaintenanceActive: true,
    });
    expect(withSave.order).toEqual(['continuar', 'nueva-partida']);
    expect(withSave.continueJourney.maintenanceBlocked).toBe(true);
    expect(withSave.newAdventure.maintenanceBlocked).toBe(true);
    expect(withSave.continueJourney.tooltip).toBe('Actualización de versión en progreso');
    expect(withSave.newAdventure.tooltip).toBe('Actualización de versión en progreso');

    const withoutSave = computeTitleMenuButtonsState({
      hasSavedGame: false,
      isMaintenanceActive: true,
    });
    expect(withoutSave.continueJourney.disabled).toBe(true);
    expect(withoutSave.continueJourney.maintenanceBlocked).toBe(false);
    expect(withoutSave.newAdventure.maintenanceBlocked).toBe(true);
  });

  it('borra completamente el perfil anterior, el mapa descubierto y libera el nombre al confirmar nueva aventura', async () => {
    const storage = createMemoryStorage();
    const profileStore = new CharacterProfileStore(storage);
    const nameRegistry = new CharacterNameRegistry({ storage });

    const profile = createPlayerCharacterProfile({
      name: 'Alder',
      gender: 'masculino',
      speciesId: getDefaultPlayableCharacter().id,
    });

    profileStore.saveActiveProfile(profile);
    await nameRegistry.registerName('Alder');
    storage.setItem(PLAYER_WORLD_DISCOVERY_STORAGE_KEY, JSON.stringify({ discovered: ['p-1'] }));

    expect(profileStore.loadActiveProfile()?.name).toBe('Alder');
    expect((await new CharacterNameRegistry({ storage }).checkAvailability('Alder')).available).toBe(
      false
    );

    clearSavedAdventureLocalData(storage, profile);

    expect(profileStore.loadActiveProfile()).toBeNull();
    expect(storage.getItem(PLAYER_WORLD_DISCOVERY_STORAGE_KEY)).toBeNull();
    expect((await new CharacterNameRegistry({ storage }).checkAvailability('Alder')).available).toBe(
      true
    );
  });
});
