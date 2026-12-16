import type { BiomeId, EventCategory, ReleaseStatus, RouteType, StampKind } from './types';

export type TerrainTextureFamily = 'grass' | 'sand' | 'forest' | 'rock' | 'snow';

export interface BiomeMeta {
  id: BiomeId;
  label: string;
  color: string;
  swatch: string;
  family: TerrainTextureFamily;
}

/**
 * Paleta física inspirada en Imagen 1 (Inkarnate RPG colorido y orgánico),
 * diferenciando claramente praderas verdes, sabanas secas, arenas doradas de desierto,
 * suelos de bosque profundo, roca de tierras altas y nieve brillante.
 */
export const BIOME_CATALOG: BiomeMeta[] = [
  { id: 'plains', label: 'Llanura (sin árboles)', color: '#9baa58', swatch: '#9baa58', family: 'grass' },
  { id: 'grassland', label: 'Pradera (sin árboles)', color: '#7b994a', swatch: '#7b994a', family: 'grass' },
  { id: 'forest', label: 'Bosque poco poblado', color: '#618744', swatch: '#618744', family: 'grass' },
  { id: 'forest-dense', label: 'Bosque muy poblado', color: '#355c32', swatch: '#355c32', family: 'forest' },
  { id: 'jungle', label: 'Selva muy poblada', color: '#2b5e34', swatch: '#2b5e34', family: 'forest' },
  { id: 'autumn', label: 'Otoñal poco poblado', color: '#b57b42', swatch: '#b57b42', family: 'grass' },
  { id: 'autumn-dense', label: 'Otoñal muy poblado', color: '#9c4b27', swatch: '#9c4b27', family: 'forest' },
  { id: 'savanna', label: 'Sabana seca', color: '#c8ac64', swatch: '#c8ac64', family: 'sand' },
  { id: 'desert', label: 'Desierto arena', color: '#e6ca8a', swatch: '#e6ca8a', family: 'sand' },
  { id: 'taiga', label: 'Taiga poco poblada', color: '#4d7054', swatch: '#4d7054', family: 'grass' },
  { id: 'tundra', label: 'Tundra boreal', color: '#9ca89e', swatch: '#9ca89e', family: 'rock' },
  { id: 'snow', label: 'Nieve / Glaciar', color: '#e9eff5', swatch: '#e9eff5', family: 'snow' },
  { id: 'highland', label: 'Tierras altas', color: '#8a8272', swatch: '#8a8272', family: 'rock' },
  { id: 'mountain-rock', label: 'Roca cordillera', color: '#78716b', swatch: '#78716b', family: 'rock' },
  { id: 'wetland', label: 'Pantano / Humedal', color: '#466452', swatch: '#466452', family: 'forest' },
];

export const BIOME_BY_ID: Record<BiomeId, BiomeMeta> = Object.fromEntries(
  BIOME_CATALOG.map((b) => [b.id, b])
) as Record<BiomeId, BiomeMeta>;

export type StampPlacementRule = 'land-only' | 'any';

export interface StampMeta {
  kind: StampKind;
  label: string;
  shortLabel: string;
  baseWidth: number;
  aspectRatio: number; // height / width of the PNG stamp for exact full-box collision (top + sides + bottom)
  anchorY: number; // 0..1 vertical pivot near the base of the stamp
  file: string;
  placement: StampPlacementRule;
  minScale: number;
  requiresName?: boolean;
}

export const STAMP_CATALOG: StampMeta[] = [
  { kind: 'mountain-snow', label: 'Montaña nevada', shortLabel: 'M. Nevada', baseWidth: 34, aspectRatio: 0.74, anchorY: 0.78, file: 'mountain-snow.png', placement: 'land-only', minScale: 0.36 },
  { kind: 'mountain-rock', label: 'Cordillera rocosa', shortLabel: 'Cordillera', baseWidth: 32, aspectRatio: 0.69, anchorY: 0.78, file: 'mountain-rock.png', placement: 'land-only', minScale: 0.36 },
  { kind: 'volcano', label: 'Volcán activo', shortLabel: 'Volcán', baseWidth: 30, aspectRatio: 0.75, anchorY: 0.82, file: 'volcano.png', placement: 'land-only', minScale: 0.38 },
  { kind: 'hills', label: 'Colinas', shortLabel: 'Colinas', baseWidth: 26, aspectRatio: 0.56, anchorY: 0.76, file: 'hills.png', placement: 'land-only', minScale: 0.35 },
  { kind: 'desert-mesa', label: 'Meseta / Cañón', shortLabel: 'Meseta', baseWidth: 28, aspectRatio: 0.71, anchorY: 0.80, file: 'desert-mesa.png', placement: 'land-only', minScale: 0.36 },
  { kind: 'cave', label: 'Cueva rocosa (Meseta/Tierra)', shortLabel: 'Cueva roca', baseWidth: 11.5, aspectRatio: 0.80, anchorY: 0.82, file: 'cave.png', placement: 'any', minScale: 0.40 },
  { kind: 'cave-forest', label: 'Cueva de bosque (Musgo/Raíces)', shortLabel: 'Cueva bosque', baseWidth: 11.5, aspectRatio: 0.82, anchorY: 0.82, file: 'cave-forest.png', placement: 'any', minScale: 0.40 },
  { kind: 'cave-snow', label: 'Cueva helada (Montaña nevada)', shortLabel: 'Cueva nieve', baseWidth: 11.5, aspectRatio: 0.82, anchorY: 0.82, file: 'cave-snow.png', placement: 'any', minScale: 0.40 },
  { kind: 'cave-sea', label: 'Gruta marina (Mar/Costa)', shortLabel: 'Gruta marina', baseWidth: 12.5, aspectRatio: 0.80, anchorY: 0.80, file: 'cave-sea.png', placement: 'any', minScale: 0.40 },
  { kind: 'forest-pine', label: 'Bosque especial (Pinos)', shortLabel: 'B. Pinos', baseWidth: 20, aspectRatio: 0.90, anchorY: 0.82, file: 'forest-pine.png', placement: 'land-only', minScale: 0.36, requiresName: true },
  { kind: 'forest-deciduous', label: 'Bosque especial (Frondoso)', shortLabel: 'B. Frondoso', baseWidth: 20, aspectRatio: 0.87, anchorY: 0.82, file: 'forest-deciduous.png', placement: 'land-only', minScale: 0.36, requiresName: true },
  { kind: 'forest-autumn', label: 'Bosque especial (Otoñal)', shortLabel: 'B. Otoñal', baseWidth: 20, aspectRatio: 0.86, anchorY: 0.82, file: 'forest-autumn.png', placement: 'land-only', minScale: 0.36, requiresName: true },
  { kind: 'forest-snow', label: 'Bosque especial (Nevado)', shortLabel: 'B. Nevado', baseWidth: 20, aspectRatio: 0.88, anchorY: 0.82, file: 'forest-snow.png', placement: 'land-only', minScale: 0.36, requiresName: true },
  { kind: 'forest-jungle', label: 'Bosque especial (Selva)', shortLabel: 'B. Selva', baseWidth: 20, aspectRatio: 0.83, anchorY: 0.82, file: 'forest-jungle.png', placement: 'land-only', minScale: 0.36, requiresName: true },
  { kind: 'fortress', label: 'Fortaleza / Ciudadela', shortLabel: 'Fortaleza', baseWidth: 22, aspectRatio: 0.88, anchorY: 0.84, file: 'fortress.png', placement: 'land-only', minScale: 0.36 },
];

export const STAMP_BY_KIND: Record<StampKind, StampMeta> = Object.fromEntries(
  STAMP_CATALOG.map((s) => [s.kind, s])
) as Record<StampKind, StampMeta>;

export const EVENT_CATEGORY_META: Record<EventCategory, { label: string; color: string; badge: string }> = {
  combate: { label: 'Combate / Guerra', color: '#ef4444', badge: '⚔' },
  historia: { label: 'Evento de Historia', color: '#a855f7', badge: '★' },
  comercio: { label: 'Feria / Comercio', color: '#f59e0b', badge: '◈' },
  clima: { label: 'Anomalía / Clima', color: '#38bdf8', badge: '❄' },
  jefe: { label: 'Jefe de Mundo', color: '#f97316', badge: '☠' },
  exploracion: { label: 'Exploración / Ruina', color: '#22c55e', badge: '✦' },
};

export const RELEASE_STATUS_META: Record<ReleaseStatus, { label: string; color: string }> = {
  disponible: { label: 'Disponible', color: '#22c55e' },
  en_desarrollo: { label: 'En curso', color: '#f59e0b' },
  planificada: { label: 'Planificada', color: '#94a3b8' },
};

export function getReleaseStatusMeta(status: string | undefined): { label: string; color: string } {
  if (status === 'disponible') return RELEASE_STATUS_META.disponible;
  if (status === 'en_desarrollo' || status === 'en-desarrollo') {
    return RELEASE_STATUS_META.en_desarrollo;
  }
  return RELEASE_STATUS_META.planificada;
}

export const ROUTE_TYPE_META: Record<RouteType, { label: string; color: string; width: number; dash: number[] }> = {
  road_primary: { label: 'Camino principal', color: '#d97736', width: 1.5, dash: [] },
  road_secondary: { label: 'Sendero secundario', color: '#b88954', width: 0.95, dash: [3.5, 2.5] },
  sea_route: { label: 'Ruta marítima', color: '#8ad4e8', width: 0.95, dash: [4.5, 4] },
};
