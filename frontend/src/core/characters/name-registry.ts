import type { StorageLike } from '../types';
import type { CharacterNameCheckResult, RemoteNameAvailabilityChecker } from './types';

export const CHARACTER_NAME_MIN_LENGTH = 3;
export const CHARACTER_NAME_MAX_LENGTH = 18;

const CHARACTER_NAMES_STORAGE_KEY = 'kimawen_character_names_v1';
const LEGACY_CHARACTER_NAMES_STORAGE_KEY = 'kymos_character_names_v1';

/**
 * Caracteres permitidos: letras (incluyendo acentos y ñ/ü), números, espacio interno,
 * guion (-) y apóstrofe ('). Debe empezar y terminar con letra o número.
 */
const ALLOWED_NAME_PATTERN = /^[\p{L}\p{N}](?:[\p{L}\p{N} '-]*[\p{L}\p{N}])?$/u;
const HAS_AT_LEAST_ONE_LETTER = /\p{L}/u;

const RESERVED_SYSTEM_NAMES = new Set<string>([
  'admin',
  'administrador',
  'moderador',
  'sistema',
  'soporte',
  'staff',
  'root',
  'null',
  'undefined',
  'kimawen',
  'gm',
]);

export function sanitizeCharacterName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

/**
 * Normaliza un nombre para comparaciones de unicidad insensibles a mayúsculas
 * (equivalente al índice PostgreSQL `UNIQUE (lower(name))` previsto en Kimawen-Backend `T-007`).
 */
export function normalizeCharacterName(raw: string): string {
  return sanitizeCharacterName(raw).normalize('NFKC').toLowerCase();
}

export function validateCharacterNameFormat(raw: string): CharacterNameCheckResult {
  const sanitized = sanitizeCharacterName(raw);
  const normalized = normalizeCharacterName(sanitized);

  if (sanitized.length === 0) {
    return {
      valid: false,
      available: false,
      code: 'empty',
      sanitized,
      normalized,
      message: 'Escribe un nombre para tu personaje.',
    };
  }

  if (sanitized.length < CHARACTER_NAME_MIN_LENGTH) {
    return {
      valid: false,
      available: false,
      code: 'too-short',
      sanitized,
      normalized,
      message: `El nombre debe tener al menos ${CHARACTER_NAME_MIN_LENGTH} caracteres.`,
    };
  }

  if (sanitized.length > CHARACTER_NAME_MAX_LENGTH) {
    return {
      valid: false,
      available: false,
      code: 'too-long',
      sanitized,
      normalized,
      message: `El nombre no puede superar ${CHARACTER_NAME_MAX_LENGTH} caracteres.`,
    };
  }

  if (!ALLOWED_NAME_PATTERN.test(sanitized) || !HAS_AT_LEAST_ONE_LETTER.test(sanitized)) {
    return {
      valid: false,
      available: false,
      code: 'invalid-chars',
      sanitized,
      normalized,
      message: 'Usa solo letras, números, espacios, guion o apóstrofe.',
    };
  }

  if (RESERVED_SYSTEM_NAMES.has(normalized)) {
    return {
      valid: false,
      available: false,
      code: 'reserved',
      sanitized,
      normalized,
      message: 'Ese nombre está reservado por el mundo de Kimawen.',
    };
  }

  return {
    valid: true,
    available: true,
    code: 'valid',
    sanitized,
    normalized,
    message: 'Nombre disponible.',
  };
}

export interface CharacterNameRegistryOptions {
  readonly storage?: StorageLike | null;
  readonly initialTakenNames?: readonly string[];
  readonly remoteChecker?: RemoteNameAvailabilityChecker | null;
}

/**
 * Servicio de validación y unicidad de nombres de personaje (sin DOM).
 * Opera localmente con persistencia en `StorageLike` durante `#006` y expone el
 * contrato asíncrono `remoteChecker` listo para conectarse a Kimawen-Backend (`T-007`).
 */
export class CharacterNameRegistry {
  private readonly storage: StorageLike | null;
  private readonly remoteChecker: RemoteNameAvailabilityChecker | null;
  private readonly takenMap = new Map<string, string>();

  constructor(options: CharacterNameRegistryOptions = {}) {
    this.storage = options.storage !== undefined ? options.storage : getBrowserStorage();
    this.remoteChecker = options.remoteChecker ?? null;

    if (options.initialTakenNames) {
      for (const name of options.initialTakenNames) {
        const sanitized = sanitizeCharacterName(name);
        const normalized = normalizeCharacterName(sanitized);
        if (normalized) {
          this.takenMap.set(normalized, sanitized);
        }
      }
    }

    this.loadFromStorage();
  }

  public checkFormat(rawName: string): CharacterNameCheckResult {
    return validateCharacterNameFormat(rawName);
  }

  public isTakenLocally(rawName: string): boolean {
    const normalized = normalizeCharacterName(rawName);
    return normalized.length > 0 && this.takenMap.has(normalized);
  }

  public async checkAvailability(rawName: string): Promise<CharacterNameCheckResult> {
    const formatCheck = validateCharacterNameFormat(rawName);
    if (!formatCheck.valid) {
      return formatCheck;
    }

    if (this.takenMap.has(formatCheck.normalized)) {
      return {
        ...formatCheck,
        valid: false,
        available: false,
        code: 'taken',
        message: 'Ese nombre ya pertenece a otro viajero. Prueba con otro o usa Aleatorio.',
      };
    }

    if (this.remoteChecker) {
      const availableRemotely = await this.remoteChecker(formatCheck.normalized);
      if (!availableRemotely) {
        return {
          ...formatCheck,
          valid: false,
          available: false,
          code: 'taken',
          message: 'Ese nombre ya pertenece a otro viajero. Prueba con otro o usa Aleatorio.',
        };
      }
    }

    return formatCheck;
  }

  public async registerName(rawName: string): Promise<CharacterNameCheckResult> {
    const availability = await this.checkAvailability(rawName);
    if (!availability.available) {
      return availability;
    }

    this.takenMap.set(availability.normalized, availability.sanitized);
    this.saveToStorage();
    return availability;
  }

  public releaseName(rawName: string): boolean {
    const normalized = normalizeCharacterName(rawName);
    const removed = this.takenMap.delete(normalized);
    if (removed) {
      this.saveToStorage();
    }
    return removed;
  }

  public getTakenNormalizedNames(): ReadonlySet<string> {
    return new Set(this.takenMap.keys());
  }

  public listRegisteredNames(): string[] {
    return Array.from(this.takenMap.values());
  }

  private loadFromStorage(): void {
    if (!this.storage) return;
    try {
      const raw =
        this.storage.getItem(CHARACTER_NAMES_STORAGE_KEY) ??
        this.storage.getItem(LEGACY_CHARACTER_NAMES_STORAGE_KEY);
      if (!raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;
      for (const item of parsed) {
        if (typeof item !== 'string') continue;
        const sanitized = sanitizeCharacterName(item);
        const normalized = normalizeCharacterName(sanitized);
        if (normalized) {
          this.takenMap.set(normalized, sanitized);
        }
      }
    } catch {
      // Ignora almacenamiento corrupto sin bloquear el juego
    }
  }

  private saveToStorage(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(
        CHARACTER_NAMES_STORAGE_KEY,
        JSON.stringify(Array.from(this.takenMap.values()))
      );
    } catch {
      // Ignora si el almacenamiento está restringido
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
