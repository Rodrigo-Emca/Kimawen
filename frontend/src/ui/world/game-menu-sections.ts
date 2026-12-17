import '../../styles/storage-modal.css';
import {
  CHARACTER_STAT_LIST,
  EQUIPMENT_EXTRA_STAT_MAX,
  EQUIPMENT_SLOTS,
  NATURAL_STAT_MAX,
  TOTAL_STAT_DISPLAY_MAX,
  computeActivityBonuses,
  computeEffectiveStats,
  formatItemModifiersSummary,
  getBagCapacity,
  getBagItemsByPocket,
  getGenderLabel,
  getItemQty,
  type EquipmentSlotId,
  type PlayerCharacterProfile,
  type PlayerEquipmentState,
} from '../../core/characters';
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
  MAX_CAMERA_SPEED,
  MIN_CAMERA_SPEED,
  type WorldCameraSettings,
} from '../../core/services/camera-settings';
import type { AudioSettings } from '../../core/services/audio-settings';
import {
  GAME_MENU_SECTIONS,
  type GameMenuSectionId,
  type GameMenuTransitionKind,
  type GuideProgressSnapshot,
  type PublishedMapEntry,
} from '../../core/world';
import { renderOpenBookSpread, renderQuestIllustrationSvg } from './game-menu-book';

export type InventoryFilter = BagPocketId;
export type ManualSaveUiState = 'idle' | 'saving' | 'saved' | 'offline' | 'error';

export interface GameMenuRenderContext {
  profile: PlayerCharacterProfile;
  equipment: PlayerEquipmentState;
  progress: GuideProgressSnapshot;
  pageTransition: GameMenuTransitionKind;
  inventoryFilter: InventoryFilter;
  selectedQuestChapterId: string;
  selectedQuestId: string;
  selectedMailId: string;
  readMailIds: ReadonlySet<string>;
  activeMapName: string;
  activeFilename: string;
  availableMaps: readonly PublishedMapEntry[];
  showNameplate: boolean;
  cameraAngleDeg: number;
  cameraZoomPercent: number;
  cameraSettings: WorldCameraSettings;
  audioSettings: AudioSettings;
  exitLabel: string;
  saveStatusLabel?: string;
  saveUiState?: ManualSaveUiState;
  isGuestSaveLocked?: boolean;
}

export function renderSaveActionButton(
  saveUiState: ManualSaveUiState = 'idle',
  tooltip = 'Guardar partida ahora',
  isGuestSaveLocked = false
): string {
  const stateClass = isGuestSaveLocked
    ? ' is-guest-locked'
    : saveUiState === 'saving'
      ? ' is-saving'
      : saveUiState === 'saved'
        ? ' is-saved'
        : saveUiState === 'offline'
          ? ' is-offline'
          : saveUiState === 'error'
            ? ' is-error'
            : '';

  const iconHtml = isGuestSaveLocked
    ? '<span aria-hidden="true">💾</span>'
    : saveUiState === 'saving'
      ? '<span class="gmenu-save-spinner" aria-hidden="true"></span>'
      : saveUiState === 'saved'
        ? '<span aria-hidden="true">✓</span>'
        : saveUiState === 'offline' || saveUiState === 'error'
          ? '<span aria-hidden="true">⚠</span>'
          : '<span aria-hidden="true">💾</span>';

  const label = isGuestSaveLocked
    ? 'Guardar'
    : saveUiState === 'saving'
      ? 'Guardando...'
      : saveUiState === 'saved'
        ? 'Guardado'
        : saveUiState === 'offline'
          ? 'En local'
          : saveUiState === 'error'
            ? 'Reintentar'
            : 'Guardar';

  return `
    <button
      type="button"
      class="gmenu-top-save-btn${stateClass}"
      data-gmenu-action="save-progress"
      title="${escapeMenuHtml(tooltip)}"
      aria-label="${escapeMenuHtml(label)}"
      ${!isGuestSaveLocked && saveUiState === 'saving' ? 'disabled' : ''}
    >
      ${iconHtml}
      <span>${escapeMenuHtml(label)}</span>
    </button>
  `;
}

export function escapeMenuHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Portada radial estilo libro antiguo de cuero (inspirada en Hogwarts Legacy en clave Soft Pixel Art Kimawen).
 */
export function renderGameMenuHub(ctx: GameMenuRenderContext): string {
  const unreadMailCount = ctx.progress.letters.filter((l) => !ctx.readMailIds.has(l.id)).length;
  const openQuestsCount = ctx.progress.quests.filter((q) => !q.completed).length;

  const renderDiamond = (sectionId: GameMenuSectionId): string => {
    const meta = GAME_MENU_SECTIONS.find((s) => s.id === sectionId)!;
    const isBottom = meta.hubSlot === 'bottom';
    const isLeft = meta.hubSlot.startsWith('left-');

    let badgeHtml = '';
    if (sectionId === 'desafios') {
      badgeHtml = `<span class="gmenu-diamond-pct">${ctx.progress.challengesPercent}%</span>`;
    } else if (sectionId === 'correo' && unreadMailCount > 0) {
      badgeHtml = `<span class="gmenu-diamond-alert" title="${unreadMailCount} carta(s) sin leer">${unreadMailCount}</span>`;
    } else if (sectionId === 'misiones' && openQuestsCount > 0) {
      badgeHtml = `<span class="gmenu-diamond-alert" title="${openQuestsCount} misión(es) activas">${openQuestsCount}</span>`;
    }

    const usedBagCells = countUsedGridCells(ctx.equipment.bagItems);
    const subtitleText =
      sectionId === 'mapa'
        ? `${ctx.progress.discoveredSettlements} descubiertos · ${ctx.progress.customMarkersCount}/25 marcas`
        : sectionId === 'inventario'
          ? `${usedBagCells}/${getBagCapacity(ctx.equipment)} casilleros`
          : sectionId === 'correo'
            ? unreadMailCount > 0
              ? `${unreadMailCount} sin leer`
              : 'Todo leído'
            : sectionId === 'desafios'
              ? `${ctx.progress.challengesPercent}% · Progreso del viaje`
              : meta.subtitle;

    const labelBlock = `
      <span class="gmenu-hub-label-wrap ${isLeft ? 'is-left' : isBottom ? 'is-bottom' : 'is-right'}">
        <span class="gmenu-hub-label-line" aria-hidden="true"></span>
        <span class="gmenu-hub-label-texts">
          <strong class="gmenu-hub-label-title">
            ${escapeMenuHtml(meta.shortLabel.toUpperCase())}
            ${meta.shortcutHint ? `<kbd>${meta.shortcutHint}</kbd>` : ''}
          </strong>
          <small class="gmenu-hub-label-sub">${escapeMenuHtml(subtitleText)}</small>
        </span>
      </span>
    `;

    return `
      <button
        type="button"
        class="gmenu-hub-node gmenu-slot-${meta.hubSlot}"
        data-gmenu-open="${meta.id}"
        style="--node-accent: ${meta.accent};"
        title="${escapeMenuHtml(`${meta.label} — ${meta.subtitle}`)}"
      >
        ${isLeft ? labelBlock : ''}
        <span class="gmenu-diamond-frame">
          <span class="gmenu-diamond-inner">
            <span class="gmenu-diamond-icon" aria-hidden="true">${
              sectionId === 'inventario'
                ? `<img class="gmenu-diamond-bag-img" src="${BAG_CLOSED_SPRITE_URL}" alt="" />`
                : meta.icon
            }</span>
            ${badgeHtml}
          </span>
        </span>
        ${!isLeft ? labelBlock : ''}
      </button>
    `;
  };

  const hubStageCls =
    ctx.pageTransition === 'fade' ? 'gmenu-hub-stage gmenu-transition-fade-in' : 'gmenu-hub-stage';

  const isDefaultTitleExit = ctx.exitLabel === 'Volver a la pantalla inicial';
  const hubExitText = isDefaultTitleExit ? 'Salir de la partida' : ctx.exitLabel;

  return `
    <div class="${hubStageCls}">
      <div class="gmenu-hub-top-actions">
        ${renderSaveActionButton(
          ctx.saveUiState,
          ctx.saveStatusLabel ?? 'Guardar partida ahora',
          Boolean(ctx.isGuestSaveLocked)
        )}
        <button
          type="button"
          class="gmenu-top-exit-btn"
          data-gmenu-action="exit-title"
          title="${escapeMenuHtml(hubExitText)}"
          aria-label="${escapeMenuHtml(hubExitText)}"
        >
          <span aria-hidden="true">🚪</span>
          <span>${escapeMenuHtml(hubExitText)}</span>
        </button>
        <button
          type="button"
          class="gmenu-top-close-btn"
          data-gmenu-action="close"
          title="Volver al valle (Tab / Esc)"
          aria-label="Cerrar Guía del Viajero"
        >✕</button>
      </div>

      <div class="gmenu-hub-book-cover" role="navigation" aria-label="Portada de la Guía del Viajero">
        <div class="gmenu-book-rays" aria-hidden="true"></div>
        <div class="gmenu-hub-ring-connector" aria-hidden="true"></div>
        <div class="gmenu-book-spine" aria-hidden="true"></div>
        <div class="gmenu-book-clasp is-top" aria-hidden="true"></div>
        <div class="gmenu-book-clasp is-bottom" aria-hidden="true"></div>
        <div class="gmenu-cover-corner is-tl" aria-hidden="true"></div>
        <div class="gmenu-cover-corner is-tr" aria-hidden="true"></div>
        <div class="gmenu-cover-corner is-bl" aria-hidden="true"></div>
        <div class="gmenu-cover-corner is-br" aria-hidden="true"></div>

        <!-- Placa superior de Viajero / Nivel -->
        <div class="gmenu-hub-crest-top">
          <span class="gmenu-hub-crest-kicker">✦ GUÍA DEL VIAJERO ✦</span>
          <div class="gmenu-hub-level-hex" title="${escapeMenuHtml(`${ctx.profile.name} · ${ctx.profile.latinSpeciesName}`)}">
            <img
              class="gmenu-hub-level-portrait"
              src="${escapeMenuHtml(ctx.profile.portraitUrl)}"
              alt="${escapeMenuHtml(ctx.profile.latinSpeciesName)}"
              width="58"
              height="58"
              draggable="false"
            />
          </div>
          <div class="gmenu-hub-traveler-caption">
            <strong>${escapeMenuHtml(ctx.profile.name)}</strong>
            <span>Nv. 1 · ${escapeMenuHtml(ctx.profile.latinSpeciesName)}</span>
          </div>
        </div>

        <!-- Medallón central de pergamino y bronce con el farol KIMAWEN -->
        <div class="gmenu-hub-center-seal" aria-hidden="true">
          <div class="gmenu-hub-seal-ring">
            <svg viewBox="0 0 64 64" width="64" height="64">
              <path d="M26 10 Q32 4 38 10" fill="none" stroke="#6E4420" stroke-width="3" stroke-linecap="round" />
              <rect x="23" y="10" width="18" height="5" rx="2" fill="#B8843F" stroke="#3A2314" stroke-width="2" />
              <path d="M21 16 L43 16 L46 46 L18 46 Z" fill="#FBE5A4" stroke="#3A2314" stroke-width="2.2" />
              <ellipse cx="32" cy="31" rx="7" ry="11" fill="#FFF7D6" />
              <path d="M32 23 C35 28 36 33 32 37 C28 33 29 28 32 23 Z" fill="#E89A3C" />
              <line x1="25" y1="16" x2="23" y2="46" stroke="#7A5134" stroke-width="1.8" />
              <line x1="39" y1="16" x2="41" y2="46" stroke="#7A5134" stroke-width="1.8" />
              <rect x="17" y="46" width="30" height="6" rx="2" fill="#9E6C32" stroke="#3A2314" stroke-width="2.2" />
              <rect x="22" y="52" width="20" height="4" rx="1.5" fill="#5C3B24" stroke="#3A2314" stroke-width="1.8" />
            </svg>
            <span class="gmenu-hub-seal-word">KIMAWEN</span>
          </div>
        </div>

        <!-- 9 nodos radiales en rombo -->
        <div class="gmenu-hub-nodes-layer">
          ${renderDiamond('equipo')}
          ${renderDiamond('inventario')}
          ${renderDiamond('actividades')}
          ${renderDiamond('colecciones')}
          ${renderDiamond('desafios')}
          ${renderDiamond('mapa')}
          ${renderDiamond('misiones')}
          ${renderDiamond('correo')}
          ${renderDiamond('ajustes')}
        </div>
      </div>

      <footer class="gmenu-hub-footer">
        <span class="gmenu-hub-hint">
          Elige un capítulo del libro · <kbd>M</kbd> Mapa directo · <kbd>Tab</kbd>/<kbd>Esc</kbd> Volver al valle
        </span>
        <button type="button" class="gmenu-pill-btn gmenu-pill-primary" data-gmenu-action="close">
          ✦ Continuar viaje
        </button>
      </footer>
    </div>
  `;
}

/**
 * Barra superior del libro abierto (inspirada en Hogwarts Legacy: [Portada] [Q] 9 pestañas [E] [Salir] [✕]).
 */
export function renderGameMenuTopbar(
  activeSection: GameMenuSectionId,
  exitLabel = 'Salir de la partida',
  saveUiState: ManualSaveUiState = 'idle',
  saveTooltip = 'Guardar partida ahora',
  isGuestSaveLocked = false
): string {
  const isDefaultTitleExit =
    exitLabel === 'Volver a la pantalla inicial' || exitLabel === 'Salir de la partida';
  const exitTooltip = isDefaultTitleExit ? 'Salir de la partida al menú principal' : exitLabel;
  const exitShortLabel = isDefaultTitleExit ? 'Salir' : 'Volver';

  const tabsHtml = GAME_MENU_SECTIONS.map(
    (sec) => `
      <button
        type="button"
        role="tab"
        class="gmenu-top-tab ${sec.id === activeSection ? 'is-active' : ''}"
        aria-selected="${sec.id === activeSection ? 'true' : 'false'}"
        data-gmenu-tab="${sec.id}"
        title="${escapeMenuHtml(sec.label)}"
      >
        <span class="gmenu-top-tab-icon" aria-hidden="true">${sec.icon}</span>
        <span>${escapeMenuHtml(sec.shortLabel.toUpperCase())}</span>
      </button>
    `
  ).join('');

  return `
    <header class="gmenu-topbar">
      <div class="gmenu-topbar-left">
        <button
          type="button"
          class="gmenu-top-nav-btn"
          data-gmenu-action="go-hub"
          title="Volver a la portada del libro"
        >
          📖 Portada
        </button>
        <button
          type="button"
          class="gmenu-keycap-btn"
          data-gmenu-action="prev-tab"
          title="Sección anterior (Q)"
          aria-label="Sección anterior"
        >Q</button>
      </div>

      <nav class="gmenu-top-tabs" role="tablist" aria-label="Secciones de la Guía del Viajero">
        ${tabsHtml}
      </nav>

      <div class="gmenu-topbar-right">
        <button
          type="button"
          class="gmenu-keycap-btn"
          data-gmenu-action="next-tab"
          title="Sección siguiente (E)"
          aria-label="Sección siguiente"
        >E</button>
        ${renderSaveActionButton(saveUiState, saveTooltip, isGuestSaveLocked)}
        <button
          type="button"
          class="gmenu-top-exit-btn"
          data-gmenu-action="exit-title"
          title="${escapeMenuHtml(exitTooltip)}"
          aria-label="${escapeMenuHtml(exitTooltip)}"
        >
          <span aria-hidden="true">🚪</span>
          <span>${escapeMenuHtml(exitShortLabel)}</span>
        </button>
        <button
          type="button"
          class="gmenu-top-close-btn"
          data-gmenu-action="close"
          title="Volver al valle (Tab / Esc)"
          aria-label="Cerrar Guía del Viajero"
        >✕</button>
      </div>
    </header>
  `;
}

export function renderEquipmentPage(ctx: GameMenuRenderContext): string {
  const effective = computeEffectiveStats(ctx.profile.baseStats, ctx.equipment);
  const bagCap = getBagCapacity(ctx.equipment);
  const bagUsedCells = countUsedGridCells(ctx.equipment.bagItems);
  const dividerPct = (NATURAL_STAT_MAX / TOTAL_STAT_DISPLAY_MAX) * 100;

  const renderSlot = (slotId: EquipmentSlotId): string => {
    const slotMeta = EQUIPMENT_SLOTS.find((s) => s.id === slotId)!;
    const item = ctx.equipment.equipped[slotMeta.id];
    const modSummary = item ? formatItemModifiersSummary(item.statModifiers) : 'Ranura vacía';
    return `
      <button
        type="button"
        class="gmenu-gear-slot ${item ? 'is-filled' : 'is-empty'} ${item?.locked ? 'is-locked' : ''}"
        data-gmenu-unequip="${slotMeta.id}"
        title="${escapeMenuHtml(
          item
            ? `${item.name} — ${modSummary}${item.locked ? '' : ' · Clic para devolver a la bolsa'}`
            : `${slotMeta.label}: vacío`
        )}"
      >
        <span class="gmenu-gear-slot-kicker">${escapeMenuHtml(slotMeta.label)}</span>
        <span class="gmenu-gear-slot-icon" aria-hidden="true">${
          slotMeta.id === 'bag'
            ? `<img class="world-bag-mini-icon" src="${BAG_CLOSED_SPRITE_URL}" alt="" />`
            : item
              ? item.icon
              : slotMeta.icon
        }</span>
        <strong class="gmenu-gear-slot-name">${item ? escapeMenuHtml(item.name) : 'Vacío'}</strong>
        <small class="gmenu-gear-slot-mod">${item ? escapeMenuHtml(modSummary) : 'Sin equipar'}</small>
      </button>
    `;
  };

  const statsHtml = CHARACTER_STAT_LIST.map((meta) => {
    const info = effective[meta.key];
    const basePct = (Math.min(info.base, info.total) / TOTAL_STAT_DISPLAY_MAX) * 100;
    const totalPct = (info.total / TOTAL_STAT_DISPLAY_MAX) * 100;
    const bonusWidth = Math.max(0, totalPct - basePct);
    const deltaHtml =
      info.bonus > 0
        ? `<span class="gmenu-stat-delta is-pos">+${info.bonus}</span>`
        : info.bonus < 0
          ? `<span class="gmenu-stat-delta is-neg">${info.bonus}</span>`
          : '';
    return `
      <div class="gmenu-stat-row" title="${escapeMenuHtml(`${meta.label}: ${meta.description}`)}">
        <div class="gmenu-stat-head">
          <span class="gmenu-stat-name"><strong>${escapeMenuHtml(meta.label)}</strong> <em>${escapeMenuHtml(meta.shortLabel)}</em></span>
          <span class="gmenu-stat-nums"><strong>${info.total}</strong>${deltaHtml}</span>
        </div>
        <div class="gmenu-stat-track">
          <div class="gmenu-stat-fill-base" style="width:${basePct}%"></div>
          ${
            bonusWidth > 0
              ? `<div class="gmenu-stat-fill-bonus" style="left:${basePct}%;width:${bonusWidth}%"><span>+${info.bonus}</span></div>`
              : ''
          }
          <span class="gmenu-stat-cap" style="left:${dividerPct}%"></span>
        </div>
      </div>
    `;
  }).join('');

  const equippedCount = Object.values(ctx.equipment.equipped).filter(Boolean).length;
  const totalBasePoints = CHARACTER_STAT_LIST.reduce((acc, m) => acc + effective[m.key].base, 0);
  const totalBonusPoints = CHARACTER_STAT_LIST.reduce((acc, m) => acc + effective[m.key].bonus, 0);
  const topStats = [...CHARACTER_STAT_LIST]
    .sort((a, b) => effective[b.key].total - effective[a.key].total)
    .slice(0, 3)
    .map((m) => `${m.label} (${effective[m.key].total})`)
    .join(' · ');

  const leftPageHtml = `
    <div class="gmenu-page-head">
      <div>
        <span class="gmenu-page-kicker">PERFIL DEL VIAJERO</span>
        <h2>${escapeMenuHtml(ctx.profile.name)}</h2>
        <p class="gmenu-page-sub">${escapeMenuHtml(ctx.profile.latinSpeciesName)} · ${escapeMenuHtml(ctx.profile.commonSpeciesName)} · ${escapeMenuHtml(getGenderLabel(ctx.profile.gender))}</p>
      </div>
      <button type="button" class="gmenu-parchment-btn" data-gmenu-open="inventario">
        <img class="world-bag-btn-icon" src="${BAG_CLOSED_SPRITE_URL}" alt="" aria-hidden="true" />
        <span>Abrir Bolsa (${bagUsedCells}/${bagCap})</span>
      </button>
    </div>

    <div class="gmenu-paperdoll-layout">
      <div class="gmenu-gear-col">
        ${renderSlot('head')}
        ${renderSlot('body')}
        ${renderSlot('feet')}
      </div>
      <div class="gmenu-portrait-pedestal">
        <img
          src="${escapeMenuHtml(ctx.profile.portraitUrl)}"
          alt="${escapeMenuHtml(ctx.profile.latinSpeciesName)}"
          width="172"
          height="172"
          draggable="false"
        />
        <span class="gmenu-pedestal-species">${escapeMenuHtml(ctx.profile.latinSpeciesName)}</span>
        <span class="gmenu-pedestal-caption">Clic en una ranura para devolver a la bolsa</span>
      </div>
      <div class="gmenu-gear-col">
        ${renderSlot('hand')}
        ${renderSlot('accessory')}
        ${renderSlot('bag')}
      </div>
    </div>

    <div class="gmenu-page-footnote-box">
      <div class="gmenu-footnote-metric">
        <span>Ranuras equipadas</span>
        <strong>${equippedCount} / ${EQUIPMENT_SLOTS.length}</strong>
      </div>
      <div class="gmenu-footnote-metric">
        <span>Capacidad de bolsa</span>
        <strong>${bagUsedCells} / ${bagCap} casilleros</strong>
      </div>
      <div class="gmenu-footnote-metric">
        <span>Fortalezas destacadas</span>
        <strong>${escapeMenuHtml(topStats)}</strong>
      </div>
    </div>
  `;

  const rightPageHtml = `
    <div class="gmenu-page-head">
      <div>
        <span class="gmenu-page-kicker">ATRIBUTOS EFECTIVOS</span>
        <h2>Estadísticas</h2>
        <p class="gmenu-page-sub">Escala 0–${NATURAL_STAT_MAX} natural + hasta +${EQUIPMENT_EXTRA_STAT_MAX} extra por equipamiento</p>
      </div>
      <button type="button" class="gmenu-parchment-btn" data-gmenu-open="actividades">
        🌿 Ver Bonus
      </button>
    </div>

    <div class="gmenu-stats-list gmenu-stats-list-tall">${statsHtml}</div>

    <div class="gmenu-page-footnote-box">
      <div class="gmenu-footnote-metric">
        <span>Atributos base</span>
        <strong>${totalBasePoints} pts</strong>
      </div>
      <div class="gmenu-footnote-metric">
        <span>Bonus de equipo</span>
        <strong>${totalBonusPoints >= 0 ? `+${totalBonusPoints}` : totalBonusPoints} pts</strong>
      </div>
      <div class="gmenu-footnote-metric">
        <span>Total efectivo</span>
        <strong>${totalBasePoints + totalBonusPoints} pts</strong>
      </div>
    </div>
  `;

  return renderOpenBookSpread('equipo', leftPageHtml, rightPageHtml, '', ctx.pageTransition);
}

export function renderInventoryPage(ctx: GameMenuRenderContext): string {
  const bagCap = getBagCapacity(ctx.equipment);
  const usedCellsTotal = countUsedGridCells(ctx.equipment.bagItems);
  const bagName = ctx.equipment.equipped.bag?.name ?? 'Mochila de Viajero';
  const pocketSpec = getBagPocketSpec(ctx.inventoryFilter);
  const pocketEntries = getBagItemsByPocket(ctx.equipment, pocketSpec.id);
  const pocketUsed = countUsedGridCells(pocketEntries.map((e) => e.item));
  const pocketTotal = pocketSpec.cols * pocketSpec.rows;
  const fillPct = Math.min(100, Math.round((pocketUsed / Math.max(1, pocketTotal)) * 100));

  const pocketIcons: Record<BagPocketId, string> = {
    main: '🪵',
    front: '🧺',
    'side-left': '🌱',
    'side-right': '🪓',
  };

  const pocketPillsHtml = BAG_POCKETS.map((p) => {
    const entries = getBagItemsByPocket(ctx.equipment, p.id);
    const units = entries.reduce((sum, e) => sum + getItemQty(e.item), 0);
    return `
      <button
        type="button"
        class="gmenu-filter-pill ${p.id === pocketSpec.id ? 'is-active' : ''}"
        data-gmenu-inv-filter="${p.id}"
        title="${escapeMenuHtml(`${p.label} (${p.cols}×${p.rows}) · ${p.description}`)}"
      >
        ${pocketIcons[p.id]} ${escapeMenuHtml(p.shortLabel)}${units > 0 ? ` (${units})` : ''}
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

  const gridItemsHtml = pocketEntries
    .map(({ item, bagIndex }) => {
      const isEquipable = item.category === 'equipment' && Boolean(item.slot);
      const qty = getItemQty(item);
      const maxStack = getItemMaxStack(item);
      const { w, h } = getItemGridSize(item);
      const gx = item.gridX ?? 0;
      const gy = item.gridY ?? 0;
      const rarityTag =
        item.rarityTier && item.rarityTier >= 2 ? ` · ${formatRarityStars(item.rarityTier)}` : '';
      const tip = `${item.name} (${w}×${h}${item.stackable ? ` · ${qty}/${maxStack}` : ''})${rarityTag}\n${item.description}${isEquipable ? '\nClic para equipar' : ''}`;
      return `
        <button
          type="button"
          class="world-spatial-item is-cat-${item.category} ${w >= 2 ? 'is-wide' : ''} ${h >= 2 ? 'is-tall' : ''} ${isEquipable ? 'is-equipable' : ''}"
          style="grid-column:${gx + 1} / span ${w};grid-row:${gy + 1} / span ${h};"
          data-gmenu-equip-idx="${bagIndex}"
          title="${escapeMenuHtml(tip)}"
        >
          <span class="world-spatial-item-icon" aria-hidden="true">${escapeMenuHtml(item.icon)}</span>
          ${qty > 1 || item.stackable ? `<span class="world-spatial-item-qty">×${qty}</span>` : ''}
          <span class="world-spatial-item-dim">${w}×${h}</span>
        </button>
      `;
    })
    .join('');

  const wornSlotsHtml = EQUIPMENT_SLOTS.map((slotMeta) => {
    const item = ctx.equipment.equipped[slotMeta.id];
    const mods = item ? formatItemModifiersSummary(item.statModifiers) : 'Sin equipar';
    return `
      <button
        type="button"
        class="gmenu-inv-worn-row ${item ? 'is-filled' : 'is-empty'}"
        data-gmenu-unequip="${slotMeta.id}"
        title="${escapeMenuHtml(
          item
            ? `${item.name} (${mods})${item.locked ? '' : ' · Clic para guardar en la mochila'}`
            : `${slotMeta.label}: vacío`
        )}"
      >
        <span class="gmenu-inv-worn-icon" aria-hidden="true">${
          slotMeta.id === 'bag'
            ? `<img class="world-bag-mini-icon" src="${BAG_CLOSED_SPRITE_URL}" alt="" />`
            : item
              ? item.icon
              : slotMeta.icon
        }</span>
        <div class="gmenu-inv-worn-meta">
          <small>${escapeMenuHtml(slotMeta.label)}</small>
          <strong>${item ? escapeMenuHtml(item.name) : 'Ranura vacía'}</strong>
        </div>
        <span class="gmenu-inv-worn-mod">${escapeMenuHtml(mods)}</span>
      </button>
    `;
  }).join('');

  const leftPageHtml = `
    <div class="gmenu-page-head">
      <div class="world-book-bag-head">
        <img
          class="world-bag-satchel-art"
          src="${escapeMenuHtml(pocketSpec.spriteUrl)}"
          alt="${escapeMenuHtml(pocketSpec.label)}"
        />
        <div>
          <span class="gmenu-page-kicker">MOCHILA ORGANIZADA · ${pocketSpec.cols}×${pocketSpec.rows}</span>
          <h2>${escapeMenuHtml(pocketSpec.label)}</h2>
          <p class="gmenu-page-sub">${escapeMenuHtml(pocketSpec.description)}</p>
        </div>
      </div>
    </div>

    <div class="gmenu-filter-pills" role="group" aria-label="Bolsillos de la mochila">
      ${pocketPillsHtml}
    </div>

    <div class="gmenu-bag-capacity-bar">
      <div class="gmenu-bag-capacity-head">
        <span>Espacio en este bolsillo</span>
        <strong>${pocketUsed} / ${pocketTotal} casilleros (${fillPct}%)</strong>
      </div>
      <div class="gmenu-progress-bar is-parchment">
        <div class="gmenu-progress-fill" style="width:${fillPct}%"></div>
      </div>
    </div>

    <div class="world-book-spatial-wrap">
      <div
        class="world-spatial-grid is-book-bag"
        style="--grid-cols:${pocketSpec.cols};--grid-rows:${pocketSpec.rows};"
      >
        ${cellsHtml.join('')}
        ${gridItemsHtml}
      </div>
      ${
        pocketEntries.length === 0
          ? `<div class="gmenu-empty-note">Este bolsillo está vacío. Los objetos que recolectes se ubicarán aquí automáticamente.</div>`
          : ''
      }
    </div>
  `;

  const rightPageHtml = `
    <div class="gmenu-page-head">
      <div>
        <span class="gmenu-page-kicker">ATAVÍO ACTUAL</span>
        <h2>⚔️ Equipamiento Puesto</h2>
        <p class="gmenu-page-sub">Pulsa una ranura equipada para devolver el objeto a su bolsillo.</p>
      </div>
      <button type="button" class="gmenu-parchment-btn" data-gmenu-open="equipo">
        Ver Perfil Completo
      </button>
    </div>

    <div class="gmenu-inv-worn-list">${wornSlotsHtml}</div>

    <div class="gmenu-page-footnote-box">
      <div class="gmenu-footnote-metric">
        <span>Mochila equipada</span>
        <strong>${escapeMenuHtml(bagName)}</strong>
      </div>
      <div class="gmenu-footnote-metric">
        <span>Casilleros totales</span>
        <strong>${usedCellsTotal} / ${bagCap} usados</strong>
      </div>
    </div>
  `;

  return renderOpenBookSpread('inventario', leftPageHtml, rightPageHtml, '', ctx.pageTransition);
}

export function renderActivitiesPage(ctx: GameMenuRenderContext): string {
  const effective = computeEffectiveStats(ctx.profile.baseStats, ctx.equipment);
  const groups = computeActivityBonuses(effective);
  const accents = ['#496a91', '#b36b32', '#7a528e', '#3f7970', '#5e8247'];

  const totalItems = groups.reduce((acc, g) => acc + g.items.length, 0);
  const totalBoosted = groups.reduce(
    (acc, g) => acc + g.items.filter((i) => i.isBoosted).length,
    0
  );

  const renderGroupCard = (group: (typeof groups)[number], index: number): string => {
    const accent = accents[index % accents.length];
    const boostedCount = group.items.filter((i) => i.isBoosted).length;
    const rowsHtml = group.items
      .map(
        (item) => `
          <div class="gmenu-folio-row ${item.isBoosted ? 'is-boosted' : ''}" title="${escapeMenuHtml(item.detail)}">
            <span>${escapeMenuHtml(item.label)} <em>${escapeMenuHtml(item.statShortLabel)}</em></span>
            <strong>${escapeMenuHtml(item.valueText)}</strong>
          </div>
        `
      )
      .join('');

    return `
      <article class="gmenu-folio-card" style="--folio-accent: ${accent};">
        <header class="gmenu-folio-card-head">
          <div class="gmenu-folio-card-title">
            <span class="gmenu-folio-card-icon" aria-hidden="true">${group.icon}</span>
            <h3>${escapeMenuHtml(group.title)}</h3>
          </div>
          <span class="gmenu-folio-card-badge">${boostedCount}/${group.items.length} bonus</span>
        </header>
        <div class="gmenu-folio-card-body">${rowsHtml}</div>
      </article>
    `;
  };

  const splitAt = Math.ceil(groups.length / 2);
  const leftCardsHtml = groups
    .slice(0, splitAt)
    .map((g, i) => renderGroupCard(g, i))
    .join('');
  const rightCardsHtml = groups
    .slice(splitAt)
    .map((g, i) => renderGroupCard(g, splitAt + i))
    .join('');

  const leftPageHtml = `
    <div class="gmenu-page-head">
      <div>
        <span class="gmenu-page-kicker">OFICIOS Y TALENTOS DEL VIAJERO</span>
        <h2>🌿 Actividades y Bonus</h2>
        <p class="gmenu-page-sub">Modificadores activos derivados de tus 8 atributos y tu equipamiento.</p>
      </div>
    </div>
    <div class="gmenu-folio-stack">${leftCardsHtml}</div>
  `;

  const rightPageHtml = `
    <div class="gmenu-page-head">
      <div>
        <span class="gmenu-page-kicker">ESPECIALIDADES EN VIVO</span>
        <h2>Maestrías del Valle</h2>
        <p class="gmenu-page-sub">Equipa prendas, accesorios y herramientas para potenciar cada oficio.</p>
      </div>
      <button type="button" class="gmenu-parchment-btn" data-gmenu-open="equipo">
        ⚔️ Ajustar Equipo
      </button>
    </div>
    <div class="gmenu-folio-stack">${rightCardsHtml}</div>
    <div class="gmenu-page-footnote-box">
      <div class="gmenu-footnote-metric">
        <span>Oficios catalogados</span>
        <strong>${groups.length} ramas · ${totalItems} bonos</strong>
      </div>
      <div class="gmenu-footnote-metric">
        <span>Potenciados por equipo</span>
        <strong>${totalBoosted} de ${totalItems} activos</strong>
      </div>
    </div>
  `;

  return renderOpenBookSpread('actividades', leftPageHtml, rightPageHtml, '', ctx.pageTransition);
}

export function renderCollectionsPage(ctx: GameMenuRenderContext): string {
  const cols = ctx.progress.collections;
  const totalDiscovered = cols.reduce((acc, c) => acc + c.discovered, 0);
  const totalEntries = cols.reduce((acc, c) => acc + c.total, 0);
  const overallPct = Math.min(100, Math.round((totalDiscovered / Math.max(1, totalEntries)) * 100));

  const renderCollectionCard = (card: (typeof cols)[number]): string => {
    const pct = Math.min(100, Math.round((card.discovered / Math.max(1, card.total)) * 100));
    return `
      <article class="gmenu-folio-card gmenu-folio-collection" style="--folio-accent: ${card.accent};">
        <header class="gmenu-folio-card-head">
          <div class="gmenu-folio-card-title">
            <span class="gmenu-folio-card-icon" aria-hidden="true">${card.icon}</span>
            <h3>${escapeMenuHtml(card.title)}</h3>
          </div>
          <span class="gmenu-folio-card-badge">${card.discovered} / ${card.total}</span>
        </header>
        <div class="gmenu-folio-card-body">
          <p class="gmenu-folio-collection-detail">${escapeMenuHtml(card.detail)}</p>
          <div class="gmenu-progress-bar is-parchment">
            <div class="gmenu-progress-fill" style="width: ${pct}%"></div>
          </div>
          <span class="gmenu-folio-collection-pct">${pct}% registrado en el compendio</span>
        </div>
      </article>
    `;
  };

  const splitAt = Math.ceil(cols.length / 2);
  const leftCardsHtml = cols.slice(0, splitAt).map(renderCollectionCard).join('');
  const rightCardsHtml = cols.slice(splitAt).map(renderCollectionCard).join('');

  const leftPageHtml = `
    <div class="gmenu-page-head">
      <div>
        <span class="gmenu-page-kicker">COMPENDIO DE KIMAWEN</span>
        <h2>📚 Colecciones del Valle</h2>
        <p class="gmenu-page-sub">Registro encuadernado de tierras exploradas y linajes conocidos.</p>
      </div>
    </div>

    <div class="gmenu-bag-capacity-bar">
      <div class="gmenu-bag-capacity-head">
        <span>Avance total del Compendio</span>
        <strong>${totalDiscovered} / ${totalEntries} registros (${overallPct}%)</strong>
      </div>
      <div class="gmenu-progress-bar is-parchment">
        <div class="gmenu-progress-fill" style="width:${overallPct}%"></div>
      </div>
    </div>

    <div class="gmenu-folio-stack">${leftCardsHtml}</div>
  `;

  const rightPageHtml = `
    <div class="gmenu-page-head">
      <div>
        <span class="gmenu-page-kicker">HERBARIO Y CARTOGRAFÍA</span>
        <h2>Flora y Notas de Campo</h2>
        <p class="gmenu-page-sub">Semillas recolectadas y apuntes personales grabados sobre tu atlas.</p>
      </div>
      <button type="button" class="gmenu-parchment-btn" data-gmenu-open="mapa">
        🗺 Abrir Mapa
      </button>
    </div>

    <div class="gmenu-folio-stack">${rightCardsHtml}</div>

    <div class="gmenu-page-footnote-box">
      <div class="gmenu-footnote-metric">
        <span>Linaje del viajero</span>
        <strong>${escapeMenuHtml(ctx.profile.latinSpeciesName)}</strong>
      </div>
      <div class="gmenu-footnote-metric">
        <span>Entradas descubiertas</span>
        <strong>${totalDiscovered} registros</strong>
      </div>
    </div>
  `;

  return renderOpenBookSpread('colecciones', leftPageHtml, rightPageHtml, '', ctx.pageTransition);
}

export function renderChallengesPage(ctx: GameMenuRenderContext): string {
  const completedCount = ctx.progress.challenges.filter((c) => c.completed).length;
  const listHtml = ctx.progress.challenges
    .map((ch) => {
      const pct = Math.min(100, Math.round((ch.current / Math.max(1, ch.target)) * 100));
      return `
        <article class="gmenu-challenge-card ${ch.completed ? 'is-complete' : ''}">
          <span class="gmenu-challenge-icon" aria-hidden="true">${ch.icon}</span>
          <div class="gmenu-challenge-main">
            <div class="gmenu-challenge-head">
              <strong>${escapeMenuHtml(ch.title)}</strong>
              <span class="gmenu-challenge-cat">${escapeMenuHtml(ch.category)}</span>
            </div>
            <p>${escapeMenuHtml(ch.description)}</p>
            <div class="gmenu-progress-bar is-parchment">
              <div class="gmenu-progress-fill" style="width:${pct}%"></div>
            </div>
          </div>
          <span class="gmenu-challenge-score">${ch.current}/${ch.target}</span>
        </article>
      `;
    })
    .join('');

  const leftPageHtml = `
    <div class="gmenu-page-head">
      <div>
        <span class="gmenu-page-kicker">DESAFÍOS E HITOS</span>
        <h2>✦ Progreso del Viajero</h2>
        <p class="gmenu-page-sub">Registro acumulativo de metas alcanzadas en tu recorrido por Kimawen.</p>
      </div>
    </div>

    <div class="gmenu-challenge-crest-box">
      <div class="gmenu-challenge-crest-ring">
        <strong>${ctx.progress.challengesPercent}%</strong>
        <span>Completado</span>
      </div>
      <p class="gmenu-challenge-crest-note">
        Has completado <strong>${completedCount} de ${ctx.progress.challenges.length}</strong> hitos iniciales del valle.
      </p>
      <div class="gmenu-progress-bar is-parchment">
        <div class="gmenu-progress-fill" style="width:${ctx.progress.challengesPercent}%"></div>
      </div>
    </div>

    <div class="gmenu-page-footnote-box">
      <div class="gmenu-footnote-metric">
        <span>Asentamientos revelados</span>
        <strong>${ctx.progress.discoveredSettlements} / ${ctx.progress.totalPlayableSettlements}</strong>
      </div>
      <div class="gmenu-footnote-metric">
        <span>Marcadores en el atlas</span>
        <strong>${ctx.progress.customMarkersCount} / 25</strong>
      </div>
    </div>
  `;

  const rightPageHtml = `
    <div class="gmenu-page-head">
      <div>
        <span class="gmenu-page-kicker">METAS ACTIVAS</span>
        <h2>Registro de Hitos</h2>
        <p class="gmenu-page-sub">Se actualizan automáticamente al equipar objetos, explorar y marcar el mapa.</p>
      </div>
      <button type="button" class="gmenu-parchment-btn" data-gmenu-open="misiones">
        📜 Ir a Misiones
      </button>
    </div>
    <div class="gmenu-challenges-stack">${listHtml}</div>
  `;

  return renderOpenBookSpread('desafios', leftPageHtml, rightPageHtml, '', ctx.pageTransition);
}

export function renderQuestsPage(ctx: GameMenuRenderContext): string {
  const chapters = ctx.progress.questChapters;
  const activeChapter =
    chapters.find((ch) => ch.id === ctx.selectedQuestChapterId) ?? chapters[0];
  const allQuests = ctx.progress.quests;
  const activeQuest =
    allQuests.find((q) => q.id === ctx.selectedQuestId) ??
    activeChapter?.quests[0] ??
    allQuests[0];

  const totalMissions = allQuests.length;
  const completedMissions = allQuests.filter((q) => q.completed).length;

  const indexHtml = chapters
    .map((chapter) => {
      const isExpanded = chapter.id === activeChapter?.id;
      const doneInChapter = chapter.quests.filter((q) => q.completed).length;

      const missionsListHtml = isExpanded
        ? `
          <ul class="gmenu-chapter-missions" role="list">
            ${chapter.quests
              .map((q) => {
                const isSelected = activeQuest?.id === q.id;
                const statusIcon = q.completed ? '✓' : q.status === 'upcoming' ? '🔒' : '✦';
                return `
                  <li>
                    <button
                      type="button"
                      class="gmenu-chapter-mission-btn ${isSelected ? 'is-selected' : ''} ${q.completed ? 'is-complete' : ''} ${q.status === 'upcoming' ? 'is-upcoming' : ''}"
                      data-gmenu-select-quest="${q.id}"
                    >
                      <span class="gmenu-mission-bullet" aria-hidden="true">${statusIcon}</span>
                      <span class="gmenu-mission-entry-text">
                        <strong>Misión ${q.missionNumber}: ${escapeMenuHtml(q.title)}</strong>
                        <small>${q.kind === 'principal' ? 'Historia principal' : 'Encargo secundario'} · ${escapeMenuHtml(q.completed ? 'Completada' : q.progressText)}</small>
                      </span>
                    </button>
                  </li>
                `;
              })
              .join('')}
          </ul>
        `
        : '';

      return `
        <div class="gmenu-chapter-block ${isExpanded ? 'is-expanded' : ''} ${chapter.unlocked ? '' : 'is-locked'}" style="--chapter-accent: ${chapter.accent};">
          <button
            type="button"
            class="gmenu-chapter-header-btn"
            data-gmenu-select-chapter="${chapter.id}"
            aria-expanded="${isExpanded ? 'true' : 'false'}"
          >
            <span class="gmenu-chapter-icon" aria-hidden="true">${chapter.icon}</span>
            <span class="gmenu-chapter-titles">
              <strong>${escapeMenuHtml(chapter.title)}: ${escapeMenuHtml(chapter.subtitle)}</strong>
              <small>${escapeMenuHtml(chapter.continentName)} · ${doneInChapter}/${chapter.quests.length} misiones</small>
            </span>
            <span class="gmenu-chapter-chevron" aria-hidden="true">${isExpanded ? '▾' : '▸'}</span>
          </button>
          ${missionsListHtml}
        </div>
      `;
    })
    .join('');

  const leftPageHtml = `
    <div class="gmenu-page-head">
      <div>
        <span class="gmenu-page-kicker">ÍNDICE DE CAPÍTULOS · ${chapters.length} CONTINENTES</span>
        <h2>📜 Libro de Misiones</h2>
        <p class="gmenu-page-sub">${completedMissions} de ${totalMissions} misiones completadas · Selecciona un capítulo y una misión.</p>
      </div>
    </div>
    <div class="gmenu-chapters-index">${indexHtml}</div>
  `;

  const questChapterMeta = activeQuest
    ? chapters.find((ch) => ch.id === activeQuest.chapterId) ?? activeChapter
    : activeChapter;

  const rightPageHtml = activeQuest
    ? `
      <div class="gmenu-quest-detail-header">
        <div class="gmenu-quest-detail-kicker-row">
          <span class="gmenu-page-kicker">
            ${escapeMenuHtml((questChapterMeta?.continentName ?? 'KIMAWEN').toUpperCase())} · ${activeQuest.kind === 'principal' ? 'HISTORIA PRINCIPAL' : 'ENCARGO SECUNDARIO'}
          </span>
          <span class="gmenu-quest-badge is-${activeQuest.completed ? 'completed' : activeQuest.status === 'upcoming' ? 'upcoming' : activeQuest.kind}">
            ${activeQuest.completed ? '✓ Completada' : activeQuest.status === 'upcoming' ? '🔒 Próximo capítulo' : '✦ En curso'}
          </span>
        </div>
        <h2 class="gmenu-quest-detail-title">
          Capítulo ${activeQuest.chapterNumber} · Misión ${activeQuest.missionNumber}: ${escapeMenuHtml(activeQuest.title)}
        </h2>
        <p class="gmenu-quest-detail-sub">
          ${escapeMenuHtml(questChapterMeta?.subtitle ?? '')} · Encargo de <strong>${escapeMenuHtml(activeQuest.giver)}</strong>
        </p>
      </div>

      ${renderQuestIllustrationSvg(
        activeQuest.illustrationTheme,
        `${questChapterMeta?.continentName ?? 'Kimawen'} — ${activeQuest.location}`
      )}

      <div class="gmenu-quest-detail-meta-strip">
        <span>📍 <strong>Ubicación:</strong> ${escapeMenuHtml(activeQuest.location)}</span>
        <span>🧭 <strong>Estado:</strong> ${escapeMenuHtml(activeQuest.progressText)}</span>
      </div>

      <p class="gmenu-quest-detail-story">${escapeMenuHtml(activeQuest.summary)}</p>

      <div class="gmenu-quest-steps-box">
        <span class="gmenu-quest-box-label">INSTRUCCIONES Y OBJETIVOS</span>
        <ul class="gmenu-quest-steps-list">
          ${activeQuest.instructions
            .map(
              (step) => `
                <li class="${step.done ? 'is-done' : ''}">
                  <span class="gmenu-step-check" aria-hidden="true">${step.done ? '✓' : '○'}</span>
                  <span>${escapeMenuHtml(step.label)}</span>
                </li>
              `
            )
            .join('')}
        </ul>
      </div>

      <div class="gmenu-quest-rewards-footer">
        <div class="gmenu-quest-rewards">
          <span class="gmenu-quest-box-label">RECOMPENSAS</span>
          <div class="gmenu-reward-chips">
            ${activeQuest.rewards.map((r) => `<span class="gmenu-reward-chip">✦ ${escapeMenuHtml(r)}</span>`).join('')}
          </div>
        </div>
        <button type="button" class="gmenu-parchment-btn" data-gmenu-open="mapa">🗺 Ver en el Mapa</button>
      </div>
    `
    : `<div class="gmenu-empty-note">Selecciona una misión en la página izquierda para ver sus detalles.</div>`;

  return renderOpenBookSpread(
    'misiones',
    leftPageHtml,
    rightPageHtml,
    'gmenu-spread-quests',
    ctx.pageTransition
  );
}

export function renderMailPage(ctx: GameMenuRenderContext): string {
  const activeLetter =
    ctx.progress.letters.find((l) => l.id === ctx.selectedMailId) ?? ctx.progress.letters[0];

  const listHtml = ctx.progress.letters
    .map((letter) => {
      const isUnread = !ctx.readMailIds.has(letter.id);
      const isSelected = activeLetter?.id === letter.id;
      return `
        <button
          type="button"
          class="gmenu-mail-item ${isSelected ? 'is-selected' : ''} ${isUnread ? 'is-unread' : ''}"
          data-gmenu-select-mail="${letter.id}"
        >
          <span class="gmenu-mail-seal" aria-hidden="true">${letter.sealIcon}</span>
          <div class="gmenu-mail-item-meta">
            <strong>${escapeMenuHtml(letter.subject)}</strong>
            <span>${escapeMenuHtml(letter.sender)} · ${escapeMenuHtml(letter.dateLabel)}</span>
          </div>
          ${isUnread ? '<span class="gmenu-mail-dot" title="Sin leer"></span>' : ''}
        </button>
      `;
    })
    .join('');

  const letterBodyHtml = activeLetter
    ? `
      <div class="gmenu-letter-sheet">
        <header class="gmenu-letter-head">
          <div>
            <span class="gmenu-page-kicker">${escapeMenuHtml(activeLetter.senderRole.toUpperCase())}</span>
            <h3>${escapeMenuHtml(activeLetter.subject)}</h3>
            <p class="gmenu-letter-meta">De: <strong>${escapeMenuHtml(activeLetter.sender)}</strong> · ${escapeMenuHtml(activeLetter.dateLabel)}</p>
          </div>
          <span class="gmenu-wax-seal" aria-hidden="true">${activeLetter.sealIcon}</span>
        </header>
        <div class="gmenu-letter-body">
          ${activeLetter.bodyParagraphs.map((p) => `<p>${escapeMenuHtml(p)}</p>`).join('')}
        </div>
      </div>
    `
    : `<div class="gmenu-empty-note">No hay cartas en tu buzón todavía.</div>`;

  const leftPageHtml = `
    <div class="gmenu-page-head">
      <div>
        <span class="gmenu-page-kicker">CORREO DEL VALLE</span>
        <h2>✉️ Correspondencia</h2>
        <p class="gmenu-page-sub">Cartas de vecinos, gremios y viajeros de Kimawen.</p>
      </div>
    </div>
    <div class="gmenu-mail-list">${listHtml}</div>
  `;

  return renderOpenBookSpread('correo', leftPageHtml, letterBodyHtml, '', ctx.pageTransition);
}

export function renderSettingsPage(ctx: GameMenuRenderContext): string {
  const mapOptionsHtml = [
    ...ctx.availableMaps.map((entry) => {
      const selected = entry.filename === ctx.activeFilename ? ' selected' : '';
      return `<option value="${escapeMenuHtml(entry.filename)}"${selected}>${escapeMenuHtml(entry.name)} (${entry.width}×${entry.height})</option>`;
    }),
    `<option value="__starter__"${ctx.activeFilename === '__starter__' ? ' selected' : ''}>Parcela Inicial del Valle (base integrada)</option>`,
  ].join('');

  const leftPageHtml = `
    <div class="gmenu-page-head">
      <div>
        <span class="gmenu-page-kicker">PARTIDA Y ESCENARIO</span>
        <h2>⚙ Viaje y Preferencias</h2>
        <p class="gmenu-page-sub">Escenario actual: <strong>${escapeMenuHtml(ctx.activeMapName)}</strong></p>
      </div>
    </div>

    <div class="gmenu-setting-group">
      <label class="gmenu-field-label" for="gmenu-map-select">Escenario activo</label>
      <select id="gmenu-map-select" class="gmenu-select" data-gmenu-map-select>
        ${mapOptionsHtml}
      </select>
    </div>

    <label class="gmenu-check-row">
      <input type="checkbox" data-gmenu-toggle-nameplate ${ctx.showNameplate ? 'checked' : ''} />
      <span>Mostrar etiqueta de nombre sobre el personaje</span>
    </label>

    <div class="gmenu-setting-group">
      <div class="gmenu-setting-head">
        <strong>🔊 Audio</strong>
        <button type="button" class="gmenu-mini-parchment-btn" data-gmenu-action="reset-audio">Restaurar</button>
      </div>
      <label class="gmenu-slider-row">
        <div><span>Música</span><strong data-gmenu-audio-val="music">${Math.round(ctx.audioSettings.musicVolume * 100)}%</strong></div>
        <input type="range" min="0" max="100" step="5" value="${Math.round(ctx.audioSettings.musicVolume * 100)}" data-gmenu-audio="music" />
      </label>
      <label class="gmenu-slider-row">
        <div><span>Efectos (SFX)</span><strong data-gmenu-audio-val="sfx">${Math.round(ctx.audioSettings.sfxVolume * 100)}%</strong></div>
        <input type="range" min="0" max="100" step="5" value="${Math.round(ctx.audioSettings.sfxVolume * 100)}" data-gmenu-audio="sfx" />
      </label>
    </div>

    <div class="gmenu-settings-footer-actions">
      <button type="button" class="gmenu-parchment-btn is-primary" data-gmenu-action="close">
        ✦ Continuar aventura
      </button>
      <button type="button" class="gmenu-parchment-btn is-danger" data-gmenu-action="exit-title">
        🚪 ${escapeMenuHtml(ctx.exitLabel)}
      </button>
    </div>
  `;

  const rightPageHtml = `
    <div class="gmenu-page-head">
      <div>
        <span class="gmenu-page-kicker">CONTROL DE CÁMARA HD-2D</span>
        <h2>🎥 Cámara y Zoom</h2>
        <p class="gmenu-page-sub">Gira con <kbd>Q</kbd>/<kbd>E</kbd> o rueda · Paneo con clic derecho</p>
      </div>
    </div>

    <div class="gmenu-cam-steppers">
      <div class="gmenu-cam-box">
        <span>Ángulo actual</span>
        <div class="gmenu-stepper">
          <button type="button" class="gmenu-mini-parchment-btn" data-gmenu-action="rot-left">↺</button>
          <strong data-gmenu-cam-angle>${ctx.cameraAngleDeg}°</strong>
          <button type="button" class="gmenu-mini-parchment-btn" data-gmenu-action="rot-right">↻</button>
        </div>
      </div>
      <div class="gmenu-cam-box">
        <span>Zoom (125%–250%)</span>
        <div class="gmenu-stepper">
          <button type="button" class="gmenu-mini-parchment-btn" data-gmenu-action="zoom-out">−</button>
          <strong data-gmenu-cam-zoom>${ctx.cameraZoomPercent}%</strong>
          <button type="button" class="gmenu-mini-parchment-btn" data-gmenu-action="zoom-in">+</button>
        </div>
      </div>
    </div>

    <div class="gmenu-setting-group">
      <label class="gmenu-slider-row">
        <div><span>Velocidad de rotación</span><strong data-gmenu-cam-val="rotation">${ctx.cameraSettings.rotationSpeed.toFixed(1)}×</strong></div>
        <input type="range" min="${MIN_CAMERA_SPEED}" max="${MAX_CAMERA_SPEED}" step="0.1" value="${ctx.cameraSettings.rotationSpeed.toFixed(1)}" data-gmenu-cam="rotation" />
      </label>
      <label class="gmenu-slider-row">
        <div><span>Movimiento de cámara</span><strong data-gmenu-cam-val="pan">${ctx.cameraSettings.panSpeed.toFixed(1)}×</strong></div>
        <input type="range" min="${MIN_CAMERA_SPEED}" max="${MAX_CAMERA_SPEED}" step="0.1" value="${ctx.cameraSettings.panSpeed.toFixed(1)}" data-gmenu-cam="pan" />
      </label>
      <label class="gmenu-slider-row">
        <div><span>Velocidad de zoom</span><strong data-gmenu-cam-val="zoom">${ctx.cameraSettings.zoomSpeed.toFixed(1)}×</strong></div>
        <input type="range" min="${MIN_CAMERA_SPEED}" max="${MAX_CAMERA_SPEED}" step="0.1" value="${ctx.cameraSettings.zoomSpeed.toFixed(1)}" data-gmenu-cam="zoom" />
      </label>
    </div>

    <div class="gmenu-cam-footer-btns">
      <button type="button" class="gmenu-parchment-btn" data-gmenu-action="reset-camera">🎯 Centrar cámara (R)</button>
      <button type="button" class="gmenu-parchment-btn" data-gmenu-action="reset-camera-speeds">↺ Restaurar velocidades</button>
    </div>
  `;

  return renderOpenBookSpread('ajustes', leftPageHtml, rightPageHtml, '', ctx.pageTransition);
}
