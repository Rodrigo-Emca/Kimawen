import { describe, expect, it } from 'vitest';
import {
  createPlayerCharacterProfile,
  createStarterEquipmentState,
  equipItemFromBag,
  getDefaultPlayableCharacter,
} from '../src/core/characters';
import {
  GAME_MENU_SECTIONS,
  computeGuideProgress,
  cycleGameMenuSection,
  getGameMenuSectionMeta,
  isBookSpreadSection,
  resolveBookToggleKey,
  resolveMenuTransition,
} from '../src/core/world';
import {
  renderGameMenuHub,
  renderGameMenuTopbar,
  type GameMenuRenderContext,
} from '../src/ui/world/game-menu-sections';

describe('Menú General In-Game («Guía del Viajero», T-037)', () => {
  it('define las 9 secciones del libro con ranuras radiales únicas incluyendo Mapa y Ajustes', () => {
    expect(GAME_MENU_SECTIONS).toHaveLength(9);
    const ids = new Set(GAME_MENU_SECTIONS.map((s) => s.id));
    const slots = new Set(GAME_MENU_SECTIONS.map((s) => s.hubSlot));
    expect(ids.size).toBe(9);
    expect(slots.size).toBe(9);
    expect(ids.has('mapa')).toBe(true);
    expect(ids.has('equipo')).toBe(true);
    expect(ids.has('ajustes')).toBe(true);
    expect(getGameMenuSectionMeta('mapa').shortcutHint).toBe('M');
  });

  it('cicla secciones en ambas direcciones con envolvimiento circular (Q/E)', () => {
    expect(cycleGameMenuSection('equipo', 1)).toBe('inventario');
    expect(cycleGameMenuSection('equipo', -1)).toBe('ajustes');
    expect(cycleGameMenuSection('ajustes', 1)).toBe('equipo');
    expect(cycleGameMenuSection('mapa', -1)).toBe('desafios');
    expect(cycleGameMenuSection('mapa', 1)).toBe('misiones');
  });

  it('calcula el progreso de Desafíos, Colecciones, Misiones y Correo desde el estado real', () => {
    const profile = createPlayerCharacterProfile({
      name: 'Lyra',
      gender: 'femenino',
      speciesId: getDefaultPlayableCharacter().id,
    });
    const baseEquipment = createStarterEquipmentState();

    const initial = computeGuideProgress({
      profile,
      equipment: baseEquipment,
      activeMapName: 'Parcela Inicial del Valle',
      discoveredSettlements: 1,
      customMarkersCount: 0,
      visitedMapOnce: false,
    });

    expect(initial.letters[0].subject).toContain('Lyra');
    expect(initial.challengesPercent).toBeGreaterThan(0);
    expect(initial.challengesPercent).toBeLessThan(100);
    expect(initial.quests.find((q) => q.id === 'quest-map')?.completed).toBe(false);

    // Simular progreso: equipar objeto, descubrir aldeas y colocar marcadores
    const eqIndex = baseEquipment.bagItems.findIndex((i) => i.category === 'equipment' && i.slot);
    const equipped = eqIndex >= 0 ? equipItemFromBag(baseEquipment, eqIndex).state : baseEquipment;

    const progressed = computeGuideProgress({
      profile,
      equipment: equipped,
      activeMapName: 'Parcela Inicial del Valle',
      discoveredSettlements: 5,
      customMarkersCount: 3,
      visitedMapOnce: true,
    });

    expect(progressed.challengesPercent).toBeGreaterThan(initial.challengesPercent);
    expect(progressed.quests.find((q) => q.id === 'quest-map')?.completed).toBe(true);
    expect(progressed.collections.find((c) => c.id === 'col-notes')?.discovered).toBe(3);
  });

  it('estructura el Libro de Misiones en 6 capítulos continentales con instrucciones y recompensas', () => {
    const profile = createPlayerCharacterProfile({
      name: 'Bram',
      gender: 'masculino',
      speciesId: getDefaultPlayableCharacter().id,
    });
    const snapshot = computeGuideProgress({
      profile,
      equipment: createStarterEquipmentState(),
      activeMapName: 'Parcela Inicial del Valle',
      discoveredSettlements: 1,
      customMarkersCount: 0,
      visitedMapOnce: false,
    });

    expect(snapshot.questChapters).toHaveLength(6);
    expect(snapshot.questChapters[0].unlocked).toBe(true);
    expect(snapshot.questChapters[0].continentId).toBe('cont-noroeste');

    const trident = snapshot.quests.find((q) => q.id === 'quest-trident');
    expect(trident).toBeDefined();
    expect(trident?.chapterNumber).toBe(4);
    expect(trident?.title).toContain('tridente');

    for (const q of snapshot.quests) {
      expect(q.instructions.length).toBeGreaterThan(0);
      expect(q.rewards.length).toBeGreaterThan(0);
    }
  });

  it('resuelve transición 3D de paso de página entre todas las vistas de libro (incluido Mapa) y fade con Portada', () => {
    expect(isBookSpreadSection('actividades')).toBe(true);
    expect(isBookSpreadSection('colecciones')).toBe(true);
    expect(isBookSpreadSection('mapa')).toBe(true);
    expect(isBookSpreadSection('hub')).toBe(false);

    expect(resolveMenuTransition('equipo', 'inventario')).toBe('turn-forward');
    expect(resolveMenuTransition('misiones', 'actividades')).toBe('turn-backward');
    expect(resolveMenuTransition('ajustes', 'equipo', 1)).toBe('turn-forward');
    expect(resolveMenuTransition('equipo', 'ajustes', -1)).toBe('turn-backward');
    expect(resolveMenuTransition('equipo', 'mapa')).toBe('turn-forward');
    expect(resolveMenuTransition('misiones', 'mapa')).toBe('turn-backward');
    expect(resolveMenuTransition('hub', 'colecciones')).toBe('fade');
    expect(resolveMenuTransition('hub', 'mapa')).toBe('fade');
    expect(resolveMenuTransition('misiones', 'misiones')).toBe('none');
  });

  it('incluye botón directo «Salir de la partida» y cierre «✕» en la Portada y la barra superior (#30 / T-039)', () => {
    const topbarDefault = renderGameMenuTopbar('equipo');
    expect(topbarDefault).toContain('data-gmenu-action="exit-title"');
    expect(topbarDefault).toContain('data-gmenu-action="close"');
    expect(topbarDefault).toContain('Salir');

    const topbarDev = renderGameMenuTopbar('mapa', '← Volver al Editor de Personajes');
    expect(topbarDev).toContain('← Volver al Editor de Personajes');

    const profile = createPlayerCharacterProfile({
      name: 'Lyra',
      gender: 'femenino',
      speciesId: getDefaultPlayableCharacter().id,
    });
    const equipment = createStarterEquipmentState();
    const progress = computeGuideProgress({
      profile,
      equipment,
      activeMapName: 'Parcela Inicial del Valle',
      discoveredSettlements: 1,
      customMarkersCount: 0,
      visitedMapOnce: false,
    });

    const ctx: GameMenuRenderContext = {
      profile,
      equipment,
      progress,
      pageTransition: 'fade',
      inventoryFilter: 'main',
      selectedQuestChapterId: 'cap-1',
      selectedQuestId: 'quest-home',
      selectedMailId: 'mail-welcome',
      readMailIds: new Set(['mail-welcome']),
      activeMapName: 'Parcela Inicial del Valle',
      activeFilename: 'parcela-inicial.json',
      availableMaps: [],
      showNameplate: true,
      cameraAngleDeg: 45,
      cameraZoomPercent: 140,
      cameraSettings: { rotationSpeed: 1, panSpeed: 1, zoomSpeed: 1 },
      audioSettings: { musicVolume: 0.7, ambientVolume: 0.4, sfxVolume: 0.8 },
      exitLabel: 'Volver a la pantalla inicial',
    };

    const hubHtml = renderGameMenuHub(ctx);
    expect(hubHtml).toContain('gmenu-hub-top-actions');
    expect(hubHtml).toContain('data-gmenu-action="exit-title"');
    expect(hubHtml).toContain('Salir de la partida');
    expect(hubHtml).toContain('data-gmenu-action="close"');
    expect(hubHtml).toContain('<kbd>Tab</kbd>/<kbd>Esc</kbd>');
  });

  it('reconoce Tab y Escape sin repetición para abrir/cerrar el libro en Pantalla Completa (B-009)', () => {
    expect(resolveBookToggleKey({ key: 'Tab' })).toBe('tab');
    expect(resolveBookToggleKey({ key: 'Escape' })).toBe('escape');
    expect(resolveBookToggleKey({ key: 'Escape', repeat: true })).toBeNull();
    expect(resolveBookToggleKey({ key: 'Tab', repeat: true })).toBeNull();
    expect(resolveBookToggleKey({ key: 'Tab', ctrlKey: true })).toBeNull();
    expect(resolveBookToggleKey({ key: 'Tab', altKey: true })).toBeNull();
    expect(resolveBookToggleKey({ key: 'Escape', metaKey: true })).toBeNull();
    expect(resolveBookToggleKey({ key: 'm' })).toBeNull();
  });
});
