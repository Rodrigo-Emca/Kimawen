import {
  getBagItemsByPocket,
  getItemQty,
  type InventoryItemDefinition,
  type PlayerEquipmentState,
} from '../../core/characters/equipment';
import {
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

/**
 * Modal dual espacial de almacenamiento (#022):
 * - Izquierda (1/3): Mochila gastada de 4 bolsillos auto-organizados (arte Soft Pixel Art dinámico
 *   que abre cada bolsillo) + cuadrícula sutil por bolsillo.
 * - Derecha (2/3 centrado): Cofre en cuadrícula espacial (12×8 = 96 casilleros · ~500 ítems mixtos).
 * - Interacción:
 *   · Arrastrar (Drag & Drop): mueve el grupo entero (al otro inventario o reubica/fusiona dentro de la misma cuadrícula).
 *   · Clic simple: abre el selector de cantidad para transferir exactamente las unidades elegidas.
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
      .map(({ item, bagIndex }) =>
        this.renderSpatialItemBlock(item, 'bag', bagIndex, false)
      )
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
            <header class="world-chest-panel-head">
              <div class="world-chest-title-group">
                <img
                  class="world-bag-satchel-art"
                  src="${escapeHtml(pocketSpec.spriteUrl)}"
                  alt="${escapeHtml(pocketSpec.label)}"
                />
                <div class="world-chest-title-col">
                  <h2 class="world-chest-title">Mochila de ${escapeHtml(this.opts.getPlayerName())}</h2>
                  <p class="world-chest-sub">
                    <strong>${escapeHtml(pocketSpec.label)}</strong> · ${pocketUsedCells}/${pocketTotalCells} casilleros (${pocketSpec.cols}×${pocketSpec.rows})
                  </p>
                  <p class="world-bag-pocket-desc">${escapeHtml(pocketSpec.description)}</p>
                </div>
              </div>
            </header>

            <div class="world-bag-pocket-tabs" role="tablist" aria-label="Bolsillos de la mochila">
              ${pocketTabsHtml}
            </div>

            <div class="world-bag-grid-stage">
              <div
                class="world-spatial-grid is-bag"
                style="--grid-cols:${pocketSpec.cols};--grid-rows:${pocketSpec.rows};"
                data-grid-board="bag"
              >
                ${bagCellsHtml}
                ${bagItemsHtml}
              </div>
              ${
                pocketEntries.length === 0
                  ? `<div class="world-grid-empty-hint">Este bolsillo está vacío. Los objetos compatibles se organizan aquí automáticamente.</div>`
                  : ''
              }
            </div>

            <div class="world-bag-quick-bar">
              <button
                type="button"
                class="world-chest-action-pill"
                data-chest-deposit-resources
                ${hasQuickResources ? '' : 'disabled'}
                title="Deposita recursos y cosechas en el cofre dejando herramientas y semillas en la mochila"
              >
                Guardar recursos →
              </button>
              <span class="world-bag-quick-hint">Arrastrá = todo · Clic = elegir cantidad</span>
            </div>
          </section>

          <!-- Panel Derecho (2/3): Cofre Espacial 12×8 -->
          <section class="world-chest-panel world-chest-panel-storage" data-drop-zone="chest" aria-label="${escapeHtml(chest.label)}">
            <header class="world-chest-panel-head world-chest-storage-head">
              <div class="world-chest-title-group">
                <img
                  class="world-chest-sprite-thumb"
                  src="./assets/library/estructuras/struct-chest-wood-mossy.png"
                  alt=""
                  aria-hidden="true"
                />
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
                  class="world-chest-action-pill"
                  data-chest-sort
                  ${chest.items.length > 1 ? '' : 'disabled'}
                  title="Ordenar y compactar stacks en la cuadrícula del cofre"
                >
                  ↕ Ordenar
                </button>
                <button
                  type="button"
                  class="world-chest-close-btn"
                  data-chest-close
                  aria-label="Cerrar cofre"
                  title="Cerrar (Esc)"
                >
                  ✕
                </button>
              </div>
            </header>

            <div class="world-chest-toolbar">
              <div class="world-chest-filters">${filtersHtml}</div>
              <input
                type="search"
                class="world-chest-search"
                data-chest-search
                placeholder="Resaltar ítem en el cofre..."
                value="${escapeHtml(this.searchQuery)}"
                aria-label="Buscar ítem en el cofre"
              />
            </div>

            <div class="world-chest-notice ${this.statusNotice ? '' : 'hidden'}" data-chest-notice>
              ${escapeHtml(this.statusNotice)}
            </div>

            ${transferBarHtml}

            <div class="world-chest-grid-scroll is-spatial">
              <div
                class="world-spatial-grid is-chest"
                style="--grid-cols:${chest.gridCols};--grid-rows:${chest.gridRows};"
                data-grid-board="chest"
              >
                ${chestCellsHtml}
                ${chestItemsHtml}
              </div>
              ${
                chest.items.length === 0
                  ? `<div class="world-grid-empty-hint">
                       Arrastrá cualquier grupo de tu mochila hacia la cuadrícula (${chest.gridCols}×${chest.gridRows}) o hacé clic en un objeto para mover una cantidad exacta.
                     </div>`
                  : ''
              }
            </div>

            <footer class="world-chest-panel-foot">
              Cuadrícula ${chest.gridCols}×${chest.gridRows} · Arrastrar: mueve el grupo completo (o reordena dentro de la cuadrícula) · Clic simple: abre contador de cantidad · Guardado persistente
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
          w >= 2 || h >= 2
            ? `<span class="world-spatial-item-label">${escapeHtml(item.name)}</span>`
            : ''
        }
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
          <button type="button" class="world-chest-mini-btn" data-tc-step="-1" ${qty <= 1 ? 'disabled' : ''}>−</button>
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
          <button type="button" class="world-chest-mini-btn" data-tc-step="1" ${qty >= maxQty ? 'disabled' : ''}>+</button>
          ${
            maxQty > 1
              ? `<button type="button" class="world-chest-mini-btn" data-tc-max>Todo (${maxQty})</button>`
              : ''
          }
          <button type="button" class="world-chest-mini-btn is-primary" data-tc-confirm>
            ${escapeHtml(directionLabel)} (${qty})
          </button>
          <button type="button" class="world-chest-mini-btn" data-tc-cancel title="Cancelar">✕</button>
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

    // Cambio de bolsillo en la mochila (actualiza el arte del bolso abierto y la cuadrícula)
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

    // Filtros del cofre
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

    // Clic simple en un bloque de ítem => abre el contador de cantidad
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

      // Drag & Drop (mueve el grupo entero)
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

      // Permitir soltar encima de otro ítem (para fusionar stacks o transferir)
      el.addEventListener('dragover', (event) => {
        if (!this.dragSource) return;
        event.preventDefault();
      });

      el.addEventListener('drop', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const gx = Number(el.dataset.itemGx);
        const gy = Number(el.dataset.itemGy);
        this.handleDropOnTarget(side, Number.isInteger(gx) && Number.isInteger(gy) ? { x: gx, y: gy } : undefined);
      });
    });

    // Celdas de la cuadrícula como destinos exactos de Drag & Drop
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

    // Drop general sobre el panel completo (auto-ubica en el primer espacio libre)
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

    // Eventos del contador de transferencia al clic simple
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
      // Arrastrar de Mochila -> Cofre mueve el grupo entero
      this.opts.onDepositBagItem(src.index, undefined, cellPos);
      return;
    }

    if (src.side === 'chest' && targetSide === 'bag') {
      // Arrastrar de Cofre -> Mochila mueve el grupo entero al bolsillo correspondiente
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
