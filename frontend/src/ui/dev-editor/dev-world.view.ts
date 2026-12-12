import {
  clampCoord01,
  createCustomContinent,
  createCustomSettlement,
  filterSettlements,
  findNearestRegionId,
  findSettlementPlan,
  getReleaseStatusMeta,
  RELEASE_STATUS_OPTIONS,
  type SettlementKind,
  type WorldAtlasDocument,
  type WorldReleaseStatus,
} from '../../core/world-atlas';
import { DevMapRepository, type SavedMapDiskSummary } from './dev-map-repository';
import {
  DevWorldCanvas,
  type WorldCanvasMode,
  type WorldCanvasVisibility,
  type WorldSelection,
} from './dev-world-canvas';
import { renderWorldInspector } from './dev-world-inspector';
import { DevWorldPlanModal } from './dev-world-plan-modal';
import {
  DevWorldRepository,
  downloadWorldAtlasJson,
  type WorldAtlasSource,
} from './dev-world-repository';
import { renderDevRoutesPanel, type DevRoutesPanelState } from './dev-world-routes-panel';

export interface DevWorldViewOptions {
  root: HTMLElement;
  onBackToLauncher: () => void;
  onExitToTitle: () => void;
}

type SidebarTab = 'regions' | 'settlements' | 'continents' | 'routes' | 'plans';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Pantalla del Modo Desarrollador «Mundo y Regiones»:
 * visor del Mapa Mundi en WebP con cambio/mezcla de capas, edición de nombres,
 * estado de liberación región por región y visor de planos de pueblo (Watabou).
 */
export class DevWorldView {
  private readonly root: HTMLElement;
  private readonly onBackToLauncher: () => void;
  private readonly onExitToTitle: () => void;
  private readonly repo = new DevWorldRepository();
  private readonly mapRepo = new DevMapRepository();

  private atlas: WorldAtlasDocument | null = null;
  private atlasSource: WorldAtlasSource = 'static';
  private playableMaps: SavedMapDiskSummary[] = [];
  private canvas: DevWorldCanvas | null = null;
  private planModal: DevWorldPlanModal | null = null;
  private travelState: DevRoutesPanelState = {
    fromId: '',
    toId: '',
    allowSea: true,
    quote: null,
    loading: false,
  };

  private activeBaseLayerId = 'biomas';
  private activeOverlayLayerId = 'estados-fronteras';
  private overlayOpacity = 0.3;

  private sidebarTab: SidebarTab = 'regions';
  private selection: WorldSelection = { type: 'world' };
  private canvasMode: WorldCanvasMode = 'select';
  private visibility: WorldCanvasVisibility = {
    continents: true,
    regions: true,
    kinds: { capital: true, ciudad: true, pueblo: true, aldea: true },
    statusFilter: 'todas',
    onlyWithPlan: false,
    smartZoomLabels: true,
    searchQuery: '',
  };

  private isSaving = false;
  private toast: { kind: 'ok' | 'error' | 'info'; message: string } | null = null;
  private disposed = false;

  private sidebarListEl: HTMLElement | null = null;
  private inspectorHostEl: HTMLElement | null = null;
  private toastHostEl: HTMLElement | null = null;
  private dirtyBadgeEl: HTMLElement | null = null;
  private modeBannerEl: HTMLElement | null = null;
  private worldTitleEl: HTMLElement | null = null;

  constructor(options: DevWorldViewOptions) {
    this.root = options.root;
    this.onBackToLauncher = options.onBackToLauncher;
    this.onExitToTitle = options.onExitToTitle;

    this.renderLoading();
    window.addEventListener('keydown', this.handleKeyDown);
    void this.loadInitialData();
  }

  public dispose(): void {
    this.disposed = true;
    window.removeEventListener('keydown', this.handleKeyDown);
    this.canvas?.dispose();
    this.planModal?.dispose();
    this.canvas = null;
    this.planModal = null;
    this.root.innerHTML = '';
  }

  private renderLoading(): void {
    this.root.innerHTML = `
      <div class="dev-world-screen">
        <div class="dev-world-loading">Cargando Atlas del Mundo desde <code>public/world/world-atlas.json</code>...</div>
      </div>
    `;
  }

  private async loadInitialData(): Promise<void> {
    const [loaded, maps] = await Promise.all([
      this.repo.loadAtlasWithSource(),
      this.mapRepo.listMaps(),
    ]);
    if (this.disposed) return;

    this.playableMaps = maps;
    if (!loaded) {
      this.root.innerHTML = `
        <div class="dev-world-screen">
          <div class="dev-char-alert">
            No se encontró <code>public/world/world-atlas.json</code> ni respuesta de <code>Kimawen-Backend</code>. Ejecuta <code>node scripts/import-azgaar-map.mjs</code>.
          </div>
          <button type="button" class="dev-hud-btn" data-world-back>← Volver a Desarrollo</button>
        </div>
      `;
      this.root
        .querySelector<HTMLButtonElement>('[data-world-back]')
        ?.addEventListener('click', () => this.onBackToLauncher());
      return;
    }

    this.atlas = loaded.atlas;
    this.atlasSource = loaded.source;
    const starter =
      this.atlas.settlements.find((s) => Boolean(s.planId)) ?? this.atlas.settlements[0];
    const second =
      this.atlas.settlements.find((s) => s.id !== starter?.id && s.kind === 'capital') ??
      this.atlas.settlements[1];
    this.travelState.fromId = starter?.id ?? '';
    this.travelState.toId = second?.id ?? '';

    this.mountShell();
    this.syncCanvasLayers();
    this.syncCanvasMarkers();
    this.renderSidebarList();
    this.renderInspector();
  }

  private mountShell(): void {
    if (!this.atlas) return;
    const atlas = this.atlas;

    this.root.innerHTML = `
      <div class="dev-world-screen">
        <div data-world-plan-modal-host></div>

        <header class="dev-chars-topbar">
          <div class="dev-chars-topbar-left">
            <button type="button" class="dev-hud-btn" data-world-back>← Desarrollo</button>
            <button type="button" class="dev-hud-btn dev-hud-btn-back" data-world-exit>Menú</button>
            <div class="dev-chars-heading">
              <div class="dev-world-title-row">
                <h1 data-world-title>${escapeHtml(atlas.world.name)}</h1>
                <span class="dev-world-source-badge" data-world-source-badge>${this.atlasSource === 'database' ? '🗄 Supabase (dev)' : '📄 JSON local'}</span>
                <span class="dev-world-dirty-badge hidden" data-world-dirty>● Sin guardar</span>
              </div>
              <span class="dev-world-subtitle">Editor del Mundo · ${Math.round(atlas.world.widthKm).toLocaleString('es-AR')} × ${Math.round(atlas.world.heightKm).toLocaleString('es-AR')} km · ${atlas.regions.length} regiones · ${atlas.routes?.length ?? 0} rutas</span>
            </div>
          </div>

          <div class="dev-chars-topbar-actions">
            <button type="button" class="dev-hud-btn" data-world-props title="Ver propiedades generales del mundo">🌍 Mundo</button>
            <button type="button" class="dev-hud-btn" data-world-add-settlement title="Hacer clic en el mapa para crear un nuevo pueblo">+ Pueblo</button>
            <button type="button" class="dev-hud-btn" data-world-add-continent title="Agregar etiqueta de continente/archipiélago">+ Continente</button>
            <button type="button" class="dev-hud-btn" data-world-export title="Descargar copia world-atlas.json">↓ Exportar</button>
            <button type="button" class="dev-hud-btn dev-btn-primary" data-world-save title="Guardar cambios en public/world/world-atlas.json (Ctrl+S)">💾 Guardar</button>
          </div>
        </header>

        <div data-world-toast-host></div>
        <div class="dev-world-mode-banner hidden" data-world-mode-banner></div>

        <div class="dev-world-workspace">
          <aside class="dev-world-left">
            <section class="dev-world-panel">
              <h3 class="dev-world-panel-title">Capas del Mapa</h3>
              <div class="dev-world-field">
                <label>Capa base</label>
                <select data-layer-base>
                  ${atlas.layers
                    .map(
                      (l) =>
                        `<option value="${escapeHtml(l.id)}" ${l.id === this.activeBaseLayerId ? 'selected' : ''}>${escapeHtml(l.label)}</option>`
                    )
                    .join('')}
                </select>
              </div>
              <div class="dev-world-field">
                <label>Superposición opcional</label>
                <select data-layer-overlay>
                  <option value="">— Ninguna —</option>
                  ${atlas.layers
                    .map(
                      (l) =>
                        `<option value="${escapeHtml(l.id)}" ${l.id === this.activeOverlayLayerId ? 'selected' : ''}>${escapeHtml(l.label)}</option>`
                    )
                    .join('')}
                </select>
              </div>
              <div class="dev-world-field">
                <label>Opacidad superposición: <strong data-layer-opacity-val>${Math.round(this.overlayOpacity * 100)}%</strong></label>
                <input type="range" min="0" max="100" value="${Math.round(this.overlayOpacity * 100)}" data-layer-opacity />
              </div>
            </section>

            <section class="dev-world-panel">
              <h3 class="dev-world-panel-title">Visibilidad y Filtros</h3>
              <div class="dev-world-toggles">
                <label class="dev-world-check"><input type="checkbox" data-vis-continents ${this.visibility.continents ? 'checked' : ''} /><span>Continentes</span></label>
                <label class="dev-world-check"><input type="checkbox" data-vis-regions ${this.visibility.regions ? 'checked' : ''} /><span>Regiones</span></label>
                <label class="dev-world-check"><input type="checkbox" data-vis-kind="capital" ${this.visibility.kinds.capital ? 'checked' : ''} /><span>Capitales</span></label>
                <label class="dev-world-check"><input type="checkbox" data-vis-kind="ciudad" ${this.visibility.kinds.ciudad ? 'checked' : ''} /><span>Ciudades</span></label>
                <label class="dev-world-check"><input type="checkbox" data-vis-kind="pueblo" ${this.visibility.kinds.pueblo ? 'checked' : ''} /><span>Pueblos</span></label>
                <label class="dev-world-check"><input type="checkbox" data-vis-kind="aldea" ${this.visibility.kinds.aldea ? 'checked' : ''} /><span>Aldeas</span></label>
                <label class="dev-world-check"><input type="checkbox" data-vis-only-plan ${this.visibility.onlyWithPlan ? 'checked' : ''} /><span>Solo con plano</span></label>
                <label class="dev-world-check" title="Oculta pueblos pequeños al estar alejado y los muestra progresivamente al hacer zoom"><input type="checkbox" data-vis-smart-zoom ${this.visibility.smartZoomLabels ? 'checked' : ''} /><span>Etiquetas por zoom</span></label>
              </div>
              <div class="dev-world-field">
                <label>Estado de lanzamiento</label>
                <select data-vis-status>
                  <option value="todas">Todos los estados</option>
                  ${RELEASE_STATUS_OPTIONS.map(
                    (o) => `<option value="${o.value}">${escapeHtml(o.label)}</option>`
                  ).join('')}
                </select>
              </div>
            </section>

            <section class="dev-world-panel dev-world-panel-grow">
              <div class="dev-world-tabs" data-sidebar-tabs>
                <button type="button" class="dev-world-tab is-active" data-tab="regions">Regiones</button>
                <button type="button" class="dev-world-tab" data-tab="settlements">Pueblos</button>
                <button type="button" class="dev-world-tab" data-tab="continents">Cont.</button>
                <button type="button" class="dev-world-tab" data-tab="routes">Rutas</button>
                <button type="button" class="dev-world-tab" data-tab="plans">Planos</button>
              </div>
              <input
                type="search"
                class="dev-library-search"
                data-world-search
                placeholder="Buscar región o pueblo..."
                value="${escapeHtml(this.visibility.searchQuery)}"
              />
              <div class="dev-world-list" data-world-sidebar-list></div>
            </section>
          </aside>

          <main class="dev-world-center" data-world-canvas-host></main>

          <aside class="dev-world-right" data-world-inspector-host></aside>
        </div>
      </div>
    `;

    this.sidebarListEl = this.root.querySelector<HTMLElement>('[data-world-sidebar-list]');
    this.inspectorHostEl = this.root.querySelector<HTMLElement>('[data-world-inspector-host]');
    this.toastHostEl = this.root.querySelector<HTMLElement>('[data-world-toast-host]');
    this.dirtyBadgeEl = this.root.querySelector<HTMLElement>('[data-world-dirty]');
    this.modeBannerEl = this.root.querySelector<HTMLElement>('[data-world-mode-banner]');
    this.worldTitleEl = this.root.querySelector<HTMLElement>('[data-world-title]');

    const canvasHost = this.root.querySelector<HTMLElement>('[data-world-canvas-host]')!;
    this.canvas = new DevWorldCanvas({
      host: canvasHost,
      onSelect: (sel) => this.selectEntity(sel, false),
      onMapClick: (x, y) => this.handleMapClick(x, y),
    });

    const planHost = this.root.querySelector<HTMLElement>('[data-world-plan-modal-host]')!;
    this.planModal = new DevWorldPlanModal({
      host: planHost,
      availablePlayableMaps: () => this.playableMaps,
      onPlanChanged: (updatedPlan) => {
        if (!this.atlas) return;
        const idx = this.atlas.settlementPlans.findIndex((p) => p.id === updatedPlan.id);
        if (idx >= 0) this.atlas.settlementPlans[idx] = updatedPlan;
        this.markDirty();
        this.renderSidebarList();
      },
    });

    this.bindShellEvents();
  }

  private bindShellEvents(): void {
    this.root.querySelector('[data-world-back]')?.addEventListener('click', () => this.onBackToLauncher());
    this.root.querySelector('[data-world-exit]')?.addEventListener('click', () => this.onExitToTitle());
    this.root.querySelector('[data-world-props]')?.addEventListener('click', () => {
      this.selectEntity({ type: 'world' }, false);
    });
    this.root.querySelector('[data-world-save]')?.addEventListener('click', () => void this.saveAtlas());
    this.root.querySelector('[data-world-export]')?.addEventListener('click', () => {
      if (this.atlas) downloadWorldAtlasJson(this.atlas);
    });

    this.root.querySelector('[data-world-add-settlement]')?.addEventListener('click', () => {
      this.setCanvasMode(this.canvasMode === 'place-settlement' ? 'select' : 'place-settlement');
    });

    this.root.querySelector('[data-world-add-continent]')?.addEventListener('click', () => {
      if (!this.atlas) return;
      const created = createCustomContinent({
        name: `Continente ${this.atlas.continents.length + 1}`,
        x: 0.5,
        y: 0.5,
      });
      this.atlas.continents.push(created);
      this.markDirty();
      this.selectEntity({ type: 'continent', id: created.id }, true);
      this.renderSidebarList();
      this.showToast('info', 'Etiqueta de continente creada. Usa "Mover etiqueta" para ubicarla.');
    });

    this.root.querySelector<HTMLSelectElement>('[data-layer-base]')?.addEventListener('change', (e) => {
      this.activeBaseLayerId = (e.target as HTMLSelectElement).value;
      this.syncCanvasLayers();
    });

    this.root.querySelector<HTMLSelectElement>('[data-layer-overlay]')?.addEventListener('change', (e) => {
      this.activeOverlayLayerId = (e.target as HTMLSelectElement).value;
      this.syncCanvasLayers();
    });

    this.root.querySelector<HTMLInputElement>('[data-layer-opacity]')?.addEventListener('input', (e) => {
      const pct = Number.parseInt((e.target as HTMLInputElement).value, 10) || 0;
      this.overlayOpacity = pct / 100;
      const lbl = this.root.querySelector('[data-layer-opacity-val]');
      if (lbl) lbl.textContent = `${pct}%`;
      this.syncCanvasLayers();
    });

    this.root.querySelector<HTMLInputElement>('[data-vis-continents]')?.addEventListener('change', (e) => {
      this.visibility.continents = (e.target as HTMLInputElement).checked;
      this.syncCanvasMarkers();
    });
    this.root.querySelector<HTMLInputElement>('[data-vis-regions]')?.addEventListener('change', (e) => {
      this.visibility.regions = (e.target as HTMLInputElement).checked;
      this.syncCanvasMarkers();
    });
    this.root.querySelector<HTMLInputElement>('[data-vis-only-plan]')?.addEventListener('change', (e) => {
      this.visibility.onlyWithPlan = (e.target as HTMLInputElement).checked;
      this.syncCanvasMarkers();
      this.renderSidebarList();
    });
    this.root.querySelector<HTMLInputElement>('[data-vis-smart-zoom]')?.addEventListener('change', (e) => {
      this.visibility.smartZoomLabels = (e.target as HTMLInputElement).checked;
      this.syncCanvasMarkers();
    });

    this.root.querySelectorAll<HTMLInputElement>('[data-vis-kind]').forEach((input) => {
      input.addEventListener('change', () => {
        const kind = input.dataset.visKind as SettlementKind;
        this.visibility.kinds[kind] = input.checked;
        this.syncCanvasMarkers();
        this.renderSidebarList();
      });
    });

    this.root.querySelector<HTMLSelectElement>('[data-vis-status]')?.addEventListener('change', (e) => {
      this.visibility.statusFilter = (e.target as HTMLSelectElement).value as
        | WorldReleaseStatus
        | 'todas';
      this.syncCanvasMarkers();
      this.renderSidebarList();
    });

    this.root.querySelector<HTMLInputElement>('[data-world-search]')?.addEventListener('input', (e) => {
      this.visibility.searchQuery = (e.target as HTMLInputElement).value;
      this.syncCanvasMarkers();
      this.renderSidebarList();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sidebarTab = btn.dataset.tab as SidebarTab;
        this.root.querySelectorAll('[data-tab]').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        this.renderSidebarList();
      });
    });
  }

  private setCanvasMode(mode: WorldCanvasMode): void {
    this.canvasMode = mode;
    this.canvas?.setMode(mode);
    if (!this.modeBannerEl) return;

    if (mode === 'place-settlement') {
      this.modeBannerEl.textContent =
        '✦ Modo colocación: haz clic en cualquier punto del mapa para crear un nuevo pueblo (Esc para cancelar).';
      this.modeBannerEl.classList.remove('hidden');
    } else if (mode === 'reposition') {
      this.modeBannerEl.textContent =
        '⌖ Modo mover: haz clic en el mapa para reubicar el elemento seleccionado (Esc para cancelar).';
      this.modeBannerEl.classList.remove('hidden');
    } else {
      this.modeBannerEl.classList.add('hidden');
    }
    this.renderInspector();
  }

  private handleMapClick(normX: number, normY: number): void {
    if (!this.atlas) return;

    if (this.canvasMode === 'place-settlement') {
      const regionId =
        this.selection.type === 'region'
          ? this.selection.id
          : findNearestRegionId(this.atlas, normX, normY);
      const created = createCustomSettlement(this.atlas, {
        name: `Nuevo Pueblo`,
        regionId,
        x: normX,
        y: normY,
        kind: 'aldea',
      });
      this.atlas.settlements.push(created);
      this.visibility.kinds.aldea = true;
      this.markDirty();
      this.setCanvasMode('select');
      this.selectEntity({ type: 'settlement', id: created.id }, false);
      this.renderSidebarList();
      this.showToast('ok', 'Nuevo pueblo creado. Edita su nombre en el panel derecho.');
      return;
    }

    if (this.canvasMode === 'reposition') {
      const x = clampCoord01(normX);
      const y = clampCoord01(normY);
      const sel = this.selection;
      if (sel.type === 'continent') {
        const c = this.atlas.continents.find((item) => item.id === sel.id);
        if (c) {
          c.x = x;
          c.y = y;
        }
      } else if (sel.type === 'region') {
        const r = this.atlas.regions.find((item) => item.id === sel.id);
        if (r) {
          r.x = x;
          r.y = y;
        }
      } else if (sel.type === 'settlement') {
        const s = this.atlas.settlements.find((item) => item.id === sel.id);
        if (s) {
          s.x = x;
          s.y = y;
        }
      }
      this.markDirty();
      this.setCanvasMode('select');
      this.syncCanvasMarkers();
      this.renderInspector();
    }
  }

  private selectEntity(selection: WorldSelection, focusOnMap: boolean): void {
    this.selection = selection;
    if (this.canvasMode === 'reposition') {
      this.setCanvasMode('select');
    }
    this.syncCanvasMarkers();
    this.renderInspector();
    this.renderSidebarList();

    if (focusOnMap && this.atlas && this.canvas) {
      if (selection.type === 'continent') {
        const c = this.atlas.continents.find((i) => i.id === selection.id);
        if (c) this.canvas.focusPoint(c.x, c.y, 0.35);
      } else if (selection.type === 'region') {
        const r = this.atlas.regions.find((i) => i.id === selection.id);
        if (r) this.canvas.focusPoint(r.x, r.y, 0.55);
      } else if (selection.type === 'settlement') {
        const s = this.atlas.settlements.find((i) => i.id === selection.id);
        if (s) this.canvas.focusPoint(s.x, s.y, 0.95);
      }
    }
  }

  private syncCanvasLayers(): void {
    if (!this.atlas || !this.canvas) return;
    const base = this.atlas.layers.find((l) => l.id === this.activeBaseLayerId) ?? this.atlas.layers[0];
    const overlay = this.activeOverlayLayerId
      ? (this.atlas.layers.find((l) => l.id === this.activeOverlayLayerId) ?? null)
      : null;
    this.canvas.setLayers(base.url, overlay?.url ?? null, this.overlayOpacity);
  }

  private syncCanvasMarkers(): void {
    if (!this.atlas || !this.canvas) return;
    this.canvas.renderOverlays(this.atlas, this.visibility, this.selection);
    if (this.worldTitleEl) {
      this.worldTitleEl.textContent = this.atlas.world.name;
    }
  }

  private renderSidebarList(): void {
    if (!this.atlas || !this.sidebarListEl) return;
    const atlas = this.atlas;
    const query = this.visibility.searchQuery.trim().toLowerCase();

    if (this.sidebarTab === 'regions') {
      const filtered = atlas.regions.filter((r) => {
        if (this.visibility.statusFilter !== 'todas' && r.status !== this.visibility.statusFilter) {
          return false;
        }
        if (!query) return true;
        return `${r.name} ${r.originalName} ${r.title}`.toLowerCase().includes(query);
      });
      const ordered = [...filtered].sort((a, b) => {
        const aOrder = a.releaseOrder ?? 999;
        const bOrder = b.releaseOrder ?? 999;
        if (aOrder !== bOrder) return aOrder - bOrder;
        return a.name.localeCompare(b.name);
      });

      this.sidebarListEl.innerHTML = ordered
        .map((r) => {
          const st = getReleaseStatusMeta(r.status);
          const isActive = this.selection.type === 'region' && this.selection.id === r.id;
          return `
            <button type="button" class="dev-world-list-item ${isActive ? 'is-active' : ''}" data-pick-region="${escapeHtml(r.id)}">
              <span class="dev-world-dot" style="background:${st.color}"></span>
              <span class="dev-world-list-name">${r.releaseOrder ? `F${r.releaseOrder} · ` : ''}${escapeHtml(r.name)}</span>
              <span class="dev-world-list-tag">${escapeHtml(st.shortLabel)}</span>
            </button>
          `;
        })
        .join('');

      this.sidebarListEl.querySelectorAll<HTMLButtonElement>('[data-pick-region]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.pickRegion;
          if (id) this.selectEntity({ type: 'region', id }, true);
        });
      });
      return;
    }

    if (this.sidebarTab === 'settlements') {
      const activeKinds = (Object.keys(this.visibility.kinds) as SettlementKind[]).filter(
        (k) => this.visibility.kinds[k]
      );
      const filtered = filterSettlements(atlas, {
        query,
        kinds: activeKinds.length > 0 ? activeKinds : undefined,
        status: this.visibility.statusFilter,
        onlyWithPlan: this.visibility.onlyWithPlan,
      }).sort((a, b) => {
        if (a.planId && !b.planId) return -1;
        if (!a.planId && b.planId) return 1;
        return b.population - a.population;
      });

      const slice = filtered.slice(0, 120);
      this.sidebarListEl.innerHTML =
        slice
          .map((s) => {
            const st = getReleaseStatusMeta(s.status);
            const isActive = this.selection.type === 'settlement' && this.selection.id === s.id;
            return `
              <button type="button" class="dev-world-list-item ${isActive ? 'is-active' : ''}" data-pick-settlement="${escapeHtml(s.id)}">
                <span class="dev-world-dot" style="background:${st.color}"></span>
                <span class="dev-world-list-name">${s.planId ? '🏘 ' : ''}${escapeHtml(s.name)}</span>
                <span class="dev-world-list-tag">${escapeHtml(s.kind)}</span>
              </button>
            `;
          })
          .join('') +
        (filtered.length > slice.length
          ? `<div class="dev-world-hint">Mostrando ${slice.length} de ${filtered.length}. Usa el buscador para filtrar.</div>`
          : '');

      this.sidebarListEl
        .querySelectorAll<HTMLButtonElement>('[data-pick-settlement]')
        .forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = btn.dataset.pickSettlement;
            if (id) this.selectEntity({ type: 'settlement', id }, true);
          });
        });
      return;
    }

    if (this.sidebarTab === 'continents') {
      this.sidebarListEl.innerHTML = atlas.continents
        .map((c) => {
          const isActive = this.selection.type === 'continent' && this.selection.id === c.id;
          return `
            <button type="button" class="dev-world-list-item ${isActive ? 'is-active' : ''}" data-pick-cont="${escapeHtml(c.id)}">
              <span>🗺</span>
              <span class="dev-world-list-name">${escapeHtml(c.name)}</span>
            </button>
          `;
        })
        .join('');

      this.sidebarListEl.querySelectorAll<HTMLButtonElement>('[data-pick-cont]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.pickCont;
          if (id) this.selectEntity({ type: 'continent', id }, true);
        });
      });
      return;
    }

    if (this.sidebarTab === 'routes') {
      renderDevRoutesPanel(this.sidebarListEl, atlas, this.travelState, {
        onChangeFrom: (id) => {
          this.travelState.fromId = id;
          this.travelState.quote = null;
        },
        onChangeTo: (id) => {
          this.travelState.toId = id;
          this.travelState.quote = null;
        },
        onToggleSea: (allowSea) => {
          this.travelState.allowSea = allowSea;
          this.travelState.quote = null;
        },
        onCalculate: () => void this.calculateTravelQuote(),
        onFocusSettlement: (id) => this.selectEntity({ type: 'settlement', id }, true),
      });
      return;
    }

    // Plans tab
    this.sidebarListEl.innerHTML = atlas.settlementPlans
      .map(
        (p) => `
          <button type="button" class="dev-world-list-item" data-open-plan="${escapeHtml(p.id)}">
            <span>🏘</span>
            <span class="dev-world-list-name">${escapeHtml(p.name)}</span>
            <span class="dev-world-list-tag">${p.zones.length} zonas</span>
          </button>
        `
      )
      .join('');

    this.sidebarListEl.querySelectorAll<HTMLButtonElement>('[data-open-plan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const planId = btn.dataset.openPlan;
        if (planId) this.openPlan(planId);
      });
    });
  }

  private renderInspector(): void {
    if (!this.atlas || !this.inspectorHostEl) return;
    renderWorldInspector(
      this.inspectorHostEl,
      this.atlas,
      this.selection,
      this.playableMaps,
      this.canvasMode === 'reposition',
      {
        onMutate: (opts) => {
          this.markDirty();
          this.syncCanvasMarkers();
          if (opts?.rerenderSidebar) this.renderSidebarList();
        },
        onSelect: (sel, focus) => this.selectEntity(sel, Boolean(focus)),
        onStartReposition: () => {
          this.setCanvasMode(this.canvasMode === 'reposition' ? 'select' : 'reposition');
        },
        onOpenPlan: (planId) => this.openPlan(planId),
        onDeleteSelected: () => this.deleteSelectedEntity(),
        onApplyRegionStatusToSettlements: (regionId, status) => {
          if (!this.atlas) return;
          let count = 0;
          for (const s of this.atlas.settlements) {
            if (s.regionId === regionId) {
              s.status = status;
              count += 1;
            }
          }
          this.markDirty();
          this.syncCanvasMarkers();
          this.renderSidebarList();
          this.showToast('ok', `Estado actualizado en ${count} asentamientos de la región.`);
        },
        onStartTravelFrom: (settlementId) => {
          this.travelState.fromId = settlementId;
          this.travelState.quote = null;
          this.switchSidebarTab('routes');
        },
      }
    );
  }

  private switchSidebarTab(tab: SidebarTab): void {
    this.sidebarTab = tab;
    this.root.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === tab);
    });
    this.renderSidebarList();
  }

  private async calculateTravelQuote(): Promise<void> {
    if (!this.atlas || !this.travelState.fromId || !this.travelState.toId) return;
    this.travelState.loading = true;
    this.renderSidebarList();
    const quote = await this.repo.quoteTravel(
      this.atlas,
      this.travelState.fromId,
      this.travelState.toId,
      this.travelState.allowSea
    );
    if (this.disposed) return;
    this.travelState.loading = false;
    this.travelState.quote = quote;
    this.renderSidebarList();
  }

  private openPlan(planId: string): void {
    if (!this.atlas || !this.planModal) return;
    const plan = findSettlementPlan(this.atlas, planId);
    if (!plan) return;
    this.planModal.open(plan);
  }

  private deleteSelectedEntity(): void {
    if (!this.atlas) return;
    const sel = this.selection;
    if (sel.type === 'continent') {
      this.atlas.continents = this.atlas.continents.filter((c) => c.id !== sel.id);
      this.markDirty();
      this.selectEntity({ type: 'world' }, false);
      this.showToast('info', 'Etiqueta de continente eliminada.');
    } else if (sel.type === 'settlement') {
      this.atlas.settlements = this.atlas.settlements.filter((s) => s.id !== sel.id);
      this.markDirty();
      this.selectEntity({ type: 'world' }, false);
      this.showToast('info', 'Asentamiento eliminado del atlas.');
    }
  }

  private markDirty(): void {
    this.dirtyBadgeEl?.classList.remove('hidden');
  }

  private async saveAtlas(): Promise<void> {
    if (!this.atlas || this.isSaving) return;
    this.isSaving = true;
    const outcome = await this.repo.saveAtlas(this.atlas);
    this.isSaving = false;
    if (this.disposed) return;

    if (!outcome.ok) {
      this.showToast('error', outcome.error);
      return;
    }

    this.atlas = outcome.atlas;
    this.dirtyBadgeEl?.classList.add('hidden');
    const sourceBadge = this.root.querySelector('[data-world-source-badge]');
    if (outcome.persistedToDatabase && sourceBadge) {
      this.atlasSource = 'database';
      sourceBadge.textContent = '🗄 Supabase (dev)';
    }

    const msg =
      outcome.persistedToDatabase && outcome.persistedToDisk
        ? 'Cambios guardados en Supabase (dev) y respaldados en world-atlas.json.'
        : outcome.persistedToDatabase
          ? 'Cambios guardados en Supabase (dev).'
          : outcome.persistedToDisk
            ? 'Cambios guardados en world-atlas.json (Backend offline).'
            : 'Cambios aplicados en memoria (sin backend ni middleware dev activo).';
    this.showToast('ok', msg);
  }

  private showToast(kind: 'ok' | 'error' | 'info', message: string): void {
    this.toast = { kind, message };
    if (!this.toastHostEl) return;
    this.toastHostEl.innerHTML = `<div class="dev-char-toast is-${kind}">${escapeHtml(message)}</div>`;
    window.setTimeout(() => {
      if (this.toast?.message === message && this.toastHostEl) {
        this.toastHostEl.innerHTML = '';
      }
    }, 4500);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void this.saveAtlas();
      return;
    }
    if (event.code !== 'Escape') return;
    if (this.planModal?.isOpened()) {
      this.planModal.close();
      return;
    }
    if (this.canvasMode !== 'select') {
      this.setCanvasMode('select');
    }
  };
}
