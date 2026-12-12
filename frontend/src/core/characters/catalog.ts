import rawCatalogData from './catalog-data.json';
import type {
  BaseSpeciesInfo,
  BaseSpeciesLatin,
  CharacterGender,
  CharacterGenderOption,
  CharacterSpeciesDefinition,
  CharacterStatKey,
  CharacterStatMetadata,
  CharacterStats,
  PlayerCharacterProfile,
} from './types';
import { normalizeCharacterName, sanitizeCharacterName } from './name-registry';

/** Presupuesto fijo e inmutable de puntos base repartidos entre los 8 atributos. */
export const CHARACTER_STAT_BUDGET = 25;

/** Rango permitido por atributo individual al crear un personaje base. */
export const MIN_BASE_STAT_VALUE = 1;
export const MAX_BASE_STAT_VALUE = 6;

export const CHARACTER_STAT_LIST: readonly CharacterStatMetadata[] = [
  {
    key: 'fuerza',
    label: 'Fuerza',
    shortLabel: 'FUE',
    description: 'Combate cuerpo a cuerpo, carga y eficacia al talar o minar.',
  },
  {
    key: 'agilidad',
    label: 'Agilidad',
    shortLabel: 'AGI',
    description: 'Velocidad de desplazamiento, esquive y eficiencia al explorar.',
  },
  {
    key: 'inteligencia',
    label: 'Inteligencia',
    shortLabel: 'INT',
    description: 'Potencia mágica, reserva de maná y recetas o hechizos complejos.',
  },
  {
    key: 'resistencia',
    label: 'Resistencia',
    shortLabel: 'RES',
    description: 'Salud, defensa física y aguante en jornadas largas.',
  },
  {
    key: 'destreza',
    label: 'Destreza',
    shortLabel: 'DES',
    description: 'Rapidez agrícola, precisión en pesca y calidad en artesanía fina.',
  },
  {
    key: 'carisma',
    label: 'Carisma',
    shortLabel: 'CAR',
    description: 'Mejores precios de comercio, reputación y afinidad con NPCs.',
  },
  {
    key: 'suerte',
    label: 'Suerte',
    shortLabel: 'SUE',
    description: 'Probabilidad de hallazgos raros y eventos críticos favorables.',
  },
  {
    key: 'energia',
    label: 'Energía',
    shortLabel: 'ENE',
    description: 'Reserva diaria de acciones antes de necesitar descanso o comida.',
  },
] as const;

export const CHARACTER_GENDERS: readonly CharacterGenderOption[] = [
  { id: 'femenino', label: 'Femenino', shortLabel: 'Fem.' },
  { id: 'masculino', label: 'Masculino', shortLabel: 'Masc.' },
  { id: 'no-binario', label: 'No binario', shortLabel: 'Neutro' },
] as const;

/** Las 9 especies base de la matriz 9×9 de Kimawen (nomenclatura latina oficial). */
export const BASE_SPECIES_LATIN_INFO: Readonly<Record<BaseSpeciesLatin, BaseSpeciesInfo>> = {
  Vulpes: { latinName: 'Vulpes', commonName: 'Zorro', archetype: 'Explorador astuto' },
  Felis: { latinName: 'Felis', commonName: 'Gato', archetype: 'Combatiente ágil' },
  Procyon: { latinName: 'Procyon', commonName: 'Mapache', archetype: 'Comerciante y artesano' },
  Bubo: { latinName: 'Bubo', commonName: 'Búho', archetype: 'Mago y vigía aéreo' },
  Hydrochoerus: {
    latinName: 'Hydrochoerus',
    commonName: 'Carpincho',
    archetype: 'Agricultor y diplomático',
  },
  Ursus: { latinName: 'Ursus', commonName: 'Oso', archetype: 'Guardián robusto' },
  Meles: { latinName: 'Meles', commonName: 'Tejón', archetype: 'Excavador resistente' },
  Castor: { latinName: 'Castor', commonName: 'Castor', archetype: 'Constructor fluvial' },
  Cervus: { latinName: 'Cervus', commonName: 'Ciervo', archetype: 'Mago natural veloz' },
};

/**
 * Catálogo cerrado y pre-diseñado de personajes jugables de Kimawen, cargado desde
 * `catalog-data.json` (fuente única compartida con el Editor Dev de Personajes y Stats).
 * Todos comienzan con la misma túnica inicial básica de lino y cinturón de cuerda;
 * los 8 atributos base son inmutables y suman exactamente `CHARACTER_STAT_BUDGET` (25).
 */
const liveCharacterCatalog: CharacterSpeciesDefinition[] = (
  rawCatalogData as unknown as CharacterSpeciesDefinition[]
).map((entry) => cloneCharacterSpecies(entry));

export const CHARACTER_CATALOG: readonly CharacterSpeciesDefinition[] = liveCharacterCatalog;

export interface CharacterValidationResult {
  readonly valid: boolean;
  readonly statSum: number;
  readonly errors: readonly string[];
}

export function cloneCharacterSpecies(
  entry: CharacterSpeciesDefinition
): CharacterSpeciesDefinition {
  const parents: readonly [BaseSpeciesLatin] | readonly [BaseSpeciesLatin, BaseSpeciesLatin] =
    entry.parentSpecies.length === 2
      ? [entry.parentSpecies[0], entry.parentSpecies[1]]
      : [entry.parentSpecies[0]];

  return {
    ...entry,
    parentSpecies: parents,
    baseStats: { ...entry.baseStats },
    ...(entry.faceRig
      ? {
          faceRig: {
            front: { ...entry.faceRig.front },
            side: { ...entry.faceRig.side },
          },
        }
      : {}),
  };
}

export function validateCharacterSpeciesEntry(
  entry: CharacterSpeciesDefinition
): CharacterValidationResult {
  const errors: string[] = [];
  if (!entry.id.trim()) {
    errors.push('El identificador (id) es obligatorio.');
  }
  if (!entry.latinName.trim()) {
    errors.push('El nombre en latín es obligatorio.');
  }
  if (!entry.commonName.trim()) {
    errors.push('El nombre común es obligatorio.');
  }
  if (!entry.archetype.trim()) {
    errors.push('El arquetipo es obligatorio.');
  }

  let statSum = 0;
  for (const meta of CHARACTER_STAT_LIST) {
    const val = entry.baseStats[meta.key];
    if (!Number.isInteger(val) || val < MIN_BASE_STAT_VALUE || val > MAX_BASE_STAT_VALUE) {
      errors.push(
        `${meta.label} debe ser un entero entre ${MIN_BASE_STAT_VALUE} y ${MAX_BASE_STAT_VALUE}.`
      );
    }
    statSum += Number.isFinite(val) ? val : 0;
  }

  if (statSum !== CHARACTER_STAT_BUDGET) {
    const diff = statSum - CHARACTER_STAT_BUDGET;
    errors.push(
      diff > 0
        ? `Sobran ${diff} punto(s) de atributo (${statSum}/${CHARACTER_STAT_BUDGET}).`
        : `Faltan ${Math.abs(diff)} punto(s) de atributo (${statSum}/${CHARACTER_STAT_BUDGET}).`
    );
  }

  return {
    valid: errors.length === 0,
    statSum,
    errors,
  };
}

export function getCharacterCatalog(): readonly CharacterSpeciesDefinition[] {
  return liveCharacterCatalog;
}

export function applyCharacterCatalogUpdates(
  nextCatalog: readonly CharacterSpeciesDefinition[]
): void {
  if (nextCatalog.length === 0) {
    throw new Error('El catálogo de personajes no puede quedar vacío.');
  }
  for (const entry of nextCatalog) {
    const check = validateCharacterSpeciesEntry(entry);
    if (!check.valid) {
      throw new Error(`Personaje inválido (${entry.latinName || entry.id}): ${check.errors[0]}`);
    }
  }
  liveCharacterCatalog.splice(
    0,
    liveCharacterCatalog.length,
    ...nextCatalog.map((entry) => cloneCharacterSpecies(entry))
  );
}

export function sumCharacterStats(stats: CharacterStats): number {
  let total = 0;
  for (const meta of CHARACTER_STAT_LIST) {
    total += stats[meta.key];
  }
  return total;
}

export function getStatValue(stats: CharacterStats, key: CharacterStatKey): number {
  return stats[key];
}

export function getPlayableCharacters(): readonly CharacterSpeciesDefinition[] {
  return CHARACTER_CATALOG.filter((entry) => entry.playable && entry.spriteSheetUrl !== null);
}

export function getCharacterSpeciesById(id: string): CharacterSpeciesDefinition | undefined {
  return CHARACTER_CATALOG.find((entry) => entry.id === id);
}

export function getDefaultPlayableCharacter(): CharacterSpeciesDefinition {
  const playable = getPlayableCharacters();
  if (playable.length === 0) {
    throw new Error('No hay especies jugables registradas en CHARACTER_CATALOG.');
  }
  return playable[0];
}

export function getGenderLabel(gender: CharacterGender): string {
  return CHARACTER_GENDERS.find((option) => option.id === gender)?.label ?? 'No binario';
}

export function createPlayerCharacterProfile(input: {
  name: string;
  gender: CharacterGender;
  speciesId: string;
  createdAt?: string;
}): PlayerCharacterProfile {
  const species = getCharacterSpeciesById(input.speciesId);
  if (!species || !species.playable || !species.spriteSheetUrl || !species.portraitUrl) {
    throw new Error(`La especie "${input.speciesId}" no está disponible como personaje jugable.`);
  }

  const sanitizedName = sanitizeCharacterName(input.name);
  const normalizedName = normalizeCharacterName(sanitizedName);
  const createdAt = input.createdAt ?? new Date().toISOString();

  return {
    id: `char_${species.id}_${normalizedName.replace(/[^a-z0-9]+/g, '-')}`,
    name: sanitizedName,
    normalizedName,
    gender: input.gender,
    speciesId: species.id,
    latinSpeciesName: species.latinName,
    commonSpeciesName: species.commonName,
    spriteSheetUrl: species.spriteSheetUrl,
    portraitUrl: species.portraitUrl,
    baseStats: { ...species.baseStats },
    ...(species.faceRig
      ? {
          faceRig: {
            front: { ...species.faceRig.front },
            side: { ...species.faceRig.side },
          },
        }
      : {}),
    createdAt,
  };
}
