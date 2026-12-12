import {
  BASE_SPECIES_LATIN_INFO,
  type BaseSpeciesLatin,
  type CharacterSpeciesDefinition,
} from '../../core/characters';

/** Orden canónico de las 9 especies base según `docs/biblia-de-personajes.md`. */
export const MATRIX_BASE_SPECIES_ORDER: readonly BaseSpeciesLatin[] = [
  'Vulpes',
  'Felis',
  'Procyon',
  'Bubo',
  'Hydrochoerus',
  'Ursus',
  'Meles',
  'Castor',
  'Cervus',
] as const;

/**
 * Nombres latinos oficiales (con prioridad eufónica) de los 36 híbridos simétricos,
 * indexados por el par ordenado según `MATRIX_BASE_SPECIES_ORDER` (`A|B`).
 */
const CANONICAL_HYBRID_LATIN_NAMES: Readonly<Record<string, string>> = {
  // Grupo A — Vulpes
  'Vulpes|Felis': 'Vulpes-Felis',
  'Vulpes|Procyon': 'Vulpes-Procyon',
  'Vulpes|Bubo': 'Vulpes-Bubo',
  'Vulpes|Hydrochoerus': 'Vulpes-Hydrochoerus',
  'Vulpes|Ursus': 'Ursus-Vulpes',
  'Vulpes|Meles': 'Vulpes-Meles',
  'Vulpes|Castor': 'Vulpes-Castor',
  'Vulpes|Cervus': 'Vulpes-Cervus',
  // Grupo B — Felis
  'Felis|Procyon': 'Felis-Procyon',
  'Felis|Bubo': 'Felis-Bubo',
  'Felis|Hydrochoerus': 'Felis-Hydrochoerus',
  'Felis|Ursus': 'Felis-Ursus',
  'Felis|Meles': 'Felis-Meles',
  'Felis|Castor': 'Felis-Castor',
  'Felis|Cervus': 'Felis-Cervus',
  // Grupo C — Procyon
  'Procyon|Bubo': 'Procyon-Bubo',
  'Procyon|Hydrochoerus': 'Procyon-Hydrochoerus',
  'Procyon|Ursus': 'Ursus-Procyon',
  'Procyon|Meles': 'Meles-Procyon',
  'Procyon|Castor': 'Castor-Procyon',
  'Procyon|Cervus': 'Cervus-Procyon',
  // Grupo D — Restantes
  'Bubo|Hydrochoerus': 'Bubo-Hydrochoerus',
  'Bubo|Ursus': 'Ursus-Bubo',
  'Bubo|Meles': 'Meles-Bubo',
  'Bubo|Castor': 'Castor-Bubo',
  'Bubo|Cervus': 'Cervus-Bubo',
  'Hydrochoerus|Ursus': 'Ursus-Hydrochoerus',
  'Hydrochoerus|Meles': 'Meles-Hydrochoerus',
  'Hydrochoerus|Castor': 'Castor-Hydrochoerus',
  'Hydrochoerus|Cervus': 'Cervus-Hydrochoerus',
  'Ursus|Meles': 'Ursus-Meles',
  'Ursus|Castor': 'Ursus-Castor',
  'Ursus|Cervus': 'Ursus-Cervus',
  'Meles|Castor': 'Meles-Castor',
  'Meles|Cervus': 'Meles-Cervus',
  'Castor|Cervus': 'Castor-Cervus',
};

export interface SpeciesMatrixCell {
  readonly rowSpecies: BaseSpeciesLatin;
  readonly colSpecies: BaseSpeciesLatin;
  readonly isPure: boolean;
  readonly isMirrorLower: boolean;
  readonly canonicalKey: string;
  readonly proposedLatinName: string;
  readonly proposedCommonName: string;
  readonly catalogEntry: CharacterSpeciesDefinition | null;
}

export function getCanonicalPairKey(a: BaseSpeciesLatin, b: BaseSpeciesLatin): string {
  if (a === b) return a;
  const idxA = MATRIX_BASE_SPECIES_ORDER.indexOf(a);
  const idxB = MATRIX_BASE_SPECIES_ORDER.indexOf(b);
  return idxA <= idxB ? `${a}|${b}` : `${b}|${a}`;
}

export function getProposedLatinName(a: BaseSpeciesLatin, b: BaseSpeciesLatin): string {
  if (a === b) return a;
  const key = getCanonicalPairKey(a, b);
  return CANONICAL_HYBRID_LATIN_NAMES[key] ?? `${a}-${b}`;
}

export function getProposedCommonName(a: BaseSpeciesLatin, b: BaseSpeciesLatin): string {
  const infoA = BASE_SPECIES_LATIN_INFO[a];
  if (a === b) return `${infoA.commonName} (Puro)`;
  const infoB = BASE_SPECIES_LATIN_INFO[b];
  return `${infoA.commonName} + ${infoB.commonName}`;
}

/**
 * Busca la entrada del catálogo correspondiente a una pareja de especies base
 * sin importar el orden (`A+B` equivale a `B+A`).
 */
export function findCatalogEntryForPair(
  catalog: readonly CharacterSpeciesDefinition[],
  a: BaseSpeciesLatin,
  b: BaseSpeciesLatin
): CharacterSpeciesDefinition | null {
  const targetKey = getCanonicalPairKey(a, b);
  for (const entry of catalog) {
    const parents = entry.parentSpecies;
    const entryKey =
      parents.length === 1
        ? parents[0]
        : getCanonicalPairKey(parents[0], parents[1]);
    if (entryKey === targetKey) {
      return entry;
    }
  }
  return null;
}

export function buildSpeciesMatrix(
  catalog: readonly CharacterSpeciesDefinition[]
): SpeciesMatrixCell[][] {
  return MATRIX_BASE_SPECIES_ORDER.map((rowSpecies, rowIndex) =>
    MATRIX_BASE_SPECIES_ORDER.map((colSpecies, colIndex) => {
      const isPure = rowIndex === colIndex;
      const isMirrorLower = rowIndex > colIndex;
      return {
        rowSpecies,
        colSpecies,
        isPure,
        isMirrorLower,
        canonicalKey: getCanonicalPairKey(rowSpecies, colSpecies),
        proposedLatinName: getProposedLatinName(rowSpecies, colSpecies),
        proposedCommonName: getProposedCommonName(rowSpecies, colSpecies),
        catalogEntry: findCatalogEntryForPair(catalog, rowSpecies, colSpecies),
      };
    })
  );
}

/**
 * Crea una ficha borrador válida (25 pts equilibrados, `playable: false` hasta tener arte)
 * para cualquier especie pura o híbrida de la Matriz 9×9.
 */
export function createDraftSpeciesEntryFromPair(
  a: BaseSpeciesLatin,
  b: BaseSpeciesLatin
): CharacterSpeciesDefinition {
  const latinName = getProposedLatinName(a, b);
  const id = latinName.toLowerCase();
  const commonName =
    a === b
      ? BASE_SPECIES_LATIN_INFO[a].commonName
      : `${BASE_SPECIES_LATIN_INFO[a].commonName}-${BASE_SPECIES_LATIN_INFO[b].commonName}`;
  const parentSpecies: readonly [BaseSpeciesLatin] | readonly [BaseSpeciesLatin, BaseSpeciesLatin] =
    a === b ? [a] : [a, b];

  return {
    id,
    latinName,
    commonName,
    parentSpecies,
    archetype:
      a === b
        ? BASE_SPECIES_LATIN_INFO[a].archetype
        : `${BASE_SPECIES_LATIN_INFO[a].archetype} · ${BASE_SPECIES_LATIN_INFO[b].archetype}`,
    description: `Ficha inicial de ${latinName} (${commonName}). Pendiente de arte Soft Pixel Art y ajuste fino de atributos.`,
    playable: false,
    spriteSheetUrl: null,
    portraitUrl: null,
    accentColor: '#c98e42',
    baseStats: {
      fuerza: 3,
      agilidad: 3,
      inteligencia: 3,
      resistencia: 3,
      destreza: 3,
      carisma: 3,
      suerte: 3,
      energia: 4,
    },
  };
}

export type DevCatalogKindFilter = 'all' | 'playable' | 'hidden' | 'hybrids' | 'pure';

export interface DevCatalogFilterState {
  readonly searchQuery: string;
  readonly kind: DevCatalogKindFilter;
  readonly parentSpecies: BaseSpeciesLatin | 'all';
}

/**
 * Filtra el catálogo del Editor Dev por búsqueda libre, tipo/visibilidad y especie base.
 */
export function filterDevCharacterCatalog(
  catalog: readonly CharacterSpeciesDefinition[],
  filter: DevCatalogFilterState
): CharacterSpeciesDefinition[] {
  const query = filter.searchQuery.trim().toLowerCase();

  return catalog.filter((entry) => {
    if (filter.kind === 'playable' && !entry.playable) return false;
    if (filter.kind === 'hidden' && entry.playable) return false;
    if (filter.kind === 'hybrids' && entry.parentSpecies.length !== 2) return false;
    if (filter.kind === 'pure' && entry.parentSpecies.length !== 1) return false;

    if (
      filter.parentSpecies !== 'all' &&
      !entry.parentSpecies.includes(filter.parentSpecies)
    ) {
      return false;
    }

    if (query) {
      const haystack = `${entry.latinName} ${entry.commonName} ${entry.archetype}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}
