import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { StorageLike } from '../src/core/types';
import {
  MATRIX_BASE_SPECIES_ORDER,
  buildSpeciesMatrix,
  createDraftSpeciesEntryFromPair,
  filterDevCharacterCatalog,
  findCatalogEntryForPair,
} from '../src/ui/dev-editor/dev-species-matrix';
import {
  BASE_SPECIES_LATIN_INFO,
  CHARACTER_CATALOG,
  CHARACTER_GENDERS,
  CHARACTER_NAME_MAX_LENGTH,
  CHARACTER_NAME_MIN_LENGTH,
  CHARACTER_STAT_BUDGET,
  CHARACTER_STAT_LIST,
  CharacterNameRegistry,
  CharacterProfileStore,
  EQUIPMENT_EXTRA_STAT_MAX,
  MAX_BASE_STAT_VALUE,
  MIN_BASE_STAT_VALUE,
  NATURAL_STAT_MAX,
  applyCharacterCatalogUpdates,
  cloneCharacterSpecies,
  computeActivityBonuses,
  computeEffectiveStats,
  createPlayerCharacterProfile,
  createStarterEquipmentState,
  equipItemFromBag,
  generateRandomCharacterName,
  getCharacterCatalog,
  getCharacterSpeciesById,
  getDefaultPlayableCharacter,
  getGenderLabel,
  getPlayableCharacters,
  normalizeCharacterName,
  sanitizeCharacterName,
  sumCharacterStats,
  unequipSlotToBag,
  validateCharacterNameFormat,
  validateCharacterSpeciesEntry,
} from '../src/core/characters';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

describe('characters core — catálogo latino y 8 stats base', () => {
  it('define las 9 especies base en latín y los 8 atributos definitivos', () => {
    expect(Object.keys(BASE_SPECIES_LATIN_INFO)).toHaveLength(9);
    expect(CHARACTER_STAT_LIST).toHaveLength(8);
    expect(CHARACTER_GENDERS.map((g) => g.id)).toEqual(['femenino', 'masculino', 'no-binario']);
  });

  it('mantiene presupuesto exacto de 25 puntos y rangos válidos en todas las especies', () => {
    expect(CHARACTER_CATALOG.length).toBeGreaterThanOrEqual(3);

    const ids = new Set<string>();
    const latinNames = new Set<string>();

    for (const species of CHARACTER_CATALOG) {
      expect(ids.has(species.id)).toBe(false);
      expect(latinNames.has(species.latinName)).toBe(false);
      ids.add(species.id);
      latinNames.add(species.latinName);

      expect(sumCharacterStats(species.baseStats)).toBe(CHARACTER_STAT_BUDGET);
      for (const meta of CHARACTER_STAT_LIST) {
        const value = species.baseStats[meta.key];
        expect(value).toBeGreaterThanOrEqual(MIN_BASE_STAT_VALUE);
        expect(value).toBeLessThanOrEqual(MAX_BASE_STAT_VALUE);
      }
    }
  });

  it('expone los personajes híbridos jugables con assets PNG reales en public/', () => {
    const playable = getPlayableCharacters();
    expect(playable.map((c) => c.id)).toEqual([
      'vulpes-cervus',
      'procyon-bubo',
      'procyon-hydrochoerus',
      'ursus-procyon',
      'meles-procyon',
      'castor-procyon',
      'cervus-procyon',
      'vulpes-felis',
      'vulpes-procyon',
      'vulpes-bubo',
      'vulpes-hydrochoerus',
    ]);

    for (const character of playable) {
      expect(character.spriteSheetUrl).toBeTruthy();
      expect(character.portraitUrl).toBeTruthy();

      const sheetDiskPath = resolve(
        process.cwd(),
        'public',
        character.spriteSheetUrl!.replace(/^\.\//, '')
      );
      const portraitDiskPath = resolve(
        process.cwd(),
        'public',
        character.portraitUrl!.replace(/^\.\//, '')
      );
      expect(existsSync(sheetDiskPath)).toBe(true);
      expect(existsSync(portraitDiskPath)).toBe(true);
    }

    expect(getDefaultPlayableCharacter().id).toBe('vulpes-cervus');
    expect(getCharacterSpeciesById('procyon-bubo')?.latinName).toBe('Procyon-Bubo');
    expect(getGenderLabel('femenino')).toBe('Femenino');
  });

  it('mantiene las 9 especies puras de referencia ocultas (playable: false) con assets PNG válidos', () => {
    const pureEntries = CHARACTER_CATALOG.filter((entry) => entry.parentSpecies.length === 1);
    expect(pureEntries).toHaveLength(9);

    const playableIds = new Set(getPlayableCharacters().map((c) => c.id));
    for (const pure of pureEntries) {
      expect(pure.playable).toBe(false);
      expect(playableIds.has(pure.id)).toBe(false);
      expect(pure.spriteSheetUrl).toBeTruthy();
      expect(pure.portraitUrl).toBeTruthy();

      const sheetDiskPath = resolve(
        process.cwd(),
        'public',
        pure.spriteSheetUrl!.replace(/^\.\//, '')
      );
      const portraitDiskPath = resolve(
        process.cwd(),
        'public',
        pure.portraitUrl!.replace(/^\.\//, '')
      );
      expect(existsSync(sheetDiskPath)).toBe(true);
      expect(existsSync(portraitDiskPath)).toBe(true);
      expect(() =>
        createPlayerCharacterProfile({
          name: 'Prueba Pura',
          gender: 'no-binario',
          speciesId: pure.id,
        })
      ).toThrow();
    }
  });

  it('construye un perfil de personaje consistente y rechaza especies desconocidas', () => {
    const profile = createPlayerCharacterProfile({
      name: '  Alba   del Valle ',
      gender: 'femenino',
      speciesId: 'procyon-bubo',
      createdAt: '2026-12-06T12:00:00.000Z',
    });

    expect(profile.name).toBe('Alba del Valle');
    expect(profile.normalizedName).toBe('alba del valle');
    expect(profile.latinSpeciesName).toBe('Procyon-Bubo');
    expect(profile.spriteSheetUrl).toBe('./assets/characters/procyon-bubo/spritesheet.png');
    expect(sumCharacterStats(profile.baseStats)).toBe(CHARACTER_STAT_BUDGET);

    expect(() =>
      createPlayerCharacterProfile({
        name: 'Alba',
        gender: 'masculino',
        speciesId: 'especie-inexistente',
      })
    ).toThrow();
  });
});

describe('characters core — validación y registro de nombres únicos', () => {
  it('normaliza y valida longitudes, acentos, ñ, caracteres prohibidos y reservados', () => {
    expect(sanitizeCharacterName('   Brisa   Solar  ')).toBe('Brisa Solar');
    expect(normalizeCharacterName('  Ámbar  ')).toBe('ámbar');

    expect(validateCharacterNameFormat('   ').code).toBe('empty');
    expect(validateCharacterNameFormat('Al').code).toBe('too-short');
    expect(
      validateCharacterNameFormat('A'.repeat(CHARACTER_NAME_MAX_LENGTH + 1)).code
    ).toBe('too-long');
    expect(validateCharacterNameFormat('Lira@99').code).toBe('invalid-chars');
    expect(validateCharacterNameFormat('12345').code).toBe('invalid-chars');
    expect(validateCharacterNameFormat('-Lira').code).toBe('invalid-chars');
    expect(validateCharacterNameFormat('Admin').code).toBe('reserved');
    expect(validateCharacterNameFormat('  KIMAWEN  ').code).toBe('reserved');

    expect(validateCharacterNameFormat('Sofía').valid).toBe(true);
    expect(validateCharacterNameFormat('Peña-Sol').valid).toBe(true);
    expect(validateCharacterNameFormat("O'Nilo").valid).toBe(true);
    expect(validateCharacterNameFormat('A'.repeat(CHARACTER_NAME_MIN_LENGTH)).valid).toBe(true);
  });

  it('impide nombres repetidos sin distinguir mayúsculas y persiste en StorageLike', async () => {
    const storage = createMemoryStorage();
    const registry = new CharacterNameRegistry({ storage });

    const firstCheck = await registry.checkAvailability('Rowan');
    expect(firstCheck.valid).toBe(true);
    expect(firstCheck.available).toBe(true);

    const reg = await registry.registerName('Rowan');
    expect(reg.available).toBe(true);
    expect(registry.isTakenLocally('ROWAN')).toBe(true);

    const dup = await registry.checkAvailability('  rOwAn  ');
    expect(dup.valid).toBe(false);
    expect(dup.available).toBe(false);
    expect(dup.code).toBe('taken');

    // Nuevo cliente leyendo del mismo storage mantiene la unicidad
    const reloaded = new CharacterNameRegistry({ storage });
    expect(reloaded.isTakenLocally('rowan')).toBe(true);
    expect(reloaded.listRegisteredNames()).toEqual(['Rowan']);

    expect(reloaded.releaseName('ROWAN')).toBe(true);
    expect(reloaded.isTakenLocally('rowan')).toBe(false);
  });

  it('delega verificación global al remoteChecker asíncrono (contrato futuro Kimawen-Backend T-007)', async () => {
    const remoteChecker = vi.fn(async (normalized: string) => normalized !== 'bruma');
    const registry = new CharacterNameRegistry({
      storage: createMemoryStorage(),
      remoteChecker,
    });

    const takenRemotely = await registry.checkAvailability('Bruma');
    expect(takenRemotely.available).toBe(false);
    expect(takenRemotely.code).toBe('taken');
    expect(remoteChecker).toHaveBeenCalledWith('bruma');

    const freeRemotely = await registry.checkAvailability('Tilo');
    expect(freeRemotely.available).toBe(true);
    expect(remoteChecker).toHaveBeenCalledWith('tilo');
  });
});

describe('characters core — generador aleatorio y almacenamiento de perfil', () => {
  it('genera nombres válidos sin duplicados inmediatos y con respaldo cuando se agota el pool', () => {
    const excluded = new Set<string>();

    for (let i = 0; i < 85; i += 1) {
      const gender = CHARACTER_GENDERS[i % CHARACTER_GENDERS.length].id;
      const generated = generateRandomCharacterName({
        gender,
        excludeNormalized: excluded,
      });
      const check = validateCharacterNameFormat(generated);
      expect(check.valid).toBe(true);
      expect(excluded.has(check.normalized)).toBe(false);
      excluded.add(check.normalized);
    }

    expect(excluded.size).toBe(85);
  });

  it('guarda, recupera y limpia el perfil activo del personaje sin fallar con datos corruptos', () => {
    const storage = createMemoryStorage();
    const store = new CharacterProfileStore(storage);

    expect(store.loadActiveProfile()).toBeNull();

    const profile = createPlayerCharacterProfile({
      name: 'Naiara',
      gender: 'femenino',
      speciesId: 'procyon-hydrochoerus',
    });
    store.saveActiveProfile(profile);

    const loaded = store.loadActiveProfile();
    expect(loaded).not.toBeNull();
    expect(loaded?.name).toBe('Naiara');
    expect(loaded?.speciesId).toBe('procyon-hydrochoerus');
    expect(loaded?.latinSpeciesName).toBe('Procyon-Hydrochoerus');

    store.clearActiveProfile();
    expect(store.loadActiveProfile()).toBeNull();

    storage.setItem('kimawen_active_character_v1', '{invalid-json');
    expect(store.loadActiveProfile()).toBeNull();

    // Compatibilidad de lectura con clave legacy
    storage.setItem('kimawen_active_character_v1', '');
    storage.setItem('kymos_active_character_v1', JSON.stringify(profile));
    const legacyStorage = createMemoryStorage();
    legacyStorage.setItem('kymos_active_character_v1', JSON.stringify(profile));
    const legacyStore = new CharacterProfileStore(legacyStorage);
    expect(legacyStore.loadActiveProfile()?.name).toBe('Naiara');
    legacyStore.clearActiveProfile();
    expect(legacyStore.loadActiveProfile()).toBeNull();
  });

  it('valida presupuesto de 25 puntos y actualiza el catálogo vivo al editar stats en modo dev', () => {
    const originalSnapshot = getCharacterCatalog().map((entry) => cloneCharacterSpecies(entry));
    const edited = cloneCharacterSpecies(originalSnapshot[0]);

    // Desbalanceado (26 pts): debe fallar validación
    const unbalanced = {
      ...edited,
      baseStats: { ...edited.baseStats, fuerza: edited.baseStats.fuerza + 1 },
    };
    const badCheck = validateCharacterSpeciesEntry(unbalanced);
    expect(badCheck.valid).toBe(false);
    expect(badCheck.statSum).toBe(CHARACTER_STAT_BUDGET + 1);
    expect(() => applyCharacterCatalogUpdates([unbalanced, ...originalSnapshot.slice(1)])).toThrow();

    // Balanceado (25 pts): +1 Fuerza, -1 Agilidad -> debe aplicar en memoria
    const balanced = {
      ...edited,
      baseStats: {
        ...edited.baseStats,
        fuerza: edited.baseStats.fuerza + 1,
        agilidad: edited.baseStats.agilidad - 1,
      },
    };
    expect(validateCharacterSpeciesEntry(balanced).valid).toBe(true);
    applyCharacterCatalogUpdates([balanced, ...originalSnapshot.slice(1)]);
    expect(getCharacterSpeciesById(balanced.id)?.baseStats.fuerza).toBe(balanced.baseStats.fuerza);

    // Restaurar snapshot original para no afectar otros tests
    applyCharacterCatalogUpdates(originalSnapshot);
    expect(getCharacterSpeciesById(balanced.id)?.baseStats.fuerza).toBe(
      originalSnapshot[0].baseStats.fuerza
    );
  });

  it('arma la Matriz 9×9 de especies base con acceso simétrico (A+B = B+A) y borradores válidos', () => {
    const matrix = buildSpeciesMatrix(getCharacterCatalog());
    expect(MATRIX_BASE_SPECIES_ORDER).toHaveLength(9);
    expect(matrix).toHaveLength(9);
    for (const row of matrix) {
      expect(row).toHaveLength(9);
    }

    // Acceso simétrico al mismo híbrido desde ambos triángulos de la matriz
    const a = findCatalogEntryForPair(getCharacterCatalog(), 'Vulpes', 'Cervus');
    const b = findCatalogEntryForPair(getCharacterCatalog(), 'Cervus', 'Vulpes');
    expect(a?.id).toBe('vulpes-cervus');
    expect(b?.id).toBe('vulpes-cervus');

    // Crear ficha borrador desde cualquier celda pendiente genera 25 pts válidos y playable=false
    const draft = createDraftSpeciesEntryFromPair('Felis', 'Ursus');
    expect(draft.latinName).toBe('Felis-Ursus');
    expect(draft.playable).toBe(false);
    expect(validateCharacterSpeciesEntry(draft).valid).toBe(true);

    // Filtros del catálogo del Editor Dev (visibilidad, puros/híbridos, especie padre y búsqueda)
    const catalog = getCharacterCatalog();
    expect(
      filterDevCharacterCatalog(catalog, {
        searchQuery: '',
        kind: 'pure',
        parentSpecies: 'all',
      })
    ).toHaveLength(9);
    expect(
      filterDevCharacterCatalog(catalog, {
        searchQuery: '',
        kind: 'playable',
        parentSpecies: 'all',
      })
    ).toHaveLength(11);
    expect(
      filterDevCharacterCatalog(catalog, {
        searchQuery: '',
        kind: 'hybrids',
        parentSpecies: 'Procyon',
      })
    ).toHaveLength(7);
    expect(
      filterDevCharacterCatalog(catalog, {
        searchQuery: 'prospector',
        kind: 'all',
        parentSpecies: 'all',
      }).map((c) => c.id)
    ).toEqual(['meles-procyon']);
  });

  it('equipa/desequipa ítems desde la Bolsa, respeta el tope +5 extra y actualiza bonus de actividades (T-031)', () => {
    const vulpes = getCharacterSpeciesById('vulpes-cervus')!;
    let equip = createStarterEquipmentState();

    // Túnica de lino y Bolsa inicial equipadas
    expect(equip.equipped.body?.id).toBe('body-linen-tunic');
    expect(equip.equipped.bag?.id).toBe('bag-traveler-basic');

    // No permite quitar la bolsa base bloqueada
    expect(unequipSlotToBag(equip, 'bag').changed).toBe(false);

    // Equipar Botas Ligeras (+2 AGI, -1 FUE) desde la Bolsa
    const bootsIdx = equip.bagItems.findIndex((i) => i.id === 'feet-explorer-boots');
    expect(bootsIdx).toBeGreaterThanOrEqual(0);
    const afterBoots = equipItemFromBag(equip, bootsIdx);
    expect(afterBoots.changed).toBe(true);
    equip = afterBoots.state;

    const eff = computeEffectiveStats(vulpes.baseStats, equip);
    expect(eff.agilidad.base).toBe(5);
    expect(eff.agilidad.bonus).toBe(2);
    expect(eff.agilidad.total).toBe(7);
    expect(eff.fuerza.bonus).toBe(-1);
    expect(eff.fuerza.total).toBe(1);

    // Verifica que Actividades y Bonus refleja la Agilidad bonificada (7 * 2% = +14%)
    const groups = computeActivityBonuses(eff);
    const moveRow = groups
      .flatMap((g) => g.items)
      .find((item) => item.id === 'move-speed');
    expect(moveRow?.valueText).toBe('+14%');
    expect(moveRow?.isBoosted).toBe(true);

    // Verifica tope máximo de +5 extra de equipo incluso sobre una base de 10 (total máx 15)
    const extremeStats = { ...vulpes.baseStats, inteligencia: NATURAL_STAT_MAX };
    const overgeared = {
      ...equip,
      equipped: {
        ...equip.equipped,
        head: {
          id: 'test-hat',
          name: 'Corona Test',
          icon: '👑',
          category: 'equipment' as const,
          slot: 'head' as const,
          description: 'Test',
          statModifiers: { inteligencia: 4 },
        },
        hand: {
          id: 'test-staff',
          name: 'Bastón Test',
          icon: '🪄',
          category: 'equipment' as const,
          slot: 'hand' as const,
          description: 'Test',
          statModifiers: { inteligencia: 4 },
        },
      },
    };
    const cappedEff = computeEffectiveStats(extremeStats, overgeared);
    expect(cappedEff.inteligencia.bonus).toBe(EQUIPMENT_EXTRA_STAT_MAX);
    expect(cappedEff.inteligencia.total).toBe(NATURAL_STAT_MAX + EQUIPMENT_EXTRA_STAT_MAX);
    expect(cappedEff.inteligencia.overflowPortion).toBe(EQUIPMENT_EXTRA_STAT_MAX);

    // Desequipar botas las devuelve limpiamente a la Bolsa
    const unequipped = unequipSlotToBag(equip, 'feet');
    expect(unequipped.changed).toBe(true);
    expect(unequipped.state.equipped.feet).toBeNull();
    expect(unequipped.state.bagItems.some((i) => i.id === 'feet-explorer-boots')).toBe(true);
  });
});
