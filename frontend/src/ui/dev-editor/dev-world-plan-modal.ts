import {
  createPlanZone,
  ZONE_CATEGORY_OPTIONS,
  type SettlementPlan,
  type SettlementPlanZone,
  type SettlementZoneCategory,
} from '../../core/world-atlas';
import type { SavedMapDiskSummary } from './dev-map-repository';

interface WatabouFeature {
  id?: string;
  type?: string;
  coordinates?: unknown;
}

interface WatabouGeoJson {
  features?: WatabouFeature[];
}

export interface DevWorldPlanModalOptions {
  host: HTMLElement;
  availablePlayableMaps: () => readonly SavedMapDiskSummary[];
  onPlanChanged: (updated: SettlementPlan) => void;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildWatabouVectorSvg(geo: WatabouGeoJson): string {
  const feats = geo.features ?? [];
  const earth = feats.find((f) => f.id === 'earth');
  const ring = (earth?.coordinates as number[][][] | undefined)?.[0];
  if (!ring || ring.length < 4) return '';

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const width = maxX - minX || 417.2;
  const height = maxY - minY || 417.2;

  const polygonsToPath = (multi: unknown): string => {
    if (!Array.isArray(multi)) return '';
    const dParts: string[] = [];
    for (const poly of multi) {
      if (!Array.isArray(poly) || !Array.isArray(poly[0])) continue;
      const pts = poly[0] as number[][];
      if (pts.length < 3) continue;
      const cmds = pts.map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
      dParts.push(`${cmds.join(' ')} Z`);
    }
    return dParts.join(' ');
  };

  const fields = feats.find((f) => f.id === 'fields');
  const buildings = feats.find((f) => f.id === 'buildings');
  const fieldsPath = polygonsToPath(fields?.coordinates);
  const buildingsPath = polygonsToPath(buildings?.coordinates);

  return `
    <svg class="dev-plan-vector-svg" viewBox="${minX} ${minY} ${width} ${height}" preserveAspectRatio="none">
      ${fieldsPath ? `<path d="${fieldsPath}" class="dev-plan-vec-fields" />` : ''}
      ${buildingsPath ? `<path d="${buildingsPath}" class="dev-plan-vec-buildings" />` : ''}
    </svg>
  `;
}

/**
 * Visor / anotador interactivo de planos de pueblo exportados desde Watabou
 * (imagen WebP + capa vectorial opcional GeoJSON + zonas editables como la Granja del Jugador).
 */
export class DevWorldPlanModal {
  private readonly host: HTMLElement;
  private readonly availablePlayableMaps: () => readonly SavedMapDiskSummary[];
  private readonly onPlanChanged: (updated: SettlementPlan) => void;

  private plan: SettlementPlan | null = null;
  private selectedZoneId: string | null = null;
  private isPlacingZone = false;
  private showVectors = true;
  private vectorSvgMarkup = '';
  private geoJsonCache = new Map<string, string>();

  constructor(options: DevWorldPlanModalOptions) {
    this.host = options.host;
    this.availablePlayableMaps = options.availablePlayableMaps;
    this.onPlanChanged = options.onPlanChanged;
  }

  public isOpened(): boolean {
    return this.plan !== null;
  }

  public open(plan: SettlementPlan): void {
    this.plan = JSON.parse(JSON.stringify(plan)) as SettlementPlan;
    this.selectedZoneId = this.plan.zones[0]?.id ?? null;
    this.isPlacingZone = false;
    this.vectorSvgMarkup = '';
    this.render();
    void this.loadGeoJsonIfNeeded();
  }

  public close(): void {
    this.plan = null;
    this.host.innerHTML = '';
  }

  public dispose(): void {
    this.close();
  }

  private async loadGeoJsonIfNeeded(): Promise<void> {
    const url = this.plan?.geoJsonUrl;
    if (!url) return;
    if (this.geoJsonCache.has(url)) {
      this.vectorSvgMarkup = this.geoJsonCache.get(url) ?? '';
      this.render();
      return;
    }
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const geo = (await res.json()) as WatabouGeoJson;
      const svg = buildWatabouVectorSvg(geo);
      this.geoJsonCache.set(url, svg);
      if (this.plan?.geoJsonUrl === url) {
        this.vectorSvgMarkup = svg;
        this.render();
      }
    } catch {
      // GeoJSON opcional
    }
  }

  private render(): void {
    if (!this.plan) {
      this.host.innerHTML = '';
      return;
    }

    const plan = this.plan;
    const selectedZone = plan.zones.find((z) => z.id === this.selectedZoneId) ?? null;
    const playableMaps = this.availablePlayableMaps();

    const zonePinsHtml = plan.zones
      .map((zone) => {
        const cat =
          ZONE_CATEGORY_OPTIONS.find((c) => c.value === zone.category) ?? ZONE_CATEGORY_OPTIONS[0];
        const isSel = zone.id === this.selectedZoneId;
        return `
          <button
            type="button"
            class="dev-plan-zone-pin ${isSel ? 'is-selected' : ''}"
            style="left:${(zone.x * 100).toFixed(2)}%;top:${(zone.y * 100).toFixed(2)}%;--zone-color:${cat.color}"
            data-plan-zone-id="${escapeHtml(zone.id)}"
            title="${escapeHtml(zone.name)}"
          >
            <i aria-hidden="true"></i>
            <span>${escapeHtml(zone.name)}</span>
          </button>
        `;
      })
      .join('');

    const zonesListHtml = plan.zones
      .map((zone) => {
        const cat =
          ZONE_CATEGORY_OPTIONS.find((c) => c.value === zone.category) ?? ZONE_CATEGORY_OPTIONS[0];
        const isSel = zone.id === this.selectedZoneId;
        return `
          <button
            type="button"
            class="dev-world-list-item ${isSel ? 'is-active' : ''}"
            data-plan-zone-select="${escapeHtml(zone.id)}"
          >
            <span class="dev-world-dot" style="background:${cat.color}"></span>
            <span class="dev-world-list-name">${escapeHtml(zone.name)}</span>
          </button>
        `;
      })
      .join('');

    const zoneEditorHtml = selectedZone
      ? `
        <div class="dev-world-field">
          <label>Nombre de la zona / parcela</label>
          <input type="text" data-zone-name value="${escapeHtml(selectedZone.name)}" maxlength="64" />
        </div>
        <div class="dev-world-field">
          <label>Categoría</label>
          <select data-zone-category>
            ${ZONE_CATEGORY_OPTIONS.map(
              (c) =>
                `<option value="${c.value}" ${c.value === selectedZone.category ? 'selected' : ''}>${escapeHtml(c.label)}</option>`
            ).join('')}
          </select>
        </div>
        <div class="dev-world-field">
          <label>Mapa jugable vinculado (public/maps/)</label>
          <select data-zone-linked-map>
            <option value="">— Sin mapa jugable vinculado —</option>
            ${playableMaps
              .map(
                (m) =>
                  `<option value="${escapeHtml(m.id)}" ${m.id === selectedZone.linkedMapId ? 'selected' : ''}>${escapeHtml(m.name)} (${m.width}×${m.height})</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="dev-world-field">
          <label>Notas de diseño</label>
          <textarea rows="3" data-zone-notes>${escapeHtml(selectedZone.notes)}</textarea>
        </div>
        <button type="button" class="dev-mini-btn dev-mini-btn-danger" data-zone-delete>
          Eliminar esta zona
        </button>
      `
      : `<p class="dev-world-hint">Selecciona una zona en el plano o haz clic en <strong>+ Marcar zona</strong> para ubicar parcelas, granjas o comercios.</p>`;

    this.host.innerHTML = `
      <div class="dev-plan-modal-backdrop" data-plan-backdrop>
        <section class="dev-plan-modal-card" aria-label="Visor de plano de pueblo">
          <header class="dev-plan-modal-header">
            <div>
              <span class="dev-launcher-badge">🏘 Plano de Referencia · Watabou</span>
              <h2>${escapeHtml(plan.name)}</h2>
              <p class="dev-world-hint">${escapeHtml(plan.sourceName)}</p>
            </div>
            <div class="dev-plan-header-actions">
              <label class="dev-world-check">
                <input type="checkbox" data-plan-toggle-vec ${this.showVectors ? 'checked' : ''} />
                <span>Siluetas GeoJSON (edificios y parcelas)</span>
              </label>
              <button
                type="button"
                class="dev-hud-btn ${this.isPlacingZone ? 'dev-btn-primary' : ''}"
                data-plan-place-mode
              >
                ${this.isPlacingZone ? '✦ Haz clic en el plano...' : '+ Marcar zona'}
              </button>
              <button type="button" class="dev-hud-btn" data-plan-close>Cerrar</button>
            </div>
          </header>

          <div class="dev-plan-modal-body">
            <div class="dev-plan-stage-wrap">
              <div class="dev-plan-stage ${this.isPlacingZone ? 'is-placing' : ''}" data-plan-stage>
                <img src="${escapeHtml(plan.imageUrl)}" alt="${escapeHtml(plan.name)}" draggable="false" />
                ${this.showVectors ? this.vectorSvgMarkup : ''}
                <div class="dev-plan-pins-layer">${zonePinsHtml}</div>
              </div>
            </div>

            <aside class="dev-plan-sidebar">
              <div class="dev-world-field">
                <label>Nombre del plano</label>
                <input type="text" data-plan-name value="${escapeHtml(plan.name)}" maxlength="64" />
              </div>
              <div class="dev-world-field">
                <label>Notas estructurales (ej. futuro generador propio)</label>
                <textarea rows="2" data-plan-notes>${escapeHtml(plan.notes)}</textarea>
              </div>
              <div class="dev-world-section-sep">Zonas marcadas (${plan.zones.length})</div>
              <div class="dev-plan-zones-list">${zonesListHtml}</div>
              <div class="dev-world-section-sep">Detalle de zona</div>
              ${zoneEditorHtml}
            </aside>
          </div>
        </section>
      </div>
    `;

    this.bindEvents(selectedZone);
  }

  private bindEvents(selectedZone: SettlementPlanZone | null): void {
    const plan = this.plan;
    if (!plan) return;

    this.host
      .querySelector<HTMLButtonElement>('[data-plan-close]')
      ?.addEventListener('click', () => this.close());

    this.host
      .querySelector<HTMLDivElement>('[data-plan-backdrop]')
      ?.addEventListener('click', (event) => {
        if (event.target === event.currentTarget) this.close();
      });

    this.host
      .querySelector<HTMLInputElement>('[data-plan-toggle-vec]')
      ?.addEventListener('change', (event) => {
        this.showVectors = (event.target as HTMLInputElement).checked;
        this.render();
      });

    this.host
      .querySelector<HTMLButtonElement>('[data-plan-place-mode]')
      ?.addEventListener('click', () => {
        this.isPlacingZone = !this.isPlacingZone;
        this.render();
      });

    this.host
      .querySelector<HTMLDivElement>('[data-plan-stage]')
      ?.addEventListener('click', (event) => {
        const target = event.target as HTMLElement | null;
        const pin = target?.closest<HTMLElement>('[data-plan-zone-id]');
        if (pin && !this.isPlacingZone) {
          this.selectedZoneId = pin.dataset.planZoneId ?? null;
          this.render();
          return;
        }
        if (!this.isPlacingZone) return;
        const stage = event.currentTarget as HTMLDivElement;
        const rect = stage.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width;
        const y = (event.clientY - rect.top) / rect.height;
        const created = createPlanZone({
          name: `Zona ${plan.zones.length + 1}`,
          category: 'granja',
          x,
          y,
        });
        plan.zones.push(created);
        this.selectedZoneId = created.id;
        this.isPlacingZone = false;
        this.emitChange();
        this.render();
      });

    this.host.querySelectorAll<HTMLButtonElement>('[data-plan-zone-select]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedZoneId = btn.dataset.planZoneSelect ?? null;
        this.render();
      });
    });

    this.host
      .querySelector<HTMLInputElement>('[data-plan-name]')
      ?.addEventListener('input', (event) => {
        plan.name = (event.target as HTMLInputElement).value;
        this.emitChange();
      });

    this.host
      .querySelector<HTMLTextAreaElement>('[data-plan-notes]')
      ?.addEventListener('input', (event) => {
        plan.notes = (event.target as HTMLTextAreaElement).value;
        this.emitChange();
      });

    if (!selectedZone) return;

    this.host
      .querySelector<HTMLInputElement>('[data-zone-name]')
      ?.addEventListener('input', (event) => {
        selectedZone.name = (event.target as HTMLInputElement).value;
        this.emitChange();
        const pinLabel = this.host.querySelector(
          `[data-plan-zone-id="${selectedZone.id}"] span`
        );
        if (pinLabel) pinLabel.textContent = selectedZone.name;
      });

    this.host
      .querySelector<HTMLSelectElement>('[data-zone-category]')
      ?.addEventListener('change', (event) => {
        selectedZone.category = (event.target as HTMLSelectElement)
          .value as SettlementZoneCategory;
        this.emitChange();
        this.render();
      });

    this.host
      .querySelector<HTMLSelectElement>('[data-zone-linked-map]')
      ?.addEventListener('change', (event) => {
        const val = (event.target as HTMLSelectElement).value;
        selectedZone.linkedMapId = val || null;
        this.emitChange();
      });

    this.host
      .querySelector<HTMLTextAreaElement>('[data-zone-notes]')
      ?.addEventListener('input', (event) => {
        selectedZone.notes = (event.target as HTMLTextAreaElement).value;
        this.emitChange();
      });

    this.host
      .querySelector<HTMLButtonElement>('[data-zone-delete]')
      ?.addEventListener('click', () => {
        plan.zones = plan.zones.filter((z) => z.id !== selectedZone.id);
        this.selectedZoneId = plan.zones[0]?.id ?? null;
        this.emitChange();
        this.render();
      });
  }

  private emitChange(): void {
    if (!this.plan) return;
    this.onPlanChanged(JSON.parse(JSON.stringify(this.plan)) as SettlementPlan);
  }
}
