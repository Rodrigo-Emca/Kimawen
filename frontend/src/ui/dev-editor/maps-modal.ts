import {
  buildMapExportFilename,
  serializeMapDocument,
  type MapDocument,
} from '../../core/map-editor';
import type { DevMapRepository, SavedMapDiskSummary } from './dev-map-repository';

export interface MapsModalOptions {
  host: HTMLElement;
  repo: DevMapRepository;
  getActiveMap: () => MapDocument;
  onOpenMap: (map: MapDocument) => void;
  onImportMap: (map: MapDocument, filename: string) => void;
  onExportSuccess: (filename: string) => void;
  onRenameActiveMap: (nextName: string) => void;
  onRequestDelete: (summary: SavedMapDiskSummary, onConfirmDelete: () => Promise<void>) => void;
}

export function downloadMapJsonFile(map: MapDocument): string {
  const filename = buildMapExportFilename(map.name);
  const content = serializeMapDocument(map);
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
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
 * Modal gestor de mapas guardados directamente en `Kymos-Frontend/public/maps/`,
 * con buscador por nombre, abrir, renombrar en línea, duplicar, eliminar,
 * exportar e importar archivos `.json` (`kymos-map-v1`).
 */
export class MapsModal {
  private readonly host: HTMLElement;
  private readonly repo: DevMapRepository;
  private readonly getActiveMap: () => MapDocument;
  private readonly onOpenMap: (map: MapDocument) => void;
  private readonly onImportMap: (map: MapDocument, filename: string) => void;
  private readonly onExportSuccess: (filename: string) => void;
  private readonly onRenameActiveMap: (nextName: string) => void;
  private readonly onRequestDelete: (
    summary: SavedMapDiskSummary,
    onConfirmDelete: () => Promise<void>
  ) => void;

  private isOpen = false;
  private isLoading = false;
  private maps: SavedMapDiskSummary[] = [];
  private searchQuery = '';
  private renamingId: string | null = null;
  private errorMessage: string | null = null;

  constructor(options: MapsModalOptions) {
    this.host = options.host;
    this.repo = options.repo;
    this.getActiveMap = options.getActiveMap;
    this.onOpenMap = options.onOpenMap;
    this.onImportMap = options.onImportMap;
    this.onExportSuccess = options.onExportSuccess;
    this.onRenameActiveMap = options.onRenameActiveMap;
    this.onRequestDelete = options.onRequestDelete;
  }

  public isOpened(): boolean {
    return this.isOpen;
  }

  public open(): void {
    this.isOpen = true;
    this.renamingId = null;
    this.errorMessage = null;
    this.isLoading = true;
    this.render();
    void this.reloadList();
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.renamingId = null;
    this.errorMessage = null;
    this.host.innerHTML = '';
  }

  public refresh(): void {
    if (!this.isOpen) return;
    void this.reloadList();
  }

  public dispose(): void {
    this.close();
  }

  private async reloadList(): Promise<void> {
    this.isLoading = true;
    const loaded = await this.repo.listMaps();
    if (!this.isOpen) return;
    this.maps = loaded;
    this.isLoading = false;
    this.render();
  }

  private render(): void {
    const query = this.searchQuery.trim().toLowerCase();
    const filtered = query
      ? this.maps.filter(
          (m) =>
            m.name.toLowerCase().includes(query) ||
            (m.filename?.toLowerCase().includes(query) ?? false)
        )
      : this.maps;
    const activeId = this.getActiveMap().id;

    const listHtml = this.isLoading
      ? `<div class="dev-maps-empty">Leyendo archivos en <code>public/maps/</code>...</div>`
      : filtered.length === 0
        ? `<div class="dev-maps-empty">
             ${
               this.maps.length === 0
                 ? 'Todavía no hay mapas guardados en <code>public/maps/</code>.<br/>Usa <strong>💾 Guardar (Ctrl+S)</strong> para guardar el mapa actual dentro del proyecto o importa un <code>.json</code>.'
                 : `No hay mapas que coincidan con "${this.escapeHtml(this.searchQuery)}".`
             }
           </div>`
        : filtered.map((summary) => this.renderRow(summary, summary.id === activeId)).join('');

    this.host.innerHTML = `
      <div class="dev-modal-backdrop" data-maps-backdrop>
        <div class="dev-modal-card dev-maps-card" role="dialog" aria-modal="true" aria-labelledby="dev-maps-title">
          <div class="dev-modal-header">
            <div class="dev-maps-title-group">
              <h2 id="dev-maps-title">📂 Mapas en public/maps/</h2>
              <span class="dev-library-count">${this.maps.length}</span>
            </div>
            <button type="button" class="dev-icon-btn" data-maps-close aria-label="Cerrar">✕</button>
          </div>

          <div class="dev-maps-toolbar">
            <input
              type="search"
              class="dev-library-search dev-maps-search"
              data-maps-search
              value="${this.escapeHtml(this.searchQuery)}"
              placeholder="Buscar mapa por nombre..."
              aria-label="Buscar mapa guardado"
            />
            <div class="dev-maps-io-actions">
              <input
                type="file"
                accept=".json,application/json"
                class="hidden"
                data-maps-file-input
              />
              <button type="button" class="dev-hud-btn" data-maps-import title="Importar un archivo .json (kymos-map-v1) a public/maps/">
                ↑ Importar .json
              </button>
              <button type="button" class="dev-hud-btn dev-btn-accent" data-maps-export-active title="Descargar el mapa activo como archivo .json">
                ↓ Exportar actual
              </button>
            </div>
          </div>

          <p class="dev-modal-error dev-maps-error ${this.errorMessage ? '' : 'hidden'}" data-maps-error role="alert">
            ${this.errorMessage ? this.escapeHtml(this.errorMessage) : ''}
          </p>

          <div class="dev-maps-list" data-maps-list>
            ${listHtml}
          </div>

          <div class="dev-modal-footer dev-maps-footer">
            <span class="dev-maps-tip">
              Sincronizado en vivo con <code>Kymos-Frontend/public/maps/</code> (listo para Git y Producción).
            </span>
            <button type="button" class="dev-hud-btn" data-maps-close>Cerrar</button>
          </div>
        </div>
      </div>
    `;

    this.bindEvents();
  }

  private renderRow(summary: SavedMapDiskSummary, isActive: boolean): string {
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
          ${isActive ? '<span class="dev-map-active-tag">Activo</span>' : ''}
        </div>
      `;

    const filePart = summary.filename ? ` · ${this.escapeHtml(summary.filename)}` : '';

    return `
      <div class="dev-map-row ${isActive ? 'is-active' : ''}" data-map-row="${this.escapeHtml(summary.id)}">
        <div class="dev-map-row-info">
          ${titleBlock}
          <span class="dev-map-row-meta">
            ${summary.width}×${summary.height} · ${summary.objectCount} obj.${filePart} · ${formatSavedDate(summary.updatedAt)}
          </span>
        </div>

        <div class="dev-map-row-actions">
          ${
            isActive
              ? '<span class="dev-map-open-label">En edición</span>'
              : `<button type="button" class="dev-mini-btn dev-btn-primary" data-map-open="${this.escapeHtml(summary.id)}" title="Abrir este mapa para editarlo">Abrir</button>`
          }
          <button type="button" class="dev-mini-btn" data-map-rename="${this.escapeHtml(summary.id)}" title="Renombrar mapa y su archivo .json">✎</button>
          <button type="button" class="dev-mini-btn" data-map-duplicate="${this.escapeHtml(summary.id)}" title="Duplicar como copia independiente">⧉</button>
          <button type="button" class="dev-mini-btn" data-map-export="${this.escapeHtml(summary.id)}" title="Descargar copia .json">↓</button>
          <button type="button" class="dev-mini-btn dev-mini-btn-danger" data-map-delete="${this.escapeHtml(summary.id)}" title="Eliminar archivo .json de public/maps/">🗑</button>
        </div>
      </div>
    `;
  }

  private bindEvents(): void {
    const backdrop = this.host.querySelector<HTMLElement>('[data-maps-backdrop]');
    backdrop?.addEventListener('click', (event) => {
      if (event.target === backdrop) this.close();
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-maps-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });

    const searchInput = this.host.querySelector<HTMLInputElement>('[data-maps-search]');
    searchInput?.addEventListener('input', () => {
      this.searchQuery = searchInput.value;
      const pos = searchInput.selectionStart ?? searchInput.value.length;
      this.render();
      const refreshed = this.host.querySelector<HTMLInputElement>('[data-maps-search]');
      refreshed?.focus();
      refreshed?.setSelectionRange(pos, pos);
    });

    const fileInput = this.host.querySelector<HTMLInputElement>('[data-maps-file-input]');
    this.host
      .querySelector<HTMLButtonElement>('[data-maps-import]')
      ?.addEventListener('click', () => {
        fileInput?.click();
      });

    fileInput?.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      void this.handleImportFile(file);
    });

    this.host
      .querySelector<HTMLButtonElement>('[data-maps-export-active]')
      ?.addEventListener('click', () => {
        const filename = downloadMapJsonFile(this.getActiveMap());
        this.onExportSuccess(filename);
      });

    this.host.querySelectorAll<HTMLButtonElement>('[data-map-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mapOpen;
        if (!id) return;
        void this.handleOpenMap(id);
      });
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-map-rename]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mapRename;
        if (!id) return;
        this.renamingId = id;
        this.errorMessage = null;
        this.render();
        const input = this.host.querySelector<HTMLInputElement>('[data-rename-input]');
        input?.focus();
        input?.select();
      });
    });

    const renameForm = this.host.querySelector<HTMLFormElement>('[data-rename-form]');
    if (renameForm) {
      renameForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const id = renameForm.dataset.renameForm;
        const input = renameForm.querySelector<HTMLInputElement>('[data-rename-input]');
        const nextName = input?.value.trim() ?? '';
        if (!id || !nextName) return;
        void this.handleRename(id, nextName);
      });

      renameForm
        .querySelector<HTMLButtonElement>('[data-rename-cancel]')
        ?.addEventListener('click', () => {
          this.renamingId = null;
          this.render();
        });
    }

    this.host.querySelectorAll<HTMLButtonElement>('[data-map-duplicate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mapDuplicate;
        if (!id) return;
        void this.handleDuplicate(id);
      });
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-map-export]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mapExport;
        if (!id) return;
        void this.handleExport(id);
      });
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-map-delete]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mapDelete;
        if (!id) return;
        const summary = this.maps.find((m) => m.id === id);
        if (!summary) return;
        this.onRequestDelete(summary, async () => {
          await this.repo.deleteMap(id);
          await this.reloadList();
        });
      });
    });
  }

  private async handleOpenMap(id: string): Promise<void> {
    const loaded = await this.repo.loadMap(id);
    if (!this.isOpen) return;
    if (!loaded) {
      this.errorMessage = 'No se pudo cargar ese mapa desde public/maps/.';
      this.render();
      return;
    }
    this.close();
    this.onOpenMap(loaded);
  }

  private async handleRename(id: string, nextName: string): Promise<void> {
    const updated = await this.repo.renameMap(id, nextName);
    if (!this.isOpen) return;
    this.renamingId = null;
    if (!updated) {
      this.errorMessage = 'No se pudo renombrar el mapa.';
      this.render();
      return;
    }
    this.errorMessage = null;
    if (id === this.getActiveMap().id) {
      this.onRenameActiveMap(updated.name);
    }
    await this.reloadList();
  }

  private async handleDuplicate(id: string): Promise<void> {
    const dup = await this.repo.duplicateMap(id);
    if (!this.isOpen) return;
    if (!dup) {
      this.errorMessage = 'No se pudo duplicar el mapa.';
      this.render();
      return;
    }
    this.errorMessage = null;
    await this.reloadList();
  }

  private async handleExport(id: string): Promise<void> {
    const loaded = await this.repo.loadMap(id);
    if (!this.isOpen) return;
    if (!loaded) {
      this.errorMessage = 'No se pudo leer el mapa para exportarlo.';
      this.render();
      return;
    }
    const filename = downloadMapJsonFile(loaded);
    this.onExportSuccess(filename);
  }

  private async handleImportFile(file: File): Promise<void> {
    try {
      const text = await file.text();
      const result = await this.repo.importMapJson(text);
      if (!this.isOpen) return;
      if (!result.ok) {
        this.errorMessage = `Error al importar "${file.name}": ${result.error}`;
        this.render();
        return;
      }
      this.close();
      this.onImportMap(result.map, file.name);
    } catch {
      this.errorMessage = `No se pudo leer el archivo "${file.name}".`;
      this.render();
    }
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
