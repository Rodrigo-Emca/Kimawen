import type { CharacterGender } from './types';
import { normalizeCharacterName } from './name-registry';

const FEMININE_NAMES: readonly string[] = [
  'Alba',
  'Lira',
  'Naiara',
  'Brisa',
  'Elowen',
  'Senda',
  'Miel',
  'Vela',
  'Nora',
  'Kira',
  'Talia',
  'Aura',
  'Yara',
  'Fiora',
  'Nieve',
  'Clover',
  'Selva',
  'Dalia',
  'Luma',
  'Ona',
];

const MASCULINE_NAMES: readonly string[] = [
  'Rowan',
  'Tilo',
  'Bram',
  'Orin',
  'Milo',
  'Gael',
  'Bardo',
  'Lior',
  'Ciro',
  'Nilo',
  'Alden',
  'Faro',
  'Soren',
  'Kael',
  'Eron',
  'Beno',
  'Lupo',
  'Tadeo',
  'Arlo',
  'Oren',
];

const NEUTRAL_NAMES: readonly string[] = [
  'Brote',
  'Risco',
  'Calma',
  'Musgo',
  'Solis',
  'Aurel',
  'Savia',
  'Viento',
  'Nube',
  'Lumen',
  'Trigo',
  'Canto',
  'Ámbar',
  'Céfiro',
  'Río',
  'Ocaso',
  'Boreal',
  'Lino',
  'Folio',
  'Pino',
];

const FALLBACK_PREFIXES: readonly string[] = [
  'Al',
  'Bri',
  'Ce',
  'Do',
  'El',
  'Fa',
  'Gi',
  'Ka',
  'Li',
  'Ma',
  'No',
  'Or',
  'Ro',
  'Sa',
  'Ti',
  'Va',
];

const FALLBACK_MIDDLES: readonly string[] = [
  'la',
  'le',
  'lo',
  'mi',
  'na',
  'ra',
  'ri',
  'se',
  'ta',
  've',
];

const FALLBACK_SUFFIXES_BY_GENDER: Readonly<Record<CharacterGender, readonly string[]>> = {
  femenino: ['ra', 'na', 'la', 'sa', 'ia', 'el'],
  masculino: ['an', 'en', 'or', 'io', 'on', 'el'],
  'no-binario': ['is', 'el', 'ar', 'en', 'il', 'oa'],
};

export interface RandomNameGeneratorOptions {
  readonly gender?: CharacterGender;
  readonly excludeNormalized?: ReadonlySet<string>;
  readonly rng?: () => number;
}

function pickRandom<T>(items: readonly T[], rng: () => number): T {
  const index = Math.floor(Math.max(0, Math.min(0.9999999, rng())) * items.length);
  return items[index];
}

function getPreferredPool(gender?: CharacterGender): readonly string[] {
  if (gender === 'femenino') {
    return [...FEMININE_NAMES, ...NEUTRAL_NAMES];
  }
  if (gender === 'masculino') {
    return [...MASCULINE_NAMES, ...NEUTRAL_NAMES];
  }
  return [...NEUTRAL_NAMES, ...FEMININE_NAMES, ...MASCULINE_NAMES];
}

/**
 * Genera un nombre aleatorio de fantasía acogedora acorde al tono literario de Kimawen,
 * evitando cualquier nombre ya registrado o recientemente sugerido.
 */
export function generateRandomCharacterName(options: RandomNameGeneratorOptions = {}): string {
  const rng = options.rng ?? Math.random;
  const excluded = options.excludeNormalized ?? new Set<string>();
  const preferredPool = getPreferredPool(options.gender);

  const availableCurated = preferredPool.filter(
    (candidate) => !excluded.has(normalizeCharacterName(candidate))
  );

  if (availableCurated.length > 0) {
    return pickRandom(availableCurated, rng);
  }

  // Respaldo melódico por sílabas si todo el catálogo curado ya fue usado
  const gender: CharacterGender = options.gender ?? 'no-binario';
  const suffixes = FALLBACK_SUFFIXES_BY_GENDER[gender];
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const candidate = `${pickRandom(FALLBACK_PREFIXES, rng)}${pickRandom(FALLBACK_MIDDLES, rng)}${pickRandom(suffixes, rng)}`;
    if (!excluded.has(normalizeCharacterName(candidate))) {
      return candidate;
    }
  }

  // Garantía de salida única incluso ante saturación extrema
  const base = pickRandom(FALLBACK_PREFIXES, rng) + pickRandom(FALLBACK_MIDDLES, rng);
  for (let suffixNum = 2; suffixNum < 9999; suffixNum += 1) {
    const candidate = `${base}${suffixNum}`;
    if (!excluded.has(normalizeCharacterName(candidate))) {
      return candidate;
    }
  }

  return 'Viajero';
}
