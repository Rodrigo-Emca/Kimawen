import type { PlayerCharacterProfile, PlayerEquipmentState } from '../characters';
import {
  buildGuideQuestChapters,
  type GuideQuestChapter,
  type GuideQuestIllustrationTheme,
  type GuideQuestItem,
  type GuideQuestStatus,
  type GuideQuestStep,
} from './game-menu-quests';

export type {
  GuideQuestChapter,
  GuideQuestIllustrationTheme,
  GuideQuestItem,
  GuideQuestStatus,
  GuideQuestStep,
};

export type GameMenuSectionId =
  | 'equipo'
  | 'inventario'
  | 'actividades'
  | 'colecciones'
  | 'desafios'
  | 'mapa'
  | 'misiones'
  | 'correo'
  | 'ajustes';

export type GameMenuMode = 'hub' | GameMenuSectionId;

export type GameMenuTransitionKind = 'none' | 'turn-forward' | 'turn-backward' | 'fade';

export type BookToggleKeyKind = 'escape' | 'tab' | null;

export interface ShortcutKeyLike {
  readonly key: string;
  readonly repeat?: boolean;
  readonly ctrlKey?: boolean;
  readonly metaKey?: boolean;
  readonly altKey?: boolean;
}

/**
 * Resuelve si una pulsación corresponde al atajo de abrir/cerrar la Guía del Viajero (`B-009`):
 * - `Tab`: atajo dedicado 100 % compatible con Pantalla Completa en todos los navegadores.
 * - `Escape`: atajo clásico (protegido con Keyboard Lock en Pantalla Completa en Chromium/Electron;
 *   ignora `repeat: true` para que mantener pulsado `Esc` salga de Pantalla Completa sin parpadear).
 */
export function resolveBookToggleKey(event: ShortcutKeyLike): BookToggleKeyKind {
  if (event.repeat) return null;
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (event.key === 'Tab') return 'tab';
  if (event.key === 'Escape') return 'escape';
  return null;
}

export function isBookSpreadSection(mode: GameMenuMode): boolean {
  return mode !== 'hub';
}

export function resolveMenuTransition(
  from: GameMenuMode,
  to: GameMenuMode,
  explicitDirection?: -1 | 1
): GameMenuTransitionKind {
  if (from === to) return 'none';
  if (isBookSpreadSection(from) && isBookSpreadSection(to)) {
    if (explicitDirection === 1) return 'turn-forward';
    if (explicitDirection === -1) return 'turn-backward';
    const fromIdx = GAME_MENU_SECTIONS.findIndex((s) => s.id === from);
    const toIdx = GAME_MENU_SECTIONS.findIndex((s) => s.id === to);
    return toIdx >= fromIdx ? 'turn-forward' : 'turn-backward';
  }
  return 'fade';
}

export type GameMenuHubSlot =
  | 'left-1'
  | 'left-2'
  | 'left-3'
  | 'left-4'
  | 'bottom'
  | 'right-1'
  | 'right-2'
  | 'right-3'
  | 'right-4';

export interface GameMenuSectionMeta {
  readonly id: GameMenuSectionId;
  readonly label: string;
  readonly shortLabel: string;
  readonly subtitle: string;
  readonly icon: string;
  readonly hubSlot: GameMenuHubSlot;
  readonly accent: string;
  readonly shortcutHint?: string;
}

/**
 * Secciones ordenadas del Menú General In-Game («Guía del Viajero», `T-037`):
 * - Orden de la barra superior al abrir el libro (`Q`/`E` para recorrer).
 * - Posición radial en la portada de cuero estilo *Hogwarts Legacy* en Pixel Art.
 */
export const GAME_MENU_SECTIONS: readonly GameMenuSectionMeta[] = [
  {
    id: 'equipo',
    label: 'Equipo y Perfil',
    shortLabel: 'Equipo',
    subtitle: 'Ranuras y atributos',
    icon: '⚔️',
    hubSlot: 'left-1',
    accent: '#c8735b',
    shortcutHint: 'P',
  },
  {
    id: 'inventario',
    label: 'Inventario',
    shortLabel: 'Inventario',
    subtitle: 'Bolsa del viajero',
    icon: '🎒',
    hubSlot: 'left-2',
    accent: '#5f9ea8',
    shortcutHint: 'I',
  },
  {
    id: 'actividades',
    label: 'Actividades y Talentos',
    shortLabel: 'Actividades',
    subtitle: 'Oficios y bonus',
    icon: '🌿',
    hubSlot: 'left-3',
    accent: '#7ea664',
  },
  {
    id: 'colecciones',
    label: 'Colecciones',
    shortLabel: 'Colecciones',
    subtitle: 'Atlas, flora y especies',
    icon: '📚',
    hubSlot: 'left-4',
    accent: '#9a78b5',
  },
  {
    id: 'desafios',
    label: 'Desafíos',
    shortLabel: 'Desafíos',
    subtitle: 'Progreso del viaje',
    icon: '✦',
    hubSlot: 'bottom',
    accent: '#e8a85a',
  },
  {
    id: 'mapa',
    label: 'Mapa del Mundo',
    shortLabel: 'Mapa',
    subtitle: 'Tierras y marcadores',
    icon: '🗺',
    hubSlot: 'right-1',
    accent: '#6fa0c4',
    shortcutHint: 'M',
  },
  {
    id: 'misiones',
    label: 'Libro de Misiones',
    shortLabel: 'Misiones',
    subtitle: 'Diario de aventuras',
    icon: '📜',
    hubSlot: 'right-2',
    accent: '#d99a54',
    shortcutHint: 'J',
  },
  {
    id: 'correo',
    label: 'Correo del Valle',
    shortLabel: 'Correo',
    subtitle: 'Cartas y recados',
    icon: '✉️',
    hubSlot: 'right-3',
    accent: '#b67da8',
  },
  {
    id: 'ajustes',
    label: 'Ajustes y Viaje',
    shortLabel: 'Ajustes',
    subtitle: 'Cámara, audio y salida',
    icon: '⚙',
    hubSlot: 'right-4',
    accent: '#8ca382',
  },
] as const;

export function getGameMenuSectionMeta(id: GameMenuSectionId): GameMenuSectionMeta {
  return GAME_MENU_SECTIONS.find((section) => section.id === id) ?? GAME_MENU_SECTIONS[0];
}

export function cycleGameMenuSection(
  current: GameMenuSectionId,
  direction: -1 | 1
): GameMenuSectionId {
  const index = GAME_MENU_SECTIONS.findIndex((s) => s.id === current);
  const safeIndex = index >= 0 ? index : 0;
  const nextIndex =
    (safeIndex + direction + GAME_MENU_SECTIONS.length) % GAME_MENU_SECTIONS.length;
  return GAME_MENU_SECTIONS[nextIndex].id;
}

export interface GuideChallengeItem {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly icon: string;
  readonly description: string;
  readonly current: number;
  readonly target: number;
  readonly completed: boolean;
}

export interface GuideMailItem {
  readonly id: string;
  readonly sender: string;
  readonly senderRole: string;
  readonly subject: string;
  readonly dateLabel: string;
  readonly sealIcon: string;
  readonly bodyParagraphs: readonly string[];
}

export interface GuideCollectionCard {
  readonly id: string;
  readonly title: string;
  readonly icon: string;
  readonly accent: string;
  readonly discovered: number;
  readonly total: number;
  readonly detail: string;
}

export interface GuideProgressSnapshot {
  readonly discoveredSettlements: number;
  readonly totalPlayableSettlements: number;
  readonly customMarkersCount: number;
  readonly equippedSlotsCount: number;
  readonly bagItemsCount: number;
  readonly challengesPercent: number;
  readonly challenges: readonly GuideChallengeItem[];
  readonly collections: readonly GuideCollectionCard[];
  readonly questChapters: readonly GuideQuestChapter[];
  readonly quests: readonly GuideQuestItem[];
  readonly letters: readonly GuideMailItem[];
}

export interface ComputeGuideProgressInput {
  profile: PlayerCharacterProfile;
  equipment: PlayerEquipmentState;
  activeMapName: string;
  discoveredSettlements: number;
  customMarkersCount: number;
  visitedMapOnce: boolean;
}

/**
 * Calcula un resumen coherente y en vivo de Desafíos, Colecciones, Misiones y Correo
 * para la «Guía del Viajero» a partir del estado real de partida.
 */
export function computeGuideProgress(input: ComputeGuideProgressInput): GuideProgressSnapshot {
  const equippedSlotsCount = Object.values(input.equipment.equipped).filter(Boolean).length;
  const bagItemsCount = input.equipment.bagItems.length;
  const discoveredSettlements = Math.max(1, Math.floor(input.discoveredSettlements));
  const customMarkersCount = Math.max(0, Math.floor(input.customMarkersCount));
  const totalPlayableSettlements = 12;

  const challenges: GuideChallengeItem[] = [
    {
      id: 'ch-arrival',
      title: 'Llegada al Valle',
      category: 'Historia',
      icon: '🏡',
      description: 'Instálate en tu parcela inicial y da tus primeros pasos por Kimawen.',
      current: 1,
      target: 1,
      completed: true,
    },
    {
      id: 'ch-equipment',
      title: 'Preparado para el Camino',
      category: 'Equipo',
      icon: '⚔️',
      description: 'Equipa al menos 4 prendas, accesorios o herramientas desde tu Bolsa.',
      current: Math.min(4, equippedSlotsCount),
      target: 4,
      completed: equippedSlotsCount >= 4,
    },
    {
      id: 'ch-cartographer',
      title: 'Cartógrafo del Valle',
      category: 'Exploración',
      icon: '📍',
      description: 'Coloca 3 marcadores personales en el Mapa del Mundo para señalar hallazgos.',
      current: Math.min(3, customMarkersCount),
      target: 3,
      completed: customMarkersCount >= 3,
    },
    {
      id: 'ch-explorer',
      title: 'Sendas Descubiertas',
      category: 'Mundo',
      icon: '🧭',
      description: 'Descubre 5 aldeas, pueblos o puntos de interés en la región inicial.',
      current: Math.min(5, discoveredSettlements),
      target: 5,
      completed: discoveredSettlements >= 5,
    },
  ];

  const totalRatio =
    challenges.reduce((acc, item) => acc + Math.min(1, item.current / Math.max(1, item.target)), 0) /
    challenges.length;
  const challengesPercent = Math.round(totalRatio * 100);

  const collections: GuideCollectionCard[] = [
    {
      id: 'col-places',
      title: 'Tierras y Pueblos',
      icon: '🗺',
      accent: '#5f9ea8',
      discovered: discoveredSettlements,
      total: totalPlayableSettlements,
      detail: 'Asentamientos y parajes revelados en el Mapa del Mundo.',
    },
    {
      id: 'col-species',
      title: 'Linajes del Valle',
      icon: '🐾',
      accent: '#c8735b',
      discovered: 1,
      total: 36,
      detail: `Registrado: ${input.profile.latinSpeciesName} (${input.profile.commonSpeciesName}).`,
    },
    {
      id: 'col-flora',
      title: 'Flora y Cosechas',
      icon: '🌾',
      accent: '#7ea664',
      discovered: Math.min(8, Math.max(1, bagItemsCount)),
      total: 24,
      detail: 'Semillas, hierbas silvestres y frutos recogidos en tu Bolsa.',
    },
    {
      id: 'col-notes',
      title: 'Notas de Campo',
      icon: '✒️',
      accent: '#9a78b5',
      discovered: Math.min(25, customMarkersCount),
      total: 25,
      detail: 'Marcadores y apuntes personales trazados sobre tu atlas.',
    },
  ];

  const questChapters = buildGuideQuestChapters({
    activeMapName: input.activeMapName,
    equippedSlotsCount,
    customMarkersCount,
    discoveredSettlements,
    visitedMapOnce: input.visitedMapOnce,
  });
  const quests = questChapters.flatMap((chapter) => chapter.quests);

  const letters: GuideMailItem[] = [
    {
      id: 'mail-welcome',
      sender: 'Consejo del Valle',
      senderRole: 'Bienvenida al Pueblo Inicial',
      subject: `Bienvenido a Kimawen, ${input.profile.name}`,
      dateLabel: 'Día 1 · Atardecer',
      sealIcon: '🕯',
      bodyParagraphs: [
        `Estimado viajero ${input.profile.name} (${input.profile.latinSpeciesName}):`,
        `Es una alegría recibirte en ${input.activeMapName}. Hemos dejado la cabaña ventilada, el puente del arroyo revisado y tu Guía del Viajero encuadernada para que anotes cada paso de tu estancia.`,
        'Cuando necesites orientarte, abre el Mapa del Mundo con la tecla M o consulta tus actividades y equipo desde estas mismas páginas.',
      ],
    },
    {
      id: 'mail-cartographer',
      sender: 'Maestra Brisa',
      senderRole: 'Cartógrafa del Gremio',
      subject: 'Sobre los marcadores de tu mapa',
      dateLabel: 'Día 1 · Nota adjunta',
      sealIcon: '🧭',
      bodyParagraphs: [
        'He reservado espacio en tu atlas para hasta 25 marcadores personales: criaturas curiosas, plantas raras, tesoros o rincones que quieras recordar.',
        'Recuerda que la niebla se disipará conforme recorras nuevas comarcas. ¡Buen camino y buen atardecer!',
      ],
    },
  ];

  return {
    discoveredSettlements,
    totalPlayableSettlements,
    customMarkersCount,
    equippedSlotsCount,
    bagItemsCount,
    challengesPercent,
    challenges,
    collections,
    questChapters,
    quests,
    letters,
  };
}
