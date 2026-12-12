import { estimateSettlementAreaKm2 } from './travel';
import type {
  SettlementFilterOptions,
  SettlementKind,
  SettlementPlan,
  SettlementPlanZone,
  SettlementZoneCategory,
  WorldAtlasDocument,
  WorldContinent,
  WorldProgressStats,
  WorldReleaseStatus,
  WorldRouteType,
  WorldSettlement,
} from './types';

export const WORLD_ATLAS_SCHEMA_VERSION = 'kimawen-world-atlas-v1' as const;
const LEGACY_WORLD_ATLAS_SCHEMA_VERSION = 'kymos-world-atlas-v1' as const;

export const RELEASE_STATUS_OPTIONS: ReadonlyArray<{
  value: WorldReleaseStatus;
  label: string;
  shortLabel: string;
  color: string;
}> = [
  { value: 'disponible', label: 'Disponible (Lanzada)', shortLabel: 'Disponible', color: '#4ade80' },
  { value: 'en_desarrollo', label: 'En desarrollo', shortLabel: 'En curso', color: '#fbbf24' },
  { value: 'planificada', label: 'Planificada (Futura)', shortLabel: 'Planificada', color: '#94a3b8' },
];

export const SETTLEMENT_KIND_OPTIONS: ReadonlyArray<{
  value: SettlementKind;
  label: string;
}> = [
  { value: 'capital', label: 'Capital' },
  { value: 'ciudad', label: 'Ciudad' },
  { value: 'pueblo', label: 'Pueblo' },
  { value: 'aldea', label: 'Aldea' },
];

export const ZONE_CATEGORY_OPTIONS: ReadonlyArray<{
  value: SettlementZoneCategory;
  label: string;
  color: string;
}> = [
  { value: 'granja', label: 'Granja / Parcela', color: '#84cc16' },
  { value: 'comercio', label: 'Comercio / Plaza', color: '#f59e0b' },
  { value: 'vivienda', label: 'Vivienda / NPC', color: '#38bdf8' },
  { value: 'referencia', label: 'Punto de referencia', color: '#c084fc' },
  { value: 'evento', label: 'Evento / Misión', color: '#fb7185' },
];

const VALID_STATUSES = new Set<WorldReleaseStatus>(['planificada', 'en_desarrollo', 'disponible']);
const VALID_KINDS = new Set<SettlementKind>(['capital', 'ciudad', 'pueblo', 'aldea']);
const VALID_ROUTE_TYPES = new Set<WorldRouteType>(['road_primary', 'road_secondary', 'sea_route']);

export function clampCoord01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.round(Math.max(0, Math.min(1, value)) * 10000) / 10000;
}

export function cloneWorldAtlas(doc: WorldAtlasDocument): WorldAtlasDocument {
  return JSON.parse(JSON.stringify(doc)) as WorldAtlasDocument;
}

export function getReleaseStatusMeta(status: WorldReleaseStatus) {
  return RELEASE_STATUS_OPTIONS.find((item) => item.value === status) ?? RELEASE_STATUS_OPTIONS[2];
}

export function parseResourcesInput(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter((item, idx, arr) => item.length > 0 && arr.indexOf(item) === idx);
}

export function validateWorldAtlas(doc: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!doc || typeof doc !== 'object') {
    return { valid: false, errors: ['El documento del atlas debe ser un objeto JSON válido.'] };
  }

  const candidate = doc as Partial<WorldAtlasDocument>;
  if (
    candidate.schemaVersion !== WORLD_ATLAS_SCHEMA_VERSION &&
    (candidate.schemaVersion as string | undefined) !== LEGACY_WORLD_ATLAS_SCHEMA_VERSION
  ) {
    errors.push(`schemaVersion inválido (esperado "${WORLD_ATLAS_SCHEMA_VERSION}").`);
  }
  if (!candidate.world || typeof candidate.world.name !== 'string' || !candidate.world.name.trim()) {
    errors.push('El mundo debe tener un nombre no vacío.');
  }
  if (!Array.isArray(candidate.layers) || candidate.layers.length === 0) {
    errors.push('El atlas debe incluir al menos una capa visual.');
  }
  if (!Array.isArray(candidate.continents)) {
    errors.push('continents debe ser un arreglo.');
  }
  if (!Array.isArray(candidate.regions)) {
    errors.push('regions debe ser un arreglo.');
  }
  if (!Array.isArray(candidate.settlements)) {
    errors.push('settlements debe ser un arreglo.');
  }
  if (candidate.routes !== undefined && !Array.isArray(candidate.routes)) {
    errors.push('routes debe ser un arreglo.');
  }
  if (!Array.isArray(candidate.settlementPlans)) {
    errors.push('settlementPlans debe ser un arreglo.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const regionIds = new Set<string>();
  for (const r of candidate.regions!) {
    if (!r.id || regionIds.has(r.id)) {
      errors.push(`ID de región inválido o duplicado: "${r.id}".`);
      break;
    }
    regionIds.add(r.id);
    if (!r.name?.trim()) {
      errors.push(`La región "${r.id}" requiere un nombre.`);
      break;
    }
    if (!VALID_STATUSES.has(r.status)) {
      errors.push(`Estado inválido en región "${r.name}": "${r.status}".`);
      break;
    }
  }

  const settlementIds = new Set<string>();
  for (const s of candidate.settlements!) {
    if (!s.id || settlementIds.has(s.id)) {
      errors.push(`ID de asentamiento inválido o duplicado: "${s.id}".`);
      break;
    }
    settlementIds.add(s.id);
    if (!s.name?.trim()) {
      errors.push(`El asentamiento "${s.id}" requiere un nombre.`);
      break;
    }
    if (!VALID_KINDS.has(s.kind)) {
      errors.push(`Tipo inválido en asentamiento "${s.name}": "${s.kind}".`);
      break;
    }
    if (!VALID_STATUSES.has(s.status)) {
      errors.push(`Estado inválido en asentamiento "${s.name}": "${s.status}".`);
      break;
    }
  }

  if (Array.isArray(candidate.routes)) {
    const routeIds = new Set<string>();
    for (const rt of candidate.routes) {
      if (!rt.id || routeIds.has(rt.id)) {
        errors.push(`ID de ruta inválido o duplicado: "${rt.id}".`);
        break;
      }
      routeIds.add(rt.id);
      if (!VALID_ROUTE_TYPES.has(rt.routeType)) {
        errors.push(`Tipo de ruta inválido en "${rt.id}": "${rt.routeType}".`);
        break;
      }
      if (!Number.isFinite(rt.lengthKm) || rt.lengthKm < 0) {
        errors.push(`Longitud inválida en ruta "${rt.id}".`);
        break;
      }
    }
  }

  return { valid: errors.length === 0, errors };
}

export function computeWorldProgressStats(doc: WorldAtlasDocument): WorldProgressStats {
  const regionsByStatus: Record<WorldReleaseStatus, number> = {
    disponible: 0,
    en_desarrollo: 0,
    planificada: 0,
  };
  let renamedRegions = 0;
  for (const r of doc.regions) {
    regionsByStatus[r.status] += 1;
    if (r.name.trim() !== r.originalName.trim()) {
      renamedRegions += 1;
    }
  }

  const settlementsByStatus: Record<WorldReleaseStatus, number> = {
    disponible: 0,
    en_desarrollo: 0,
    planificada: 0,
  };
  let settlementsWithPlan = 0;
  let settlementsWithPlayableMap = 0;
  let renamedSettlements = 0;

  for (const s of doc.settlements) {
    settlementsByStatus[s.status] += 1;
    if (s.planId) settlementsWithPlan += 1;
    if (s.linkedMapIds.length > 0) settlementsWithPlayableMap += 1;
    if (s.name.trim() !== s.originalName.trim()) renamedSettlements += 1;
  }

  const routesByType: Record<WorldRouteType, number> = {
    road_primary: 0,
    road_secondary: 0,
    sea_route: 0,
  };
  let totalRoutesKm = 0;
  for (const rt of doc.routes ?? []) {
    routesByType[rt.routeType] += 1;
    totalRoutesKm += rt.lengthKm;
  }

  return {
    totalRegions: doc.regions.length,
    regionsByStatus,
    totalSettlements: doc.settlements.length,
    settlementsByStatus,
    settlementsWithPlan,
    settlementsWithPlayableMap,
    renamedRegions,
    renamedSettlements,
    totalRoutes: (doc.routes ?? []).length,
    routesByType,
    totalRoutesKm: Math.round(totalRoutesKm),
  };
}

export function filterSettlements(
  doc: WorldAtlasDocument,
  filter: SettlementFilterOptions
): WorldSettlement[] {
  const query = (filter.query ?? '').trim().toLowerCase();
  const kindSet = filter.kinds ? new Set(filter.kinds) : null;

  return doc.settlements.filter((s) => {
    if (filter.regionId && s.regionId !== filter.regionId) return false;
    if (kindSet && !kindSet.has(s.kind)) return false;
    if (filter.status && filter.status !== 'todas' && s.status !== filter.status) return false;
    if (filter.onlyWithPlan && !s.planId) return false;
    if (query) {
      const hay = `${s.name} ${s.originalName} ${s.history} ${(s.resources ?? []).join(' ')} ${s.relevantData} ${s.notes}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

export function createCustomSettlement(
  doc: WorldAtlasDocument,
  input: {
    name: string;
    regionId: string;
    x: number;
    y: number;
    kind?: SettlementKind;
    status?: WorldReleaseStatus;
  }
): WorldSettlement {
  const uniqueSuffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const region = doc.regions.find((r) => r.id === input.regionId);
  const kind = input.kind ?? 'aldea';
  const population = 120;
  return {
    id: `settlement-custom-${uniqueSuffix}`,
    regionId: region ? region.id : (doc.regions[0]?.id ?? 'region-1'),
    name: input.name.trim() || 'Nuevo Pueblo',
    originalName: input.name.trim() || 'Nuevo Pueblo',
    kind,
    x: clampCoord01(input.x),
    y: clampCoord01(input.y),
    population,
    areaKm2: estimateSettlementAreaKm2({
      kind,
      population,
      hasPort: false,
      hasWalls: false,
      hasCitadel: false,
    }),
    hasPort: false,
    hasWalls: false,
    hasCitadel: false,
    status: input.status ?? region?.status ?? 'planificada',
    history: '',
    resources: [],
    relevantData: '',
    notes: '',
    planId: null,
    linkedMapIds: [],
  };
}

export function createCustomContinent(input: {
  name: string;
  x: number;
  y: number;
}): WorldContinent {
  const uniqueSuffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const cleanName = input.name.trim() || 'Nuevo Continente';
  return {
    id: `cont-custom-${uniqueSuffix}`,
    name: cleanName,
    originalName: cleanName,
    x: clampCoord01(input.x),
    y: clampCoord01(input.y),
    area: 0,
    areaKm2: 0,
    history: '',
    resources: [],
    relevantData: '',
    notes: '',
  };
}

export function createPlanZone(input: {
  name: string;
  category: SettlementZoneCategory;
  x: number;
  y: number;
}): SettlementPlanZone {
  const uniqueSuffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id: `zone-${uniqueSuffix}`,
    name: input.name.trim() || 'Nueva Zona',
    category: input.category,
    x: clampCoord01(input.x),
    y: clampCoord01(input.y),
    linkedMapId: null,
    notes: '',
  };
}

export function findSettlementPlan(
  doc: WorldAtlasDocument,
  planId: string | null | undefined
): SettlementPlan | null {
  if (!planId) return null;
  return doc.settlementPlans.find((plan) => plan.id === planId) ?? null;
}

export function findNearestRegionId(doc: WorldAtlasDocument, x: number, y: number): string {
  let bestId = doc.regions[0]?.id ?? 'region-1';
  let bestDist = Infinity;
  for (const r of doc.regions) {
    const dx = r.x - x;
    const dy = r.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDist) {
      bestDist = d2;
      bestId = r.id;
    }
  }
  return bestId;
}
