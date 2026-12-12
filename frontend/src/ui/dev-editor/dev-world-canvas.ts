import {
  getReleaseStatusMeta,
  WORLD_MAP_MAX_ZOOM,
  type SettlementKind,
  type WorldAtlasDocument,
  type WorldContinent,
  type WorldRegion,
  type WorldReleaseStatus,
  type WorldSettlement,
} from '../../core/world-atlas';

export type WorldSelection =
  | { type: 'world' }
  | { type: 'continent'; id: string }
  | { type: 'region'; id: string }
  | { type: 'settlement'; id: string };

export type WorldCanvasMode = 'select' | 'place-settlement' | 'reposition';

export interface WorldCanvasVisibility {
  continents: boolean;
  regions: boolean;
  kinds: Record<SettlementKind, boolean>;
  statusFilter: WorldReleaseStatus | 'todas';
  onlyWithPlan: boolean;
  smartZoomLabels: boolean;
  searchQuery: string;
}

export interface DevWorldCanvasOptions {
  host: HTMLElement;
  onSelect: (selection: WorldSelection) => void;
  onMapClick: (normX: number, normY: number) => void;
}

interface PositionedPin {
  el: HTMLElement;
  normX: number;
  normY: number;
  minZoom: number;
  alwaysShow: boolean;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Visor interactivo del Mapa Mundi en Escala 6 (7668×5460 WebP):
 * - Zoom mínimo ajustado al encuadre completo y paneo acotado (sin vacíos azules).
 * - Capa HUD de etiquetas 1:1 fuera del contenedor escalado para nitidez absoluta a cualquier zoom.
 */
export class DevWorldCanvas {
  private readonly host: HTMLElement;
  private readonly onSelect: (selection: WorldSelection) => void;
  private readonly onMapClick: (normX: number, normY: number) => void;

  private viewportEl!: HTMLDivElement;
  private stageEl!: HTMLDivElement;
  private baseImgEl!: HTMLImageElement;
  private overlayImgEl!: HTMLImageElement;
  private markersEl!: HTMLDivElement;
  private zoomBadgeEl!: HTMLSpanElement;
  private metricsBadgeEl!: HTMLDivElement;
  private resizeObserver: ResizeObserver | null = null;

  private scale = 1;
  private minScale = 0.15;
  // Sobre Escala 6 (7668×5460), 115% (1.15×) es el punto máximo sin pérdida de nitidez ni pixelación
  private readonly maxScale = WORLD_MAP_MAX_ZOOM;
  private offsetX = 0;
  private offsetY = 0;
  private hasFittedOnce = false;

  private isDragging = false;
  private dragMoved = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragOriginX = 0;
  private dragOriginY = 0;

  private mapWidth = 7668;
  private mapHeight = 5460;
  private mode: WorldCanvasMode = 'select';
  private smartZoomEnabled = true;
  private pins: PositionedPin[] = [];

  constructor(options: DevWorldCanvasOptions) {
    this.host = options.host;
    this.onSelect = options.onSelect;
    this.onMapClick = options.onMapClick;

    this.mountDom();
    this.bindEvents();
  }

  public dispose(): void {
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.host.innerHTML = '';
  }

  public setMode(mode: WorldCanvasMode): void {
    this.mode = mode;
    this.viewportEl.dataset.mode = mode;
  }

  public setLayers(baseUrl: string, overlayUrl: string | null, overlayOpacity: number): void {
    if (this.baseImgEl.getAttribute('src') !== baseUrl) {
      this.baseImgEl.src = baseUrl;
    }
    if (overlayUrl) {
      if (this.overlayImgEl.getAttribute('src') !== overlayUrl) {
        this.overlayImgEl.src = overlayUrl;
      }
      this.overlayImgEl.style.opacity = String(Math.max(0, Math.min(1, overlayOpacity)));
      this.overlayImgEl.classList.remove('hidden');
    } else {
      this.overlayImgEl.classList.add('hidden');
    }
  }

  public renderOverlays(
    atlas: WorldAtlasDocument,
    visibility: WorldCanvasVisibility,
    selection: WorldSelection
  ): void {
    this.mapWidth = atlas.world.imageWidth || 7668;
    this.mapHeight = atlas.world.imageHeight || 5460;
    this.stageEl.style.width = `${this.mapWidth}px`;
    this.stageEl.style.height = `${this.mapHeight}px`;

    if (this.metricsBadgeEl) {
      const wKm = Math.round(atlas.world.widthKm || 5112).toLocaleString('es-AR');
      const hKm = Math.round(atlas.world.heightKm || 3640).toLocaleString('es-AR');
      const totalKm2 = Math.round(atlas.world.totalAreaKm2 || 18607680).toLocaleString('es-AR');
      const landKm2 = Math.round(atlas.world.landAreaKm2 || 3917984).toLocaleString('es-AR');
      const landPct = atlas.world.totalAreaKm2
        ? ((atlas.world.landAreaKm2 / atlas.world.totalAreaKm2) * 100).toFixed(1).replace('.', ',')
        : '21,1';
      this.metricsBadgeEl.innerHTML =
        `<span>📐 <strong>${wKm} × ${hKm} km</strong></span>` +
        `<span>🌐 Total: <strong>${totalKm2} km²</strong></span>` +
        `<span>🏝 Tierra: <strong>${landKm2} km²</strong> (${landPct}%)</span>`;
    }

    this.updateMinScale();
    if (!this.hasFittedOnce) {
      this.fitToViewport();
      this.hasFittedOnce = true;
    }

    const query = visibility.searchQuery.trim().toLowerCase();
    this.smartZoomEnabled = visibility.smartZoomLabels && !query && !visibility.onlyWithPlan;

    const parts: string[] = [];

    if (visibility.continents) {
      for (const cont of atlas.continents) {
        const isSelected = selection.type === 'continent' && selection.id === cont.id;
        parts.push(this.renderContinentMarker(cont, isSelected));
      }
    }

    if (visibility.regions) {
      for (const region of atlas.regions) {
        if (visibility.statusFilter !== 'todas' && region.status !== visibility.statusFilter) {
          continue;
        }
        if (query) {
          const hay = `${region.name} ${region.originalName} ${region.title}`.toLowerCase();
          if (!hay.includes(query)) continue;
        }
        const isSelected = selection.type === 'region' && selection.id === region.id;
        parts.push(this.renderRegionMarker(region, isSelected));
      }
    }

    for (const s of atlas.settlements) {
      if (!visibility.kinds[s.kind]) continue;
      if (visibility.statusFilter !== 'todas' && s.status !== visibility.statusFilter) continue;
      if (visibility.onlyWithPlan && !s.planId) continue;
      if (query) {
        const hay = `${s.name} ${s.originalName} ${s.notes}`.toLowerCase();
        if (!hay.includes(query)) continue;
      }
      const isSelected = selection.type === 'settlement' && selection.id === s.id;
      parts.push(this.renderSettlementMarker(s, isSelected));
    }

    this.markersEl.innerHTML = parts.join('');
    this.cachePins();
    this.applyTransform();
  }

  public fitToViewport(): void {
    this.updateMinScale();
    this.scale = this.minScale;
    this.clampOffsets();
    this.applyTransform();
  }

  public zoomBy(factor: number): void {
    const rect = this.viewportEl.getBoundingClientRect();
    this.zoomAt(rect.width / 2, rect.height / 2, factor);
  }

  public focusPoint(normX: number, normY: number, targetScale?: number): void {
    const rect = this.viewportEl.getBoundingClientRect();
    const vw = rect.width || 960;
    const vh = rect.height || 600;
    this.updateMinScale();
    if (targetScale) {
      this.scale = Math.max(
        this.minScale,
        Math.min(this.maxScale, Math.max(this.scale, targetScale))
      );
    }
    this.offsetX = vw / 2 - normX * this.mapWidth * this.scale;
    this.offsetY = vh / 2 - normY * this.mapHeight * this.scale;
    this.clampOffsets();
    this.applyTransform();
  }

  private mountDom(): void {
    this.host.innerHTML = `
      <div class="dev-world-viewport" data-mode="select">
        <div class="dev-world-stage">
          <img class="dev-world-layer-img" data-world-base-img alt="Mapa base del mundo" draggable="false" />
          <img class="dev-world-layer-img dev-world-layer-overlay hidden" data-world-overlay-img alt="Capa superpuesta" draggable="false" />
        </div>
        <div class="dev-world-markers" data-world-markers></div>
        <div class="dev-world-metrics-badge" data-world-metrics-badge></div>
        <div class="dev-world-zoom-controls">
          <button type="button" class="dev-mini-btn" data-zoom-out title="Alejar">−</button>
          <span class="dev-world-zoom-badge" data-zoom-badge>100%</span>
          <button type="button" class="dev-mini-btn" data-zoom-in title="Acercar">+</button>
          <button type="button" class="dev-mini-btn" data-zoom-fit title="Encajar mapa completo">Encajar</button>
        </div>
      </div>
    `;

    this.viewportEl = this.host.querySelector<HTMLDivElement>('.dev-world-viewport')!;
    this.stageEl = this.host.querySelector<HTMLDivElement>('.dev-world-stage')!;
    this.baseImgEl = this.host.querySelector<HTMLImageElement>('[data-world-base-img]')!;
    this.overlayImgEl = this.host.querySelector<HTMLImageElement>('[data-world-overlay-img]')!;
    this.markersEl = this.host.querySelector<HTMLDivElement>('[data-world-markers]')!;
    this.zoomBadgeEl = this.host.querySelector<HTMLSpanElement>('[data-zoom-badge]')!;
    this.metricsBadgeEl = this.host.querySelector<HTMLDivElement>('[data-world-metrics-badge]')!;
  }

  private bindEvents(): void {
    this.host
      .querySelector<HTMLButtonElement>('[data-zoom-in]')
      ?.addEventListener('click', () => this.zoomBy(1.25));
    this.host
      .querySelector<HTMLButtonElement>('[data-zoom-out]')
      ?.addEventListener('click', () => this.zoomBy(0.8));
    this.host
      .querySelector<HTMLButtonElement>('[data-zoom-fit]')
      ?.addEventListener('click', () => this.fitToViewport());

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        const wasAtMin = this.scale <= this.minScale + 0.005;
        this.updateMinScale();
        if (wasAtMin || this.scale < this.minScale) {
          this.scale = this.minScale;
        }
        this.clampOffsets();
        this.applyTransform();
      });
      this.resizeObserver.observe(this.viewportEl);
    }

    this.viewportEl.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        const rect = this.viewportEl.getBoundingClientRect();
        const cursorX = event.clientX - rect.left;
        const cursorY = event.clientY - rect.top;
        const factor = event.deltaY < 0 ? 1.15 : 1 / 1.15;
        this.zoomAt(cursorX, cursorY, factor);
      },
      { passive: false }
    );

    this.viewportEl.addEventListener('pointerdown', (event) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('.dev-world-zoom-controls') || target?.closest('.dev-world-metrics-badge')) return;
      if (event.button !== 0) return;

      this.isDragging = true;
      this.dragMoved = false;
      this.dragStartX = event.clientX;
      this.dragStartY = event.clientY;
      this.dragOriginX = this.offsetX;
      this.dragOriginY = this.offsetY;
    });

    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);

    this.viewportEl.addEventListener('click', (event) => {
      if (this.dragMoved) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('.dev-world-zoom-controls') || target?.closest('.dev-world-metrics-badge')) return;

      if (this.mode === 'place-settlement' || this.mode === 'reposition') {
        const rect = this.viewportEl.getBoundingClientRect();
        const stageX = (event.clientX - rect.left - this.offsetX) / this.scale;
        const stageY = (event.clientY - rect.top - this.offsetY) / this.scale;
        const normX = Math.max(0, Math.min(1, stageX / this.mapWidth));
        const normY = Math.max(0, Math.min(1, stageY / this.mapHeight));
        this.onMapClick(normX, normY);
        return;
      }

      const markerBtn = target?.closest<HTMLElement>('[data-marker-type]');
      if (markerBtn) {
        const type = markerBtn.dataset.markerType;
        const id = markerBtn.dataset.markerId ?? '';
        if (type === 'continent' && id) this.onSelect({ type: 'continent', id });
        else if (type === 'region' && id) this.onSelect({ type: 'region', id });
        else if (type === 'settlement' && id) this.onSelect({ type: 'settlement', id });
      }
    });
  }

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (!this.isDragging) return;
    const dx = event.clientX - this.dragStartX;
    const dy = event.clientY - this.dragStartY;
    if (Math.hypot(dx, dy) > 4) {
      this.dragMoved = true;
    }
    this.offsetX = this.dragOriginX + dx;
    this.offsetY = this.dragOriginY + dy;
    this.clampOffsets();
    this.applyTransform();
  };

  private readonly handlePointerUp = (): void => {
    this.isDragging = false;
  };

  private updateMinScale(): void {
    const rect = this.viewportEl.getBoundingClientRect();
    const vw = rect.width || 960;
    const vh = rect.height || 600;
    const fit = Math.min(vw / this.mapWidth, vh / this.mapHeight);
    this.minScale = Math.max(0.08, Math.min(1, fit));
  }

  private clampOffsets(): void {
    const rect = this.viewportEl.getBoundingClientRect();
    const vw = rect.width || 960;
    const vh = rect.height || 600;
    const scaledW = this.mapWidth * this.scale;
    const scaledH = this.mapHeight * this.scale;

    if (scaledW <= vw) {
      this.offsetX = (vw - scaledW) / 2;
    } else {
      this.offsetX = Math.min(0, Math.max(vw - scaledW, this.offsetX));
    }

    if (scaledH <= vh) {
      this.offsetY = (vh - scaledH) / 2;
    } else {
      this.offsetY = Math.min(0, Math.max(vh - scaledH, this.offsetY));
    }
  }

  private zoomAt(cursorX: number, cursorY: number, factor: number): void {
    this.updateMinScale();
    const prevScale = this.scale;
    const nextScale = Math.max(this.minScale, Math.min(this.maxScale, prevScale * factor));
    const ratio = nextScale / prevScale;
    this.offsetX = cursorX - (cursorX - this.offsetX) * ratio;
    this.offsetY = cursorY - (cursorY - this.offsetY) * ratio;
    this.scale = nextScale;
    this.clampOffsets();
    this.applyTransform();
  }

  private cachePins(): void {
    this.pins = [];
    this.markersEl.querySelectorAll<HTMLElement>('[data-norm-x]').forEach((el) => {
      this.pins.push({
        el,
        normX: Number.parseFloat(el.dataset.normX ?? '0.5'),
        normY: Number.parseFloat(el.dataset.normY ?? '0.5'),
        minZoom: Number.parseFloat(el.dataset.minZoom ?? '0'),
        alwaysShow: el.dataset.alwaysShow === '1',
      });
    });
  }

  private applyTransform(): void {
    const rect = this.viewportEl.getBoundingClientRect();
    const vw = rect.width || 960;
    const vh = rect.height || 600;
    const scaledW = this.mapWidth * this.scale;
    const scaledH = this.mapHeight * this.scale;

    this.stageEl.style.transform = `translate(${this.offsetX}px, ${this.offsetY}px) scale(${this.scale})`;
    this.zoomBadgeEl.textContent = `${Math.round(this.scale * 100)}%`;

    const pad = 120;
    const relativeZoom = this.scale / this.minScale;

    for (const pin of this.pins) {
      if (this.smartZoomEnabled && !pin.alwaysShow && relativeZoom < pin.minZoom) {
        pin.el.style.display = 'none';
        continue;
      }

      const screenX = this.offsetX + pin.normX * scaledW;
      const screenY = this.offsetY + pin.normY * scaledH;

      if (screenX < -pad || screenX > vw + pad || screenY < -pad || screenY > vh + pad) {
        pin.el.style.display = 'none';
        continue;
      }

      pin.el.style.display = '';
      pin.el.style.transform = `translate3d(${Math.round(screenX)}px, ${Math.round(screenY)}px, 0) translate(-50%, -50%)`;
    }
  }

  private renderContinentMarker(cont: WorldContinent, isSelected: boolean): string {
    return `
      <button
        type="button"
        class="dev-world-pin dev-world-pin-continent ${isSelected ? 'is-selected' : ''}"
        data-marker-type="continent"
        data-marker-id="${escapeHtml(cont.id)}"
        data-norm-x="${cont.x}"
        data-norm-y="${cont.y}"
        data-min-zoom="0"
        data-always-show="${isSelected ? '1' : '0'}"
        title="Continente: ${escapeHtml(cont.name)}"
      >
        <span>${escapeHtml(cont.name)}</span>
      </button>
    `;
  }

  private renderRegionMarker(region: WorldRegion, isSelected: boolean): string {
    const status = getReleaseStatusMeta(region.status);
    const phaseTag = region.releaseOrder ? `F${region.releaseOrder} · ` : '';
    const isPriority = region.status !== 'planificada' || isSelected;
    return `
      <button
        type="button"
        class="dev-world-pin dev-world-pin-region is-status-${region.status} ${isSelected ? 'is-selected' : ''}"
        style="--status-color:${status.color}"
        data-marker-type="region"
        data-marker-id="${escapeHtml(region.id)}"
        data-norm-x="${region.x}"
        data-norm-y="${region.y}"
        data-min-zoom="1.35"
        data-always-show="${isPriority ? '1' : '0'}"
        title="Región: ${escapeHtml(region.name)} (${status.shortLabel})"
      >
        <i class="dev-world-status-dot" aria-hidden="true"></i>
        <span>${phaseTag}${escapeHtml(region.name)}</span>
      </button>
    `;
  }

  private renderSettlementMarker(s: WorldSettlement, isSelected: boolean): string {
    const status = getReleaseStatusMeta(s.status);
    const hasPlanClass = s.planId ? 'has-plan' : '';
    const icon = s.planId ? '🏘' : s.kind === 'capital' ? '★' : '•';
    const minZoom =
      s.kind === 'capital' ? 1.8 : s.kind === 'ciudad' ? 2.6 : s.kind === 'pueblo' ? 3.5 : 4.5;
    const alwaysShow = Boolean(s.planId) || s.status !== 'planificada' || isSelected;

    return `
      <button
        type="button"
        class="dev-world-pin dev-world-pin-settlement is-kind-${s.kind} is-status-${s.status} ${hasPlanClass} ${isSelected ? 'is-selected' : ''}"
        style="--status-color:${status.color}"
        data-marker-type="settlement"
        data-marker-id="${escapeHtml(s.id)}"
        data-norm-x="${s.x}"
        data-norm-y="${s.y}"
        data-min-zoom="${minZoom}"
        data-always-show="${alwaysShow ? '1' : '0'}"
        title="${escapeHtml(s.name)} (${s.kind} · ${status.shortLabel})"
      >
        <span class="dev-world-pin-icon" aria-hidden="true">${icon}</span>
        <span class="dev-world-pin-label">${escapeHtml(s.name)}</span>
      </button>
    `;
  }
}
