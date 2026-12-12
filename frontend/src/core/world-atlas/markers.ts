import type {
  PlayerMapMarker,
  PlayerMapMarkerCategory,
  PlayerWorldDiscoveryState,
} from './types';

/** Zoom máximo calibrado sobre Escala 6 (7668×5460) antes de perder nitidez en costas y árboles. */
export const WORLD_MAP_MAX_ZOOM = 1.15;

export const MAX_PLAYER_MARKERS = 25;
export const MAX_MARKER_TITLE_LENGTH = 25;

export interface PlayerMarkerCategoryMeta {
  id: PlayerMapMarkerCategory;
  label: string;
  shortLabel: string;
  icon: string;
  color: string;
}

export const PLAYER_MARKER_CATEGORIES: readonly PlayerMarkerCategoryMeta[] = [
  {
    id: 'important',
    label: 'Lugar importante',
    shortLabel: 'Lugar',
    icon: '★',
    color: '#f59e0b',
  },
  {
    id: 'creature',
    label: 'Criatura',
    shortLabel: 'Criatura',
    icon: '🐾',
    color: '#fb7185',
  },
  {
    id: 'resource',
    label: 'Planta / Recurso',
    shortLabel: 'Recurso',
    icon: '🌿',
    color: '#4ade80',
  },
  {
    id: 'treasure',
    label: 'Tesoro',
    shortLabel: 'Tesoro',
    icon: '💎',
    color: '#38bdf8',
  },
  {
    id: 'dungeon',
    label: 'Mazmorra',
    shortLabel: 'Mazmorra',
    icon: '⛩',
    color: '#c084fc',
  },
  {
    id: 'note',
    label: 'Nota / Referencia',
    shortLabel: 'Nota',
    icon: '📌',
    color: '#facc15',
  },
] as const;

const VALID_CATEGORY_SET = new Set<PlayerMapMarkerCategory>(
  PLAYER_MARKER_CATEGORIES.map((c) => c.id)
);

export function getMarkerCategoryMeta(category: PlayerMapMarkerCategory): PlayerMarkerCategoryMeta {
  return (
    PLAYER_MARKER_CATEGORIES.find((item) => item.id === category) ?? PLAYER_MARKER_CATEGORIES[0]
  );
}

export function normalizeMarkerTitle(rawTitle: string): string {
  return rawTitle.replace(/\s+/g, ' ').trim().slice(0, MAX_MARKER_TITLE_LENGTH);
}

function clampNorm(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.round(Math.max(0, Math.min(1, value)) * 100000) / 100000;
}

export function sanitizePlayerMarkers(input: unknown): PlayerMapMarker[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const result: PlayerMapMarker[] = [];

  for (const item of input) {
    if (result.length >= MAX_PLAYER_MARKERS) break;
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const x = Number(rec.x);
    const y = Number(rec.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;

    const title = normalizeMarkerTitle(String(rec.title ?? ''));
    if (!title) continue;

    const rawId = String(rec.id ?? '').trim();
    const id = rawId && !seen.has(rawId) ? rawId.slice(0, 64) : `mk-${result.length + 1}`;
    seen.add(id);

    const rawCategory = String(rec.category ?? '') as PlayerMapMarkerCategory;
    const category: PlayerMapMarkerCategory = VALID_CATEGORY_SET.has(rawCategory)
      ? rawCategory
      : 'important';

    result.push({
      id,
      x: clampNorm(x),
      y: clampNorm(y),
      category,
      title,
      createdAt:
        typeof rec.createdAt === 'string' && rec.createdAt.trim()
          ? rec.createdAt.slice(0, 40)
          : new Date().toISOString(),
    });
  }

  return result;
}

export type AddPlayerMarkerResult =
  | { ok: true; state: PlayerWorldDiscoveryState; marker: PlayerMapMarker }
  | { ok: false; reason: 'limit' | 'empty-title' };

export function addPlayerMarker(
  state: PlayerWorldDiscoveryState,
  input: {
    x: number;
    y: number;
    category: PlayerMapMarkerCategory;
    title: string;
    nowIso?: string;
  }
): AddPlayerMarkerResult {
  const existing = state.customMarkers ?? [];
  if (existing.length >= MAX_PLAYER_MARKERS) {
    return { ok: false, reason: 'limit' };
  }

  const title = normalizeMarkerTitle(input.title);
  if (!title) {
    return { ok: false, reason: 'empty-title' };
  }

  const category: PlayerMapMarkerCategory = VALID_CATEGORY_SET.has(input.category)
    ? input.category
    : 'important';

  const usedIds = new Set(existing.map((m) => m.id));
  let seq = existing.length + 1;
  let id = `mk-${Date.now().toString(36)}-${seq}`;
  while (usedIds.has(id)) {
    seq += 1;
    id = `mk-${Date.now().toString(36)}-${seq}`;
  }

  const marker: PlayerMapMarker = {
    id,
    x: clampNorm(input.x),
    y: clampNorm(input.y),
    category,
    title,
    createdAt: input.nowIso ?? new Date().toISOString(),
  };

  return {
    ok: true,
    marker,
    state: {
      ...state,
      customMarkers: [...existing, marker],
    },
  };
}

export function updatePlayerMarker(
  state: PlayerWorldDiscoveryState,
  markerId: string,
  patch: { title?: string; category?: PlayerMapMarkerCategory }
): PlayerWorldDiscoveryState {
  const existing = state.customMarkers ?? [];
  let changed = false;

  const updated = existing.map((marker) => {
    if (marker.id !== markerId) return marker;
    const nextTitle =
      patch.title !== undefined ? normalizeMarkerTitle(patch.title) || marker.title : marker.title;
    const nextCategory =
      patch.category && VALID_CATEGORY_SET.has(patch.category) ? patch.category : marker.category;
    if (nextTitle === marker.title && nextCategory === marker.category) return marker;
    changed = true;
    return { ...marker, title: nextTitle, category: nextCategory };
  });

  if (!changed) return state;
  return { ...state, customMarkers: updated };
}

export function removePlayerMarker(
  state: PlayerWorldDiscoveryState,
  markerId: string
): PlayerWorldDiscoveryState {
  const existing = state.customMarkers ?? [];
  const next = existing.filter((marker) => marker.id !== markerId);
  if (next.length === existing.length) return state;
  return { ...state, customMarkers: next };
}
