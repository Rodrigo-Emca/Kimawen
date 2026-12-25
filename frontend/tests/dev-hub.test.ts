import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEV_SETTINGS,
  DEV_QUICK_START_CHARACTER_NAME,
  DevSettingsStore,
  createDevQuickStartProfile,
} from '../src/core/services/dev-settings';
import {
  TOTAL_SPECIES_MATRIX_SLOTS,
  buildDevHubModuleCards,
  isDevLocationHash,
  resolveDevHubHashForTab,
  resolveDevHubInitialTabFromHash,
} from '../src/ui/dev-editor/dev-hub-model';

describe('dev-hub-model (Centro de Desarrollador)', () => {
  it('resuelve la pestaña inicial y hash para #dev y #dev-maps', () => {
    expect(resolveDevHubInitialTabFromHash('#dev')).toBe('overview');
    expect(resolveDevHubInitialTabFromHash('')).toBe('overview');
    expect(resolveDevHubInitialTabFromHash('#dev-maps')).toBe('maps');
    expect(resolveDevHubInitialTabFromHash('#DEV-MAPS')).toBe('maps');

    expect(resolveDevHubHashForTab('overview')).toBe('#dev');
    expect(resolveDevHubHashForTab('maps')).toBe('#dev-maps');
  });

  it('reconoce únicamente los hashes válidos del Modo Desarrollador', () => {
    expect(isDevLocationHash('#dev')).toBe(true);
    expect(isDevLocationHash('#dev-maps')).toBe(true);
    expect(isDevLocationHash('#dev-characters')).toBe(true);
    expect(isDevLocationHash('#dev-quiz')).toBe(true);
    expect(isDevLocationHash('#dev-world')).toBe(true);
    expect(isDevLocationHash('#dev-interactions')).toBe(true);
    expect(isDevLocationHash('#account')).toBe(false);
    expect(isDevLocationHash('')).toBe(false);
  });

  it('construye las 5 tarjetas principales con métricas reales y acceso directo al último mapa', () => {
    const cards = buildDevHubModuleCards({
      mapCount: 1,
      mapsLoaded: true,
      lastMapId: 'parcela-inicial',
      lastMapName: 'Parcela Inicial del Valle',
      playableSpeciesCount: 20,
      totalSpeciesMatrixCount: TOTAL_SPECIES_MATRIX_SLOTS,
      quizQuestionCount: 12,
      quizProfileCount: 8,
      worldContinentCount: 6,
      worldRegionCount: 18,
      interactiveObjectsCount: 11,
      gameplayItemsCount: 12,
    });

    expect(cards.map((c) => c.id)).toEqual([
      'maps',
      'world',
      'characters',
      'quiz',
      'interactions',
    ]);
    expect(cards[0].metricBadge).toBe('1 mapa');
    expect(cards[0].quickActionLabel).toBe('Editar: Parcela Inicial del Valle');
    expect(cards[0].quickActionMapId).toBe('parcela-inicial');
    expect(cards[1].metricBadge).toBe('6 cont. · 18 reg.');
    expect(cards[2].metricBadge).toBe('20/45 jugables');
    expect(cards[3].metricBadge).toBe('12 preg. · 8 perfiles');
    expect(cards[4].metricBadge).toBe('11 obj. · 12 ítems');
  });

  it('usa plurales y respaldos limpios cuando todavía están cargando mapas o sin métricas del mundo', () => {
    const cards = buildDevHubModuleCards({
      mapCount: 3,
      mapsLoaded: false,
      lastMapId: null,
      lastMapName: null,
      playableSpeciesCount: 9,
      totalSpeciesMatrixCount: TOTAL_SPECIES_MATRIX_SLOTS,
      quizQuestionCount: 10,
      quizProfileCount: 8,
      worldContinentCount: null,
      worldRegionCount: null,
    });

    expect(cards[0].metricBadge).toBe('Cargando...');
    expect(cards[0].quickActionLabel).toBeUndefined();
    expect(cards[1].metricBadge).toBe('Atlas editable');

    const pluralCards = buildDevHubModuleCards({
      mapCount: 3,
      mapsLoaded: true,
      lastMapId: null,
      lastMapName: null,
      playableSpeciesCount: 9,
      totalSpeciesMatrixCount: TOTAL_SPECIES_MATRIX_SLOTS,
      quizQuestionCount: 10,
      quizProfileCount: 8,
      worldContinentCount: null,
      worldRegionCount: null,
    });
    expect(pluralCards[0].metricBadge).toBe('3 mapas');
  });

  it('persiste la preferencia DEV de activar/desactivar Test y creación de personaje y genera perfil rápido', () => {
    const memory = new Map<string, string>();
    const storage = {
      getItem: (k: string) => memory.get(k) ?? null,
      setItem: (k: string, v: string) => {
        memory.set(k, v);
      },
    };

    const store = new DevSettingsStore(storage);
    expect(store.getSettings()).toEqual(DEFAULT_DEV_SETTINGS);
    expect(store.getSettings().enableOnboardingFlow).toBe(true);

    store.setEnableOnboardingFlow(false);
    expect(store.getSettings().enableOnboardingFlow).toBe(false);

    const reloaded = new DevSettingsStore(storage);
    expect(reloaded.getSettings().enableOnboardingFlow).toBe(false);

    const quickProfile = createDevQuickStartProfile();
    expect(quickProfile.name).toBe(DEV_QUICK_START_CHARACTER_NAME);
    expect(quickProfile.spriteSheetUrl).toBeTruthy();
    expect(quickProfile.portraitUrl).toBeTruthy();
  });
});
