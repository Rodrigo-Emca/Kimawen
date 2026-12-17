import {
  BASE_SPECIES_LATIN_INFO,
  CHARACTER_STAT_BUDGET,
  CHARACTER_STAT_LIST,
  MAX_BASE_STAT_VALUE,
  MIN_BASE_STAT_VALUE,
  cloneCharacterSpecies,
  sumCharacterStats,
  validateCharacterSpeciesEntry,
  type BaseSpeciesLatin,
  type CharacterSpeciesDefinition,
  type CharacterStatKey,
  type PlayerCharacterProfile,
} from '../../core/characters';
import {
  CharacterSpritePreview,
  type PreviewAnimMode,
  type PreviewDirection,
} from '../character-creator/sprite-preview';
import {
  DevCharactersRepository,
  downloadCharactersCatalogJson,
} from './dev-characters-repository';
import {
  MATRIX_BASE_SPECIES_ORDER,
  buildSpeciesMatrix,
  createDraftSpeciesEntryFromPair,
  filterDevCharacterCatalog,
  getProposedCommonName,
  getProposedLatinName,
  type DevCatalogKindFilter,
} from './dev-species-matrix';

export interface DevCharactersViewOptions {
  root: HTMLElement;
  initialSelectedId?: string;
  onBackToLauncher: () => void;
  onExitToTitle: () => void;
  onTestInWorld?: (profile: PlayerCharacterProfile) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Herramienta exclusiva del Modo Desarrollador (`import.meta.env.DEV`):
 * permite inspeccionar cada personaje del catálogo, previsualizar sus sprites
 * direccionales Soft Pixel Art y editar sus 8 atributos base y textos de ficha
 * guardando directamente en `src/core/characters/catalog-data.json`.
 */
export class DevCharactersView {
  private readonly root: HTMLElement;
  private readonly repo = new DevCharactersRepository();
  private readonly initialSelectedId?: string;
  private readonly onBackToLauncher: () => void;
  private readonly onExitToTitle: () => void;
  private readonly onTestInWorld?: (profile: PlayerCharacterProfile) => void;

  private savedSnapshot: CharacterSpeciesDefinition[] = [];
  private draftCatalog: CharacterSpeciesDefinition[] = [];
  private selectedId = '';
  private searchQuery = '';
  private kindFilter: DevCatalogKindFilter = 'all';
  private speciesFilter: BaseSpeciesLatin | 'all' = 'all';
  private matrixExpanded = false;
  private pendingMatrixPair: { a: BaseSpeciesLatin; b: BaseSpeciesLatin } | null = null;
  private previewDirection: PreviewDirection = 'front';
  private previewMode: PreviewAnimMode = 'walk';
  private lastLocomotionMode: 'idle' | 'walk' | 'run' = 'walk';
  private statusMessage: { text: string; kind: 'ok' | 'error' | 'info' } | null = null;
  private isSaving = false;
  private disposed = false;

  private spritePreview: CharacterSpritePreview | null = null;

  constructor(options: DevCharactersViewOptions) {
    this.root = options.root;
    this.initialSelectedId = options.initialSelectedId;
    this.onBackToLauncher = options.onBackToLauncher;
    this.onExitToTitle = options.onExitToTitle;
    this.onTestInWorld = options.onTestInWorld;

    window.addEventListener('keydown', this.handleKeyDown);
    void this.initialize();
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('keydown', this.handleKeyDown);
    this.spritePreview?.dispose();
    this.spritePreview = null;
    this.root.innerHTML = '';
  }

  private async initialize(): Promise<void> {
    const loaded = await this.repo.loadCatalog();
    if (this.disposed) return;
    this.savedSnapshot = loaded.map((item) => cloneCharacterSpecies(item));
    this.draftCatalog = loaded.map((item) => cloneCharacterSpecies(item));
    const hasInitial =
      this.initialSelectedId && this.draftCatalog.some((c) => c.id === this.initialSelectedId);
    this.selectedId = hasInitial ? this.initialSelectedId! : (this.draftCatalog[0]?.id ?? '');
    this.render();
  }

  private getSelectedDraft(): CharacterSpeciesDefinition | undefined {
    return this.draftCatalog.find((entry) => entry.id === this.selectedId) ?? this.draftCatalog[0];
  }

  private isEntryDirty(id: string): boolean {
    const draft = this.draftCatalog.find((item) => item.id === id);
    const saved = this.savedSnapshot.find((item) => item.id === id);
    if (!draft) return false;
    if (!saved) return true;
    return JSON.stringify(draft) !== JSON.stringify(saved);
  }

  private hasAnyUnsavedChanges(): boolean {
    if (this.draftCatalog.length !== this.savedSnapshot.length) return true;
    return this.draftCatalog.some((entry) => this.isEntryDirty(entry.id));
  }

  private getAllValidationErrors(): string[] {
    const errors: string[] = [];
    for (const entry of this.draftCatalog) {
      const check = validateCharacterSpeciesEntry(entry);
      if (!check.valid) {
        errors.push(`${entry.latinName || entry.id}: ${check.errors[0]}`);
      }
    }
    return errors;
  }

  private render(): void {
    this.spritePreview?.dispose();
    this.spritePreview = null;

    const selected = this.getSelectedDraft();
    const allErrors = this.getAllValidationErrors();
    const dirtyAny = this.hasAnyUnsavedChanges();
    const hasActiveFilters =
      this.searchQuery.trim().length > 0 ||
      this.kindFilter !== 'all' ||
      this.speciesFilter !== 'all';

    const filteredList = filterDevCharacterCatalog(this.draftCatalog, {
      searchQuery: this.searchQuery,
      kind: this.kindFilter,
      parentSpecies: this.speciesFilter,
    });

    const kindOptions: ReadonlyArray<{ id: DevCatalogKindFilter; label: string }> = [
      { id: 'all', label: 'Todos' },
      { id: 'playable', label: 'Jugables' },
      { id: 'hidden', label: 'Ocultos' },
      { id: 'hybrids', label: 'Híbridos' },
      { id: 'pure', label: 'Puros' },
    ];
    const kindPillsHtml = kindOptions
      .map(
        (opt) => `
          <button
            type="button"
            class="dev-filter-pill ${this.kindFilter === opt.id ? 'is-active' : ''}"
            data-dev-chars-kind="${opt.id}"
          >
            ${opt.label}
          </button>
        `
      )
      .join('');

    const speciesOptionsHtml = MATRIX_BASE_SPECIES_ORDER.map((latin) => {
      const info = BASE_SPECIES_LATIN_INFO[latin];
      const isSelected = this.speciesFilter === latin;
      return `<option value="${latin}" ${isSelected ? 'selected' : ''}>${escapeHtml(info.commonName)} (${escapeHtml(latin)})</option>`;
    }).join('');

    const listItemsHtml =
      filteredList.length > 0
        ? filteredList
            .map((entry) => {
              const isSelected = selected?.id === entry.id;
              const isDirty = this.isEntryDirty(entry.id);
              const total = sumCharacterStats(entry.baseStats);
              const isBalanced = total === CHARACTER_STAT_BUDGET;
              const thumbHtml = entry.portraitUrl
                ? `<img
                    class="dev-char-list-thumb"
                    src="${escapeHtml(entry.portraitUrl)}"
                    alt="${escapeHtml(entry.latinName)}"
                    width="48"
                    height="48"
                    draggable="false"
                  />`
                : `<div class="dev-char-list-thumb dev-char-thumb-empty" aria-hidden="true">🐾</div>`;

              return `
                <button
                  type="button"
                  class="dev-char-list-item ${isSelected ? 'is-selected' : ''}"
                  data-dev-char-select="${escapeHtml(entry.id)}"
                >
                  ${thumbHtml}
                  <div class="dev-char-list-info">
                    <div class="dev-char-list-top">
                      <span class="dev-char-list-latin">${escapeHtml(entry.latinName)}</span>
                      ${isDirty ? '<span class="dev-char-dirty-dot" title="Cambios sin guardar">●</span>' : ''}
                    </div>
                    <span class="dev-char-list-common">${escapeHtml(entry.commonName)}</span>
                    <div class="dev-char-list-tags">
                      <span class="dev-char-mini-tag ${entry.playable ? 'is-ok' : ''}">
                        ${entry.playable ? 'Jugable' : 'Oculto'}
                      </span>
                      <span class="dev-char-mini-tag ${isBalanced ? 'is-ok' : 'is-warn'}">
                        ${total}/${CHARACTER_STAT_BUDGET} pts
                      </span>
                    </div>
                  </div>
                </button>
              `;
            })
            .join('')
        : `<div class="dev-chars-empty">Ningún personaje coincide con el filtro actual.</div>`;

    const editorBodyHtml = selected ? this.renderSelectedEditor(selected) : '';
    const statusHtml = this.statusMessage
      ? `<div class="dev-char-toast is-${this.statusMessage.kind}" role="status">${escapeHtml(this.statusMessage.text)}</div>`
      : '';

    this.root.innerHTML = `
      <div class="dev-chars-screen">
        <header class="dev-chars-topbar">
          <div class="dev-chars-topbar-left">
            <button type="button" class="dev-hud-btn dev-hud-btn-back" data-dev-chars-back title="Volver al Centro de Desarrollador">
              <span aria-hidden="true">←</span>
              <span>Centro Dev</span>
            </button>
            <button type="button" class="dev-hud-btn" data-dev-chars-exit title="Volver al menú principal de Kimawen">
              <span>Menú</span>
            </button>
            <div class="dev-chars-heading">
              <span class="dev-launcher-badge">🛠 Solo DEV · Personajes</span>
              <h1>Inspector y Editor de Personajes y Stats</h1>
            </div>
          </div>

          <div class="dev-chars-topbar-actions">
            <button
              type="button"
              class="dev-hud-btn dev-btn-accent"
              data-dev-chars-test-world
              ${selected?.spriteSheetUrl ? '' : 'disabled'}
              title="${selected?.spriteSheetUrl ? 'Abrir el valle HD-2D directamente con este personaje para probarlo' : 'Este personaje todavía no tiene spritesheet para probar en el mapa'}"
            >
              ▶ Probar en el mapa
            </button>
            <button
              type="button"
              class="dev-hud-btn"
              data-dev-chars-discard
              ${dirtyAny ? '' : 'disabled'}
              title="Descartar cambios sin guardar"
            >
              ↺ Descartar
            </button>
            <button
              type="button"
              class="dev-hud-btn"
              data-dev-chars-export
              title="Descargar catalog-data.json"
            >
              ↓ Exportar JSON
            </button>
            <button
              type="button"
              class="dev-hud-btn dev-btn-primary"
              data-dev-chars-save
              ${allErrors.length > 0 || !dirtyAny || this.isSaving ? 'disabled' : ''}
              title="Guardar cambios en src/core/characters/catalog-data.json (Ctrl+S)"
            >
              💾 ${this.isSaving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        </header>

        ${statusHtml}

        ${
          allErrors.length > 0
            ? `<div class="dev-char-alert" role="alert">⚠ ${escapeHtml(allErrors[0])}</div>`
            : ''
        }

        ${this.renderSpeciesMatrixSection(selected?.id ?? '')}

        <div class="dev-chars-layout" data-dev-chars-editor-anchor>
          <aside class="dev-chars-sidebar" aria-label="Catálogo de personajes">
            <div class="dev-chars-sidebar-head">
              <div class="dev-chars-sidebar-title-row">
                <span>Catálogo (${filteredList.length}${hasActiveFilters ? ` / ${this.draftCatalog.length}` : ''})</span>
                ${
                  hasActiveFilters
                    ? '<button type="button" class="dev-filter-clear-btn" data-dev-chars-clear-filters title="Limpiar filtros">✕ Limpiar</button>'
                    : ''
                }
              </div>
              <input
                type="search"
                class="dev-library-search"
                data-dev-chars-search
                value="${escapeHtml(this.searchQuery)}"
                placeholder="Buscar especie o arquetipo..."
                aria-label="Buscar personaje"
              />
              <div class="dev-filter-pills" role="group" aria-label="Filtrar por tipo o visibilidad">
                ${kindPillsHtml}
              </div>
              <select
                class="dev-filter-select"
                data-dev-chars-species-filter
                aria-label="Filtrar por especie base"
              >
                <option value="all" ${this.speciesFilter === 'all' ? 'selected' : ''}>Todas las especies base</option>
                ${speciesOptionsHtml}
              </select>
            </div>
            <div class="dev-chars-list">${listItemsHtml}</div>
          </aside>

          <main class="dev-chars-main">${editorBodyHtml}</main>
        </div>
      </div>
    `;

    if (selected?.spriteSheetUrl) {
      const canvas = this.root.querySelector<HTMLCanvasElement>('[data-dev-char-canvas]');
      if (canvas) {
        this.spritePreview = new CharacterSpritePreview(canvas);
        this.spritePreview.setDirection(this.previewDirection);
        this.spritePreview.setMode(this.previewMode);
        this.spritePreview.setSpriteSheet(selected.spriteSheetUrl, selected.faceRig);
      }
    }

    this.bindEvents();
  }

  private renderSpeciesMatrixSection(selectedEntryId: string): string {
    const matrix = buildSpeciesMatrix(this.draftCatalog);
    const totalRegistered = this.draftCatalog.length;
    const totalPlayable = this.draftCatalog.filter((c) => c.playable).length;

    const headerCellsHtml = MATRIX_BASE_SPECIES_ORDER.map((latin) => {
      const info = BASE_SPECIES_LATIN_INFO[latin];
      return `
        <th scope="col" class="dev-matrix-th dev-matrix-col-head" title="${escapeHtml(info.commonName)} (${escapeHtml(latin)}) · ${escapeHtml(info.archetype)}">
          <span class="dev-matrix-head-common">${escapeHtml(info.commonName)}</span>
          <span class="dev-matrix-head-latin">${escapeHtml(latin)}</span>
        </th>
      `;
    }).join('');

    const rowsHtml = matrix
      .map((rowCells, rowIdx) => {
        const rowLatin = MATRIX_BASE_SPECIES_ORDER[rowIdx];
        const rowInfo = BASE_SPECIES_LATIN_INFO[rowLatin];
        const tdsHtml = rowCells
          .map((cell) => {
            const entry = cell.catalogEntry;
            const isSelected = entry !== null && entry.id === selectedEntryId;
            const isPendingFocused =
              entry === null &&
              this.pendingMatrixPair !== null &&
              getProposedLatinName(this.pendingMatrixPair.a, this.pendingMatrixPair.b) ===
                cell.proposedLatinName;

            const classes = [
              'dev-matrix-cell-btn',
              cell.isPure ? 'is-pure' : '',
              cell.isMirrorLower ? 'is-mirror' : '',
              entry ? (entry.playable ? 'is-playable' : 'is-draft') : 'is-pending',
              isSelected ? 'is-selected' : '',
              isPendingFocused ? 'is-pending-focus' : '',
            ]
              .filter(Boolean)
              .join(' ');

            if (entry) {
              const titleText = `${entry.latinName} (${entry.commonName}) · ${entry.playable ? 'Jugable' : 'En catálogo (oculto)'} · Clic para editar`;
              const inner = entry.portraitUrl
                ? `<img class="dev-matrix-portrait" src="${escapeHtml(entry.portraitUrl)}" alt="${escapeHtml(entry.latinName)}" width="30" height="30" draggable="false" />`
                : `<span class="dev-matrix-badge-dot">✎</span>`;
              return `
                <td class="dev-matrix-td">
                  <button
                    type="button"
                    class="${classes}"
                    data-matrix-entry-id="${escapeHtml(entry.id)}"
                    title="${escapeHtml(titleText)}"
                  >
                    ${inner}
                    <span class="dev-matrix-cell-label">${escapeHtml(entry.latinName)}</span>
                  </button>
                </td>
              `;
            }

            const pendingTitle = `${cell.proposedLatinName} (${cell.proposedCommonName}) · Pendiente · Clic para ver o crear ficha`;
            return `
              <td class="dev-matrix-td">
                <button
                  type="button"
                  class="${classes}"
                  data-matrix-pending-a="${escapeHtml(cell.rowSpecies)}"
                  data-matrix-pending-b="${escapeHtml(cell.colSpecies)}"
                  title="${escapeHtml(pendingTitle)}"
                >
                  <span class="dev-matrix-cell-label">${cell.isPure ? 'Puro' : '—'}</span>
                </button>
              </td>
            `;
          })
          .join('');

        return `
          <tr>
            <th scope="row" class="dev-matrix-th dev-matrix-row-head" title="${escapeHtml(rowInfo.commonName)} (${escapeHtml(rowLatin)})">
              <span class="dev-matrix-head-common">${escapeHtml(rowInfo.commonName)}</span>
              <span class="dev-matrix-head-latin">${escapeHtml(rowLatin)}</span>
            </th>
            ${tdsHtml}
          </tr>
        `;
      })
      .join('');

    const pendingBarHtml = this.pendingMatrixPair
      ? `
          <div class="dev-matrix-pending-bar">
            <div class="dev-matrix-pending-info">
              <strong>${escapeHtml(getProposedLatinName(this.pendingMatrixPair.a, this.pendingMatrixPair.b))}</strong>
              <span>${escapeHtml(getProposedCommonName(this.pendingMatrixPair.a, this.pendingMatrixPair.b))} · Todavía no tiene ficha en el catálogo</span>
            </div>
            <button type="button" class="dev-hud-btn dev-btn-primary" data-matrix-create-draft>
              + Crear ficha borrador (25 pts)
            </button>
          </div>
        `
      : '';

    return `
      <section class="dev-char-card dev-matrix-card" aria-label="Matriz 9×9 de especies base e híbridos">
        <div class="dev-matrix-header">
          <div class="dev-matrix-title-group">
            <h2>⊞ Matriz 9×9 de Especies e Híbridos</h2>
            <span class="dev-matrix-counter">${totalPlayable} jugables · ${totalRegistered}/45 fichas en catálogo</span>
          </div>

          <div class="dev-matrix-controls">
            <div class="dev-matrix-legend" aria-hidden="true">
              <span class="dev-legend-item"><i class="dev-legend-dot is-playable"></i>Jugable</span>
              <span class="dev-legend-item"><i class="dev-legend-dot is-draft"></i>Borrador</span>
              <span class="dev-legend-item"><i class="dev-legend-dot is-pure"></i>Diagonal pura</span>
              <span class="dev-legend-item"><i class="dev-legend-dot is-pending"></i>Pendiente</span>
            </div>
            <button type="button" class="dev-mini-btn" data-dev-matrix-toggle>
              ${this.matrixExpanded ? '▾ Ocultar matriz' : '▸ Mostrar matriz 9×9'}
            </button>
          </div>
        </div>

        ${
          this.matrixExpanded
            ? `
                <div class="dev-matrix-scroll">
                  <table class="dev-matrix-table">
                    <thead>
                      <tr>
                        <th scope="col" class="dev-matrix-th dev-matrix-corner">Base 9×9</th>
                        ${headerCellsHtml}
                      </tr>
                    </thead>
                    <tbody>
                      ${rowsHtml}
                    </tbody>
                  </table>
                </div>
                ${pendingBarHtml}
              `
            : ''
        }
      </section>
    `;
  }

  private renderSelectedEditor(entry: CharacterSpeciesDefinition): string {
    const check = validateCharacterSpeciesEntry(entry);
    const diff = check.statSum - CHARACTER_STAT_BUDGET;
    const budgetLabel =
      diff === 0
        ? `${check.statSum} / ${CHARACTER_STAT_BUDGET} pts · Balanceado`
        : diff > 0
          ? `${check.statSum} / ${CHARACTER_STAT_BUDGET} pts · Sobran ${diff}`
          : `${check.statSum} / ${CHARACTER_STAT_BUDGET} pts · Faltan ${Math.abs(diff)}`;

    const statsRowsHtml = CHARACTER_STAT_LIST.map((stat) => {
      const val = entry.baseStats[stat.key];
      const pct = Math.round((val / MAX_BASE_STAT_VALUE) * 100);
      return `
        <div class="dev-stat-editor-row ${val >= 4 ? 'is-high' : ''}">
          <div class="dev-stat-editor-meta">
            <span class="dev-stat-editor-label">${escapeHtml(stat.label)} <em>(${stat.shortLabel})</em></span>
            <span class="dev-stat-editor-desc">${escapeHtml(stat.description)}</span>
          </div>
          <div class="dev-stat-editor-controls">
            <button
              type="button"
              class="dev-mini-btn"
              data-stat-step="${stat.key}"
              data-stat-delta="-1"
              ${val <= MIN_BASE_STAT_VALUE ? 'disabled' : ''}
              aria-label="Restar ${escapeHtml(stat.label)}"
            >−</button>
            <input
              type="range"
              class="dev-stat-slider"
              data-stat-slider="${stat.key}"
              min="${MIN_BASE_STAT_VALUE}"
              max="${MAX_BASE_STAT_VALUE}"
              step="1"
              value="${val}"
              aria-label="${escapeHtml(stat.label)}"
            />
            <button
              type="button"
              class="dev-mini-btn"
              data-stat-step="${stat.key}"
              data-stat-delta="1"
              ${val >= MAX_BASE_STAT_VALUE ? 'disabled' : ''}
              aria-label="Sumar ${escapeHtml(stat.label)}"
            >+</button>
            <strong class="dev-stat-editor-value" data-stat-value="${stat.key}">${val}</strong>
          </div>
          <div class="dev-stat-bar-track" aria-hidden="true">
            <div class="dev-stat-bar-fill" data-stat-bar="${stat.key}" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    }).join('');

    const locoLabel =
      this.lastLocomotionMode === 'idle'
        ? 'Quieto'
        : this.lastLocomotionMode === 'walk'
          ? 'Caminar'
          : 'Correr';
    const isLocoActive =
      this.previewMode === 'idle' || this.previewMode === 'walk' || this.previewMode === 'run';

    const stageVisualHtml = entry.spriteSheetUrl
      ? `
          <canvas
            class="dev-char-preview-canvas"
            data-dev-char-canvas
            width="192"
            height="192"
          ></canvas>
          <div class="dev-char-stage-rows">
            <div class="dev-char-stage-row dev-char-dir-row">
              <button type="button" class="dev-mini-btn ${this.previewDirection === 'front' ? 'dev-btn-primary' : ''}" data-dev-dir="front">Frente</button>
              <button type="button" class="dev-mini-btn ${this.previewDirection === 'side' ? 'dev-btn-primary' : ''}" data-dev-dir="side">Perfil</button>
              <button type="button" class="dev-mini-btn ${this.previewDirection === 'back' ? 'dev-btn-primary' : ''}" data-dev-dir="back">Espalda</button>
            </div>
            <div class="dev-char-stage-row dev-char-anim-row">
              <button
                type="button"
                class="dev-mini-btn ${isLocoActive ? 'dev-btn-primary' : ''}"
                data-dev-cycle-loco
                title="Alternar entre Quieto, Caminar y Correr"
              >${locoLabel}</button>
              <button type="button" class="dev-mini-btn ${this.previewMode === 'sleep' ? 'dev-btn-primary' : ''}" data-dev-emote="sleep" title="Vista previa: quedarse dormido">Dormir</button>
              <button type="button" class="dev-mini-btn ${this.previewMode === 'whistle' ? 'dev-btn-primary' : ''}" data-dev-emote="whistle" title="Vista previa: silbar melodía">Silbar</button>
              <button type="button" class="dev-mini-btn ${this.previewMode === 'play' ? 'dev-btn-primary' : ''}" data-dev-emote="play" title="Vista previa: distraerse / jugar">Jugar</button>
            </div>
          </div>
        `
      : `
          <div class="dev-char-preview-placeholder">
            <span aria-hidden="true">🎨</span>
            <strong>Sin spritesheet aún</strong>
            <small>Ficha lista para balancear los 8 stats base</small>
          </div>
        `;

    return `
      <section class="dev-char-card dev-char-visual-card">
        <div class="dev-char-stage-box">
          ${stageVisualHtml}
        </div>

        <div class="dev-char-fields-grid">
          <label class="dev-char-field">
            <span>Nombre en Latín</span>
            <input type="text" class="dev-char-input" data-field="latinName" value="${escapeHtml(entry.latinName)}" maxlength="40" />
          </label>

          <label class="dev-char-field">
            <span>Nombre común (Español)</span>
            <input type="text" class="dev-char-input" data-field="commonName" value="${escapeHtml(entry.commonName)}" maxlength="40" />
          </label>

          <label class="dev-char-field dev-char-field-wide">
            <span>Arquetipo / Rol sugerido</span>
            <input type="text" class="dev-char-input" data-field="archetype" value="${escapeHtml(entry.archetype)}" maxlength="70" />
          </label>

          <label class="dev-char-field dev-char-field-wide">
            <span>Descripción en el selector</span>
            <textarea class="dev-char-textarea" data-field="description" rows="2" maxlength="220">${escapeHtml(entry.description)}</textarea>
          </label>

          <div class="dev-char-inline-row dev-char-field-wide">
            <label class="dev-char-checkbox">
              <input type="checkbox" data-field="playable" ${entry.playable ? 'checked' : ''} />
              <span>Visible y jugable en "Iniciar aventura"</span>
            </label>
            <label class="dev-char-color-field">
              <span>Acento</span>
              <input type="color" data-field="accentColor" value="${escapeHtml(entry.accentColor)}" />
            </label>
          </div>

          <div class="dev-char-assets-meta dev-char-field-wide">
            <span><strong>ID:</strong> <code>${escapeHtml(entry.id)}</code></span>
            <span><strong>Raíces:</strong> ${escapeHtml(entry.parentSpecies.join(' + '))}</span>
            <span><strong>Atlas:</strong> <code>${escapeHtml(entry.spriteSheetUrl ?? 'sin spritesheet')}</code></span>
          </div>
        </div>
      </section>

      <section class="dev-char-card">
        <div class="dev-char-stats-header">
          <div>
            <h2>Los 8 Atributos Base</h2>
            <p>Rango permitido: ${MIN_BASE_STAT_VALUE} a ${MAX_BASE_STAT_VALUE} por atributo · Presupuesto fijo: ${CHARACTER_STAT_BUDGET} puntos.</p>
          </div>
          <span
            class="dev-char-budget-pill ${diff === 0 ? 'is-balanced' : 'is-unbalanced'}"
            data-dev-budget-pill
          >
            ${escapeHtml(budgetLabel)}
          </span>
        </div>

        <div class="dev-stats-editor-grid">
          ${statsRowsHtml}
        </div>
      </section>
    `;
  }

  private bindEvents(): void {
    this.root
      .querySelector<HTMLButtonElement>('[data-dev-chars-back]')
      ?.addEventListener('click', () => this.onBackToLauncher());

    this.root
      .querySelector<HTMLButtonElement>('[data-dev-chars-exit]')
      ?.addEventListener('click', () => this.onExitToTitle());

    this.root
      .querySelector<HTMLButtonElement>('[data-dev-chars-test-world]')
      ?.addEventListener('click', () => this.handleTestInWorld());

    this.root
      .querySelector<HTMLButtonElement>('[data-dev-chars-save]')
      ?.addEventListener('click', () => void this.handleSave());

    this.root
      .querySelector<HTMLButtonElement>('[data-dev-chars-discard]')
      ?.addEventListener('click', () => this.handleDiscard());

    this.root
      .querySelector<HTMLButtonElement>('[data-dev-chars-export]')
      ?.addEventListener('click', () => downloadCharactersCatalogJson(this.draftCatalog));

    this.root
      .querySelector<HTMLButtonElement>('[data-dev-matrix-toggle]')
      ?.addEventListener('click', () => {
        this.matrixExpanded = !this.matrixExpanded;
        this.render();
      });

    this.root.querySelectorAll<HTMLButtonElement>('[data-matrix-entry-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const entryId = btn.dataset.matrixEntryId;
        if (!entryId) return;
        this.selectedId = entryId;
        this.pendingMatrixPair = null;
        this.matrixExpanded = false;
        this.statusMessage = null;
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-matrix-pending-a]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const a = btn.dataset.matrixPendingA as BaseSpeciesLatin | undefined;
        const b = btn.dataset.matrixPendingB as BaseSpeciesLatin | undefined;
        if (!a || !b) return;
        this.pendingMatrixPair = { a, b };
        this.render();
      });
    });

    this.root
      .querySelector<HTMLButtonElement>('[data-matrix-create-draft]')
      ?.addEventListener('click', () => {
        if (!this.pendingMatrixPair) return;
        const created = createDraftSpeciesEntryFromPair(
          this.pendingMatrixPair.a,
          this.pendingMatrixPair.b
        );
        if (!this.draftCatalog.some((entry) => entry.id === created.id)) {
          this.draftCatalog.push(created);
        }
        this.selectedId = created.id;
        this.pendingMatrixPair = null;
        this.matrixExpanded = false;
        this.statusMessage = {
          text: `✦ Ficha borrador creada para ${created.latinName} (25 pts). Pulsa "Guardar cambios" para persistirla.`,
          kind: 'info',
        };
        this.render();
      });

    const searchInput = this.root.querySelector<HTMLInputElement>('[data-dev-chars-search]');
    searchInput?.addEventListener('input', () => {
      this.searchQuery = searchInput.value;
      const pos = searchInput.selectionStart ?? searchInput.value.length;
      this.render();
      const refreshed = this.root.querySelector<HTMLInputElement>('[data-dev-chars-search]');
      refreshed?.focus();
      refreshed?.setSelectionRange(pos, pos);
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-dev-chars-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextKind = btn.dataset.devCharsKind as DevCatalogKindFilter | undefined;
        if (!nextKind || nextKind === this.kindFilter) return;
        this.kindFilter = nextKind;
        this.render();
      });
    });

    this.root
      .querySelector<HTMLSelectElement>('[data-dev-chars-species-filter]')
      ?.addEventListener('change', (event) => {
        const select = event.currentTarget as HTMLSelectElement;
        this.speciesFilter = (select.value as BaseSpeciesLatin | 'all') || 'all';
        this.render();
      });

    this.root
      .querySelector<HTMLButtonElement>('[data-dev-chars-clear-filters]')
      ?.addEventListener('click', () => {
        this.searchQuery = '';
        this.kindFilter = 'all';
        this.speciesFilter = 'all';
        this.render();
      });

    this.root.querySelectorAll<HTMLButtonElement>('[data-dev-char-select]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.devCharSelect;
        if (!id || id === this.selectedId) return;
        this.selectedId = id;
        this.statusMessage = null;
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-dev-dir]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dir = btn.dataset.devDir as PreviewDirection | undefined;
        if (!dir) return;
        this.previewDirection = dir;
        this.spritePreview?.setDirection(dir);
        this.root.querySelectorAll<HTMLButtonElement>('[data-dev-dir]').forEach((other) => {
          other.classList.toggle('dev-btn-primary', other.dataset.devDir === dir);
        });
      });
    });

    const syncAnimButtons = (): void => {
      const locoBtn = this.root.querySelector<HTMLButtonElement>('[data-dev-cycle-loco]');
      const isLoco =
        this.previewMode === 'idle' || this.previewMode === 'walk' || this.previewMode === 'run';
      if (locoBtn) {
        locoBtn.textContent =
          this.lastLocomotionMode === 'idle'
            ? 'Quieto'
            : this.lastLocomotionMode === 'walk'
              ? 'Caminar'
              : 'Correr';
        locoBtn.classList.toggle('dev-btn-primary', isLoco);
      }
      this.root.querySelectorAll<HTMLButtonElement>('[data-dev-emote]').forEach((btn) => {
        btn.classList.toggle('dev-btn-primary', btn.dataset.devEmote === this.previewMode);
      });
    };

    const cycleBtn = this.root.querySelector<HTMLButtonElement>('[data-dev-cycle-loco]');
    cycleBtn?.addEventListener('click', () => {
      const isLoco =
        this.previewMode === 'idle' || this.previewMode === 'walk' || this.previewMode === 'run';
      if (!isLoco) {
        this.previewMode = this.lastLocomotionMode;
      } else {
        const order: readonly ('idle' | 'walk' | 'run')[] = ['idle', 'walk', 'run'];
        const nextIdx = (order.indexOf(this.lastLocomotionMode) + 1) % order.length;
        this.lastLocomotionMode = order[nextIdx];
        this.previewMode = this.lastLocomotionMode;
      }
      this.spritePreview?.setMode(this.previewMode);
      syncAnimButtons();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-dev-emote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const emote = btn.dataset.devEmote as 'sleep' | 'whistle' | 'play' | undefined;
        if (!emote) return;
        this.previewMode = this.previewMode === emote ? this.lastLocomotionMode : emote;
        this.spritePreview?.setMode(this.previewMode);
        syncAnimButtons();
      });
    });

    this.root
      .querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-field]')
      .forEach((input) => {
        const field = input.dataset.field;
        if (!field) return;
        const eventName = input.type === 'checkbox' || input.type === 'color' ? 'change' : 'input';
        input.addEventListener(eventName, () => {
          this.updateSelectedField(
            field,
            input.type === 'checkbox' ? (input as HTMLInputElement).checked : input.value
          );
        });
      });

    this.root.querySelectorAll<HTMLButtonElement>('[data-stat-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.statStep as CharacterStatKey | undefined;
        const delta = Number(btn.dataset.statDelta ?? 0);
        if (!key || !delta) return;
        const selected = this.getSelectedDraft();
        if (!selected) return;
        const nextVal = Math.max(
          MIN_BASE_STAT_VALUE,
          Math.min(MAX_BASE_STAT_VALUE, selected.baseStats[key] + delta)
        );
        this.updateSelectedStat(key, nextVal);
      });
    });

    this.root.querySelectorAll<HTMLInputElement>('[data-stat-slider]').forEach((slider) => {
      slider.addEventListener('input', () => {
        const key = slider.dataset.statSlider as CharacterStatKey | undefined;
        if (!key) return;
        this.updateSelectedStat(key, Number(slider.value));
      });
    });
  }

  private updateSelectedField(field: string, value: string | boolean): void {
    const idx = this.draftCatalog.findIndex((item) => item.id === this.selectedId);
    if (idx === -1) return;
    const current = this.draftCatalog[idx];

    this.draftCatalog[idx] = {
      ...current,
      latinName: field === 'latinName' ? String(value) : current.latinName,
      commonName: field === 'commonName' ? String(value) : current.commonName,
      archetype: field === 'archetype' ? String(value) : current.archetype,
      description: field === 'description' ? String(value) : current.description,
      accentColor: field === 'accentColor' ? String(value) : current.accentColor,
      playable: field === 'playable' ? Boolean(value) : current.playable,
    };
    this.statusMessage = null;
    this.syncToolbarAndSidebarState();
  }

  private updateSelectedStat(key: CharacterStatKey, value: number): void {
    const idx = this.draftCatalog.findIndex((item) => item.id === this.selectedId);
    if (idx === -1) return;
    const clamped = Math.max(MIN_BASE_STAT_VALUE, Math.min(MAX_BASE_STAT_VALUE, Math.round(value)));
    const current = this.draftCatalog[idx];

    this.draftCatalog[idx] = {
      ...current,
      baseStats: {
        ...current.baseStats,
        [key]: clamped,
      },
    };
    this.statusMessage = null;
    this.render();
  }

  private syncToolbarAndSidebarState(): void {
    const allErrors = this.getAllValidationErrors();
    const dirtyAny = this.hasAnyUnsavedChanges();

    const saveBtn = this.root.querySelector<HTMLButtonElement>('[data-dev-chars-save]');
    if (saveBtn) {
      saveBtn.disabled = allErrors.length > 0 || !dirtyAny || this.isSaving;
    }
    const discardBtn = this.root.querySelector<HTMLButtonElement>('[data-dev-chars-discard]');
    if (discardBtn) {
      discardBtn.disabled = !dirtyAny;
    }
  }

  private handleTestInWorld(): void {
    const selected = this.getSelectedDraft();
    if (!selected || !selected.spriteSheetUrl || !this.onTestInWorld) return;

    const devProfile: PlayerCharacterProfile = {
      id: `dev_preview_${selected.id}`,
      name: `${selected.commonName} (Dev)`,
      normalizedName: `dev_${selected.id}`,
      gender: 'no-binario',
      speciesId: selected.id,
      latinSpeciesName: selected.latinName,
      commonSpeciesName: selected.commonName,
      spriteSheetUrl: selected.spriteSheetUrl,
      portraitUrl: selected.portraitUrl ?? selected.spriteSheetUrl,
      baseStats: { ...selected.baseStats },
      faceRig: selected.faceRig,
      createdAt: new Date().toISOString(),
    };

    this.onTestInWorld(devProfile);
  }

  private handleDiscard(): void {
    this.draftCatalog = this.savedSnapshot.map((item) => cloneCharacterSpecies(item));
    this.statusMessage = { text: 'Cambios descartados.', kind: 'info' };
    this.render();
  }

  private async handleSave(): Promise<void> {
    if (this.isSaving) return;
    this.isSaving = true;
    this.statusMessage = null;
    this.render();

    const outcome = await this.repo.saveCatalog(this.draftCatalog);
    if (this.disposed) return;
    this.isSaving = false;

    if (!outcome.ok) {
      this.statusMessage = { text: outcome.error, kind: 'error' };
      this.render();
      return;
    }

    this.savedSnapshot = outcome.characters.map((item) => cloneCharacterSpecies(item));
    this.draftCatalog = outcome.characters.map((item) => cloneCharacterSpecies(item));
    this.statusMessage = {
      text: outcome.persistedToDisk
        ? '✓ Guardado en src/core/characters/catalog-data.json y aplicado al juego.'
        : '✓ Aplicado en memoria (usa "Exportar JSON" para guardar en disco).',
      kind: 'ok',
    };
    this.render();
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.disposed) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      if (this.getAllValidationErrors().length === 0 && this.hasAnyUnsavedChanges()) {
        void this.handleSave();
      }
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      this.onBackToLauncher();
    }
  };
}
