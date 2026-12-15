import type { BiomeId, EventCategory, ReleaseStatus, RouteType, StampKind } from './types';

export interface BiomeMeta {
  id: BiomeId;
  label: string;
  color: string;
  swatch: string;
}

/**
 * Paleta física inspirada en Imagen 1 (Inkarnate RPG colorido y orgánico):
 * tonos cálidos/oliva en llanuras, verdes intensos en bosques, arenas doradas en desiertos,
 * nieve brillante en cumbres/norte y ámbar otoñal.
 */
export const BIOME_CATALOG: BiomeMeta[] = [
  { id: 'plains', label: 'Llanura cálida', color: '#b5ab68', swatch: '#b5ab68' },
  { id: 'grassland', label: 'Pradera verde', color: '#8ea154', swatch: '#8ea154' },
  { id: 'forest', label: 'Bosque templado', color: '#5b7d42', swatch: '#5b7d42' },
  { id: 'forest-dense', label: 'Bosque profundo', color: '#3b6136', swatch: '#3b6136' },
  { id: 'jungle', label: 'Selva tropical', color: '#2d5c32', swatch: '#2d5c32' },
  { id: 'autumn', label: 'Bosque otoñal', color: '#9c5a34', swatch: '#9c5a34' },
  { id: 'savanna', label: 'Sabana dorada', color: '#cbb16a', swatch: '#cbb16a' },
  { id: 'desert', label: 'Desierto arena', color: '#e2c484', swatch: '#e2c484' },
  { id: 'taiga', label: 'Taiga fría', color: '#4d6b53', swatch: '#4d6b53' },
  { id: 'tundra', label: 'Tundra boreal', color: '#9aa396', swatch: '#9aa396' },
  { id: 'snow', label: 'Nieve / Glaciar', color: '#e7edf2', swatch: '#e7edf2' },
  { id: 'highland', label: 'Tierras altas', color: '#8c8369', swatch: '#8c8369' },
  { id: 'mountain-rock', label: 'Roca cordillera', color: '#78716b', swatch: '#78716b' },
  { id: 'wetland', label: 'Pantano / Humedal', color: '#4d6654', swatch: '#4d6654' },
];

export const BIOME_BY_ID: Record<BiomeId, BiomeMeta> = Object.fromEntries(
  BIOME_CATALOG.map((b) => [b.id, b])
) as Record<BiomeId, BiomeMeta>;

export interface StampMeta {
  kind: StampKind;
  label: string;
  shortLabel: string;
  baseWidth: number;
  anchorY: number; // 0..1 vertical pivot near the base of the stamp
  file: string;
}

export const STAMP_CATALOG: StampMeta[] = [
  { kind: 'mountain-snow', label: 'Montaña nevada', shortLabel: 'M. Nevada', baseWidth: 34, anchorY: 0.78, file: 'mountain-snow.png' },
  { kind: 'mountain-rock', label: 'Cordillera rocosa', shortLabel: 'Cordillera', baseWidth: 32, anchorY: 0.78, file: 'mountain-rock.png' },
  { kind: 'volcano', label: 'Volcán activo', shortLabel: 'Volcán', baseWidth: 30, anchorY: 0.82, file: 'volcano.png' },
  { kind: 'hills', label: 'Colinas', shortLabel: 'Colinas', baseWidth: 26, anchorY: 0.76, file: 'hills.png' },
  { kind: 'desert-mesa', label: 'Meseta / Cañón', shortLabel: 'Meseta', baseWidth: 28, anchorY: 0.80, file: 'desert-mesa.png' },
  { kind: 'cave', label: 'Cueva / Caverna', shortLabel: 'Cueva', baseWidth: 22, anchorY: 0.82, file: 'cave.png' },
  { kind: 'forest-pine', label: 'Bosque de pinos', shortLabel: 'Pinos', baseWidth: 20, anchorY: 0.82, file: 'forest-pine.png' },
  { kind: 'forest-deciduous', label: 'Bosque frondoso', shortLabel: 'Bosque', baseWidth: 20, anchorY: 0.82, file: 'forest-deciduous.png' },
  { kind: 'forest-autumn', label: 'Bosque otoñal', shortLabel: 'Otoñal', baseWidth: 20, anchorY: 0.82, file: 'forest-autumn.png' },
  { kind: 'forest-snow', label: 'Pinos nevados', shortLabel: 'Pinos nieve', baseWidth: 20, anchorY: 0.82, file: 'forest-snow.png' },
  { kind: 'forest-jungle', label: 'Selva / Palmeras', shortLabel: 'Selva', baseWidth: 20, anchorY: 0.82, file: 'forest-jungle.png' },
  { kind: 'fortress', label: 'Fortaleza / Ciudadela', shortLabel: 'Fortaleza', baseWidth: 22, anchorY: 0.84, file: 'fortress.png' },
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
