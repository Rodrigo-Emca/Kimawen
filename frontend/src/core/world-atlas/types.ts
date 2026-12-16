export type WorldReleaseStatus = 'planificada' | 'en_desarrollo' | 'disponible';

export type SettlementKind = 'capital' | 'ciudad' | 'pueblo' | 'aldea';

export type SettlementZoneCategory =
  | 'granja'
  | 'comercio'
  | 'vivienda'
  | 'referencia'
  | 'evento';

export type WorldRouteType = 'road_primary' | 'road_secondary' | 'sea_route';

/** Punto normalizado de una ruta: [xNorm (0..1), yNorm (0..1), azgaarCellId] */
export type WorldRoutePoint = [number, number, number];

export interface WorldLayerEntry {
  id: string;
  label: string;
  url: string;
  description: string;
}

export interface WorldMetadata {
  name: string;
  subtitle: string;
  history: string;
  notes: string;
  azgaarVersion: string;
  seed: string;
  imageWidth: number;
  imageHeight: number;
  graphWidth: number;
  graphHeight: number;
  distanceScaleKmPerPx: number;
  widthKm: number;
  heightKm: number;
  totalAreaKm2: number;
  landAreaKm2: number;
}

export interface WorldContinent {
  id: string;
  name: string;
  originalName: string;
  x: number;
  y: number;
  area: number;
  areaKm2: number;
  history: string;
  resources: string[];
  relevantData: string;
  notes: string;
}

export interface WorldRegion {
  id: string;
  continentId: string | null;
  azgaarStateId: number | null;
  name: string;
  originalName: string;
  title: string;
  color: string;
  x: number;
  y: number;
  area: number;
  areaKm2: number;
  capitalSettlementId: string | null;
  status: WorldReleaseStatus;
  releaseOrder: number | null;
  history: string;
  resources: string[];
  relevantData: string;
  notes: string;
}

export interface WorldSettlement {
  id: string;
  regionId: string;
  name: string;
  originalName: string;
  kind: SettlementKind;
  x: number;
  y: number;
  population: number;
  areaKm2: number;
  hasPort: boolean;
  hasWalls: boolean;
  hasCitadel: boolean;
  status: WorldReleaseStatus;
  history: string;
  resources: string[];
  relevantData: string;
  notes: string;
  planId: string | null;
  linkedMapIds: string[];
}

export interface WorldRoute {
  id: string;
  azgaarRouteId: number | null;
  routeType: WorldRouteType;
  lengthKm: number;
  fromSettlementId: string | null;
  toSettlementId: string | null;
  connectedSettlementIds: string[];
  points: WorldRoutePoint[];
  isEnabled: boolean;
  costMultiplier: number;
  notes: string;
}

export interface SettlementPlanZone {
  id: string;
  name: string;
  category: SettlementZoneCategory;
  x: number;
  y: number;
  linkedMapId: string | null;
  notes: string;
}

export interface SettlementPlan {
  id: string;
  name: string;
  sourceName: string;
  imageUrl: string;
  geoJsonUrl: string | null;
  notes: string;
  zones: SettlementPlanZone[];
}

export interface WorldAtlasDocument {
  schemaVersion: 'kimawen-world-atlas-v1' | 'kymos-world-atlas-v1';
  updatedAt: string;
  world: WorldMetadata;
  layers: WorldLayerEntry[];
  continents: WorldContinent[];
  regions: WorldRegion[];
  settlements: WorldSettlement[];
  routes: WorldRoute[];
  settlementPlans: SettlementPlan[];
}

export interface WorldProgressStats {
  totalRegions: number;
  regionsByStatus: Record<WorldReleaseStatus, number>;
  totalSettlements: number;
  settlementsByStatus: Record<WorldReleaseStatus, number>;
  settlementsWithPlan: number;
  settlementsWithPlayableMap: number;
  renamedRegions: number;
  renamedSettlements: number;
  totalRoutes: number;
  routesByType: Record<WorldRouteType, number>;
  totalRoutesKm: number;
}

export interface SettlementFilterOptions {
  query?: string;
  regionId?: string | null;
  kinds?: readonly SettlementKind[];
  status?: WorldReleaseStatus | 'todas';
  onlyWithPlan?: boolean;
}

export interface TravelSegment {
  routeId: string;
  routeType: WorldRouteType;
  fromNodeId: string;
  toNodeId: string;
  fromSettlementId: string | null;
  toSettlementId: string | null;
  distanceKm: number;
  estimatedCostGold: number;
}

export interface TravelQuote {
  reachable: boolean;
  fromSettlementId: string;
  toSettlementId: string;
  totalDistanceKm: number;
  estimatedCostGold: number;
  distanceByType: Record<WorldRouteType, number>;
  visitedSettlementIds: string[];
  segments: TravelSegment[];
}

export type PlayerSettlementVisibility = 'discovered' | 'mentioned' | 'unknown';

export type PlayerMapMarkerCategory =
  | 'important'
  | 'creature'
  | 'resource'
  | 'treasure'
  | 'dungeon'
  | 'note';

export interface PlayerMapMarker {
  id: string;
  x: number;
  y: number;
  category: PlayerMapMarkerCategory;
  title: string;
  createdAt: string;
}

export interface PlayerWorldDiscoveryState {
  currentSettlementId: string | null;
  unlockedRegionIds: string[];
  discoveredSettlementIds: string[];
  mentionedSettlementIds: string[];
  customMarkers: PlayerMapMarker[];
}
