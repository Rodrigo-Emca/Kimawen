import { getTerrainAssets } from '../../assets/library';
import {
  createMapDocument,
  createStarterValleyMap,
  DEFAULT_MAP_SIZE,
  MAP_SIZE_PRESETS,
  MAX_MAP_SIZE,
  MIN_MAP_SIZE,
  type MapDocument,
  type MapShape,
} from '../../core/map-editor';

export interface NewMapModalOptions {
  host: HTMLElement;
  onCreateMap: (map: MapDocument) => void;
}

/**
 * Asistente modal "Nuevo Mapa": permite elegir nombre, tamaño (presets o personalizado 16..160)
 * y terreno base de la Biblioteca, o restaurar la Parcela Inicial demo de 80×80.
 */
export class NewMapModal {
  private readonly host: HTMLElement;
  private readonly onCreateMap: (map: MapDocument) => void;

  private selectedTerrainId: string;
  private selectedShape: MapShape = 'hex';
  private isOpen = false;

  constructor(options: NewMapModalOptions) {
    this.host = options.host;
    this.onCreateMap = options.onCreateMap;
    this.selectedTerrainId = getTerrainAssets()[0]?.id ?? 'terrain-grass-warm';
  }

  public open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.render();
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.host.innerHTML = '';
  }

  public isOpened(): boolean {
    return this.isOpen;
  }

  public dispose(): void {
    this.close();
  }

  private render(): void {
    const terrains = getTerrainAssets();
    const presetsHtml = MAP_SIZE_PRESETS.map(
      (size) => `
        <button
          type="button"
          class="dev-preset-btn ${size === DEFAULT_MAP_SIZE ? 'is-active' : ''}"
          data-map-preset="${size}"
        >
          ${size}×${size}
        </button>
      `
    ).join('');

    const terrainsHtml = terrains
      .map(
        (t) => `
        <button
          type="button"
          class="dev-terrain-pick ${t.id === this.selectedTerrainId ? 'is-selected' : ''}"
          data-base-terrain="${t.id}"
          title="${t.name}"
        >
          ${t.spriteUrl ? `<img src="${t.spriteUrl}" alt="" />` : ''}
          <span>${t.name}</span>
        </button>
      `
      )
      .join('');

    this.host.innerHTML = `
      <div class="dev-modal-backdrop" data-modal-backdrop>
        <form class="dev-modal-card" data-new-map-form aria-label="Crear nuevo mapa">
          <div class="dev-modal-header">
            <h2>Nuevo Mapa de Kimawen</h2>
            <button type="button" class="dev-icon-btn" data-modal-close aria-label="Cerrar">✕</button>
          </div>

          <div class="dev-modal-body">
            <label class="dev-field">
              <span>Nombre del escenario</span>
              <input
                type="text"
                name="mapName"
                value="Nuevo Valle"
                maxlength="48"
                required
              />
            </label>

            <div class="dev-field">
              <span>Tamaño en tiles (${MIN_MAP_SIZE}–${MAX_MAP_SIZE})</span>
              <div class="dev-preset-row">${presetsHtml}</div>
              <div class="dev-dim-inputs">
                <label>
                  <span>Ancho</span>
                  <input type="number" name="width" min="${MIN_MAP_SIZE}" max="${MAX_MAP_SIZE}" value="${DEFAULT_MAP_SIZE}" required />
                </label>
                <span class="dev-dim-times">×</span>
                <label>
                  <span>Alto</span>
                  <input type="number" name="height" min="${MIN_MAP_SIZE}" max="${MAX_MAP_SIZE}" value="${DEFAULT_MAP_SIZE}" required />
                </label>
              </div>
            </div>

            <div class="dev-field">
              <span>Forma del escenario</span>
              <div class="dev-preset-row">
                <button
                  type="button"
                  class="dev-preset-btn ${this.selectedShape === 'hex' ? 'is-active' : ''}"
                  data-map-shape="hex"
                >
                  ⬡ Hexagonal (Recomendado)
                </button>
                <button
                  type="button"
                  class="dev-preset-btn ${this.selectedShape === 'rect' ? 'is-active' : ''}"
                  data-map-shape="rect"
                >
                  ▢ Rectangular
                </button>
              </div>
            </div>

            <div class="dev-field">
              <span>Terreno base</span>
              <div class="dev-terrain-grid">${terrainsHtml}</div>
            </div>

            <p class="dev-modal-error hidden" data-modal-error role="alert"></p>
          </div>

          <div class="dev-modal-footer">
            <button type="button" class="dev-hud-btn" data-load-demo>
              Cargar Demo 80×80
            </button>
            <div class="dev-modal-footer-right">
              <button type="button" class="dev-hud-btn" data-modal-close>Cancelar</button>
              <button type="submit" class="dev-hud-btn dev-btn-primary">Crear Mapa</button>
            </div>
          </div>
        </form>
      </div>
    `;

    const backdrop = this.host.querySelector<HTMLElement>('[data-modal-backdrop]')!;
    const form = this.host.querySelector<HTMLFormElement>('[data-new-map-form]')!;
    const widthInput = form.querySelector<HTMLInputElement>('input[name="width"]')!;
    const heightInput = form.querySelector<HTMLInputElement>('input[name="height"]')!;
    const nameInput = form.querySelector<HTMLInputElement>('input[name="mapName"]')!;
    const errorEl = form.querySelector<HTMLElement>('[data-modal-error]')!;

    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) this.close();
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-modal-close]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });

    const presetButtons = form.querySelectorAll<HTMLButtonElement>('[data-map-preset]');
    presetButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const size = btn.dataset.mapPreset;
        if (!size) return;
        widthInput.value = size;
        heightInput.value = size;
        presetButtons.forEach((item) => item.classList.toggle('is-active', item === btn));
      });
    });

    const shapeButtons = form.querySelectorAll<HTMLButtonElement>('[data-map-shape]');
    shapeButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.mapShape;
        if (val !== 'hex' && val !== 'rect') return;
        this.selectedShape = val;
        shapeButtons.forEach((item) => item.classList.toggle('is-active', item === btn));
      });
    });

    const terrainButtons = form.querySelectorAll<HTMLButtonElement>('[data-base-terrain]');
    terrainButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.baseTerrain;
        if (!id) return;
        this.selectedTerrainId = id;
        terrainButtons.forEach((item) => item.classList.toggle('is-selected', item === btn));
      });
    });

    form.querySelector<HTMLButtonElement>('[data-load-demo]')?.addEventListener('click', () => {
      const demo = createStarterValleyMap();
      this.close();
      this.onCreateMap(demo);
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      errorEl.classList.add('hidden');

      const width = Number.parseInt(widthInput.value, 10);
      const height = Number.parseInt(heightInput.value, 10);
      const name = nameInput.value.trim();

      try {
        const created = createMapDocument({
          name,
          width,
          height,
          shape: this.selectedShape,
          baseTerrainId: this.selectedTerrainId,
        });
        this.close();
        this.onCreateMap(created);
      } catch (err) {
        errorEl.textContent = err instanceof Error ? err.message : 'No se pudo crear el mapa.';
        errorEl.classList.remove('hidden');
      }
    });

    nameInput.focus();
    nameInput.select();
  }
}
