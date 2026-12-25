import {
  ASSET_CATEGORIES,
  getAssetById,
  getPropAssets,
  type AssetCategoryId,
  type AssetDefinition,
} from '../../assets/library';
import {
  AUDIO_CATALOG,
  EMPTY_AUDIO_MANIFEST,
  type AmbientTrackId,
  type AudioManifest,
  type BgmTrackId,
  type SfxId,
} from '../../core/audio';
import {
  RARITY_TIER_META,
  applyGameplayConfigUpdates,
  cloneGameplayConfig,
  computeHitsToHarvest,
  computeSecondsToHarvest,
  createDefaultObjectInteractivityConfig,
  formatDurationShort,
  formatRarityStars,
  getGameplayConfig,
  validateGameplayConfig,
  type GameplayConfigDocument,
  type GameplayItemCategory,
  type GameplayItemDefinition,
  type GameplayToolKind,
  type ObjectAudioActionKey,
  type ObjectDropEntry,
  type ObjectInteractivityConfig,
  type ObjectInteractivityMode,
  type ObjectSoundSlotValue,
  type RarityTier,
  type RequiredToolKind,
} from '../../core/gameplay';
import { getAudioSettingsStore } from '../../core/services/audio-settings';
import { getAudioEngine } from '../../platform/audio';
import {
  renderAudioStudioTab,
  renderObjectSoundsCard,
  type DevAudioFilterChannel,
} from './dev-audio-panel';
import { DevAudioRepository, type DevAudioDiskFile } from './dev-audio-repository';
import { DevInteractionSimulator } from './dev-interaction-simulator';
import { DevInteractionsRepository } from './dev-interactions-repository';

export type DevInteractionsTab = 'objects' | 'items' | 'seeds' | 'audio';

export interface DevInteractionsViewOptions {
  root: HTMLElement;
  onBackToLauncher: () => void;
  onExitToTitle: () => void;
  onTestInWorld?: () => void;
}

const MODE_LABELS: Record<ObjectInteractivityMode, string> = {
  harvestable: 'Recolectable / Talable (con PS)',
  'farm-plot': 'Parcela fértil (Huerta)',
  storage: 'Almacenamiento / Cofre',
  inspect: 'Solo inspeccionar',
  none: 'Decorativo (sin interacción)',
};

const REQUIRED_TOOL_LABELS: Record<RequiredToolKind, string> = {
  axe: '🪓 Hacha',
  pickaxe: '⛏️ Pico',
  any: '🛠 Cualquier herramienta',
  none: '✋ Ninguna (a mano)',
};

const TOOL_KIND_LABELS: Record<GameplayToolKind, string> = {
  axe: '🪓 Hacha (tala / madera)',
  pickaxe: '⛏️ Pico (roca / mineral)',
  'watering-can': '🚿 Regadera (huerta)',
  hoe: '🪴 Azada (arado)',
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slugifyId(prefix: string, name: string, existingIds: ReadonlySet<string>): string {
  const baseSlug = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28) || 'nuevo';
  let candidate = `${prefix}-${baseSlug}`;
  let idx = 2;
  while (existingIds.has(candidate)) {
    candidate = `${prefix}-${baseSlug}-${idx}`;
    idx += 1;
  }
  return candidate;
}

/**
 * Editor de Interactividad de Objetos, Herramientas y Cultivos (solo `import.meta.env.DEV`, `#dev-interactions`):
 * permite definir la vida PS de árboles/rocas, herramientas (ataque y golpes/s), drops y
 * tiempos de semillas (riego, brote, fruto), guardando directo en `gameplay-data.json`
 * y probando al instante en el valle 3D.
 */
export class DevInteractionsView {
  private readonly root: HTMLElement;
  private readonly repo = new DevInteractionsRepository();
  private readonly audioRepo = new DevAudioRepository();
  private readonly audioSettingsStore = getAudioSettingsStore();
  private readonly onBackToLauncher: () => void;
  private readonly onExitToTitle: () => void;
  private readonly onTestInWorld?: () => void;

  private readonly propAssets: readonly AssetDefinition[] = getPropAssets();
  private savedSnapshot: GameplayConfigDocument;
  private draft: GameplayConfigDocument;

  private audioManifest: AudioManifest = EMPTY_AUDIO_MANIFEST;
  private audioDiskFiles: readonly DevAudioDiskFile[] = [];
  private audioManifestDirty = false;
  private audioManifestSaving = false;
  private audioFilterChannel: DevAudioFilterChannel = 'all';
  private audioSearch = '';
  private previewBgmId: BgmTrackId | null = null;
  private previewAmbientId: AmbientTrackId | null = null;

  private activeTab: DevInteractionsTab = 'objects';
  private objectCategoryFilter: AssetCategoryId | 'all' = 'all';
  private onlyInteractiveFilter = false;
  private tierFilter: RarityTier | 'all' = 'all';
  private objectSearch = '';
  private selectedAssetId: string;
  private selectedItemId: string;
  private selectedSeedId: string;

  private dirty = false;
  private saving = false;
  private simulator: DevInteractionSimulator | null = null;
  private toastMessage: { text: string; tone: 'info' | 'error' } | null = null;
  private toastTimer: number | undefined;
  private disposed = false;

  constructor(options: DevInteractionsViewOptions) {
    this.root = options.root;
    this.onBackToLauncher = options.onBackToLauncher;
    this.onExitToTitle = options.onExitToTitle;
    this.onTestInWorld = options.onTestInWorld;

    this.savedSnapshot = cloneGameplayConfig(getGameplayConfig());
    this.draft = cloneGameplayConfig(this.savedSnapshot);

    this.selectedAssetId = this.propAssets[0]?.id ?? 'tree-pine-deep';
    this.selectedItemId =
      this.draft.items.find((i) => i.category !== 'seed')?.id ?? this.draft.items[0]?.id ?? '';
    this.selectedSeedId = this.draft.items.find((i) => i.category === 'seed')?.id ?? '';

    this.render();
    window.addEventListener('keydown', this.handleKeyDown);
    void this.loadFromDisk();
    void this.loadAudioStudioFromDisk();
  }

  public dispose(): void {
    this.disposed = true;
    this.simulator?.dispose();
    this.simulator = null;
    if (this.previewBgmId || this.previewAmbientId) {
      getAudioEngine().stopSceneAudio(0.2);
      this.previewBgmId = null;
      this.previewAmbientId = null;
    }
    window.removeEventListener('keydown', this.handleKeyDown);
    if (this.toastTimer !== undefined) {
      window.clearTimeout(this.toastTimer);
    }
    this.root.innerHTML = '';
  }

  private async loadAudioStudioFromDisk(notify = false): Promise<void> {
    const disk = await this.audioRepo.loadState();
    if (this.disposed) return;
    this.audioManifest = disk.manifest;
    this.audioDiskFiles = disk.files;
    this.audioManifestDirty = false;
    this.render();
    if (notify) {
      this.showToast(
        `📁 Escaneado public/audio/: ${disk.files.length} ${disk.files.length === 1 ? 'archivo encontrado' : 'archivos encontrados'}`
      );
    }
  }

  private async handleSaveAudioManifest(): Promise<boolean> {
    this.audioManifestSaving = true;
    this.render();
    const res = await this.audioRepo.saveManifest(this.audioManifest);
    if (this.disposed) return false;
    this.audioManifestSaving = false;

    if (!res.ok) {
      this.showToast(`⚠ ${res.error}`, 'error');
      this.render();
      return false;
    }

    this.audioManifest = res.manifest;
    this.audioDiskFiles = res.files;
    this.audioManifestDirty = false;
    this.render();
    this.showToast('✓ Guardado en public/audio/manifest.json (recargado en vivo)');
    return true;
  }

  private async loadFromDisk(): Promise<void> {
    const loaded = await this.repo.loadConfig();
    if (this.disposed) return;
    this.savedSnapshot = cloneGameplayConfig(loaded);
    this.draft = cloneGameplayConfig(loaded);
    this.dirty = false;
    this.ensureValidSelections();
    this.render();
  }

  private ensureValidSelections(): void {
    if (!this.propAssets.some((a) => a.id === this.selectedAssetId)) {
      this.selectedAssetId = this.propAssets[0]?.id ?? '';
    }
    const nonSeeds = this.draft.items.filter((i) => i.category !== 'seed');
    if (!nonSeeds.some((i) => i.id === this.selectedItemId)) {
      this.selectedItemId = nonSeeds[0]?.id ?? '';
    }
    const seeds = this.draft.items.filter((i) => i.category === 'seed');
    if (!seeds.some((i) => i.id === this.selectedSeedId)) {
      this.selectedSeedId = seeds[0]?.id ?? '';
    }
  }

  private markDirty(): void {
    this.dirty = true;
    // Aplicamos en memoria si es válido para que "Probar en el valle" lo tome al instante
    const validation = validateGameplayConfig(this.draft);
    if (validation.valid) {
      applyGameplayConfigUpdates(this.draft);
    }
  }

  private showToast(text: string, tone: 'info' | 'error' = 'info'): void {
    this.toastMessage = { text, tone };
    if (this.toastTimer !== undefined) {
      window.clearTimeout(this.toastTimer);
    }
    this.toastTimer = window.setTimeout(() => {
      this.toastMessage = null;
      if (!this.disposed) this.renderToastOnly();
    }, 3400);
    this.renderToastOnly();
  }

  private renderToastOnly(): void {
    const el = this.root.querySelector<HTMLElement>('[data-di-toast]');
    if (!el) return;
    if (!this.toastMessage) {
      el.className = 'dev-int-toast hidden';
      el.textContent = '';
      return;
    }
    el.className = `dev-int-toast is-${this.toastMessage.tone}`;
    el.textContent = this.toastMessage.text;
  }

  private getMutableObjectConfig(assetId: string): ObjectInteractivityConfig {
    return this.draft.objects[assetId] ?? createDefaultObjectInteractivityConfig(assetId);
  }

  private setObjectConfig(assetId: string, next: ObjectInteractivityConfig): void {
    const nextObjects = { ...this.draft.objects, [assetId]: next };
    this.draft = {
      ...this.draft,
      objects: nextObjects,
    };
    this.markDirty();
  }

  private updateItem(itemId: string, updater: (item: GameplayItemDefinition) => GameplayItemDefinition): void {
    this.draft = {
      ...this.draft,
      items: this.draft.items.map((item) => (item.id === itemId ? updater(item) : item)),
    };
    this.markDirty();
  }

  private async handleSave(): Promise<boolean> {
    let ok = true;

    if (this.dirty || !this.audioManifestDirty) {
      const validation = validateGameplayConfig(this.draft);
      if (!validation.valid) {
        this.showToast(`⚠ ${validation.errors[0]}`, 'error');
        return false;
      }

      this.saving = true;
      this.render();
      const res = await this.repo.saveConfig(this.draft);
      if (this.disposed) return false;
      this.saving = false;

      if (!res.ok) {
        this.showToast(`⚠ ${res.error}`, 'error');
        this.render();
        return false;
      }

      this.savedSnapshot = cloneGameplayConfig(res.config);
      this.draft = cloneGameplayConfig(res.config);
      this.dirty = false;
    }

    if (this.audioManifestDirty) {
      const audioOk = await this.handleSaveAudioManifest();
      ok = ok && audioOk;
    }

    if (ok && !this.disposed) {
      this.render();
      this.showToast('✓ Cambios guardados en disco');
    }
    return ok;
  }

  private handleReset(): void {
    this.draft = cloneGameplayConfig(this.savedSnapshot);
    applyGameplayConfigUpdates(this.draft);
    this.dirty = false;
    this.ensureValidSelections();
    this.render();
    this.showToast('Cambios descartados');
  }

  private async handleTestInWorld(): Promise<void> {
    if (this.dirty || this.audioManifestDirty) {
      const ok = await this.handleSave();
      if (!ok) return;
    } else {
      applyGameplayConfigUpdates(this.draft);
    }
    this.onTestInWorld?.();
  }

  private handleAddTool(): void {
    const existingIds = new Set(this.draft.items.map((i) => i.id));
    const newId = slugifyId('hand', 'nueva-hacha', existingIds);
    const created: GameplayItemDefinition = {
      id: newId,
      name: 'Hacha Mejorada',
      icon: '🪓',
      category: 'tool',
      description: 'Herramienta personalizada de tala con mayor potencia por golpe.',
      stackable: false,
      maxStack: 1,
      starterQty: 1,
      toolStats: {
        toolKind: 'axe',
        attackDamage: 25,
        hitsPerSecond: 1.2,
      },
    };
    this.draft = {
      ...this.draft,
      items: [...this.draft.items, created],
    };
    this.selectedItemId = newId;
    this.activeTab = 'items';
    this.markDirty();
    this.render();
  }

  private handleAddResourceItem(): void {
    const existingIds = new Set(this.draft.items.map((i) => i.id));
    const newId = slugifyId('res', 'nuevo-recurso', existingIds);
    const created: GameplayItemDefinition = {
      id: newId,
      name: 'Nuevo Recurso',
      icon: '📦',
      category: 'resource',
      description: 'Material o fruto personalizado disponible para drops y cosechas.',
      stackable: true,
      maxStack: 99,
    };
    this.draft = {
      ...this.draft,
      items: [...this.draft.items, created],
    };
    this.selectedItemId = newId;
    this.activeTab = 'items';
    this.markDirty();
    this.render();
  }

  private handleAddSeed(): void {
    const existingIds = new Set(this.draft.items.map((i) => i.id));
    const newId = slugifyId('seed', 'nueva-semilla', existingIds);
    const fallbackHarvest =
      this.draft.items.find((i) => i.category === 'consumable' || i.category === 'resource')?.id ??
      'crop-golden-wheat';
    const created: GameplayItemDefinition = {
      id: newId,
      name: 'Semillas Nuevas',
      icon: '🌱',
      category: 'seed',
      description: 'Nueva variedad cultivable en tierra fértil.',
      stackable: true,
      maxStack: 99,
      starterQty: 3,
      cropProfile: {
        waterIntervalSec: 20,
        sproutAfterSec: 15,
        fruitAfterSec: 25,
        harvestItemId: fallbackHarvest,
        harvestQtyMin: 2,
        harvestQtyMax: 3,
        regrows: false,
        accentColor: '#f3c75a',
      },
    };
    this.draft = {
      ...this.draft,
      items: [...this.draft.items, created],
    };
    this.selectedSeedId = newId;
    this.activeTab = 'seeds';
    this.markDirty();
    this.render();
  }

  private render(): void {
    const prevDetailScroll = this.root.querySelector<HTMLElement>('.dev-int-detail')?.scrollTop ?? 0;
    const prevListScroll = this.root.querySelector<HTMLElement>('.dev-int-list')?.scrollTop ?? 0;
    const prevAudioSidebarScroll =
      this.root.querySelector<HTMLElement>('.dev-audio-sidebar')?.scrollTop ?? 0;

    this.simulator?.dispose();
    this.simulator = null;
    const validation = validateGameplayConfig(this.draft);
    const activeObjectsCount = Object.values(this.draft.objects).filter(
      (o) => o.mode !== 'none'
    ).length;
    const toolsAndResCount = this.draft.items.filter((i) => i.category !== 'seed').length;
    const seedsCount = this.draft.items.filter((i) => i.category === 'seed').length;
    const audioCuesCount = Object.keys(AUDIO_CATALOG).length;

    const mainContent =
      this.activeTab === 'objects'
        ? this.renderObjectsTab()
        : this.activeTab === 'items'
          ? this.renderItemsTab()
          : this.activeTab === 'seeds'
            ? this.renderSeedsTab()
            : renderAudioStudioTab({
                manifest: this.audioManifest,
                manifestDirty: this.audioManifestDirty,
                manifestSaving: this.audioManifestSaving,
                diskFiles: this.audioDiskFiles,
                channelFilter: this.audioFilterChannel,
                searchQuery: this.audioSearch,
                activeBgm: this.previewBgmId,
                activeAmbient: this.previewAmbientId,
                audioSettings: this.audioSettingsStore.getSettings(),
              });

    this.root.innerHTML = `
      <div class="dev-int-screen">
        <header class="dev-int-topbar">
          <div class="dev-int-top-left">
            <button type="button" class="dev-hud-btn" data-di-back title="Volver al Centro de Desarrollador">
              ← Centro Dev
            </button>
            <div class="dev-int-heading">
              <span class="dev-int-badge">🪓 Interactividad, Cultivos y Audio · gameplay-data.json · audio/manifest.json</span>
              <h1>Editor de Interactividad y Audio</h1>
            </div>
          </div>

          <div class="dev-int-top-actions">
            ${
              this.dirty || this.audioManifestDirty
                ? '<span class="dev-int-dirty-pill">● Cambios sin guardar</span>'
                : '<span class="dev-int-clean-pill">✓ Sincronizado</span>'
            }
            ${
              this.onTestInWorld
                ? `<button type="button" class="dev-hud-btn dev-btn-accent" data-di-test-world title="Guardar y probar estos valores en el valle 3D">▶ Probar en el valle</button>`
                : ''
            }
            <button type="button" class="dev-hud-btn" data-di-reset ${!this.dirty ? 'disabled' : ''}>
              ↺ Restablecer
            </button>
            <button
              type="button"
              class="dev-hud-btn dev-btn-primary"
              data-di-save
              ${this.saving || !validation.valid ? 'disabled' : ''}
            >
              ${this.saving ? 'Guardando...' : '💾 Guardar en disco'}
            </button>
            <button type="button" class="dev-hud-btn dev-hud-btn-back" data-di-exit title="Volver al menú principal">
              Menú principal
            </button>
          </div>
        </header>

        <nav class="dev-int-tabs" role="tablist">
          <button type="button" role="tab" class="dev-int-tab ${this.activeTab === 'objects' ? 'is-active' : ''}" data-di-tab="objects">
            🌲 Objetos del Mapa <span class="dev-int-tab-count">${activeObjectsCount}/${this.propAssets.length}</span>
          </button>
          <button type="button" role="tab" class="dev-int-tab ${this.activeTab === 'items' ? 'is-active' : ''}" data-di-tab="items">
            🪓 Herramientas e Ítems <span class="dev-int-tab-count">${toolsAndResCount}</span>
          </button>
          <button type="button" role="tab" class="dev-int-tab ${this.activeTab === 'seeds' ? 'is-active' : ''}" data-di-tab="seeds">
            🌱 Semillas y Cultivos <span class="dev-int-tab-count">${seedsCount}</span>
          </button>
          <button type="button" role="tab" class="dev-int-tab ${this.activeTab === 'audio' ? 'is-active' : ''}" data-di-tab="audio">
            🎵 Música y Sonidos <span class="dev-int-tab-count">${audioCuesCount}</span>
          </button>
        </nav>

        ${
          !validation.valid
            ? `<div class="dev-int-validation-banner" role="alert">⚠ ${escapeHtml(validation.errors[0])}</div>`
            : ''
        }

        <div class="dev-int-toast ${this.toastMessage ? `is-${this.toastMessage.tone}` : 'hidden'}" data-di-toast role="status">
          ${this.toastMessage ? escapeHtml(this.toastMessage.text) : ''}
        </div>

        <main class="dev-int-body">
          ${mainContent}
        </main>
      </div>
    `;

    this.bindEvents();

    const nextDetail = this.root.querySelector<HTMLElement>('.dev-int-detail');
    if (nextDetail && prevDetailScroll > 0) nextDetail.scrollTop = prevDetailScroll;
    const nextList = this.root.querySelector<HTMLElement>('.dev-int-list');
    if (nextList && prevListScroll > 0) nextList.scrollTop = prevListScroll;
    const nextAudioSidebar = this.root.querySelector<HTMLElement>('.dev-audio-sidebar');
    if (nextAudioSidebar && prevAudioSidebarScroll > 0) {
      nextAudioSidebar.scrollTop = prevAudioSidebarScroll;
    }

    if (this.activeTab === 'objects') {
      const simHost = this.root.querySelector<HTMLElement>('[data-di-simulator-host]');
      const selectedAsset = getAssetById(this.selectedAssetId) ?? this.propAssets[0];
      const selectedCfg = selectedAsset ? this.getMutableObjectConfig(selectedAsset.id) : null;
      if (simHost && selectedAsset && selectedCfg && selectedCfg.mode !== 'none') {
        this.simulator = new DevInteractionSimulator({
          host: simHost,
          asset: selectedAsset,
          config: selectedCfg,
          draft: this.draft,
        });
      }
    }
  }

  private renderObjectsTab(): string {
    const q = this.objectSearch.trim().toLowerCase();
    const filteredAssets = this.propAssets.filter((asset) => {
      if (this.objectCategoryFilter !== 'all' && asset.category !== this.objectCategoryFilter) {
        return false;
      }
      const cfg = this.getMutableObjectConfig(asset.id);
      if (this.onlyInteractiveFilter && cfg.mode === 'none') {
        return false;
      }
      if (this.tierFilter !== 'all' && cfg.rarityTier !== this.tierFilter) {
        return false;
      }
      if (!q) return true;
      return (
        asset.name.toLowerCase().includes(q) ||
        asset.id.toLowerCase().includes(q) ||
        asset.tags.some((t) => t.toLowerCase().includes(q))
      );
    });

    const catPills = [
      `<button type="button" class="dev-int-pill is-interactive-toggle ${this.onlyInteractiveFilter ? 'is-active' : ''}" data-di-only-interactive title="Mostrar únicamente objetos con interactividad activa">✦ Solo interactivos</button>`,
      `<button type="button" class="dev-int-pill ${this.objectCategoryFilter === 'all' ? 'is-active' : ''}" data-di-cat="all">Todos</button>`,
      ...ASSET_CATEGORIES.filter((c) => c.id !== 'terrenos').map(
        (cat) => `
          <button type="button" class="dev-int-pill ${this.objectCategoryFilter === cat.id ? 'is-active' : ''}" data-di-cat="${cat.id}">
            ${escapeHtml(cat.label)}
          </button>
        `
      ),
    ].join('');

    const tierPills = [
      `<button type="button" class="dev-int-pill is-tier-pill ${this.tierFilter === 'all' ? 'is-active' : ''}" data-di-tier="all">Todos los tiers</button>`,
      ...([1, 2, 3, 4, 5] as const).map(
        (tier) => `
          <button type="button" class="dev-int-pill is-tier-pill ${this.tierFilter === tier ? 'is-active' : ''}" data-di-tier="${tier}" title="Filtrar por Tier ${tier} (${RARITY_TIER_META[tier].label})">
            ★${tier}
          </button>
        `
      ),
    ].join('');

    const listHtml = filteredAssets
      .map((asset) => {
        const cfg = this.getMutableObjectConfig(asset.id);
        const isSelected = asset.id === this.selectedAssetId;
        const statusChip =
          cfg.mode === 'harvestable'
            ? `<span class="dev-int-chip is-hp">${cfg.rarityTier ? `${'★'.repeat(cfg.rarityTier)} · ` : ''}${cfg.maxHp} PS</span>`
            : cfg.mode === 'farm-plot'
              ? `<span class="dev-int-chip is-farm">🌱 Huerta</span>`
              : cfg.mode === 'storage'
                ? `<span class="dev-int-chip is-farm">📦 ${cfg.storage?.capacityItems ?? 500} ítems</span>`
                : cfg.mode === 'inspect'
                  ? `<span class="dev-int-chip is-inspect">👁 Ver</span>`
                  : `<span class="dev-int-chip is-none">Decor.</span>`;

        return `
          <button
            type="button"
            class="dev-int-list-row ${isSelected ? 'is-selected' : ''}"
            data-di-select-asset="${escapeHtml(asset.id)}"
          >
            <img class="dev-int-sprite-thumb" src="${escapeHtml(asset.spriteUrl ?? '')}" alt="" width="34" height="34" />
            <div class="dev-int-row-meta">
              <strong>${escapeHtml(asset.name)}</strong>
              <code>${escapeHtml(asset.id)}</code>
            </div>
            ${statusChip}
          </button>
        `;
      })
      .join('');

    const selectedAsset = getAssetById(this.selectedAssetId) ?? this.propAssets[0];
    const cfg = selectedAsset ? this.getMutableObjectConfig(selectedAsset.id) : null;

    return `
      <aside class="dev-int-sidebar">
        <input
          type="search"
          class="dev-library-search"
          placeholder="Buscar objeto del mapa..."
          value="${escapeHtml(this.objectSearch)}"
          data-di-obj-search
        />
        <div class="dev-int-pills">${catPills}</div>
        <div class="dev-int-pills dev-int-tier-pills" role="group" aria-label="Filtrar por Tier de rareza">${tierPills}</div>
        <div class="dev-int-list">${listHtml || '<div class="dev-int-empty">Sin objetos coincidentes.</div>'}</div>
      </aside>

      <section class="dev-int-detail">
        ${selectedAsset && cfg ? this.renderObjectDetail(selectedAsset, cfg) : '<div class="dev-int-empty">Seleccioná un objeto del catálogo.</div>'}
      </section>
    `;
  }

  private renderObjectDetail(asset: AssetDefinition, cfg: ObjectInteractivityConfig): string {
    const modeOptions = (Object.keys(MODE_LABELS) as ObjectInteractivityMode[])
      .map(
        (m) =>
          `<option value="${m}" ${cfg.mode === m ? 'selected' : ''}>${escapeHtml(MODE_LABELS[m])}</option>`
      )
      .join('');

    const reqToolOptions = (Object.keys(REQUIRED_TOOL_LABELS) as RequiredToolKind[])
      .map(
        (k) =>
          `<option value="${k}" ${cfg.requiredToolKind === k ? 'selected' : ''}>${escapeHtml(REQUIRED_TOOL_LABELS[k])}</option>`
      )
      .join('');

    const rarityOptions = ([1, 2, 3, 4, 5] as const)
      .map(
        (tier) =>
          `<option value="${tier}" ${(cfg.rarityTier ?? 1) === tier ? 'selected' : ''}>${formatRarityStars(tier)} · Nivel ${tier} (${RARITY_TIER_META[tier].label})</option>`
      )
      .join('');

    const leaveOptions = [
      `<option value="" ${!cfg.leaveAssetId ? 'selected' : ''}>Desaparece del mapa (libera el terreno)</option>`,
      ...this.propAssets
        .filter((a) => a.id !== asset.id)
        .map(
          (a) =>
            `<option value="${escapeHtml(a.id)}" ${cfg.leaveAssetId === a.id ? 'selected' : ''}>Dejar: ${escapeHtml(a.name)} (${escapeHtml(a.id)})</option>`
        ),
    ].join('');

    // Calculadora en vivo contra herramientas compatibles
    const matchingTools = this.draft.items.filter((item) => {
      if (item.category !== 'tool' || !item.toolStats || item.toolStats.attackDamage <= 0) {
        return false;
      }
      if (cfg.requiredToolKind === 'any' || cfg.requiredToolKind === 'none') return true;
      return item.toolStats.toolKind === cfg.requiredToolKind;
    });

    const calcRowsHtml =
      cfg.mode === 'harvestable' && cfg.maxHp > 0
        ? matchingTools
            .map((tool) => {
              const dmg = tool.toolStats!.attackDamage;
              const hps = tool.toolStats!.hitsPerSecond;
              const hits = computeHitsToHarvest(cfg.maxHp, dmg) ?? 0;
              const secs = computeSecondsToHarvest(cfg.maxHp, dmg, hps) ?? 0;
              return `
                <div class="dev-int-calc-row">
                  <span>${tool.icon} <strong>${escapeHtml(tool.name)}</strong> (${dmg} PS · ${hps}/s)</span>
                  <span class="dev-int-calc-badge">${hits} ${hits === 1 ? 'golpe' : 'golpes'} · ${secs} s</span>
                </div>
              `;
            })
            .join('') ||
          (cfg.bareHandDamage > 0
            ? `<div class="dev-int-calc-row"><span>✋ A mano (${cfg.bareHandDamage} PS/golpe)</span><span class="dev-int-calc-badge">${computeHitsToHarvest(cfg.maxHp, cfg.bareHandDamage)} golpes</span></div>`
            : `<div class="dev-int-calc-empty">No hay herramientas compatibles registradas para "${escapeHtml(REQUIRED_TOOL_LABELS[cfg.requiredToolKind])}".</div>`)
        : '';

    const dropItemOptions = (selectedId: string): string =>
      this.draft.items
        .map(
          (item) =>
            `<option value="${escapeHtml(item.id)}" ${item.id === selectedId ? 'selected' : ''}>${item.icon} ${escapeHtml(item.name)}</option>`
        )
        .join('');

    const dropsHtml = cfg.drops
      .map(
        (drop, idx) => `
          <div class="dev-int-drop-row">
            <select class="dev-int-input" data-di-drop-field="itemId" data-di-drop-idx="${idx}">
              ${dropItemOptions(drop.itemId)}
            </select>
            <label class="dev-int-inline-field">
              <span>Mín</span>
              <input type="number" class="dev-int-input is-sm" min="1" max="99" value="${drop.minQty}" data-di-drop-field="minQty" data-di-drop-idx="${idx}" />
            </label>
            <label class="dev-int-inline-field">
              <span>Máx</span>
              <input type="number" class="dev-int-input is-sm" min="1" max="99" value="${drop.maxQty}" data-di-drop-field="maxQty" data-di-drop-idx="${idx}" />
            </label>
            <label class="dev-int-inline-field">
              <span>Prob %</span>
              <input type="number" class="dev-int-input is-sm" min="1" max="100" value="${Math.round(drop.chance * 100)}" data-di-drop-field="chance" data-di-drop-idx="${idx}" />
            </label>
            <button type="button" class="dev-mini-btn dev-mini-btn-danger" data-di-drop-remove="${idx}" title="Quitar recompensa">✕</button>
          </div>
        `
      )
      .join('');

    return `
      <div class="dev-int-detail-head">
        <img class="dev-int-sprite-preview" src="${escapeHtml(asset.spriteUrl ?? '')}" alt="${escapeHtml(asset.name)}" width="64" height="64" />
        <div>
          <h2>${escapeHtml(asset.name)}</h2>
          <p class="dev-int-detail-sub">
            <code>${escapeHtml(asset.id)}</code> · Footprint ${asset.footprint.width}×${asset.footprint.height} · ${asset.walkable ? 'Transitable' : 'Sólido (colisión)'}
          </p>
        </div>
      </div>

      <div class="dev-int-form-grid">
        <label class="dev-int-field">
          <span>Tipo de interactividad</span>
          <select class="dev-int-input" data-di-obj-field="mode">${modeOptions}</select>
        </label>

        <label class="dev-int-field">
          <span>Texto de acción contextual</span>
          <input type="text" class="dev-int-input" value="${escapeHtml(cfg.actionLabel)}" data-di-obj-field="actionLabel" placeholder="Ej: Talar" />
        </label>

        <label class="dev-int-field is-narrow">
          <span>Ícono</span>
          <input type="text" class="dev-int-input" value="${escapeHtml(cfg.actionIcon)}" data-di-obj-field="actionIcon" maxlength="4" />
        </label>
      </div>

      ${
        cfg.mode === 'harvestable'
          ? `
        <div class="dev-int-card">
          <h3>🪓 Resistencia (PS), Rareza y Herramienta</h3>
          <div class="dev-int-form-grid">
            <label class="dev-int-field">
              <span>Rareza / Tier (1 a 5 estrellas)</span>
              <select class="dev-int-input" data-di-obj-field="rarityTier">${rarityOptions}</select>
            </label>

            <label class="dev-int-field is-narrow">
              <span>Vida (PS)</span>
              <input type="number" class="dev-int-input" min="1" max="9999" step="5" value="${cfg.maxHp}" data-di-obj-field="maxHp" />
            </label>

            <label class="dev-int-field">
              <span>Herramienta requerida</span>
              <select class="dev-int-input" data-di-obj-field="requiredToolKind">${reqToolOptions}</select>
            </label>

            <label class="dev-int-field is-narrow">
              <span>Daño a mano</span>
              <input type="number" class="dev-int-input" min="0" max="100" value="${cfg.bareHandDamage}" data-di-obj-field="bareHandDamage" />
            </label>
          </div>

          <div class="dev-int-calc-box">
            <div class="dev-int-calc-title">Simulación automática (PS ÷ Ataque herramienta)</div>
            ${calcRowsHtml}
          </div>

          <label class="dev-int-field">
            <span>Al llegar a 0 PS (destruido)</span>
            <select class="dev-int-input" data-di-obj-field="leaveAssetId">${leaveOptions}</select>
          </label>
        </div>

        <div class="dev-int-card">
          <div class="dev-int-card-head">
            <h3>🌱 Regeneración / Respawn (Tocón → Brote → Adulto)</h3>
            ${
              cfg.regrowth?.enabled
                ? `<button type="button" class="dev-mini-btn" data-di-apply-tier-regrowth title="Aplicar tiempos recomendados para el Tier actual">Usar tiempos Tier ${cfg.rarityTier ?? 1}</button>`
                : ''
            }
          </div>
          <label class="dev-int-check-row">
            <input type="checkbox" ${cfg.regrowth?.enabled ? 'checked' : ''} data-di-regrow-field="enabled" />
            <span><strong>Habilitar regeneración automática:</strong> tras talarlo, pasa a tocón, luego a brote con hojas y finalmente vuelve a árbol adulto</span>
          </label>
          ${
            cfg.regrowth?.enabled
              ? `
            <div class="dev-int-form-grid">
              <label class="dev-int-field">
                <span>⏱ Tiempo hasta Brote (segundos reales)</span>
                <input type="number" class="dev-int-input" min="5" max="86400" step="30" value="${cfg.regrowth.sproutAfterSec}" data-di-regrow-field="sproutAfterSec" />
              </label>
              <label class="dev-int-field">
                <span>🌲 Tiempo tras brote hasta Adulto (segundos reales)</span>
                <input type="number" class="dev-int-input" min="5" max="86400" step="30" value="${cfg.regrowth.adultAfterSproutSec}" data-di-regrow-field="adultAfterSproutSec" />
              </label>
            </div>
            <div class="dev-int-timeline">
              <div class="dev-int-timeline-step"><strong>0 s</strong><span>🪵 Tocón</span></div>
              <span class="dev-int-timeline-arrow">→</span>
              <div class="dev-int-timeline-step"><strong>${formatDurationShort(cfg.regrowth.sproutAfterSec)}</strong><span>🌿 Brote</span></div>
              <span class="dev-int-timeline-arrow">→</span>
              <div class="dev-int-timeline-step is-final"><strong>${formatDurationShort(cfg.regrowth.sproutAfterSec + cfg.regrowth.adultAfterSproutSec)}</strong><span>🌲 Adulto</span></div>
            </div>
          `
              : ''
          }
        </div>

        <div class="dev-int-card">
          <div class="dev-int-card-head">
            <h3>🪵 Recompensas al recolectar (Drops)</h3>
            <button type="button" class="dev-mini-btn dev-btn-primary" data-di-drop-add>+ Agregar drop</button>
          </div>
          <div class="dev-int-drops-list">
            ${dropsHtml || '<div class="dev-int-empty">Sin drops asignados todavía.</div>'}
          </div>
        </div>
      `
          : ''
      }

      ${
        cfg.mode === 'farm-plot'
          ? `
        <div class="dev-int-card">
          <h3>🌱 Reglas de Parcela de Huerta</h3>
          <div class="dev-int-checks">
            <label class="dev-int-check-row">
              <input type="checkbox" ${cfg.farmPlot?.fertile !== false ? 'checked' : ''} data-di-farm-field="fertile" />
              <span><strong>Tierra fértil:</strong> habilita el menú contextual de cultivo sobre este objeto</span>
            </label>
            <label class="dev-int-check-row">
              <input type="checkbox" ${cfg.farmPlot?.allowSeeds !== false ? 'checked' : ''} data-di-farm-field="allowSeeds" />
              <span><strong>Permitir plantar semillas de la bolsa:</strong> el jugador podrá sembrar cualquiera de sus semillas disponibles</span>
            </label>
          </div>
        </div>
      `
          : ''
      }

      ${renderObjectSoundsCard(asset.id, cfg)}

      <div class="dev-int-card">
        <label class="dev-int-field">
          <span>Texto al pulsar «👁 Observar»</span>
          <textarea class="dev-int-textarea" rows="2" data-di-obj-field="inspectText">${escapeHtml(cfg.inspectText ?? '')}</textarea>
        </label>
      </div>

      ${cfg.mode !== 'none' ? '<div data-di-simulator-host></div>' : ''}
    `;
  }

  private renderItemsTab(): string {
    const items = this.draft.items.filter((i) => i.category !== 'seed');
    const selected = items.find((i) => i.id === this.selectedItemId) ?? items[0] ?? null;

    const listHtml = items
      .map((item) => {
        const badge = item.toolStats
          ? `<span class="dev-int-chip is-tool">${item.toolStats.attackDamage} PS · ${item.toolStats.hitsPerSecond}/s</span>`
          : `<span class="dev-int-chip is-none">${item.category === 'resource' ? 'Recurso' : 'Consum.'}</span>`;
        return `
          <button
            type="button"
            class="dev-int-list-row ${selected?.id === item.id ? 'is-selected' : ''}"
            data-di-select-item="${escapeHtml(item.id)}"
          >
            <span class="dev-int-emoji-thumb">${item.icon}</span>
            <div class="dev-int-row-meta">
              <strong>${escapeHtml(item.name)}</strong>
              <code>${escapeHtml(item.id)}</code>
            </div>
            ${badge}
          </button>
        `;
      })
      .join('');

    return `
      <aside class="dev-int-sidebar">
        <div class="dev-int-sidebar-actions">
          <button type="button" class="dev-mini-btn dev-btn-primary" data-di-add-tool>+ Herramienta</button>
          <button type="button" class="dev-mini-btn" data-di-add-resource>+ Recurso / Fruto</button>
        </div>
        <div class="dev-int-list">${listHtml}</div>
      </aside>

      <section class="dev-int-detail">
        ${selected ? this.renderItemDetail(selected) : '<div class="dev-int-empty">Seleccioná o creá un ítem.</div>'}
      </section>
    `;
  }

  private renderItemDetail(item: GameplayItemDefinition): string {
    const toolKindOptions = (Object.keys(TOOL_KIND_LABELS) as GameplayToolKind[])
      .map(
        (k) =>
          `<option value="${k}" ${item.toolStats?.toolKind === k ? 'selected' : ''}>${escapeHtml(TOOL_KIND_LABELS[k])}</option>`
      )
      .join('');

    const isTool = item.category === 'tool';
    const exampleHpList = [30, 50, 100];
    const toolPreviewHtml =
      isTool && item.toolStats && item.toolStats.attackDamage > 0
        ? `
          <div class="dev-int-calc-box">
            <div class="dev-int-calc-title">Referencia de rendimiento de esta herramienta</div>
            ${exampleHpList
              .map((hp) => {
                const hits = computeHitsToHarvest(hp, item.toolStats!.attackDamage) ?? 0;
                const secs =
                  computeSecondsToHarvest(hp, item.toolStats!.attackDamage, item.toolStats!.hitsPerSecond) ??
                  0;
                return `<div class="dev-int-calc-row"><span>Objeto de <strong>${hp} PS</strong></span><span class="dev-int-calc-badge">${hits} golpes · ${secs} s</span></div>`;
              })
              .join('')}
          </div>
        `
        : '';

    return `
      <div class="dev-int-detail-head">
        <span class="dev-int-emoji-preview">${item.icon}</span>
        <div>
          <h2>${escapeHtml(item.name)}</h2>
          <p class="dev-int-detail-sub"><code>${escapeHtml(item.id)}</code> · Categoría: ${escapeHtml(item.category)}</p>
        </div>
      </div>

      <div class="dev-int-card">
        <div class="dev-int-form-grid">
          <label class="dev-int-field">
            <span>Nombre</span>
            <input type="text" class="dev-int-input" value="${escapeHtml(item.name)}" data-di-item-field="name" />
          </label>
          <label class="dev-int-field is-narrow">
            <span>Ícono</span>
            <input type="text" class="dev-int-input" value="${escapeHtml(item.icon)}" data-di-item-field="icon" maxlength="4" />
          </label>
          <label class="dev-int-field">
            <span>Categoría</span>
            <select class="dev-int-input" data-di-item-field="category">
              <option value="tool" ${item.category === 'tool' ? 'selected' : ''}>Herramienta equipada</option>
              <option value="resource" ${item.category === 'resource' ? 'selected' : ''}>Recurso / Material</option>
              <option value="consumable" ${item.category === 'consumable' ? 'selected' : ''}>Fruto / Consumible</option>
            </select>
          </label>
        </div>

        <label class="dev-int-field">
          <span>Descripción</span>
          <textarea class="dev-int-textarea" rows="2" data-di-item-field="description">${escapeHtml(item.description)}</textarea>
        </label>

        <div class="dev-int-form-grid">
          <label class="dev-int-field">
            <span>Calidad / Rareza (1 a 5 estrellas)</span>
            <select class="dev-int-input" data-di-item-field="rarityTier">
              ${([1, 2, 3, 4, 5] as const)
                .map(
                  (tier) =>
                    `<option value="${tier}" ${(item.rarityTier ?? 1) === tier ? 'selected' : ''}>${formatRarityStars(tier)} · ${RARITY_TIER_META[tier].label}</option>`
                )
                .join('')}
            </select>
          </label>
          <label class="dev-int-field">
            <span>Cantidad inicial en bolsa (0 = no inicial)</span>
            <input type="number" class="dev-int-input" min="0" max="99" value="${item.starterQty ?? 0}" data-di-item-field="starterQty" />
          </label>
          <label class="dev-int-field">
            <span>Apilado máximo (maxStack)</span>
            <input type="number" class="dev-int-input" min="1" max="999" value="${item.maxStack}" ${isTool ? 'disabled' : ''} data-di-item-field="maxStack" />
          </label>
        </div>
      </div>

      ${
        isTool
          ? `
        <div class="dev-int-card">
          <h3>⚔️ Parámetros de Herramienta</h3>
          <div class="dev-int-form-grid">
            <label class="dev-int-field">
              <span>Tipo de herramienta</span>
              <select class="dev-int-input" data-di-tool-field="toolKind">${toolKindOptions}</select>
            </label>
            <label class="dev-int-field">
              <span>Ataque / Daño por golpe (PS)</span>
              <input type="number" class="dev-int-input" min="0" max="999" step="1" value="${item.toolStats?.attackDamage ?? 10}" data-di-tool-field="attackDamage" />
            </label>
            <label class="dev-int-field">
              <span>Velocidad (golpes por segundo)</span>
              <input type="number" class="dev-int-input" min="0.1" max="10" step="0.1" value="${item.toolStats?.hitsPerSecond ?? 1.0}" data-di-tool-field="hitsPerSecond" />
            </label>
          </div>
          ${toolPreviewHtml}
        </div>
      `
          : ''
      }
    `;
  }

  private renderSeedsTab(): string {
    const seeds = this.draft.items.filter((i) => i.category === 'seed');
    const selected = seeds.find((i) => i.id === this.selectedSeedId) ?? seeds[0] ?? null;

    const listHtml = seeds
      .map((seed) => {
        const cp = seed.cropProfile;
        const total = cp ? cp.sproutAfterSec + cp.fruitAfterSec : 0;
        return `
          <button
            type="button"
            class="dev-int-list-row ${selected?.id === seed.id ? 'is-selected' : ''}"
            data-di-select-seed="${escapeHtml(seed.id)}"
          >
            <span class="dev-int-emoji-thumb">${seed.icon}</span>
            <div class="dev-int-row-meta">
              <strong>${escapeHtml(seed.name)}</strong>
              <code>${escapeHtml(seed.id)}</code>
            </div>
            <span class="dev-int-chip is-farm">⏱ ${formatDurationShort(total)}</span>
          </button>
        `;
      })
      .join('');

    return `
      <aside class="dev-int-sidebar">
        <div class="dev-int-sidebar-actions">
          <button type="button" class="dev-mini-btn dev-btn-primary" data-di-add-seed>+ Nueva semilla</button>
        </div>
        <div class="dev-int-list">${listHtml}</div>
      </aside>

      <section class="dev-int-detail">
        ${selected ? this.renderSeedDetail(selected) : '<div class="dev-int-empty">No hay semillas definidas todavía.</div>'}
      </section>
    `;
  }

  private renderSeedDetail(seed: GameplayItemDefinition): string {
    const cp = seed.cropProfile!;
    const totalSec = cp.sproutAfterSec + cp.fruitAfterSec;
    const minWaterings = Math.max(1, Math.ceil(totalSec / Math.max(1, cp.waterIntervalSec)));
    const harvestCandidates = this.draft.items.filter(
      (i) => i.category === 'consumable' || i.category === 'resource'
    );
    const harvestOptions = harvestCandidates
      .map(
        (i) =>
          `<option value="${escapeHtml(i.id)}" ${cp.harvestItemId === i.id ? 'selected' : ''}>${i.icon} ${escapeHtml(i.name)} (${escapeHtml(i.id)})</option>`
      )
      .join('');

    return `
      <div class="dev-int-detail-head">
        <span class="dev-int-emoji-preview">${seed.icon}</span>
        <div>
          <h2>${escapeHtml(seed.name)}</h2>
          <p class="dev-int-detail-sub"><code>${escapeHtml(seed.id)}</code> · Semilla cultivable en tierra fértil</p>
        </div>
      </div>

      <div class="dev-int-card">
        <div class="dev-int-form-grid">
          <label class="dev-int-field">
            <span>Nombre de la semilla</span>
            <input type="text" class="dev-int-input" value="${escapeHtml(seed.name)}" data-di-seed-meta="name" />
          </label>
          <label class="dev-int-field is-narrow">
            <span>Ícono</span>
            <input type="text" class="dev-int-input" value="${escapeHtml(seed.icon)}" data-di-seed-meta="icon" maxlength="4" />
          </label>
          <label class="dev-int-field">
            <span>Cantidad inicial en bolsa</span>
            <input type="number" class="dev-int-input" min="0" max="99" value="${seed.starterQty ?? 0}" data-di-seed-meta="starterQty" />
          </label>
        </div>
        <label class="dev-int-field">
          <span>Descripción</span>
          <textarea class="dev-int-textarea" rows="2" data-di-seed-meta="description">${escapeHtml(seed.description)}</textarea>
        </label>
      </div>

      <div class="dev-int-card">
        <h3>⏱ Tiempos de Cultivo (en segundos)</h3>
        <div class="dev-int-form-grid">
          <label class="dev-int-field">
            <span>💧 Cada cuánto pide riego (s)</span>
            <input type="number" class="dev-int-input" min="1" max="86400" value="${cp.waterIntervalSec}" data-di-crop-field="waterIntervalSec" />
          </label>
          <label class="dev-int-field">
            <span>🌱 Tiempo hasta brotar (s)</span>
            <input type="number" class="dev-int-input" min="1" max="86400" value="${cp.sproutAfterSec}" data-di-crop-field="sproutAfterSec" />
          </label>
          <label class="dev-int-field">
            <span>🌾 Tiempo tras brote hasta fruto (s)</span>
            <input type="number" class="dev-int-input" min="1" max="86400" value="${cp.fruitAfterSec}" data-di-crop-field="fruitAfterSec" />
          </label>
        </div>

        <div class="dev-int-timeline">
          <div class="dev-int-timeline-step">
            <strong>0 s</strong>
            <span>Sembrada</span>
          </div>
          <span class="dev-int-timeline-arrow">→</span>
          <div class="dev-int-timeline-step">
            <strong>${formatDurationShort(cp.sproutAfterSec)}</strong>
            <span>🌱 Brota</span>
          </div>
          <span class="dev-int-timeline-arrow">→</span>
          <div class="dev-int-timeline-step is-final">
            <strong>${formatDurationShort(totalSec)}</strong>
            <span>🧺 Da fruto</span>
          </div>
          <div class="dev-int-timeline-meta">
            💧 Requiere ~${minWaterings} ${minWaterings === 1 ? 'riego' : 'riegos'} (cada ${formatDurationShort(cp.waterIntervalSec)})
          </div>
        </div>
      </div>

      <div class="dev-int-card">
        <h3>🧺 Cosecha y Rebrote</h3>
        <div class="dev-int-form-grid">
          <label class="dev-int-field">
            <span>Fruto / Ítem cosechado</span>
            <select class="dev-int-input" data-di-crop-field="harvestItemId">${harvestOptions}</select>
          </label>
          <label class="dev-int-field is-narrow">
            <span>Cant. mín</span>
            <input type="number" class="dev-int-input" min="1" max="99" value="${cp.harvestQtyMin}" data-di-crop-field="harvestQtyMin" />
          </label>
          <label class="dev-int-field is-narrow">
            <span>Cant. máx</span>
            <input type="number" class="dev-int-input" min="1" max="99" value="${cp.harvestQtyMax}" data-di-crop-field="harvestQtyMax" />
          </label>
          <label class="dev-int-field is-narrow">
            <span>Color fruto 3D</span>
            <input type="color" class="dev-int-color" value="${escapeHtml(cp.accentColor ?? '#f3c75a')}" data-di-crop-field="accentColor" />
          </label>
        </div>

        <label class="dev-int-check-row">
          <input type="checkbox" ${cp.regrows ? 'checked' : ''} data-di-crop-field="regrows" />
          <span><strong>Planta perenne (rebrota):</strong> al cosechar vuelve a etapa de Brote en lugar de liberar la parcela</span>
        </label>
      </div>
    `;
  }

  private bindEvents(): void {
    this.root.querySelector('[data-di-back]')?.addEventListener('click', () => this.onBackToLauncher());
    this.root.querySelector('[data-di-exit]')?.addEventListener('click', () => this.onExitToTitle());
    this.root.querySelector('[data-di-save]')?.addEventListener('click', () => void this.handleSave());
    this.root.querySelector('[data-di-reset]')?.addEventListener('click', () => this.handleReset());
    this.root.querySelector('[data-di-test-world]')?.addEventListener('click', () => void this.handleTestInWorld());

    this.root.querySelectorAll<HTMLButtonElement>('[data-di-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.diTab as DevInteractionsTab | undefined;
        if (next && next !== this.activeTab) {
          this.activeTab = next;
          this.render();
        }
      });
    });

    // ── Objetos ──
    const objSearch = this.root.querySelector<HTMLInputElement>('[data-di-obj-search]');
    objSearch?.addEventListener('input', () => {
      this.objectSearch = objSearch.value;
      const pos = objSearch.selectionStart ?? objSearch.value.length;
      this.render();
      const ref = this.root.querySelector<HTMLInputElement>('[data-di-obj-search]');
      ref?.focus();
      ref?.setSelectionRange(pos, pos);
    });

    this.root.querySelector('[data-di-only-interactive]')?.addEventListener('click', () => {
      this.onlyInteractiveFilter = !this.onlyInteractiveFilter;
      this.render();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-di-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.objectCategoryFilter = (btn.dataset.diCat as AssetCategoryId | 'all') ?? 'all';
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-di-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const raw = btn.dataset.diTier;
        if (raw === 'all' || !raw) {
          this.tierFilter = 'all';
        } else {
          const parsed = Number(raw);
          this.tierFilter = parsed >= 1 && parsed <= 5 ? (parsed as RarityTier) : 'all';
        }
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-di-select-asset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!btn.dataset.diSelectAsset) return;
        this.selectedAssetId = btn.dataset.diSelectAsset;
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[data-di-obj-field]').forEach((el) => {
      el.addEventListener('change', () => {
        const field = el.dataset.diObjField;
        if (!field) return;
        const cur = this.getMutableObjectConfig(this.selectedAssetId);
        let next: ObjectInteractivityConfig = { ...cur };

        if (field === 'mode') {
          const nextMode = el.value as ObjectInteractivityMode;
          next = {
            ...next,
            mode: nextMode,
            maxHp: nextMode === 'harvestable' ? Math.max(10, cur.maxHp || 50) : cur.maxHp,
            farmPlot: nextMode === 'farm-plot' ? cur.farmPlot ?? { fertile: true, allowSeeds: true } : cur.farmPlot,
            storage:
              nextMode === 'storage'
                ? cur.storage ?? { capacityItems: 500, defaultLabel: 'Cofre de Almacenamiento' }
                : cur.storage,
          };
        } else if (field === 'actionLabel') {
          next = { ...next, actionLabel: el.value };
        } else if (field === 'actionIcon') {
          next = { ...next, actionIcon: el.value.trim() || '✦' };
        } else if (field === 'maxHp') {
          next = { ...next, maxHp: Math.max(1, Math.round(Number(el.value) || 10)) };
        } else if (field === 'rarityTier') {
          const tier = Math.max(1, Math.min(5, Math.round(Number(el.value) || 1))) as RarityTier;
          next = { ...next, rarityTier: tier };
        } else if (field === 'requiredToolKind') {
          next = { ...next, requiredToolKind: el.value as RequiredToolKind };
        } else if (field === 'bareHandDamage') {
          next = { ...next, bareHandDamage: Math.max(0, Math.round(Number(el.value) || 0)) };
        } else if (field === 'leaveAssetId') {
          next = { ...next, leaveAssetId: el.value ? el.value : null };
        } else if (field === 'inspectText') {
          next = { ...next, inspectText: el.value };
        }

        this.setObjectConfig(this.selectedAssetId, next);
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLInputElement>('[data-di-regrow-field]').forEach((el) => {
      el.addEventListener('change', () => {
        const field = el.dataset.diRegrowField;
        if (!field) return;
        const cur = this.getMutableObjectConfig(this.selectedAssetId);
        const tier = cur.rarityTier ?? 1;
        const defaults = RARITY_TIER_META[tier];
        const curRegrow = cur.regrowth ?? {
          enabled: false,
          sproutAfterSec: defaults.defaultSproutSec,
          adultAfterSproutSec: defaults.defaultAdultSec,
        };

        if (field === 'enabled') {
          this.setObjectConfig(this.selectedAssetId, {
            ...cur,
            leaveAssetId: el.checked && !cur.leaveAssetId ? 'res-stump' : cur.leaveAssetId,
            regrowth: { ...curRegrow, enabled: el.checked },
          });
        } else if (field === 'sproutAfterSec') {
          this.setObjectConfig(this.selectedAssetId, {
            ...cur,
            regrowth: { ...curRegrow, sproutAfterSec: Math.max(5, Math.round(Number(el.value) || 300)) },
          });
        } else if (field === 'adultAfterSproutSec') {
          this.setObjectConfig(this.selectedAssetId, {
            ...cur,
            regrowth: { ...curRegrow, adultAfterSproutSec: Math.max(5, Math.round(Number(el.value) || 300)) },
          });
        }
        this.render();
      });
    });

    this.root.querySelector('[data-di-apply-tier-regrowth]')?.addEventListener('click', () => {
      const cur = this.getMutableObjectConfig(this.selectedAssetId);
      const tier = cur.rarityTier ?? 1;
      const defaults = RARITY_TIER_META[tier];
      this.setObjectConfig(this.selectedAssetId, {
        ...cur,
        regrowth: {
          enabled: true,
          sproutAfterSec: defaults.defaultSproutSec,
          adultAfterSproutSec: defaults.defaultAdultSec,
        },
      });
      this.render();
    });

    this.root.querySelectorAll<HTMLInputElement>('[data-di-farm-field]').forEach((el) => {
      el.addEventListener('change', () => {
        const field = el.dataset.diFarmField as 'fertile' | 'allowSeeds' | undefined;
        if (!field) return;
        const cur = this.getMutableObjectConfig(this.selectedAssetId);
        const curFarm = cur.farmPlot ?? { fertile: true, allowSeeds: true };
        this.setObjectConfig(this.selectedAssetId, {
          ...cur,
          farmPlot: { ...curFarm, [field]: el.checked },
        });
        this.render();
      });
    });

    this.root.querySelector('[data-di-drop-add]')?.addEventListener('click', () => {
      const cur = this.getMutableObjectConfig(this.selectedAssetId);
      const defaultItem =
        this.draft.items.find((i) => i.category === 'resource')?.id ?? this.draft.items[0]?.id ?? 'res-wood-log';
      const nextDrop: ObjectDropEntry = { itemId: defaultItem, minQty: 1, maxQty: 2, chance: 1 };
      this.setObjectConfig(this.selectedAssetId, {
        ...cur,
        drops: [...cur.drops, nextDrop],
      });
      this.render();
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-di-drop-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.diDropRemove);
        const cur = this.getMutableObjectConfig(this.selectedAssetId);
        this.setObjectConfig(this.selectedAssetId, {
          ...cur,
          drops: cur.drops.filter((_, i) => i !== idx),
        });
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-di-drop-field]').forEach((el) => {
      el.addEventListener('change', () => {
        const idx = Number(el.dataset.diDropIdx);
        const field = el.dataset.diDropField;
        const cur = this.getMutableObjectConfig(this.selectedAssetId);
        const nextDrops = cur.drops.map((d, i) => {
          if (i !== idx) return d;
          if (field === 'itemId') return { ...d, itemId: el.value };
          if (field === 'minQty') {
            const minQty = Math.max(1, Math.floor(Number(el.value) || 1));
            return { ...d, minQty, maxQty: Math.max(minQty, d.maxQty) };
          }
          if (field === 'maxQty') {
            const maxQty = Math.max(d.minQty, Math.floor(Number(el.value) || d.minQty));
            return { ...d, maxQty };
          }
          if (field === 'chance') {
            const pct = Math.max(1, Math.min(100, Number(el.value) || 100));
            return { ...d, chance: Math.round(pct) / 100 };
          }
          return d;
        });
        this.setObjectConfig(this.selectedAssetId, { ...cur, drops: nextDrops });
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLSelectElement>('[data-di-obj-sound]').forEach((el) => {
      el.addEventListener('change', () => {
        const slotKey = el.dataset.diObjSound as ObjectAudioActionKey | undefined;
        if (!slotKey) return;
        const cur = this.getMutableObjectConfig(this.selectedAssetId);
        const nextSounds: Record<string, ObjectSoundSlotValue | undefined> = {
          ...(cur.sounds ?? {}),
        };
        const rawVal = el.value.trim();
        if (!rawVal) {
          delete nextSounds[slotKey];
        } else {
          nextSounds[slotKey] = rawVal as ObjectSoundSlotValue;
        }
        const hasAnySound = Object.keys(nextSounds).length > 0;
        this.setObjectConfig(this.selectedAssetId, {
          ...cur,
          sounds: hasAnySound ? nextSounds : undefined,
        });
        if (rawVal && rawVal !== 'none') {
          getAudioEngine().playSfx(rawVal as SfxId);
        }
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-di-preview-sfx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sfxId = btn.dataset.diPreviewSfx as SfxId | undefined;
        if (sfxId) {
          getAudioEngine().playSfx(sfxId);
        }
      });
    });

    // ── Pestaña Música y Sonidos ──
    const audioSearch = this.root.querySelector<HTMLInputElement>('[data-di-audio-search]');
    audioSearch?.addEventListener('input', () => {
      this.audioSearch = audioSearch.value;
      const pos = audioSearch.selectionStart ?? audioSearch.value.length;
      this.render();
      const ref = this.root.querySelector<HTMLInputElement>('[data-di-audio-search]');
      ref?.focus();
      ref?.setSelectionRange(pos, pos);
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-di-audio-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.diAudioFilter as DevAudioFilterChannel | undefined;
        if (next) {
          this.audioFilterChannel = next;
          this.render();
        }
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-di-studio-play-sfx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sfxId = btn.dataset.diStudioPlaySfx as SfxId | undefined;
        if (sfxId) getAudioEngine().playSfx(sfxId);
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-di-studio-toggle-loop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const raw = btn.dataset.diStudioToggleLoop;
        if (!raw) return;
        const [channel, cueId] = raw.split(':');
        const engine = getAudioEngine();
        if (channel === 'music') {
          const track = cueId as BgmTrackId;
          if (this.previewBgmId === track) {
            this.previewBgmId = null;
            engine.setBgm(null, 0.35);
          } else {
            this.previewBgmId = track;
            engine.setBgm(track, 0.45);
          }
          this.syncAudioLoopButtonsUi();
        } else if (channel === 'ambient') {
          const track = cueId as AmbientTrackId;
          if (this.previewAmbientId === track) {
            this.previewAmbientId = null;
            engine.setAmbient(null, 0.45);
          } else {
            this.previewAmbientId = track;
            engine.setAmbient(track, 0.55);
          }
          this.syncAudioLoopButtonsUi();
        }
      });
    });

    this.root.querySelector('[data-di-audio-stop-all]')?.addEventListener('click', () => {
      this.previewBgmId = null;
      this.previewAmbientId = null;
      getAudioEngine().stopSceneAudio(0.25);
      this.syncAudioLoopButtonsUi();
    });

    this.root.querySelector('[data-di-audio-rescan]')?.addEventListener('click', () => {
      void this.loadAudioStudioFromDisk(true);
    });

    this.root.querySelector('[data-di-save-manifest]')?.addEventListener('click', () => {
      void this.handleSaveAudioManifest();
    });

    this.root.querySelectorAll<HTMLInputElement>('[data-di-mix]').forEach((input) => {
      input.addEventListener('input', () => {
        const ch = input.dataset.diMix;
        const pct = Number(input.value);
        const val = pct / 100;
        if (ch === 'music') this.audioSettingsStore.setMusicVolume(val);
        else if (ch === 'ambient') this.audioSettingsStore.setAmbientVolume(val);
        else if (ch === 'sfx') this.audioSettingsStore.setSfxVolume(val);
        const readout = this.root.querySelector<HTMLElement>(`[data-di-mix-val="${ch}"]`);
        if (readout) readout.textContent = `${Math.round(pct)}%`;
      });
      input.addEventListener('change', () => {
        if (input.dataset.diMix === 'sfx') {
          getAudioEngine().playSfx('sfx_ui_click');
        }
      });
    });

    this.root.querySelectorAll<HTMLSelectElement>('[data-di-manifest-track]').forEach((select) => {
      select.addEventListener('change', () => {
        const cueId = select.dataset.diManifestTrack;
        if (!cueId) return;
        const nextTracks: Record<string, string> = { ...this.audioManifest.tracks };
        const chosen = select.value.trim();
        if (!chosen) {
          delete nextTracks[cueId];
        } else {
          nextTracks[cueId] = chosen;
        }
        this.audioManifest = {
          ...this.audioManifest,
          tracks: nextTracks,
        };
        this.audioManifestDirty = true;
        this.render();
      });
    });

    this.root.querySelector<HTMLTextAreaElement>('[data-di-manifest-credits]')?.addEventListener('change', (e) => {
      const textarea = e.currentTarget as HTMLTextAreaElement;
      const credits = textarea.value
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      this.audioManifest = {
        ...this.audioManifest,
        credits,
      };
      this.audioManifestDirty = true;
      this.render();
    });

    // ── Herramientas e ítems ──
    this.root.querySelector('[data-di-add-tool]')?.addEventListener('click', () => this.handleAddTool());
    this.root.querySelector('[data-di-add-resource]')?.addEventListener('click', () => this.handleAddResourceItem());
    this.root.querySelectorAll<HTMLButtonElement>('[data-di-select-item]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!btn.dataset.diSelectItem) return;
        this.selectedItemId = btn.dataset.diSelectItem;
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[data-di-item-field]').forEach((el) => {
      el.addEventListener('change', () => {
        const field = el.dataset.diItemField;
        if (!field || !this.selectedItemId) return;
        this.updateItem(this.selectedItemId, (item) => {
          if (field === 'name') return { ...item, name: el.value.trim() || item.name };
          if (field === 'icon') return { ...item, icon: el.value.trim() || '📦' };
          if (field === 'description') return { ...item, description: el.value };
          if (field === 'starterQty') {
            const qty = Math.max(0, Math.floor(Number(el.value) || 0));
            return { ...item, starterQty: qty > 0 ? qty : undefined };
          }
          if (field === 'rarityTier') {
            const tier = Math.max(1, Math.min(5, Math.round(Number(el.value) || 1))) as RarityTier;
            return { ...item, rarityTier: tier };
          }
          if (field === 'maxStack') {
            return { ...item, maxStack: Math.max(1, Math.min(999, Math.floor(Number(el.value) || 99))) };
          }
          if (field === 'category') {
            const cat = el.value as GameplayItemCategory;
            return {
              ...item,
              category: cat,
              stackable: cat !== 'tool',
              maxStack: cat === 'tool' ? 1 : Math.max(1, item.maxStack || 99),
              toolStats:
                cat === 'tool'
                  ? item.toolStats ?? { toolKind: 'axe', attackDamage: 10, hitsPerSecond: 1.0 }
                  : undefined,
            };
          }
          return item;
        });
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-di-tool-field]').forEach((el) => {
      el.addEventListener('change', () => {
        const field = el.dataset.diToolField;
        if (!field || !this.selectedItemId) return;
        this.updateItem(this.selectedItemId, (item) => {
          const ts = item.toolStats ?? { toolKind: 'axe' as GameplayToolKind, attackDamage: 10, hitsPerSecond: 1 };
          if (field === 'toolKind') return { ...item, toolStats: { ...ts, toolKind: el.value as GameplayToolKind } };
          if (field === 'attackDamage') {
            return { ...item, toolStats: { ...ts, attackDamage: Math.max(0, Math.round(Number(el.value) || 0)) } };
          }
          if (field === 'hitsPerSecond') {
            const hps = Math.max(0.1, Math.min(10, Math.round((Number(el.value) || 1) * 10) / 10));
            return { ...item, toolStats: { ...ts, hitsPerSecond: hps } };
          }
          return item;
        });
        this.render();
      });
    });

    // ── Semillas y cultivos ──
    this.root.querySelector('[data-di-add-seed]')?.addEventListener('click', () => this.handleAddSeed());
    this.root.querySelectorAll<HTMLButtonElement>('[data-di-select-seed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!btn.dataset.diSelectSeed) return;
        this.selectedSeedId = btn.dataset.diSelectSeed;
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[data-di-seed-meta]').forEach((el) => {
      el.addEventListener('change', () => {
        const field = el.dataset.diSeedMeta;
        if (!field || !this.selectedSeedId) return;
        this.updateItem(this.selectedSeedId, (item) => {
          if (field === 'name') return { ...item, name: el.value.trim() || item.name };
          if (field === 'icon') return { ...item, icon: el.value.trim() || '🌱' };
          if (field === 'description') return { ...item, description: el.value };
          if (field === 'starterQty') {
            const qty = Math.max(0, Math.floor(Number(el.value) || 0));
            return { ...item, starterQty: qty > 0 ? qty : undefined };
          }
          if (field === 'rarityTier') {
            const tier = Math.max(1, Math.min(5, Math.round(Number(el.value) || 1))) as RarityTier;
            return { ...item, rarityTier: tier };
          }
          return item;
        });
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-di-crop-field]').forEach((el) => {
      el.addEventListener('change', () => {
        const field = el.dataset.diCropField;
        if (!field || !this.selectedSeedId) return;
        this.updateItem(this.selectedSeedId, (item) => {
          if (!item.cropProfile) return item;
          const cp = { ...item.cropProfile };
          if (field === 'waterIntervalSec') cp.waterIntervalSec = Math.max(1, Math.round(Number(el.value) || 20));
          else if (field === 'sproutAfterSec') cp.sproutAfterSec = Math.max(1, Math.round(Number(el.value) || 15));
          else if (field === 'fruitAfterSec') cp.fruitAfterSec = Math.max(1, Math.round(Number(el.value) || 25));
          else if (field === 'harvestItemId') cp.harvestItemId = el.value;
          else if (field === 'harvestQtyMin') {
            cp.harvestQtyMin = Math.max(1, Math.floor(Number(el.value) || 1));
            cp.harvestQtyMax = Math.max(cp.harvestQtyMin, cp.harvestQtyMax);
          } else if (field === 'harvestQtyMax') {
            cp.harvestQtyMax = Math.max(cp.harvestQtyMin, Math.floor(Number(el.value) || cp.harvestQtyMin));
          } else if (field === 'accentColor') cp.accentColor = el.value;
          else if (field === 'regrows' && el instanceof HTMLInputElement) cp.regrows = el.checked;
          return { ...item, cropProfile: cp };
        });
        this.render();
      });
    });
  }

  private syncAudioLoopButtonsUi(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-di-studio-toggle-loop]').forEach((btn) => {
      const raw = btn.dataset.diStudioToggleLoop;
      if (!raw) return;
      const [channel, cueId] = raw.split(':');
      const isPlaying =
        (channel === 'music' && this.previewBgmId === cueId) ||
        (channel === 'ambient' && this.previewAmbientId === cueId);
      btn.classList.toggle('is-playing', isPlaying);
      btn.textContent = isPlaying ? '■ Detener' : '▶ Escuchar';
      const row = btn.closest<HTMLElement>('.dev-audio-cue-row');
      row?.classList.toggle('is-playing', isPlaying);
    });
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      if (this.activeTab === 'audio' && this.audioManifestDirty) {
        void this.handleSaveAudioManifest();
      } else {
        void this.handleSave();
      }
    }
  };
}
