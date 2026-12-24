import { getAssetById } from '../../assets/library';
import {
  createStarterValleyMap,
  findObjectAt,
  getDiagonalTileAt,
  getElevationAt,
  getRampAt,
  getRotatedFootprint,
  getTerrainAt,
  isTileInsideMapShape,
  type BrushSize,
  type MapDocument,
  type RampDirection,
  type TileSplitCorner,
} from '../../core/map-editor';
import {
  MapEditorViewport,
  type CameraSnapshot,
  type CarriedPreviewEntry,
  type TileCornerHit,
} from '../../scenes/editor';
import { ConfirmModal } from './confirm-modal';
import { DevMapRepository } from './dev-map-repository';
import {
  MapEditorState,
  type EditorTool,
  type ElevationToolMode,
  type PaintMode,
} from './editor-state';
import { LibraryPanel } from './library-panel';
import { MapsModal } from './maps-modal';
import { NewMapModal } from './new-map-modal';

export interface DevEditorViewOptions {
  root: HTMLElement;
  onBackToLauncher?: () => void;
  onExit: () => void;
  initialMap?: MapDocument;
  initialDirty?: boolean;
}

const CORNER_BADGES: Record<TileSplitCorner, string> = {
  nw: '◤ NW',
  ne: '◥ NE',
  sw: '◣ SW',
  se: '◢ SE',
};

const TOOL_LABELS: Record<EditorTool, string> = {
  move: 'Seleccionar',
  paint: 'Pintar',
  elevate: 'Relieve',
  place: 'Colocar objeto',
  erase: 'Borrador',
  eyedropper: 'Copiar',
};

const ELEVATION_MODE_LABELS: Record<ElevationToolMode, string> = {
  raise: 'Subir (+1)',
  lower: 'Bajar (−1)',
  ramp: 'Rampa',
  'clear-ramp': 'Quitar rampa',
};

const RAMP_DIRS: readonly RampDirection[] = ['n', 'e', 's', 'w'];

const PAINT_MODE_LABELS: Record<PaintMode, string> = {
  brush: 'Pintar',
  rect: 'Rectángulo',
  fill: 'Rellenar',
};

const PAINT_MODE_ICONS: Record<PaintMode, string> = {
  brush: '🖌',
  rect: '▭',
  fill: '🪣',
};

/**
 * Orquestador de la interfaz del Modo Desarrollador (Fase 4 · Editor completo):
 * coordina `MapEditorState`, `MapEditorViewport`, `LibraryPanel`, `NewMapModal`,
 * herramientas de terreno/objetos, rotación cada 45° (`R`) y Undo/Redo (`Ctrl+Z`/`Ctrl+Y`).
 */
export class DevEditorView {
  private readonly root: HTMLElement;
  private readonly repo: DevMapRepository;
  private readonly state: MapEditorState;
  private readonly viewport: MapEditorViewport;
  private readonly libraryPanel: LibraryPanel;
  private readonly newMapModal: NewMapModal;
  private readonly mapsModal: MapsModal;
  private readonly confirmModal: ConfirmModal;

  private readonly mapNameEl: HTMLElement;
  private readonly mapMetaEl: HTMLElement;
  private readonly saveDotEl: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly coordXyEl: HTMLElement;
  private readonly coordDetailEl: HTMLElement;
  private readonly cameraStatEl: HTMLElement;
  private readonly activeToolLabelEl: HTMLElement;
  private readonly gridBtn: HTMLButtonElement;
  private readonly triangleBtn: HTMLButtonElement;
  private readonly undoBtn: HTMLButtonElement;
  private readonly redoBtn: HTMLButtonElement;
  private readonly rotateBtn: HTMLButtonElement;
  private readonly paintDropdownEl: HTMLElement;
  private readonly paintToolBtn: HTMLButtonElement;
  private readonly paintToolIconEl: HTMLElement;
  private readonly paintToolLabelEl: HTMLElement;
  private readonly paintToolCaretEl: HTMLElement;
  private readonly paintPopoverEl: HTMLElement;
  private readonly brushSectionEl: HTMLElement;
  private readonly rectHintEl: HTMLElement;
  private readonly moveToolBtn: HTMLButtonElement;
  private readonly moveToolIconEl: HTMLElement;
  private readonly moveToolLabelEl: HTMLElement;

  private paintPopoverOpen = false;
  private isDirty = false;
  private toastTimerId: number | null = null;

  constructor(options: DevEditorViewOptions) {
    this.root = options.root;
    this.repo = new DevMapRepository();
    const startingMap = options.initialMap ?? createStarterValleyMap();
    this.state = new MapEditorState(startingMap);

    this.root.innerHTML = this.renderTemplate();

    const viewportHost = this.requireElement<HTMLElement>('[data-dev-viewport]');
    const libraryHost = this.requireElement<HTMLElement>('[data-dev-library-host]');
    const modalHost = this.requireElement<HTMLElement>('[data-dev-modal-host]');
    const mapsHost = this.requireElement<HTMLElement>('[data-dev-maps-host]');
    const confirmHost = this.requireElement<HTMLElement>('[data-dev-confirm-host]');

    this.mapNameEl = this.requireElement<HTMLElement>('[data-dev-map-name]');
    this.mapMetaEl = this.requireElement<HTMLElement>('[data-dev-map-meta]');
    this.saveDotEl = this.requireElement<HTMLElement>('[data-dev-save-dot]');
    this.toastEl = this.requireElement<HTMLElement>('[data-dev-toast]');
    this.coordXyEl = this.requireElement<HTMLElement>('[data-dev-coord-xy]');
    this.coordDetailEl = this.requireElement<HTMLElement>('[data-dev-coord-detail]');
    this.cameraStatEl = this.requireElement<HTMLElement>('[data-dev-camera-stat]');
    this.activeToolLabelEl = this.requireElement<HTMLElement>('[data-dev-active-tool]');
    this.gridBtn = this.requireElement<HTMLButtonElement>('[data-dev-action="toggle-grid"]');
    this.triangleBtn = this.requireElement<HTMLButtonElement>(
      '[data-dev-action="toggle-triangles"]'
    );
    this.undoBtn = this.requireElement<HTMLButtonElement>('[data-dev-action="undo"]');
    this.redoBtn = this.requireElement<HTMLButtonElement>('[data-dev-action="redo"]');
    this.rotateBtn = this.requireElement<HTMLButtonElement>('[data-dev-action="rotate-prop"]');
    this.paintDropdownEl = this.requireElement<HTMLElement>('[data-dev-paint-dropdown]');
    this.paintToolBtn = this.requireElement<HTMLButtonElement>('[data-dev-tool="paint"]');
    this.paintToolIconEl = this.requireElement<HTMLElement>('[data-dev-paint-icon]');
    this.paintToolLabelEl = this.requireElement<HTMLElement>('[data-dev-paint-label]');
    this.paintToolCaretEl = this.requireElement<HTMLElement>('[data-dev-paint-caret]');
    this.paintPopoverEl = this.requireElement<HTMLElement>('[data-dev-paint-popover]');
    this.brushSectionEl = this.requireElement<HTMLElement>('[data-dev-brush-section]');
    this.rectHintEl = this.requireElement<HTMLElement>('[data-dev-rect-hint]');
    this.moveToolBtn = this.requireElement<HTMLButtonElement>('[data-dev-tool="move"]');
    this.moveToolIconEl = this.requireElement<HTMLElement>('[data-dev-move-icon]');
    this.moveToolLabelEl = this.requireElement<HTMLElement>('[data-dev-move-label]');

    this.viewport = new MapEditorViewport({
      container: viewportHost,
      map: this.state.getMap(),
      onHoverCorner: (hit) => {
        this.updateHoverReadout(hit);
        this.syncCursorPreview(hit);
      },
      onCameraChange: (snapshot) => this.updateCameraReadout(snapshot),
      onGridToggle: (visible) => this.syncGridButton(visible),
      onTriangleModeToggle: (enabled) => {
        this.syncTriangleButton(enabled);
        this.syncCursorPreview(this.viewport.getLastHoveredHit());
      },
      onStrokeStart: (hit, shiftKey, ctrlKey) => this.handleStroke(hit, false, shiftKey, ctrlKey),
      onStrokeMove: (hit, shiftKey, ctrlKey) => this.handleStroke(hit, true, shiftKey, ctrlKey),
      onStrokeEnd: () => {
        const hadRect = this.state.isDraggingRect();
        const rectPainted = this.state.finishRectStroke();
        if (rectPainted) {
          this.viewport.refreshTerrain(this.state.getMap());
        }
        if (this.state.commitStroke()) {
          this.viewport.syncMap(this.state.getMap());
          this.setDirty(true);
          this.syncHistoryButtons();
          this.syncMapBadge();
        }
        if (hadRect) {
          this.syncToolUI();
          this.syncCursorPreview(this.viewport.getLastHoveredHit());
        }
      },
      shouldInterceptLeftClick: (hit) => {
        if (this.state.activeTool !== 'move') return false;
        if (this.state.isCarryingObject() || this.state.hasStagedSelection()) return true;
        return hit !== null && findObjectAt(this.state.getMap(), hit.x, hit.y) !== null;
      },
      onSecondaryClick: () => {
        if (this.state.isCarryingObject() || this.state.hasStagedSelection()) {
          this.cancelCarriedObject();
        } else if (this.state.isDraggingRect()) {
          this.state.clearRectSelection();
          this.syncToolUI();
          this.syncCursorPreview(this.viewport.getLastHoveredHit());
        } else if (this.state.activeTool === 'place' && this.state.selectedPropId !== null) {
          this.handleCancelAction();
        }
      },
    });

    this.libraryPanel = new LibraryPanel({
      host: libraryHost,
      initialAssetId: this.state.getActiveAssetId(),
      onSelectAsset: (assetId) => {
        const wasCarrying = this.state.isCarryingObject();
        this.state.selectAsset(assetId);
        if (wasCarrying) {
          this.viewport.refreshObjects(this.state.getMap());
          this.syncMapBadge();
        }
        this.syncToolUI();
      },
    });

    this.newMapModal = new NewMapModal({
      host: modalHost,
      onCreateMap: (newMap) => {
        void this.createAndPersistNewMap(newMap);
      },
    });

    this.confirmModal = new ConfirmModal({ host: confirmHost });

    this.mapsModal = new MapsModal({
      host: mapsHost,
      repo: this.repo,
      getActiveMap: () => this.state.getMap(),
      onOpenMap: (loaded) => {
        const applyOpen = (): void => {
          this.repo.setLastActiveMapId(loaded.id);
          this.loadMapIntoEditor(loaded, false);
          this.showToast(`Mapa abierto: ${loaded.name}`);
        };
        if (this.isDirty) {
          this.confirmModal.open({
            title: 'Cambios sin guardar',
            message: `Tienes cambios sin guardar en "${this.state.getMap().name}". ¿Deseas abrir "${loaded.name}" igualmente?`,
            confirmLabel: 'Abrir mapa',
            cancelLabel: 'Seguir editando',
            onConfirm: applyOpen,
          });
        } else {
          applyOpen();
        }
      },
      onImportMap: (imported, filename) => {
        this.loadMapIntoEditor(imported, false);
        this.showToast(`Importado en public/maps/: ${imported.name} (${filename})`);
      },
      onExportSuccess: (filename) => {
        this.showToast(`Exportado ${filename}`);
      },
      onRenameActiveMap: (nextName) => {
        this.state.renameActiveMap(nextName);
        this.syncMapBadge();
        this.showToast(`Renombrado a "${nextName}"`);
      },
      onRequestDelete: (summary, onConfirmDelete) => {
        this.confirmModal.open({
          title: '¿Eliminar mapa del proyecto?',
          message: `Se eliminará "${summary.name}" (${summary.filename ?? summary.id}) de public/maps/. Esta acción no se puede deshacer.`,
          confirmLabel: 'Eliminar',
          cancelLabel: 'Cancelar',
          onConfirm: () => {
            void onConfirmDelete().then(() => {
              this.showToast(`Eliminado: ${summary.name}`);
            });
          },
        });
      },
    });

    this.syncGridButton(this.viewport.isGridVisible());
    this.syncTriangleButton(this.viewport.isTriangleMode());
    this.syncToolUI();
    this.syncHistoryButtons();
    this.syncMapBadge();
    this.setDirty(Boolean(options.initialDirty));
    this.bindToolbarActions(options.onExit, options.onBackToLauncher);
    window.addEventListener('keydown', this.handleEditorHotkeys);
    window.addEventListener('keyup', this.handleEditorKeyUp);
    window.addEventListener('pointerdown', this.handleOutsidePointerDown);
  }

  public dispose(): void {
    if (this.toastTimerId !== null) {
      window.clearTimeout(this.toastTimerId);
      this.toastTimerId = null;
    }
    window.removeEventListener('keydown', this.handleEditorHotkeys);
    window.removeEventListener('keyup', this.handleEditorKeyUp);
    window.removeEventListener('pointerdown', this.handleOutsidePointerDown);
    this.confirmModal.dispose();
    this.mapsModal.dispose();
    this.newMapModal.dispose();
    this.libraryPanel.dispose();
    this.viewport.dispose();
    this.root.innerHTML = '';
  }

  private renderTemplate(): string {
    return `
      <div class="dev-viewport-host" data-dev-viewport></div>
      <div class="dev-modal-host" data-dev-modal-host></div>
      <div class="dev-modal-host" data-dev-maps-host></div>
      <div class="dev-modal-host" data-dev-confirm-host></div>
      <div class="dev-editor-toast" data-dev-toast role="status" aria-live="polite"></div>

      <div class="dev-hud-shell">
        <header class="dev-topbar" aria-label="Barra del Modo Desarrollador">
          <div class="dev-topbar-group dev-capsule">
            <button
              type="button"
              class="dev-hud-btn dev-hud-btn-back"
              data-dev-action="back-launcher"
              title="Volver al Centro de Desarrollador"
            >
              <span aria-hidden="true">←</span>
              <span>Centro Dev</span>
            </button>

            <button
              type="button"
              class="dev-hud-btn"
              data-dev-action="exit"
              title="Volver al menú principal de Kimawen"
            >
              <span>Menú</span>
            </button>

            <button
              type="button"
              class="dev-hud-btn dev-btn-accent"
              data-dev-action="new-map"
              title="Crear un nuevo mapa limpio o elegir dimensiones"
            >
              <span aria-hidden="true">+</span>
              <span class="dev-btn-text">Nuevo</span>
            </button>

            <button
              type="button"
              class="dev-hud-btn"
              data-dev-action="save-map"
              title="Guardar mapa directamente en public/maps/ (Ctrl+S)"
            >
              <span aria-hidden="true">💾</span>
              <span class="dev-btn-text">Guardar</span>
              <span class="dev-save-dot hidden" data-dev-save-dot aria-hidden="true"></span>
            </button>

            <button
              type="button"
              class="dev-hud-btn"
              data-dev-action="open-maps"
              title="Abrir, renombrar, duplicar, exportar e importar mapas de public/maps/"
            >
              <span aria-hidden="true">📂</span>
              <span class="dev-btn-text">Mapas</span>
            </button>

            <div class="dev-hud-pill dev-map-badge">
              <span class="dev-map-name" data-dev-map-name></span>
              <span class="dev-map-meta" data-dev-map-meta></span>
            </div>
          </div>

          <div class="dev-topbar-group dev-capsule dev-tools-strip" role="toolbar" aria-label="Herramientas de edición">
            <button
              type="button"
              class="dev-hud-btn"
              data-dev-tool="move"
              title="Seleccionar objeto para moverlo o arrastrar cámara en suelo vacío (1)"
            >
              <span aria-hidden="true" data-dev-move-icon>↖</span>
              <span class="dev-btn-text" data-dev-move-label>Seleccionar</span>
            </button>
            <div class="dev-tool-dropdown" data-dev-paint-dropdown>
              <button
                type="button"
                class="dev-hud-btn dev-paint-trigger"
                data-dev-tool="paint"
                aria-haspopup="true"
                aria-expanded="false"
                title="Pintar terrenos: clic para elegir Pintar, Rectángulo o Rellenar (2)"
              >
                <span aria-hidden="true" data-dev-paint-icon>🖌</span>
                <span class="dev-btn-text" data-dev-paint-label>Pintar</span>
                <span class="dev-caret" aria-hidden="true" data-dev-paint-caret>▾</span>
              </button>

              <div
                class="dev-paint-popover hidden"
                data-dev-paint-popover
                role="dialog"
                aria-label="Herramientas de Pintar"
              >
                <div class="dev-popover-section">
                  <span class="dev-popover-title">Modo de pintado</span>
                  <div class="dev-popover-modes" role="group" aria-label="Elegir modo de pintado">
                    <button type="button" class="dev-popover-mode-btn" data-dev-paint-mode="brush">
                      <span aria-hidden="true">🖌</span>
                      <span>Pintar</span>
                    </button>
                    <button type="button" class="dev-popover-mode-btn" data-dev-paint-mode="rect">
                      <span aria-hidden="true">▭</span>
                      <span>Rectángulo</span>
                    </button>
                    <button type="button" class="dev-popover-mode-btn" data-dev-paint-mode="fill">
                      <span aria-hidden="true">🪣</span>
                      <span>Rellenar</span>
                    </button>
                  </div>
                </div>

                <div class="dev-popover-section" data-dev-brush-section>
                  <span class="dev-popover-title">Tamaño de brocha</span>
                  <div class="dev-inline-group" data-dev-brush-group aria-label="Tamaño de brocha">
                    <button type="button" class="dev-mini-btn" data-dev-brush="1" title="Brocha 1×1">1×1</button>
                    <button type="button" class="dev-mini-btn" data-dev-brush="3" title="Brocha 3×3">3×3</button>
                    <button type="button" class="dev-mini-btn" data-dev-brush="5" title="Brocha 5×5">5×5</button>
                  </div>
                </div>

                <p class="dev-popover-hint hidden" data-dev-rect-hint>
                  Arrastra en el mapa · <kbd>Shift</kbd> cuadrado
                </p>
              </div>
            </div>

            <button type="button" class="dev-hud-btn" data-dev-tool="elevate" title="Esculpir relieve: clic repetido alterna Subir / Bajar / Rampa / Quitar rampa (6)">
              <span aria-hidden="true">⛰</span>
              <span class="dev-btn-text" data-dev-elev-label>Relieve</span>
            </button>
            <button type="button" class="dev-hud-btn" data-dev-tool="place" title="Colocar objeto de la biblioteca (3)">
              <span aria-hidden="true">🏡</span>
              <span class="dev-btn-text">Colocar</span>
            </button>
            <button type="button" class="dev-hud-btn" data-dev-tool="erase" title="Borrar objeto, corte diagonal o terreno pintado (4)">
              <span aria-hidden="true">🧹</span>
              <span class="dev-btn-text">Borrar</span>
            </button>
            <button type="button" class="dev-hud-btn" data-dev-tool="eyedropper" title="Copiar terreno u objeto bajo el cursor (5)">
              <span aria-hidden="true">💧</span>
              <span class="dev-btn-text">Copiar</span>
            </button>

            <span class="dev-toolbar-sep" aria-hidden="true"></span>

            <button type="button" class="dev-hud-btn" data-dev-action="undo" title="Deshacer (Ctrl+Z)" aria-label="Deshacer">
              ↶
            </button>
            <button type="button" class="dev-hud-btn" data-dev-action="redo" title="Rehacer (Ctrl+Y)" aria-label="Rehacer">
              ↷
            </button>
          </div>
        </header>

        <div class="dev-workspace-row">
          <div class="dev-library-host" data-dev-library-host></div>

          <aside class="dev-view-dock" role="toolbar" aria-label="Controles de cámara y vista">
            <button
              type="button"
              class="dev-hud-btn dev-btn-accent hidden"
              data-dev-action="rotate-prop"
              title="Rotar objeto 45° (R / Shift+R)"
            >
              ↻ 0°
            </button>
            <div class="dev-dock-group" role="group" aria-label="Cámara">
              <button type="button" class="dev-hud-btn" data-dev-action="zoom-out" title="Alejar zoom (-)" aria-label="Alejar zoom">−</button>
              <button type="button" class="dev-hud-btn" data-dev-action="zoom-in" title="Acercar zoom (+)" aria-label="Acercar zoom">+</button>
              <button type="button" class="dev-hud-btn" data-dev-action="reset-camera" title="Centrar cámara (C)" aria-label="Centrar cámara">⌖</button>
            </div>
            <div class="dev-dock-group" role="group" aria-label="Capas de grilla">
              <button type="button" class="dev-hud-btn" data-dev-action="toggle-grid" title="Mostrar u ocultar grilla (G)"># Grilla</button>
              <button type="button" class="dev-hud-btn" data-dev-action="toggle-triangles" title="Alternar modo triángulos diagonales (T)">◢ Triángulos</button>
            </div>
          </aside>
        </div>

        <footer class="dev-statusbar" aria-label="Estado del mapa y cámara">
          <div class="dev-status-group">
            <div class="dev-hud-pill dev-coord-pill">
              <span class="dev-coord-xy" data-dev-coord-xy>Tile —</span>
              <span class="dev-coord-detail" data-dev-coord-detail>Mueve el cursor sobre el mapa</span>
            </div>
            <div class="dev-hud-pill dev-hud-pill-muted" data-dev-active-tool>
              Seleccionar
            </div>
            <div class="dev-hud-pill dev-hud-pill-muted" data-dev-camera-stat>
              Iso 45° · Zoom 100%
            </div>
          </div>

          <div class="dev-hud-pill dev-hud-pill-muted dev-controls-hint">
            <span>
              <strong>Clic der.</strong> paneo ·
              <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> mover ·
              <kbd>R</kbd> girar objeto 45° ·
              <kbd>Esc</kbd> cancelar ·
              <kbd>Ctrl+Z</kbd>/<kbd>Y</kbd>
            </span>
          </div>
        </footer>
      </div>
    `;
  }

  private bindToolbarActions(onExit: () => void, onBackToLauncher?: () => void): void {
    const leaveWithGuard = (destinationLabel: string, callback: () => void): void => {
      if (!this.isDirty) {
        callback();
        return;
      }
      this.confirmModal.open({
        title: '¿Salir con cambios sin guardar?',
        message: `Tienes cambios sin guardar en "${this.state.getMap().name}". ¿Quieres volver ${destinationLabel} igualmente?`,
        confirmLabel: 'Salir sin guardar',
        cancelLabel: 'Seguir editando',
        onConfirm: callback,
      });
    };

    this.root.querySelectorAll<HTMLButtonElement>('[data-dev-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tool = btn.dataset.devTool as EditorTool | undefined;
        if (!tool) return;
        if (tool === 'elevate' && this.state.activeTool === 'elevate') {
          const modes: ElevationToolMode[] = ['raise', 'lower', 'ramp', 'clear-ramp'];
          const nextIdx = (modes.indexOf(this.state.elevationMode) + 1) % modes.length;
          this.state.elevationMode = modes[nextIdx];
          if (this.state.elevationMode === 'ramp') {
            const dirIdx = (RAMP_DIRS.indexOf(this.state.rampDirection) + 1) % RAMP_DIRS.length;
            this.state.rampDirection = RAMP_DIRS[dirIdx];
          }
          this.syncToolUI();
          return;
        }
        this.selectToolFromToolbar(tool);
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-dev-paint-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const value = btn.dataset.devPaintMode as PaintMode | undefined;
        if (value === 'brush' || value === 'rect' || value === 'fill') {
          this.state.setPaintMode(value);
          if (value !== 'brush') {
            this.paintPopoverOpen = false;
          }
          this.syncToolUI();
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-dev-brush]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const parsed = Number.parseInt(btn.dataset.devBrush ?? '1', 10);
        if (parsed === 1 || parsed === 3 || parsed === 5) {
          this.state.setBrushSize(parsed as BrushSize);
          this.syncToolUI();
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-dev-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.devAction;
        if (action === 'back-launcher') {
          leaveWithGuard('al Centro de Desarrollador', onBackToLauncher ?? onExit);
        } else if (action === 'exit') {
          leaveWithGuard('al menú principal', onExit);
        } else if (action === 'new-map') {
          this.newMapModal.open();
        } else if (action === 'save-map') {
          void this.saveCurrentMap();
        } else if (action === 'open-maps') {
          this.mapsModal.open();
        } else if (action === 'rotate-prop') {
          this.state.rotatePlacement(1);
          this.syncToolUI();
        } else if (action === 'undo') {
          this.performUndo();
        } else if (action === 'redo') {
          this.performRedo();
        } else if (action === 'zoom-in') {
          this.viewport.zoomCamera(0.84);
        } else if (action === 'zoom-out') {
          this.viewport.zoomCamera(1.18);
        } else if (action === 'reset-camera') {
          this.viewport.resetCamera();
        } else if (action === 'toggle-grid') {
          this.viewport.toggleGrid();
        } else if (action === 'toggle-triangles') {
          this.viewport.toggleTriangleMode();
        }
      });
    });
  }

  private handleStroke(
    hit: TileCornerHit,
    isDrag: boolean,
    shiftKey = false,
    ctrlKey = false
  ): void {
    if (this.paintPopoverOpen) {
      this.paintPopoverOpen = false;
      this.syncPaintPopoverUI();
    }
    const outcome = this.state.applyAt(
      hit,
      this.viewport.isTriangleMode(),
      isDrag,
      shiftKey,
      ctrlKey
    );

    if (outcome.pendingEraseObject) {
      const targetObj = outcome.pendingEraseObject;
      const asset = getAssetById(targetObj.assetId);
      const objName = asset?.name ?? targetObj.assetId;
      this.confirmModal.open({
        title: '¿Eliminar objeto?',
        message: `¿Deseas eliminar "${objName}" en (${targetObj.x}, ${targetObj.y})?`,
        confirmLabel: 'Eliminar',
        cancelLabel: 'Cancelar',
        thumbnailUrl: asset?.spriteUrl,
        onConfirm: () => {
          if (this.state.confirmEraseObjectByUid(targetObj.uid)) {
            this.viewport.refreshObjects(this.state.getMap());
            this.viewport.syncMap(this.state.getMap());
            this.setDirty(true);
            this.syncHistoryButtons();
            this.syncMapBadge();
            this.updateHoverReadout(this.viewport.getLastHoveredHit());
            this.syncCursorPreview(this.viewport.getLastHoveredHit());
          }
        },
      });
      return;
    }

    if (outcome.pickedAssetId) {
      this.syncToolUI();
      return;
    }

    if (outcome.rectPreviewChanged) {
      this.syncToolUI();
      this.updateHoverReadout(hit);
      this.syncCursorPreview(hit);
      return;
    }

    const currentMap = this.state.getMap();
    if (outcome.terrainChanged) {
      this.viewport.refreshTerrain(currentMap);
    }
    if (outcome.objectsChanged) {
      this.viewport.refreshObjects(currentMap);
      this.syncMapBadge();
    }
    if (outcome.pickedUpObject || outcome.droppedObject || outcome.selectionChanged) {
      this.syncSelectionHighlights();
      this.syncToolUI();
      this.updateHoverReadout(hit);
      this.syncCursorPreview(hit);
      return;
    }
    if (outcome.terrainChanged || outcome.objectsChanged) {
      this.updateHoverReadout(hit);
      this.syncCursorPreview(hit);
    }
  }

  private selectToolFromToolbar(tool: EditorTool): void {
    const wasPaint = this.state.activeTool === 'paint';
    if (tool === 'paint' && wasPaint) {
      this.paintPopoverOpen = !this.paintPopoverOpen;
      this.syncPaintPopoverUI();
      return;
    }

    const restored = this.state.setTool(tool);
    if (restored) {
      this.viewport.refreshObjects(this.state.getMap());
      this.syncMapBadge();
    }
    if (tool === 'paint') {
      this.libraryPanel.setCategory('terrenos');
      this.libraryPanel.setCollapsed(false);
      this.paintPopoverOpen = true;
    } else if (tool === 'place') {
      this.paintPopoverOpen = false;
      this.libraryPanel.setCategory('all');
      this.libraryPanel.setCollapsed(false);
    } else {
      this.paintPopoverOpen = false;
      this.libraryPanel.setCollapsed(true);
    }
    this.syncToolUI();
  }

  private handleCancelAction(): void {
    if (this.paintPopoverOpen) {
      this.paintPopoverOpen = false;
      this.syncPaintPopoverUI();
    }
    const result = this.state.cancelActiveAction();
    if (result.restoredCarried) {
      this.viewport.refreshObjects(this.state.getMap());
      this.syncMapBadge();
    }
    if (result.changed) {
      this.libraryPanel.setCollapsed(true);
      this.syncToolUI();
      this.syncCursorPreview(this.viewport.getLastHoveredHit());
    } else if (!this.libraryPanel.isCollapsed()) {
      this.libraryPanel.setCollapsed(true);
    }
  }

  private cancelCarriedObject(): void {
    const restored = this.state.cancelCarry();
    const cleared = this.state.clearStagedSelection();
    if (!restored && !cleared) return;
    if (restored) {
      this.viewport.refreshObjects(this.state.getMap());
      this.syncMapBadge();
    }
    this.syncSelectionHighlights();
    this.syncToolUI();
    this.syncCursorPreview(this.viewport.getLastHoveredHit());
  }

  private syncSelectionHighlights(): void {
    const selected = this.state.getSelectedObjects();
    const rects = selected.map((obj) => {
      const span = getRotatedFootprint(obj.footprint, obj.rotation);
      return { x: obj.x, y: obj.y, width: span.width, height: span.height };
    });
    this.viewport.setSelectionHighlights(rects);
  }

  private performUndo(): void {
    if (this.state.isCarryingObject() || this.state.hasStagedSelection()) {
      this.cancelCarriedObject();
      return;
    }
    const prev = this.state.undo();
    if (!prev) return;
    this.viewport.setMap(prev, false);
    this.setDirty(true);
    this.syncHistoryButtons();
    this.syncMapBadge();
    this.syncCursorPreview(this.viewport.getLastHoveredHit());
  }

  private performRedo(): void {
    if (this.state.isCarryingObject() || this.state.hasStagedSelection()) {
      this.cancelCarriedObject();
      return;
    }
    const next = this.state.redo();
    if (!next) return;
    this.viewport.setMap(next, false);
    this.setDirty(true);
    this.syncHistoryButtons();
    this.syncMapBadge();
    this.syncCursorPreview(this.viewport.getLastHoveredHit());
  }

  private loadMapIntoEditor(nextMap: MapDocument, markDirty: boolean): void {
    this.state.replaceMap(nextMap);
    this.viewport.setMap(this.state.getMap(), true);
    this.setDirty(markDirty);
    this.syncSelectionHighlights();
    this.syncMapBadge();
    this.syncHistoryButtons();
    this.syncToolUI();
    this.syncCursorPreview(null);
  }

  private async createAndPersistNewMap(newMap: MapDocument): Promise<void> {
    const saved = await this.repo.saveMap(newMap);
    if (saved.ok) {
      this.loadMapIntoEditor(saved.map, false);
      const target = saved.filename ? `public/maps/${saved.filename}` : saved.summary.name;
      this.showToast(`Creado y guardado en ${target}`);
    } else {
      this.loadMapIntoEditor(newMap, true);
      this.showToast(saved.error, true);
    }
  }

  private async saveCurrentMap(): Promise<void> {
    if (this.state.isCarryingObject()) {
      this.showToast('Suelta el objeto levantado antes de guardar.', true);
      return;
    }
    const result = await this.repo.saveMap(this.state.getMap());
    if (!result.ok) {
      this.showToast(result.error, true);
      return;
    }
    this.setDirty(false);
    const label = result.persistedToDisk && result.filename
      ? `Guardado en public/maps/${result.filename}`
      : `Guardado localmente: ${result.summary.name}`;
    this.showToast(label);
    this.mapsModal.refresh();
  }

  private setDirty(dirty: boolean): void {
    this.isDirty = dirty;
    this.saveDotEl.classList.toggle('hidden', !dirty);
  }

  private showToast(message: string, isError = false): void {
    if (this.toastTimerId !== null) {
      window.clearTimeout(this.toastTimerId);
    }
    this.toastEl.textContent = message;
    this.toastEl.classList.toggle('is-error', isError);
    this.toastEl.classList.add('is-visible');
    this.toastTimerId = window.setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
      this.toastTimerId = null;
    }, 2400);
  }

  private syncToolUI(): void {
    const tool = this.state.activeTool;
    const carriedItems = this.state.getCarriedItems();
    const isCarrying = carriedItems.length > 0;
    const stagedCount = this.state.getSelectedObjects().length;
    this.viewport.setLeftDragPan(tool === 'move');
    this.viewport.setCursorMode(
      tool === 'move' ? (isCarrying ? 'grabbing' : 'pan') : 'edit'
    );
    this.syncSelectionHighlights();

    this.root.querySelectorAll<HTMLButtonElement>('[data-dev-tool]').forEach((btn) => {
      const active = btn.dataset.devTool === tool;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    this.moveToolIconEl.textContent = isCarrying ? '✋' : '↖';
    this.moveToolLabelEl.textContent = isCarrying
      ? carriedItems.length > 1
        ? `Mover (${carriedItems.length})`
        : 'Mover'
      : stagedCount > 0
        ? `Seleccionar (${stagedCount})`
        : 'Seleccionar';
    this.moveToolBtn.classList.toggle('is-carrying', isCarrying || stagedCount > 0);
    this.moveToolBtn.title = isCarrying
      ? 'Moviendo · Clic soltar · Shift+Clic sumar más · R girar · Esc cancelar'
      : 'Seleccionar objeto (Clic), varios (Shift+Clic) o grupo igual (Ctrl+Shift+Clic) (1)';

    if (tool !== 'paint') {
      this.paintPopoverOpen = false;
    }

    this.paintToolIconEl.textContent = PAINT_MODE_ICONS[this.state.paintMode];
    this.paintToolLabelEl.textContent = PAINT_MODE_LABELS[this.state.paintMode];

    this.root.querySelectorAll<HTMLButtonElement>('[data-dev-paint-mode]').forEach((btn) => {
      const active = btn.dataset.devPaintMode === this.state.paintMode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    const isBrushMode = this.state.paintMode === 'brush';
    this.brushSectionEl.classList.toggle('hidden', !isBrushMode);
    this.rectHintEl.classList.toggle('hidden', this.state.paintMode !== 'rect');
    this.root.querySelectorAll<HTMLButtonElement>('[data-dev-brush]').forEach((btn) => {
      const size = Number.parseInt(btn.dataset.devBrush ?? '1', 10);
      btn.classList.toggle('is-active', size === this.state.brushSize);
    });
    this.syncPaintPopoverUI();

    const elevLabelEl = this.root.querySelector<HTMLElement>('[data-dev-elev-label]');
    if (elevLabelEl) {
      elevLabelEl.textContent =
        tool === 'elevate'
          ? this.state.elevationMode === 'ramp'
            ? `Rampa ${this.state.rampDirection.toUpperCase()}`
            : ELEVATION_MODE_LABELS[this.state.elevationMode]
          : 'Relieve';
    }

    const showRotate = (tool === 'place' && this.state.selectedPropId !== null) || isCarrying;
    this.rotateBtn.classList.toggle('hidden', !showRotate);
    this.rotateBtn.textContent = `↻ ${this.state.getActiveRotation()}°`;

    this.libraryPanel.setSelectedAsset(this.state.getActiveAssetId());

    const selected = this.state.getSelectedAsset();
    const activeRect = this.state.getActiveRectSelection();
    if (isCarrying) {
      if (carriedItems.length === 1) {
        const single = carriedItems[0];
        const carriedName = getAssetById(single.original.assetId)?.name ?? single.original.assetId;
        this.activeToolLabelEl.textContent = `Moviendo · ${carriedName} (${single.rotation}°) · Shift+Clic sumar · Esc cancelar`;
      } else {
        this.activeToolLabelEl.textContent = `Moviendo ${carriedItems.length} objetos · Clic soltar · Shift+Clic sumar · R girar 90° · Esc`;
      }
    } else if (stagedCount > 0) {
      this.activeToolLabelEl.textContent = `Seleccionados: ${stagedCount} · Suelta Shift para levantar · Ctrl+Shift+Clic grupo · Esc`;
    } else if (tool === 'paint') {
      const modeLabel = PAINT_MODE_LABELS[this.state.paintMode];
      if (this.state.paintMode === 'rect' && activeRect) {
        this.activeToolLabelEl.textContent = `Rectángulo (${activeRect.width}×${activeRect.height}) · ${selected?.name ?? ''} · Shift cuadrado`;
      } else if (this.state.paintMode === 'rect') {
        this.activeToolLabelEl.textContent = `Pintar (${modeLabel}) · ${selected?.name ?? ''} · Arrastra para trazar`;
      } else if (this.state.paintMode === 'brush' && this.state.brushSize > 1) {
        this.activeToolLabelEl.textContent = `Pintar (${modeLabel} ${this.state.brushSize}×${this.state.brushSize}) · ${selected?.name ?? ''}`;
      } else {
        this.activeToolLabelEl.textContent = `Pintar (${modeLabel}) · ${selected?.name ?? ''}`;
      }
    } else if (tool === 'elevate') {
      const modeText =
        this.state.elevationMode === 'ramp'
          ? `Rampa hacia ${this.state.rampDirection.toUpperCase()} (clic en Relieve para cambiar)`
          : `${ELEVATION_MODE_LABELS[this.state.elevationMode]} (clic en Relieve para alternar)`;
      this.activeToolLabelEl.textContent = `Relieve · ${modeText}`;
    } else if (tool === 'place' && !this.state.selectedPropId) {
      this.activeToolLabelEl.textContent = 'Colocar · Elige un objeto en la Biblioteca (Esc cancelar)';
    } else if (tool === 'place') {
      this.activeToolLabelEl.textContent = `${TOOL_LABELS[tool]} · ${selected?.name ?? ''} (${this.state.placementRotation}°) · Esc cancelar`;
    } else {
      this.activeToolLabelEl.textContent = TOOL_LABELS[tool];
    }

    this.syncCursorPreview(this.viewport.getLastHoveredHit());
  }

  private syncCursorPreview(hit: TileCornerHit | null): void {
    if (!hit) {
      this.viewport.clearCursor();
      return;
    }

    const tool = this.state.activeTool;
    const triMode = this.viewport.isTriangleMode();

    if (tool === 'move') {
      const carriedItems = this.state.getCarriedItems();
      if (carriedItems.length > 0) {
        const entries: CarriedPreviewEntry[] = [];
        for (const item of carriedItems) {
          const asset = getAssetById(item.original.assetId);
          if (!asset) continue;
          entries.push({
            uid: item.original.uid,
            asset,
            relX: item.relX,
            relY: item.relY,
            rotation: item.rotation,
          });
        }
        const valid = this.state.canDropCarriedAt(hit.x, hit.y);
        this.viewport.setCarriedGroupPreview(hit, entries, valid);
        this.viewport.setCursorMode('grabbing');
        return;
      }

      const obj = findObjectAt(this.state.getMap(), hit.x, hit.y);
      if (obj) {
        this.viewport.setCursorSquare(null);
        this.viewport.setHoveredObject(obj.uid, 'select');
        this.viewport.setCursorMode('grab');
        return;
      }

      this.viewport.setHoveredObject(null);
      this.viewport.setCursorSquare(hit, { width: 1, height: 1 }, true);
      this.viewport.setCursorMode('pan');
      return;
    }

    this.viewport.setHoveredObject(null);

    if (tool === 'place') {
      if (!this.state.selectedPropId) {
        this.viewport.setCursorSquare(hit, { width: 1, height: 1 }, true);
        return;
      }
      const prop = getAssetById(this.state.selectedPropId) ?? null;
      const valid = this.state.canPlaceSelectedAt(hit.x, hit.y);
      this.viewport.setPlacementGhost(hit, prop, this.state.placementRotation, valid, 'place');
      return;
    }

    if (tool === 'paint') {
      if (this.state.paintMode === 'rect') {
        const rect = this.state.getActiveRectSelection();
        if (rect) {
          this.viewport.setCursorSquare(
            { x: rect.x, y: rect.y },
            { width: rect.width, height: rect.height },
            true
          );
        } else {
          this.viewport.setCursorSquare(hit, { width: 1, height: 1 }, true);
        }
        return;
      }

      if (this.state.paintMode === 'fill') {
        this.viewport.setCursorSquare(hit, { width: 1, height: 1 }, true);
        return;
      }

      if (triMode && this.state.brushSize === 1) {
        this.viewport.setCursorTriangle(hit, hit.corner, true);
      } else {
        const radius = Math.floor(this.state.brushSize / 2);
        this.viewport.setCursorSquare(
          { x: hit.x - radius, y: hit.y - radius },
          { width: this.state.brushSize, height: this.state.brushSize },
          true
        );
      }
      return;
    }

    if (tool === 'elevate') {
      const valid = isTileInsideMapShape(this.state.getMap(), hit.x, hit.y);
      const size =
        this.state.elevationMode === 'raise' || this.state.elevationMode === 'lower'
          ? this.state.brushSize
          : 1;
      const offset = Math.floor(size / 2);
      this.viewport.setCursorSquare(
        { x: hit.x - offset, y: hit.y - offset },
        { width: size, height: size },
        valid
      );
      return;
    }

    if (tool === 'erase') {
      const obj = findObjectAt(this.state.getMap(), hit.x, hit.y);
      if (obj) {
        this.viewport.setCursorSquare(null);
        this.viewport.setHoveredObject(obj.uid, 'danger');
        return;
      }
      const canErase = this.state.canEraseAt(hit.x, hit.y);
      this.viewport.setCursorSquare(hit, { width: 1, height: 1 }, !canErase);
      return;
    }

    if (tool === 'eyedropper') {
      const obj = findObjectAt(this.state.getMap(), hit.x, hit.y);
      if (obj) {
        this.viewport.setCursorSquare(null);
        this.viewport.setHoveredObject(obj.uid, 'select');
        return;
      }
    }

    if (triMode) {
      this.viewport.setCursorTriangle(hit, hit.corner, true);
    } else {
      this.viewport.setCursorSquare(hit, { width: 1, height: 1 }, true);
    }
  }

  private syncHistoryButtons(): void {
    this.undoBtn.disabled = !this.state.canUndo();
    this.redoBtn.disabled = !this.state.canRedo();
  }

  private syncMapBadge(): void {
    const map = this.state.getMap();
    this.mapNameEl.textContent = map.name;
    const shapeGlyph = map.shape === 'hex' ? '⬡ ' : '';
    this.mapMetaEl.textContent = `${shapeGlyph}${map.width}×${map.height} · ${map.objects.length} obj.`;
  }

  private updateHoverReadout(hit: TileCornerHit | null): void {
    if (!hit) {
      this.coordXyEl.textContent = 'Tile —';
      this.coordDetailEl.textContent = 'Fuera de los límites del mapa';
      return;
    }

    const map = this.state.getMap();
    if (!isTileInsideMapShape(map, hit.x, hit.y)) {
      this.coordXyEl.textContent = `(${hit.x}, ${hit.y})`;
      this.coordDetailEl.textContent = 'Fuera del hexágono del valle';
      return;
    }

    const cornerLabel = this.viewport.isTriangleMode() ? ` ${CORNER_BADGES[hit.corner]}` : '';
    const elev = getElevationAt(map, hit.x, hit.y);
    const ramp = getRampAt(map, hit.x, hit.y);
    const elevBadge =
      ramp !== null
        ? ` · Nv ${elev} ⟋${ramp.upDir.toUpperCase()}`
        : elev !== 0
          ? ` · Nv ${elev > 0 ? `+${elev}` : elev}`
          : '';
    this.coordXyEl.textContent = `(${hit.x}, ${hit.y})${cornerLabel}${elevBadge}`;

    const terrainId = getTerrainAt(map, hit.x, hit.y);
    const terrainName = terrainId ? (getAssetById(terrainId)?.name ?? terrainId) : 'Sin terreno';
    const diagonal = getDiagonalTileAt(map, hit.x, hit.y);
    const terrainLabel = diagonal
      ? `${terrainName} / ${getAssetById(diagonal.terrainId)?.name ?? diagonal.terrainId}`
      : terrainName;

    const obj = findObjectAt(map, hit.x, hit.y);
    if (obj) {
      const objName = getAssetById(obj.assetId)?.name ?? obj.assetId;
      this.coordDetailEl.textContent = `${terrainLabel} · ${objName}`;
    } else {
      this.coordDetailEl.textContent = terrainLabel;
    }
  }

  private updateCameraReadout(snapshot: CameraSnapshot): void {
    this.cameraStatEl.textContent = `Iso ${snapshot.yawDeg}° · Zoom ${snapshot.zoomPercent}%`;
  }

  private syncGridButton(visible: boolean): void {
    this.gridBtn.classList.toggle('is-active', visible);
    this.gridBtn.setAttribute('aria-pressed', String(visible));
  }

  private syncTriangleButton(enabled: boolean): void {
    this.triangleBtn.classList.toggle('is-active', enabled);
    this.triangleBtn.setAttribute('aria-pressed', String(enabled));
  }

  private syncPaintPopoverUI(): void {
    this.paintPopoverEl.classList.toggle('hidden', !this.paintPopoverOpen);
    this.paintToolCaretEl.textContent = this.paintPopoverOpen ? '▴' : '▾';
    this.paintToolBtn.setAttribute('aria-expanded', String(this.paintPopoverOpen));
  }

  private readonly handleOutsidePointerDown = (event: PointerEvent): void => {
    if (!this.paintPopoverOpen) return;
    if (event.target instanceof Node && this.paintDropdownEl.contains(event.target)) {
      return;
    }
    this.paintPopoverOpen = false;
    this.syncPaintPopoverUI();
  };

  private readonly handleEditorKeyUp = (event: KeyboardEvent): void => {
    if (event.key !== 'Shift') return;
    if (this.state.activeTool !== 'move') return;
    if (!this.state.hasStagedSelection() || this.state.isCarryingObject()) return;

    if (this.state.liftSelectedGroup()) {
      this.viewport.refreshObjects(this.state.getMap());
      this.syncSelectionHighlights();
      this.syncToolUI();
      this.syncCursorPreview(this.viewport.getLastHoveredHit());
    }
  };

  private readonly handleEditorHotkeys = (event: KeyboardEvent): void => {
    if (event.target instanceof HTMLElement) {
      const tag = event.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    }

    const mod = event.ctrlKey || event.metaKey;
    if (mod && event.code === 'KeyS') {
      event.preventDefault();
      void this.saveCurrentMap();
      return;
    }
    if (mod && event.code === 'KeyZ') {
      event.preventDefault();
      if (event.shiftKey) {
        this.performRedo();
      } else {
        this.performUndo();
      }
      return;
    }
    if (mod && event.code === 'KeyY') {
      event.preventDefault();
      this.performRedo();
      return;
    }
    if (mod) return;

    if (event.code === 'Escape') {
      event.preventDefault();
      if (this.confirmModal.isOpened()) {
        this.confirmModal.close();
        return;
      }
      if (this.mapsModal.isOpened()) {
        this.mapsModal.close();
        return;
      }
      if (this.newMapModal.isOpened()) {
        this.newMapModal.close();
        return;
      }
      this.handleCancelAction();
      return;
    }

    if (this.confirmModal.isOpened() || this.mapsModal.isOpened() || this.newMapModal.isOpened()) {
      return;
    }

    if (event.code === 'KeyR') {
      event.preventDefault();
      this.state.rotatePlacement(event.shiftKey ? -1 : 1);
      this.syncToolUI();
    } else if (event.key === '1') {
      this.selectToolFromToolbar('move');
    } else if (event.key === '2') {
      this.selectToolFromToolbar('paint');
    } else if (event.key === '3') {
      this.selectToolFromToolbar('place');
    } else if (event.key === '4') {
      this.selectToolFromToolbar('erase');
    } else if (event.key === '5') {
      this.selectToolFromToolbar('eyedropper');
    }
  };

  private requireElement<T extends HTMLElement>(selector: string): T {
    const el = this.root.querySelector<T>(selector);
    if (!el) {
      throw new Error(`Elemento requerido no encontrado en DevEditorView: ${selector}`);
    }
    return el;
  }
}
