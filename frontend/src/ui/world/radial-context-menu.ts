import {
  computeRadialClockLayout,
  type RadialClockSlot,
  type RadialMenuActionInput,
} from '../../core/world';

const WHEEL_SIZE = 420;
const CENTER = WHEEL_SIZE / 2; // 210
const R_INNER = 76;
const R_OUTER = 198;
const R_LABEL = 139;
const SECTOR_GAP_DEG = 2.0;

export interface RadialContextMenuOpenOptions {
  readonly title: string;
  readonly icon: string;
  readonly subtitle?: string;
  readonly actions: readonly RadialMenuActionInput[];
  /** Coordenadas de anclaje del centro del círculo (en píxeles relativos al viewport/cliente). */
  readonly anchorClientX: number;
  readonly anchorClientY: number;
  readonly onSelectAction: (actionId: string) => void;
  readonly onClose: () => void;
}

interface RadialMenuLevelState {
  readonly title: string;
  readonly icon: string;
  readonly subtitle?: string;
  readonly actions: readonly RadialMenuActionInput[];
  page: number;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number): {
  x: number;
  y: number;
} {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function buildAnnularSectorPath(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startDeg: number,
  endDeg: number
): string {
  const outerStart = polarToCartesian(cx, cy, rOuter, startDeg);
  const outerEnd = polarToCartesian(cx, cy, rOuter, endDeg);
  const innerEnd = polarToCartesian(cx, cy, rInner, endDeg);
  const innerStart = polarToCartesian(cx, cy, rInner, startDeg);
  const largeArc = endDeg - startDeg > 180 ? 1 : 0;

  return [
    `M ${outerStart.x.toFixed(2)} ${outerStart.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${outerEnd.x.toFixed(2)} ${outerEnd.y.toFixed(2)}`,
    `L ${innerEnd.x.toFixed(2)} ${innerEnd.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${innerStart.x.toFixed(2)} ${innerStart.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function formatRadialLabel(label: string): string {
  const cleaned = label
    .replace(/^Plantar\s+Semillas\s+de\s+/i, '')
    .replace(/^Semillas\s+de\s+/i, '')
    .trim();
  if (cleaned.length <= 24) return cleaned;
  return `${cleaned.slice(0, 22).trimEnd()}…`;
}

/**
 * Menú radial translúcido tipo reloj de 12 casilleros (estilo Los Sims / Fortnite):
 * - El centro queda abierto sobre el objeto enfocado.
 * - Alrededor se dibujan los 12 casilleros del reloj (1..12).
 * - Casillero 8: «Volver» (al menú padre si es submenú, o cerrar/deseleccionar) en pág. 1, o «Anterior» en págs. > 1.
 * - Casillero 4: «Siguiente» cuando existen más opciones que casilleros disponibles.
 * - Soporta submenús anidados (ej. Parcela -> Sembrar -> Semillas de la bolsa) sin soltar el foco 3D.
 */
export class RadialContextMenu {
  private readonly host: HTMLElement;
  private readonly stageRoot: HTMLElement;
  private currentOptions: RadialContextMenuOpenOptions | null = null;
  private levelStack: RadialMenuLevelState[] = [];

  constructor(host: HTMLElement, stageRoot: HTMLElement) {
    this.host = host;
    this.stageRoot = stageRoot;
  }

  public isOpen(): boolean {
    return this.currentOptions !== null && !this.host.classList.contains('hidden');
  }

  public open(options: RadialContextMenuOpenOptions): void {
    this.currentOptions = options;
    this.levelStack = [
      {
        title: options.title,
        icon: options.icon,
        subtitle: options.subtitle,
        actions: options.actions,
        page: 0,
      },
    ];
    this.render();
  }

  public close(notify = false): void {
    const prev = this.currentOptions;
    this.currentOptions = null;
    this.levelStack = [];
    this.host.classList.add('hidden');
    this.host.innerHTML = '';
    if (notify && prev) {
      prev.onClose();
    }
  }

  private render(): void {
    const opts = this.currentOptions;
    const level = this.levelStack[this.levelStack.length - 1];
    if (!opts || !level) return;

    const hasParentMenu = this.levelStack.length > 1;
    const layout = computeRadialClockLayout(level.actions, level.page, hasParentMenu);
    const halfGap = SECTOR_GAP_DEG / 2;

    const sectorsSvg = layout.slots
      .map((slot) => this.renderSectorPath(slot, halfGap))
      .join('');

    const labelsHtml = layout.slots
      .filter((slot) => slot.role !== 'empty')
      .map((slot) => this.renderSlotLabel(slot))
      .join('');

    const pagePillHtml = layout.hasPagination
      ? `<span class="world-radial-page-pill">Pág. ${layout.page + 1}/${layout.totalPages}</span>`
      : '';

    const defaultSubtext = level.subtitle ?? 'Elegí una acción alrededor del objeto';

    this.host.classList.remove('hidden');
    this.host.innerHTML = `
      <div class="world-radial-wrap" role="menu" aria-label="${escapeHtml(level.title)}">
        <div class="world-radial-header">
          <div class="world-radial-header-top">
            <span class="world-radial-header-icon" aria-hidden="true">${escapeHtml(level.icon)}</span>
            <strong class="world-radial-header-title">${escapeHtml(level.title)}</strong>
            ${pagePillHtml}
          </div>
          <div class="world-radial-header-sub" data-radial-subtext>${escapeHtml(defaultSubtext)}</div>
        </div>

        <div class="world-radial-wheel" style="width:${WHEEL_SIZE}px;height:${WHEEL_SIZE}px">
          <svg
            class="world-radial-svg"
            viewBox="0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}"
            width="${WHEEL_SIZE}"
            height="${WHEEL_SIZE}"
            aria-hidden="false"
          >
            <circle
              class="world-radial-focus-ring"
              cx="${CENTER}"
              cy="${CENTER}"
              r="${R_INNER - 7}"
            />
            ${sectorsSvg}
          </svg>
          <div class="world-radial-labels">${labelsHtml}</div>
        </div>
      </div>
    `;

    this.positionCentered(opts.anchorClientX, opts.anchorClientY);
    this.bindEvents(defaultSubtext);
  }

  private renderSectorPath(slot: RadialClockSlot, halfGap: number): string {
    const d = buildAnnularSectorPath(
      CENTER,
      CENTER,
      R_INNER,
      R_OUTER,
      slot.startAngleDeg + halfGap,
      slot.endAngleDeg - halfGap
    );

    const classes = ['world-radial-sector', `is-${slot.role}`];
    if (slot.primary) classes.push('is-primary');
    if (slot.disabled) classes.push('is-disabled');

    if (slot.role === 'empty') {
      return `<path class="${classes.join(' ')}" d="${d}" data-radial-clock="${slot.clockNumber}" />`;
    }

    const hoverText = slot.tooltip ?? slot.label ?? '';
    return `
      <path
        class="${classes.join(' ')}"
        d="${d}"
        role="menuitem"
        tabindex="0"
        data-radial-clock="${slot.clockNumber}"
        data-radial-role="${slot.role}"
        ${slot.actionId ? `data-radial-action-id="${escapeHtml(slot.actionId)}"` : ''}
        ${slot.disabled ? 'data-radial-disabled="true"' : ''}
        data-radial-hover="${escapeHtml(hoverText)}"
        aria-label="${escapeHtml(hoverText)}"
      >
        <title>${escapeHtml(hoverText)}</title>
      </path>
    `;
  }

  private renderSlotLabel(slot: RadialClockSlot): string {
    const pos = polarToCartesian(CENTER, CENTER, R_LABEL, slot.midAngleDeg);
    const shortLabel = formatRadialLabel(slot.label ?? '');
    const classes = ['world-radial-slot-label', `is-${slot.role}`];
    if (slot.primary) classes.push('is-primary');
    if (slot.disabled) classes.push('is-disabled');

    const badgeHtml = slot.badge
      ? `<span class="world-radial-slot-badge">${escapeHtml(slot.badge)}</span>`
      : '';

    return `
      <div
        class="${classes.join(' ')}"
        style="left:${pos.x.toFixed(1)}px;top:${pos.y.toFixed(1)}px"
        aria-hidden="true"
      >
        <span class="world-radial-slot-icon">${escapeHtml(slot.icon ?? '')}</span>
        <span class="world-radial-slot-text">${escapeHtml(shortLabel)}</span>
        ${badgeHtml}
      </div>
    `;
  }

  private positionCentered(anchorClientX: number, anchorClientY: number): void {
    const stageRect = this.stageRoot.getBoundingClientRect();
    const wrapEl = this.host.querySelector<HTMLElement>('.world-radial-wrap');

    // En ventanas angostas o móviles verticales, escalar proporcionalmente sin deformar el círculo
    const availableW = Math.max(220, stageRect.width - 28);
    const availableH = Math.max(240, stageRect.height - 96);
    const scale = Math.min(1, availableW / WHEEL_SIZE, availableH / WHEEL_SIZE);
    if (wrapEl) {
      wrapEl.style.transform = scale < 0.999 ? `scale(${scale.toFixed(3)})` : '';
    }

    const halfVisual = (WHEEL_SIZE * scale) / 2;
    const marginX = halfVisual + 12;
    const marginTop = halfVisual + 82; // Espacio para el encabezado sobre el círculo
    const marginBottom = halfVisual + 14;

    const rawCenterX = anchorClientX - stageRect.left;
    const rawCenterY = anchorClientY - stageRect.top;

    const clampedX = Math.max(marginX, Math.min(stageRect.width - marginX, rawCenterX));
    const clampedY = Math.max(marginTop, Math.min(stageRect.height - marginBottom, rawCenterY));

    this.host.style.left = `${Math.round(clampedX)}px`;
    this.host.style.top = `${Math.round(clampedY)}px`;
  }

  private bindEvents(defaultSubtext: string): void {
    const subtextEl = this.host.querySelector<HTMLElement>('[data-radial-subtext]');

    this.host.querySelectorAll<SVGPathElement>('[data-radial-role]').forEach((sector) => {
      const hoverText = sector.dataset.radialHover || defaultSubtext;

      // Evita que el clic de mouse aplique `:focus` nativo sobre el `<path>` SVG y dibuje un rectángulo
      sector.addEventListener('mousedown', (event) => {
        event.preventDefault();
      });

      sector.addEventListener('pointerenter', () => {
        if (subtextEl) subtextEl.textContent = hoverText;
      });
      sector.addEventListener('pointerleave', () => {
        if (subtextEl) subtextEl.textContent = defaultSubtext;
      });

      const activate = (): void => {
        const opts = this.currentOptions;
        const activeLevel = this.levelStack[this.levelStack.length - 1];
        if (!opts || !activeLevel) return;

        const role = sector.dataset.radialRole;
        if (role === 'back') {
          if (this.levelStack.length > 1) {
            this.levelStack.pop();
            this.render();
          } else {
            this.close(true);
          }
          return;
        }
        if (role === 'prev') {
          activeLevel.page = Math.max(0, activeLevel.page - 1);
          this.render();
          return;
        }
        if (role === 'next') {
          activeLevel.page += 1;
          this.render();
          return;
        }

        const actionId = sector.dataset.radialActionId;
        if (!actionId) return;

        const chosen = activeLevel.actions.find((a) => a.id === actionId);
        if (chosen?.submenu && !chosen.disabled) {
          this.levelStack.push({
            title: chosen.submenu.title,
            icon: chosen.submenu.icon,
            subtitle: chosen.submenu.subtitle,
            actions: chosen.submenu.actions,
            page: 0,
          });
          this.render();
          return;
        }

        const cb = opts.onSelectAction;
        this.close(false);
        cb(actionId);
      };

      sector.addEventListener('click', (event) => {
        event.stopPropagation();
        activate();
      });

      sector.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          activate();
        }
      });
    });
  }
}
