import { APP_VERSION } from '../../config/app-version';
import { getCharacterCatalog, getTravelerQuizConfig } from '../../core/characters';
import { getGameplayConfig } from '../../core/gameplay';
import { createStarterValleyMap, type MapDocument } from '../../core/map-editor';
import { loadEditableWorld } from '../../world-editable/repository';
import { ConfirmModal } from './confirm-modal';
import { DevCharactersRepository } from './dev-characters-repository';
import {
  TOTAL_SPECIES_MATRIX_SLOTS,
  buildDevHubModuleCards,
  type DevHubMetrics,
  type DevHubModuleCard,
  type DevHubTab,
} from './dev-hub-model';
import { DevInteractionsRepository } from './dev-interactions-repository';
import { DevMapRepository, type SavedMapDiskSummary } from './dev-map-repository';
import { DevQuizRepository } from './dev-quiz-repository';
import { downloadMapJsonFile } from './maps-modal';
import { NewMapModal } from './new-map-modal';

export interface DevLauncherOptions {
  root: HTMLElement;
  initialTab?: DevHubTab;
  onTabChange?: (tab: DevHubTab) => void;
  onSelectMap: (map: MapDocument, options?: { isNew?: boolean }) => void;
  onOpenCharacters?: () => void;
  onOpenQuiz?: () => void;
  onOpenWorld?: () => void;
  onOpenInteractions?: () => void;
  onExit: () => void;
}

function formatSavedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Centro de Desarrollador (exclusivo de `import.meta.env.DEV`):
 * panel unificado con vista principal por módulos (Escenarios 3D, Atlas del Mundo,
 * Personajes y Stats, Test del Viajero) y subvista dedicada para gestionar mapas `.json`
 * en `frontend/public/maps/`.
 */
export class DevLauncherView {
  private readonly root: HTMLElement;
  private readonly repo: DevMapRepository;
  private readonly charactersRepo: DevCharactersRepository;
  private readonly quizRepo: DevQuizRepository;
  private readonly interactionsRepo: DevInteractionsRepository;
  private readonly onTabChange?: (tab: DevHubTab) => void;
  private readonly onSelectMap: (map: MapDocument, options?: { isNew?: boolean }) => void;
  private readonly onOpenCharacters?: () => void;
  private readonly onOpenQuiz?: () => void;
  private readonly onOpenWorld?: () => void;
  private readonly onOpenInteractions?: () => void;
  private readonly onExit: () => void;

  private newMapModal: NewMapModal | null = null;
  private confirmModal: ConfirmModal | null = null;

  private activeTab: DevHubTab;
  private maps: SavedMapDiskSummary[] = [];
  private isLoadingMaps = true;
  private playableSpeciesCount: number;
  private quizQuestionCount: number;
  private quizProfileCount: number;
  private worldContinentCount: number | null = null;
  private worldRegionCount: number | null = null;
  private interactiveObjectsCount: number;
  private gameplayItemsCount: number;

  private searchQuery = '';
  private renamingId: string | null = null;
  private errorMessage: string | null = null;
  private disposed = false;

  constructor(options: DevLauncherOptions) {
    this.root = options.root;
    this.repo = new DevMapRepository();
    this.charactersRepo = new DevCharactersRepository();
    this.quizRepo = new DevQuizRepository();
    this.interactionsRepo = new DevInteractionsRepository();
    this.activeTab = options.initialTab ?? 'overview';
    this.onTabChange = options.onTabChange;
    this.onSelectMap = options.onSelectMap;
    this.onOpenCharacters = options.onOpenCharacters;
    this.onOpenQuiz = options.onOpenQuiz;
    this.onOpenWorld = options.onOpenWorld;
    this.onOpenInteractions = options.onOpenInteractions;
    this.onExit = options.onExit;

    const initialCatalog = getCharacterCatalog();
    this.playableSpeciesCount = initialCatalog.filter((entry) => entry.playable).length;

    const initialQuiz = getTravelerQuizConfig();
    this.quizQuestionCount = initialQuiz.questions.length;
    this.quizProfileCount = Object.keys(initialQuiz.profiles).length;

    const initialGameplay = getGameplayConfig();
    this.interactiveObjectsCount = Object.values(initialGameplay.objects).filter(
      (o) => o.mode !== 'none'
    ).length;
    this.gameplayItemsCount = initialGameplay.items.length;

    this.render();
    window.addEventListener('keydown', this.handleKeyDown);
    void this.loadAllSummaries();
  }

  public dispose(): void {
    this.disposed = true;
    window.removeEventListener('keydown', this.handleKeyDown);
    this.confirmModal?.dispose();
    this.newMapModal?.dispose();
    this.confirmModal = null;
    this.newMapModal = null;
    this.root.innerHTML = '';
  }

  private setActiveTab(tab: DevHubTab): void {
    if (this.activeTab === tab) return;
    this.activeTab = tab;
    this.renamingId = null;
    this.errorMessage = null;
    this.onTabChange?.(tab);
    this.render();
  }

  private async loadAllSummaries(): Promise<void> {
    await Promise.all([
      this.reloadMaps(),
      this.refreshCharactersMetric(),
      this.refreshQuizMetric(),
      this.refreshWorldMetric(),
      this.refreshInteractionsMetric(),
    ]);
  }

  private async reloadMaps(): Promise<void> {
    this.isLoadingMaps = true;
    const loaded = await this.repo.listMaps();
    if (this.disposed) return;
    this.maps = loaded;
    this.isLoadingMaps = false;
    this.render();
  }

  private async refreshCharactersMetric(): Promise<void> {
    try {
      const catalog = await this.charactersRepo.loadCatalog();
      if (this.disposed) return;
      const nextCount = catalog.filter((entry) => entry.playable).length;
      if (nextCount !== this.playableSpeciesCount) {
        this.playableSpeciesCount = nextCount;
        this.render();
      }
    } catch {
      // Mantiene el valor en memoria
    }
  }

  private async refreshQuizMetric(): Promise<void> {
    try {
      const quiz = await this.quizRepo.loadConfig();
      if (this.disposed) return;
      const nextQuestions = quiz.questions.length;
      const nextProfiles = Object.keys(quiz.profiles).length;
      if (nextQuestions !== this.quizQuestionCount || nextProfiles !== this.quizProfileCount) {
        this.quizQuestionCount = nextQuestions;
        this.quizProfileCount = nextProfiles;
        this.render();
      }
    } catch {
      // Mantiene el valor en memoria
    }
  }

  private async refreshWorldMetric(): Promise<void> {
    try {
      const loaded = await loadEditableWorld();
      if (this.disposed) return;
      const continents = Array.isArray(loaded.doc.continents) ? loaded.doc.continents.length : null;
      const regions = Array.isArray(loaded.doc.regions) ? loaded.doc.regions.length : null;
      if (continents !== this.worldContinentCount || regions !== this.worldRegionCount) {
        this.worldContinentCount = continents;
        this.worldRegionCount = regions;
        this.render();
      }
    } catch {
      // Sin métricas remotas del mundo: mantiene el badge genérico
    }
  }

  private async refreshInteractionsMetric(): Promise<void> {
    try {
      const cfg = await this.interactionsRepo.loadConfig();
      if (this.disposed) return;
      const objCount = Object.values(cfg.objects).filter((o) => o.mode !== 'none').length;
      const itemCount = cfg.items.length;
      if (objCount !== this.interactiveObjectsCount || itemCount !== this.gameplayItemsCount) {
        this.interactiveObjectsCount = objCount;
        this.gameplayItemsCount = itemCount;
        this.render();
      }
    } catch {
      // Mantiene el valor en memoria
    }
  }

  private resolvePrimaryMapSummary(): SavedMapDiskSummary | null {
    if (this.maps.length === 0) return null;
    const lastId = this.repo.getLastActiveMapId();
    return this.maps.find((m) => m.id === lastId) ?? this.maps[0] ?? null;
  }

  private buildMetrics(): DevHubMetrics {
    const primaryMap = this.resolvePrimaryMapSummary();
    return {
      mapCount: this.maps.length,
      mapsLoaded: !this.isLoadingMaps,
      lastMapId: primaryMap?.id ?? null,
      lastMapName: primaryMap?.name ?? null,
      playableSpeciesCount: this.playableSpeciesCount,
      totalSpeciesMatrixCount: TOTAL_SPECIES_MATRIX_SLOTS,
      quizQuestionCount: this.quizQuestionCount,
      quizProfileCount: this.quizProfileCount,
      worldContinentCount: this.worldContinentCount,
      worldRegionCount: this.worldRegionCount,
      interactiveObjectsCount: this.interactiveObjectsCount,
      gameplayItemsCount: this.gameplayItemsCount,
    };
  }

  private render(): void {
    this.confirmModal?.dispose();
    this.newMapModal?.dispose();

    const bodyHtml =
      this.activeTab === 'overview' ? this.renderOverviewTab() : this.renderMapsTab();

    this.root.innerHTML = `
      <div class="dev-launcher-screen">
        <div class="dev-modal-host" data-launcher-new-host></div>
        <div class="dev-modal-host" data-launcher-confirm-host></div>

        <input
          type="file"
          accept=".json,application/json"
          class="hidden"
          data-launcher-file-input
        />

        <section class="dev-launcher-card dev-hub-card" aria-label="Centro de Desarrollador de Kimawen">
          <header class="dev-launcher-header dev-hub-header">
            <div class="dev-launcher-heading">
              <div class="dev-hub-badges">
                <span class="dev-launcher-badge">🛠 Modo Desarrollador · Solo local</span>
                <span class="dev-hub-version-pill">v${this.escapeHtml(APP_VERSION)}</span>
              </div>
              <h1>Centro de Desarrollador</h1>
              <p>Herramientas internas de creación, balance y pruebas de Kimawen.</p>
            </div>
            <button
              type="button"
              class="dev-hud-btn dev-hud-btn-back"
              data-launcher-exit
              title="Volver al menú principal de Kimawen (Esc)"
            >
              <span aria-hidden="true">←</span>
              <span>Menú principal</span>
            </button>
          </header>

          <nav class="dev-hub-tabs" role="tablist" aria-label="Secciones del Centro de Desarrollador">
            <button
              type="button"
              role="tab"
              class="dev-hub-tab ${this.activeTab === 'overview' ? 'is-active' : ''}"
              aria-selected="${this.activeTab === 'overview' ? 'true' : 'false'}"
              data-hub-tab="overview"
            >
              <span aria-hidden="true">🧭</span>
              <span>Herramientas</span>
              <span class="dev-hub-tab-count">5</span>
            </button>
            <button
              type="button"
              role="tab"
              class="dev-hub-tab ${this.activeTab === 'maps' ? 'is-active' : ''}"
              aria-selected="${this.activeTab === 'maps' ? 'true' : 'false'}"
              data-hub-tab="maps"
            >
              <span aria-hidden="true">🗺</span>
              <span>Escenarios 3D</span>
              <span class="dev-hub-tab-count">${this.isLoadingMaps ? '…' : this.maps.length}</span>
            </button>
          </nav>

          <p class="dev-modal-error dev-launcher-error ${this.errorMessage ? '' : 'hidden'}" role="alert">
            ${this.errorMessage ? this.escapeHtml(this.errorMessage) : ''}
          </p>

          ${bodyHtml}
        </section>
      </div>
    `;

    const newHost = this.root.querySelector<HTMLElement>('[data-launcher-new-host]')!;
    const confirmHost = this.root.querySelector<HTMLElement>('[data-launcher-confirm-host]')!;

    this.confirmModal = new ConfirmModal({ host: confirmHost });
    this.newMapModal = new NewMapModal({
      host: newHost,
      onCreateMap: (created) => {
        void this.handleCreateNewMap(created);
      },
    });

    this.bindEvents();
  }

  private renderOverviewTab(): string {
    const cards = buildDevHubModuleCards(this.buildMetrics());
    return `
      <div class="dev-hub-body">
        <div class="dev-hub-grid">
          ${cards.map((card) => this.renderModuleCard(card)).join('')}
        </div>

        <footer class="dev-hub-quickbar">
          <div class="dev-hub-quick-actions">
            <span class="dev-hub-quick-label">Escenarios rápidos:</span>
            <button type="button" class="dev-mini-btn dev-btn-primary" data-launcher-new>
              + Nuevo Mapa
            </button>
            <button type="button" class="dev-mini-btn" data-launcher-import>
              ↑ Importar .json
            </button>
            <button type="button" class="dev-mini-btn dev-btn-accent" data-launcher-demo>
              🌿 Demo 80×80
            </button>
          </div>
          <span class="dev-hub-footnote">Excluido automáticamente de compilaciones de Producción</span>
        </footer>
      </div>
    `;
  }

  private renderModuleCard(card: DevHubModuleCard): string {
    const actionsHtml =
      card.id === 'maps'
        ? `
          <div class="dev-hub-card-actions">
            ${
              card.quickActionMapId && card.quickActionLabel
                ? `
                  <button
                    type="button"
                    class="dev-hud-btn dev-btn-primary dev-hub-card-btn"
                    data-map-open="${this.escapeHtml(card.quickActionMapId)}"
                    title="Abrir directamente el último mapa trabajado"
                  >
                    <span aria-hidden="true">▶</span>
                    <span class="dev-hub-truncate">${this.escapeHtml(card.quickActionLabel)}</span>
                  </button>
                `
                : `
                  <button
                    type="button"
                    class="dev-hud-btn dev-btn-primary dev-hub-card-btn"
                    data-launcher-new
                  >
                    <span aria-hidden="true">+</span>
                    <span>Nuevo Mapa</span>
                  </button>
                `
            }
            <button
              type="button"
              class="dev-hud-btn dev-hub-card-btn-secondary"
              data-hub-open-module="maps"
            >
              <span>${this.escapeHtml(card.primaryActionLabel)}</span>
            </button>
          </div>
        `
        : `
          <div class="dev-hub-card-actions">
            <button
              type="button"
              class="dev-hud-btn dev-btn-accent dev-hub-card-btn"
              data-hub-open-module="${card.id}"
            >
              <span>${this.escapeHtml(card.primaryActionLabel)}</span>
              <span aria-hidden="true">→</span>
            </button>
          </div>
        `;

    return `
      <article class="dev-hub-module-card is-${card.accentTone}">
        <div class="dev-hub-module-top">
          <div class="dev-hub-module-identity">
            <span class="dev-hub-module-icon" aria-hidden="true">${card.icon}</span>
            <div class="dev-hub-module-titles">
              <h2>${this.escapeHtml(card.title)}</h2>
              <code>${this.escapeHtml(card.sourceLabel)}</code>
            </div>
          </div>
          <span class="dev-hub-metric-pill">${this.escapeHtml(card.metricBadge)}</span>
        </div>

        <p class="dev-hub-module-desc">${this.escapeHtml(card.description)}</p>

        ${actionsHtml}
      </article>
    `;
  }

  private renderMapsTab(): string {
    const lastId = this.repo.getLastActiveMapId();
    const query = this.searchQuery.trim().toLowerCase();
    const filtered = query
      ? this.maps.filter(
          (m) =>
            m.name.toLowerCase().includes(query) ||
            (m.filename?.toLowerCase().includes(query) ?? false)
        )
      : this.maps;

    const listHtml = this.isLoadingMaps
      ? `<div class="dev-maps-empty">Cargando mapas desde <code>public/maps/</code>...</div>`
      : filtered.length === 0
        ? `<div class="dev-maps-empty">
             ${
               this.maps.length === 0
                 ? 'Todavía no hay mapas guardados en <code>public/maps/</code>.<br/>Crea un <strong>+ Nuevo Mapa</strong>, importa un archivo <code>.json</code> o abre la <strong>Demo 80×80</strong> para empezar.'
                 : `No se encontraron mapas con "${this.escapeHtml(this.searchQuery)}".`
             }
           </div>`
        : filtered.map((summary) => this.renderRow(summary, summary.id === lastId)).join('');

    return `
      <div class="dev-hub-maps-panel">
        <div class="dev-launcher-actions dev-hub-maps-toolbar">
          <div class="dev-hub-maps-toolbar-left">
            <button type="button" class="dev-hud-btn dev-btn-primary" data-launcher-new>
              <span aria-hidden="true">+</span>
              <span>Nuevo Mapa</span>
            </button>
            <button type="button" class="dev-hud-btn" data-launcher-import>
              <span aria-hidden="true">↑</span>
              <span>Importar .json</span>
            </button>
            <button type="button" class="dev-hud-btn dev-btn-accent" data-launcher-demo>
              <span aria-hidden="true">🌿</span>
              <span>Abrir Demo 80×80</span>
            </button>
          </div>
          <input
            type="search"
            class="dev-library-search dev-launcher-search"
            data-launcher-search
            value="${this.escapeHtml(this.searchQuery)}"
            placeholder="Buscar mapa por nombre..."
            aria-label="Buscar mapa guardado"
          />
        </div>

        <div class="dev-launcher-search-row">
          <div class="dev-maps-title-group">
            <span class="dev-launcher-section-title">Mapas en public/maps/</span>
            <span class="dev-library-count">${this.maps.length}</span>
          </div>
          <span class="dev-maps-tip">Los cambios se guardan directo en disco como archivos <code>.json</code>.</span>
        </div>

        <div class="dev-maps-list dev-launcher-list">
          ${listHtml}
        </div>
      </div>
    `;
  }

  private renderRow(summary: SavedMapDiskSummary, isLastActive: boolean): string {
    const isRenaming = this.renamingId === summary.id;
    const titleBlock = isRenaming
      ? `
        <form class="dev-map-rename-form" data-rename-form="${this.escapeHtml(summary.id)}">
          <input
            type="text"
            class="dev-map-rename-input"
            data-rename-input
            value="${this.escapeHtml(summary.name)}"
            maxlength="48"
            required
          />
          <button type="submit" class="dev-mini-btn dev-btn-primary" title="Confirmar nombre">✓</button>
          <button type="button" class="dev-mini-btn" data-rename-cancel title="Cancelar">✕</button>
        </form>
      `
      : `
        <div class="dev-map-row-title">
          <span class="dev-map-row-name">${this.escapeHtml(summary.name)}</span>
          ${isLastActive ? '<span class="dev-map-active-tag">Último</span>' : ''}
        </div>
      `;

    const filePart = summary.filename ? ` · ${this.escapeHtml(summary.filename)}` : '';

    return `
      <div class="dev-map-row ${isLastActive ? 'is-active' : ''}">
        <div class="dev-map-row-info">
          ${titleBlock}
          <span class="dev-map-row-meta">
            ${summary.width}×${summary.height} · ${summary.objectCount} obj.${filePart} · ${formatSavedDate(summary.updatedAt)}
          </span>
        </div>

        <div class="dev-map-row-actions">
          <button type="button" class="dev-mini-btn dev-btn-primary" data-map-open="${this.escapeHtml(summary.id)}" title="Abrir este mapa en el editor">
            Editar
          </button>
          <button type="button" class="dev-mini-btn" data-map-rename="${this.escapeHtml(summary.id)}" title="Renombrar mapa y su archivo .json">✎</button>
          <button type="button" class="dev-mini-btn" data-map-duplicate="${this.escapeHtml(summary.id)}" title="Duplicar como copia independiente">⧉</button>
          <button type="button" class="dev-mini-btn" data-map-export="${this.escapeHtml(summary.id)}" title="Descargar copia .json">↓</button>
          <button type="button" class="dev-mini-btn dev-mini-btn-danger" data-map-delete="${this.escapeHtml(summary.id)}" title="Eliminar archivo .json de public/maps/">🗑</button>
        </div>
      </div>
    `;
  }

  private bindEvents(): void {
    this.root
      .querySelector<HTMLButtonElement>('[data-launcher-exit]')
      ?.addEventListener('click', () => this.onExit());

    this.root.querySelectorAll<HTMLButtonElement>('[data-hub-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.hubTab as DevHubTab | undefined;
        if (nextTab === 'overview' || nextTab === 'maps') {
          this.setActiveTab(nextTab);
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-hub-open-module]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const moduleId = btn.dataset.hubOpenModule;
        if (moduleId === 'maps') {
          this.setActiveTab('maps');
        } else if (moduleId === 'world') {
          this.onOpenWorld?.();
        } else if (moduleId === 'characters') {
          this.onOpenCharacters?.();
        } else if (moduleId === 'quiz') {
          this.onOpenQuiz?.();
        } else if (moduleId === 'interactions') {
          this.onOpenInteractions?.();
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-launcher-new]').forEach((btn) => {
      btn.addEventListener('click', () => this.newMapModal?.open());
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-launcher-demo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.onSelectMap(createStarterValleyMap(), { isNew: true });
      });
    });

    const fileInput = this.root.querySelector<HTMLInputElement>('[data-launcher-file-input]');
    this.root.querySelectorAll<HTMLButtonElement>('[data-launcher-import]').forEach((btn) => {
      btn.addEventListener('click', () => fileInput?.click());
    });

    fileInput?.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      void this.handleImportFile(file);
    });

    const searchInput = this.root.querySelector<HTMLInputElement>('[data-launcher-search]');
    searchInput?.addEventListener('input', () => {
      this.searchQuery = searchInput.value;
      const pos = searchInput.selectionStart ?? searchInput.value.length;
      this.render();
      const refreshed = this.root.querySelector<HTMLInputElement>('[data-launcher-search]');
      refreshed?.focus();
      refreshed?.setSelectionRange(pos, pos);
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-map-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mapOpen;
        if (!id) return;
        void this.handleOpenMap(id);
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-map-rename]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mapRename;
        if (!id) return;
        this.renamingId = id;
        this.errorMessage = null;
        this.render();
        const input = this.root.querySelector<HTMLInputElement>('[data-rename-input]');
        input?.focus();
        input?.select();
      });
    });

    const renameForm = this.root.querySelector<HTMLFormElement>('[data-rename-form]');
    if (renameForm) {
      renameForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const id = renameForm.dataset.renameForm;
        const input = renameForm.querySelector<HTMLInputElement>('[data-rename-input]');
        const nextName = input?.value.trim() ?? '';
        if (!id || !nextName) return;
        void this.handleRenameMap(id, nextName);
      });

      renameForm
        .querySelector<HTMLButtonElement>('[data-rename-cancel]')
        ?.addEventListener('click', () => {
          this.renamingId = null;
          this.render();
        });
    }

    this.root.querySelectorAll<HTMLButtonElement>('[data-map-duplicate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mapDuplicate;
        if (!id) return;
        void this.handleDuplicateMap(id);
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-map-export]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mapExport;
        if (!id) return;
        void this.handleExportMap(id);
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-map-delete]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mapDelete;
        if (!id) return;
        const summary = this.maps.find((m) => m.id === id);
        if (!summary) return;
        this.confirmModal?.open({
          title: '¿Eliminar mapa del proyecto?',
          message: `Se eliminará "${summary.name}" (${summary.filename ?? summary.id}) de public/maps/. Esta acción no se puede deshacer.`,
          confirmLabel: 'Eliminar',
          cancelLabel: 'Cancelar',
          onConfirm: () => {
            void this.handleDeleteMap(id);
          },
        });
      });
    });
  }

  private async handleCreateNewMap(created: MapDocument): Promise<void> {
    const saved = await this.repo.saveMap(created);
    if (this.disposed) return;
    if (!saved.ok) {
      this.errorMessage = saved.error;
      this.render();
      return;
    }
    this.onSelectMap(saved.map, { isNew: false });
  }

  private async handleOpenMap(id: string): Promise<void> {
    const loaded = await this.repo.loadMap(id);
    if (this.disposed) return;
    if (!loaded) {
      this.errorMessage = 'No se pudo cargar ese mapa desde public/maps/.';
      this.render();
      return;
    }
    this.repo.setLastActiveMapId(loaded.id);
    this.onSelectMap(loaded, { isNew: false });
  }

  private async handleRenameMap(id: string, nextName: string): Promise<void> {
    const updated = await this.repo.renameMap(id, nextName);
    if (this.disposed) return;
    this.renamingId = null;
    if (!updated) {
      this.errorMessage = 'No se pudo renombrar el mapa.';
      this.render();
      return;
    }
    this.errorMessage = null;
    await this.reloadMaps();
  }

  private async handleDuplicateMap(id: string): Promise<void> {
    const dup = await this.repo.duplicateMap(id);
    if (this.disposed) return;
    if (!dup) {
      this.errorMessage = 'No se pudo duplicar el mapa.';
      this.render();
      return;
    }
    this.errorMessage = null;
    await this.reloadMaps();
  }

  private async handleExportMap(id: string): Promise<void> {
    const loaded = await this.repo.loadMap(id);
    if (this.disposed) return;
    if (!loaded) {
      this.errorMessage = 'No se pudo leer el mapa para exportarlo.';
      this.render();
      return;
    }
    downloadMapJsonFile(loaded);
  }

  private async handleDeleteMap(id: string): Promise<void> {
    await this.repo.deleteMap(id);
    if (this.disposed) return;
    await this.reloadMaps();
  }

  private async handleImportFile(file: File): Promise<void> {
    try {
      const text = await file.text();
      const result = await this.repo.importMapJson(text);
      if (this.disposed) return;
      if (!result.ok) {
        this.errorMessage = `Error al importar "${file.name}": ${result.error}`;
        this.render();
        return;
      }
      this.onSelectMap(result.map, { isNew: false });
    } catch {
      this.errorMessage = `No se pudo leer el archivo "${file.name}".`;
      this.render();
    }
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.code !== 'Escape') return;
    event.preventDefault();
    if (this.confirmModal?.isOpened()) {
      this.confirmModal.close();
      return;
    }
    if (this.newMapModal?.isOpened()) {
      this.newMapModal.close();
      return;
    }
    if (this.renamingId) {
      this.renamingId = null;
      this.render();
      return;
    }
    if (this.activeTab === 'maps') {
      this.setActiveTab('overview');
      return;
    }
    this.onExit();
  };

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
