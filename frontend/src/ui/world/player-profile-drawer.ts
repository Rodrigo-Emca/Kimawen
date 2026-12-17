import {
  BAG_CLOSED_SPRITE_URL,
  BAG_POCKETS,
  countUsedGridCells,
  formatRarityStars,
  getBagPocketSpec,
  getItemGridSize,
  getItemMaxStack,
  type BagPocketId,
} from '../../core/gameplay';
import {
  CHARACTER_STAT_LIST,
  EQUIPMENT_EXTRA_STAT_MAX,
  EQUIPMENT_SLOTS,
  NATURAL_STAT_MAX,
  TOTAL_STAT_DISPLAY_MAX,
  computeActivityBonuses,
  computeEffectiveStats,
  createStarterEquipmentState,
  equipItemFromBag,
  formatItemModifiersSummary,
  getBagCapacity,
  getBagItemsByPocket,
  getGenderLabel,
  getItemQty,
  unequipSlotToBag,
  type EquipmentSlotId,
  type PlayerCharacterProfile,
  type PlayerEquipmentState,
} from '../../core/characters';

export type ProfileDrawerTab = 'equipment' | 'activities';

export interface PlayerProfileDrawerOptions {
  host: HTMLElement;
  profile: PlayerCharacterProfile;
  initialEquipmentState?: PlayerEquipmentState;
  onEquipmentChange?: (state: PlayerEquipmentState) => void;
  onNotify?: (message: string) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Panel lateral derecho «Mi Perfil» (`T-031`), estilizado en armonía con la Biblioteca del Editor:
 * - Solapa 1: Equipamiento por ranuras + desplegable paralelo «Bolsa» + barras de stats `0–10 (+5)`
 *   simplificadas (descripción de cada stat en hover sobre el título).
 * - Solapa 2: Vista técnica de actividades y bonus en vivo derivados de los atributos efectivos.
 */
export class PlayerProfileDrawer {
  private readonly host: HTMLElement;
  private readonly profile: PlayerCharacterProfile;
  private readonly onEquipmentChange?: (state: PlayerEquipmentState) => void;
  private readonly onNotify?: (message: string) => void;

  private equipmentState: PlayerEquipmentState = createStarterEquipmentState();
  private opened = false;
  private activeTab: ProfileDrawerTab = 'equipment';
  private activePocket: BagPocketId = 'main';
  private bagExpanded = false;
  private disposed = false;

  constructor(options: PlayerProfileDrawerOptions) {
    this.host = options.host;
    this.profile = options.profile;
    this.onEquipmentChange = options.onEquipmentChange;
    this.onNotify = options.onNotify;
    if (options.initialEquipmentState) {
      this.equipmentState = options.initialEquipmentState;
    }
    this.render();
  }

  public setEquipmentState(nextState: PlayerEquipmentState): void {
    this.equipmentState = nextState;
    if (this.opened) {
      this.render();
    }
  }

  public isOpen(): boolean {
    return this.opened;
  }

  public open(options?: { tab?: ProfileDrawerTab; openBag?: boolean }): void {
    this.opened = true;
    if (options?.tab) {
      this.activeTab = options.tab;
    }
    if (options?.openBag !== undefined) {
      this.bagExpanded = options.openBag;
    }
    this.render();
  }

  public close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.render();
  }

  public toggle(): void {
    if (this.opened) {
      this.close();
    } else {
      this.open();
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.host.innerHTML = '';
  }

  private render(): void {
    if (this.disposed) return;

    if (!this.opened) {
      this.host.innerHTML = '';
      this.host.classList.add('hidden');
      return;
    }

    this.host.classList.remove('hidden');

    const effective = computeEffectiveStats(this.profile.baseStats, this.equipmentState);
    const bagCap = getBagCapacity(this.equipmentState);
    const bagCount = this.equipmentState.bagItems.length;
    const showBagDrawer = this.activeTab === 'equipment' && this.bagExpanded;

    const bagDrawerHtml = showBagDrawer ? this.renderBagPanel(bagCount, bagCap) : '';
    const tabBodyHtml =
      this.activeTab === 'equipment'
        ? this.renderEquipmentTab(effective, bagCount, bagCap)
        : this.renderActivitiesTab(effective);

    this.host.innerHTML = `
      <div class="world-profile-dock">
        ${bagDrawerHtml}

        <aside class="world-profile-drawer" role="dialog" aria-label="Perfil del viajero">
          <header class="world-profile-header">
            <div class="world-profile-id">
              <img
                class="world-profile-portrait"
                src="${escapeHtml(this.profile.portraitUrl)}"
                alt="${escapeHtml(this.profile.latinSpeciesName)}"
                width="46"
                height="46"
                draggable="false"
              />
              <div class="world-profile-titles">
                <div class="world-profile-name-row">
                  <strong class="world-profile-name">${escapeHtml(this.profile.name)}</strong>
                  <span class="world-profile-gender">${escapeHtml(getGenderLabel(this.profile.gender))}</span>
                </div>
                <span class="world-profile-species">${escapeHtml(this.profile.latinSpeciesName)} · ${escapeHtml(this.profile.commonSpeciesName)}</span>
              </div>
            </div>
            <button
              type="button"
              class="world-hud-btn world-profile-close"
              data-profile-action="close"
              title="Cerrar Mi Perfil (Esc)"
              aria-label="Cerrar Mi Perfil"
            >✕</button>
          </header>

          <nav class="world-profile-tabs" role="tablist" aria-label="Secciones de Mi Perfil">
            <button
              type="button"
              role="tab"
              class="world-profile-tab ${this.activeTab === 'equipment' ? 'is-active' : ''}"
              aria-selected="${this.activeTab === 'equipment'}"
              data-profile-tab="equipment"
            >
              ⚔️ Equipo y Stats
            </button>
            <button
              type="button"
              role="tab"
              class="world-profile-tab ${this.activeTab === 'activities' ? 'is-active' : ''}"
              aria-selected="${this.activeTab === 'activities'}"
              data-profile-tab="activities"
            >
              📊 Actividades y Bonus
            </button>
          </nav>

          <div class="world-profile-body">
            ${tabBodyHtml}
          </div>
        </aside>
      </div>
    `;

    this.bindEvents();
  }

  private renderEquipmentSlot(slotId: EquipmentSlotId): string {
    const slotMeta = EQUIPMENT_SLOTS.find((s) => s.id === slotId)!;
    const item = this.equipmentState.equipped[slotMeta.id];
    const modSummary = item ? formatItemModifiersSummary(item.statModifiers) : 'Ranura vacía';
    const tooltip = item
      ? `${item.name} — ${item.description} (${modSummary})${item.locked ? '' : ' · Clic para devolver a la bolsa'}`
      : `${slotMeta.label}: vacío. Abre tu Bolsa para equipar un objeto.`;

    return `
      <button
        type="button"
        class="world-pd-slot ${item ? 'is-filled' : 'is-empty'} ${item?.locked ? 'is-locked' : ''}"
        data-unequip-slot="${slotMeta.id}"
        title="${escapeHtml(tooltip)}"
      >
        <span class="world-pd-slot-label">${escapeHtml(slotMeta.label)}</span>
        <span class="world-pd-slot-icon" aria-hidden="true">${
          slotMeta.id === 'bag'
            ? `<img class="world-bag-mini-icon" src="${BAG_CLOSED_SPRITE_URL}" alt="" />`
            : item
              ? item.icon
              : slotMeta.icon
        }</span>
        <span class="world-pd-slot-name">${item ? escapeHtml(item.name) : 'Vacío'}</span>
      </button>
    `;
  }

  private renderEquipmentTab(
    effective: ReturnType<typeof computeEffectiveStats>,
    _bagCount: number,
    bagCap: number
  ): string {
    const leftSlotsHtml = (['head', 'body', 'feet'] as const)
      .map((slotId) => this.renderEquipmentSlot(slotId))
      .join('');
    const rightSlotsHtml = (['hand', 'accessory', 'bag'] as const)
      .map((slotId) => this.renderEquipmentSlot(slotId))
      .join('');

    const equippedVisualBadges = (['head', 'body', 'feet', 'hand', 'accessory'] as const)
      .map((slotId) => this.equipmentState.equipped[slotId])
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .map((item) => `<span class="world-pd-gear-chip" title="${escapeHtml(item.name)}">${item.icon}</span>`)
      .join('');

    const dividerPct = (NATURAL_STAT_MAX / TOTAL_STAT_DISPLAY_MAX) * 100;
    const statsHtml = CHARACTER_STAT_LIST.map((meta) => {
      const info = effective[meta.key];
      const baseOnlyPct = (Math.min(info.base, info.total) / TOTAL_STAT_DISPLAY_MAX) * 100;
      const totalPct = (info.total / TOTAL_STAT_DISPLAY_MAX) * 100;
      const bonusStartPct = baseOnlyPct;
      const bonusWidthPct = Math.max(0, totalPct - baseOnlyPct);

      const deltaHtml =
        info.bonus > 0
          ? `<span class="world-stat-delta is-pos">+${info.bonus}</span>`
          : info.bonus < 0
            ? `<span class="world-stat-delta is-neg">${info.bonus}</span>`
            : '';

      return `
        <div class="world-profile-stat-row">
          <div class="world-profile-stat-head">
            <span
              class="world-profile-stat-title"
              title="${escapeHtml(`${meta.label} (${meta.shortLabel}): ${meta.description}`)}"
              data-stat-tooltip="${escapeHtml(meta.description)}"
            >
              <strong>${escapeHtml(meta.label)}</strong>
              <em>${escapeHtml(meta.shortLabel)}</em>
            </span>
            <span class="world-profile-stat-numbers">
              <strong class="world-stat-total ${info.total > NATURAL_STAT_MAX ? 'is-overflow' : ''}">${info.total}</strong>
              ${deltaHtml}
            </span>
          </div>

          <div
            class="world-profile-stat-track"
            title="Base: ${info.base} · Equipo: ${info.bonus >= 0 ? '+' : ''}${info.bonus} · Total: ${info.total} (0–${NATURAL_STAT_MAX} natural + hasta +${EQUIPMENT_EXTRA_STAT_MAX} extra)"
          >
            <div class="world-stat-fill-base" style="width: ${baseOnlyPct}%"></div>
            ${
              bonusWidthPct > 0
                ? `<div class="world-stat-fill-bonus" style="left: ${bonusStartPct}%; width: ${bonusWidthPct}%"></div>`
                : ''
            }
            <span class="world-stat-cap-mark" style="left: ${dividerPct}%" aria-hidden="true"></span>
          </div>
        </div>
      `;
    }).join('');

    const usedCellsTotal = countUsedGridCells(this.equipmentState.bagItems);
    return `
      <div class="world-profile-section">
        <div class="world-profile-section-head">
          <span class="world-profile-section-title">Equipamiento</span>
          <button
            type="button"
            class="world-bag-toggle-btn ${this.bagExpanded ? 'is-open' : ''}"
            data-profile-action="toggle-bag"
            aria-expanded="${this.bagExpanded}"
            title="Abrir o cerrar tu Mochila de 4 bolsillos en paralelo"
          >
            <img class="world-bag-btn-icon" src="${BAG_CLOSED_SPRITE_URL}" alt="" aria-hidden="true" />
            <span>Mochila (${usedCellsTotal}/${bagCap})</span>
            <span aria-hidden="true">${this.bagExpanded ? '▸' : '◂'}</span>
          </button>
        </div>

        <div class="world-paperdoll-grid">
          <div class="world-pd-col">${leftSlotsHtml}</div>
          <div class="world-pd-center" title="Vista previa del personaje (en futuras etapas reflejará visualmente la ropa y armas equipadas)">
            <img
              class="world-pd-character"
              src="${escapeHtml(this.profile.portraitUrl)}"
              alt="${escapeHtml(this.profile.latinSpeciesName)}"
              width="124"
              height="124"
              draggable="false"
            />
            <div class="world-pd-gear-strip">${equippedVisualBadges}</div>
          </div>
          <div class="world-pd-col">${rightSlotsHtml}</div>
        </div>
      </div>

      <div class="world-profile-section">
        <div class="world-profile-section-head">
          <span class="world-profile-section-title">Atributos</span>
          <span class="world-profile-scale-hint">0–${NATURAL_STAT_MAX} base · +${EQUIPMENT_EXTRA_STAT_MAX} equipo</span>
        </div>
        <div class="world-profile-stats-list">${statsHtml}</div>
      </div>
    `;
  }

  private renderBagPanel(_bagCount: number, _bagCap: number): string {
    const bagName = this.equipmentState.equipped.bag?.name ?? 'Mochila de Viajero';
    const pocketSpec = getBagPocketSpec(this.activePocket);
    const pocketEntries = getBagItemsByPocket(this.equipmentState, this.activePocket);
    const pocketUsed = countUsedGridCells(pocketEntries.map((e) => e.item));
    const pocketTotal = pocketSpec.cols * pocketSpec.rows;
    const pocketIcons: Record<BagPocketId, string> = {
      main: '🪵',
      front: '🧺',
      'side-left': '🌱',
      'side-right': '🪓',
    };

    const tabsHtml = BAG_POCKETS.map((p) => {
      const entries = getBagItemsByPocket(this.equipmentState, p.id);
      const units = entries.reduce((sum, e) => sum + getItemQty(e.item), 0);
      return `
        <button
          type="button"
          class="world-bag-pocket-tab ${p.id === this.activePocket ? 'is-active' : ''}"
          data-profile-pocket="${p.id}"
          title="${escapeHtml(p.label)} (${p.cols}×${p.rows})"
        >
          <span class="world-bag-pocket-tab-icon">${pocketIcons[p.id]}</span>
          <span class="world-bag-pocket-tab-label">${escapeHtml(p.shortLabel)}</span>
          ${units > 0 ? `<span class="world-bag-pocket-tab-count">${units}</span>` : ''}
        </button>
      `;
    }).join('');

    const cellsHtml: string[] = [];
    for (let y = 0; y < pocketSpec.rows; y += 1) {
      for (let x = 0; x < pocketSpec.cols; x += 1) {
        cellsHtml.push(
          `<div class="world-spatial-cell" style="grid-column:${x + 1};grid-row:${y + 1};"></div>`
        );
      }
    }

    const itemsHtml = pocketEntries
      .map(({ item, bagIndex }) => {
        const isEquipable = item.category === 'equipment' && Boolean(item.slot);
        const qty = getItemQty(item);
        const maxStack = getItemMaxStack(item);
        const { w, h } = getItemGridSize(item);
        const gx = item.gridX ?? 0;
        const gy = item.gridY ?? 0;
        const rarityPrefix =
          item.rarityTier && item.rarityTier >= 2 ? ` · ${formatRarityStars(item.rarityTier)}` : '';
        const actionHint = isEquipable ? ' · Clic para equipar' : '';
        const tooltip = `${item.name} (${w}×${h}${item.stackable ? ` · ${qty}/${maxStack}` : ''})${rarityPrefix}\n${item.description}${actionHint}`;

        return `
          <button
            type="button"
            class="world-spatial-item is-cat-${item.category} ${w >= 2 ? 'is-wide' : ''} ${h >= 2 ? 'is-tall' : ''} ${isEquipable ? 'is-equipable' : ''}"
            style="grid-column:${gx + 1} / span ${w};grid-row:${gy + 1} / span ${h};"
            data-bag-item-idx="${bagIndex}"
            title="${escapeHtml(tooltip)}"
          >
            <span class="world-spatial-item-icon" aria-hidden="true">${escapeHtml(item.icon)}</span>
            ${w >= 2 || h >= 2 ? `<span class="world-spatial-item-label">${escapeHtml(item.name)}</span>` : ''}
            ${qty > 1 || item.stackable ? `<span class="world-spatial-item-qty">×${qty}</span>` : ''}
            <span class="world-spatial-item-dim">${w}×${h}</span>
          </button>
        `;
      })
      .join('');

    return `
      <aside class="world-bag-panel is-pocketed" aria-label="Mochila del viajero">
        <header class="world-bag-header">
          <div class="world-bag-title-row">
            <img class="world-bag-drawer-art" src="${escapeHtml(pocketSpec.spriteUrl)}" alt="${escapeHtml(pocketSpec.label)}" />
            <div class="world-bag-title-group">
              <strong>${escapeHtml(bagName)}</strong>
              <span>${escapeHtml(pocketSpec.label)} · ${pocketUsed}/${pocketTotal} (${pocketSpec.cols}×${pocketSpec.rows})</span>
            </div>
          </div>
          <button
            type="button"
            class="world-hud-btn world-profile-close"
            data-profile-action="toggle-bag"
            title="Ocultar Mochila"
            aria-label="Ocultar Mochila"
          >✕</button>
        </header>
        <div class="world-bag-pocket-tabs">${tabsHtml}</div>
        <p class="world-bag-hint">${escapeHtml(pocketSpec.description)} Clic en prendas/herramientas para equipar.</p>
        <div class="world-bag-drawer-grid-wrap">
          <div
            class="world-spatial-grid is-drawer-bag"
            style="--grid-cols:${pocketSpec.cols};--grid-rows:${pocketSpec.rows};"
          >
            ${cellsHtml.join('')}
            ${itemsHtml}
          </div>
          ${pocketEntries.length === 0 ? `<div class="world-bag-empty">Bolsillo vacío.</div>` : ''}
        </div>
      </aside>
    `;
  }

  private renderActivitiesTab(effective: ReturnType<typeof computeEffectiveStats>): string {
    const groups = computeActivityBonuses(effective);
    const groupsHtml = groups
      .map(
        (group) => `
          <section class="world-activity-group">
            <h3 class="world-activity-group-title">
              <span aria-hidden="true">${group.icon}</span>
              <span>${escapeHtml(group.title)}</span>
            </h3>
            <div class="world-activity-rows">
              ${group.items
                .map(
                  (item) => `
                    <div class="world-activity-row ${item.isBoosted ? 'is-boosted' : ''}" title="${escapeHtml(item.detail)}">
                      <div class="world-activity-left">
                        <span class="world-activity-label">${escapeHtml(item.label)}</span>
                        <span class="world-activity-stat-pill">${escapeHtml(item.statShortLabel)}</span>
                      </div>
                      <strong class="world-activity-value">${escapeHtml(item.valueText)}</strong>
                    </div>
                  `
                )
                .join('')}
            </div>
          </section>
        `
      )
      .join('');

    return `
      <div class="world-activities-wrap">
        <p class="world-activities-note">
          Vista técnica preliminar según tus atributos actuales (base + equipo). Las fórmulas exactas se ajustarán al desarrollar cada actividad.
        </p>
        ${groupsHtml}
      </div>
    `;
  }

  private bindEvents(): void {
    this.host
      .querySelector<HTMLButtonElement>('[data-profile-action="close"]')
      ?.addEventListener('click', () => this.close());

    this.host
      .querySelectorAll<HTMLButtonElement>('[data-profile-action="toggle-bag"]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          this.bagExpanded = !this.bagExpanded;
          this.render();
        });
      });

    this.host.querySelectorAll<HTMLButtonElement>('[data-profile-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.profileTab as ProfileDrawerTab | undefined;
        if (!nextTab || nextTab === this.activeTab) return;
        this.activeTab = nextTab;
        this.render();
      });
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-profile-pocket]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPocket = btn.dataset.profilePocket as BagPocketId | undefined;
        if (!nextPocket || nextPocket === this.activePocket) return;
        this.activePocket = nextPocket;
        this.render();
      });
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-bag-item-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.bagItemIdx);
        if (!Number.isInteger(idx)) return;
        const outcome = equipItemFromBag(this.equipmentState, idx);
        this.equipmentState = outcome.state;
        this.onEquipmentChange?.(this.equipmentState);
        if (outcome.message) {
          this.onNotify?.(outcome.message);
        }
        this.render();
      });
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-unequip-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = btn.dataset.unequipSlot as EquipmentSlotId | undefined;
        if (!slot) return;
        const outcome = unequipSlotToBag(this.equipmentState, slot);
        this.equipmentState = outcome.state;
        this.onEquipmentChange?.(this.equipmentState);
        if (outcome.message) {
          this.onNotify?.(outcome.message);
        }
        this.render();
      });
    });
  }
}
