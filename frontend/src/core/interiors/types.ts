export type WorldSceneLocationId =
  | 'valley'
  | 'arbol-refugio-copas'
  | 'arbol-refugio-casa-interior';

export type InteriorMapId = Exclude<WorldSceneLocationId, 'valley'>;

export type TreeRefugeVisualState = 'abandoned' | 'repaired';

export interface ScenePoint2D {
  x: number;
  y: number;
}

export type WalkableRegionKind = 'floor' | 'bridge' | 'ladder';

export interface WalkableRegion {
  id: string;
  label: string;
  kind: WalkableRegionKind;
  /** Polígono convexo en coordenadas de escena (`sceneWidth × sceneHeight`) en sentido horario/antihorario. */
  polygon: readonly ScenePoint2D[];
  /** Material de pasos sonoros al caminar por esta región. */
  footstepSurface: 'wood' | 'stone' | 'dirt';
}

export interface InteriorPortal {
  id: string;
  label: string;
  actionLabel: string;
  confirmTitle: string;
  confirmMessage: string;
  icon: string;
  x: number;
  y: number;
  /** Radio de interacción (`[E]` o clic). */
  interactRadius: number;
  /** Radio del umbral al acercarse que abre el modal de confirmación. */
  triggerRadius: number;
  targetLocation: WorldSceneLocationId;
  targetSpawnKey: string;
}

export interface InteriorSpawnPoint {
  x: number;
  y: number;
  /** Orientación inicial en radianes (0 = derecha, PI/2 = abajo/frente, -PI/2 = arriba/espalda). */
  facingRad: number;
}

export interface InteriorSpriteLayer {
  id: string;
  /** Ruta base en `public/` para estado abandonado. */
  imageUrl: string;
  /** Ruta opcional alternativa cuando el Árbol-Refugio está reparado. */
  repairedImageUrl?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /**
   * Orden de profundidad:
   * - `background`: siempre detrás del personaje (tronco, pisos, paredes).
   * - `foreground`: superpuesto delante del personaje cuando el jugador está detrás de `depthSplitY`.
   */
  layer: 'background' | 'foreground';
  /** Coordenada Y opcional a partir de la cual el personaje pasa delante de esta capa. */
  depthSplitY?: number;
}

export interface PlacementCellCoord {
  col: number;
  row: number;
}

/**
 * Área delimitada donde el jugador podrá colocar objetos o muebles (plataforma inferior,
 * plataforma superior o interior de la casa), con soporte tanto rectangular como isométrico
 * y celdas reservadas (`blockedCells`) para no tapar puertas, escaleras ni accesos.
 */
export interface PlacementZone {
  id: string;
  label: string;
  cols: number;
  rows: number;
  /** Origen en escena de la celda `(0, 0)` (esquina superior de la grilla colocable). */
  origin: ScenePoint2D;
  /** Vector de desplazamiento por columna (`+1 col`) en coordenadas de escena. */
  colStep: ScenePoint2D;
  /** Vector de desplazamiento por fila (`+1 row`) en coordenadas de escena. */
  rowStep: ScenePoint2D;
  /** Celdas reservadas donde nunca se pueden colocar objetos (ej. umbral de puerta, escalera, telescopio). */
  blockedCells: readonly PlacementCellCoord[];
}

export interface InteriorMapDefinition {
  id: InteriorMapId;
  name: string;
  subtitle: string;
  width: number;
  height: number;
  backgroundColor: string;
  /** Escala visual del sprite del personaje (altura en píxeles de escena). */
  characterHeightPx: number;
  /** Velocidad de caminata en píxeles de escena por segundo. */
  walkSpeedPx: number;
  /** Velocidad de carrera (`Shift`) en píxeles de escena por segundo. */
  runSpeedPx: number;
  /** Radio físico del personaje para deslizar suavemente contra barandas y paredes. */
  playerRadiusPx: number;
  /** Zoom por defecto de la cámara en esta escena (`1.0` = ajustar al encuadre base). */
  defaultZoom: number;
  minZoom: number;
  maxZoom: number;
  /** Si es `true`, fija el zoom en `defaultZoom` sin permitir acercar ni alejar. */
  lockZoom?: boolean;
  /** Usa renderizado procedural multicapa (plataformas, puente, escalera y barandas delante/detrás del personaje). */
  proceduralCanopyStructures?: boolean;
  /** Indica si la escena tiene atmósfera exterior en copas (brisa/hojas) o interior cerrado (polvo dorado). */
  atmosphere: 'canopy' | 'room';
  layers: readonly InteriorSpriteLayer[];
  walkableRegions: readonly WalkableRegion[];
  placementZones: readonly PlacementZone[];
  portals: readonly InteriorPortal[];
  spawns: Readonly<Record<string, InteriorSpawnPoint>>;
}
