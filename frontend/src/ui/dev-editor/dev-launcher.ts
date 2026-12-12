import { createStarterValleyMap, type MapDocument } from '../../core/map-editor';
import { ConfirmModal } from './confirm-modal';
import { DevMapRepository, type SavedMapDiskSummary } from './dev-map-repository';
import { downloadMapJsonFile } from './maps-modal';
import { NewMapModal } from './new-map-modal';

export interface DevLauncherOptions {
  root: HTMLElement;
  onSelectMap: (map: MapDocument, options?: { isNew?: boolean }) => void;
  onOpenCharacters?: () => void;
  onOpenQuiz?: () => void;
  onOpenWorld?: () => void;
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
 * Pantalla previa al Editor 3D (Modo Desarrollador):
 * lista los mapas `.json` guardados en `Kymos-Frontend/public/maps/`,
 * permite crear nuevos mapas, importar `.json` o abrir la parcela demo.
 */
export class DevLauncherView {
  private readonly root: HTMLElement;
  private readonly repo: DevMapRepository;
  private readonly onSelectMap: (map: MapDocument, options?: { isNew?: boolean }) => void;
  private readonly onOpenCharacters?: () => void;
  private readonly onOpenQuiz?: () => void;
  private readonly onOpenWorld?: () => void;
  private readonly onExit: () => void;

  private newMapModal: NewMapModal | null = null;
  private confirmModal: ConfirmModal | null = null;

  private maps: SavedMapDiskSummary[] = [];
  private isLoading = true;
  private searchQuery = '';
  private renamingId: string | null = null;
  private errorMessage: string | null = null;
  private disposed = false;

  constructor(options: DevLauncherOptions) {
    this.root = options.root;
    this.repo = new DevMapRepository();
    this.onSelectMap = options.onSelectMap;
    this.onOpenCharacters = options.onOpenCharacters;
    this.onOpenQuiz = options.onOpenQuiz;
    this.onOpenWorld = options.onOpenWorld;
    this.onExit = options.onExit;

    this.render();
    window.addEventListener('keydown', this.handleKeyDown);
    void this.reloadMaps();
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

  private async reloadMaps(): Promise<void> {
    this.isLoading = true;
    const loaded = await this.repo.listMaps();
    if (this.disposed) return;
    this.maps = loaded;
    this.isLoading = false;
    this.render();
  }

  private render(): void {
    this.confirmModal?.dispose();
    this.newMapModal?.dispose();

    const lastId = this.repo.getLastActiveMapId();
    const query = this.searchQuery.trim().toLowerCase();
    const filtered = query
      ? this.maps.filter(
          (m) =>
            m.name.toLowerCase().includes(query) ||
            (m.filename?.toLowerCase().includes(query) ?? false)
        )
      : this.maps;

    const listHtml = this.isLoading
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

    this.root.innerHTML = `
      <div class="dev-launcher-screen">
        <div class="dev-modal-host" data-launcher-new-host></div>
        <div class="dev-modal-host" data-launcher-confirm-host></div>

        <section class="dev-launcher-card" aria-label="Selector de mapas del Modo Desarrollador">
          <header class="dev-launcher-header">
            <div class="dev-launcher-heading">
              <span class="dev-launcher-badge">🛠 Modo Desarrollador</span>
              <h1>Selecciona un mapa para editar</h1>
              <p>Tus mapas se guardan directamente como archivos <code>.json</code> dentro de <code>public/maps/</code>.</p>
            </div>
            <button
              type="button"
              class="dev-hud-btn dev-hud-btn-back"
              data-launcher-exit
              title="Volver al menú principal de Kymos"
            >
              <span aria-hidden="true">←</span>
              <span>Menú</span>
            </button>
          </header>

          <div class="dev-launcher-actions">
            <button type="button" class="dev-hud-btn dev-btn-primary" data-launcher-new>
              <span aria-hidden="true">+</span>
              <span>Nuevo Mapa</span>
            </button>
            <input
              type="file"
              accept=".json,application/json"
              class="hidden"
              data-launcher-file-input
            />
            <button type="button" class="dev-hud-btn" data-launcher-import>
              <span aria-hidden="true">↑</span>
              <span>Importar .json</span>
            </button>
            <button type="button" class="dev-hud-btn dev-btn-accent" data-launcher-demo>
              <span aria-hidden="true">🌿</span>
              <span>Abrir Demo 80×80</span>
            </button>
            <button
              type="button"
              class="dev-hud-btn dev-btn-accent"
              data-launcher-characters
              title="Inspeccionar y editar personajes y sus 8 stats base (catalog-data.json)"
            >
              <span aria-hidden="true">🐾</span>
              <span>Personajes y Stats</span>
            </button>
            <button
              type="button"
              class="dev-hud-btn dev-btn-accent"
              data-launcher-quiz
              title="Editar preguntas, opciones, pesos y ver todos los resultados posibles del Test del Viajero"
            >
              <span aria-hidden="true">📜</span>
              <span>Test del Viajero</span>
            </button>
            <button
              type="button"
              class="dev-hud-btn dev-btn-accent"
              data-launcher-world
              title="Explorar el Mapa Mundi, editar nombres de continentes/regiones/pueblos, estados de lanzamiento y planos Watabou"
            >
              <span aria-hidden="true">🌍</span>
              <span>Mundo y Regiones</span>
            </button>
          </div>

          <div class="dev-launcher-search-row">
            <div class="dev-maps-title-group">
              <span class="dev-launcher-section-title">Mapas en public/maps/</span>
              <span class="dev-library-count">${this.maps.length}</span>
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

          <p class="dev-modal-error dev-launcher-error ${this.errorMessage ? '' : 'hidden'}" role="alert">
            ${this.errorMessage ? this.escapeHtml(this.errorMessage) : ''}
          </p>

          <div class="dev-maps-list dev-launcher-list">
            ${listHtml}
          </div>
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

    this.root
      .querySelector<HTMLButtonElement>('[data-launcher-new]')
      ?.addEventListener('click', () => this.newMapModal?.open());

    this.root
      .querySelector<HTMLButtonElement>('[data-launcher-demo]')
      ?.addEventListener('click', () => {
        this.onSelectMap(createStarterValleyMap(), { isNew: true });
      });

    this.root
      .querySelector<HTMLButtonElement>('[data-launcher-characters]')
      ?.addEventListener('click', () => {
        this.onOpenCharacters?.();
      });

    this.root
      .querySelector<HTMLButtonElement>('[data-launcher-quiz]')
      ?.addEventListener('click', () => {
        this.onOpenQuiz?.();
      });

    this.root
      .querySelector<HTMLButtonElement>('[data-launcher-world]')
      ?.addEventListener('click', () => {
        this.onOpenWorld?.();
      });

    const fileInput = this.root.querySelector<HTMLInputElement>('[data-launcher-file-input]');
    this.root
      .querySelector<HTMLButtonElement>('[data-launcher-import]')
      ?.addEventListener('click', () => fileInput?.click());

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
