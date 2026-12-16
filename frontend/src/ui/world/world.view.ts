import {
  createPlayerCharacterProfile,
  createStarterEquipmentState,
  getDefaultPlayableCharacter,
  type PlayerCharacterProfile,
  type PlayerEquipmentState,
} from '../../core/characters';
import { createStarterValleyMap } from '../../core/map-editor';
import { AudioSettingsStore } from '../../core/services/audio-settings';
import { CameraSettingsStore } from '../../core/services/camera-settings';
import { WorldUiSettingsStore } from '../../core/services/world-ui-settings';
import {
  loadWorldMap,
  type ActiveIdleEmoteKind,
  type ObjectInteractionMenu,
  type PublishedMapEntry,
  type WorldMapLoadResult,
} from '../../core/world';
import { TouchJoystickController } from '../../platform/touch-joystick';
import { WorldViewport, type WorldObjectInteractEvent } from '../../scenes/world';
import { GameMenuView } from './game-menu.view';
import { PlayerProfileDrawer } from './player-profile-drawer';

export interface WorldViewOptions {
  root: HTMLElement;
  initialLoad: WorldMapLoadResult;
  characterProfile?: PlayerCharacterProfile | null;
  exitLabel?: string;
  onExitToTitle: () => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Vista jugable principal de Kimawen:
 * monta el visor HD-2D `WorldViewport`, un HUD limpio (`🗺` y `📖` junto al botón global `⛶`),
 * el joystick táctil en móvil/tablet, el panel rápido contextual de personaje y el
 * **Menú General In-Game («Guía del Viajero», `T-037`)** estilo libro antiguo Pixel Art
 * que unifica Mapa (`M`), Equipo (`P`), Inventario (`I`), Actividades, Colecciones,
 * Desafíos, Misiones (`J`), Correo y Ajustes (`Esc`).
 */
export class WorldView {
  private readonly root: HTMLElement;
  private readonly onExitToTitle: () => void;
  private readonly exitLabel: string;
  private readonly characterProfile: PlayerCharacterProfile;
  private readonly viewport: WorldViewport;
  private readonly joystickController: TouchJoystickController;
  private readonly cameraSettingsStore: CameraSettingsStore;
  private readonly audioSettingsStore: AudioSettingsStore;
  private readonly worldUiSettingsStore: WorldUiSettingsStore;
  private readonly profileDrawer: PlayerProfileDrawer;
  private readonly gameMenu: GameMenuView;

  private readonly mapNameEl: HTMLElement;
  private readonly mapSubEl: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly contextMenuEl: HTMLElement;

  private equipmentState: PlayerEquipmentState = createStarterEquipmentState();
  private availableMaps: PublishedMapEntry[];
  private activeFilename: string;
  private activeMapName: string;
  private cameraAngleDeg = 45;
  private cameraZoomPercent = 125;
  private activeInteractionMenu: ObjectInteractionMenu | null = null;
  private toastTimeout: number | undefined;
  private isSwitchingMap = false;
  private disposed = false;

  constructor(options: WorldViewOptions) {
    this.root = options.root;
    this.onExitToTitle = options.onExitToTitle;
    this.exitLabel = options.exitLabel ?? 'Volver a la pantalla inicial';
    this.characterProfile =
      options.characterProfile ??
      createPlayerCharacterProfile({
        name: 'Viajero',
        gender: 'no-binario',
        speciesId: getDefaultPlayableCharacter().id,
      });
    this.availableMaps = options.initialLoad.availableMaps;
    this.activeFilename = options.initialLoad.filename ?? '__starter__';
    this.activeMapName = options.initialLoad.map.name;
    this.cameraSettingsStore = new CameraSettingsStore();
    this.audioSettingsStore = new AudioSettingsStore();
    this.worldUiSettingsStore = new WorldUiSettingsStore();

    this.root.innerHTML = this.renderShell(options.initialLoad);

    const stageEl = this.requireElement<HTMLElement>('[data-world-stage]');
    const touchPadEl = this.requireElement<HTMLElement>('[data-world-touch-pad]');
    const floatingJoystickEl = this.requireElement<HTMLElement>('[data-world-floating-joystick]');
    const floatingKnobEl = this.requireElement<HTMLElement>('[data-world-floating-knob]');
    const dockedJoystickEl = this.requireElement<HTMLElement>('[data-world-docked-joystick]');
    const dockedKnobEl = this.requireElement<HTMLElement>('[data-world-docked-knob]');

    this.mapNameEl = this.requireElement<HTMLElement>('[data-world-map-name]');
    this.mapSubEl = this.requireElement<HTMLElement>('[data-world-map-sub]');
    this.toastEl = this.requireElement<HTMLElement>('[data-world-toast]');
    this.contextMenuEl = this.requireElement<HTMLElement>('[data-world-context-menu]');

    const profileHostEl = this.requireElement<HTMLElement>('[data-world-profile-host]');
    this.profileDrawer = new PlayerProfileDrawer({
      host: profileHostEl,
      profile: this.characterProfile,
      initialEquipmentState: this.equipmentState,
      onEquipmentChange: (next) => {
        this.equipmentState = next;
        this.gameMenu.refreshIfOpen();
      },
      onNotify: (msg) => this.showToast(msg),
    });

    const gameMenuHostEl = this.requireElement<HTMLElement>('[data-world-game-menu-host]');
    this.gameMenu = new GameMenuView({
      host: gameMenuHostEl,
      profile: this.characterProfile,
      getEquipmentState: () => this.equipmentState,
      onEquipmentChange: (next) => {
        this.equipmentState = next;
        this.profileDrawer.setEquipmentState(next);
      },
      getActiveMapInfo: () => ({
        name: this.activeMapName,
        filename: this.activeFilename,
        availableMaps: this.availableMaps,
      }),
      getShowNameplate: () => this.worldUiSettingsStore.getSettings().showPlayerNameplate,
      onToggleNameplate: (show) => {
        this.worldUiSettingsStore.setShowPlayerNameplate(show);
        this.viewport.setNameplateVisible(show);
      },
      getCameraState: () => ({
        angleDeg: this.cameraAngleDeg,
        zoomPercent: this.cameraZoomPercent,
        settings: this.cameraSettingsStore.getSettings(),
      }),
      onRotateCamera: (deltaDeg) => this.viewport.rotateCameraByStep(deltaDeg),
      onZoomCamera: (dir) => {
        if (dir === 'in') this.viewport.zoomIn();
        else this.viewport.zoomOut();
      },
      onUpdateCameraSettings: (patch) => {
        const updated = this.cameraSettingsStore.update(patch);
        this.viewport.setCameraSettings(updated);
      },
      onResetCamera: () => {
        this.viewport.resetCamera();
        this.showToast('Cámara restablecida (45° · 125%)');
      },
      onResetCameraSpeeds: () => {
        const defaults = this.cameraSettingsStore.resetDefaults();
        this.viewport.setCameraSettings(defaults);
        this.showToast('Velocidades de cámara y zoom restauradas');
      },
      getAudioSettings: () => this.audioSettingsStore.getSettings(),
      onUpdateAudio: (patch) => {
        if (patch.musicVolume !== undefined) {
          this.audioSettingsStore.setMusicVolume(patch.musicVolume);
        }
        if (patch.sfxVolume !== undefined) {
          this.audioSettingsStore.setSfxVolume(patch.sfxVolume);
        }
      },
      onResetAudio: () => {
        this.audioSettingsStore.resetDefaults();
        this.showToast('Audio restaurado a los valores iniciales');
      },
      onSwitchMap: (filename) => {
        void this.handleMapSwitch(filename);
      },
      exitLabel: this.exitLabel,
      onExitToTitle: this.onExitToTitle,
      onNotify: (msg) => this.showToast(msg),
      onVisibilityChange: (open) => {
        if (open) {
          this.hideInteractionMenu();
          this.profileDrawer.close();
          this.joystickController.reset();
          this.viewport.setPaused(true);
        } else {
          this.viewport.setPaused(false);
        }
      },
    });

    this.viewport = new WorldViewport({
      container: stageEl,
      map: options.initialLoad.map,
      characterSpriteSheetUrl: this.characterProfile.spriteSheetUrl,
      characterFaceRig: this.characterProfile.faceRig,
      playerName: this.characterProfile.name,
      showNameplate: this.worldUiSettingsStore.getSettings().showPlayerNameplate,
      cameraSettings: this.cameraSettingsStore.getSettings(),
      onCameraChange: (snapshot) => {
        this.cameraAngleDeg = snapshot.angleDeg;
        this.cameraZoomPercent = snapshot.zoomPercent;
        this.gameMenu.syncCameraReadout(snapshot.angleDeg, snapshot.zoomPercent);
      },
      onPauseToggle: () => {
        if (this.gameMenu.handleEscape()) {
          return;
        }
        if (!this.contextMenuEl.classList.contains('hidden')) {
          this.hideInteractionMenu();
          return;
        }
        if (this.profileDrawer.isOpen()) {
          this.profileDrawer.close();
          return;
        }
        this.gameMenu.open('hub');
      },
      onPlayerInteract: (event) => this.showPlayerContextMenu(event),
      onObjectInteract: (event) => this.showInteractionMenu(event),
      onDismissInteraction: () => this.hideInteractionMenu(),
      onNavigationBlocked: (message) => this.showToast(message, 'warning'),
    });

    this.joystickController = new TouchJoystickController(
      {
        canvasSurface: this.viewport.getCanvasElement(),
        portraitPadSurface: touchPadEl,
        floatingJoystickEl,
        floatingKnobEl,
        dockedJoystickEl,
        dockedKnobEl,
      },
      (vector) => this.viewport.setJoystickVector(vector),
      () => !this.disposed && !this.viewport.isPaused()
    );

    this.bindHudEvents();
    window.addEventListener('keydown', this.handleGlobalKeyDown);

    if (options.initialLoad.warning) {
      this.showToast(options.initialLoad.warning);
    } else {
      this.showToast(
        `✦ ${this.characterProfile.name} (${this.characterProfile.latinSpeciesName}) llega al valle`
      );
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.toastTimeout !== undefined) {
      window.clearTimeout(this.toastTimeout);
    }
    window.removeEventListener('keydown', this.handleGlobalKeyDown);
    this.joystickController.destroy();
    this.gameMenu.dispose();
    this.profileDrawer.dispose();
    this.viewport.dispose();
    this.root.innerHTML = '';
  }

  private renderShell(loadResult: WorldMapLoadResult): string {
    const map = loadResult.map;
    const subtitle = `${map.width}×${map.height} tiles · Valle al Atardecer`;
    const profile = this.characterProfile;

    return `
      <div class="world-stage" data-world-stage>
        <header class="world-hud-top">
          <div class="world-hud-left">
            <button
              type="button"
              class="world-traveler-pill"
              data-world-action="open-guide-equipment"
              title="Abrir Guía del Viajero · Equipo y Perfil de ${escapeHtml(profile.name)} (P)"
            >
              <img
                class="world-traveler-portrait"
                src="${escapeHtml(profile.portraitUrl)}"
                alt="${escapeHtml(profile.latinSpeciesName)}"
                width="36"
                height="36"
                draggable="false"
              />
              <div class="world-traveler-meta">
                <span class="world-traveler-name">${escapeHtml(profile.name)}</span>
                <span class="world-traveler-species">${escapeHtml(profile.latinSpeciesName)}</span>
              </div>
            </button>
            <div class="world-location-pill">
              <span class="world-location-icon" aria-hidden="true">✦</span>
              <div class="world-location-meta">
                <span class="world-location-name" data-world-map-name>${escapeHtml(map.name)}</span>
                <span class="world-location-sub" data-world-map-sub>${escapeHtml(subtitle)}</span>
              </div>
            </div>
          </div>

          <div class="world-hud-actions">
            <button
              type="button"
              class="world-hud-btn world-hud-btn-icon"
              data-world-action="world-map"
              title="Mapa del Mundo (M)"
              aria-label="Abrir Mapa del Mundo"
            >
              <span aria-hidden="true">🗺</span>
            </button>
            <button
              type="button"
              class="world-hud-btn world-hud-btn-icon"
              data-world-action="guide-hub"
              title="Guía del Viajero · Menú General (Esc)"
              aria-label="Abrir Guía del Viajero"
            >
              <span aria-hidden="true">📖</span>
            </button>
          </div>
        </header>

        <div class="world-toast" data-world-toast role="status" aria-live="polite"></div>

        <div
          class="world-context-menu hidden"
          data-world-context-menu
          role="menu"
          aria-label="Acciones"
        ></div>

        <div class="world-profile-host hidden" data-world-profile-host></div>

        <div class="hidden" data-world-game-menu-host></div>

        <div class="world-controls-hint" aria-hidden="true">
          Clic izq. caminar / interactuar · <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> mover · <kbd>Shift</kbd> correr · <kbd>Space</kbd> saltar · <kbd>Q</kbd>/<kbd>E</kbd> girar · <kbd>M</kbd> mapa · <kbd>Esc</kbd> guía
        </div>

        <div class="world-floating-joystick hidden" data-world-floating-joystick aria-hidden="true">
          <div class="world-joystick-knob" data-world-floating-knob></div>
        </div>

        <div class="world-touch-pad" data-world-touch-pad aria-label="Joystick táctil de movimiento">
          <div class="world-docked-joystick" data-world-docked-joystick>
            <div class="world-joystick-knob" data-world-docked-knob></div>
          </div>
        </div>
      </div>
    `;
  }

  private bindHudEvents(): void {
    this.root.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;

      const playerActionBtn = target?.closest<HTMLButtonElement>('[data-player-action-id]');
      if (playerActionBtn) {
        const playerAction = playerActionBtn.dataset.playerActionId;
        if (playerAction) {
          this.handlePlayerActionClick(playerAction);
        }
        return;
      }

      const interactionBtn = target?.closest<HTMLButtonElement>('[data-object-action-id]');
      if (interactionBtn) {
        const actionId = interactionBtn.dataset.objectActionId;
        if (actionId) {
          this.handleObjectActionClick(actionId);
        }
        return;
      }

      const btn = target?.closest<HTMLButtonElement>('[data-world-action]');
      if (!btn) return;

      const action = btn.dataset.worldAction;
      switch (action) {
        case 'world-map':
          this.gameMenu.toggleSection('mapa');
          break;
        case 'guide-hub':
          this.gameMenu.toggleHub();
          break;
        case 'open-guide-equipment':
          this.hideInteractionMenu();
          this.gameMenu.open('equipo');
          break;
      }
    });
  }

  private async handleMapSwitch(selectedValue: string): Promise<void> {
    if (this.isSwitchingMap || this.disposed) return;
    this.isSwitchingMap = true;

    try {
      if (selectedValue === '__starter__') {
        const starterMap = createStarterValleyMap();
        this.activeFilename = '__starter__';
        this.viewport.setMap(starterMap);
        this.updateMapHeader(starterMap.name, starterMap.width, starterMap.height);
        this.showToast(`Cargado: ${starterMap.name}`);
        return;
      }

      const result = await loadWorldMap({ filename: selectedValue });
      if (this.disposed) return;

      this.availableMaps = result.availableMaps;
      this.activeFilename = result.filename ?? '__starter__';
      this.viewport.setMap(result.map);
      this.updateMapHeader(result.map.name, result.map.width, result.map.height);
      this.showToast(result.warning ?? `Cargado: ${result.map.name}`);
    } finally {
      this.isSwitchingMap = false;
    }
  }

  private updateMapHeader(name: string, width: number, height: number): void {
    this.activeMapName = name;
    this.mapNameEl.textContent = name;
    this.mapSubEl.textContent = `${width}×${height} tiles · Valle al Atardecer`;
  }

  private showPlayerContextMenu(event: { clientX: number; clientY: number }): void {
    this.activeInteractionMenu = null;
    const title = this.characterProfile.name;

    const playerActions: ReadonlyArray<{
      id: string;
      icon: string;
      label: string;
      primary?: boolean;
    }> = [
      { id: 'open-profile', icon: '✦', label: 'Mi Perfil (rápido)', primary: true },
      { id: 'open-bag', icon: '🎒', label: 'Abrir Bolsa' },
      { id: 'open-activities', icon: '📊', label: 'Actividades y Bonus' },
      { id: 'open-guide', icon: '📖', label: 'Abrir Guía del Viajero' },
      { id: 'emote-whistle', icon: '♪', label: 'Silbar melodía' },
      { id: 'emote-play', icon: '✿', label: 'Jugar / Distraerse' },
      { id: 'emote-sleep', icon: '💤', label: 'Dormitar' },
    ];

    const actionsHtml = playerActions
      .map(
        (action) => `
          <button
            type="button"
            class="world-context-item${action.primary ? ' is-primary' : ''}"
            data-player-action-id="${action.id}"
            role="menuitem"
          >
            <span class="world-context-item-icon" aria-hidden="true">${action.icon}</span>
            <span>${escapeHtml(action.label)}</span>
          </button>
        `
      )
      .join('');

    this.contextMenuEl.innerHTML = `
      <div class="world-context-header">
        <span aria-hidden="true">🐾</span>
        <span class="world-context-title">${escapeHtml(title)}</span>
      </div>
      <div class="world-context-list">${actionsHtml}</div>
    `;

    this.positionAndShowContextMenu(event.clientX, event.clientY);
  }

  private handlePlayerActionClick(actionId: string): void {
    this.hideInteractionMenu();
    switch (actionId) {
      case 'open-profile':
        this.profileDrawer.open({ tab: 'equipment' });
        break;
      case 'open-bag':
        this.profileDrawer.open({ tab: 'equipment', openBag: true });
        break;
      case 'open-activities':
        this.profileDrawer.open({ tab: 'activities', openBag: false });
        break;
      case 'open-guide':
        this.gameMenu.open('hub');
        break;
      case 'emote-whistle':
      case 'emote-play':
      case 'emote-sleep': {
        const emote = actionId.replace('emote-', '') as ActiveIdleEmoteKind;
        this.viewport.playIdleEmote(emote);
        break;
      }
    }
  }

  private positionAndShowContextMenu(clientX: number, clientY: number): void {
    this.contextMenuEl.classList.remove('hidden');

    const stageRect = this.root.getBoundingClientRect();
    const menuWidth = this.contextMenuEl.offsetWidth || 210;
    const menuHeight = this.contextMenuEl.offsetHeight || 150;
    const margin = 12;

    let left = clientX - stageRect.left + 12;
    let top = clientY - stageRect.top - 12;

    if (left + menuWidth + margin > stageRect.width) {
      left = Math.max(margin, clientX - stageRect.left - menuWidth - 12);
    }
    if (top + menuHeight + margin > stageRect.height) {
      top = Math.max(margin, stageRect.height - menuHeight - margin);
    }
    top = Math.max(margin, top);

    this.contextMenuEl.style.left = `${Math.round(left)}px`;
    this.contextMenuEl.style.top = `${Math.round(top)}px`;
  }

  private showInteractionMenu(event: WorldObjectInteractEvent): void {
    this.activeInteractionMenu = event.menu;
    const actionsHtml = event.menu.actions
      .map(
        (action) => `
          <button
            type="button"
            class="world-context-item${action.kind === 'walk-here' ? ' is-primary' : ''}"
            data-object-action-id="${escapeHtml(action.id)}"
            role="menuitem"
          >
            <span class="world-context-item-icon" aria-hidden="true">${escapeHtml(action.icon)}</span>
            <span>${escapeHtml(action.label)}</span>
          </button>
        `
      )
      .join('');

    this.contextMenuEl.innerHTML = `
      <div class="world-context-header">
        <span aria-hidden="true">${escapeHtml(event.menu.icon)}</span>
        <span class="world-context-title">${escapeHtml(event.menu.title)}</span>
      </div>
      <div class="world-context-list">${actionsHtml}</div>
    `;

    this.positionAndShowContextMenu(event.clientX, event.clientY);
  }

  private hideInteractionMenu(): void {
    if (!this.activeInteractionMenu && this.contextMenuEl.classList.contains('hidden')) return;
    this.activeInteractionMenu = null;
    this.contextMenuEl.classList.add('hidden');
    this.contextMenuEl.innerHTML = '';
  }

  private handleObjectActionClick(actionId: string): void {
    const menu = this.activeInteractionMenu;
    if (!menu) return;
    const action = menu.actions.find((a) => a.id === actionId);
    this.hideInteractionMenu();
    if (!action) return;

    if (action.kind === 'walk-here') {
      this.viewport.walkToObject(menu.object);
      return;
    }

    this.showToast(action.placeholderMessage ?? `${action.label} · Próximamente`);
  }

  private readonly handleGlobalKeyDown = (event: KeyboardEvent): void => {
    if (this.disposed) return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
    ) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const key = event.key.toLowerCase();
    if (key === 'm') {
      event.preventDefault();
      this.gameMenu.toggleSection('mapa');
    } else if (key === 'p') {
      event.preventDefault();
      this.gameMenu.toggleSection('equipo');
    } else if (key === 'i') {
      event.preventDefault();
      this.gameMenu.toggleSection('inventario');
    } else if (key === 'j') {
      event.preventDefault();
      this.gameMenu.toggleSection('misiones');
    }
  };

  private showToast(message: string, tone: 'info' | 'warning' = 'info'): void {
    this.toastEl.textContent = tone === 'warning' ? `⚠ ${message}` : message;
    this.toastEl.classList.toggle('is-warning', tone === 'warning');
    this.toastEl.classList.add('is-visible');
    if (this.toastTimeout !== undefined) {
      window.clearTimeout(this.toastTimeout);
    }
    this.toastTimeout = window.setTimeout(() => {
      this.toastEl.classList.remove('is-visible');
    }, tone === 'warning' ? 3800 : 3200);
  }

  private requireElement<T extends Element>(selector: string): T {
    const el = this.root.querySelector<T>(selector);
    if (!el) {
      throw new Error(`No se encontró el elemento del HUD jugable: ${selector}`);
    }
    return el;
  }
}
