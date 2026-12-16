import { loadEditableWorldArtAssets, type LoadedArtAssets } from './art-assets';
import {
  applyCoastPushBrush,
  clampCameraToWorld,
  computePolygonCentroid,
  computePolylineLengthKm,
  computeViewportZoomBounds,
  computeWorldMetrics,
  findNearestCoastEdge,
  findNearestCoastNode,
  fitStampToLand,
  insertCoastNode,
  MAX_EDITOR_ZOOM,
  pointInPolygon,
  pointToSegmentProjection,
  reconcileStampsWithCoastlines,
  removeCoastNode,
  round2,
} from './geometry';
import { UndoHistory } from './history';
import { renderInspectorHtml } from './inspector';
import {
  BIOME_CATALOG,
  EVENT_CATEGORY_META,
  getReleaseStatusMeta,
  ROUTE_TYPE_META,
  STAMP_BY_KIND,
  STAMP_CATALOG,
} from './palette';
import {
  EditableWorldRenderer,
  type CameraState,
  type HoverPreviewState,
} from './renderer';
import {
  downloadEditableWorldJson,
  loadEditableWorld,
  saveEditableWorld,
  type EditableWorldSource,
} from './repository';
import type {
  BiomeId,
  CoastlinePolygon,
  ComputedWorldMetrics,
  EditableWorldDocument,
  EditorToolId,
  EventCategory,
  LayerVisibility,
  RouteType,
  SidebarTab,
  StampKind,
  Vec2,
  VisibilityFilters,
  WorldSelection,
} from './types';

function esc(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtNum(n: number): string {
  return Math.round(n).toLocaleString('es-AR');
}

const TOOL_HELP: Record<EditorToolId, string> = {
  select: 'Seleccionar: clic en pueblo, evento, sello, bloqueo o región para editar · arrastrar en vacío mueve el mapa',
  'coast-nodes': 'Nodos de Costa: arrastrá cualquier punto · clic en borde verde (+) agrega nodo · clic derecho en nodo lo borra',
  'coast-push': 'Empujar Costa: arrastrá cerca de una costa para empujar o retraer la tierra suavemente',
  'new-land': 'Nueva Isla / Continente: clic para marcar vértices · doble clic o Enter para cerrar · Esc cancela',
  'new-lake': 'Nuevo Lago: clic para marcar vértices dentro de la tierra · doble clic o Enter para cerrar',
  'biome-brush': 'Pincel Biomas: arrastrá sobre la tierra para pintar biomas (se recorta solo a la costa)',
  'stamp-place': 'Sellos Físicos: clic o arrastrá para colocar montañas, bosques, colinas, cuevas o volcanes',
  'stamp-erase': 'Borrar Sellos: arrastrá sobre sellos físicos para quitarlos',
  'draw-river': 'Trazar Río: clic para marcar el cauce · doble clic o Enter para finalizar',
  'draw-route': 'Trazar Camino / Ruta: clic para marcar puntos · doble clic o Enter para finalizar',
  'draw-blocked': 'Área Bloqueada: clic para dibujar polígono restringido · doble clic o Enter para cerrar',
  'place-event': 'Colocar Evento: clic en cualquier punto del mapa para crear un evento y editarlo',
  'place-settlement': 'Nuevo Pueblo: clic en cualquier punto para añadir un asentamiento y nombrarlo',
};

export interface EditableWorldAppOptions {
  root: HTMLElement;
  onBackToLauncher?: () => void;
  onExitToTitle?: () => void;
}

export class EditableWorldApp {
  private readonly root: HTMLElement;
  private readonly onBackToLauncher?: () => void;
  private readonly onExitToTitle?: () => void;
  private readonly renderer = new EditableWorldRenderer();
  private readonly history = new UndoHistory<EditableWorldDocument>(35);
  private disposed = false;

  private doc: EditableWorldDocument | null = null;
  private source: EditableWorldSource = 'static';
  private assets: LoadedArtAssets = {
    oceanTexture: null,
    landTexture: null,
    terrainTextures: {},
    canopyTextures: {
      evergreenDense: null,
      evergreenSparse: null,
      autumnDense: null,
      autumnSparse: null,
    },
    stamps: {},
    ready: false,
  };
  private metrics: ComputedWorldMetrics | null = null;

  private camera: CameraState = { cx: 639, cy: 455, zoom: 0.72 };
  private activeTool: EditorToolId = 'select';
  private activeBiome: BiomeId = 'forest';
  private activeStampKind: StampKind = 'mountain-snow';
  private activeRouteType: RouteType = 'road_primary';
  private activeEventCategory: EventCategory = 'historia';
  private brushRadius = 22;
  private brushOpacity = 0.55;
  private stampScale = 1.0;
  private riverWidth = 1.8;

  private layers: LayerVisibility = {
    oceanGlow: true,
    biomes: true,
    stamps: true,
    rivers: true,
    politicalFill: false,
    politicalOpacity: 0.28,
    borders: true,
    routes: true,
    routesOpacity: 0.78,
    blockedZones: true,
    events: true,
    frameAndCompass: true,
  };

  private filters: VisibilityFilters = {
    continents: true,
    regions: true,
    kinds: { capital: true, ciudad: true, pueblo: true, aldea: true },
    smartZoomLabels: true,
    statusFilter: 'todas',
    searchQuery: '',
  };

  private sidebarTab: SidebarTab = 'regions';
  private selection: WorldSelection = { type: 'world' };
  private isDirty = false;
  private isSaving = false;

  // Pointer & drag state
  private spacePressed = false;
  private isPanning = false;
  private panStartX = 0;
  private panStartY = 0;
  private panOriginCx = 0;
  private panOriginCy = 0;
  private panMoved = false;

  private draggingNode: { coastId: string; nodeIndex: number } | null = null;
  private draggingEntity: { type: 'settlement' | 'event' | 'stamp'; id: string } | null = null;
  private isBrushing = false;
  private lastBrushWorldX = 0;
  private lastBrushWorldY = 0;
  private lastStampX = -9999;
  private lastStampY = -9999;
  private pushCoastSnapshotTaken = false;

  private hover: HoverPreviewState = {
    worldX: 0,
    worldY: 0,
    insideCanvas: false,
    hoveredCoastId: null,
    hoveredNodeIndex: null,
    hoveredEdgePoint: null,
    hoveredEdgeCoastId: null,
    draftPoints: [],
    brushRadius: 22,
    activeTool: 'select',
    activeStampKind: 'mountain-snow',
    stampScale: 1.0,
  };

  // Dynamic per-screen zoom bounds (calibrated to viewport width/height)
  private fitZoom = 0.72;
  private minZoom = 0.72;
  private leftCollapsed = false;
  private rightCollapsed = false;

  // DOM refs
  private bodyEl: HTMLElement | null = null;
  private toggleLeftBtnEl: HTMLButtonElement | null = null;
  private toggleRightBtnEl: HTMLButtonElement | null = null;
  private canvasEl: HTMLCanvasElement | null = null;
  private listEl: HTMLElement | null = null;
  private inspectorEl: HTMLElement | null = null;
  private toolOptionsEl: HTMLElement | null = null;
  private statusPillsEl: HTMLElement | null = null;
  private zoomValEl: HTMLElement | null = null;
  private zoomOutBtnEl: HTMLButtonElement | null = null;
  private zoomInBtnEl: HTMLButtonElement | null = null;
  private topTitleEl: HTMLElement | null = null;
  private topSubEl: HTMLElement | null = null;
  private dirtyBadgeEl: HTMLElement | null = null;
  private toastEl: HTMLElement | null = null;
  private toastTimer: number | null = null;
  private pendingNamedStamp: { kind: StampKind; x: number; y: number; scale: number } | null = null;
  private renderScheduled = false;
  private globalEventsBound = false;
  private isCameraInteracting = false;
  private zoomSettleTimer: number | null = null;

  constructor(rootOrOptions: HTMLElement | EditableWorldAppOptions) {
    if (rootOrOptions instanceof HTMLElement) {
      this.root = rootOrOptions;
    } else {
      this.root = rootOrOptions.root;
      this.onBackToLauncher = rootOrOptions.onBackToLauncher;
      this.onExitToTitle = rootOrOptions.onExitToTitle;
    }
    document.body.classList.add('ew-active');
    this.renderLoading();
    void this.bootstrap();
  }

  public dispose(): void {
    this.disposed = true;
    document.body.classList.remove('ew-active');
    if (this.toastTimer) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    if (this.zoomSettleTimer) {
      window.clearTimeout(this.zoomSettleTimer);
      this.zoomSettleTimer = null;
    }
    if (this.globalEventsBound) {
      window.removeEventListener('resize', this.handleWindowResize);
      window.removeEventListener('keydown', this.handleWindowKeyDown);
      window.removeEventListener('keyup', this.handleWindowKeyUp);
      document.removeEventListener('click', this.handleDocumentClick);
      this.globalEventsBound = false;
    }
    this.root.innerHTML = '';
  }

  private renderLoading(): void {
    this.root.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;color:#f3ead8;font-family:Cinzel,serif;font-size:18px;gap:12px;">
        <span>🗺️ Cargando Mapamundi Editable de Kimawen...</span>
      </div>
    `;
  }

  private async bootstrap(): Promise<void> {
    try {
      const [{ doc, source }, assets] = await Promise.all([
        loadEditableWorld(),
        loadEditableWorldArtAssets(),
      ]);
      if (this.disposed) return;
      this.doc = doc;
      this.source = source;
      this.assets = assets;
      this.metrics = computeWorldMetrics(doc);
      this.restorePanelState();
      this.buildShell();
      this.applyPanelState(false);
      this.fitWorldToViewport();
      this.bindGlobalEvents();
      this.renderer.invalidateTerrain(false);
      this.scheduleRender();
    } catch (err) {
      this.root.innerHTML = `
        <div style="padding:32px;color:#fecaca;font-family:Inter,sans-serif;">
          <h2>Error al cargar el Mapamundi Editable</h2>
          <p>${esc(err instanceof Error ? err.message : String(err))}</p>
        </div>
      `;
    }
  }

  private buildShell(): void {
    if (!this.doc || !this.metrics) return;
    const sourceLabel =
      this.source === 'dev-fs'
        ? 'Disco local'
        : this.source === 'local-backup'
          ? 'Respaldo local'
          : 'Base';

    const navButtonsHtml = this.onBackToLauncher
      ? `
          <button type="button" class="btn-secondary" id="btn-back-launcher" title="Volver al selector de Modo Desarrollador">← Desarrollo</button>
          ${this.onExitToTitle ? `<button type="button" class="btn-secondary" id="btn-exit-title" title="Volver al menú principal">Menú</button>` : ''}
        `
      : `<a class="btn-secondary btn-icon" href="/" style="text-decoration:none;" title="Volver al juego">←</a>`;

    this.root.innerHTML = `
      <div class="ew-shell">
        <header class="ew-topbar">
          <div class="ew-brand">
            ${navButtonsHtml}
            <div class="ew-brand-titles">
              <h1 id="ew-top-title">${esc(this.doc.world.name)}</h1>
              <div class="ew-brand-sub" id="ew-top-sub"></div>
            </div>
            <span class="ew-source-pill">${sourceLabel}</span>
            <span class="ew-dirty-badge" id="ew-dirty-badge" style="display:none;">Sin guardar</span>
          </div>
          <div class="ew-top-actions">
            <button type="button" class="btn-secondary" id="btn-toggle-both-panels" title="Minimizar o expandir ambos paneles laterales (Tab)">◫ Paneles</button>
            <button type="button" class="btn-secondary" id="btn-world-props" title="Propiedades del mundo">🌍 Mundo</button>
            <button type="button" class="btn-secondary btn-icon" id="btn-undo" title="Deshacer (Ctrl+Z)">↶</button>
            <button type="button" class="btn-secondary btn-icon" id="btn-redo" title="Rehacer (Ctrl+Y)">↷</button>
            <div class="ew-dropdown" id="ew-file-dropdown">
              <button type="button" class="btn-secondary" id="btn-file-menu">⋯ Archivo</button>
              <div class="ew-dropdown-menu">
                <button type="button" class="ew-dropdown-item" id="btn-export-png">🖼️ Exportar PNG (alta res.)</button>
                <button type="button" class="ew-dropdown-item" id="btn-export-json">↓ Descargar JSON</button>
                <button type="button" class="ew-dropdown-item" id="btn-import-json">↑ Importar JSON</button>
              </div>
            </div>
            <input type="file" id="input-import-json" accept="application/json,.json" style="display:none;" />
            <button type="button" class="btn-primary" id="btn-save" title="Guardar cambios (Ctrl+S)">💾 Guardar</button>
          </div>
        </header>

        <div class="ew-toolstrip">
          <div class="ew-tools-group" id="ew-tools-group">
            <div class="ew-tool-cluster">
              ${this.renderToolButton('select', '🖱️ Sel', 'V')}
            </div>
            <div class="ew-tool-cluster">
              ${this.renderToolButton('coast-nodes', '📐 Nodos', 'N')}
              ${this.renderToolButton('coast-push', '🧲 Empujar', 'E')}
              ${this.renderToolButton('new-land', '🏝️ Isla', 'I')}
              ${this.renderToolButton('new-lake', '💧 Lago', 'L')}
            </div>
            <div class="ew-tool-cluster">
              ${this.renderToolButton('biome-brush', '🖌️ Biomas', 'B')}
              ${this.renderToolButton('stamp-place', '⛰️ Sellos', 'S')}
              ${this.renderToolButton('stamp-erase', '🧹 Borrar', 'D')}
              ${this.renderToolButton('draw-river', '🌊 Río', 'R')}
            </div>
            <div class="ew-tool-cluster">
              ${this.renderToolButton('draw-route', '🛤️ Camino', 'C')}
              ${this.renderToolButton('place-settlement', '🏰 Pueblo', 'P')}
              ${this.renderToolButton('draw-blocked', '🔒 Bloqueo', 'X')}
              ${this.renderToolButton('place-event', '★ Evento', 'M')}
            </div>
          </div>
          <span class="ew-shortcuts-hint">Espacio + arrastrar: mover · Rueda: zoom</span>
        </div>

        <div class="ew-body" id="ew-body">
          <aside class="ew-sidebar">
            <section class="ew-card">
              <h3 class="ew-card-title">Capas del Mapa</h3>
              <div class="layer-row">
                <label><input type="checkbox" data-layer="oceanGlow" ${this.layers.oceanGlow ? 'checked' : ''} /> Halo costero / Mar</label>
              </div>
              <div class="layer-row">
                <label><input type="checkbox" data-layer="biomes" ${this.layers.biomes ? 'checked' : ''} /> Biomas físicos</label>
              </div>
              <div class="layer-row">
                <label><input type="checkbox" data-layer="stamps" ${this.layers.stamps ? 'checked' : ''} /> Relieve (Montañas/Bosques)</label>
              </div>
              <div class="layer-row">
                <label><input type="checkbox" data-layer="rivers" ${this.layers.rivers ? 'checked' : ''} /> Ríos y lagos</label>
              </div>
              <div class="layer-row">
                <label><input type="checkbox" data-layer="politicalFill" ${this.layers.politicalFill ? 'checked' : ''} /> Capa política (Regiones)</label>
                <input type="range" class="layer-slider" min="0.05" max="0.7" step="0.05" data-layer-num="politicalOpacity" value="${this.layers.politicalOpacity}" title="Opacidad regiones" />
              </div>
              <div class="layer-row">
                <label><input type="checkbox" data-layer="borders" ${this.layers.borders ? 'checked' : ''} /> Fronteras regionales</label>
              </div>
              <div class="layer-row">
                <label><input type="checkbox" data-layer="routes" ${this.layers.routes ? 'checked' : ''} /> Caminos y rutas</label>
                <input type="range" class="layer-slider" min="0.1" max="1" step="0.05" data-layer-num="routesOpacity" value="${this.layers.routesOpacity}" title="Opacidad rutas" />
              </div>
              <div class="layer-row">
                <label><input type="checkbox" data-layer="blockedZones" ${this.layers.blockedZones ? 'checked' : ''} /> Áreas bloqueadas</label>
              </div>
              <div class="layer-row">
                <label><input type="checkbox" data-layer="events" ${this.layers.events ? 'checked' : ''} /> Eventos del mundo</label>
              </div>
              <div class="layer-row">
                <label><input type="checkbox" data-layer="frameAndCompass" ${this.layers.frameAndCompass ? 'checked' : ''} /> Marco, brújula y escala</label>
              </div>
            </section>

            <section class="ew-card">
              <h3 class="ew-card-title">Visibilidad y Filtros</h3>
              <div class="filter-grid">
                <label><input type="checkbox" data-filter="continents" ${this.filters.continents ? 'checked' : ''} /> Continentes</label>
                <label><input type="checkbox" data-filter="regions" ${this.filters.regions ? 'checked' : ''} /> Regiones</label>
                <label><input type="checkbox" data-filter-kind="capital" ${this.filters.kinds.capital ? 'checked' : ''} /> Capitales</label>
                <label><input type="checkbox" data-filter-kind="ciudad" ${this.filters.kinds.ciudad ? 'checked' : ''} /> Ciudades</label>
                <label><input type="checkbox" data-filter-kind="pueblo" ${this.filters.kinds.pueblo ? 'checked' : ''} /> Pueblos</label>
                <label><input type="checkbox" data-filter-kind="aldea" ${this.filters.kinds.aldea ? 'checked' : ''} /> Aldeas</label>
              </div>
              <div class="layer-row" style="margin-bottom:5px;">
                <label><input type="checkbox" data-filter="smartZoomLabels" ${this.filters.smartZoomLabels ? 'checked' : ''} /> Etiquetas por zoom</label>
              </div>
              <select class="ew-select" id="ew-status-filter">
                <option value="todas">Todos los estados</option>
                <option value="disponible">Solo Disponibles</option>
                <option value="en_desarrollo">Solo En curso</option>
                <option value="planificada">Solo Planificadas</option>
              </select>
            </section>

            <section class="ew-card" style="flex:1;display:flex;flex-direction:column;min-height:180px;">
              <div class="ew-tabs" id="ew-tabs">
                <button type="button" class="ew-tab is-active" data-tab="regions">Regiones</button>
                <button type="button" class="ew-tab" data-tab="settlements">Pueblos</button>
                <button type="button" class="ew-tab" data-tab="coastlines">Costas</button>
                <button type="button" class="ew-tab" data-tab="routes">Rutas</button>
                <button type="button" class="ew-tab" data-tab="events">Eventos</button>
                <button type="button" class="ew-tab" data-tab="blocked">Bloqueos</button>
              </div>
              <input type="search" class="ew-search-input" id="ew-search-input" placeholder="Buscar región, pueblo, costa, evento..." />
              <div class="ew-list" id="ew-list"></div>
            </section>
          </aside>

          <main class="ew-viewport" id="ew-viewport">
            <canvas class="ew-canvas" id="ew-canvas"></canvas>
            <button type="button" class="ew-panel-toggle ew-panel-toggle-left" id="btn-toggle-left" title="Minimizar o expandir panel de capas">◀</button>
            <button type="button" class="ew-panel-toggle ew-panel-toggle-right" id="btn-toggle-right" title="Minimizar o expandir panel de propiedades">▶</button>
            <div class="ew-floating-options" id="ew-tool-options"></div>
            <div class="ew-statusbar">
              <div class="ew-status-pills" id="ew-status-pills"></div>
              <div class="ew-zoom-box">
                <button type="button" id="btn-zoom-out" title="Alejar">−</button>
                <span class="ew-zoom-val" id="ew-zoom-val">100%</span>
                <button type="button" id="btn-zoom-in" title="Acercar">+</button>
                <button type="button" id="btn-zoom-fit" title="Encajar al ancho de pantalla">Encajar</button>
              </div>
            </div>
          </main>

          <aside class="ew-inspector" id="ew-inspector"></aside>
        </div>
      </div>
      <div class="ew-toast" id="ew-toast" style="opacity:0;pointer-events:none;"></div>
      <div class="ew-modal-backdrop" id="ew-name-modal">
        <div class="ew-modal-card">
          <h3>🌲 Nombrar Bosque Especial</h3>
          <p>Los bosques comunes se pintan desde <b>Biomas</b>. Los sellos de bosque marcan zonas emblemáticas con nombre propio.</p>
          <input type="text" id="ew-name-modal-input" maxlength="60" placeholder="Ej. Bosque de los Espectros, Bosque Rubí..." />
          <div class="ew-modal-actions">
            <button type="button" class="btn-secondary" id="ew-name-modal-cancel">Cancelar</button>
            <button type="button" class="btn-primary" id="ew-name-modal-confirm">Colocar bosque</button>
          </div>
        </div>
      </div>
    `;

    this.bodyEl = document.getElementById('ew-body');
    this.toggleLeftBtnEl = document.getElementById('btn-toggle-left') as HTMLButtonElement | null;
    this.toggleRightBtnEl = document.getElementById('btn-toggle-right') as HTMLButtonElement | null;
    this.canvasEl = document.getElementById('ew-canvas') as HTMLCanvasElement | null;
    this.listEl = document.getElementById('ew-list');
    this.inspectorEl = document.getElementById('ew-inspector');
    this.toolOptionsEl = document.getElementById('ew-tool-options');
    this.statusPillsEl = document.getElementById('ew-status-pills');
    this.zoomValEl = document.getElementById('ew-zoom-val');
    this.zoomOutBtnEl = document.getElementById('btn-zoom-out') as HTMLButtonElement | null;
    this.zoomInBtnEl = document.getElementById('btn-zoom-in') as HTMLButtonElement | null;
    this.topTitleEl = document.getElementById('ew-top-title');
    this.topSubEl = document.getElementById('ew-top-sub');
    this.dirtyBadgeEl = document.getElementById('ew-dirty-badge');
    this.toastEl = document.getElementById('ew-toast');

    this.bindUiHandlers();
    this.bindCanvasHandlers();
    this.refreshToolUi();
    this.refreshSidebarList();
    this.refreshInspector();
    this.refreshMetricsDisplays();
  }

  private renderToolButton(id: EditorToolId, label: string, key: string): string {
    return `<button type="button" class="tool-btn ${this.activeTool === id ? 'is-active' : ''}" data-tool="${id}" title="${esc(TOOL_HELP[id])} [${key}]">${label}</button>`;
  }

  private bindUiHandlers(): void {
    // Top navigation & collapsible sidebars
    document.getElementById('btn-back-launcher')?.addEventListener('click', () => {
      this.onBackToLauncher?.();
    });
    document.getElementById('btn-exit-title')?.addEventListener('click', () => {
      this.onExitToTitle?.();
    });
    document.getElementById('btn-toggle-left')?.addEventListener('click', () => {
      this.leftCollapsed = !this.leftCollapsed;
      this.applyPanelState(true);
    });
    document.getElementById('btn-toggle-right')?.addEventListener('click', () => {
      this.rightCollapsed = !this.rightCollapsed;
      this.applyPanelState(true);
    });
    document.getElementById('btn-toggle-both-panels')?.addEventListener('click', () => {
      const bothHidden = this.leftCollapsed && this.rightCollapsed;
      this.leftCollapsed = !bothHidden;
      this.rightCollapsed = !bothHidden;
      this.applyPanelState(true);
    });
    document.getElementById('btn-world-props')?.addEventListener('click', () => {
      this.selection = { type: 'world' };
      if (this.rightCollapsed) {
        this.rightCollapsed = false;
        this.applyPanelState(true);
      }
      this.refreshInspector();
      this.refreshSidebarList();
      this.scheduleRender();
    });
    document.getElementById('btn-undo')?.addEventListener('click', () => this.performUndo());
    document.getElementById('btn-redo')?.addEventListener('click', () => this.performRedo());
    document.getElementById('btn-save')?.addEventListener('click', () => void this.performSave());
    document.getElementById('btn-export-json')?.addEventListener('click', () => {
      document.getElementById('ew-file-dropdown')?.classList.remove('is-open');
      if (this.doc) {
        downloadEditableWorldJson(this.doc);
        this.showToast('JSON del mapamundi descargado.', 'ok');
      }
    });
    document.getElementById('btn-export-png')?.addEventListener('click', () => {
      document.getElementById('ew-file-dropdown')?.classList.remove('is-open');
      this.performExportPng();
    });
    document.getElementById('btn-import-json')?.addEventListener('click', () => {
      document.getElementById('ew-file-dropdown')?.classList.remove('is-open');
      document.getElementById('input-import-json')?.click();
    });
    document.getElementById('btn-file-menu')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      document.getElementById('ew-file-dropdown')?.classList.toggle('is-open');
    });

    // Special Forest Name Modal handlers
    document.getElementById('ew-name-modal-cancel')?.addEventListener('click', () => {
      this.closeNamedStampModal();
    });
    document.getElementById('ew-name-modal-confirm')?.addEventListener('click', () => {
      this.confirmNamedStampModal();
    });
    document.getElementById('ew-name-modal-input')?.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        this.confirmNamedStampModal();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        this.closeNamedStampModal();
      }
    });
    document.getElementById('input-import-json')?.addEventListener('change', (ev) => {
      const input = ev.target as HTMLInputElement;
      const file = input.files?.[0];
      if (!file) return;
      void file.text().then((txt) => {
        try {
          const parsed = JSON.parse(txt) as EditableWorldDocument;
          if (parsed?.schemaVersion !== 'kimawen-editable-world-v1') {
            throw new Error('Formato JSON incompatible.');
          }
          if (this.doc) this.history.pushSnapshot(this.doc);
          this.doc = parsed;
          this.selection = { type: 'world' };
          this.markDirty(true, true);
          this.showToast('Mapamundi importado correctamente.', 'ok');
        } catch (err) {
          this.showToast(err instanceof Error ? err.message : 'Error al importar JSON.', 'error');
        } finally {
          input.value = '';
        }
      });
    });

    // Tool buttons
    document.getElementById('ew-tools-group')?.addEventListener('click', (ev) => {
      const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-tool]');
      if (!btn) return;
      this.setTool(btn.dataset.tool as EditorToolId);
    });

    // Layers checkboxes & sliders
    this.root.querySelectorAll<HTMLInputElement>('[data-layer]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const key = cb.dataset.layer as keyof LayerVisibility;
        (this.layers as unknown as Record<string, boolean>)[key] = cb.checked;
        if (
          key === 'oceanGlow' ||
          key === 'biomes' ||
          key === 'rivers' ||
          key === 'politicalFill' ||
          key === 'borders'
        ) {
          this.renderer.invalidateTerrain(false);
        }
        this.scheduleRender();
      });
    });
    this.root.querySelectorAll<HTMLInputElement>('[data-layer-num]').forEach((slider) => {
      slider.addEventListener('input', () => {
        const key = slider.dataset.layerNum as keyof LayerVisibility;
        (this.layers as unknown as Record<string, number>)[key] = Number(slider.value);
        if (key === 'politicalOpacity') {
          this.renderer.invalidateTerrain(true);
        }
        this.scheduleRender();
      });
      slider.addEventListener('change', () => {
        const key = slider.dataset.layerNum as keyof LayerVisibility;
        if (key === 'politicalOpacity') {
          this.renderer.invalidateTerrain(false);
          this.scheduleRender();
        }
      });
    });

    // Visibility filters
    this.root.querySelectorAll<HTMLInputElement>('[data-filter]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const key = cb.dataset.filter as 'continents' | 'regions' | 'smartZoomLabels';
        this.filters[key] = cb.checked;
        this.scheduleRender();
      });
    });
    this.root.querySelectorAll<HTMLInputElement>('[data-filter-kind]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const kind = cb.dataset.filterKind as keyof VisibilityFilters['kinds'];
        this.filters.kinds[kind] = cb.checked;
        this.refreshSidebarList();
        this.scheduleRender();
      });
    });
    document.getElementById('ew-status-filter')?.addEventListener('change', (ev) => {
      this.filters.statusFilter = (ev.target as HTMLSelectElement).value as VisibilityFilters['statusFilter'];
      this.refreshSidebarList();
      this.scheduleRender();
    });

    // Sidebar tabs & search
    document.getElementById('ew-tabs')?.addEventListener('click', (ev) => {
      const tab = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-tab]');
      if (!tab) return;
      this.sidebarTab = tab.dataset.tab as SidebarTab;
      this.root.querySelectorAll('.ew-tab').forEach((el) => {
        el.classList.toggle('is-active', el === tab);
      });
      this.refreshSidebarList();
    });

    document.getElementById('ew-search-input')?.addEventListener('input', (ev) => {
      this.filters.searchQuery = (ev.target as HTMLInputElement).value;
      this.refreshSidebarList();
      this.scheduleRender();
    });

    // Zoom buttons
    document.getElementById('btn-zoom-in')?.addEventListener('click', () => this.zoomByFactor(1.3));
    document.getElementById('btn-zoom-out')?.addEventListener('click', () => this.zoomByFactor(1 / 1.3));
    document.getElementById('btn-zoom-fit')?.addEventListener('click', () => {
      this.fitWorldToViewport();
      this.scheduleRender();
    });
  }

  private readonly handleDocumentClick = (): void => {
    document.getElementById('ew-file-dropdown')?.classList.remove('is-open');
  };

  private readonly handleWindowResize = (): void => {
    if (this.disposed) return;
    const wasAtMin = Math.abs(this.camera.zoom - this.fitZoom) < 0.03;
    this.recomputeViewportZoomBounds();
    if (wasAtMin) {
      this.fitWorldToViewport();
    } else {
      this.camera.zoom = Math.max(this.minZoom, Math.min(MAX_EDITOR_ZOOM, this.camera.zoom));
      this.clampCamera();
      this.updateZoomLabel();
    }
    this.scheduleRender();
  };

  private readonly handleWindowKeyUp = (ev: KeyboardEvent): void => {
    if (this.disposed) return;
    if (ev.code === 'Space') {
      this.spacePressed = false;
      this.updateCanvasCursor();
    }
  };

  private readonly handleWindowKeyDown = (ev: KeyboardEvent): void => {
    if (this.disposed) return;
    const target = ev.target as HTMLElement | null;
    const inInput =
      target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') {
      ev.preventDefault();
      void this.performSave();
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
      if (!inInput) {
        ev.preventDefault();
        if (ev.shiftKey) this.performRedo();
        else this.performUndo();
      }
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') {
      if (!inInput) {
        ev.preventDefault();
        this.performRedo();
      }
      return;
    }
    if (ev.key === 'Escape') {
      if (this.pendingNamedStamp) {
        this.closeNamedStampModal();
        return;
      }
      if (inInput && target) {
        target.blur();
      }
      if (this.hover.draftPoints.length > 0) {
        this.hover.draftPoints = [];
        this.scheduleRender();
        return;
      }
      const hadSelection = this.selection.type !== 'world';
      if (hadSelection) {
        this.selection = { type: 'world' };
        this.refreshInspector();
        this.refreshSidebarList();
      }
      if (this.activeTool !== 'select') {
        this.setTool('select');
      } else if (hadSelection) {
        this.scheduleRender();
      }
      return;
    }
    if (inInput) return;

    if (ev.code === 'Space') {
      this.spacePressed = true;
      if (this.canvasEl) this.canvasEl.style.cursor = 'grab';
      return;
    }
    if (ev.key === 'Tab') {
      ev.preventDefault();
      const bothHidden = this.leftCollapsed && this.rightCollapsed;
      this.leftCollapsed = !bothHidden;
      this.rightCollapsed = !bothHidden;
      this.applyPanelState(true);
      return;
    }
    if (ev.key === 'Enter' && this.hover.draftPoints.length > 0) {
      ev.preventDefault();
      this.commitDraftShape();
      return;
    }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && this.activeTool === 'coast-nodes') {
      if (this.hover.hoveredCoastId && this.hover.hoveredNodeIndex !== null && this.doc) {
        const coast = this.doc.coastlines.find((c) => c.id === this.hover.hoveredCoastId);
        if (coast && coast.points.length > 3) {
          this.history.pushSnapshot(this.doc);
          removeCoastNode(coast, this.hover.hoveredNodeIndex);
          this.hover.hoveredNodeIndex = null;
          this.markDirty(true, false);
        }
      }
      return;
    }

    const shortcutMap: Record<string, EditorToolId> = {
      v: 'select',
      n: 'coast-nodes',
      e: 'coast-push',
      i: 'new-land',
      l: 'new-lake',
      b: 'biome-brush',
      s: 'stamp-place',
      d: 'stamp-erase',
      r: 'draw-river',
      c: 'draw-route',
      x: 'draw-blocked',
      m: 'place-event',
      p: 'place-settlement',
    };
    const nextTool = shortcutMap[ev.key.toLowerCase()];
    if (nextTool) {
      this.setTool(nextTool);
    }
  };

  private bindGlobalEvents(): void {
    if (this.globalEventsBound) return;
    this.globalEventsBound = true;
    window.addEventListener('resize', this.handleWindowResize);
    window.addEventListener('keydown', this.handleWindowKeyDown);
    window.addEventListener('keyup', this.handleWindowKeyUp);
    document.addEventListener('click', this.handleDocumentClick);
  }

  private setTool(tool: EditorToolId): void {
    if (this.hover.draftPoints.length > 0 && tool !== this.activeTool) {
      this.hover.draftPoints = [];
    }
    this.activeTool = tool;
    this.hover.activeTool = tool;
    this.refreshToolUi();
    this.updateCanvasCursor();
    this.scheduleRender();
  }

  private refreshToolUi(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tool === this.activeTool);
    });
    if (!this.toolOptionsEl) return;

    const showFloating = this.activeTool !== 'select';
    this.toolOptionsEl.classList.toggle('is-visible', showFloating);
    if (!showFloating) {
      this.toolOptionsEl.innerHTML = '';
      return;
    }

    if (this.activeTool === 'biome-brush') {
      this.toolOptionsEl.innerHTML = `
        <div class="biome-swatch-bar">
          ${BIOME_CATALOG.map(
            (b) =>
              `<button type="button" class="biome-swatch-btn ${this.activeBiome === b.id ? 'is-active' : ''}" data-biome="${b.id}" title="${esc(b.label)}" style="background:${b.swatch};"></button>`
          ).join('')}
        </div>
        <label>Radio: <b id="opt-r-val">${this.brushRadius}</b>
          <input type="range" id="opt-brush-r" min="6" max="85" value="${this.brushRadius}" />
        </label>
        <label>Intensidad:
          <input type="range" id="opt-brush-op" min="0.15" max="1" step="0.05" value="${this.brushOpacity}" />
        </label>
      `;
      this.toolOptionsEl.querySelectorAll<HTMLButtonElement>('[data-biome]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.activeBiome = btn.dataset.biome as BiomeId;
          this.refreshToolUi();
        });
      });
      this.toolOptionsEl.querySelector<HTMLInputElement>('#opt-brush-r')?.addEventListener('input', (e) => {
        this.brushRadius = Number((e.target as HTMLInputElement).value);
        this.hover.brushRadius = this.brushRadius;
        const lbl = document.getElementById('opt-r-val');
        if (lbl) lbl.textContent = String(this.brushRadius);
        this.scheduleRender();
      });
      this.toolOptionsEl.querySelector<HTMLInputElement>('#opt-brush-op')?.addEventListener('input', (e) => {
        this.brushOpacity = Number((e.target as HTMLInputElement).value);
      });
    } else if (this.activeTool === 'coast-push' || this.activeTool === 'stamp-erase') {
      this.toolOptionsEl.innerHTML = `
        <label>Radio pincel: <b id="opt-r-val">${this.brushRadius}</b>
          <input type="range" id="opt-brush-r" min="8" max="90" value="${this.brushRadius}" />
        </label>
      `;
      this.toolOptionsEl.querySelector<HTMLInputElement>('#opt-brush-r')?.addEventListener('input', (e) => {
        this.brushRadius = Number((e.target as HTMLInputElement).value);
        this.hover.brushRadius = this.brushRadius;
        const lbl = document.getElementById('opt-r-val');
        if (lbl) lbl.textContent = String(this.brushRadius);
        this.scheduleRender();
      });
    } else if (this.activeTool === 'stamp-place') {
      this.toolOptionsEl.innerHTML = `
        <label>Sello:
          <select id="opt-stamp-kind">
            ${STAMP_CATALOG.map(
              (s) => `<option value="${s.kind}" ${this.activeStampKind === s.kind ? 'selected' : ''}>${s.label}</option>`
            ).join('')}
          </select>
        </label>
        <label>Escala: <b id="opt-s-val">${Math.round(this.stampScale * 100)}%</b>
          <input type="range" id="opt-stamp-scale" min="0.45" max="2.4" step="0.05" value="${this.stampScale}" />
        </label>
      `;
      this.toolOptionsEl.querySelector<HTMLSelectElement>('#opt-stamp-kind')?.addEventListener('change', (e) => {
        this.activeStampKind = (e.target as HTMLSelectElement).value as StampKind;
        this.hover.activeStampKind = this.activeStampKind;
        this.scheduleRender();
      });
      this.toolOptionsEl.querySelector<HTMLInputElement>('#opt-stamp-scale')?.addEventListener('input', (e) => {
        this.stampScale = Number((e.target as HTMLInputElement).value);
        this.hover.stampScale = this.stampScale;
        const lbl = document.getElementById('opt-s-val');
        if (lbl) lbl.textContent = `${Math.round(this.stampScale * 100)}%`;
        this.scheduleRender();
      });
    } else if (this.activeTool === 'draw-route') {
      this.toolOptionsEl.innerHTML = `
        <label>Tipo de ruta:
          <select id="opt-route-type">
            ${(Object.keys(ROUTE_TYPE_META) as RouteType[])
              .map(
                (t) => `<option value="${t}" ${this.activeRouteType === t ? 'selected' : ''}>${ROUTE_TYPE_META[t].label}</option>`
              )
              .join('')}
          </select>
        </label>
        <button type="button" class="btn-secondary" id="opt-finish-draft">✓ Finalizar trazado</button>
      `;
      this.toolOptionsEl.querySelector<HTMLSelectElement>('#opt-route-type')?.addEventListener('change', (e) => {
        this.activeRouteType = (e.target as HTMLSelectElement).value as RouteType;
      });
      this.toolOptionsEl.querySelector('#opt-finish-draft')?.addEventListener('click', () => this.commitDraftShape());
    } else if (this.activeTool === 'draw-river') {
      this.toolOptionsEl.innerHTML = `
        <label>Ancho río:
          <input type="range" id="opt-river-w" min="0.8" max="4.5" step="0.2" value="${this.riverWidth}" />
        </label>
        <button type="button" class="btn-secondary" id="opt-finish-draft">✓ Finalizar río</button>
      `;
      this.toolOptionsEl.querySelector<HTMLInputElement>('#opt-river-w')?.addEventListener('input', (e) => {
        this.riverWidth = Number((e.target as HTMLInputElement).value);
      });
      this.toolOptionsEl.querySelector('#opt-finish-draft')?.addEventListener('click', () => this.commitDraftShape());
    } else if (this.activeTool === 'new-land' || this.activeTool === 'new-lake' || this.activeTool === 'draw-blocked') {
      this.toolOptionsEl.innerHTML = `
        <button type="button" class="btn-primary" id="opt-finish-draft">✓ Cerrar polígono (Enter)</button>
        <button type="button" class="btn-secondary" id="opt-cancel-draft">✕ Cancelar (Esc)</button>
      `;
      this.toolOptionsEl.querySelector('#opt-finish-draft')?.addEventListener('click', () => this.commitDraftShape());
      this.toolOptionsEl.querySelector('#opt-cancel-draft')?.addEventListener('click', () => {
        this.hover.draftPoints = [];
        this.scheduleRender();
      });
    } else if (this.activeTool === 'place-event') {
      this.toolOptionsEl.innerHTML = `
        <label>Categoría:
          <select id="opt-ev-cat">
            ${(Object.keys(EVENT_CATEGORY_META) as EventCategory[])
              .map(
                (c) => `<option value="${c}" ${this.activeEventCategory === c ? 'selected' : ''}>${EVENT_CATEGORY_META[c].badge} ${EVENT_CATEGORY_META[c].label}</option>`
              )
              .join('')}
          </select>
        </label>
      `;
      this.toolOptionsEl.querySelector<HTMLSelectElement>('#opt-ev-cat')?.addEventListener('change', (e) => {
        this.activeEventCategory = (e.target as HTMLSelectElement).value as EventCategory;
      });
    } else {
      this.toolOptionsEl.innerHTML = `<span>${esc(TOOL_HELP[this.activeTool])}</span>`;
    }
  }

  private screenToWorld(clientX: number, clientY: number): Vec2 {
    if (!this.canvasEl) return [0, 0];
    const rect = this.canvasEl.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = (sx - rect.width * 0.5) / this.camera.zoom + this.camera.cx;
    const wy = (sy - rect.height * 0.5) / this.camera.zoom + this.camera.cy;
    return [round2(wx), round2(wy)];
  }

  private updateCanvasCursor(): void {
    if (!this.canvasEl) return;
    if (this.isPanning) {
      this.canvasEl.style.cursor = 'grabbing';
      return;
    }
    if (this.spacePressed) {
      this.canvasEl.style.cursor = 'grab';
      return;
    }
    if (this.activeTool === 'coast-nodes') {
      this.canvasEl.style.cursor =
        this.hover.hoveredNodeIndex !== null
          ? 'move'
          : this.hover.hoveredEdgePoint
            ? 'copy'
            : 'default';
    } else if (this.activeTool === 'select') {
      this.canvasEl.style.cursor = 'default';
    } else {
      this.canvasEl.style.cursor = 'crosshair';
    }
  }

  private bindCanvasHandlers(): void {
    const canvas = this.canvasEl;
    if (!canvas) return;

    canvas.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      if (!this.doc) return;
      const [wx, wy] = this.screenToWorld(ev.clientX, ev.clientY);
      if (this.activeTool === 'coast-nodes') {
        const hit = findNearestCoastNode(this.doc.coastlines, wx, wy, 12 / this.camera.zoom);
        if (hit) {
          const coast = this.doc.coastlines.find((c) => c.id === hit.coastId);
          if (coast && coast.points.length > 3) {
            this.history.pushSnapshot(this.doc);
            removeCoastNode(coast, hit.nodeIndex);
            this.markDirty(true, false);
            this.showToast('Nodo de costa eliminado.', 'info');
          } else {
            this.showToast('Un polígono necesita al menos 3 nodos.', 'error');
          }
        }
      }
    });

    canvas.addEventListener(
      'wheel',
      (ev) => {
        ev.preventDefault();
        const factor = ev.deltaY < 0 ? 1.15 : 1 / 1.15;
        this.zoomAtScreenPoint(ev.clientX, ev.clientY, factor);
      },
      { passive: false }
    );

    canvas.addEventListener('pointerdown', (ev) => {
      if (!this.doc) return;
      canvas.setPointerCapture(ev.pointerId);
      const [wx, wy] = this.screenToWorld(ev.clientX, ev.clientY);

      // Middle click or Space+click always pans
      if (ev.button === 1 || this.spacePressed) {
        this.startPan(ev.clientX, ev.clientY);
        return;
      }
      if (ev.button !== 0) return;

      if (this.activeTool === 'coast-nodes') {
        const preferred = this.selection.type === 'coastline' ? this.selection.id : null;
        const nodeHit = findNearestCoastNode(
          this.doc.coastlines,
          wx,
          wy,
          12 / this.camera.zoom,
          preferred
        );
        if (nodeHit) {
          this.history.pushSnapshot(this.doc);
          this.selection = { type: 'coastline', id: nodeHit.coastId };
          this.draggingNode = { coastId: nodeHit.coastId, nodeIndex: nodeHit.nodeIndex };
          this.refreshInspector();
          this.scheduleRender();
          return;
        }
        const edgeHit = findNearestCoastEdge(
          this.doc.coastlines,
          wx,
          wy,
          10 / this.camera.zoom,
          preferred
        );
        if (edgeHit) {
          const coast = this.doc.coastlines.find((c) => c.id === edgeHit.coastId);
          if (coast) {
            this.history.pushSnapshot(this.doc);
            const idx = insertCoastNode(coast, edgeHit.insertIndex, edgeHit.point);
            this.selection = { type: 'coastline', id: coast.id };
            this.draggingNode = { coastId: coast.id, nodeIndex: idx };
            this.markDirty(true, true);
            return;
          }
        }
        // Otherwise select coastline under click or pan
        const coastClicked = this.hitTestCoastline(wx, wy);
        if (coastClicked) {
          this.selection = { type: 'coastline', id: coastClicked.id };
          this.refreshInspector();
          this.refreshSidebarList();
          this.scheduleRender();
        } else {
          this.startPan(ev.clientX, ev.clientY);
        }
        return;
      }

      if (this.activeTool === 'coast-push') {
        this.isBrushing = true;
        this.pushCoastSnapshotTaken = false;
        this.lastBrushWorldX = wx;
        this.lastBrushWorldY = wy;
        return;
      }

      if (this.activeTool === 'biome-brush') {
        this.history.pushSnapshot(this.doc);
        this.isBrushing = true;
        this.applyBiomeDab(wx, wy);
        return;
      }

      if (this.activeTool === 'stamp-place') {
        const fit = fitStampToLand(
          this.activeStampKind,
          wx,
          wy,
          this.stampScale,
          this.doc.coastlines
        );
        if (!fit.allowed) {
          this.showToast(
            'Bosques, montañas y estructuras solo pueden colocarse en tierra firme sin salirse al agua (las cuevas sí pueden ir en mar o costa).',
            'error'
          );
          return;
        }
        const meta = STAMP_BY_KIND[this.activeStampKind];
        if (meta?.requiresName) {
          this.openNamedStampModal(this.activeStampKind, wx, wy, fit.scale);
          return;
        }
        this.history.pushSnapshot(this.doc);
        this.isBrushing = true;
        this.placeStampAt(wx, wy, false);
        return;
      }

      if (this.activeTool === 'stamp-erase') {
        this.history.pushSnapshot(this.doc);
        this.isBrushing = true;
        this.eraseStampsAt(wx, wy);
        return;
      }

      if (
        this.activeTool === 'new-land' ||
        this.activeTool === 'new-lake' ||
        this.activeTool === 'draw-river' ||
        this.activeTool === 'draw-route' ||
        this.activeTool === 'draw-blocked'
      ) {
        // Close polygon if clicking close to first draft vertex
        const isClosedTool =
          this.activeTool === 'new-land' ||
          this.activeTool === 'new-lake' ||
          this.activeTool === 'draw-blocked';
        if (isClosedTool && this.hover.draftPoints.length >= 3) {
          const first = this.hover.draftPoints[0];
          if (Math.hypot(first[0] - wx, first[1] - wy) < 12 / this.camera.zoom) {
            this.commitDraftShape();
            return;
          }
        }
        this.hover.draftPoints.push([wx, wy]);
        this.scheduleRender();
        return;
      }

      if (this.activeTool === 'place-event') {
        this.history.pushSnapshot(this.doc);
        const id = `event-${Date.now()}`;
        this.doc.events.push({
          id,
          name: `Nuevo Evento ${this.doc.events.length + 1}`,
          category: this.activeEventCategory,
          wx,
          wy,
          radius: 22,
          active: true,
          description: '',
        });
        this.selection = { type: 'event', id };
        this.sidebarTab = 'events';
        this.markDirty(false, false);
        this.showToast('Evento creado. Podés editar su nombre y radio en el panel derecho.', 'ok');
        return;
      }

      if (this.activeTool === 'place-settlement') {
        this.history.pushSnapshot(this.doc);
        const id = `settlement-custom-${Date.now()}`;
        const nearestReg = this.findNearestRegionId(wx, wy);
        this.doc.settlements.push({
          id,
          regionId: nearestReg,
          name: `Nuevo Pueblo ${this.doc.settlements.length + 1}`,
          kind: 'pueblo',
          x: round2(wx / this.doc.world.graphWidth),
          y: round2(wy / this.doc.world.graphHeight),
          wx,
          wy,
          population: 450,
          areaKm2: 0.4,
          hasPort: false,
          hasWalls: false,
          hasCitadel: false,
          status: 'en_desarrollo',
          history: '',
          resources: [],
          relevantData: '',
          notes: '',
          planId: null,
        });
        this.selection = { type: 'settlement', id };
        this.sidebarTab = 'settlements';
        this.markDirty(false, false);
        this.showToast('Asentamiento creado.', 'ok');
        return;
      }

      // Select tool
      const picked = this.hitTestEntity(wx, wy);
      if (picked) {
        this.selection = picked;
        if (picked.type === 'settlement' || picked.type === 'event' || picked.type === 'stamp') {
          this.history.pushSnapshot(this.doc);
          this.draggingEntity = { type: picked.type, id: picked.id };
        }
        this.refreshInspector();
        this.refreshSidebarList();
        this.scheduleRender();
      } else {
        this.startPan(ev.clientX, ev.clientY);
      }
    });

    canvas.addEventListener('dblclick', (ev) => {
      if (this.hover.draftPoints.length > 0) {
        ev.preventDefault();
        // Remove duplicate last click from dblclick
        if (this.hover.draftPoints.length > 2) {
          const last = this.hover.draftPoints[this.hover.draftPoints.length - 1];
          const prev = this.hover.draftPoints[this.hover.draftPoints.length - 2];
          if (Math.hypot(last[0] - prev[0], last[1] - prev[1]) < 4) {
            this.hover.draftPoints.pop();
          }
        }
        this.commitDraftShape();
      }
    });

    canvas.addEventListener('pointermove', (ev) => {
      if (!this.doc) return;
      const [wx, wy] = this.screenToWorld(ev.clientX, ev.clientY);
      this.hover.worldX = wx;
      this.hover.worldY = wy;
      this.hover.insideCanvas = true;

      if (this.isPanning) {
        if (Math.hypot(ev.clientX - this.panStartX, ev.clientY - this.panStartY) > 4) {
          this.panMoved = true;
        }
        const dx = (ev.clientX - this.panStartX) / this.camera.zoom;
        const dy = (ev.clientY - this.panStartY) / this.camera.zoom;
        this.camera.cx = this.panOriginCx - dx;
        this.camera.cy = this.panOriginCy - dy;
        this.clampCamera();
        this.markCameraInteracting();
        this.scheduleRender();
        return;
      }

      if (this.draggingNode) {
        const coast = this.doc.coastlines.find((c) => c.id === this.draggingNode?.coastId);
        if (coast && coast.points[this.draggingNode.nodeIndex]) {
          coast.points[this.draggingNode.nodeIndex] = [
            round2(Math.max(2, Math.min(this.doc.world.graphWidth - 2, wx))),
            round2(Math.max(2, Math.min(this.doc.world.graphHeight - 2, wy))),
          ];
          this.isDirty = true;
          this.metrics = computeWorldMetrics(this.doc);
          this.renderer.invalidateTerrain(true); // fast 1x during drag
          this.refreshMetricsDisplays();
          this.scheduleRender();
        }
        return;
      }

      if (this.draggingEntity) {
        if (this.draggingEntity.type === 'settlement') {
          const s = this.doc.settlements.find((item) => item.id === this.draggingEntity?.id);
          if (s) {
            s.wx = wx;
            s.wy = wy;
            s.x = round2(wx / this.doc.world.graphWidth);
            s.y = round2(wy / this.doc.world.graphHeight);
            this.isDirty = true;
          }
        } else if (this.draggingEntity.type === 'event') {
          const e = this.doc.events.find((item) => item.id === this.draggingEntity?.id);
          if (e) {
            e.wx = wx;
            e.wy = wy;
            this.isDirty = true;
          }
        } else if (this.draggingEntity.type === 'stamp') {
          const st = this.doc.stamps.find((item) => item.id === this.draggingEntity?.id);
          if (st) {
            const fit = fitStampToLand(st.kind, wx, wy, st.scale, this.doc.coastlines);
            if (fit.allowed) {
              st.x = wx;
              st.y = wy;
              st.scale = fit.scale;
              this.isDirty = true;
            }
          }
        }
        this.scheduleRender();
        return;
      }

      if (this.isBrushing) {
        if (this.activeTool === 'coast-push') {
          const dx = wx - this.lastBrushWorldX;
          const dy = wy - this.lastBrushWorldY;
          this.lastBrushWorldX = wx;
          this.lastBrushWorldY = wy;
          if (!this.pushCoastSnapshotTaken) {
            this.history.pushSnapshot(this.doc);
            this.pushCoastSnapshotTaken = true;
          }
          const changed = applyCoastPushBrush(
            this.doc.coastlines,
            wx,
            wy,
            dx,
            dy,
            this.brushRadius,
            this.doc.world.graphWidth,
            this.doc.world.graphHeight
          );
          if (changed) {
            this.isDirty = true;
            this.metrics = computeWorldMetrics(this.doc);
            this.renderer.invalidateTerrain(true);
            this.refreshMetricsDisplays();
          }
          this.scheduleRender();
          return;
        }
        if (this.activeTool === 'biome-brush') {
          if (Math.hypot(wx - this.lastBrushWorldX, wy - this.lastBrushWorldY) >= this.brushRadius * 0.35) {
            this.applyBiomeDab(wx, wy);
          }
          return;
        }
        if (this.activeTool === 'stamp-place') {
          const meta = STAMP_BY_KIND[this.activeStampKind];
          if (meta?.requiresName) return;
          const spacing = (meta?.baseWidth ?? 22) * this.stampScale * 0.65;
          if (Math.hypot(wx - this.lastStampX, wy - this.lastStampY) >= spacing) {
            this.placeStampAt(wx, wy, true);
          }
          return;
        }
        if (this.activeTool === 'stamp-erase') {
          this.eraseStampsAt(wx, wy);
          return;
        }
      }

      // Hover feedback in coast-nodes mode
      if (this.activeTool === 'coast-nodes') {
        const preferred = this.selection.type === 'coastline' ? this.selection.id : null;
        const nodeHit = findNearestCoastNode(
          this.doc.coastlines,
          wx,
          wy,
          12 / this.camera.zoom,
          preferred
        );
        if (nodeHit) {
          this.hover.hoveredCoastId = nodeHit.coastId;
          this.hover.hoveredNodeIndex = nodeHit.nodeIndex;
          this.hover.hoveredEdgePoint = null;
          this.hover.hoveredEdgeCoastId = null;
        } else {
          const edgeHit = findNearestCoastEdge(
            this.doc.coastlines,
            wx,
            wy,
            10 / this.camera.zoom,
            preferred
          );
          this.hover.hoveredNodeIndex = null;
          this.hover.hoveredCoastId = edgeHit?.coastId ?? preferred;
          this.hover.hoveredEdgePoint = edgeHit?.point ?? null;
          this.hover.hoveredEdgeCoastId = edgeHit?.coastId ?? null;
        }
        this.updateCanvasCursor();
      } else {
        this.hover.hoveredNodeIndex = null;
        this.hover.hoveredEdgePoint = null;
      }

      this.refreshCursorCoords(wx, wy);
      // Skip expensive full canvas repaint on idle cursor hover when in select mode
      if (this.activeTool !== 'select' || this.hover.draftPoints.length > 0) {
        this.scheduleRender();
      }
    });

    canvas.addEventListener('pointerup', () => {
      const wasPanning = this.isPanning;
      const wasPanMoved = this.panMoved;
      const wasEmptyClick =
        this.isPanning && !this.panMoved && this.activeTool === 'select' && !this.spacePressed;
      const hadCoastEdit =
        this.draggingNode !== null || (this.isBrushing && this.activeTool === 'coast-push');
      const hadTerrainDrag =
        hadCoastEdit || (this.isBrushing && this.activeTool === 'biome-brush');
      this.isPanning = false;
      this.panMoved = false;
      this.draggingNode = null;
      this.draggingEntity = null;
      this.isBrushing = false;
      this.pushCoastSnapshotTaken = false;
      this.updateCanvasCursor();

      if (wasPanning && wasPanMoved) {
        this.markCameraInteracting(110);
      } else if (wasPanning) {
        this.isCameraInteracting = false;
      }

      if (wasEmptyClick && this.selection.type !== 'world') {
        this.selection = { type: 'world' };
        this.refreshInspector();
        this.refreshSidebarList();
        this.scheduleRender();
      }

      if (hadTerrainDrag && this.doc) {
        if (hadCoastEdit) {
          this.doc.stamps = reconcileStampsWithCoastlines(this.doc.stamps, this.doc.coastlines);
        }
        this.renderer.invalidateTerrain(false); // restore crisp 2x resolution
        this.markDirty(false, false);
      } else if (this.isDirty) {
        this.refreshDirtyBadge();
      }
    });

    canvas.addEventListener('pointerleave', () => {
      this.hover.insideCanvas = false;
      this.scheduleRender();
    });
  }

  private startPan(clientX: number, clientY: number): void {
    this.isPanning = true;
    this.panMoved = false;
    this.panStartX = clientX;
    this.panStartY = clientY;
    this.panOriginCx = this.camera.cx;
    this.panOriginCy = this.camera.cy;
    this.isCameraInteracting = true;
    if (this.zoomSettleTimer) {
      window.clearTimeout(this.zoomSettleTimer);
      this.zoomSettleTimer = null;
    }
    this.updateCanvasCursor();
  }

  private applyBiomeDab(wx: number, wy: number): void {
    if (!this.doc) return;
    this.lastBrushWorldX = wx;
    this.lastBrushWorldY = wy;
    this.doc.biomeStrokes.push({
      x: wx,
      y: wy,
      r: this.brushRadius,
      biome: this.activeBiome,
      opacity: this.brushOpacity,
    });
    this.isDirty = true;
    this.renderer.invalidateTerrain(true);
    this.scheduleRender();
  }

  private suggestSpecialForestName(kind: StampKind): string {
    const poolByKind: Record<string, string[]> = {
      'forest-pine': ['Bosque de los Espectros', 'Pinar de las Sombras', 'Bosque de las Brumas', 'Senda de los Ancestros', 'Pinar del Ocaso'],
      'forest-autumn': ['Bosque Rubí', 'Arboleda de Ámbar', 'Bosque Carmesí', 'Bosque Dorado', 'Bosque de Ceniza'],
      'forest-deciduous': ['Espesura del Alba', 'Bosque Susurrante', 'Bosque del Eco', 'Arboleda de Plata', 'Bosque Antiguo'],
      'forest-snow': ['Pinar de Escarcha', 'Arboleda Helada', 'Bosque del Invierno', 'Bosque de Cristal'],
      'forest-jungle': ['Selva Esmeralda', 'Selva de Jade', 'Espesura Salvaje', 'Selva del Velo'],
    };
    const pool = poolByKind[kind] ?? ['Bosque Especial'];
    const used = new Set((this.doc?.stamps ?? []).map((s) => s.label.trim().toLowerCase()));
    const unused = pool.find((name) => !used.has(name.toLowerCase()));
    return unused ?? `${pool[0]} ${Math.floor(Math.random() * 90 + 10)}`;
  }

  private openNamedStampModal(kind: StampKind, x: number, y: number, scale: number): void {
    this.pendingNamedStamp = { kind, x, y, scale };
    const modal = document.getElementById('ew-name-modal');
    const input = document.getElementById('ew-name-modal-input') as HTMLInputElement | null;
    if (!modal || !input) return;
    input.value = this.suggestSpecialForestName(kind);
    modal.classList.add('is-open');
    setTimeout(() => {
      input.focus();
      input.select();
    }, 10);
  }

  private closeNamedStampModal(): void {
    this.pendingNamedStamp = null;
    document.getElementById('ew-name-modal')?.classList.remove('is-open');
  }

  private confirmNamedStampModal(): void {
    if (!this.doc || !this.pendingNamedStamp) return;
    const input = document.getElementById('ew-name-modal-input') as HTMLInputElement | null;
    const label = (input?.value ?? '').trim();
    if (!label) {
      this.showToast('Ingresá un nombre para el bosque especial.', 'error');
      input?.focus();
      return;
    }
    const { kind, x, y, scale } = this.pendingNamedStamp;
    this.closeNamedStampModal();
    this.history.pushSnapshot(this.doc);
    const id = `stamp-forest-${Date.now()}`;
    this.doc.stamps.push({ id, kind, x, y, scale, label });
    this.selection = { type: 'stamp', id };
    this.markDirty(false, false);
    this.showToast(`Bosque especial «${label}» colocado.`, 'ok');
  }

  private placeStampAt(wx: number, wy: number, isDrag = false): void {
    if (!this.doc) return;
    const fit = fitStampToLand(
      this.activeStampKind,
      wx,
      wy,
      this.stampScale,
      this.doc.coastlines
    );
    if (!fit.allowed) {
      if (!isDrag) {
        this.showToast(
          'No entra en tierra firme sin salirse al agua. Acercate hacia el interior o usá una escala menor.',
          'error'
        );
      }
      return;
    }

    this.lastStampX = wx;
    this.lastStampY = wy;
    const id = `stamp-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    this.doc.stamps.push({
      id,
      kind: this.activeStampKind,
      x: wx,
      y: wy,
      scale: fit.scale,
      label: '',
    });
    this.isDirty = true;
    this.metrics = computeWorldMetrics(this.doc);
    this.refreshMetricsDisplays();
    this.scheduleRender();
  }

  private eraseStampsAt(wx: number, wy: number): void {
    if (!this.doc) return;
    const r2 = this.brushRadius * this.brushRadius;
    const before = this.doc.stamps.length;
    this.doc.stamps = this.doc.stamps.filter((st) => {
      const dx = st.x - wx;
      const dy = st.y - wy;
      return dx * dx + dy * dy > r2;
    });
    if (this.doc.stamps.length !== before) {
      this.isDirty = true;
      this.metrics = computeWorldMetrics(this.doc);
      this.refreshMetricsDisplays();
      this.scheduleRender();
    }
  }

  private commitDraftShape(): void {
    if (!this.doc) return;
    const pts = [...this.hover.draftPoints];
    this.hover.draftPoints = [];

    if (this.activeTool === 'new-land' || this.activeTool === 'new-lake') {
      if (pts.length < 3) {
        this.showToast('Necesitás al menos 3 puntos para crear un polígono.', 'error');
        this.scheduleRender();
        return;
      }
      this.history.pushSnapshot(this.doc);
      const isLake = this.activeTool === 'new-lake';
      const id = `coast-custom-${Date.now()}`;
      this.doc.coastlines.push({
        id,
        kind: isLake ? 'lake' : 'land',
        name: isLake ? `Nuevo Lago ${this.doc.coastlines.length}` : `Nueva Isla ${this.doc.coastlines.length}`,
        continentId: null,
        lakeType: isLake ? 'freshwater' : undefined,
        points: pts,
      });
      if (isLake) {
        this.doc.stamps = reconcileStampsWithCoastlines(this.doc.stamps, this.doc.coastlines);
      }
      this.selection = { type: 'coastline', id };
      this.sidebarTab = 'coastlines';
      this.markDirty(true, false);
      this.showToast(isLake ? 'Lago creado.' : 'Isla creada. Superficie recalculada.', 'ok');
      return;
    }

    if (this.activeTool === 'draw-blocked') {
      if (pts.length < 3) {
        this.showToast('Necesitás al menos 3 puntos para crear un área bloqueada.', 'error');
        this.scheduleRender();
        return;
      }
      this.history.pushSnapshot(this.doc);
      const id = `blocked-${Date.now()}`;
      this.doc.blockedZones.push({
        id,
        name: `Zona Bloqueada ${this.doc.blockedZones.length + 1}`,
        reason: 'Pendiente de desbloqueo por historia o evento.',
        active: true,
        color: '#ef4444',
        points: pts,
      });
      this.selection = { type: 'blocked', id };
      this.sidebarTab = 'blocked';
      this.markDirty(false, false);
      this.showToast('Área bloqueada creada.', 'ok');
      return;
    }

    if (this.activeTool === 'draw-river') {
      if (pts.length < 2) {
        this.scheduleRender();
        return;
      }
      this.history.pushSnapshot(this.doc);
      const id = `river-custom-${Date.now()}`;
      this.doc.rivers.push({
        id,
        name: `Río Nuevo ${this.doc.rivers.length + 1}`,
        width: this.riverWidth,
        discharge: 80,
        lengthKm: computePolylineLengthKm(pts, this.doc.world.distanceScaleKmPerPx),
        svgPath: '',
        points: pts,
      });
      this.selection = { type: 'river', id };
      this.markDirty(true, false);
      this.showToast('Río añadido.', 'ok');
      return;
    }

    if (this.activeTool === 'draw-route') {
      if (pts.length < 2) {
        this.scheduleRender();
        return;
      }
      this.history.pushSnapshot(this.doc);
      const id = `route-custom-${Date.now()}`;
      this.doc.routes.push({
        id,
        name: `Camino Nuevo ${this.doc.routes.length + 1}`,
        routeType: this.activeRouteType,
        lengthKm: computePolylineLengthKm(pts, this.doc.world.distanceScaleKmPerPx),
        fromSettlementId: null,
        toSettlementId: null,
        blocked: false,
        points: pts,
      });
      this.selection = { type: 'route', id };
      this.sidebarTab = 'routes';
      this.markDirty(false, false);
      this.showToast('Camino creado.', 'ok');
    }
  }

  private hitTestCoastline(wx: number, wy: number): CoastlinePolygon | null {
    if (!this.doc) return null;
    // Check lakes first (they sit inside land)
    const ordered = [
      ...this.doc.coastlines.filter((c) => c.kind === 'lake'),
      ...this.doc.coastlines.filter((c) => c.kind === 'land'),
    ];
    for (const c of ordered) {
      if (pointInPolygon(wx, wy, c.points)) return c;
    }
    return null;
  }

  private hitTestEntity(wx: number, wy: number): WorldSelection | null {
    if (!this.doc) return null;
    const hitTol = 11 / Math.max(0.5, this.camera.zoom);

    // 1. Events
    if (this.layers.events) {
      for (const ev of this.doc.events) {
        if (Math.hypot(ev.wx - wx, ev.wy - wy) <= hitTol) {
          return { type: 'event', id: ev.id };
        }
      }
    }

    // 2. Settlements
    for (const s of this.doc.settlements) {
      if (!this.filters.kinds[s.kind]) continue;
      if (Math.hypot(s.wx - wx, s.wy - wy) <= hitTol * 0.85) {
        return { type: 'settlement', id: s.id };
      }
    }

    // 3. Stamps
    if (this.layers.stamps) {
      for (let i = this.doc.stamps.length - 1; i >= 0; i--) {
        const st = this.doc.stamps[i];
        const meta = STAMP_BY_KIND[st.kind];
        const r = ((meta?.baseWidth ?? 20) * st.scale) * 0.42;
        if (Math.hypot(st.x - wx, st.y - wy) <= Math.max(hitTol * 0.7, r)) {
          return { type: 'stamp', id: st.id };
        }
      }
    }

    // 4. Blocked zones
    if (this.layers.blockedZones) {
      for (const z of this.doc.blockedZones) {
        if (pointInPolygon(wx, wy, z.points)) {
          return { type: 'blocked', id: z.id };
        }
      }
    }

    // 5. Routes
    if (this.layers.routes) {
      for (const rt of this.doc.routes) {
        for (let i = 1; i < rt.points.length; i++) {
          const p = pointToSegmentProjection(
            wx,
            wy,
            rt.points[i - 1][0],
            rt.points[i - 1][1],
            rt.points[i][0],
            rt.points[i][1]
          );
          if (p.dist <= hitTol * 0.65) {
            return { type: 'route', id: rt.id };
          }
        }
      }
    }

    // 6. Regions (by proximity to label or inside coastline)
    if (this.filters.regions) {
      let bestRegId: string | null = null;
      let bestDist = hitTol * 2.2;
      for (const reg of this.doc.regions) {
        const d = Math.hypot(reg.wx - wx, reg.wy - wy);
        if (d < bestDist) {
          bestDist = d;
          bestRegId = reg.id;
        }
      }
      if (bestRegId) return { type: 'region', id: bestRegId };
    }

    // 7. Coastline polygon
    const coast = this.hitTestCoastline(wx, wy);
    if (coast) return { type: 'coastline', id: coast.id };

    return null;
  }

  private findNearestRegionId(wx: number, wy: number): string {
    if (!this.doc || this.doc.regions.length === 0) return '';
    let best = this.doc.regions[0];
    let bestD = Infinity;
    for (const r of this.doc.regions) {
      const d = Math.hypot(r.wx - wx, r.wy - wy);
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
    return best.id;
  }

  private restorePanelState(): void {
    try {
      const raw = localStorage.getItem('kimawen_ew_panels_v1');
      if (!raw) return;
      const parsed = JSON.parse(raw) as { leftCollapsed?: boolean; rightCollapsed?: boolean };
      this.leftCollapsed = Boolean(parsed.leftCollapsed);
      this.rightCollapsed = Boolean(parsed.rightCollapsed);
    } catch {
      // ignore storage errors
    }
  }

  private applyPanelState(reflowViewport: boolean): void {
    const wasAtFit = Math.abs(this.camera.zoom - this.fitZoom) < 0.03;
    this.bodyEl?.classList.toggle('is-left-collapsed', this.leftCollapsed);
    this.bodyEl?.classList.toggle('is-right-collapsed', this.rightCollapsed);

    if (this.toggleLeftBtnEl) {
      this.toggleLeftBtnEl.textContent = this.leftCollapsed ? '▶' : '◀';
      this.toggleLeftBtnEl.dataset.tooltip = this.leftCollapsed ? 'Capas' : 'Ocultar Capas';
      this.toggleLeftBtnEl.title = this.leftCollapsed ? 'Expandir Capas' : 'Minimizar Capas';
    }
    if (this.toggleRightBtnEl) {
      this.toggleRightBtnEl.textContent = this.rightCollapsed ? '◀' : '▶';
      this.toggleRightBtnEl.dataset.tooltip = this.rightCollapsed ? 'Propiedades' : 'Ocultar Propiedades';
      this.toggleRightBtnEl.title = this.rightCollapsed
        ? 'Expandir Propiedades'
        : 'Minimizar Propiedades';
    }

    const bothBtn = document.getElementById('btn-toggle-both-panels');
    if (bothBtn) {
      bothBtn.textContent = this.leftCollapsed && this.rightCollapsed ? '◫ Mostrar' : '◫ Paneles';
    }

    try {
      localStorage.setItem(
        'kimawen_ew_panels_v1',
        JSON.stringify({ leftCollapsed: this.leftCollapsed, rightCollapsed: this.rightCollapsed })
      );
    } catch {
      // ignore storage errors
    }

    if (reflowViewport) {
      // Wait for CSS grid layout reflow before measuring canvas clientWidth
      window.requestAnimationFrame(() => {
        this.recomputeViewportZoomBounds();
        if (wasAtFit) {
          this.fitWorldToViewport();
        } else {
          this.camera.zoom = Math.max(this.minZoom, Math.min(MAX_EDITOR_ZOOM, this.camera.zoom));
          this.clampCamera();
          this.updateZoomLabel();
        }
        this.scheduleRender();
      });
    }
  }

  private recomputeViewportZoomBounds(): void {
    if (!this.canvasEl || !this.doc) return;
    const w = this.canvasEl.clientWidth || 900;
    const h = this.canvasEl.clientHeight || 600;
    const bounds = computeViewportZoomBounds(
      w,
      h,
      this.doc.world.graphWidth,
      this.doc.world.graphHeight
    );
    this.fitZoom = bounds.fitZoom;
    this.minZoom = bounds.minZoom;

    // Persist calibrated per-screen fit zoom for this viewport resolution
    try {
      const key = `${Math.round(w)}x${Math.round(h)}`;
      localStorage.setItem(
        'kimawen_ew_screen_fit_v1',
        JSON.stringify({ viewport: key, fitZoom: round2(this.fitZoom), minZoom: round2(this.minZoom) })
      );
    } catch {
      // ignore storage errors
    }
  }

  private clampCamera(): void {
    if (!this.canvasEl || !this.doc) return;
    const w = this.canvasEl.clientWidth || 900;
    const h = this.canvasEl.clientHeight || 600;
    const clamped = clampCameraToWorld(
      this.camera.cx,
      this.camera.cy,
      this.camera.zoom,
      w,
      h,
      this.doc.world.graphWidth,
      this.doc.world.graphHeight
    );
    this.camera.cx = clamped.cx;
    this.camera.cy = clamped.cy;
  }

  private fitWorldToViewport(): void {
    if (!this.canvasEl || !this.doc) return;
    this.recomputeViewportZoomBounds();
    this.camera = {
      cx: this.doc.world.graphWidth * 0.5,
      cy: this.doc.world.graphHeight * 0.5,
      zoom: this.fitZoom,
    };
    this.clampCamera();
    this.updateZoomLabel();
  }

  private markCameraInteracting(settleMs = 260): void {
    this.isCameraInteracting = true;
    if (this.zoomSettleTimer) {
      window.clearTimeout(this.zoomSettleTimer);
      this.zoomSettleTimer = null;
    }
    if (this.isPanning) {
      // Never trigger a high-DPI sharpen pass while the user is actively holding click/wheel to pan
      return;
    }
    this.zoomSettleTimer = window.setTimeout(() => {
      this.zoomSettleTimer = null;
      if (this.isPanning) return;
      this.isCameraInteracting = false;
      this.scheduleRender();
    }, settleMs);
  }

  private zoomByFactor(factor: number): void {
    this.camera.zoom = Math.max(this.minZoom, Math.min(MAX_EDITOR_ZOOM, this.camera.zoom * factor));
    this.clampCamera();
    this.updateZoomLabel();
    this.markCameraInteracting();
    this.scheduleRender();
  }

  private zoomAtScreenPoint(clientX: number, clientY: number, factor: number): void {
    if (!this.canvasEl) return;
    const [wxBefore, wyBefore] = this.screenToWorld(clientX, clientY);
    this.camera.zoom = Math.max(this.minZoom, Math.min(MAX_EDITOR_ZOOM, this.camera.zoom * factor));
    const [wxAfter, wyAfter] = this.screenToWorld(clientX, clientY);
    this.camera.cx += wxBefore - wxAfter;
    this.camera.cy += wyBefore - wyAfter;
    this.clampCamera();
    this.updateZoomLabel();
    this.markCameraInteracting();
    this.scheduleRender();
  }

  private flyTo(wx: number, wy: number, minZoom = 2.1): void {
    this.camera.cx = wx;
    this.camera.cy = wy;
    this.camera.zoom = Math.max(this.minZoom, Math.min(MAX_EDITOR_ZOOM, Math.max(this.camera.zoom, minZoom)));
    this.clampCamera();
    this.updateZoomLabel();
    this.scheduleRender();
  }

  private updateZoomLabel(): void {
    if (this.zoomValEl) {
      this.zoomValEl.textContent = `${Math.round(this.camera.zoom * 100)}%`;
    }
    if (this.zoomOutBtnEl) {
      this.zoomOutBtnEl.disabled = this.camera.zoom <= this.minZoom + 0.005;
    }
    if (this.zoomInBtnEl) {
      this.zoomInBtnEl.disabled = this.camera.zoom >= MAX_EDITOR_ZOOM - 0.005;
    }
  }

  private refreshSidebarList(): void {
    if (!this.listEl || !this.doc) return;
    const q = this.filters.searchQuery.trim().toLowerCase();
    const items: Array<{
      id: string;
      type: WorldSelection['type'];
      name: string;
      tag: string;
      dot: string;
      wx: number;
      wy: number;
      zoom: number;
    }> = [];

    if (this.sidebarTab === 'regions') {
      for (const r of this.doc.regions) {
        if (this.filters.statusFilter !== 'todas' && r.status !== this.filters.statusFilter) continue;
        if (q && !r.name.toLowerCase().includes(q) && !r.title.toLowerCase().includes(q)) continue;
        const stMeta = getReleaseStatusMeta(r.status);
        items.push({
          id: r.id,
          type: 'region',
          name: r.name,
          tag: stMeta.label,
          dot: r.color || stMeta.color,
          wx: r.wx,
          wy: r.wy,
          zoom: 1.9,
        });
      }
    } else if (this.sidebarTab === 'settlements') {
      for (const s of this.doc.settlements) {
        if (!this.filters.kinds[s.kind]) continue;
        if (this.filters.statusFilter !== 'todas' && s.status !== this.filters.statusFilter) continue;
        if (q && !s.name.toLowerCase().includes(q)) continue;
        const stMeta = getReleaseStatusMeta(s.status);
        items.push({
          id: s.id,
          type: 'settlement',
          name: s.name,
          tag: s.kind,
          dot: stMeta.color,
          wx: s.wx,
          wy: s.wy,
          zoom: 3.4,
        });
      }
    } else if (this.sidebarTab === 'coastlines') {
      for (const c of this.doc.coastlines) {
        if (q && !c.name.toLowerCase().includes(q)) continue;
        const [cx, cy] = computePolygonCentroid(c.points);
        items.push({
          id: c.id,
          type: 'coastline',
          name: c.name,
          tag: `${c.points.length} nodos`,
          dot: c.kind === 'lake' ? '#38bdf8' : '#4ade80',
          wx: cx,
          wy: cy,
          zoom: 1.7,
        });
      }
    } else if (this.sidebarTab === 'routes') {
      for (const r of this.doc.routes) {
        if (q && !r.name.toLowerCase().includes(q)) continue;
        const mid = r.points[Math.floor(r.points.length / 2)] ?? [639, 455];
        const rtMeta = ROUTE_TYPE_META[r.routeType] ?? ROUTE_TYPE_META.road_secondary;
        items.push({
          id: r.id,
          type: 'route',
          name: r.name,
          tag: `${Math.round(r.lengthKm)} km`,
          dot: r.blocked ? '#ef4444' : rtMeta.color,
          wx: mid[0],
          wy: mid[1],
          zoom: 2.2,
        });
      }
    } else if (this.sidebarTab === 'events') {
      for (const e of this.doc.events) {
        if (q && !e.name.toLowerCase().includes(q)) continue;
        const evMeta = EVENT_CATEGORY_META[e.category] ?? EVENT_CATEGORY_META.exploracion;
        items.push({
          id: e.id,
          type: 'event',
          name: e.name,
          tag: e.active ? evMeta.label.split(' ')[0] : 'Inactivo',
          dot: e.active ? evMeta.color : '#64748b',
          wx: e.wx,
          wy: e.wy,
          zoom: 2.8,
        });
      }
    } else if (this.sidebarTab === 'blocked') {
      for (const z of this.doc.blockedZones) {
        if (q && !z.name.toLowerCase().includes(q)) continue;
        const [cx, cy] = computePolygonCentroid(z.points);
        items.push({
          id: z.id,
          type: 'blocked',
          name: z.name,
          tag: z.active ? 'Bloqueada' : 'Libre',
          dot: z.active ? '#ef4444' : '#94a3b8',
          wx: cx,
          wy: cy,
          zoom: 2.2,
        });
      }
    }

    const capped = items.slice(0, 140);
    if (capped.length === 0) {
      this.listEl.innerHTML = `<div style="padding:10px;color:#8e8476;font-size:11.5px;text-align:center;">Sin resultados para el filtro actual.</div>`;
      return;
    }

    this.listEl.innerHTML = capped
      .map((item) => {
        const isSel = 'id' in this.selection && this.selection.type === item.type && this.selection.id === item.id;
        return `
          <button type="button" class="ew-list-item ${isSel ? 'is-selected' : ''}" data-item-type="${item.type}" data-item-id="${esc(item.id)}" data-wx="${item.wx}" data-wy="${item.wy}" data-zoom="${item.zoom}">
            <span class="ew-list-name"><span class="ew-dot" style="background:${item.dot};"></span>${esc(item.name)}</span>
            <span class="ew-list-tag">${esc(item.tag)}</span>
          </button>
        `;
      })
      .join('');

    this.listEl.querySelectorAll<HTMLButtonElement>('.ew-list-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.itemType as Exclude<WorldSelection['type'], 'world'>;
        const id = btn.dataset.itemId ?? '';
        const wx = Number(btn.dataset.wx);
        const wy = Number(btn.dataset.wy);
        const z = Number(btn.dataset.zoom);
        this.selection = { type, id } as WorldSelection;
        this.flyTo(wx, wy, z);
        this.refreshInspector();
        this.refreshSidebarList();
      });
    });
  }

  private refreshInspector(): void {
    if (!this.inspectorEl || !this.doc || !this.metrics) return;
    this.inspectorEl.innerHTML = renderInspectorHtml(this.doc, this.metrics, this.selection);

    // Bind live edits on inputs/textareas/selects
    this.inspectorEl.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('[data-bind]').forEach((el) => {
      const eventName = el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'color' || el.type === 'range' ? 'input' : 'input';
      el.addEventListener(eventName, () => {
        this.applyInspectorBinding(el);
      });
    });

    this.inspectorEl.querySelector('[data-action="focus-coast-nodes"]')?.addEventListener('click', () => {
      this.setTool('coast-nodes');
    });

    this.inspectorEl.querySelector('[data-action="subdivide-coast"]')?.addEventListener('click', () => {
      const sel = this.selection;
      if (!this.doc || sel.type !== 'coastline') return;
      const coast = this.doc.coastlines.find((c) => c.id === sel.id);
      if (!coast || coast.points.length >= 1600) {
        this.showToast('Esta costa ya tiene máxima densidad de nodos.', 'info');
        return;
      }
      this.history.pushSnapshot(this.doc);
      const next: Vec2[] = [];
      for (let i = 0; i < coast.points.length; i++) {
        const a = coast.points[i];
        const b = coast.points[(i + 1) % coast.points.length];
        next.push(a, [round2((a[0] + b[0]) * 0.5), round2((a[1] + b[1]) * 0.5)]);
      }
      coast.points = next;
      this.markDirty(true, false);
      this.showToast(`Detalle aumentado (${coast.points.length} nodos).`, 'ok');
    });

    this.inspectorEl.querySelector('[data-action="delete-selected"]')?.addEventListener('click', () => {
      this.deleteSelectedEntity();
    });
  }

  private applyInspectorBinding(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): void {
    if (!this.doc) return;
    const bind = el.dataset.bind ?? '';
    const [scope, prop] = bind.split('.');
    const val: string | number | boolean =
      el instanceof HTMLInputElement && el.type === 'checkbox'
        ? el.checked
        : el instanceof HTMLInputElement && (el.type === 'number' || el.type === 'range')
          ? Number(el.value)
          : el.value;

    let terrainChanged = false;
    const sel = this.selection;
    if (scope === 'world') {
      (this.doc.world as unknown as Record<string, unknown>)[prop] = val;
    } else if (scope === 'coastline' && sel.type === 'coastline') {
      const c = this.doc.coastlines.find((x) => x.id === sel.id);
      if (c) {
        (c as unknown as Record<string, unknown>)[prop] = val;
        if (prop === 'kind') terrainChanged = true;
      }
    } else if (scope === 'region' && sel.type === 'region') {
      const r = this.doc.regions.find((x) => x.id === sel.id);
      if (r) {
        (r as unknown as Record<string, unknown>)[prop] = val;
        if (prop === 'color') terrainChanged = true;
      }
    } else if (scope === 'settlement' && sel.type === 'settlement') {
      const s = this.doc.settlements.find((x) => x.id === sel.id);
      if (s) (s as unknown as Record<string, unknown>)[prop] = val;
    } else if (scope === 'stamp' && sel.type === 'stamp') {
      const st = this.doc.stamps.find((x) => x.id === sel.id);
      if (st) {
        (st as unknown as Record<string, unknown>)[prop] = val;
        if (prop === 'scale' || prop === 'kind') {
          const fit = fitStampToLand(st.kind, st.x, st.y, st.scale, this.doc.coastlines);
          if (fit.allowed) {
            st.scale = fit.scale;
          }
        }
      }
    } else if (scope === 'route' && sel.type === 'route') {
      const rt = this.doc.routes.find((x) => x.id === sel.id);
      if (rt) (rt as unknown as Record<string, unknown>)[prop] = val;
    } else if (scope === 'blocked' && sel.type === 'blocked') {
      const z = this.doc.blockedZones.find((x) => x.id === sel.id);
      if (z) (z as unknown as Record<string, unknown>)[prop] = val;
    } else if (scope === 'event' && sel.type === 'event') {
      const ev = this.doc.events.find((x) => x.id === sel.id);
      if (ev) (ev as unknown as Record<string, unknown>)[prop] = val;
    } else if (scope === 'continent' && sel.type === 'continent') {
      const ct = this.doc.continents.find((x) => x.id === sel.id);
      if (ct) (ct as unknown as Record<string, unknown>)[prop] = val;
    } else if (scope === 'river' && sel.type === 'river') {
      const rv = this.doc.rivers.find((x) => x.id === sel.id);
      if (rv) {
        (rv as unknown as Record<string, unknown>)[prop] = val;
        terrainChanged = true;
      }
    }

    this.isDirty = true;
    this.metrics = computeWorldMetrics(this.doc);
    if (terrainChanged) this.renderer.invalidateTerrain(false);
    this.refreshMetricsDisplays();
    this.refreshSidebarList();
    this.refreshDirtyBadge();
    this.scheduleRender();
  }

  private deleteSelectedEntity(): void {
    if (!this.doc || this.selection.type === 'world') return;
    this.history.pushSnapshot(this.doc);
    const sel = this.selection;
    let terrainChanged = false;

    if (sel.type === 'coastline') {
      this.doc.coastlines = this.doc.coastlines.filter((c) => c.id !== sel.id);
      this.doc.stamps = reconcileStampsWithCoastlines(this.doc.stamps, this.doc.coastlines);
      terrainChanged = true;
    } else if (sel.type === 'settlement') {
      this.doc.settlements = this.doc.settlements.filter((s) => s.id !== sel.id);
    } else if (sel.type === 'stamp') {
      this.doc.stamps = this.doc.stamps.filter((s) => s.id !== sel.id);
    } else if (sel.type === 'route') {
      this.doc.routes = this.doc.routes.filter((r) => r.id !== sel.id);
    } else if (sel.type === 'blocked') {
      this.doc.blockedZones = this.doc.blockedZones.filter((z) => z.id !== sel.id);
    } else if (sel.type === 'event') {
      this.doc.events = this.doc.events.filter((e) => e.id !== sel.id);
    } else if (sel.type === 'river') {
      this.doc.rivers = this.doc.rivers.filter((r) => r.id !== sel.id);
      terrainChanged = true;
    }

    this.selection = { type: 'world' };
    this.markDirty(terrainChanged, false);
    this.showToast('Elemento eliminado (Ctrl+Z para deshacer).', 'info');
  }

  private performUndo(): void {
    if (!this.doc) return;
    const prev = this.history.undo(this.doc);
    if (!prev) return;
    this.doc = prev;
    this.renderer.invalidatePaths();
    this.markDirty(true, false);
    this.showToast('Acción deshecha.', 'info');
  }

  private performRedo(): void {
    if (!this.doc) return;
    const next = this.history.redo(this.doc);
    if (!next) return;
    this.doc = next;
    this.renderer.invalidatePaths();
    this.markDirty(true, false);
    this.showToast('Acción rehecha.', 'info');
  }

  private async performSave(): Promise<void> {
    if (!this.doc || this.isSaving) return;
    this.isSaving = true;
    try {
      this.metrics = computeWorldMetrics(this.doc);
      this.doc.world.landAreaKm2 = this.metrics.landAreaKm2;
      this.doc.world.totalAreaKm2 = this.metrics.totalAreaKm2;
      const result = await saveEditableWorld(this.doc);
      this.doc.updatedAt = result.updatedAt;
      this.isDirty = false;
      this.refreshDirtyBadge();
      this.showToast(
        result.savedToDisk
          ? 'Guardado en public/world-editable/editable-world.json'
          : 'Guardado localmente en el navegador (podés exportar JSON).',
        'ok'
      );
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : 'Error al guardar.', 'error');
    } finally {
      this.isSaving = false;
    }
  }

  private performExportPng(): void {
    if (!this.doc) return;
    this.showToast('Generando imagen PNG en alta resolución...', 'info');
    setTimeout(() => {
      if (!this.doc) return;
      const dataUrl = this.renderer.exportHighResPng(
        this.doc,
        this.assets,
        this.layers,
        this.filters,
        2
      );
      if (!dataUrl) return;
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = 'kimawen-mapamundi-editable.png';
      a.click();
      this.showToast('Imagen PNG (2556×1820) exportada.', 'ok');
    }, 30);
  }

  private markDirty(invalidateTerrain: boolean, lowRes: boolean): void {
    if (!this.doc) return;
    this.isDirty = true;
    this.metrics = computeWorldMetrics(this.doc);
    if (invalidateTerrain) {
      this.renderer.invalidateTerrain(lowRes);
    }
    this.refreshDirtyBadge();
    this.refreshMetricsDisplays();
    this.refreshInspector();
    this.refreshSidebarList();
    this.scheduleRender();
  }

  private refreshDirtyBadge(): void {
    if (this.dirtyBadgeEl) {
      this.dirtyBadgeEl.style.display = this.isDirty ? 'inline-flex' : 'none';
    }
    const undoBtn = document.getElementById('btn-undo') as HTMLButtonElement | null;
    const redoBtn = document.getElementById('btn-redo') as HTMLButtonElement | null;
    if (undoBtn) undoBtn.disabled = !this.history.canUndo();
    if (redoBtn) redoBtn.disabled = !this.history.canRedo();
  }

  private refreshMetricsDisplays(): void {
    if (!this.doc || !this.metrics) return;
    if (this.topTitleEl) this.topTitleEl.textContent = this.doc.world.name;
    if (this.topSubEl) {
      this.topSubEl.textContent = `Mapamundi Editable · ${fmtNum(this.metrics.widthKm)} × ${fmtNum(this.metrics.heightKm)} km · ${this.doc.regions.length} regiones · ${this.metrics.totalRoutesCount} rutas`;
    }
    this.refreshCursorCoords(this.hover.worldX, this.hover.worldY);
  }

  private refreshCursorCoords(wx: number, wy: number): void {
    if (!this.statusPillsEl || !this.doc || !this.metrics) return;
    const kmPerPx = this.doc.world.distanceScaleKmPerPx || 4;
    const xKm = Math.round(wx * kmPerPx);
    const yKm = Math.round(wy * kmPerPx);
    this.statusPillsEl.innerHTML = `
      <span>📐 ${fmtNum(this.metrics.widthKm)} × ${fmtNum(this.metrics.heightKm)} km</span>
      <span>🌍 Total: <b>${fmtNum(this.metrics.totalAreaKm2)} km²</b></span>
      <span>🏝️ Tierra: <b>${fmtNum(this.metrics.landAreaKm2)} km² (${this.metrics.landPercent}%)</b></span>
      <span>📍 ${fmtNum(xKm)}, ${fmtNum(yKm)} km</span>
    `;
  }

  private showToast(message: string, kind: 'ok' | 'error' | 'info'): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.className = `ew-toast is-${kind}`;
    this.toastEl.style.opacity = '1';
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      if (this.toastEl) this.toastEl.style.opacity = '0';
    }, 3000);
  }

  private scheduleRender(): void {
    if (this.renderScheduled) return;
    this.renderScheduled = true;
    window.requestAnimationFrame(() => {
      this.renderScheduled = false;
      if (!this.canvasEl || !this.doc) return;
      this.renderer.render(
        this.canvasEl,
        this.doc,
        this.assets,
        this.camera,
        this.layers,
        this.filters,
        this.selection,
        this.hover,
        this.isCameraInteracting || this.isPanning
      );
    });
  }
}
