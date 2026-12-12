import {
  computeTravelQuote,
  formatAreaKm2,
  formatDistanceKm,
  getMarkerCategoryMeta,
  getSettlementVisibility,
  MAX_MARKER_TITLE_LENGTH,
  MAX_PLAYER_MARKERS,
  PLAYER_MARKER_CATEGORIES,
  type PlayerMapMarker,
  type PlayerMapMarkerCategory,
  type PlayerWorldDiscoveryState,
  type WorldAtlasDocument,
  type WorldSettlement,
} from '../../core/world-atlas';

export interface PlayerMapFilters {
  showSettlements: boolean;
  showUnknownHints: boolean;
  showRevealedRoads: boolean;
  markerCategories: Record<PlayerMapMarkerCategory, boolean>;
}

export interface PendingMarkerDraft {
  x: number;
  y: number;
  category: PlayerMapMarkerCategory;
  title: string;
}

export type PlayerMapSelection =
  | { type: 'settlement'; id: string }
  | { type: 'marker'; id: string }
  | { type: 'draft' }
  | null;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createDefaultPlayerMapFilters(): PlayerMapFilters {
  return {
    showSettlements: true,
    showUnknownHints: true,
    showRevealedRoads: true,
    markerCategories: {
      important: true,
      creature: true,
      resource: true,
      treasure: true,
      dungeon: true,
      note: true,
    },
  };
}

export function renderSidebarContent(params: {
  atlas: WorldAtlasDocument;
  discovery: PlayerWorldDiscoveryState;
  activeRegionNames: string;
  isFullDev: boolean;
  filters: PlayerMapFilters;
  placingMarker: boolean;
  selection: PlayerMapSelection;
}): string {
  const { atlas, discovery, activeRegionNames, isFullDev, filters, placingMarker, selection } =
    params;

  const markers = discovery.customMarkers ?? [];
  const markerCount = markers.length;
  const limitReached = markerCount >= MAX_PLAYER_MARKERS;

  const countsByCategory: Record<PlayerMapMarkerCategory, number> = {
    important: 0,
    creature: 0,
    resource: 0,
    treasure: 0,
    dungeon: 0,
    note: 0,
  };
  for (const mk of markers) {
    countsByCategory[mk.category] = (countsByCategory[mk.category] ?? 0) + 1;
  }

  const allCatsEnabled = PLAYER_MARKER_CATEGORIES.every((c) => filters.markerCategories[c.id]);

  const categoryGridHtml = PLAYER_MARKER_CATEGORIES.map((cat) => {
    const active = filters.markerCategories[cat.id];
    const count = countsByCategory[cat.id];
    return `
      <button
        type="button"
        class="pmap-cat-tile ${active ? 'is-active' : ''}"
        style="--cat-color:${cat.color}"
        data-pmap-filter-cat="${cat.id}"
        title="Mostrar u ocultar: ${escapeHtml(cat.label)}"
      >
        <span class="pmap-cat-icon" aria-hidden="true">${cat.icon}</span>
        <span class="pmap-cat-label">${escapeHtml(cat.shortLabel)}</span>
        <span class="pmap-cat-count">${count}</span>
      </button>
    `;
  }).join('');

  const markersListHtml =
    markers.length > 0
      ? markers
          .map((mk) => {
            const meta = getMarkerCategoryMeta(mk.category);
            const isSelected = selection?.type === 'marker' && selection.id === mk.id;
            return `
              <button
                type="button"
                class="pmap-marker-row ${isSelected ? 'is-selected' : ''}"
                data-pmap-focus-marker="${escapeHtml(mk.id)}"
              >
                <span class="pmap-marker-row-icon" style="color:${meta.color}" aria-hidden="true">${meta.icon}</span>
                <span class="pmap-marker-row-title">${escapeHtml(mk.title)}</span>
              </button>
            `;
          })
          .join('')
      : `<div class="pmap-empty-hint">Aún no guardaste marcadores. Pulsa <strong>+ Nuevo marcador</strong> y haz clic en el mapa para señalar criaturas, plantas, tesoros o mazmorras.</div>`;

  return `
    <div class="pmap-sidebar-header">
      <div class="pmap-sidebar-title-wrap">
        <h2>🗺 ${escapeHtml(isFullDev ? atlas.world.name : activeRegionNames || atlas.world.name)}</h2>
        <span class="pmap-sidebar-sub">
          ${
            isFullDev
              ? `Vista Dev · ${Math.round(atlas.world.widthKm).toLocaleString('es-AR')} × ${Math.round(atlas.world.heightKm).toLocaleString('es-AR')} km`
              : `${discovery.discoveredSettlementIds.length} descubiertos · ${discovery.mentionedSettlementIds.length} mencionados`
          }
        </span>
      </div>
      <button type="button" class="pmap-icon-btn" data-pmap-toggle-sidebar title="Ocultar panel lateral" aria-label="Ocultar panel lateral">‹</button>
    </div>

    <div class="pmap-sidebar-scroll">
      <section class="pmap-section">
        <div class="pmap-section-head">
          <h3>Filtros del mapa</h3>
        </div>
        <div class="pmap-filter-list">
          <label class="pmap-switch-row">
            <input type="checkbox" data-pmap-filter="settlements" ${filters.showSettlements ? 'checked' : ''} />
            <span>🏘 Ciudades y pueblos</span>
          </label>
          <label class="pmap-switch-row">
            <input type="checkbox" data-pmap-filter="roads" ${filters.showRevealedRoads ? 'checked' : ''} />
            <span>🛤 Caminos revelados</span>
          </label>
          ${
            !isFullDev
              ? `
            <label class="pmap-switch-row" title="Muestra puntos discretos '?' sobre asentamientos aún envueltos en niebla">
              <input type="checkbox" data-pmap-filter="unknownHints" ${filters.showUnknownHints ? 'checked' : ''} />
              <span>❓ Indicios en la niebla</span>
            </label>
          `
              : ''
          }
        </div>
      </section>

      <section class="pmap-section">
        <div class="pmap-section-head">
          <h3>Mis marcadores</h3>
          <span class="pmap-counter-pill ${limitReached ? 'is-full' : ''}">${markerCount} / ${MAX_PLAYER_MARKERS}</span>
        </div>

        <button
          type="button"
          class="pmap-primary-btn ${placingMarker ? 'is-placing' : ''}"
          data-pmap-start-place
          ${!placingMarker && limitReached ? 'disabled' : ''}
          title="${limitReached ? `Límite alcanzado (${MAX_PLAYER_MARKERS} marcadores). Elimina uno para crear otro.` : 'Haz clic en cualquier punto del mapa para guardar un marcador'}"
        >
          ${placingMarker ? '✕ Cancelar colocación' : limitReached ? 'Límite de 25 marcadores' : '+ Nuevo marcador'}
        </button>

        <div class="pmap-cat-actions">
          <span class="pmap-mini-label">Categorías</span>
          <button type="button" class="pmap-link-btn" data-pmap-toggle-all-cats>
            ${allCatsEnabled ? 'Ocultar todos' : 'Mostrar todos'}
          </button>
        </div>

        <div class="pmap-cat-grid">
          ${categoryGridHtml}
        </div>

        <div class="pmap-markers-list">
          ${markersListHtml}
        </div>
      </section>
    </div>
  `;
}

/**
 * Barra inferior integrada en el pie de las dos páginas del libro abierto (`#27`):
 * - Izquierda: filtros anti-spoiler del mapa (Pueblos, Caminos, Indicios ?).
 * - Derecha: creador de marcadores (+ Marcador), chips de categoría y acceso a la lista (X/25).
 */
export function renderBookBottomToolbar(params: {
  discovery: PlayerWorldDiscoveryState;
  isFullDev: boolean;
  filters: PlayerMapFilters;
  placingMarker: boolean;
  markersListOpen: boolean;
}): string {
  const { discovery, isFullDev, filters, placingMarker, markersListOpen } = params;
  const markers = discovery.customMarkers ?? [];
  const markerCount = markers.length;
  const limitReached = markerCount >= MAX_PLAYER_MARKERS;

  const countsByCategory: Record<PlayerMapMarkerCategory, number> = {
    important: 0,
    creature: 0,
    resource: 0,
    treasure: 0,
    dungeon: 0,
    note: 0,
  };
  for (const mk of markers) {
    countsByCategory[mk.category] = (countsByCategory[mk.category] ?? 0) + 1;
  }

  const allCatsEnabled = PLAYER_MARKER_CATEGORIES.every((c) => filters.markerCategories[c.id]);

  const catChipsHtml = PLAYER_MARKER_CATEGORIES.map((cat) => {
    const active = filters.markerCategories[cat.id];
    const count = countsByCategory[cat.id];
    return `
      <button
        type="button"
        class="pmap-book-cat-chip ${active ? 'is-active' : ''}"
        style="--cat-color:${cat.color}"
        data-pmap-filter-cat="${cat.id}"
        title="${escapeHtml(`${cat.label} (${count}) · Clic para mostrar u ocultar`)}"
        aria-pressed="${active ? 'true' : 'false'}"
      >
        <span aria-hidden="true">${cat.icon}</span>
        <span class="pmap-book-cat-count">${count}</span>
      </button>
    `;
  }).join('');

  return `
    <div class="pmap-book-bar-left" role="group" aria-label="Filtros del mapa">
      <span class="pmap-book-bar-label">FILTROS</span>
      <label class="pmap-book-check-pill ${filters.showSettlements ? 'is-checked' : ''}">
        <input type="checkbox" data-pmap-filter="settlements" ${filters.showSettlements ? 'checked' : ''} />
        <span>🏘 Pueblos</span>
      </label>
      <label class="pmap-book-check-pill ${filters.showRevealedRoads ? 'is-checked' : ''}">
        <input type="checkbox" data-pmap-filter="roads" ${filters.showRevealedRoads ? 'checked' : ''} />
        <span>🛤 Caminos</span>
      </label>
      ${
        !isFullDev
          ? `
        <label class="pmap-book-check-pill ${filters.showUnknownHints ? 'is-checked' : ''}" title="Muestra puntos discretos '?' sobre asentamientos aún envueltos en niebla">
          <input type="checkbox" data-pmap-filter="unknownHints" ${filters.showUnknownHints ? 'checked' : ''} />
          <span>❓ Indicios</span>
        </label>
      `
          : ''
      }
    </div>

    <div class="pmap-book-bar-right" role="group" aria-label="Herramientas de marcadores">
      <button
        type="button"
        class="pmap-book-action-btn is-primary ${placingMarker ? 'is-placing' : ''}"
        data-pmap-start-place
        ${!placingMarker && limitReached ? 'disabled' : ''}
        title="${limitReached ? `Límite alcanzado (${MAX_PLAYER_MARKERS} marcadores)` : 'Haz clic y luego pulsa en cualquier lugar del mapa'}"
      >
        ${placingMarker ? '✕ Cancelar' : limitReached ? 'Límite 25/25' : '+ Marcador'}
      </button>

      <div class="pmap-book-cats-strip">
        ${catChipsHtml}
        <button
          type="button"
          class="pmap-book-mini-toggle"
          data-pmap-toggle-all-cats
          title="${allCatsEnabled ? 'Ocultar todas las categorías de marcadores' : 'Mostrar todas las categorías de marcadores'}"
        >
          ${allCatsEnabled ? 'Ocultar' : 'Todos'}
        </button>
      </div>

      <button
        type="button"
        class="pmap-book-action-btn ${markersListOpen ? 'is-active' : ''}"
        data-pmap-toggle-markers-list
        title="Ver y localizar tus marcadores guardados"
      >
        📋 ${markerCount}/${MAX_PLAYER_MARKERS}
      </button>
    </div>
  `;
}

export function renderBookMarkersPopover(params: {
  discovery: PlayerWorldDiscoveryState;
  selection: PlayerMapSelection;
}): string {
  const markers = params.discovery.customMarkers ?? [];
  const rowsHtml =
    markers.length > 0
      ? markers
          .map((mk) => {
            const meta = getMarkerCategoryMeta(mk.category);
            const isSelected = params.selection?.type === 'marker' && params.selection.id === mk.id;
            return `
              <button
                type="button"
                class="pmap-book-marker-row ${isSelected ? 'is-selected' : ''}"
                data-pmap-focus-marker="${escapeHtml(mk.id)}"
              >
                <span class="pmap-marker-row-icon" style="color:${meta.color}" aria-hidden="true">${meta.icon}</span>
                <span class="pmap-marker-row-title">${escapeHtml(mk.title)}</span>
                <small>${escapeHtml(meta.shortLabel)}</small>
              </button>
            `;
          })
          .join('')
      : `<div class="pmap-book-empty-hint">Aún no guardaste marcadores. Pulsa <strong>+ Marcador</strong> y haz clic sobre el mapa.</div>`;

  return `
    <div class="pmap-card-head">
      <h3>Mis Marcadores (${markers.length}/${MAX_PLAYER_MARKERS})</h3>
      <button type="button" class="pmap-icon-btn" data-pmap-close-markers-list title="Cerrar lista" aria-label="Cerrar lista">✕</button>
    </div>
    <div class="pmap-book-popover-list">
      ${rowsHtml}
    </div>
  `;
}

export function renderDetailDrawerContent(params: {
  atlas: WorldAtlasDocument;
  discovery: PlayerWorldDiscoveryState;
  isFullDev: boolean;
  selection: PlayerMapSelection;
  draft: PendingMarkerDraft | null;
}): string {
  const { atlas, discovery, isFullDev, selection, draft } = params;

  if (!selection) return '';

  if (selection.type === 'draft' && draft) {
    return renderMarkerFormCard({
      heading: 'Nuevo marcador',
      category: draft.category,
      title: draft.title,
      submitLabel: 'Guardar marcador',
      mode: 'create',
    });
  }

  if (selection.type === 'marker') {
    const marker = (discovery.customMarkers ?? []).find((m) => m.id === selection.id);
    if (!marker) return '';
    return renderMarkerFormCard({
      heading: 'Marcador personal',
      category: marker.category,
      title: marker.title,
      submitLabel: 'Guardar cambios',
      mode: 'edit',
      marker,
    });
  }

  if (selection.type !== 'settlement') return '';
  const s = atlas.settlements.find((item) => item.id === selection.id);
  if (!s) return '';
  return renderSettlementDetailCard(atlas, discovery, s, isFullDev);
}

function renderMarkerFormCard(params: {
  heading: string;
  category: PlayerMapMarkerCategory;
  title: string;
  submitLabel: string;
  mode: 'create' | 'edit';
  marker?: PlayerMapMarker;
}): string {
  const { heading, category, title, submitLabel, mode, marker } = params;
  const catButtons = PLAYER_MARKER_CATEGORIES.map(
    (cat) => `
      <button
        type="button"
        class="pmap-cat-pick ${cat.id === category ? 'is-selected' : ''}"
        style="--cat-color:${cat.color}"
        data-pmap-form-cat="${cat.id}"
        title="${escapeHtml(cat.label)}"
      >
        <span aria-hidden="true">${cat.icon}</span>
        <span>${escapeHtml(cat.shortLabel)}</span>
      </button>
    `
  ).join('');

  return `
    <div class="pmap-card-head">
      <h3>${escapeHtml(heading)}</h3>
      <button type="button" class="pmap-icon-btn" data-pmap-close-card title="Cerrar ficha" aria-label="Cerrar ficha">✕</button>
    </div>

    <form class="pmap-marker-form" data-pmap-marker-form="${mode}" ${marker ? `data-marker-id="${escapeHtml(marker.id)}"` : ''}>
      <div class="pmap-field">
        <label>Tipo de marcador</label>
        <div class="pmap-cat-picker">${catButtons}</div>
      </div>

      <div class="pmap-field">
        <div class="pmap-field-label-row">
          <label for="pmap-marker-title-input">Título</label>
          <span class="pmap-char-count" data-pmap-char-count>${title.length} / ${MAX_MARKER_TITLE_LENGTH}</span>
        </div>
        <input
          id="pmap-marker-title-input"
          type="text"
          maxlength="${MAX_MARKER_TITLE_LENGTH}"
          value="${escapeHtml(title)}"
          placeholder="Ej. Cueva de cristales"
          autocomplete="off"
          required
          data-pmap-marker-title
        />
      </div>

      <div class="pmap-card-actions">
        <button type="submit" class="pmap-primary-btn">${escapeHtml(submitLabel)}</button>
        ${
          mode === 'edit' && marker
            ? `<button type="button" class="pmap-danger-btn" data-pmap-delete-marker="${escapeHtml(marker.id)}">Eliminar</button>`
            : `<button type="button" class="pmap-ghost-btn" data-pmap-cancel-draft>Cancelar</button>`
        }
      </div>
    </form>
  `;
}

function renderSettlementDetailCard(
  atlas: WorldAtlasDocument,
  discovery: PlayerWorldDiscoveryState,
  s: WorldSettlement,
  isFullDev: boolean
): string {
  const vis = isFullDev ? 'discovered' : getSettlementVisibility(s.id, discovery);
  const isCurrent = discovery.currentSettlementId === s.id;
  const region = atlas.regions.find((r) => r.id === s.regionId);

  const devPreviewButtons =
    import.meta.env.DEV && !isFullDev && vis !== 'discovered'
      ? `
        <div class="pmap-dev-sim-row">
          ${
            vis === 'unknown'
              ? `<button type="button" class="pmap-ghost-btn" data-pmap-sim-mention="${escapeHtml(s.id)}">🧪 Dev: Mencionado</button>`
              : ''
          }
          <button type="button" class="pmap-ghost-btn" data-pmap-sim-discover="${escapeHtml(s.id)}">🧪 Dev: Descubrir área</button>
        </div>
      `
      : '';

  if (vis === 'unknown') {
    return `
      <div class="pmap-card-head">
        <h3>Lugar inexplorado</h3>
        <button type="button" class="pmap-icon-btn" data-pmap-close-card title="Cerrar ficha" aria-label="Cerrar ficha">✕</button>
      </div>
      <div class="player-map-detail-meta">
        <div><strong>Estado:</strong> Envuelto en niebla</div>
        <div><strong>Región:</strong> ${escapeHtml(region?.name ?? 'Desconocida')}</div>
      </div>
      <p class="player-map-detail-text">
        Aún no has visitado ni escuchado rumores sobre este lugar. Explora esta zona o conversa con viajeros para despejar el mapa.
      </p>
      ${devPreviewButtons}
    `;
  }

  const travelHtml = buildTravelEstimateHtml(atlas, discovery, s);
  const resourcesHtml =
    (s.resources ?? []).length > 0
      ? `<div class="player-map-chips">${s.resources.map((r) => `<span class="player-map-chip">${escapeHtml(r)}</span>`).join('')}</div>`
      : '<span class="pmap-sidebar-sub">Aún sin recursos catalogados.</span>';

  return `
    <div class="pmap-card-head">
      <h3>${isCurrent ? '📍 ' : ''}${escapeHtml(s.name)}</h3>
      <button type="button" class="pmap-icon-btn" data-pmap-close-card title="Cerrar ficha" aria-label="Cerrar ficha">✕</button>
    </div>
    <div class="player-map-detail-meta">
      <div><strong>Categoría:</strong> ${escapeHtml(s.kind)} · <strong>Región:</strong> ${escapeHtml(region?.name ?? '—')}</div>
      <div><strong>Superficie:</strong> ${formatAreaKm2(s.areaKm2)}</div>
      <div><strong>Exploración:</strong> ${isCurrent ? 'Tu ubicación actual' : vis === 'discovered' ? 'Descubierto' : 'Mencionado (sin visitar)'}</div>
    </div>

    ${
      s.history
        ? `<p class="player-map-detail-text">${escapeHtml(s.history)}</p>`
        : '<p class="player-map-detail-text">Crónica local pendiente de descubrir.</p>'
    }

    ${s.relevantData ? `<div class="player-map-detail-meta"><strong>Datos relevantes:</strong><span>${escapeHtml(s.relevantData)}</span></div>` : ''}

    <div>
      <div class="pmap-section-mini-title">RECURSOS CONOCIDOS</div>
      ${resourcesHtml}
    </div>

    ${travelHtml}
    ${devPreviewButtons}
  `;
}

function buildTravelEstimateHtml(
  atlas: WorldAtlasDocument,
  discovery: PlayerWorldDiscoveryState,
  target: WorldSettlement
): string {
  if (!discovery.currentSettlementId) return '';
  if (discovery.currentSettlementId === target.id) {
    return '<div class="player-map-detail-meta"><strong>📍 Estás aquí ahora mismo.</strong></div>';
  }
  const quote = computeTravelQuote(atlas, discovery.currentSettlementId, target.id);
  if (!quote.reachable) {
    return '<div class="player-map-detail-meta"><strong>🧭 Viaje:</strong> Sin ruta directa registrada desde tu ubicación actual.</div>';
  }
  return `
    <div class="player-map-detail-meta">
      <div><strong>🧭 Distancia desde tu ubicación:</strong> ${formatDistanceKm(quote.totalDistanceKm)}</div>
      <div><strong>💰 Tarifa futura estimada:</strong> ~${quote.estimatedCostGold.toLocaleString('es-AR')} oro</div>
      <div style="font-size:0.72rem;opacity:0.78;">Sistema de viajes pagos próximamente disponible.</div>
    </div>
  `;
}
