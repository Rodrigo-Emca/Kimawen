export type DevHubTab = 'overview' | 'maps';

export type DevHubModuleId = 'maps' | 'world' | 'characters' | 'quiz' | 'interactions';

export interface DevHubMetrics {
  readonly mapCount: number;
  readonly mapsLoaded: boolean;
  readonly lastMapId: string | null;
  readonly lastMapName: string | null;
  readonly playableSpeciesCount: number;
  readonly totalSpeciesMatrixCount: number;
  readonly quizQuestionCount: number;
  readonly quizProfileCount: number;
  readonly worldContinentCount: number | null;
  readonly worldRegionCount: number | null;
  readonly interactiveObjectsCount?: number;
  readonly gameplayItemsCount?: number;
}

export interface DevHubModuleCard {
  readonly id: DevHubModuleId;
  readonly icon: string;
  readonly title: string;
  readonly sourceLabel: string;
  readonly metricBadge: string;
  readonly description: string;
  readonly primaryActionLabel: string;
  readonly quickActionLabel?: string;
  readonly quickActionMapId?: string;
  readonly accentTone: 'amber' | 'emerald' | 'violet' | 'sky';
}

export const TOTAL_SPECIES_MATRIX_SLOTS = 45;

export function resolveDevHubInitialTabFromHash(hash: string): DevHubTab {
  return hash.trim().toLowerCase() === '#dev-maps' ? 'maps' : 'overview';
}

export function resolveDevHubHashForTab(tab: DevHubTab): '#dev' | '#dev-maps' {
  return tab === 'maps' ? '#dev-maps' : '#dev';
}

export function isDevLocationHash(hash: string): boolean {
  const normalized = hash.trim().toLowerCase();
  return (
    normalized === '#dev' ||
    normalized === '#dev-maps' ||
    normalized === '#dev-characters' ||
    normalized === '#dev-quiz' ||
    normalized === '#dev-world' ||
    normalized === '#dev-interactions'
  );
}

export function buildDevHubModuleCards(metrics: DevHubMetrics): readonly DevHubModuleCard[] {
  const mapBadge = !metrics.mapsLoaded
    ? 'Cargando...'
    : `${metrics.mapCount} ${metrics.mapCount === 1 ? 'mapa' : 'mapas'}`;

  const worldBadge =
    metrics.worldContinentCount !== null && metrics.worldRegionCount !== null
      ? `${metrics.worldContinentCount} cont. · ${metrics.worldRegionCount} reg.`
      : 'Atlas editable';

  const speciesBadge = `${metrics.playableSpeciesCount}/${metrics.totalSpeciesMatrixCount} jugables`;

  const quizBadge = `${metrics.quizQuestionCount} preg. · ${metrics.quizProfileCount} perfiles`;

  const interactionsBadge =
    typeof metrics.interactiveObjectsCount === 'number' &&
    typeof metrics.gameplayItemsCount === 'number'
      ? `${metrics.interactiveObjectsCount} obj. · ${metrics.gameplayItemsCount} ítems`
      : 'PS, hachas y semillas';

  return [
    {
      id: 'maps',
      icon: '🗺',
      title: 'Escenarios 3D y Parcelas',
      sourceLabel: 'public/maps/*.json',
      metricBadge: mapBadge,
      description:
        'Edita terrenos HD-2D, coloca recursos Soft Pixel Art y gestiona las parcelas jugables del valle.',
      primaryActionLabel: 'Gestionar mapas',
      quickActionLabel: metrics.lastMapName ? `Editar: ${metrics.lastMapName}` : undefined,
      quickActionMapId: metrics.lastMapId ?? undefined,
      accentTone: 'amber',
    },
    {
      id: 'world',
      icon: '🌍',
      title: 'Atlas del Mapamundi',
      sourceLabel: 'editable-world.json',
      metricBadge: worldBadge,
      description:
        'Diseña continentes, costas, biomas, sellos, regiones, rutas de viaje, bloqueos y eventos globales.',
      primaryActionLabel: 'Abrir Atlas del Mundo',
      accentTone: 'sky',
    },
    {
      id: 'characters',
      icon: '🐾',
      title: 'Personajes y Stats',
      sourceLabel: 'catalog-data.json',
      metricBadge: speciesBadge,
      description:
        'Inspecciona la matriz 9×9 de especies, spritesheets, retratos, sus 8 stats base y pruébalos en vivo.',
      primaryActionLabel: 'Abrir Personajes',
      accentTone: 'emerald',
    },
    {
      id: 'quiz',
      icon: '📜',
      title: 'Test del Viajero',
      sourceLabel: 'quiz-data.json',
      metricBadge: quizBadge,
      description:
        'Ajusta preguntas, opciones, pesos de afinidad y simula todos los resultados posibles del cuestionario.',
      primaryActionLabel: 'Abrir Test del Viajero',
      accentTone: 'violet',
    },
    {
      id: 'interactions',
      icon: '🪓',
      title: 'Interactividad, Cultivos y Audio',
      sourceLabel: 'gameplay-data.json · audio/manifest.json',
      metricBadge: interactionsBadge,
      description:
        'Define la vida (PS) de árboles y rocas, herramientas, drops, cultivos, sonidos por objeto y prueba/asigna la música (BGM) y SFX del juego.',
      primaryActionLabel: 'Abrir Interactividad y Audio',
      accentTone: 'emerald',
    },
  ];
}
