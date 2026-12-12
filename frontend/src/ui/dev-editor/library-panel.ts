import {
  ASSET_CATEGORIES,
  searchAssets,
  type AssetCategoryId,
  type AssetDefinition,
} from '../../assets/library';

export interface LibraryPanelOptions {
  host: HTMLElement;
  initialAssetId: string | null;
  onSelectAsset: (assetId: string) => void;
}

const SHORT_CATEGORY_LABELS: Record<AssetCategoryId, string> = {
  terrenos: 'Terrenos',
  arboles: 'Árboles',
  plantas: 'Plantas',
  'piedras-madera': 'Piedras',
  'agua-muelles': 'Muelles',
  estructuras: 'Estructuras',
};

/**
 * Panel lateral colapsable de la Biblioteca de Recursos, con filtro por temática,
 * búsqueda instantánea y miniaturas PNG Soft Pixel Art.
 */
export class LibraryPanel {
  private readonly host: HTMLElement;
  private readonly onSelectAsset: (assetId: string) => void;

  private activeCategory: AssetCategoryId | 'all' = 'all';
  private searchQuery = '';
  private selectedAssetId: string | null;
  private collapsed = true;

  private gridEl!: HTMLElement;
  private countEl!: HTMLElement;
  private panelEl!: HTMLElement;
  private toggleBtn!: HTMLButtonElement;
  private arrowEl!: HTMLElement;

  constructor(options: LibraryPanelOptions) {
    this.host = options.host;
    this.selectedAssetId = options.initialAssetId;
    this.onSelectAsset = options.onSelectAsset;

    this.renderShell();
    this.renderCards();
  }

  public setSelectedAsset(assetId: string | null): void {
    this.selectedAssetId = assetId;
    const cards = this.gridEl.querySelectorAll<HTMLButtonElement>('[data-asset-id]');
    cards.forEach((btn) => {
      const isSelected = btn.dataset.assetId === assetId;
      btn.classList.toggle('is-selected', isSelected);
      btn.setAttribute('aria-pressed', String(isSelected));
    });
  }

  public setCategory(category: AssetCategoryId | 'all'): void {
    this.activeCategory = category;
    const catButtons = this.host.querySelectorAll<HTMLButtonElement>('[data-lib-cat]');
    catButtons.forEach((btn) => {
      const cat = (btn.dataset.libCat ?? 'all') as AssetCategoryId | 'all';
      btn.classList.toggle('is-active', cat === category);
    });
    this.renderCards();
  }

  public setCollapsed(collapsed: boolean): void {
    if (this.collapsed === collapsed) return;
    this.collapsed = collapsed;
    this.syncCollapsedUI();
  }

  public isCollapsed(): boolean {
    return this.collapsed;
  }

  public dispose(): void {
    this.host.innerHTML = '';
  }

  private renderShell(): void {
    const categoryTabs = ASSET_CATEGORIES.map(
      (cat) => `
        <button
          type="button"
          class="dev-cat-chip"
          data-lib-cat="${cat.id}"
          title="${this.escapeHtml(cat.description)}"
        >
          ${this.escapeHtml(SHORT_CATEGORY_LABELS[cat.id])}
        </button>
      `
    ).join('');

    this.host.innerHTML = `
      <aside class="dev-library-panel is-collapsed" data-lib-panel aria-label="Biblioteca de Recursos">
        <div class="dev-library-header" data-lib-header>
          <div class="dev-library-title-row">
            <span class="dev-library-title">Biblioteca</span>
            <span class="dev-library-count" data-lib-count>0</span>
          </div>
          <button
            type="button"
            class="dev-icon-btn dev-library-toggle-btn"
            data-lib-toggle
            title="Abrir Biblioteca de Recursos"
            aria-label="Mostrar Biblioteca de Recursos"
          >
            <span class="dev-lib-collapsed-label" aria-hidden="true">📚 Biblioteca</span>
            <span data-lib-arrow aria-hidden="true">▶</span>
          </button>
        </div>

        <div class="dev-library-body">
          <input
            type="search"
            class="dev-library-search"
            data-lib-search
            placeholder="Buscar pasto, pino, cabaña..."
            aria-label="Buscar recurso en la biblioteca"
          />

          <div class="dev-cat-strip" role="tablist" aria-label="Categorías de recursos">
            <button type="button" class="dev-cat-chip is-active" data-lib-cat="all">Todos</button>
            ${categoryTabs}
          </div>

          <div class="dev-asset-grid" data-lib-grid></div>
        </div>
      </aside>
    `;

    this.panelEl = this.host.querySelector<HTMLElement>('[data-lib-panel]')!;
    this.gridEl = this.host.querySelector<HTMLElement>('[data-lib-grid]')!;
    this.countEl = this.host.querySelector<HTMLElement>('[data-lib-count]')!;
    this.toggleBtn = this.host.querySelector<HTMLButtonElement>('[data-lib-toggle]')!;
    this.arrowEl = this.host.querySelector<HTMLElement>('[data-lib-arrow]')!;

    const searchInput = this.host.querySelector<HTMLInputElement>('[data-lib-search]')!;
    searchInput.addEventListener('input', () => {
      this.searchQuery = searchInput.value;
      this.renderCards();
    });

    const catButtons = this.host.querySelectorAll<HTMLButtonElement>('[data-lib-cat]');
    catButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = (btn.dataset.libCat ?? 'all') as AssetCategoryId | 'all';
        this.setCategory(cat);
      });
    });

    this.toggleBtn.addEventListener('click', () => {
      this.setCollapsed(!this.collapsed);
    });
    this.syncCollapsedUI();
  }

  private syncCollapsedUI(): void {
    this.panelEl.classList.toggle('is-collapsed', this.collapsed);
    this.arrowEl.textContent = this.collapsed ? '▶' : '◀';
    this.toggleBtn.title = this.collapsed
      ? 'Abrir Biblioteca de Recursos'
      : 'Ocultar panel de Biblioteca';
    this.toggleBtn.setAttribute(
      'aria-label',
      this.collapsed ? 'Mostrar Biblioteca de Recursos' : 'Ocultar Biblioteca de Recursos'
    );
  }

  private renderCards(): void {
    const categoryArg = this.activeCategory === 'all' ? undefined : this.activeCategory;
    const assets = searchAssets(this.searchQuery, categoryArg);
    this.countEl.textContent = String(assets.length);

    if (assets.length === 0) {
      this.gridEl.innerHTML = `<p class="dev-library-empty">Sin recursos para "${this.escapeHtml(this.searchQuery)}"</p>`;
      return;
    }

    this.gridEl.innerHTML = assets.map((asset) => this.renderAssetCard(asset)).join('');

    const buttons = this.gridEl.querySelectorAll<HTMLButtonElement>('[data-asset-id]');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.assetId;
        if (!id) return;
        this.setSelectedAsset(id);
        this.onSelectAsset(id);
      });
    });
  }

  private renderAssetCard(asset: AssetDefinition): string {
    const isSelected = asset.id === this.selectedAssetId;
    const badge =
      asset.kind === 'terrain'
        ? 'Tile'
        : `${asset.footprint.width}×${asset.footprint.height}`;

    const thumb = asset.spriteUrl
      ? `<img src="${this.escapeHtml(asset.spriteUrl)}" alt="" loading="lazy" class="dev-asset-thumb ${asset.kind === 'terrain' ? 'is-terrain' : ''}" />`
      : `<span class="dev-asset-swatch" style="background:${this.escapeHtml(asset.colorHint)}"></span>`;

    return `
      <button
        type="button"
        class="dev-asset-card ${isSelected ? 'is-selected' : ''}"
        data-asset-id="${this.escapeHtml(asset.id)}"
        aria-pressed="${String(isSelected)}"
        title="${this.escapeHtml(asset.name)} (${badge})"
      >
        <span class="dev-asset-thumb-box">${thumb}</span>
        <span class="dev-asset-name">${this.escapeHtml(asset.name)}</span>
        <span class="dev-asset-badge">${badge}</span>
      </button>
    `;
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
