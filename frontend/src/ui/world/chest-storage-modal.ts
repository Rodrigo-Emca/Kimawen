import {
  getBagCapacity,
  getItemQty,
  type InventoryItemDefinition,
  type PlayerEquipmentState,
} from '../../core/characters';
import {
  countChestTotalItems,
  formatRarityStars,
  type ChestStorageState,
} from '../../core/gameplay';

type ChestFilterId = 'all' | 'resource' | 'seed' | 'consumable' | 'equipment';

export interface ChestStorageModalOptions {
  readonly host: HTMLElement;
  readonly getPlayerName: () => string;
  readonly getEquipmentState: () => PlayerEquipmentState;
  readonly getActiveChest: () => ChestStorageState | null;
  readonly onDepositBagItem: (bagIndex: number, qty?: number) => void;
  readonly onWithdrawChestItem: (chestIndex: number, qty?: number) => void;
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

const CATEGORY_LABELS: Record<InventoryItemDefinition['category'], string> = {
  resource: 'Recurso',
  seed: 'Semilla',
  consumable: 'Cosecha / Consumo',
  equipment: 'Herramienta / Equipo',
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Modal dual de almacenamiento:
 * - Izquierda (~1/3): Mochila del jugador para depositar rápido hacia el cofre.
 * - Derecha (~2/3): Cofre persistente (hasta 500 ítems) con filtros, búsqueda, orden y retiro.
 * Soporta clic directo (stack completo), botón `1` / `Shift+Clic` (1 unidad) y Drag & Drop.
 */
export class ChestStorageModal {
  private readonly opts: ChestStorageModalOptions;
  private openFlag = false;
  private activeFilter: ChestFilterId = 'all';
  private searchQuery = '';
  private statusNotice = '';
  private dragSource: { side: 'bag' | 'chest'; index: number } | null = null;

  constructor(opts: ChestStorageModalOptions) {
    this.opts = opts;
  }

  public isOpen(): boolean {
    return this.openFlag;
  }

  public open(): void {
    this.openFlag = true;
    this.activeFilter = 'all';
    this.searchQuery = '';
    this.statusNotice = '';
    this.render();
  }

  public close(notify = true): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.dragSource = null;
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

  private render(): void {
    const chest = this.opts.getActiveChest();
    if (!chest) {
      this.close(false);
      return;
    }

    const eq = this.opts.getEquipmentState();
    const bagCap = getBagCapacity(eq);
    const bagUsed = eq.bagItems.length;
    const chestTotal = countChestTotalItems(chest);
    const chestPct = Math.min(100, Math.round((chestTotal / Math.max(1, chest.capacityItems)) * 100));
    const hasQuickResources = eq.bagItems.some(
      (item) => item.category === 'resource' || item.category === 'consumable'
    );

    const normalizedQuery = this.searchQuery.trim().toLowerCase();
    const filteredChestEntries = chest.items
      .map((item, chestIndex) => ({ item, chestIndex }))
      .filter(({ item }) => {
        if (this.activeFilter !== 'all' && item.category !== this.activeFilter) return false;
        if (!normalizedQuery) return true;
        return (
          item.name.toLowerCase().includes(normalizedQuery) ||
          item.description.toLowerCase().includes(normalizedQuery)
        );
      });

    const bagListHtml =
      eq.bagItems.length > 0
        ? eq.bagItems
            .map((item, idx) => this.renderBagItemRow(item, idx))
            .join('')
        : `<div class="world-chest-empty">
             <span class="world-chest-empty-icon">🎒</span>
             <p>Tu mochila está vacía.</p>
             <small>Hacé clic en cualquier objeto del cofre para traerlo a tu mochila.</small>
           </div>`;

    const chestGridHtml =
      filteredChestEntries.length > 0
        ? filteredChestEntries
            .map(({ item, chestIndex }) => this.renderChestItemCard(item, chestIndex))
            .join('')
        : chest.items.length === 0
          ? `<div class="world-chest-empty">
               <img
                 class="world-chest-empty-sprite"
                 src="./assets/library/estructuras/struct-chest-wood-mossy.png"
                 alt=""
                 aria-hidden="true"
               />
               <p>El cofre todavía está vacío.</p>
               <small>Hacé clic en un ítem de tu mochila (o arrastralo hacia aquí) para guardarlo hasta 500 unidades.</small>
             </div>`
          : `<div class="world-chest-empty">
               <span class="world-chest-empty-icon">🔍</span>
               <p>No hay ítems que coincidan con el filtro.</p>
               <small>Probá elegir «Todos» o limpiar la búsqueda.</small>
             </div>`;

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

    this.opts.host.classList.remove('hidden');
    this.opts.host.innerHTML = `
      <div class="world-chest-backdrop" data-chest-backdrop>
        <div class="world-chest-layout" role="dialog" aria-modal="true" aria-label="${escapeHtml(chest.label)}">
          <!-- Panel Izquierdo (1/3): Mochila del Jugador -->
          <section class="world-chest-panel world-chest-panel-bag" data-drop-zone="bag" aria-label="Mochila del jugador">
            <header class="world-chest-panel-head">
              <div class="world-chest-title-group">
                <span class="world-chest-head-emoji" aria-hidden="true">🎒</span>
                <div>
                  <h2 class="world-chest-title">Mochila de ${escapeHtml(this.opts.getPlayerName())}</h2>
                  <p class="world-chest-sub">${bagUsed} / ${bagCap} huecos ocupados</p>
                </div>
              </div>
              <button
                type="button"
                class="world-chest-action-pill"
                data-chest-deposit-resources
                ${hasQuickResources ? '' : 'disabled'}
                title="Deposita de una vez troncos, piedras, fibras y cosechas en el cofre"
              >
                Guardar recursos →
              </button>
            </header>

            <div class="world-chest-bag-list">
              ${bagListHtml}
            </div>

            <footer class="world-chest-panel-foot">
              Clic o arrastrar → guarda en el cofre · <strong>+1</strong> o <strong>Shift+Clic</strong> mueve de a 1
            </footer>
          </section>

          <!-- Panel Derecho (2/3): Cofre Persistente -->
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
                    <span class="world-chest-capacity-pill ${chestPct >= 95 ? 'is-near-full' : ''}">
                      ${chestTotal} / ${chest.capacityItems} ítems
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
                  title="Ordenar y agrupar stacks repetidos en el cofre"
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
                placeholder="Buscar ítem en el cofre..."
                value="${escapeHtml(this.searchQuery)}"
                aria-label="Buscar ítem en el cofre"
              />
            </div>

            <div class="world-chest-notice ${this.statusNotice ? '' : 'hidden'}" data-chest-notice>
              ${escapeHtml(this.statusNotice)}
            </div>

            <div class="world-chest-grid-scroll">
              <div class="world-chest-grid">
                ${chestGridHtml}
              </div>
            </div>

            <footer class="world-chest-panel-foot">
              Clic o arrastrar ← retira a tu mochila · <strong>← 1</strong> o <strong>Shift+Clic</strong> retira 1 unidad · Almacenamiento persistente
            </footer>
          </section>
        </div>
      </div>
    `;

    this.bindEvents();
  }

  private renderBagItemRow(item: InventoryItemDefinition, bagIndex: number): string {
    const qty = getItemQty(item);
    const stars = item.rarityTier && item.rarityTier > 1 ? ` ${formatRarityStars(item.rarityTier)}` : '';
    const catLabel = CATEGORY_LABELS[item.category] ?? item.category;

    return `
      <div
        class="world-chest-bag-row"
        draggable="true"
        data-drag-side="bag"
        data-drag-index="${bagIndex}"
        data-bag-deposit-all="${bagIndex}"
        title="${escapeHtml(item.description)}"
      >
        <div class="world-chest-item-icon">${escapeHtml(item.icon)}</div>
        <div class="world-chest-item-meta">
          <div class="world-chest-item-name">
            <span>${escapeHtml(item.name)}</span>
            ${qty > 1 ? `<span class="world-chest-qty-badge">×${qty}</span>` : ''}
          </div>
          <div class="world-chest-item-sub">${escapeHtml(catLabel)}${escapeHtml(stars)}</div>
        </div>
        <div class="world-chest-row-actions">
          ${
            qty > 1
              ? `<button
                   type="button"
                   class="world-chest-mini-btn"
                   data-bag-deposit-one="${bagIndex}"
                   title="Guardar 1 unidad en el cofre"
                 >+1</button>`
              : ''
          }
          <button
            type="button"
            class="world-chest-mini-btn is-primary"
            data-bag-deposit-btn="${bagIndex}"
            title="Guardar todo este stack en el cofre"
          >→</button>
        </div>
      </div>
    `;
  }

  private renderChestItemCard(item: InventoryItemDefinition, chestIndex: number): string {
    const qty = getItemQty(item);
    const stars = item.rarityTier && item.rarityTier > 1 ? formatRarityStars(item.rarityTier) : '';
    const catLabel = CATEGORY_LABELS[item.category] ?? item.category;

    return `
      <div
        class="world-chest-card"
        draggable="true"
        data-drag-side="chest"
        data-drag-index="${chestIndex}"
        data-chest-withdraw-all="${chestIndex}"
        title="${escapeHtml(item.description)}"
      >
        <div class="world-chest-card-top">
          <span class="world-chest-card-icon">${escapeHtml(item.icon)}</span>
          <span class="world-chest-qty-badge is-large">×${qty}</span>
        </div>
        <div class="world-chest-card-name">${escapeHtml(item.name)}</div>
        <div class="world-chest-card-meta">
          <span>${escapeHtml(catLabel)}</span>
          ${stars ? `<span class="world-chest-card-stars">${escapeHtml(stars)}</span>` : ''}
        </div>
        <div class="world-chest-card-actions">
          ${
            qty > 1
              ? `<button
                   type="button"
                   class="world-chest-mini-btn"
                   data-chest-withdraw-one="${chestIndex}"
                   title="Retirar 1 unidad a la mochila"
                 >← 1</button>`
              : ''
          }
          <button
            type="button"
            class="world-chest-mini-btn is-primary"
            data-chest-withdraw-btn="${chestIndex}"
            title="Retirar todo el stack a la mochila"
          >← Retirar</button>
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
        this.opts.onDepositAllResources();
      });

    root.querySelector<HTMLButtonElement>('[data-chest-sort]')?.addEventListener('click', () => {
      this.opts.onSortChest();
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

    // Depositar desde mochila (clic en fila o botones)
    root.querySelectorAll<HTMLElement>('[data-bag-deposit-all]').forEach((row) => {
      row.addEventListener('click', (event) => {
        const target = event.target as HTMLElement | null;
        if (target?.closest('button')) return;
        const idx = Number(row.dataset.bagDepositAll);
        if (!Number.isInteger(idx)) return;
        this.opts.onDepositBagItem(idx, event.shiftKey ? 1 : undefined);
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-bag-deposit-one]').forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        const idx = Number(btn.dataset.bagDepositOne);
        if (Number.isInteger(idx)) this.opts.onDepositBagItem(idx, 1);
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-bag-deposit-btn]').forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        const idx = Number(btn.dataset.bagDepositBtn);
        if (Number.isInteger(idx)) this.opts.onDepositBagItem(idx);
      });
    });

    // Retirar desde cofre (clic en tarjeta o botones)
    root.querySelectorAll<HTMLElement>('[data-chest-withdraw-all]').forEach((card) => {
      card.addEventListener('click', (event) => {
        const target = event.target as HTMLElement | null;
        if (target?.closest('button')) return;
        const idx = Number(card.dataset.chestWithdrawAll);
        if (!Number.isInteger(idx)) return;
        this.opts.onWithdrawChestItem(idx, event.shiftKey ? 1 : undefined);
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-chest-withdraw-one]').forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        const idx = Number(btn.dataset.chestWithdrawOne);
        if (Number.isInteger(idx)) this.opts.onWithdrawChestItem(idx, 1);
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-chest-withdraw-btn]').forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        const idx = Number(btn.dataset.chestWithdrawBtn);
        if (Number.isInteger(idx)) this.opts.onWithdrawChestItem(idx);
      });
    });

    // Drag & Drop entre Mochila (izq) y Cofre (der)
    root.querySelectorAll<HTMLElement>('[data-drag-side]').forEach((el) => {
      el.addEventListener('dragstart', (event) => {
        const side = el.dataset.dragSide as 'bag' | 'chest';
        const index = Number(el.dataset.dragIndex);
        if (!Number.isInteger(index)) return;
        this.dragSource = { side, index };
        el.classList.add('is-dragging');
        event.dataTransfer?.setData('text/plain', `${side}:${index}`);
      });
      el.addEventListener('dragend', () => {
        el.classList.remove('is-dragging');
        this.dragSource = null;
        root
          .querySelectorAll<HTMLElement>('[data-drop-zone]')
          .forEach((z) => z.classList.remove('is-drop-active'));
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
        const src = this.dragSource;
        this.dragSource = null;
        if (!src || src.side === targetSide) return;
        if (src.side === 'bag' && targetSide === 'chest') {
          this.opts.onDepositBagItem(src.index);
        } else if (src.side === 'chest' && targetSide === 'bag') {
          this.opts.onWithdrawChestItem(src.index);
        }
      });
    });
  }
}
