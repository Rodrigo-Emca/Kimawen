import type { InteriorMapDefinition, InteriorMapId, ScenePoint2D } from './types';

/**
 * Geometría compartida exacta de las estructuras de las Copas del Árbol-Refugio.
 * Tanto el renderizador procedural (capas traseras/delanteras) como las colisiones y
 * zonas colocables consumen exactamente estas mismas coordenadas para garantizar cero desfasajes.
 */
export interface CanopyPlatformGeom {
  top: ScenePoint2D;
  right: ScenePoint2D;
  bottom: ScenePoint2D;
  left: ScenePoint2D;
}

export const CANOPY_UPPER_PLATFORM: CanopyPlatformGeom = {
  top: { x: 438, y: 398 },
  right: { x: 556, y: 460 },
  bottom: { x: 438, y: 522 },
  left: { x: 320, y: 460 },
};

/** Plataforma inferior ampliada hacia el frente-izquierdo y alineada al umbral del hueco central del tronco (607, 761). */
export const CANOPY_LOWER_PLATFORM: CanopyPlatformGeom = {
  top: { x: 476, y: 694 },
  right: { x: 622, y: 770 },
  bottom: { x: 408, y: 881 },
  left: { x: 262, y: 805 },
};

/**
 * Escalera colgante angulada en perspectiva isométrica (~27.5°) coincidiendo con el borde
 * frontal-izquierdo de la plataforma superior y apoyando firmemente dentro de la plataforma inferior.
 */
export const CANOPY_LADDER_GEOM = {
  topLeft: { x: 360, y: 481 },
  topRight: { x: 398, y: 501 },
  bottomLeft: { x: 360, y: 762 },
  bottomRight: { x: 398, y: 782 },
} as const;

/** Porche completo de la casa recreado en capas reales, unido a la pared frontal de la cabaña. */
export const CANOPY_HOUSE_PORCH: CanopyPlatformGeom = {
  top: { x: 869, y: 716 },
  right: { x: 1023, y: 795 },
  bottom: { x: 915, y: 852 },
  left: { x: 761, y: 773 },
};

/**
 * Puente colgante conectado al píxel con extremos paralelos en ambos lados:
 * - Izquierda: abertura frontal-derecha de `CANOPY_LOWER_PLATFORM` (`right -> bottom`).
 * - Derecha: abertura trasera-izquierda de `CANOPY_HOUSE_PORCH` (`top -> left`).
 */
export const CANOPY_BRIDGE_GEOM = {
  startBack: { x: 610, y: 776 },
  startFront: { x: 558, y: 803 },
  endBack: { x: 821, y: 741 },
  endFront: { x: 767, y: 770 },
  sagPx: 14,
} as const;

/**
 * Mapa 1: «Copas del Árbol-Refugio» (`arbol-refugio-copas`).
 * - Zoom bloqueado al máximo (`lockZoom: true`, sin acercar ni alejar).
 * - Plataformas (superior, inferior y porche completo de la casa), puente colgante y escalera
 *   angulada con balanceo dibujados en capas reales (atrás / adelante de Kaelo).
 * - Plataforma superior despejada sin telescopio fijo.
 * - Fondo del valle visto desde las alturas con las texturas reales del claro, fogata, cofre y árboles.
 */
export const TREE_REFUGE_CANOPY_MAP: InteriorMapDefinition = {
  id: 'arbol-refugio-copas',
  name: 'Copas del Árbol-Refugio',
  subtitle: 'Plataformas, escalera colgante, puente y acceso a la casa',
  width: 1400,
  height: 1260,
  backgroundColor: '#4c5f36',
  characterHeightPx: 92,
  walkSpeedPx: 185,
  runSpeedPx: 285,
  playerRadiusPx: 14,
  defaultZoom: 1.55,
  minZoom: 1.55,
  maxZoom: 1.55,
  lockZoom: true,
  proceduralCanopyStructures: true,
  atmosphere: 'canopy',
  layers: [
    {
      id: 'tree-base',
      imageUrl: './assets/interiors/tree-refuge-base.png',
      x: 240,
      y: 32,
      width: 920,
      height: 1198,
      layer: 'background',
    },
    {
      id: 'tree-house-body',
      imageUrl: './assets/interiors/tree-house-body-abandoned.png',
      repairedImageUrl: './assets/interiors/tree-house-body-repaired.png',
      x: 774,
      y: 438,
      width: 440,
      height: 450,
      layer: 'background',
    },
  ],
  walkableRegions: [
    {
      id: 'lower-platform',
      label: 'Plataforma Inferior',
      kind: 'floor',
      footstepSurface: 'wood',
      polygon: [
        { x: 476, y: 708 },
        { x: 608, y: 774 },
        { x: 408, y: 868 },
        { x: 278, y: 802 },
      ],
    },
    {
      id: 'rope-ladder',
      label: 'Escalera de Cuerda',
      kind: 'ladder',
      footstepSurface: 'wood',
      polygon: [
        // Se solapa claramente dentro de ambas plataformas para permitir entrar y salir sin cortes
        { x: 358, y: 452 },
        { x: 400, y: 472 },
        { x: 400, y: 794 },
        { x: 358, y: 774 },
      ],
    },
    {
      id: 'upper-platform',
      label: 'Plataforma Superior',
      kind: 'floor',
      footstepSurface: 'wood',
      polygon: [
        { x: 438, y: 412 },
        { x: 540, y: 460 },
        { x: 438, y: 512 },
        { x: 336, y: 460 },
      ],
    },
    {
      id: 'hanging-bridge',
      label: 'Puente Colgante',
      kind: 'bridge',
      footstepSurface: 'wood',
      polygon: [
        { x: 590, y: 774 },
        { x: 822, y: 740 },
        { x: 778, y: 786 },
        { x: 556, y: 816 },
      ],
    },
    {
      id: 'house-porch',
      label: 'Porche de la Casa',
      kind: 'floor',
      footstepSurface: 'wood',
      polygon: [
        { x: 868, y: 726 },
        { x: 1006, y: 794 },
        { x: 914, y: 840 },
        { x: 776, y: 772 },
      ],
    },
  ],
  placementZones: [
    {
      id: 'lower-platform',
      label: 'Plataforma Inferior',
      cols: 5,
      rows: 7,
      origin: { x: 476, y: 708 },
      colStep: { x: 26, y: 13.2 },
      rowStep: { x: -28.5, y: 14.8 },
      blockedCells: [
        // Acceso al hueco del tronco (volver al valle)
        { col: 3, row: 0 },
        { col: 4, row: 0 },
        { col: 4, row: 1 },
        // Desembarco de la escalera de cuerda
        { col: 0, row: 2 },
        { col: 0, row: 3 },
        // Entrada al puente colgante
        { col: 4, row: 2 },
        { col: 4, row: 3 },
        { col: 3, row: 3 },
      ],
    },
    {
      id: 'upper-platform',
      label: 'Plataforma Superior',
      cols: 4,
      rows: 4,
      origin: { x: 438, y: 412 },
      colStep: { x: 25, y: 13 },
      rowStep: { x: -25, y: 13 },
      blockedCells: [
        // Desembarco de la escalera de cuerda (sin telescopio fijo: el resto queda libre)
        { col: 0, row: 2 },
        { col: 0, row: 3 },
        { col: 1, row: 3 },
      ],
    },
  ],
  portals: [
    {
      id: 'exit-to-valley',
      label: 'Hueco del Tronco',
      actionLabel: 'Bajar al Claro del Valle',
      confirmTitle: 'Hueco del Tronco',
      confirmMessage: '¿Quieres bajar al Claro del Valle?',
      icon: '🌿',
      x: 576,
      y: 746,
      interactRadius: 68,
      triggerRadius: 34,
      targetLocation: 'valley',
      targetSpawnKey: 'from-tree',
    },
    {
      id: 'enter-house',
      label: 'Puerta de la Casa',
      actionLabel: 'Entrar a la Casa en el Árbol',
      confirmTitle: 'Casa en el Árbol',
      confirmMessage: '¿Quieres entrar a la Casa en el Árbol?',
      icon: '🚪',
      x: 938,
      y: 752,
      interactRadius: 68,
      triggerRadius: 32,
      targetLocation: 'arbol-refugio-casa-interior',
      targetSpawnKey: 'from-porch',
    },
  ],
  spawns: {
    default: { x: 458, y: 794, facingRad: Math.PI / 2 },
    'from-valley': { x: 458, y: 794, facingRad: Math.PI / 2 },
    'from-house': { x: 896, y: 784, facingRad: Math.PI * 0.75 },
  },
};

/**
 * Mapa 2: «Interior de la Casa en el Árbol» (`arbol-refugio-casa-interior`).
 * Planta rectangular ampliada (`1344×756`), respetando la puerta centrada inferior y
 * las 5 ventanas (2 traseras, 1 izquierda, 2 derecha), con zona colocable 10×5.
 */
export const TREE_HOUSE_INTERIOR_MAP: InteriorMapDefinition = {
  id: 'arbol-refugio-casa-interior',
  name: 'Casa en el Árbol',
  subtitle: 'Interior de madera rústica · espacio personalizable',
  width: 1344,
  height: 756,
  backgroundColor: '#2b1e1b',
  characterHeightPx: 124,
  walkSpeedPx: 235,
  runSpeedPx: 350,
  playerRadiusPx: 18,
  defaultZoom: 1.0,
  minZoom: 0.85,
  maxZoom: 1.55,
  atmosphere: 'room',
  layers: [
    {
      id: 'room-backdrop',
      imageUrl: './assets/interiors/tree-house-interior-abandoned.png',
      repairedImageUrl: './assets/interiors/tree-house-interior-repaired.png',
      x: 0,
      y: 0,
      width: 1344,
      height: 756,
      layer: 'background',
    },
  ],
  walkableRegions: [
    {
      id: 'house-main-floor',
      label: 'Salón Principal',
      kind: 'floor',
      footstepSurface: 'wood',
      polygon: [
        { x: 374, y: 334 },
        { x: 970, y: 334 },
        { x: 1046, y: 604 },
        { x: 298, y: 604 },
      ],
    },
    {
      id: 'house-doorway-threshold',
      label: 'Umbral de la Puerta',
      kind: 'floor',
      footstepSurface: 'wood',
      polygon: [
        { x: 616, y: 586 },
        { x: 728, y: 586 },
        { x: 728, y: 660 },
        { x: 616, y: 660 },
      ],
    },
  ],
  placementZones: [
    {
      id: 'house-interior',
      label: 'Interior de la Casa',
      cols: 10,
      rows: 5,
      origin: { x: 362, y: 344 },
      colStep: { x: 62, y: 0 },
      rowStep: { x: 0, y: 50 },
      blockedCells: [
        // Despeje obligatorio frente a la puerta centrada para no quedar encerrado
        { col: 4, row: 4 },
        { col: 5, row: 4 },
      ],
    },
  ],
  portals: [
    {
      id: 'exit-to-tree',
      label: 'Puerta de Salida',
      actionLabel: 'Salir al Porche del Árbol',
      confirmTitle: 'Puerta de Salida',
      confirmMessage: '¿Quieres salir al Porche del Árbol?',
      icon: '🚪',
      x: 672,
      y: 646,
      interactRadius: 72,
      triggerRadius: 32,
      targetLocation: 'arbol-refugio-copas',
      targetSpawnKey: 'from-house',
    },
  ],
  spawns: {
    default: { x: 672, y: 556, facingRad: -Math.PI / 2 },
    'from-porch': { x: 672, y: 556, facingRad: -Math.PI / 2 },
  },
};

export const INTERIOR_MAPS_BY_ID: Readonly<Record<InteriorMapId, InteriorMapDefinition>> = {
  'arbol-refugio-copas': TREE_REFUGE_CANOPY_MAP,
  'arbol-refugio-casa-interior': TREE_HOUSE_INTERIOR_MAP,
};

export function getInteriorMapById(id: InteriorMapId): InteriorMapDefinition {
  return INTERIOR_MAPS_BY_ID[id];
}
