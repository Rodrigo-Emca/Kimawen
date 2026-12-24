import '../../styles/game-menu.css';
import '../../styles/book-theme.css';
import {
  equipItemFromBag,
  unequipSlotToBag,
  type EquipmentSlotId,
  type PlayerCharacterProfile,
  type PlayerEquipmentState,
} from '../../core/characters';
import type { AudioSettings } from '../../core/services/audio-settings';
import type { WorldCameraSettings } from '../../core/services/camera-settings';
import {
  computeGuideProgress,
  cycleGameMenuSection,
  resolveMenuTransition,
  type GameMenuMode,
  type GameMenuSectionId,
  type GameMenuTransitionKind,
  type PublishedMapEntry,
} from '../../core/world';
import { getAudioEngine } from '../../platform/audio';
import { renderMapBookFrame } from './game-menu-book';
import { CharacterSpritePreview } from '../character-creator/sprite-preview';
import {
  renderActivitiesPage,
  renderChallengesPage,
  renderCollectionsPage,
  renderEquipmentPage,
  renderGameMenuHub,
  renderGameMenuTopbar,
  renderInventoryPage,
  renderMailPage,
  renderQuestsPage,
  renderSettingsPage,
  type GameMenuRenderContext,
  type InventoryFilter,
  type ManualSaveUiState,
} from './game-menu-sections';
import { PlayerWorldMapModal } from './player-world-map.view';

export interface GameMenuViewOptions {
  host: HTMLElement;
  profile: PlayerCharacterProfile;
  getEquipmentState: () => PlayerEquipmentState;
  onEquipmentChange: (next: PlayerEquipmentState) => void;
  getActiveMapInfo: () => {
    name: string;
    filename: string;
    availableMaps: readonly PublishedMapEntry[];
  };
  getShowNameplate: () => boolean;
  onToggleNameplate: (show: boolean) => void;
  getCameraState: () => {
    angleDeg: number;
    zoomPercent: number;
    settings: WorldCameraSettings;
  };
  onRotateCamera: (deltaDeg: number) => void;
  onZoomCamera: (dir: 'in' | 'out') => void;
  onUpdateCameraSettings: (patch: Partial<WorldCameraSettings>) => void;
  onResetCamera: () => void;
  onResetCameraSpeeds: () => void;
  getAudioSettings: () => AudioSettings;
  onUpdateAudio: (patch: Partial<AudioSettings>) => void;
  onResetAudio: () => void;
  onSwitchMap: (filename: string) => void;
  exitLabel: string;
  getSaveStatusLabel?: () => string;
  getIsGuestSaveLocked?: () => boolean;
  onManualSave?: () => void;
  onExitToTitle: () => void;
  onNotify: (message: string) => void;
  onVisibilityChange: (open: boolean) => void;
}

/**
 * Menú General In-Game («Guía del Viajero», `T-037`):
 * - Portada radial estilo libro antiguo de cuero inspirado en *Hogwarts Legacy* en Soft Pixel Art.
 * - Barra superior con las 9 secciones navegables con clic, toque o `Q`/`E`.
 * - Integración nativa del Mapa del Mundo inmersivo (`T-034`) en la pestaña `Mapa`,
 *   accesible directo con `M` y cerrable limpiamente con `M` / `Esc` / `✕`.
 */
export class GameMenuView {
  private readonly options: GameMenuViewOptions;
  private readonly host: HTMLElement;

  private opened = false;
  private mode: GameMenuMode = 'hub';
  private pendingTransition: GameMenuTransitionKind = 'none';
  private inventoryFilter: InventoryFilter = 'main';
  private selectedQuestChapterId = 'cap-1';
  private selectedQuestId = 'quest-home';
  private selectedMailId = 'mail-welcome';
  private readonly readMailIds = new Set<string>(['mail-welcome']);
  private visitedMapOnce = false;
  private saveUiState: ManualSaveUiState = 'idle';
  private saveUiResetTimer: number | undefined;
  private disposed = false;

  private mapHostEl: HTMLDivElement | null = null;
  private worldMap: PlayerWorldMapModal | null = null;
  private pageHostEl: HTMLDivElement | null = null;
  private topbarHostEl: HTMLDivElement | null = null;
  private hubSpritePreview: CharacterSpritePreview | null = null;
  private hubEmoteTimer: number | undefined;
  private hubEmoteReturnTimer: number | undefined;
  private hubEmoteToggle = false;

  constructor(options: GameMenuViewOptions) {
    this.options = options;
    this.host = options.host;
  }

  public isOpen(): boolean {
    return this.opened;
  }

  public getMode(): GameMenuMode {
    return this.mode;
  }

  public open(target: GameMenuMode = 'hub'): void {
    if (this.disposed) return;
    const wasOpen = this.opened;
    const prevMode = this.mode;
    this.opened = true;
    this.mode = target;
    this.pendingTransition = wasOpen ? resolveMenuTransition(prevMode, target) : 'fade';
    if (target === 'mapa') {
      this.visitedMapOnce = true;
    }

    if (!wasOpen) {
      this.host.classList.remove('hidden');
      this.mountShell();
      window.addEventListener('keydown', this.handleKeyDown);
      getAudioEngine().playSfx('sfx_libro_abrir');
      this.options.onVisibilityChange(true);
    } else if (prevMode !== target) {
      getAudioEngine().playSfx('sfx_libro_pagina');
    }

    this.renderCurrentMode();
  }

  public close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.disposeHubAvatarPreview();
    window.removeEventListener('keydown', this.handleKeyDown);
    this.worldMap?.close();
    this.host.classList.add('hidden');
    this.host.innerHTML = '';
    this.topbarHostEl = null;
    this.pageHostEl = null;
    this.mapHostEl = null;
    this.worldMap?.dispose();
    this.worldMap = null;
    if (!this.disposed) {
      getAudioEngine().playSfx('sfx_libro_cerrar');
    }
    this.options.onVisibilityChange(false);
  }

  public toggleHub(): void {
    if (this.opened) {
      this.close();
    } else {
      this.open('hub');
    }
  }

  public toggleSection(section: GameMenuSectionId): void {
    if (this.opened && this.mode === section) {
      this.close();
      return;
    }
    this.open(section);
  }

  /**
   * Gestiona `Esc` de forma escalonada:
   * 1. Si está colocando un marcador en el Mapa, cancela solo esa acción.
   * 2. Cierra la Guía del Viajero y vuelve al valle.
   */
  public handleEscape(): boolean {
    if (!this.opened) return false;
    if (this.mode === 'mapa' && this.worldMap?.cancelActivePlacement()) {
      return true;
    }
    this.close();
    return true;
  }

  public syncCameraReadout(angleDeg: number, zoomPercent: number): void {
    if (!this.opened || this.mode !== 'ajustes') return;
    const angleEl = this.host.querySelector<HTMLElement>('[data-gmenu-cam-angle]');
    const zoomEl = this.host.querySelector<HTMLElement>('[data-gmenu-cam-zoom]');
    if (angleEl) angleEl.textContent = `${angleDeg}°`;
    if (zoomEl) zoomEl.textContent = `${zoomPercent}%`;
  }

  public refreshIfOpen(): void {
    if (!this.opened || this.mode === 'mapa') return;
    this.renderCurrentMode();
  }

  public setSaveUiState(state: ManualSaveUiState, autoResetMs?: number): void {
    if (this.disposed) return;
    if (this.saveUiResetTimer !== undefined) {
      window.clearTimeout(this.saveUiResetTimer);
      this.saveUiResetTimer = undefined;
    }
    this.saveUiState = state;
    if (this.opened) {
      this.syncSaveButtonDom();
    }
    if (autoResetMs && autoResetMs > 0) {
      this.saveUiResetTimer = window.setTimeout(() => {
        this.saveUiResetTimer = undefined;
        if (!this.disposed && this.saveUiState === state) {
          this.saveUiState = 'idle';
          if (this.opened) this.syncSaveButtonDom();
        }
      }, autoResetMs);
    }
  }

  public syncSaveButtonDom(): void {
    const tooltip = this.options.getSaveStatusLabel?.() ?? 'Guardar partida ahora';
    const isGuestLocked = Boolean(this.options.getIsGuestSaveLocked?.());
    const buttons = this.host.querySelectorAll<HTMLButtonElement>('[data-gmenu-action="save-progress"]');
    for (const btn of buttons) {
      btn.classList.remove('is-saving', 'is-saved', 'is-offline', 'is-error', 'is-guest-locked');
      btn.title = tooltip;
      if (isGuestLocked) {
        btn.disabled = false;
        btn.classList.add('is-guest-locked');
        btn.innerHTML = '<span aria-hidden="true">💾</span><span>Guardar</span>';
        continue;
      }
      btn.disabled = this.saveUiState === 'saving';
      if (this.saveUiState === 'saving') {
        btn.classList.add('is-saving');
        btn.innerHTML = '<span class="gmenu-save-spinner" aria-hidden="true"></span><span>Guardando...</span>';
      } else if (this.saveUiState === 'saved') {
        btn.classList.add('is-saved');
        btn.innerHTML = '<span aria-hidden="true">✓</span><span>Guardado</span>';
      } else if (this.saveUiState === 'offline') {
        btn.classList.add('is-offline');
        btn.innerHTML = '<span aria-hidden="true">⚠</span><span>En local</span>';
      } else if (this.saveUiState === 'error') {
        btn.classList.add('is-error');
        btn.innerHTML = '<span aria-hidden="true">⚠</span><span>Reintentar</span>';
      } else {
        btn.innerHTML = '<span aria-hidden="true">💾</span><span>Guardar</span>';
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.saveUiResetTimer !== undefined) {
      window.clearTimeout(this.saveUiResetTimer);
      this.saveUiResetTimer = undefined;
    }
    this.close();
  }

  private mountShell(): void {
    this.host.innerHTML = `
      <div class="gmenu-root" role="dialog" aria-modal="true" aria-label="Guía del Viajero de Kimawen">
        <div class="gmenu-topbar-slot" data-gmenu-topbar-slot></div>
        <div class="gmenu-body-slot">
          <div class="gmenu-page-slot" data-gmenu-page-slot></div>
          <div class="gmenu-map-slot hidden" data-gmenu-map-slot></div>
        </div>
      </div>
    `;

    this.topbarHostEl = this.host.querySelector<HTMLDivElement>('[data-gmenu-topbar-slot]');
    this.pageHostEl = this.host.querySelector<HTMLDivElement>('[data-gmenu-page-slot]');
    this.mapHostEl = this.host.querySelector<HTMLDivElement>('[data-gmenu-map-slot]');

    if (this.mapHostEl) {
      this.worldMap = new PlayerWorldMapModal({
        host: this.mapHostEl,
        playerId: this.options.profile.name || 'viajero-local',
        embeddedInMenu: true,
      });
    }

    this.host.addEventListener('click', this.handleClick);
    this.host.addEventListener('input', this.handleInput);
    this.host.addEventListener('change', this.handleChange);
  }

  private buildRenderContext(): GameMenuRenderContext {
    const equipment = this.options.getEquipmentState();
    const mapInfo = this.options.getActiveMapInfo();
    const camState = this.options.getCameraState();
    const discoverySummary = this.worldMap?.getDiscoverySummary() ?? {
      discoveredCount: 1,
      markersCount: 0,
    };
    const progress = computeGuideProgress({
      profile: this.options.profile,
      equipment,
      activeMapName: mapInfo.name,
      discoveredSettlements: discoverySummary.discoveredCount,
      customMarkersCount: discoverySummary.markersCount,
      visitedMapOnce: this.visitedMapOnce,
    });

    return {
      profile: this.options.profile,
      equipment,
      progress,
      pageTransition: this.pendingTransition,
      inventoryFilter: this.inventoryFilter,
      selectedQuestChapterId: this.selectedQuestChapterId,
      selectedQuestId: this.selectedQuestId,
      selectedMailId: this.selectedMailId,
      readMailIds: this.readMailIds,
      activeMapName: mapInfo.name,
      activeFilename: mapInfo.filename,
      availableMaps: mapInfo.availableMaps,
      showNameplate: this.options.getShowNameplate(),
      cameraAngleDeg: camState.angleDeg,
      cameraZoomPercent: camState.zoomPercent,
      cameraSettings: camState.settings,
      audioSettings: this.options.getAudioSettings(),
      exitLabel: this.options.exitLabel,
      saveStatusLabel: this.options.getSaveStatusLabel?.(),
      saveUiState: this.saveUiState,
      isGuestSaveLocked: Boolean(this.options.getIsGuestSaveLocked?.()),
    };
  }

  private navigateToMode(next: GameMenuMode, explicitDirection?: -1 | 1): void {
    if (next === this.mode) return;
    this.pendingTransition = resolveMenuTransition(this.mode, next, explicitDirection);
    this.mode = next;
    getAudioEngine().playSfx('sfx_libro_pagina');
    this.renderCurrentMode();
  }

  private renderCurrentMode(): void {
    if (!this.topbarHostEl || !this.pageHostEl || !this.mapHostEl) return;

    const transition = this.pendingTransition;

    if (this.mode === 'hub') {
      this.worldMap?.close();
      this.disposeHubAvatarPreview();
      this.topbarHostEl.innerHTML = '';
      this.topbarHostEl.classList.add('hidden');
      this.mapHostEl.classList.add('hidden');
      this.pageHostEl.classList.remove('hidden');
      this.pageHostEl.innerHTML = renderGameMenuHub(this.buildRenderContext());
      this.mountHubAvatarPreview();
      this.pendingTransition = 'none';
      return;
    }

    this.disposeHubAvatarPreview();

    this.topbarHostEl.classList.remove('hidden');
    this.topbarHostEl.innerHTML = renderGameMenuTopbar(
      this.mode,
      this.options.exitLabel,
      this.saveUiState,
      this.options.getSaveStatusLabel?.() ?? 'Guardar partida ahora',
      Boolean(this.options.getIsGuestSaveLocked?.())
    );

    if (this.mode === 'mapa') {
      this.visitedMapOnce = true;
      this.worldMap?.close();
      this.mapHostEl.classList.add('hidden');
      this.pageHostEl.classList.remove('hidden');
      this.pageHostEl.innerHTML = renderMapBookFrame(transition);
      this.pendingTransition = 'none';
      const bookMapHost =
        this.pageHostEl.querySelector<HTMLDivElement>('[data-gmenu-book-map-host]');
      if (bookMapHost && this.worldMap) {
        this.worldMap.setHost(bookMapHost);
        void this.worldMap.open();
      }
      return;
    }

    this.worldMap?.close();
    this.mapHostEl.classList.add('hidden');
    this.pageHostEl.classList.remove('hidden');

    const ctx = this.buildRenderContext();
    this.pendingTransition = 'none';
    switch (this.mode) {
      case 'equipo':
        this.pageHostEl.innerHTML = renderEquipmentPage(ctx);
        break;
      case 'inventario':
        this.pageHostEl.innerHTML = renderInventoryPage(ctx);
        break;
      case 'actividades':
        this.pageHostEl.innerHTML = renderActivitiesPage(ctx);
        break;
      case 'colecciones':
        this.pageHostEl.innerHTML = renderCollectionsPage(ctx);
        break;
      case 'desafios':
        this.pageHostEl.innerHTML = renderChallengesPage(ctx);
        break;
      case 'misiones':
        this.pageHostEl.innerHTML = renderQuestsPage(ctx);
        break;
      case 'correo':
        this.readMailIds.add(this.selectedMailId);
        this.pageHostEl.innerHTML = renderMailPage(ctx);
        break;
      case 'ajustes':
        this.pageHostEl.innerHTML = renderSettingsPage(ctx);
        break;
    }
  }

  private readonly handleClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    const openTarget = target.closest<HTMLElement>('[data-gmenu-open]');
    if (openTarget) {
      const next = openTarget.dataset.gmenuOpen as GameMenuSectionId | undefined;
      if (next) {
        this.navigateToMode(next);
      }
      return;
    }

    const tabBtn = target.closest<HTMLButtonElement>('[data-gmenu-tab]');
    if (tabBtn) {
      const next = tabBtn.dataset.gmenuTab as GameMenuSectionId | undefined;
      if (next && next !== this.mode) {
        this.navigateToMode(next);
      }
      return;
    }

    const filterBtn = target.closest<HTMLButtonElement>('[data-gmenu-inv-filter]');
    if (filterBtn) {
      const filter = filterBtn.dataset.gmenuInvFilter as InventoryFilter | undefined;
      if (filter) {
        this.inventoryFilter = filter;
        this.renderCurrentMode();
      }
      return;
    }

    const equipBtn = target.closest<HTMLButtonElement>('[data-gmenu-equip-idx]');
    if (equipBtn) {
      const idx = Number(equipBtn.dataset.gmenuEquipIdx);
      if (Number.isInteger(idx)) {
        const outcome = equipItemFromBag(this.options.getEquipmentState(), idx);
        this.options.onEquipmentChange(outcome.state);
        if (outcome.message) this.options.onNotify(outcome.message);
        this.renderCurrentMode();
      }
      return;
    }

    const avatarTrigger = target.closest<HTMLElement>('[data-gmenu-hub-avatar-trigger]');
    if (avatarTrigger) {
      this.triggerHubEmote();
      return;
    }

    const unequipBtn = target.closest<HTMLButtonElement>('[data-gmenu-unequip]');
    if (unequipBtn) {
      const slot = unequipBtn.dataset.gmenuUnequip as EquipmentSlotId | undefined;
      if (slot) {
        const outcome = unequipSlotToBag(this.options.getEquipmentState(), slot);
        this.options.onEquipmentChange(outcome.state);
        if (outcome.message) this.options.onNotify(outcome.message);
        this.renderCurrentMode();
      }
      return;
    }

    const chapterBtn = target.closest<HTMLButtonElement>('[data-gmenu-select-chapter]');
    if (chapterBtn) {
      const chapterId = chapterBtn.dataset.gmenuSelectChapter;
      if (chapterId) {
        this.selectedQuestChapterId = chapterId;
        const ctx = this.buildRenderContext();
        const ch = ctx.progress.questChapters.find((c) => c.id === chapterId);
        if (ch && ch.quests.length > 0) {
          const alreadyInChapter = ch.quests.some((q) => q.id === this.selectedQuestId);
          if (!alreadyInChapter) {
            this.selectedQuestId = ch.quests[0].id;
          }
        }
        this.renderCurrentMode();
      }
      return;
    }

    const questBtn = target.closest<HTMLButtonElement>('[data-gmenu-select-quest]');
    if (questBtn) {
      const questId = questBtn.dataset.gmenuSelectQuest;
      if (questId) {
        this.selectedQuestId = questId;
        const ctx = this.buildRenderContext();
        const found = ctx.progress.quests.find((q) => q.id === questId);
        if (found) {
          this.selectedQuestChapterId = found.chapterId;
        }
        this.renderCurrentMode();
      }
      return;
    }

    const mailBtn = target.closest<HTMLButtonElement>('[data-gmenu-select-mail]');
    if (mailBtn) {
      const mailId = mailBtn.dataset.gmenuSelectMail;
      if (mailId) {
        this.selectedMailId = mailId;
        this.readMailIds.add(mailId);
        this.renderCurrentMode();
      }
      return;
    }

    const actionBtn = target.closest<HTMLButtonElement>('[data-gmenu-action]');
    if (!actionBtn) return;
    const action = actionBtn.dataset.gmenuAction;
    switch (action) {
      case 'close':
        this.close();
        break;
      case 'go-hub':
        this.navigateToMode('hub');
        break;
      case 'prev-tab':
        if (this.mode !== 'hub') {
          this.navigateToMode(cycleGameMenuSection(this.mode, -1), -1);
        }
        break;
      case 'next-tab':
        if (this.mode !== 'hub') {
          this.navigateToMode(cycleGameMenuSection(this.mode, 1), 1);
        }
        break;
      case 'rot-left':
        this.options.onRotateCamera(-45);
        break;
      case 'rot-right':
        this.options.onRotateCamera(45);
        break;
      case 'zoom-in':
        this.options.onZoomCamera('in');
        break;
      case 'zoom-out':
        this.options.onZoomCamera('out');
        break;
      case 'reset-camera':
        this.options.onResetCamera();
        break;
      case 'reset-camera-speeds':
        this.options.onResetCameraSpeeds();
        this.renderCurrentMode();
        break;
      case 'reset-audio':
        this.options.onResetAudio();
        this.renderCurrentMode();
        break;
      case 'save-progress':
        this.options.onManualSave?.();
        break;
      case 'exit-title':
        this.close();
        this.options.onExitToTitle();
        break;
    }
  };

  private readonly handleInput = (event: Event): void => {
    const target = event.target as HTMLInputElement | null;
    if (!target) return;

    const audioKey = target.dataset.gmenuAudio;
    if (audioKey === 'music' || audioKey === 'ambient' || audioKey === 'sfx') {
      const pct = Number(target.value);
      const val = pct / 100;
      this.options.onUpdateAudio(
        audioKey === 'music'
          ? { musicVolume: val }
          : audioKey === 'ambient'
            ? { ambientVolume: val }
            : { sfxVolume: val }
      );
      const label = this.host.querySelector<HTMLElement>(`[data-gmenu-audio-val="${audioKey}"]`);
      if (label) label.textContent = `${Math.round(pct)}%`;
      return;
    }

    const camKey = target.dataset.gmenuCam;
    if (camKey === 'rotation' || camKey === 'pan' || camKey === 'zoom') {
      const num = Number(target.value);
      if (camKey === 'rotation') this.options.onUpdateCameraSettings({ rotationSpeed: num });
      if (camKey === 'pan') this.options.onUpdateCameraSettings({ panSpeed: num });
      if (camKey === 'zoom') this.options.onUpdateCameraSettings({ zoomSpeed: num });
      const label = this.host.querySelector<HTMLElement>(`[data-gmenu-cam-val="${camKey}"]`);
      if (label) label.textContent = `${num.toFixed(1)}×`;
    }
  };

  private readonly handleChange = (event: Event): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (target instanceof HTMLSelectElement && target.hasAttribute('data-gmenu-map-select')) {
      this.close();
      this.options.onSwitchMap(target.value);
      return;
    }

    if (target instanceof HTMLInputElement && target.dataset.gmenuAudio === 'sfx') {
      getAudioEngine().playSfx('sfx_ui_click');
      return;
    }

    if (target instanceof HTMLInputElement && target.hasAttribute('data-gmenu-toggle-nameplate')) {
      this.options.onToggleNameplate(target.checked);
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.opened) return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
    ) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const key = event.key.toLowerCase();
    if (this.mode !== 'hub' && key === 'q') {
      event.preventDefault();
      this.navigateToMode(cycleGameMenuSection(this.mode, -1), -1);
    } else if (this.mode !== 'hub' && key === 'e') {
      event.preventDefault();
      this.navigateToMode(cycleGameMenuSection(this.mode, 1), 1);
    }
  };

  private mountHubAvatarPreview(): void {
    const canvas = this.pageHostEl?.querySelector<HTMLCanvasElement>('[data-gmenu-hub-avatar]');
    if (!canvas) return;
    const preview = new CharacterSpritePreview(canvas);
    preview.setDirection('front');
    preview.setMode('idle');
    preview.setSpriteSheet(this.options.profile.spriteSheetUrl, this.options.profile.faceRig);
    this.hubSpritePreview = preview;

    this.hubEmoteTimer = window.setInterval(() => {
      if (!this.opened || this.mode !== 'hub') return;
      this.triggerHubEmote();
    }, 5800);
  }

  private triggerHubEmote(): void {
    if (!this.hubSpritePreview) return;
    if (this.hubEmoteReturnTimer !== undefined) {
      window.clearTimeout(this.hubEmoteReturnTimer);
      this.hubEmoteReturnTimer = undefined;
    }
    this.hubEmoteToggle = !this.hubEmoteToggle;
    this.hubSpritePreview.setMode(this.hubEmoteToggle ? 'whistle' : 'play');
    this.hubEmoteReturnTimer = window.setTimeout(() => {
      this.hubEmoteReturnTimer = undefined;
      this.hubSpritePreview?.setMode('idle');
    }, 2200);
  }

  private disposeHubAvatarPreview(): void {
    if (this.hubEmoteTimer !== undefined) {
      window.clearInterval(this.hubEmoteTimer);
      this.hubEmoteTimer = undefined;
    }
    if (this.hubEmoteReturnTimer !== undefined) {
      window.clearTimeout(this.hubEmoteReturnTimer);
      this.hubEmoteReturnTimer = undefined;
    }
    this.hubSpritePreview?.dispose();
    this.hubSpritePreview = null;
  }
}
