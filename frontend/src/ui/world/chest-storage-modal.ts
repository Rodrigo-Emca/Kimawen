import '../../styles/storage-modal.css';
import {
  getBagItemsByPocket,
  getItemQty,
  type InventoryItemDefinition,
  type PlayerEquipmentState,
} from '../../core/characters/equipment';
import {
  BAG_CLOSED_SPRITE_URL,
  BAG_POCKETS,
  countChestTotalItems,
  countChestUsedCells,
  countUsedGridCells,
  ensureItemsPlacedInGrid,
  formatRarityStars,
  getBagPocketSpec,
  getChestTotalCells,
  getItemGridSize,
  getItemMaxStack,
  resolveItemBagPocket,
  type BagPocketId,
  type ChestStorageState,
} from '../../core/gameplay';

type ChestFilterId = 'all' | 'resource' | 'seed' | 'consumable' | 'equipment';

interface PendingTransferSelection {
  readonly side: 'bag' | 'chest';
  readonly index: number;
  qty: number;
}

export interface ChestStorageModalOptions {
  readonly host: HTMLElement;
  readonly getPlayerName: () => string;
  readonly getEquipmentState: () => PlayerEquipmentState;
  readonly getActiveChest: () => ChestStorageState | null;
  readonly onDepositBagItem: (
    bagIndex: number,
    qty?: number,
    preferredChestPos?: { x: number; y: number }
  ) => void;
  readonly onWithdrawChestItem: (
    chestIndex: number,
    qty?: number,
    preferredBagPos?: { x: number; y: number }
  ) => BagPocketId | null;
  readonly onMoveBagItem: (bagIndex: number, targetX: number, targetY: number) => void;
  readonly onMoveChestItem: (chestIndex: number, targetX: number, targetY: number) => void;
  readonly onDepositAllResources: () => void;
  readonly onSortChest: () => void;
  readonly onClose: () => void;
}

const FILTER_TABS: readonly { id: ChestFilterId; label: string; icon: string }[] = [
  { id: 'all', label: 'Todos', icon: '✦' },
  { id: 'resource', label: 'Recursos', icon: '🪵' },
  { id: 'seed', label: 'Semillas', icon: '🌱' },
  { id: 'consumable', label: 'Cosechas', icon: '🧺' },
  { id: 'equipment', label: 'Equipo', icon: '🪓' },
];

const POCKET_ICONS: Record<BagPocketId, string> = {
  main: '🪵',
  front: '🧺',
  'side-left': '🌱',
  'side-right': '🪓',
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderBotanicalCornerSvg(side: 'left' | 'right', withBlossom = false): string {
  const flip = side === 'right' ? 'transform="scale(-1 1) translate(-72 0)"' : '';
  return `
    <svg class="world-wood-vine is-${side}" viewBox="0 0 72 60" width="72" height="60" aria-hidden="true">
      <g ${flip}>
        <path d="M5 48 C6 28, 12 12, 34 7 C46 5, 58 6, 67 4" fill="none" stroke="#3A2314" stroke-width="3.2" stroke-linecap="round" />
        <path d="M5 48 C6 28, 12 12, 34 7 C46 5, 58 6, 67 4" fill="none" stroke="#5E8A45" stroke-width="1.9" stroke-linecap="round" />
        <path d="M16 18 C11 10, 17 5, 25 11 C21 16, 18 18, 16 18 Z" fill="#5E8A45" stroke="#3A2314" stroke-width="1.2" />
        <path d="M17 15 C15 11, 18 8, 22 11" fill="none" stroke="#8CB35E" stroke-width="1" />
        <path d="M36 9 C38 2, 47 2, 48 10 C43 12, 39 11, 36 9 Z" fill="#8CB35E" stroke="#3A2314" stroke-width="1.2" />
        <path d="M9 32 C2 28, 3 20, 11 22 C12 26, 11 30, 9 32 Z" fill="#8CB35E" stroke="#3A2314" stroke-width="1.2" />
        <path d="M54 7 C57 1, 64 2, 63 9 C59 10, 56 9, 54 7 Z" fill="#5E8A45" stroke="#3A2314" stroke-width="1.1" />
        ${
          withBlossom
            ? `
          <g transform="translate(22 24)">
            <circle cx="0" cy="-4.5" r="3.4" fill="#E8A598" stroke="#3A2314" stroke-width="1" />
            <circle cx="4.3" cy="-1.2" r="3.4" fill="#E8A598" stroke="#3A2314" stroke-width="1" />
            <circle cx="2.7" cy="3.8" r="3.4" fill="#E8A598" stroke="#3A2314" stroke-width="1" />
            <circle cx="-2.7" cy="3.8" r="3.4" fill="#E8A598" stroke="#3A2314" stroke-width="1" />
            <circle cx="-4.3" cy="-1.2" r="3.4" fill="#E8A598" stroke="#3A2314" stroke-width="1" />
            <circle cx="0" cy="0" r="2.3" fill="#F5E6C4" stroke="#3A2314" stroke-width="0.9" />
          </g>
        `
            : `
          <circle cx="29" cy="14" r="2.4" fill="#F5E6C4" stroke="#3A2314" stroke-width="0.9" />
        `
        }
      </g>
    </svg>
  `;
}

/**
 * Modal dual de almacenamiento en estilo oficial «Madera y Pergamino» (`docs/guia-de-estilo-ui.md`):
 * - Marcos tallados en madera (`#5C3B24` / `#3A2314` / `#7A5134`) con enredaderas discretas en esquinas superiores.
 * - Cabeceras de Mochila y Cofre estrictamente igualadas en altura (`134px` en 2 niveles) para alinear ambos pergaminos.
 * - Fondo ilustrado del bolso gastado detrás de la grilla de cada bolsillo y fondo del cofre abierto detrás de la grilla `12×8`.
 * - Casillas biseladas en pergamino (`#E2CEAB` / `#A67C52` / `#F7EFE0`) con ícono limpio + badge `#5C3B24`.
 */
export class ChestStorageModal {
  private readonly opts: ChestStorageModalOptions;
  private openFlag = false;
  private activePocket: BagPocketId = 'main';
  private activeFilter: ChestFilterId = 'all';
  private searchQuery = '';
  private statusNotice = '';
  private selectedTransfer: PendingTransferSelection | null = null;
  private dragSource: { side: 'bag' | 'chest'; index: number } | null = null;

  constructor(opts: ChestStorageModalOptions) {
    this.opts = opts;
  }

  public isOpen(): boolean {
    return this.openFlag;
  }

  public open(): void {
    this.openFlag = true;
    this.activePocket = 'main';
    this.activeFilter = 'all';
    this.searchQuery = '';
    this.statusNotice = '';
    this.selectedTransfer = null;
    this.render();
  }

  public close(notify = true): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.dragSource = null;
    this.selectedTransfer = null;
    this.opts.host.classList.add('hidden');
    this.opts.host.innerHTML = '';
    if (notify) {
      this.opts.onClose();
    }
  }

  public setNotice(message: string): void {
    this.statusNotice = message;
    if (this.openFlag) {
      const noticeEl = this.opts.host.querySelector<HTMLElement>('[data-chest-notice]');
      if (noticeEl) {
        noticeEl.textContent = message;
        noticeEl.classList.toggle('hidden', !message);
      }
    }
  }

  public refresh(): void {
    if (!this.openFlag) return;
    const prevSearch = this.opts.host.querySelector<HTMLInputElement>('[data-chest-search]');
    const wasSearchFocused = prevSearch !== null && document.activeElement === prevSearch;
    const selStart = prevSearch?.selectionStart ?? null;
    const selEnd = prevSearch?.selectionEnd ?? null;

    this.validateSelectedTransfer();
    this.render();

    if (wasSearchFocused) {
      const nextSearch = this.opts.host.querySelector<HTMLInputElement>('[data-chest-search]');
      if (nextSearch) {
        nextSearch.focus();
        if (selStart !== null && selEnd !== null) {
          nextSearch.setSelectionRange(selStart, selEnd);
        }
      }
    }
  }

  private validateSelectedTransfer(): void {
    if (!this.selectedTransfer) return;
    const eq = this.opts.getEquipmentState();
    const chest = this.opts.getActiveChest();
    if (this.selectedTransfer.side === 'bag') {
      const item = eq.bagItems[this.selectedTransfer.index];
      if (!item) {
        this.selectedTransfer = null;
      } else {
        this.selectedTransfer.qty = Math.max(
          1,
          Math.min(getItemQty(item), this.selectedTransfer.qty)
        );
      }
    } else if (chest) {
      const item = chest.items[this.selectedTransfer.index];
      if (!item) {
        this.selectedTransfer = null;
      } else {
        this.selectedTransfer.qty = Math.max(
          1,
          Math.min(getItemQty(item), this.selectedTransfer.qty)
        );
      }
    } else {
      this.selectedTransfer = null;
    }
  }

  private render(): void {
    const chest = this.opts.getActiveChest();
    if (!chest) {
      this.close(false);
      return;
    }

    const eq = this.opts.getEquipmentState();
    const pocketSpec = getBagPocketSpec(this.activePocket);
    const pocketEntries = getBagItemsByPocket(eq, this.activePocket);
    const pocketUsedCells = countUsedGridCells(pocketEntries.map((e) => e.item));
    const pocketTotalCells = pocketSpec.cols * pocketSpec.rows;

    const placedChestItems = ensureItemsPlacedInGrid(chest.gridCols, chest.gridRows, chest.items);
    const chestTotalUnits = countChestTotalItems(chest);
    const chestUsedCells = countChestUsedCells(chest);
    const chestTotalCells = getChestTotalCells(chest);
    const chestPct = Math.min(100, Math.round((chestUsedCells / Math.max(1, chestTotalCells)) * 100));

    const hasQuickResources = eq.bagItems.some(
      (item) => item.category === 'resource' || item.category === 'consumable'
    );

    const pocketTabsHtml = BAG_POCKETS.map((p) => {
      const entries = getBagItemsByPocket(eq, p.id);
      const count = entries.reduce((sum, e) => sum + getItemQty(e.item), 0);
      const isActive = p.id === this.activePocket;
      return `
        <button
          type="button"
          class="world-bag-pocket-tab ${isActive ? 'is-active' : ''}"
          data-bag-pocket="${p.id}"
          title="${escapeHtml(p.label)} (${p.cols}×${p.rows}) · ${escapeHtml(p.description)}"
        >
          <span class="world-bag-pocket-tab-icon">${POCKET_ICONS[p.id]}</span>
          <span class="world-bag-pocket-tab-label">${escapeHtml(p.shortLabel)}</span>
          ${count > 0 ? `<span class="world-bag-pocket-tab-count">${count}</span>` : ''}
        </button>
      `;
    }).join('');

    const bagCellsHtml = this.renderGridCells('bag', pocketSpec.cols, pocketSpec.rows);
    const bagItemsHtml = pocketEntries
      .map(({ item, bagIndex }) => this.renderSpatialItemBlock(item, 'bag', bagIndex, false))
      .join('');

    const normalizedQuery = this.searchQuery.trim().toLowerCase();
    const chestCellsHtml = this.renderGridCells('chest', chest.gridCols, chest.gridRows);
    const chestItemsHtml = placedChestItems
      .map((item, chestIndex) => {
        const matchesFilter =
          (this.activeFilter === 'all' || item.category === this.activeFilter) &&
          (!normalizedQuery ||
            item.name.toLowerCase().includes(normalizedQuery) ||
            item.description.toLowerCase().includes(normalizedQuery));
        return this.renderSpatialItemBlock(item, 'chest', chestIndex, !matchesFilter);
      })
      .join('');

    const filtersHtml = FILTER_TABS.map(
      (tab) => `
        <button
          type="button"
          class="world-chest-filter-btn ${this.activeFilter === tab.id ? 'is-active' : ''}"
          data-chest-filter="${tab.id}"
        >
          <span>${tab.icon}</span>
          <span>${tab.label}</span>
        </button>
      `
    ).join('');

    const transferBarHtml = this.renderTransferCounterBar(eq, chest);

    this.opts.host.classList.remove('hidden');
    this.opts.host.innerHTML = `
      <div class="world-chest-backdrop" data-chest-backdrop>
        <div class="world-chest-layout" role="dialog" aria-modal="true" aria-label="${escapeHtml(chest.label)}">
          <!-- Panel Izquierdo (1/3): Mochila de 4 Bolsillos -->
          <section class="world-chest-panel world-chest-panel-bag" data-drop-zone="bag" aria-label="Mochila del jugador">
            ${renderBotanicalCornerSvg('left', false)}
            ${renderBotanicalCornerSvg('right', true)}

            <!-- Cabecera unificada de 2 niveles (misma altura exacta que la del Cofre) -->
            <div class="world-wood-header-block">
              <header class="world-wood-header-row">
                <div class="world-chest-title-group">
                  <div class="world-wood-icon-tile">
                    <img
                      class="world-wood-icon-img"
                      src="${BAG_CLOSED_SPRITE_URL}"
                      alt=""
                      aria-hidden="true"
                    />
                  </div>
                  <div class="world-chest-title-col">
                    <h2 class="world-chest-title">Mochila de ${escapeHtml(this.opts.getPlayerName())}</h2>
                    <p class="world-chest-sub">
                      <strong>${escapeHtml(pocketSpec.label)}</strong> · ${pocketUsedCells}/${pocketTotalCells} casilleros (${pocketSpec.cols}×${pocketSpec.rows})
                    </p>
                    <p class="world-bag-pocket-desc">${escapeHtml(pocketSpec.description)}</p>
                  </div>
                </div>
              </header>

              <div class="world-wood-subbar world-bag-pocket-tabs" role="tablist" aria-label="Bolsillos de la mochila">
                ${pocketTabsHtml}
              </div>
            </div>

            <!-- Interior Pergamino con ilustración del bolso abierto detrás de la cuadrícula -->
            <div class="world-parchment-stage world-bag-parchment-stage">
              <img
                class="world-bag-backdrop-art"
                src="${escapeHtml(pocketSpec.spriteUrl)}"
                alt="${escapeHtml(pocketSpec.label)}"
                aria-hidden="true"
              />
              <div class="world-spatial-tray is-bag-tray">
                <div
                  class="world-spatial-grid is-bag"
                  style="--grid-cols:${pocketSpec.cols};--grid-rows:${pocketSpec.rows};"
                  data-grid-board="bag"
                >
                  ${bagCellsHtml}
                  ${bagItemsHtml}
                </div>
              </div>
              ${
                pocketEntries.length === 0
                  ? `<div class="world-grid-empty-hint">Bolsillo vacío · Los objetos compatibles se organizan aquí automáticamente.</div>`
                  : ''
              }
            </div>

            <footer class="world-wood-footer-bar">
              <button
                type="button"
                class="world-wood-gold-btn"
                data-chest-deposit-resources
                ${hasQuickResources ? '' : 'disabled'}
                title="Deposita recursos y cosechas en el cofre dejando herramientas y semillas en la mochila"
              >
                Guardar recursos →
              </button>
              <span class="world-wood-foot-hint">Arrastrá = todo · Clic = elegir cantidad</span>
            </footer>
          </section>

          <!-- Panel Derecho (2/3): Cofre Espacial 12×8 -->
          <section class="world-chest-panel world-chest-panel-storage" data-drop-zone="chest" aria-label="${escapeHtml(chest.label)}">
            ${renderBotanicalCornerSvg('right', false)}

            <!-- Cabecera unificada de 2 niveles (misma altura exacta que la de la Mochila) -->
            <div class="world-wood-header-block">
              <header class="world-wood-header-row">
                <div class="world-chest-title-group">
                  <div class="world-wood-icon-tile">
                    <img
                      class="world-wood-icon-img"
                      src="./assets/library/estructuras/struct-chest-wood-mossy.png"
                      alt=""
                      aria-hidden="true"
                    />
                  </div>
                  <div class="world-chest-title-col">
                    <div class="world-chest-title-row">
                      <h2 class="world-chest-title">${escapeHtml(chest.label)}</h2>
                      <span class="world-chest-capacity-pill ${chestPct >= 90 ? 'is-near-full' : ''}">
                        ${chestTotalUnits} ítems · ${chestUsedCells}/${chestTotalCells} casilleros
                      </span>
                    </div>
                    <div class="world-chest-capacity-bar" aria-hidden="true">
                      <div class="world-chest-capacity-fill" style="width:${chestPct}%"></div>
                    </div>
                  </div>
                </div>

                <div class="world-chest-head-controls">
                  <button
                    type="button"
                    class="world-wood-dark-btn"
                    data-chest-sort
                    ${chest.items.length > 1 ? '' : 'disabled'}
                    title="Ordenar y compactar stacks en la cuadrícula del cofre"
                  >
                    ↕ Ordenar
                  </button>
                  <button
                    type="button"
                    class="world-wood-close-btn"
                    data-chest-close
                    aria-label="Cerrar cofre"
                    title="Cerrar (Esc)"
                  >
                    ✕
                  </button>
                </div>
              </header>

              <div class="world-wood-subbar world-chest-toolbar">
                <div class="world-chest-filters">${filtersHtml}</div>
                <input
                  type="search"
                  class="world-chest-search"
                  data-chest-search
                  placeholder="🔍 Resaltar ítem en el cofre..."
                  value="${escapeHtml(this.searchQuery)}"
                  aria-label="Buscar ítem en el cofre"
                />
              </div>
            </div>

            <div class="world-chest-notice ${this.statusNotice ? '' : 'hidden'}" data-chest-notice>
              ${escapeHtml(this.statusNotice)}
            </div>

            ${transferBarHtml}

            <!-- Interior Pergamino con ilustración del cofre abierto detrás de la cuadrícula 12×8 -->
            <div class="world-parchment-stage world-chest-parchment-stage">
              <img
                class="world-chest-backdrop-art"
                src="./assets/ui/cofre/chest-interior-bg.jpg"
                alt=""
                aria-hidden="true"
              />
              <div class="world-spatial-tray is-chest-tray">
                <div
                  class="world-spatial-grid is-chest"
                  style="--grid-cols:${chest.gridCols};--grid-rows:${chest.gridRows};"
                  data-grid-board="chest"
                >
                  ${chestCellsHtml}
                  ${chestItemsHtml}
                </div>
              </div>
              ${
                chest.items.length === 0
                  ? `<div class="world-grid-empty-hint">
                       Arrastrá cualquier grupo de tu mochila hacia la cuadrícula (${chest.gridCols}×${chest.gridRows}) o hacé clic en un objeto para mover una cantidad exacta.
                     </div>`
                  : ''
              }
            </div>

            <footer class="world-wood-footer-bar">
              <span class="world-wood-foot-hint">
                Cuadrícula ${chest.gridCols}×${chest.gridRows} · Arrastrar: mueve el grupo completo (o reordena) · Clic simple: abre contador de cantidad · Guardado persistente
              </span>
            </footer>
          </section>
        </div>
      </div>
    `;

    this.bindEvents();
  }

  private renderGridCells(side: 'bag' | 'chest', cols: number, rows: number): string {
    const parts: string[] = [];
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        parts.push(
          `<div class="world-spatial-cell" style="grid-column:${x + 1};grid-row:${y + 1};" data-grid-cell="${side}:${x}:${y}"></div>`
        );
      }
    }
    return parts.join('');
  }

  private renderSpatialItemBlock(
    item: InventoryItemDefinition,
    side: 'bag' | 'chest',
    index: number,
    dimmed: boolean
  ): string {
    const { w, h } = getItemGridSize(item);
    const gx = item.gridX ?? 0;
    const gy = item.gridY ?? 0;
    const qty = getItemQty(item);
    const maxStack = getItemMaxStack(item);
    const isSelected =
      this.selectedTransfer?.side === side && this.selectedTransfer?.index === index;
    const stars = item.rarityTier && item.rarityTier > 1 ? ` · ${formatRarityStars(item.rarityTier)}` : '';
    const tooltip = `${item.name} (${w}×${h}${item.stackable ? ` · ${qty}/${maxStack}` : ''})${stars}\n${item.description}\nClic: elegir cantidad · Arrastrar: mover grupo entero`;

    const classes = [
      'world-spatial-item',
      `is-cat-${item.category}`,
      w >= 2 ? 'is-wide' : '',
      h >= 2 ? 'is-tall' : '',
      isSelected ? 'is-selected' : '',
      dimmed ? 'is-dimmed' : '',
    ]
      .filter(Boolean)
      .join(' ');

    // Guía de estilo UI §3: mostrar solo ícono nítido + badge numérico pequeño en la esquina (sin textos recortados)
    return `
      <div
        class="${classes}"
        style="grid-column:${gx + 1} / span ${w};grid-row:${gy + 1} / span ${h};"
        draggable="true"
        data-spatial-item="${side}:${index}"
        data-item-gx="${gx}"
        data-item-gy="${gy}"
        title="${escapeHtml(tooltip)}"
      >
        <span class="world-spatial-item-icon" aria-hidden="true">${escapeHtml(item.icon)}</span>
        ${
          qty > 1 || item.stackable
            ? `<span class="world-spatial-item-qty">×${qty}</span>`
            : ''
        }
        <span class="world-spatial-item-dim">${w}×${h}</span>
      </div>
    `;
  }

  private renderTransferCounterBar(
    eq: PlayerEquipmentState,
    chest: ChestStorageState
  ): string {
    if (!this.selectedTransfer) return '';
    const { side, index, qty } = this.selectedTransfer;
    const item = side === 'bag' ? eq.bagItems[index] : chest.items[index];
    if (!item) return '';

    const maxQty = getItemQty(item);
    const { w, h } = getItemGridSize(item);
    const targetPocket = getBagPocketSpec(resolveItemBagPocket(item));
    const directionLabel =
      side === 'bag'
        ? `Mover al Cofre →`
        : `← Mover a Mochila (${targetPocket.shortLabel})`;

    return `
      <div class="world-transfer-counter" data-transfer-counter role="region" aria-label="Selector de cantidad a mover">
        <div class="world-transfer-counter-info">
          <span class="world-transfer-counter-icon">${escapeHtml(item.icon)}</span>
          <div>
            <strong>${escapeHtml(item.name)}</strong>
            <span class="world-transfer-counter-meta">${w}×${h} · Disponible: ${maxQty}</span>
          </div>
        </div>
        <div class="world-transfer-counter-controls">
          <button type="button" class="world-wood-dark-btn is-compact" data-tc-step="-1" ${qty <= 1 ? 'disabled' : ''}>−</button>
          <input
            type="range"
            class="world-transfer-slider"
            data-tc-range
            min="1"
            max="${maxQty}"
            value="${qty}"
            ${maxQty <= 1 ? 'disabled' : ''}
          />
          <input
            type="number"
            class="world-transfer-input"
            data-tc-input
            min="1"
            max="${maxQty}"
            value="${qty}"
          />
          <button type="button" class="world-wood-dark-btn is-compact" data-tc-step="1" ${qty >= maxQty ? 'disabled' : ''}>+</button>
          ${
            maxQty > 1
              ? `<button type="button" class="world-wood-dark-btn is-compact" data-tc-max>Todo (${maxQty})</button>`
              : ''
          }
          <button type="button" class="world-wood-gold-btn is-compact" data-tc-confirm>
            ${escapeHtml(directionLabel)} (${qty})
          </button>
          <button type="button" class="world-wood-dark-btn is-compact" data-tc-cancel title="Cancelar">✕</button>
        </div>
      </div>
    `;
  }

  private bindEvents(): void {
    const root = this.opts.host;

    root.querySelector<HTMLElement>('[data-chest-backdrop]')?.addEventListener('click', (event) => {
      if (event.target === event.currentTarget) {
        this.close(true);
      }
    });

    root.querySelector<HTMLButtonElement>('[data-chest-close]')?.addEventListener('click', () => {
      this.close(true);
    });

    root
      .querySelector<HTMLButtonElement>('[data-chest-deposit-resources]')
      ?.addEventListener('click', () => {
        this.selectedTransfer = null;
        this.opts.onDepositAllResources();
      });

    root.querySelector<HTMLButtonElement>('[data-chest-sort]')?.addEventListener('click', () => {
      this.selectedTransfer = null;
      this.opts.onSortChest();
    });

    root.querySelectorAll<HTMLButtonElement>('[data-bag-pocket]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPocket = btn.dataset.bagPocket as BagPocketId | undefined;
        if (!nextPocket || nextPocket === this.activePocket) return;
        this.activePocket = nextPocket;
        if (this.selectedTransfer?.side === 'bag') {
          this.selectedTransfer = null;
        }
        this.render();
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-chest-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.chestFilter as ChestFilterId | undefined;
        if (!next) return;
        this.activeFilter = next;
        this.render();
      });
    });

    root.querySelector<HTMLInputElement>('[data-chest-search]')?.addEventListener('input', (e) => {
      this.searchQuery = (e.currentTarget as HTMLInputElement).value;
      this.refresh();
    });

    root.querySelectorAll<HTMLElement>('[data-spatial-item]').forEach((el) => {
      const [sideRaw, idxRaw] = (el.dataset.spatialItem ?? '').split(':');
      const side = sideRaw as 'bag' | 'chest';
      const index = Number(idxRaw);
      if (!Number.isInteger(index)) return;

      el.addEventListener('click', (event) => {
        event.stopPropagation();
        const eq = this.opts.getEquipmentState();
        const chest = this.opts.getActiveChest();
        const item = side === 'bag' ? eq.bagItems[index] : chest?.items[index];
        if (!item) return;

        if (this.selectedTransfer?.side === side && this.selectedTransfer?.index === index) {
          this.selectedTransfer = null;
        } else {
          const available = getItemQty(item);
          this.selectedTransfer = {
            side,
            index,
            qty: available > 1 ? Math.ceil(available / 2) : 1,
          };
        }
        this.render();
      });

      el.addEventListener('dragstart', (event) => {
        this.dragSource = { side, index };
        el.classList.add('is-dragging');
        event.dataTransfer?.setData('text/plain', `${side}:${index}`);
      });

      el.addEventListener('dragend', () => {
        el.classList.remove('is-dragging');
        this.dragSource = null;
        root
          .querySelectorAll<HTMLElement>('.is-drop-active, .is-cell-hover')
          .forEach((node) => node.classList.remove('is-drop-active', 'is-cell-hover'));
      });

      el.addEventListener('dragover', (event) => {
        if (!this.dragSource) return;
        event.preventDefault();
      });

      el.addEventListener('drop', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const gx = Number(el.dataset.itemGx);
        const gy = Number(el.dataset.itemGy);
        this.handleDropOnTarget(
          side,
          Number.isInteger(gx) && Number.isInteger(gy) ? { x: gx, y: gy } : undefined
        );
      });
    });

    root.querySelectorAll<HTMLElement>('[data-grid-cell]').forEach((cell) => {
      const [sideRaw, xRaw, yRaw] = (cell.dataset.gridCell ?? '').split(':');
      const targetSide = sideRaw as 'bag' | 'chest';
      const tx = Number(xRaw);
      const ty = Number(yRaw);

      cell.addEventListener('dragover', (event) => {
        if (!this.dragSource) return;
        event.preventDefault();
        cell.classList.add('is-cell-hover');
      });

      cell.addEventListener('dragleave', () => {
        cell.classList.remove('is-cell-hover');
      });

      cell.addEventListener('drop', (event) => {
        event.preventDefault();
        event.stopPropagation();
        cell.classList.remove('is-cell-hover');
        this.handleDropOnTarget(targetSide, { x: tx, y: ty });
      });
    });

    root.querySelectorAll<HTMLElement>('[data-drop-zone]').forEach((zone) => {
      const targetSide = zone.dataset.dropZone as 'bag' | 'chest';
      zone.addEventListener('dragover', (event) => {
        if (!this.dragSource || this.dragSource.side === targetSide) return;
        event.preventDefault();
        zone.classList.add('is-drop-active');
      });
      zone.addEventListener('dragleave', () => {
        zone.classList.remove('is-drop-active');
      });
      zone.addEventListener('drop', (event) => {
        event.preventDefault();
        zone.classList.remove('is-drop-active');
        this.handleDropOnTarget(targetSide);
      });
    });

    const counterEl = root.querySelector<HTMLElement>('[data-transfer-counter]');
    if (counterEl && this.selectedTransfer) {
      const sel = this.selectedTransfer;
      const eq = this.opts.getEquipmentState();
      const chest = this.opts.getActiveChest();
      const item = sel.side === 'bag' ? eq.bagItems[sel.index] : chest?.items[sel.index];
      const maxQty = item ? getItemQty(item) : 1;

      const updateQty = (nextVal: number): void => {
        sel.qty = Math.max(1, Math.min(maxQty, Math.floor(nextVal) || 1));
        this.render();
      };

      counterEl.querySelectorAll<HTMLButtonElement>('[data-tc-step]').forEach((btn) => {
        btn.addEventListener('click', () => {
          updateQty(sel.qty + Number(btn.dataset.tcStep));
        });
      });

      counterEl.querySelector<HTMLInputElement>('[data-tc-range]')?.addEventListener('input', (e) => {
        sel.qty = Math.max(1, Math.min(maxQty, Number((e.currentTarget as HTMLInputElement).value) || 1));
        const numInput = counterEl.querySelector<HTMLInputElement>('[data-tc-input]');
        const confirmBtn = counterEl.querySelector<HTMLButtonElement>('[data-tc-confirm]');
        if (numInput) numInput.value = String(sel.qty);
        if (confirmBtn) {
          confirmBtn.textContent = confirmBtn.textContent?.replace(/\(\d+\)$/, `(${sel.qty})`) ?? '';
        }
      });

      counterEl.querySelector<HTMLInputElement>('[data-tc-input]')?.addEventListener('change', (e) => {
        updateQty(Number((e.currentTarget as HTMLInputElement).value));
      });

      counterEl.querySelector<HTMLButtonElement>('[data-tc-max]')?.addEventListener('click', () => {
        updateQty(maxQty);
      });

      counterEl.querySelector<HTMLButtonElement>('[data-tc-cancel]')?.addEventListener('click', () => {
        this.selectedTransfer = null;
        this.render();
      });

      counterEl.querySelector<HTMLButtonElement>('[data-tc-confirm]')?.addEventListener('click', () => {
        const chosenQty = sel.qty;
        const chosenSide = sel.side;
        const chosenIndex = sel.index;
        this.selectedTransfer = null;
        if (chosenSide === 'bag') {
          this.opts.onDepositBagItem(chosenIndex, chosenQty);
        } else {
          const landedPocket = this.opts.onWithdrawChestItem(chosenIndex, chosenQty);
          if (landedPocket) {
            this.activePocket = landedPocket;
            this.refresh();
          }
        }
      });
    }
  }

  private handleDropOnTarget(
    targetSide: 'bag' | 'chest',
    cellPos?: { x: number; y: number }
  ): void {
    const src = this.dragSource;
    this.dragSource = null;
    if (!src) return;

    this.selectedTransfer = null;

    if (src.side === 'bag' && targetSide === 'chest') {
      this.opts.onDepositBagItem(src.index, undefined, cellPos);
      return;
    }

    if (src.side === 'chest' && targetSide === 'bag') {
      const chest = this.opts.getActiveChest();
      const draggedItem = chest?.items[src.index];
      const expectedPocket = draggedItem ? resolveItemBagPocket(draggedItem) : null;
      const preferredPos = expectedPocket === this.activePocket ? cellPos : undefined;
      const landedPocket = this.opts.onWithdrawChestItem(src.index, undefined, preferredPos);
      if (landedPocket && landedPocket !== this.activePocket) {
        this.activePocket = landedPocket;
        this.refresh();
      }
      return;
    }

    if (src.side === 'chest' && targetSide === 'chest' && cellPos) {
      this.opts.onMoveChestItem(src.index, cellPos.x, cellPos.y);
      return;
    }

    if (src.side === 'bag' && targetSide === 'bag' && cellPos) {
      this.opts.onMoveBagItem(src.index, cellPos.x, cellPos.y);
    }
  }
}
