export type CharacterStatKey =
  | 'fuerza'
  | 'agilidad'
  | 'inteligencia'
  | 'resistencia'
  | 'destreza'
  | 'carisma'
  | 'suerte'
  | 'energia';

export type CharacterStats = Readonly<Record<CharacterStatKey, number>>;

export interface CharacterStatMetadata {
  readonly key: CharacterStatKey;
  readonly label: string;
  readonly shortLabel: string;
  readonly description: string;
}

export type CharacterGender = 'femenino' | 'masculino' | 'no-binario';

export interface CharacterGenderOption {
  readonly id: CharacterGender;
  readonly label: string;
  readonly shortLabel: string;
}

export type BaseSpeciesLatin =
  | 'Vulpes'
  | 'Felis'
  | 'Procyon'
  | 'Bubo'
  | 'Hydrochoerus'
  | 'Ursus'
  | 'Meles'
  | 'Castor'
  | 'Cervus';

export interface BaseSpeciesInfo {
  readonly latinName: BaseSpeciesLatin;
  readonly commonName: string;
  readonly archetype: string;
}

export interface CharacterFaceRig {
  readonly front: {
    readonly eyeLeftX: number;
    readonly eyeRightX: number;
    readonly eyeY: number;
    readonly eyeWidth: number;
    readonly eyeHeight: number;
    readonly mouthX: number;
    readonly mouthY: number;
    readonly isBeak?: boolean;
  };
  readonly side: {
    readonly eyeX: number;
    readonly eyeY: number;
    readonly eyeWidth: number;
    readonly eyeHeight: number;
    readonly mouthX: number;
    readonly mouthY: number;
    readonly isBeak?: boolean;
  };
}

export interface CharacterSpeciesDefinition {
  readonly id: string;
  readonly latinName: string;
  readonly commonName: string;
  readonly parentSpecies: readonly [BaseSpeciesLatin] | readonly [BaseSpeciesLatin, BaseSpeciesLatin];
  readonly archetype: string;
  readonly description: string;
  readonly playable: boolean;
  readonly spriteSheetUrl: string | null;
  readonly portraitUrl: string | null;
  readonly accentColor: string;
  readonly baseStats: CharacterStats;
  readonly faceRig?: CharacterFaceRig;
}

export interface PlayerCharacterProfile {
  readonly id: string;
  readonly name: string;
  readonly normalizedName: string;
  readonly gender: CharacterGender;
  readonly speciesId: string;
  readonly latinSpeciesName: string;
  readonly commonSpeciesName: string;
  readonly spriteSheetUrl: string;
  readonly portraitUrl: string;
  readonly baseStats: CharacterStats;
  readonly faceRig?: CharacterFaceRig;
  readonly createdAt: string;
}

export type CharacterNameValidationCode =
  | 'valid'
  | 'empty'
  | 'too-short'
  | 'too-long'
  | 'invalid-chars'
  | 'reserved'
  | 'taken';

export interface CharacterNameCheckResult {
  readonly valid: boolean;
  readonly available: boolean;
  readonly code: CharacterNameValidationCode;
  readonly sanitized: string;
  readonly normalized: string;
  readonly message: string;
}

/**
 * Contrato asíncrono preparado para conectar con Kimawen-Backend (`T-007`: índice
 * PostgreSQL `UNIQUE (lower(name))`) sin cambiar la UI ni la lógica de validación.
 * Devuelve `true` si el nombre está disponible globalmente y `false` si ya existe.
 */
export type RemoteNameAvailabilityChecker = (normalizedName: string) => Promise<boolean>;
