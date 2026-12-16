export type Vec2 = [number, number];

export type CoastlineKind = 'land' | 'lake';

export type BiomeId =
  | 'plains'
  | 'grassland'
  | 'forest'
  | 'forest-dense'
  | 'jungle'
  | 'autumn'
  | 'autumn-dense'
  | 'savanna'
  | 'desert'
  | 'taiga'
  | 'tundra'
  | 'snow'
  | 'highland'
  | 'mountain-rock'
  | 'wetland';

export type StampKind =
  | 'mountain-snow'
  | 'mountain-rock'
  | 'volcano'
  | 'hills'
  | 'desert-mesa'
  | 'cave'
  | 'cave-forest'
  | 'cave-snow'
  | 'cave-sea'
  | 'forest-pine'
  | 'forest-deciduous'
  | 'forest-autumn'
  | 'forest-snow'
  | 'forest-jungle'
  | 'fortress';

export type ReleaseStatus = 'disponible' | 'en_desarrollo' | 'planificada';
export type SettlementKind = 'capital' | 'ciudad' | 'pueblo' | 'aldea';
export type RouteType = 'road_primary' | 'road_secondary' | 'sea_route';
export type EventCategory = 'combate' | 'historia' | 'comercio' | 'clima' | 'jefe' | 'exploracion';

export interface CoastlinePolygon {
  id: string;
  azgaarFeatureId?: number;
  kind: CoastlineKind;
  name: string;
  continentId: string | null;
  lakeType?: string;
  points: Vec2[];
}

export interface BiomeStroke {
  x: number;
  y: number;
  r: number;
  biome: BiomeId;
  opacity: number;
}

export interface MapStamp {
  id: string;
  kind: StampKind;
  x: number;
  y: number;
  scale: number;
  label: string;
}

export interface EditableRiver {
  id: string;
  name: string;
  width: number;
  discharge: number;
  lengthKm: number;
  svgPath: string;
  points: Vec2[];
}

export interface EditableContinent {
  id: string;
  name: string;
  originalName?: string;
  x: number;
  y: number;
  wx: number;
  wy: number;
  area?: number;
  areaKm2?: number;
  history: string;
  resources: string[];
  relevantData: string;
  notes: string;
}

export interface EditableRegion {
  id: string;
  continentId: string;
  azgaarStateId?: number;
  name: string;
  originalName?: string;
  title: string;
  color: string;
  x: number;
  y: number;
  wx: number;
  wy: number;
  area?: number;
  areaKm2: number;
  capitalSettlementId: string | null;
  status: ReleaseStatus;
  releaseOrder: number | null;
  history: string;
  resources: string[];
  relevantData: string;
  notes: string;
  svgPath: string;
}

export interface EditableSettlement {
  id: string;
  regionId: string;
  name: string;
  originalName?: string;
  kind: SettlementKind;
  x: number;
  y: number;
  wx: number;
  wy: number;
  population: number;
  areaKm2: number;
  hasPort: boolean;
  hasWalls: boolean;
  hasCitadel: boolean;
  status: ReleaseStatus;
  history: string;
  resources: string[];
  relevantData: string;
  notes: string;
  planId: string | null;
}

export interface EditableRoute {
  id: string;
  name: string;
  routeType: RouteType;
  lengthKm: number;
  fromSettlementId: string | null;
  toSettlementId: string | null;
  blocked: boolean;
  points: Vec2[];
}

export interface BlockedZone {
  id: string;
  name: string;
  reason: string;
  active: boolean;
  color: string;
  points: Vec2[];
}

export interface WorldEventPin {
  id: string;
  name: string;
  category: EventCategory;
  wx: number;
  wy: number;
  radius: number;
  active: boolean;
  description: string;
}

export interface EditableWorldMeta {
  name: string;
  subtitle: string;
  history: string;
  notes: string;
  seed?: string;
  graphWidth: number;
  graphHeight: number;
  distanceScaleKmPerPx: number;
  widthKm: number;
  heightKm: number;
  totalAreaKm2: number;
  landAreaKm2: number;
}

export interface EditableWorldDocument {
  schemaVersion: 'kimawen-editable-world-v1';
  /** Versión SemVer sincronizada con la publicación objetivo del juego (ej. "0.2.2"). */
  mapVersion?: string;
  updatedAt: string;
  world: EditableWorldMeta;
  coastlines: CoastlinePolygon[];
  biomeStrokes: BiomeStroke[];
  stamps: MapStamp[];
  rivers: EditableRiver[];
  continents: EditableContinent[];
  regions: EditableRegion[];
  stateBorderPaths: string[];
  settlements: EditableSettlement[];
  routes: EditableRoute[];
  blockedZones: BlockedZone[];
  events: WorldEventPin[];
}

export type EditorToolId =
  | 'select'
  | 'coast-nodes'
  | 'coast-push'
  | 'new-land'
  | 'new-lake'
  | 'biome-brush'
  | 'stamp-place'
  | 'stamp-erase'
  | 'draw-river'
  | 'draw-route'
  | 'draw-blocked'
  | 'place-event'
  | 'place-settlement';

export interface LayerVisibility {
  oceanGlow: boolean;
  biomes: boolean;
  stamps: boolean;
  rivers: boolean;
  politicalFill: boolean;
  politicalOpacity: number;
  borders: boolean;
  routes: boolean;
  routesOpacity: number;
  blockedZones: boolean;
  events: boolean;
  frameAndCompass: boolean;
}

export interface VisibilityFilters {
  continents: boolean;
  regions: boolean;
  kinds: Record<SettlementKind, boolean>;
  smartZoomLabels: boolean;
  statusFilter: 'todas' | ReleaseStatus;
  searchQuery: string;
}

export type SidebarTab = 'regions' | 'settlements' | 'coastlines' | 'routes' | 'events' | 'blocked';

export type WorldSelection =
  | { type: 'world' }
  | { type: 'coastline'; id: string }
  | { type: 'continent'; id: string }
  | { type: 'region'; id: string }
  | { type: 'settlement'; id: string }
  | { type: 'stamp'; id: string }
  | { type: 'river'; id: string }
  | { type: 'route'; id: string }
  | { type: 'blocked'; id: string }
  | { type: 'event'; id: string };

export interface ComputedWorldMetrics {
  widthKm: number;
  heightKm: number;
  totalAreaKm2: number;
  landAreaKm2: number;
  oceanAreaKm2: number;
  landPercent: number;
  islandsCount: number;
  lakesCount: number;
  totalCoastlineNodes: number;
  totalRoutesCount: number;
  totalRoutesKm: number;
  primaryRoutesCount: number;
  secondaryRoutesCount: number;
  seaRoutesCount: number;
  regionsAvailable: number;
  regionsInDev: number;
  regionsPlanned: number;
  settlementsCount: number;
  stampsCount: number;
  riversCount: number;
  activeEventsCount: number;
  activeBlockedZonesCount: number;
}
