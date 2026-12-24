import '../../styles/player-world-map.css';
import { getBackendApiBaseUrl } from '../../core/api-config';
import { getAudioEngine } from '../../platform/audio';
import {
  addPlayerMarker,
  computeRegionsBounds,
  createInitialDiscoveryState,
  discoverSettlement,
  getMarkerCategoryMeta,
  getPlayableRegions,
  getSettlementVisibility,
  MAX_MARKER_TITLE_LENGTH,
  MAX_PLAYER_MARKERS,
  mentionSettlement,
  PLAYER_MARKER_CATEGORIES,
  removePlayerMarker,
  sanitizePlayerMarkers,
  updatePlayerMarker,
  type NormalizedBounds,
  type PlayerMapMarkerCategory,
  type PlayerWorldDiscoveryState,
  type WorldAtlasDocument,
} from '../../core/world-atlas';
import {
  createDefaultPlayerMapFilters,
  escapeHtml,
  renderBookBottomToolbar,
  renderBookMarkersPopover,
  renderDetailDrawerContent,
  renderSidebarContent,
  type PendingMarkerDraft,
  type PlayerMapFilters,
  type PlayerMapSelection,
} from './player-world-map-sidebar';
import { PlayerWorldMapCanvasRenderer } from './player-world-map-renderer';
import { editableWorldToAtlas } from '../../world-editable/atlas-adapter';
import { loadEditableWorldForPlayer } from '../../world-editable/repository';
import type { EditableWorldDocument } from '../../world-editable/types';

const DISCOVERY_STORAGE_KEY = 'kimawen.player.world-discovery.v1';
const LEGACY_DISCOVERY_STORAGE_KEY = 'kymos.player.world-discovery.v1';
const PLAYER_MAP_DEFAULT_ZOOM = 1.0;
const PLAYER_MAP_MIN_ZOOM = 0.75;
const PLAYER_MAP_MAX_ZOOM = 1.25;

export interface PlayerWorldMapModalOptions {
  host: HTMLElement;
  playerId: string;
  /**
   * Cuando se monta dentro del Menú General («Guía del Viajero», `T-037`),
   * ocupa `position: absolute; inset: 0;` debajo de la barra superior del libro
   * y omite el botón duplicado `✕`.
   */
  embeddedInMenu?: boolean;
  onVisibilityChange?: (open: boolean) => void;
}

interface MapPin {
  el: HTMLElement;
  normX: number;
  normY: number;
  minZoom: number;
  alwaysShow: boolean;
  visible: boolean;
}

function loadStoredDiscovery(atlas: WorldAtlasDocument): PlayerWorldDiscoveryState {
  const fallback = createInitialDiscoveryState(atlas);
  try {
    const raw = (window.localStorage.getItem(DISCOVERY_STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_DISCOVERY_STORAGE_KEY));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PlayerWorldDiscoveryState>;
      if (Array.isArray(parsed.discoveredSettlementIds) && Array.isArray(parsed.unlockedRegionIds)) {
        return {
          currentSettlementId: parsed.currentSettlementId ?? fallback.currentSettlementId,
          unlockedRegionIds:
            parsed.unlockedRegionIds.length > 0 ? parsed.unlockedRegionIds : fallback.unlockedRegionIds,
          discoveredSettlementIds:
            parsed.discoveredSettlementIds.length > 0
              ? parsed.discoveredSettlementIds
              : fallback.discoveredSettlementIds,
          mentionedSettlementIds: Array.isArray(parsed.mentionedSettlementIds)
            ? parsed.mentionedSettlementIds
            : [],
          customMarkers: sanitizePlayerMarkers(parsed.customMarkers),
        };
      }
    }
  } catch {
    // Fallback al estado inicial
  }
  return fallback;
}

function persistDiscoveryLocal(state: PlayerWorldDiscoveryState): void {
  try {
    window.localStorage.setItem(DISCOVERY_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Almacenamiento no disponible
  }
}

/**
 * Pantalla inmersiva del Mapa del Mundo (100vw × 100vh) para el jugador en partida:
 * - Relieve topográfico colorido (`mundo-altura.webp`) revelado tras la niebla estilo Genshin Impact.
 * - Caminos vectoriales recortados por la misma niebla (cero spoilers).
 * - Barra lateral colapsable con filtros anti-spoiler y hasta 25 marcadores personales (≤ 25 chars).
 * - Zoom máximo calibrado a 115% (`WORLD_MAP_MAX_ZOOM`) para mantener nitidez absoluta.
 * - En Desarrollo (`import.meta.env.DEV`): incluye toggle exclusivo para alternar entre
 *   «Vista Jugador (Versión actual)» y «Mapa completo (Dev)».
 */
export class PlayerWorldMapModal {
  private host: HTMLElement;
  private readonly playerId: string;
  private readonly embeddedInMenu: boolean;
  private readonly onVisibilityChange?: (open: boolean) => void;

  private atlas: WorldAtlasDocument | null = null;
  private editableDoc: EditableWorldDocument | null = null;
  private discovery: PlayerWorldDiscoveryState | null = null;
  private openState = false;
  private devFullMapMode = false;
  private sidebarOpen = true;
  private markersListOpen = false;
  private filters: PlayerMapFilters = createDefaultPlayerMapFilters();
  private placingMarker = false;
  private pendingDraft: PendingMarkerDraft | null = null;
  private selection: PlayerMapSelection = null;

  private viewportEl: HTMLDivElement | null = null;
  private canvasEl: HTMLCanvasElement | null = null;
  private pinsEl: HTMLDivElement | null = null;
  private zoomBadgeEl: HTMLSpanElement | null = null;
  private sidebarEl: HTMLElement | null = null;
  private sidebarOpenBtnEl: HTMLButtonElement | null = null;
  private detailCardEl: HTMLElement | null = null;
  private placeBannerEl: HTMLElement | null = null;
  private markersPopoverEl: HTMLElement | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private readonly canvasRenderer = new PlayerWorldMapCanvasRenderer();

  private viewportWidth = 1200;
  private viewportHeight = 620;
  private rafId: number | null = null;
  private lastZoomLabel = '';
  private isCameraInteracting = false;
  private cameraSettleTimer: number | null = null;

  private mapWidth = 7668;
  private mapHeight = 5460;
  private scale = PLAYER_MAP_DEFAULT_ZOOM;
  private minScale = PLAYER_MAP_MIN_ZOOM;
  private readonly maxScale = PLAYER_MAP_MAX_ZOOM;
  private offsetX = 0;
  private offsetY = 0;
  /**
   * Encuadre de origen del jugador (región inicial / ubicación actual) usado al abrir
   * el mapa y al pulsar «Centrar / Origen». El paneo y zoom-out quedan libres sobre
   * todo el atlas (`0..1`) para explorar la escala del mundo oscurecido.
   */
  private homeBounds: NormalizedBounds = {
    minX: 0,
    maxX: 1,
    minY: 0,
    maxY: 1,
    centerX: 0.5,
    centerY: 0.5,
    width: 1,
    height: 1,
  };

  private isDragging = false;
  private dragMoved = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragOriginX = 0;
  private dragOriginY = 0;
  private pins: MapPin[] = [];
  private disposed = false;
  private remoteHydrated = false;

  constructor(options: PlayerWorldMapModalOptions) {
    this.host = options.host;
    this.playerId = options.playerId || 'local-traveler';
    this.embeddedInMenu = Boolean(options.embeddedInMenu);
    this.onVisibilityChange = options.onVisibilityChange;
  }

  public isOpen(): boolean {
    return this.openState;
  }

  /**
   * Permite reasignar el contenedor DOM donde se monta el atlas (usado por la Guía del Viajero
   * al incrustar el mapa dentro de las páginas del libro abierto conservando caché y estado).
   */
  public setHost(nextHost: HTMLElement): void {
    if (this.host === nextHost) return;
    if (this.openState) {
      this.close();
    }
    this.host = nextHost;
  }

  /**
   * Devuelve un resumen ligero del progreso de exploración y marcadores
   * (incluso antes de abrir el mapa por primera vez, leyendo `localStorage`).
   */
  public getDiscoverySummary(): { discoveredCount: number; markersCount: number } {
    if (this.discovery) {
      return {
        discoveredCount: Math.max(1, this.discovery.discoveredSettlementIds.length),
        markersCount: this.discovery.customMarkers.length,
      };
    }
    try {
      const raw = (window.localStorage.getItem(DISCOVERY_STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_DISCOVERY_STORAGE_KEY));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PlayerWorldDiscoveryState>;
        const discoveredCount = Array.isArray(parsed.discoveredSettlementIds)
          ? Math.max(1, parsed.discoveredSettlementIds.length)
          : 1;
        const markersCount = sanitizePlayerMarkers(parsed.customMarkers).length;
        return { discoveredCount, markersCount };
      }
    } catch {
      // Fallback
    }
    return { discoveredCount: 1, markersCount: 0 };
  }

  /**
   * Cancela únicamente una colocación o borrador de marcador activo sin cerrar el mapa.
   */
  public cancelActivePlacement(): boolean {
    if (!this.openState) return false;
    if (this.placingMarker || this.pendingDraft || this.markersListOpen) {
      this.placingMarker = false;
      this.pendingDraft = null;
      this.markersListOpen = false;
      if (this.selection?.type === 'draft') this.selection = null;
      this.refreshInteractiveUi();
      return true;
    }
    return false;
  }

  public async toggle(): Promise<void> {
    if (this.openState) {
      this.close();
    } else {
      await this.open();
    }
  }

  /**
   * Gestiona la tecla Escape de forma escalonada:
   * primero cancela colocación o borrador de marcador, luego cierra el mapa.
   */
  public handleEscape(): boolean {
    if (!this.openState) return false;
    if (this.placingMarker || this.pendingDraft) {
      this.placingMarker = false;
      this.pendingDraft = null;
      if (this.selection?.type === 'draft') this.selection = null;
      this.refreshInteractiveUi();
      return true;
    }
    this.close();
    return true;
  }

  public async open(): Promise<void> {
    if (this.disposed || this.openState) return;
    this.openState = true;
    this.host.classList.remove('hidden');
    this.onVisibilityChange?.(true);

    if (!this.atlas) {
      if (this.embeddedInMenu) {
        this.host.innerHTML = `
          <div class="pmap-book-layout" role="status" aria-live="polite">
            <div class="pmap-book-loading-state">
              <span class="pmap-loading-compass" aria-hidden="true">🧭</span>
              <strong>Desplegando el Atlas de Kimawen...</strong>
              <span>Consultando continentes, relieves y marcadores del viajero</span>
              <div class="pmap-loading-bar" aria-hidden="true"><div class="pmap-loading-bar-fill"></div></div>
            </div>
          </div>
        `;
      } else {
        this.host.innerHTML = `
          <div class="player-map-fullscreen">
            <div class="player-map-loading">
              <span class="pmap-loading-compass" aria-hidden="true">🧭</span>
              <strong>Desplegando el Atlas de Kimawen...</strong>
            </div>
          </div>
        `;
      }
      this.atlas = await this.fetchAtlas();
      if (this.disposed || !this.openState) return;
      if (!this.atlas) {
        const rootClass = this.embeddedInMenu ? 'pmap-book-layout' : 'player-map-fullscreen';
        this.host.innerHTML = `
          <div class="${rootClass}">
            <div class="${this.embeddedInMenu ? 'pmap-book-loading-state' : 'player-map-loading'}">
              <p>No se pudo cargar el Atlas del Mundo en este momento.</p>
              ${
                this.embeddedInMenu
                  ? ''
                  : '<button type="button" class="player-map-action-btn" data-player-map-close>Cerrar</button>'
              }
            </div>
          </div>
        `;
        this.host
          .querySelector('[data-player-map-close]')
          ?.addEventListener('click', () => this.close());
        return;
      }
      this.discovery = loadStoredDiscovery(this.atlas);
    }

    if (!this.remoteHydrated && this.atlas && this.discovery) {
      this.remoteHydrated = true;
      await this.hydrateRemoteDiscovery(this.atlas);
      if (this.disposed || !this.openState) return;
    }

    this.mountScreen();
  }

  public close(): void {
    if (!this.openState) return;
    this.openState = false;
    this.placingMarker = false;
    this.pendingDraft = null;
    this.markersListOpen = false;
    this.detachViewportListeners();
    this.host.classList.add('hidden');
    this.host.innerHTML = '';
    this.onVisibilityChange?.(false);
  }

  public dispose(): void {
    this.disposed = true;
    this.close();
  }

  private async fetchAtlas(): Promise<WorldAtlasDocument | null> {
    // Fuente única compartida: el Mapamundi Editable (`dev` -> `develop` -> `main`)
    const editableDoc = await loadEditableWorldForPlayer();
    if (editableDoc) {
      this.editableDoc = editableDoc;
      return editableWorldToAtlas(editableDoc);
    }

    // Respaldo heredado únicamente si el Mapamundi Editable no estuviera disponible
    this.editableDoc = null;
    const apiBase = getBackendApiBaseUrl();
    const scope = import.meta.env.DEV ? 'dev' : 'playable';

    if (apiBase) {
      try {
        const res = await fetch(`${apiBase}/api/world?scope=${scope}`, { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as { ok?: boolean; atlas?: WorldAtlasDocument };
          if (data.ok && data.atlas) return data.atlas;
        }
      } catch {
        // Fallback estático
      }
    }

    try {
      const res = await fetch('./world/world-atlas.json', { cache: 'no-store' });
      if (!res.ok) return null;
      return (await res.json()) as WorldAtlasDocument;
    } catch {
      return null;
    }
  }

  private async hydrateRemoteDiscovery(atlas: WorldAtlasDocument): Promise<void> {
    const apiBase = getBackendApiBaseUrl();
    if (!apiBase || !this.discovery) return;
    try {
      const res = await fetch(
        `${apiBase}/api/world/discovery/${encodeURIComponent(this.playerId)}`,
        { cache: 'no-store' }
      );
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        discovery?: Partial<PlayerWorldDiscoveryState>;
      };
      if (!data.ok || !data.discovery) return;
      const remote = data.discovery;
      const fallback = createInitialDiscoveryState(atlas);
      const hasRemoteData =
        (remote.discoveredSettlementIds?.length ?? 0) > 0 ||
        (remote.customMarkers?.length ?? 0) > 0;
      if (!hasRemoteData) return;

      this.discovery = {
        currentSettlementId: remote.currentSettlementId ?? this.discovery.currentSettlementId,
        unlockedRegionIds:
          remote.unlockedRegionIds && remote.unlockedRegionIds.length > 0
            ? remote.unlockedRegionIds
            : fallback.unlockedRegionIds,
        discoveredSettlementIds:
          remote.discoveredSettlementIds && remote.discoveredSettlementIds.length > 0
            ? remote.discoveredSettlementIds
            : this.discovery.discoveredSettlementIds,
        mentionedSettlementIds: Array.isArray(remote.mentionedSettlementIds)
          ? remote.mentionedSettlementIds
          : this.discovery.mentionedSettlementIds,
        customMarkers: sanitizePlayerMarkers(remote.customMarkers ?? this.discovery.customMarkers),
      };
      persistDiscoveryLocal(this.discovery);
    } catch {
      // Mantiene respaldo local
    }
  }

  private isFullDevMode(): boolean {
    return Boolean(import.meta.env.DEV && this.devFullMapMode);
  }

  private mountScreen(preserveCamera = false): void {
    if (!this.atlas || !this.discovery) return;
    const atlas = this.atlas;
    const isFullDev = Boolean(import.meta.env.DEV && this.devFullMapMode);

    this.mapWidth = atlas.world.imageWidth || 7668;
    this.mapHeight = atlas.world.imageHeight || 5460;

    this.homeBounds = isFullDev
      ? { minX: 0, maxX: 1, minY: 0, maxY: 1, centerX: 0.5, centerY: 0.5, width: 1, height: 1 }
      : computeRegionsBounds(atlas, this.discovery.unlockedRegionIds, 0.045);

    const reliefLayer =
      atlas.layers.find((l) => l.id === 'altura')?.url ?? './world/layers/mundo-altura.webp';
    const baseLayer =
      atlas.layers.find((l) => l.id === 'base')?.url ?? './world/layers/mundo-base.webp';

    const devToggleHtml = import.meta.env.DEV
      ? `
        <div class="player-map-dev-toggle" role="group" aria-label="Modo de vista de desarrollo">
          <button type="button" class="${!this.devFullMapMode ? 'is-active' : ''}" data-pmap-mode="player">
            🗺 Vista Jugador
          </button>
          <button type="button" class="${this.devFullMapMode ? 'is-active' : ''}" data-pmap-mode="dev">
            🌍 Mapa completo (Dev)
          </button>
        </div>
      `
      : '';

    this.detachViewportListeners();

    if (this.embeddedInMenu) {
      const playableRegions = getPlayableRegions(atlas);
      const activeRegionNames = playableRegions.map((r) => r.name).join(', ');
      const titleText = isFullDev ? atlas.world.name : activeRegionNames || atlas.world.name;
      const subtitleText = isFullDev
        ? `Vista Dev · ${Math.round(atlas.world.widthKm).toLocaleString('es-AR')} × ${Math.round(atlas.world.heightKm).toLocaleString('es-AR')} km`
        : `${this.discovery.discoveredSettlementIds.length} descubiertos · ${this.discovery.mentionedSettlementIds.length} mencionados · Arrastra con el mouse para recorrer el atlas`;

      const bookDevToggleHtml = import.meta.env.DEV
        ? `
          <div class="pmap-book-dev-toggle" role="group" aria-label="Modo de vista de desarrollo">
            <button type="button" class="${!this.devFullMapMode ? 'is-active' : ''}" data-pmap-mode="player">
              🗺 Jugador
            </button>
            <button type="button" class="${this.devFullMapMode ? 'is-active' : ''}" data-pmap-mode="dev">
              🌍 Dev
            </button>
          </div>
        `
        : '';

      this.host.innerHTML = `
        <div class="pmap-book-layout" role="region" aria-label="Atlas del Mundo en la Guía del Viajero">
          <header class="pmap-book-header">
            <div class="pmap-book-header-left">
              <span class="gmenu-page-kicker">ATLAS DEL VIAJERO</span>
              <div class="pmap-book-title-line">
                <h2>🗺 ${escapeHtml(titleText)}</h2>
                <span class="pmap-book-sub">${escapeHtml(subtitleText)}</span>
              </div>
            </div>
            <div class="pmap-book-header-right">
              ${bookDevToggleHtml}
              <div class="pmap-book-zoom-controls">
                <button type="button" class="pmap-book-zoom-btn" data-pmap-zoom-out title="Alejar (mín. 75%)">−</button>
                <span data-pmap-zoom-badge class="pmap-book-zoom-readout">100%</span>
                <button type="button" class="pmap-book-zoom-btn" data-pmap-zoom-in title="Acercar (máx. 125%)">+</button>
                <button
                  type="button"
                  class="pmap-book-zoom-btn is-origin"
                  data-pmap-fit
                  title="${isFullDev ? 'Ajustar vista al mapa completo' : 'Volver a centrar la cámara en tu punto de origen (100%)'}"
                >${isFullDev ? '⌖ Mapa' : '⌖ Origen'}</button>
              </div>
            </div>
          </header>

          <div class="pmap-book-canvas-wrap">
            <div class="player-map-viewport ${this.placingMarker ? 'is-placing' : ''}" data-pmap-viewport>
              <canvas class="player-map-canvas" data-pmap-canvas></canvas>
              <div class="player-map-pins-layer" data-pmap-pins></div>
            </div>

            <div class="pmap-canvas-loading-overlay ${this.canvasRenderer.isReady() ? 'is-hidden' : ''}" data-pmap-canvas-loading role="status" aria-live="polite">
              <span class="pmap-loading-compass" aria-hidden="true">🧭</span>
              <strong>Cargando cartografía del mundo...</strong>
              <span>Preparando relieves y niebla de exploración</span>
            </div>

            <div class="pmap-book-center-fold" aria-hidden="true"></div>

            <div class="pmap-place-banner ${this.placingMarker ? '' : 'hidden'}" data-pmap-place-banner>
              <span>📌 Haz clic en el mapa para colocar tu marcador</span>
              <button type="button" class="pmap-banner-cancel" data-pmap-cancel-place>Cancelar (Esc)</button>
            </div>

            <aside class="pmap-detail-floating is-book-card ${this.selection ? '' : 'hidden'}" data-pmap-detail></aside>
            <aside class="pmap-book-markers-popover ${this.markersListOpen ? '' : 'hidden'}" data-pmap-markers-popover></aside>
          </div>

          <footer class="pmap-book-toolbar" data-pmap-sidebar></footer>
        </div>
      `;
    } else {
      const closeBtnHtml = `
          <button
            type="button"
            class="pmap-close-x"
            data-player-map-close
            title="Volver al juego (M / Esc)"
            aria-label="Cerrar mapa y volver al juego"
          >✕</button>
        `;

      this.host.innerHTML = `
        <div class="player-map-fullscreen" role="region" aria-label="Mapa del Mundo de Kimawen">
          <div class="player-map-viewport ${this.placingMarker ? 'is-placing' : ''}" data-pmap-viewport>
            <canvas class="player-map-canvas" data-pmap-canvas></canvas>
            <div class="player-map-pins-layer" data-pmap-pins></div>
          </div>

          <aside class="pmap-sidebar ${this.sidebarOpen ? '' : 'is-collapsed'}" data-pmap-sidebar></aside>

          <button
            type="button"
            class="pmap-sidebar-reopen ${this.sidebarOpen ? 'hidden' : ''}"
            data-pmap-reopen-sidebar
            title="Mostrar panel del mapa"
          >
            ☰ Mapa
          </button>

          <div class="pmap-top-right-bar">
            ${devToggleHtml}
            ${closeBtnHtml}
          </div>

          <div class="pmap-place-banner ${this.placingMarker ? '' : 'hidden'}" data-pmap-place-banner>
            <span>📌 Haz clic en el mapa para colocar tu marcador</span>
            <button type="button" class="pmap-banner-cancel" data-pmap-cancel-place>Cancelar (Esc)</button>
          </div>

          <aside class="pmap-detail-floating ${this.selection ? '' : 'hidden'}" data-pmap-detail></aside>

          <div class="player-map-zoom">
            <button type="button" class="player-map-action-btn" data-pmap-zoom-out title="Alejar">−</button>
            <span data-pmap-zoom-badge class="pmap-zoom-readout">100%</span>
            <button type="button" class="player-map-action-btn" data-pmap-zoom-in title="Acercar">+</button>
            <button
              type="button"
              class="player-map-action-btn"
              data-pmap-fit
              title="${isFullDev ? 'Ajustar vista al mapa completo' : 'Volver a centrar la cámara en tu punto de origen'}"
            >${isFullDev ? '⌖ Mapa' : '⌖ Origen'}</button>
          </div>
        </div>
      `;
    }

    this.viewportEl = this.host.querySelector<HTMLDivElement>('[data-pmap-viewport]');
    this.canvasEl = this.host.querySelector<HTMLCanvasElement>('[data-pmap-canvas]');
    this.pinsEl = this.host.querySelector<HTMLDivElement>('[data-pmap-pins]');
    this.zoomBadgeEl = this.host.querySelector<HTMLSpanElement>('[data-pmap-zoom-badge]');
    this.sidebarEl = this.host.querySelector<HTMLElement>('[data-pmap-sidebar]');
    this.sidebarOpenBtnEl = this.host.querySelector<HTMLButtonElement>('[data-pmap-reopen-sidebar]');
    this.detailCardEl = this.host.querySelector<HTMLElement>('[data-pmap-detail]');
    this.placeBannerEl = this.host.querySelector<HTMLElement>('[data-pmap-place-banner]');
    this.markersPopoverEl = this.host.querySelector<HTMLElement>('[data-pmap-markers-popover]');
    this.lastZoomLabel = '';

    this.measureViewport();
    this.bindScreenEvents();
    this.renderSidebar();
    this.renderDetailCard();
    this.renderPins();

    if (preserveCamera) {
      this.updateMinScale();
      this.scale = Math.max(this.minScale, Math.min(this.maxScale, this.scale));
      this.clampOffsets();
      this.applyTransform();
    } else {
      this.fitToActiveBounds();
    }

    const overlay = this.host.querySelector<HTMLElement>('[data-pmap-canvas-loading]');
    const mediaLoadPromise = this.editableDoc
      ? this.canvasRenderer.ensureEditableLoaded(this.editableDoc)
      : this.canvasRenderer.ensureLoaded(baseLayer, reliefLayer);

    void mediaLoadPromise.then(() => {
      if (this.disposed || !this.openState) return;
      overlay?.classList.add('is-hidden');
      this.scheduleRender();
    });
  }

  private refreshStageMedia(): void {
    this.scheduleRender();
  }

  private renderSidebar(): void {
    if (!this.atlas || !this.discovery || !this.sidebarEl) return;

    if (this.embeddedInMenu) {
      this.sidebarEl.innerHTML = renderBookBottomToolbar({
        discovery: this.discovery,
        isFullDev: this.isFullDevMode(),
        filters: this.filters,
        placingMarker: this.placingMarker,
        markersListOpen: this.markersListOpen,
      });
      this.bindSidebarEvents();
      this.renderMarkersPopover();
      return;
    }

    const playableRegions = getPlayableRegions(this.atlas);
    const activeRegionNames = playableRegions.map((r) => r.name).join(', ');

    this.sidebarEl.innerHTML = renderSidebarContent({
      atlas: this.atlas,
      discovery: this.discovery,
      activeRegionNames,
      isFullDev: this.isFullDevMode(),
      filters: this.filters,
      placingMarker: this.placingMarker,
      selection: this.selection,
    });

    this.sidebarEl.classList.toggle('is-collapsed', !this.sidebarOpen);
    this.sidebarOpenBtnEl?.classList.toggle('hidden', this.sidebarOpen);
    this.bindSidebarEvents();
  }

  private renderMarkersPopover(): void {
    if (!this.markersPopoverEl || !this.discovery) return;
    if (!this.markersListOpen) {
      this.markersPopoverEl.classList.add('hidden');
      this.markersPopoverEl.innerHTML = '';
      return;
    }
    this.markersPopoverEl.classList.remove('hidden');
    this.markersPopoverEl.innerHTML = renderBookMarkersPopover({
      discovery: this.discovery,
      selection: this.selection,
    });
    this.markersPopoverEl
      .querySelector('[data-pmap-close-markers-list]')
      ?.addEventListener('click', () => {
        this.markersListOpen = false;
        this.renderSidebar();
      });
    this.markersPopoverEl
      .querySelectorAll<HTMLButtonElement>('[data-pmap-focus-marker]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.pmapFocusMarker;
          if (!id || !this.discovery) return;
          const mk = (this.discovery.customMarkers ?? []).find((m) => m.id === id);
          if (!mk) return;
          this.placingMarker = false;
          this.pendingDraft = null;
          this.markersListOpen = false;
          this.filters.markerCategories[mk.category] = true;
          this.selection = { type: 'marker', id: mk.id };
          this.focusNormalizedPoint(mk.x, mk.y);
          this.refreshInteractiveUi();
        });
      });
  }

  private renderDetailCard(): void {
    if (!this.atlas || !this.discovery || !this.detailCardEl) return;
    const html = renderDetailDrawerContent({
      atlas: this.atlas,
      discovery: this.discovery,
      isFullDev: this.isFullDevMode(),
      selection: this.selection,
      draft: this.pendingDraft,
    });

    this.detailCardEl.innerHTML = html;
    this.detailCardEl.classList.toggle('hidden', !html);
    if (html) {
      this.bindDetailCardEvents();
    }
  }

  private refreshInteractiveUi(): void {
    this.viewportEl?.classList.toggle('is-placing', this.placingMarker);
    this.placeBannerEl?.classList.toggle('hidden', !this.placingMarker);
    this.renderSidebar();
    this.renderDetailCard();
    this.renderPins();
  }

  private renderPins(): void {
    if (!this.atlas || !this.discovery || !this.pinsEl) return;
    const isFullDev = Boolean(import.meta.env.DEV && this.devFullMapMode);
    const unlockedSet = new Set(this.discovery.unlockedRegionIds);
    const parts: string[] = [];

    if (isFullDev && this.filters.showSettlements) {
      for (const r of this.atlas.regions) {
        parts.push(`
          <button type="button" class="player-map-pin is-region"
            data-norm-x="${r.x}" data-norm-y="${r.y}" data-min-zoom="1.2" data-always-show="${r.status !== 'planificada' ? '1' : '0'}"
            title="Región: ${escapeHtml(r.name)}">
            <span>${escapeHtml(r.name)}</span>
          </button>
        `);
      }
    }

    const settlements = isFullDev
      ? this.atlas.settlements
      : this.atlas.settlements.filter((s) => unlockedSet.has(s.regionId));

    for (const s of settlements) {
      const vis = isFullDev ? 'discovered' : getSettlementVisibility(s.id, this.discovery);
      const isCurrent = this.discovery.currentSettlementId === s.id;
      const isSelected = this.selection?.type === 'settlement' && this.selection.id === s.id;

      if (vis === 'unknown') {
        if (!this.filters.showUnknownHints && !isSelected) continue;
        parts.push(`
          <button
            type="button"
            class="player-map-pin is-unknown-dot ${isSelected ? 'is-selected' : ''}"
            data-pmap-settlement="${escapeHtml(s.id)}"
            data-norm-x="${s.x}"
            data-norm-y="${s.y}"
            data-min-zoom="0"
            data-always-show="1"
            title="Lugar inexplorado"
            aria-label="Lugar inexplorado"
          >?</button>
        `);
        continue;
      }

      if (!this.filters.showSettlements && !isCurrent && !isSelected) continue;

      const icon = isCurrent
        ? '📍'
        : vis === 'mentioned'
          ? '✦'
          : s.kind === 'capital'
            ? '★'
            : s.planId
              ? '🏘'
              : '•';
      let extraClass = vis === 'mentioned' ? 'is-mentioned' : '';
      if (isCurrent) extraClass += ' is-current';
      if (isSelected) extraClass += ' is-selected';

      const minZoom = isFullDev
        ? s.kind === 'capital'
          ? 1.7
          : s.kind === 'ciudad'
            ? 2.5
            : s.kind === 'pueblo'
              ? 3.4
              : 4.4
        : 0;
      const alwaysShow = !isFullDev || isCurrent || isSelected || Boolean(s.planId);

      parts.push(`
        <button
          type="button"
          class="player-map-pin ${extraClass}"
          data-pmap-settlement="${escapeHtml(s.id)}"
          data-norm-x="${s.x}"
          data-norm-y="${s.y}"
          data-min-zoom="${minZoom}"
          data-always-show="${alwaysShow ? '1' : '0'}"
          title="${escapeHtml(s.name)}"
        >
          <span aria-hidden="true">${icon}</span>
          <span>${escapeHtml(s.name)}</span>
        </button>
      `);
    }

    // Marcadores personalizados del jugador
    for (const mk of this.discovery.customMarkers ?? []) {
      const isSelected = this.selection?.type === 'marker' && this.selection.id === mk.id;
      if (!this.filters.markerCategories[mk.category] && !isSelected) continue;
      const meta = getMarkerCategoryMeta(mk.category);
      parts.push(`
        <button
          type="button"
          class="player-map-pin is-custom-marker ${isSelected ? 'is-selected' : ''}"
          style="--marker-color:${meta.color}"
          data-pmap-marker="${escapeHtml(mk.id)}"
          data-norm-x="${mk.x}"
          data-norm-y="${mk.y}"
          data-min-zoom="0"
          data-always-show="1"
          title="${escapeHtml(mk.title)} (${escapeHtml(meta.label)})"
        >
          <span class="pmap-custom-icon" aria-hidden="true">${meta.icon}</span>
          <span class="pmap-custom-title">${escapeHtml(mk.title)}</span>
        </button>
      `);
    }

    // Pin borrador mientras el jugador escribe el título de un marcador nuevo
    if (this.pendingDraft) {
      const meta = getMarkerCategoryMeta(this.pendingDraft.category);
      parts.push(`
        <div
          class="player-map-pin is-custom-marker is-draft"
          style="--marker-color:${meta.color}"
          data-norm-x="${this.pendingDraft.x}"
          data-norm-y="${this.pendingDraft.y}"
          data-min-zoom="0"
          data-always-show="1"
        >
          <span class="pmap-custom-icon" aria-hidden="true">${meta.icon}</span>
          <span class="pmap-custom-title">${escapeHtml(this.pendingDraft.title || 'Nuevo marcador')}</span>
        </div>
      `);
    }

    this.pinsEl.innerHTML = parts.join('');
    this.pins = [];
    this.pinsEl.querySelectorAll<HTMLElement>('[data-norm-x]').forEach((el) => {
      this.pins.push({
        el,
        normX: Number.parseFloat(el.dataset.normX ?? '0.5'),
        normY: Number.parseFloat(el.dataset.normY ?? '0.5'),
        minZoom: Number.parseFloat(el.dataset.minZoom ?? '0'),
        alwaysShow: el.dataset.alwaysShow === '1',
        visible: true,
      });
    });
    this.scheduleRender();
  }

  private bindSidebarEvents(): void {
    if (!this.sidebarEl) return;

    this.sidebarEl
      .querySelector('[data-pmap-toggle-sidebar]')
      ?.addEventListener('click', () => {
        this.sidebarOpen = false;
        this.sidebarEl?.classList.add('is-collapsed');
        this.sidebarOpenBtnEl?.classList.remove('hidden');
      });

    this.sidebarEl
      .querySelectorAll<HTMLInputElement>('[data-pmap-filter]')
      .forEach((input) => {
        input.addEventListener('change', () => {
          const kind = input.dataset.pmapFilter;
          if (kind === 'settlements') this.filters.showSettlements = input.checked;
          if (kind === 'unknownHints') this.filters.showUnknownHints = input.checked;
          if (kind === 'roads') {
            this.filters.showRevealedRoads = input.checked;
            this.refreshStageMedia();
          }
          this.renderPins();
        });
      });

    this.sidebarEl
      .querySelector('[data-pmap-toggle-markers-list]')
      ?.addEventListener('click', () => {
        this.markersListOpen = !this.markersListOpen;
        if (this.markersListOpen) {
          this.placingMarker = false;
          this.pendingDraft = null;
        }
        this.renderSidebar();
      });

    this.sidebarEl
      .querySelector('[data-pmap-start-place]')
      ?.addEventListener('click', () => {
        if (!this.discovery) return;
        if (this.placingMarker) {
          this.placingMarker = false;
          this.pendingDraft = null;
          if (this.selection?.type === 'draft') this.selection = null;
        } else {
          if ((this.discovery.customMarkers?.length ?? 0) >= MAX_PLAYER_MARKERS) return;
          this.placingMarker = true;
          this.markersListOpen = false;
          this.pendingDraft = null;
          this.selection = null;
        }
        this.refreshInteractiveUi();
      });

    this.sidebarEl
      .querySelector('[data-pmap-toggle-all-cats]')
      ?.addEventListener('click', () => {
        const allEnabled = PLAYER_MARKER_CATEGORIES.every(
          (c) => this.filters.markerCategories[c.id]
        );
        const nextVal = !allEnabled;
        for (const c of PLAYER_MARKER_CATEGORIES) {
          this.filters.markerCategories[c.id] = nextVal;
        }
        this.renderSidebar();
        this.renderPins();
      });

    this.sidebarEl
      .querySelectorAll<HTMLButtonElement>('[data-pmap-filter-cat]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const cat = btn.dataset.pmapFilterCat as PlayerMapMarkerCategory | undefined;
          if (!cat) return;
          this.filters.markerCategories[cat] = !this.filters.markerCategories[cat];
          this.renderSidebar();
          this.renderPins();
        });
      });

    this.sidebarEl
      .querySelectorAll<HTMLButtonElement>('[data-pmap-focus-marker]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.pmapFocusMarker;
          if (!id || !this.discovery) return;
          const mk = (this.discovery.customMarkers ?? []).find((m) => m.id === id);
          if (!mk) return;
          this.placingMarker = false;
          this.pendingDraft = null;
          this.filters.markerCategories[mk.category] = true;
          this.selection = { type: 'marker', id: mk.id };
          this.focusNormalizedPoint(mk.x, mk.y);
          this.refreshInteractiveUi();
        });
      });
  }

  private bindDetailCardEvents(): void {
    if (!this.detailCardEl || !this.discovery) return;

    this.detailCardEl
      .querySelector('[data-pmap-close-card]')
      ?.addEventListener('click', () => {
        this.pendingDraft = null;
        this.selection = null;
        this.refreshInteractiveUi();
      });

    this.detailCardEl
      .querySelector('[data-pmap-cancel-draft]')
      ?.addEventListener('click', () => {
        this.pendingDraft = null;
        this.selection = null;
        this.refreshInteractiveUi();
      });

    const form = this.detailCardEl.querySelector<HTMLFormElement>('[data-pmap-marker-form]');
    if (form) {
      const mode = form.dataset.pmapMarkerForm;
      const markerId = form.dataset.markerId ?? '';
      let activeCategory: PlayerMapMarkerCategory =
        this.pendingDraft?.category ??
        this.discovery.customMarkers.find((m) => m.id === markerId)?.category ??
        'important';

      const titleInput = form.querySelector<HTMLInputElement>('[data-pmap-marker-title]');
      const charCountEl = form.querySelector<HTMLElement>('[data-pmap-char-count]');

      titleInput?.addEventListener('input', () => {
        const val = titleInput.value.slice(0, MAX_MARKER_TITLE_LENGTH);
        if (titleInput.value !== val) titleInput.value = val;
        if (charCountEl) {
          charCountEl.textContent = `${val.length} / ${MAX_MARKER_TITLE_LENGTH}`;
        }
        if (this.pendingDraft) {
          this.pendingDraft.title = val;
          this.renderPins();
        }
      });

      form.querySelectorAll<HTMLButtonElement>('[data-pmap-form-cat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cat = btn.dataset.pmapFormCat as PlayerMapMarkerCategory | undefined;
          if (!cat) return;
          activeCategory = cat;
          form.querySelectorAll('[data-pmap-form-cat]').forEach((el) => {
            el.classList.toggle('is-selected', el === btn);
          });
          if (this.pendingDraft) {
            this.pendingDraft.category = cat;
            this.renderPins();
          }
        });
      });

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!this.discovery || !titleInput) return;
        const title = titleInput.value.trim();
        if (!title) {
          titleInput.focus();
          return;
        }

        if (mode === 'create' && this.pendingDraft) {
          const res = addPlayerMarker(this.discovery, {
            x: this.pendingDraft.x,
            y: this.pendingDraft.y,
            category: activeCategory,
            title,
          });
          if (res.ok) {
            this.discovery = res.state;
            this.filters.markerCategories[res.marker.category] = true;
            this.pendingDraft = null;
            this.placingMarker = false;
            this.selection = { type: 'marker', id: res.marker.id };
            getAudioEngine().playSfx('sfx_mapa_marcador');
            this.syncDiscoveryPersistence();
            this.refreshInteractiveUi();
          }
        } else if (mode === 'edit' && markerId) {
          this.discovery = updatePlayerMarker(this.discovery, markerId, {
            category: activeCategory,
            title,
          });
          this.filters.markerCategories[activeCategory] = true;
          getAudioEngine().playSfx('sfx_mapa_marcador');
          this.syncDiscoveryPersistence();
          this.refreshInteractiveUi();
        }
      });

      if (mode === 'create') {
        window.setTimeout(() => titleInput?.focus(), 0);
      }
    }

    this.detailCardEl
      .querySelector<HTMLButtonElement>('[data-pmap-delete-marker]')
      ?.addEventListener('click', (e) => {
        const id = (e.currentTarget as HTMLButtonElement).dataset.pmapDeleteMarker;
        if (!id || !this.discovery) return;
        this.discovery = removePlayerMarker(this.discovery, id);
        this.selection = null;
        this.syncDiscoveryPersistence();
        this.refreshInteractiveUi();
      });

    this.detailCardEl
      .querySelector<HTMLButtonElement>('[data-pmap-sim-mention]')
      ?.addEventListener('click', (e) => {
        const id = (e.currentTarget as HTMLButtonElement).dataset.pmapSimMention;
        if (!id || !this.discovery) return;
        this.discovery = mentionSettlement(this.discovery, id);
        this.syncDiscoveryPersistence();
        this.refreshInteractiveUi();
      });

    this.detailCardEl
      .querySelector<HTMLButtonElement>('[data-pmap-sim-discover]')
      ?.addEventListener('click', (e) => {
        const id = (e.currentTarget as HTMLButtonElement).dataset.pmapSimDiscover;
        if (!id || !this.discovery) return;
        this.discovery = discoverSettlement(this.discovery, id);
        this.syncDiscoveryPersistence();
        this.refreshStageMedia();
        this.refreshInteractiveUi();
      });
  }

  private syncDiscoveryPersistence(): void {
    if (!this.discovery) return;
    persistDiscoveryLocal(this.discovery);
    const apiBase = getBackendApiBaseUrl();
    if (!apiBase) return;
    void fetch(`${apiBase}/api/world/discovery/${encodeURIComponent(this.playerId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(this.discovery),
    }).catch(() => {});
  }

  private bindScreenEvents(): void {
    this.host
      .querySelector('[data-player-map-close]')
      ?.addEventListener('click', () => this.close());

    this.sidebarOpenBtnEl?.addEventListener('click', () => {
      this.sidebarOpen = true;
      this.sidebarEl?.classList.remove('is-collapsed');
      this.sidebarOpenBtnEl?.classList.add('hidden');
    });

    this.host
      .querySelector('[data-pmap-cancel-place]')
      ?.addEventListener('click', () => {
        this.placingMarker = false;
        this.pendingDraft = null;
        if (this.selection?.type === 'draft') this.selection = null;
        this.refreshInteractiveUi();
      });

    this.host.querySelectorAll<HTMLButtonElement>('[data-pmap-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.devFullMapMode = btn.dataset.pmapMode === 'dev';
        this.placingMarker = false;
        this.pendingDraft = null;
        this.mountScreen(false);
      });
    });

    this.host
      .querySelector('[data-pmap-zoom-in]')
      ?.addEventListener('click', () => this.zoomBy(1.22));
    this.host
      .querySelector('[data-pmap-zoom-out]')
      ?.addEventListener('click', () => this.zoomBy(0.82));
    this.host
      .querySelector('[data-pmap-fit]')
      ?.addEventListener('click', () => this.fitToActiveBounds());

    if (!this.viewportEl) return;

    this.viewportEl.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (!this.viewportEl) return;
        const rect = this.viewportEl.getBoundingClientRect();
        const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
        this.zoomAt(e.clientX - rect.left, e.clientY - rect.top, factor);
      },
      { passive: false }
    );

    this.viewportEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.button !== 1) return;
      if (e.button === 1) e.preventDefault();
      this.isDragging = true;
      this.isCameraInteracting = true;
      if (this.cameraSettleTimer !== null) {
        window.clearTimeout(this.cameraSettleTimer);
        this.cameraSettleTimer = null;
      }
      this.dragMoved = false;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.dragOriginX = this.offsetX;
      this.dragOriginY = this.offsetY;
    });

    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);

    this.viewportEl.addEventListener('click', (e) => {
      if (this.dragMoved || !this.viewportEl) return;
      const target = e.target as HTMLElement | null;

      if (this.placingMarker) {
        const rect = this.viewportEl.getBoundingClientRect();
        const stageX = (e.clientX - rect.left - this.offsetX) / this.scale;
        const stageY = (e.clientY - rect.top - this.offsetY) / this.scale;
        const normX = Math.max(0, Math.min(1, stageX / this.mapWidth));
        const normY = Math.max(0, Math.min(1, stageY / this.mapHeight));

        this.placingMarker = false;
        this.pendingDraft = {
          x: normX,
          y: normY,
          category: 'important',
          title: '',
        };
        this.selection = { type: 'draft' };
        this.refreshInteractiveUi();
        return;
      }

      const markerBtn = target?.closest<HTMLElement>('[data-pmap-marker]');
      if (markerBtn?.dataset.pmapMarker) {
        this.pendingDraft = null;
        this.selection = { type: 'marker', id: markerBtn.dataset.pmapMarker };
        this.refreshInteractiveUi();
        return;
      }

      const settlementBtn = target?.closest<HTMLElement>('[data-pmap-settlement]');
      if (settlementBtn?.dataset.pmapSettlement) {
        this.pendingDraft = null;
        this.selection = { type: 'settlement', id: settlementBtn.dataset.pmapSettlement };
        this.refreshInteractiveUi();
      }
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.measureViewport();
        this.updateMinScale();
        if (this.scale < this.minScale) this.scale = this.minScale;
        this.clampOffsets();
        this.scheduleRender();
      });
      this.resizeObserver.observe(this.viewportEl);
    }
  }

  private detachViewportListeners(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.cameraSettleTimer !== null) {
      window.clearTimeout(this.cameraSettleTimer);
      this.cameraSettleTimer = null;
    }
    this.isCameraInteracting = false;
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }

  private measureViewport(): void {
    const rect = this.viewportEl?.getBoundingClientRect();
    this.viewportWidth = rect?.width || window.innerWidth || 1200;
    this.viewportHeight = rect?.height || window.innerHeight || 620;
  }

  private scheduleRender(): void {
    if (this.rafId !== null) return;
    this.rafId = window.requestAnimationFrame(() => {
      this.rafId = null;
      this.applyTransform();
    });
  }

  private markCameraInteracting(settleMs = 240): void {
    this.isCameraInteracting = true;
    if (this.cameraSettleTimer !== null) {
      window.clearTimeout(this.cameraSettleTimer);
      this.cameraSettleTimer = null;
    }
    if (this.isDragging) return;
    this.cameraSettleTimer = window.setTimeout(() => {
      this.cameraSettleTimer = null;
      if (this.isDragging) return;
      this.isCameraInteracting = false;
      this.scheduleRender();
    }, settleMs);
  }

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.dragStartX;
    const dy = e.clientY - this.dragStartY;
    if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
    this.offsetX = this.dragOriginX + dx;
    this.offsetY = this.dragOriginY + dy;
    this.clampOffsets();
    this.isCameraInteracting = true;
    this.scheduleRender();
  };

  private readonly handlePointerUp = (): void => {
    if (!this.isDragging) return;
    const moved = this.dragMoved;
    this.isDragging = false;
    if (moved) {
      this.markCameraInteracting(100);
    } else {
      this.isCameraInteracting = false;
    }
  };

  private updateMinScale(): void {
    if (this.isFullDevMode()) {
      const fit = Math.min(
        this.viewportWidth / this.mapWidth,
        this.viewportHeight / this.mapHeight
      );
      this.minScale = Math.max(0.08, Math.min(this.maxScale, fit));
      return;
    }
    // En Vista Jugador: zoom acotado entre 75% y 125% (inicio por defecto en 100%)
    this.minScale = PLAYER_MAP_MIN_ZOOM;
  }

  private getOriginFocusPoint(): { x: number; y: number } {
    if (!this.isFullDevMode() && this.atlas && this.discovery?.currentSettlementId) {
      const originSettlement = this.atlas.settlements.find(
        (s) => s.id === this.discovery?.currentSettlementId
      );
      if (originSettlement) {
        return { x: originSettlement.x, y: originSettlement.y };
      }
    }
    return { x: this.homeBounds.centerX, y: this.homeBounds.centerY };
  }

  private fitToActiveBounds(): void {
    this.measureViewport();
    this.updateMinScale();
    const vw = this.viewportWidth;
    const vh = this.viewportHeight;

    if (this.isFullDevMode()) {
      this.scale = this.minScale;
      this.offsetX = vw / 2 - 0.5 * this.mapWidth * this.scale;
      this.offsetY = vh / 2 - 0.5 * this.mapHeight * this.scale;
    } else {
      const origin = this.getOriginFocusPoint();
      this.scale = PLAYER_MAP_DEFAULT_ZOOM;
      this.offsetX = vw / 2 - origin.x * this.mapWidth * this.scale;
      this.offsetY = vh / 2 - origin.y * this.mapHeight * this.scale;
    }

    this.clampOffsets();
    this.applyTransform();
  }

  private focusNormalizedPoint(normX: number, normY: number): void {
    this.measureViewport();
    this.updateMinScale();
    this.scale = Math.max(
      this.minScale,
      Math.min(this.maxScale, Math.max(this.scale, PLAYER_MAP_DEFAULT_ZOOM))
    );
    this.offsetX = this.viewportWidth / 2 - normX * this.mapWidth * this.scale;
    this.offsetY = this.viewportHeight / 2 - normY * this.mapHeight * this.scale;
    this.clampOffsets();
    this.scheduleRender();
  }

  private zoomBy(factor: number): void {
    this.zoomAt(this.viewportWidth / 2, this.viewportHeight / 2, factor);
  }

  private zoomAt(cursorX: number, cursorY: number, factor: number): void {
    this.updateMinScale();
    const prev = this.scale;
    const next = Math.max(this.minScale, Math.min(this.maxScale, prev * factor));
    const ratio = next / prev;
    this.offsetX = cursorX - (cursorX - this.offsetX) * ratio;
    this.offsetY = cursorY - (cursorY - this.offsetY) * ratio;
    this.scale = next;
    this.clampOffsets();
    this.markCameraInteracting(240);
    this.scheduleRender();
  }

  private clampOffsets(): void {
    const vw = this.viewportWidth;
    const vh = this.viewportHeight;

    // Permite arrastrar libremente por todo el atlas mundial (0..1)
    const scaledW = this.mapWidth * this.scale;
    const scaledH = this.mapHeight * this.scale;

    if (scaledW <= vw) {
      this.offsetX = (vw - scaledW) / 2;
    } else {
      const minOffX = vw - scaledW;
      this.offsetX = Math.min(0, Math.max(minOffX, this.offsetX));
    }

    if (scaledH <= vh) {
      this.offsetY = (vh - scaledH) / 2;
    } else {
      const minOffY = vh - scaledH;
      this.offsetY = Math.min(0, Math.max(minOffY, this.offsetY));
    }
  }

  private applyTransform(): void {
    if (!this.canvasEl || !this.atlas || !this.discovery) return;
    const vw = this.viewportWidth;
    const vh = this.viewportHeight;
    const scaledW = this.mapWidth * this.scale;
    const scaledH = this.mapHeight * this.scale;

    this.canvasRenderer.render({
      canvas: this.canvasEl,
      viewportWidth: vw,
      viewportHeight: vh,
      mapWidth: this.mapWidth,
      mapHeight: this.mapHeight,
      scale: this.scale,
      offsetX: this.offsetX,
      offsetY: this.offsetY,
      isFullDev: this.isFullDevMode(),
      showRevealedRoads: this.filters.showRevealedRoads,
      atlas: this.atlas,
      discovery: this.discovery,
      editableDoc: this.editableDoc,
      isInteracting: this.isDragging || this.isCameraInteracting,
    });

    if (this.zoomBadgeEl) {
      const nextLabel = `${Math.round(this.scale * 100)}%`;
      if (nextLabel !== this.lastZoomLabel) {
        this.lastZoomLabel = nextLabel;
        this.zoomBadgeEl.textContent = nextLabel;
      }
    }

    const relZoom = this.scale / this.minScale;
    const pad = 110;
    for (const pin of this.pins) {
      const shouldShow =
        (pin.alwaysShow || relZoom >= pin.minZoom) &&
        this.offsetX + pin.normX * scaledW >= -pad &&
        this.offsetX + pin.normX * scaledW <= vw + pad &&
        this.offsetY + pin.normY * scaledH >= -pad &&
        this.offsetY + pin.normY * scaledH <= vh + pad;

      if (!shouldShow) {
        if (pin.visible) {
          pin.visible = false;
          pin.el.style.display = 'none';
        }
        continue;
      }

      if (!pin.visible) {
        pin.visible = true;
        pin.el.style.display = '';
      }
      const sx = this.offsetX + pin.normX * scaledW;
      const sy = this.offsetY + pin.normY * scaledH;
      pin.el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -50%)`;
    }
  }
}
