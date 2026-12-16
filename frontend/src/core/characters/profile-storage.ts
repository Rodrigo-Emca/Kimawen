import type { StorageLike } from '../types';
import type { CharacterGender, PlayerCharacterProfile } from './types';
import { createPlayerCharacterProfile, getCharacterSpeciesById } from './catalog';

const ACTIVE_CHARACTER_STORAGE_KEY = 'kimawen_active_character_v1';
const LEGACY_ACTIVE_CHARACTER_STORAGE_KEY = 'kymos_active_character_v1';

const VALID_GENDERS = new Set<CharacterGender>(['femenino', 'masculino', 'no-binario']);

/**
 * Almacén desacoplado (sin DOM) del perfil activo del personaje elegido al iniciar aventura.
 */
export class CharacterProfileStore {
  private readonly storage: StorageLike | null;

  constructor(storage: StorageLike | null = getBrowserStorage()) {
    this.storage = storage;
  }

  public saveActiveProfile(profile: PlayerCharacterProfile): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(ACTIVE_CHARACTER_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // Ignora si el almacenamiento está restringido
    }
  }

  public loadActiveProfile(): PlayerCharacterProfile | null {
    if (!this.storage) return null;
    try {
      const raw =
        this.storage.getItem(ACTIVE_CHARACTER_STORAGE_KEY) ??
        this.storage.getItem(LEGACY_ACTIVE_CHARACTER_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      const rec = parsed as Record<string, unknown>;

      if (
        typeof rec.name !== 'string' ||
        typeof rec.speciesId !== 'string' ||
        typeof rec.gender !== 'string' ||
        !VALID_GENDERS.has(rec.gender as CharacterGender)
      ) {
        return null;
      }

      const species = getCharacterSpeciesById(rec.speciesId);
      if (!species || !species.playable) {
        return null;
      }

      return createPlayerCharacterProfile({
        name: rec.name,
        gender: rec.gender as CharacterGender,
        speciesId: rec.speciesId,
        createdAt: typeof rec.createdAt === 'string' ? rec.createdAt : undefined,
      });
    } catch {
      return null;
    }
  }

  public clearActiveProfile(): void {
    if (!this.storage) return;
    try {
      if (this.storage.removeItem) {
        this.storage.removeItem(ACTIVE_CHARACTER_STORAGE_KEY);
        this.storage.removeItem(LEGACY_ACTIVE_CHARACTER_STORAGE_KEY);
      } else {
        this.storage.setItem(ACTIVE_CHARACTER_STORAGE_KEY, '');
        this.storage.setItem(LEGACY_ACTIVE_CHARACTER_STORAGE_KEY, '');
      }
    } catch {
      // Ignora errores de almacenamiento restringido
    }
  }
}

function getBrowserStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}
