import {
  createPlayerCharacterProfile,
  createStarterEquipmentState,
  getDefaultPlayableCharacter,
  type PlayerCharacterProfile,
  type PlayerEquipmentState,
} from '../../core/characters';
import { createStarterValleyMap } from '../../core/map-editor';
import {
  CONNECTION_HEALTH_PING_INTERVAL_MS,
  computeConnectionHealthSnapshot,
  createEmptySavePayload,
  restoreEquipmentFromSaveInventory,
  serializeEquipmentToSaveInventory,
  type ConnectionHealthSnapshot,
  type KimawenSavePayloadV1,
  type SaveEnvelope,
} from '../../core/save';
import { AudioSettingsStore } from '../../core/services/audio-settings';
import { CameraSettingsStore } from '../../core/services/camera-settings';
import { PLAYER_WORLD_DISCOVERY_STORAGE_KEY } from '../../core/services/title-menu-state';
import { WorldUiSettingsStore } from '../../core/services/world-ui-settings';
import {
  loadWorldMap,
  resolveBookToggleKey,
  type ActiveIdleEmoteKind,
  type ObjectInteractionMenu,
  type PublishedMapEntry,
  type WorldMapLoadResult,
} from '../../core/world';
import { TouchJoystickController } from '../../platform/touch-joystick';
import { WorldViewport, type WorldObjectInteractEvent } from '../../scenes/world';
import { AuthRequiredToSaveModal } from './auth-required-save-modal';
import { ConnectionHealthModal } from './connection-health-modal';
import { GameMenuView } from './game-menu.view';
import { PlayerProfileDrawer } from './player-profile-drawer';

const HYBRID_AUTOSAVE_INTERVAL_MS = 180_000; // 3 minutos (solo si hubo cambios)

export interface WorldSaveFeedback {
  readonly status: 'saved' | 'offline' | 'error';
  readonly message: string;
}

export interface WorldViewOptions {
  root: HTMLElement;
  initialLoad: WorldMapLoadResult;
  characterProfile?: PlayerCharacterProfile | null;
  initialSave?: SaveEnvelope | null;
  saveStatusLabel?: () => string;
  getConnectionHealth?: () => ConnectionHealthSnapshot;
  onProbeConnection?: () => Promise<boolean>;
  onSaveLocalBackup?: (payload: KimawenSavePayloadV1) => void;
  onRequestAuthToSave?: (payload: KimawenSavePayloadV1) => void;
  onSaveProgress?: (
    payload: KimawenSavePayloadV1,
    options: { manual: boolean; keepalive?: boolean }
  ) => Promise<WorldSaveFeedback | null> | WorldSaveFeedback | null | void;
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
  private readonly onSaveProgress?: WorldViewOptions['onSaveProgress'];
  private readonly onSaveLocalBackup?: WorldViewOptions['onSaveLocalBackup'];
  private readonly onRequestAuthToSave?: WorldViewOptions['onRequestAuthToSave'];
  private readonly getConnectionHealth?: () => ConnectionHealthSnapshot;
  private readonly onProbeConnection?: () => Promise<boolean>;
  private readonly getSaveStatusLabel?: () => string;
  private readonly exitLabel: string;
  private readonly characterProfile: PlayerCharacterProfile;
  private baseSavePayload: KimawenSavePayloadV1;
  private readonly viewport: WorldViewport;
  private readonly joystickController: TouchJoystickController;
  private readonly cameraSettingsStore: CameraSettingsStore;
  private readonly audioSettingsStore: AudioSettingsStore;
  private readonly worldUiSettingsStore: WorldUiSettingsStore;
  private readonly profileDrawer: PlayerProfileDrawer;
  private readonly gameMenu: GameMenuView;
  private readonly connectionHealthModal = new ConnectionHealthModal();
  private readonly authRequiredModal = new AuthRequiredToSaveModal();

  private readonly mapNameEl: HTMLElement;
  private readonly connectionOrbEl: HTMLButtonElement;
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
  private autoSaveIntervalId: number | undefined;
  private connectionPingIntervalId: number | undefined;
  private isProbingConnection = false;
  private lastSavedFingerprint = '';
  private isSwitchingMap = false;
  private isSaving = false;
  private isExiting = false;
  private exitingOverlayEl: HTMLDivElement | null = null;
  private disposed = false;

  constructor(options: WorldViewOptions) {
    this.root = options.root;
    this.onExitToTitle = options.onExitToTitle;
    this.onSaveProgress = options.onSaveProgress;
    this.onSaveLocalBackup = options.onSaveLocalBackup;
    this.onRequestAuthToSave = options.onRequestAuthToSave;
    this.getConnectionHealth = options.getConnectionHealth;
    this.onProbeConnection = options.onProbeConnection;
    this.getSaveStatusLabel = options.saveStatusLabel;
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
    this.baseSavePayload =
      options.initialSave?.payload ??
      createEmptySavePayload(this.characterProfile, { mapId: this.activeFilename });
    this.equipmentState = options.initialSave
      ? restoreEquipmentFromSaveInventory(options.initialSave.payload.inventory)
      : createStarterEquipmentState();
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
    this.connectionOrbEl = this.requireElement<HTMLButtonElement>('[data-world-connection-orb]');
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
        void this.triggerEventAutoSave();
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
        void this.triggerEventAutoSave();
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
      getSaveStatusLabel: this.getSaveStatusLabel,
      getIsGuestSaveLocked: () => this.resolveConnectionHealth().isSaveLockedGuest,
      onManualSave: () => {
        if (this.resolveConnectionHealth().isSaveLockedGuest) {
          this.promptAuthToSave();
          return;
        }
        void this.triggerSave(true);
      },
      onExitToTitle: () => {
        void this.handleExitWithAutoSave();
      },
      onNotify: (msg) => this.showToast(msg),
      onVisibilityChange: (open) => {
        if (open) {
          this.hideInteractionMenu();
          this.profileDrawer.close();
          this.connectionHealthModal.close();
          this.joystickController.reset();
          this.viewport.setPaused(true);
          void this.triggerEventAutoSave();
        } else {
          this.viewport.setPaused(false);
        }
      },
    });

    const savedLoc = options.initialSave?.payload.location;
    const shouldRestorePos =
      Boolean(savedLoc) &&
      savedLoc!.mapId === this.activeFilename &&
      typeof savedLoc!.x === 'number' &&
      typeof savedLoc!.z === 'number';

    this.viewport = new WorldViewport({
      container: stageEl,
      map: options.initialLoad.map,
      characterSpriteSheetUrl: this.characterProfile.spriteSheetUrl,
      characterFaceRig: this.characterProfile.faceRig,
      playerName: this.characterProfile.name,
      showNameplate: this.worldUiSettingsStore.getSettings().showPlayerNameplate,
      initialPlayerPosition: shouldRestorePos
        ? {
            x: savedLoc!.x as number,
            z: savedLoc!.z as number,
            facingRad: savedLoc!.facingRad,
          }
        : null,
      cameraSettings: this.cameraSettingsStore.getSettings(),
      onCameraChange: (snapshot) => {
        this.cameraAngleDeg = snapshot.angleDeg;
        this.cameraZoomPercent = snapshot.zoomPercent;
        this.gameMenu.syncCameraReadout(snapshot.angleDeg, snapshot.zoomPercent);
      },
      onPauseToggle: () => {
        this.handleBookOrOverlayToggle('escape');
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
    this.syncConnectionOrbUi();
    this.lastSavedFingerprint = JSON.stringify(this.buildCurrentSavePayload());
    window.addEventListener('keydown', this.handleGlobalKeyDown);
    window.addEventListener('online', this.handleNetworkStatusChange);
    window.addEventListener('offline', this.handleNetworkStatusChange);
    document.addEventListener('visibilitychange', this.handleDocumentVisibilityChange);
    window.addEventListener('pagehide', this.handlePageHide);

    this.autoSaveIntervalId = window.setInterval(() => {
      void this.runPeriodicHybridAutoSave();
    }, HYBRID_AUTOSAVE_INTERVAL_MS);

    this.connectionPingIntervalId = window.setInterval(() => {
      void this.runConnectionHeartbeat();
    }, CONNECTION_HEALTH_PING_INTERVAL_MS);
    void this.runConnectionHeartbeat();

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
    this.authRequiredModal.close();
    this.connectionHealthModal.close();
    this.exitingOverlayEl?.remove();
    this.exitingOverlayEl = null;
    if (this.toastTimeout !== undefined) {
      window.clearTimeout(this.toastTimeout);
    }
    if (this.autoSaveIntervalId !== undefined) {
      window.clearInterval(this.autoSaveIntervalId);
      this.autoSaveIntervalId = undefined;
    }
    if (this.connectionPingIntervalId !== undefined) {
      window.clearInterval(this.connectionPingIntervalId);
      this.connectionPingIntervalId = undefined;
    }
    window.removeEventListener('keydown', this.handleGlobalKeyDown);
    window.removeEventListener('online', this.handleNetworkStatusChange);
    window.removeEventListener('offline', this.handleNetworkStatusChange);
    document.removeEventListener('visibilitychange', this.handleDocumentVisibilityChange);
    window.removeEventListener('pagehide', this.handlePageHide);
    this.joystickController.destroy();
    this.gameMenu.dispose();
    this.profileDrawer.dispose();
    this.viewport.dispose();
    this.root.innerHTML = '';
  }

  public syncConnectionHealth(): void {
    if (this.disposed) return;
    this.syncConnectionOrbUi();
    this.connectionHealthModal.refresh();
    this.gameMenu.syncSaveButtonDom();
  }

  public showExternalToast(message: string, tone: 'info' | 'warning' = 'info'): void {
    if (this.disposed) return;
    this.showToast(message, tone);
  }

  private renderShell(loadResult: WorldMapLoadResult): string {
    const map = loadResult.map;
    const profile = this.characterProfile;
    const health = this.resolveConnectionHealth();

    return `
      <div class="world-stage" data-world-stage>
        <header class="world-hud-top">
          <div class="world-hud-left">
            <div class="world-traveler-pill">
              <button
                type="button"
                class="world-traveler-book-btn"
                data-world-action="guide-hub"
                title="Abrir portada de la Guía del Viajero (Tab / Esc)"
                aria-label="Abrir portada de la Guía del Viajero"
              >
                <span aria-hidden="true">📖</span>
              </button>
              <div class="world-traveler-meta">
                <div class="world-traveler-name-row">
                  <button
                    type="button"
                    class="world-traveler-name-btn"
                    data-world-action="open-guide-equipment"
                    title="Abrir Perfil y Equipo de ${escapeHtml(profile.name)} (P)"
                  >${escapeHtml(profile.name)}</button>
                  <button
                    type="button"
                    class="world-connection-orb is-${health.tone}"
                    data-world-connection-orb
                    data-world-action="open-connection-health"
                    title="${escapeHtml(health.hoverTooltip)}"
                    aria-label="${escapeHtml(health.statusTitle)}"
                  ></button>
                </div>
                <span class="world-traveler-map" data-world-map-name>${escapeHtml(map.name)}</span>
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
          Clic izq. caminar / interactuar · <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> mover · <kbd>Shift</kbd> correr · <kbd>Space</kbd> saltar · <kbd>Q</kbd>/<kbd>E</kbd> girar · <kbd>M</kbd> mapa · <kbd>Tab</kbd>/<kbd>Esc</kbd> guía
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
        case 'open-connection-health':
          this.openConnectionHealthModal();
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
        this.updateMapHeader(starterMap.name);
        this.showToast(`Cargado: ${starterMap.name}`);
        void this.triggerEventAutoSave();
        return;
      }

      const result = await loadWorldMap({ filename: selectedValue });
      if (this.disposed) return;

      this.availableMaps = result.availableMaps;
      this.activeFilename = result.filename ?? '__starter__';
      this.viewport.setMap(result.map);
      this.updateMapHeader(result.map.name);
      this.showToast(result.warning ?? `Cargado: ${result.map.name}`);
      void this.triggerEventAutoSave();
    } finally {
      this.isSwitchingMap = false;
    }
  }

  public buildCurrentSavePayload(): KimawenSavePayloadV1 {
    const loc = this.viewport.getPlayerLocationSnapshot();
    let worldProgress = this.baseSavePayload.world;
    try {
      const rawDiscovery = window.localStorage.getItem(PLAYER_WORLD_DISCOVERY_STORAGE_KEY);
      if (rawDiscovery) {
        const parsed = JSON.parse(rawDiscovery) as KimawenSavePayloadV1['world'];
        if (parsed && typeof parsed === 'object') {
          worldProgress = {
            currentSettlementId: parsed.currentSettlementId ?? null,
            unlockedRegionIds: Array.isArray(parsed.unlockedRegionIds)
              ? parsed.unlockedRegionIds
              : [],
            discoveredSettlementIds: Array.isArray(parsed.discoveredSettlementIds)
              ? parsed.discoveredSettlementIds
              : [],
            mentionedSettlementIds: Array.isArray(parsed.mentionedSettlementIds)
              ? parsed.mentionedSettlementIds
              : [],
            customMarkers: Array.isArray(parsed.customMarkers) ? parsed.customMarkers : [],
          };
        }
      }
    } catch {
      // Mantiene worldProgress previo si localStorage no está disponible
    }

    const nextPayload: KimawenSavePayloadV1 = {
      ...this.baseSavePayload,
      character: {
        name: this.characterProfile.name,
        gender: this.characterProfile.gender,
        speciesId: this.characterProfile.speciesId,
        createdAt: this.characterProfile.createdAt,
      },
      location: {
        mapId: this.activeFilename,
        x: loc.x,
        z: loc.z,
        facingRad: loc.facingRad,
      },
      inventory: serializeEquipmentToSaveInventory(
        this.equipmentState,
        this.baseSavePayload.inventory.chests
      ),
      world: worldProgress,
    };
    this.baseSavePayload = nextPayload;
    return nextPayload;
  }

  private async triggerSave(manual: boolean): Promise<WorldSaveFeedback | null> {
    if (!this.onSaveProgress || this.disposed) return null;
    if (this.isSaving && !manual) return null;
    this.isSaving = true;
    if (manual) {
      this.gameMenu.setSaveUiState('saving');
    }
    try {
      const payload = this.buildCurrentSavePayload();
      const fingerprint = JSON.stringify(payload);
      const feedback = (await this.onSaveProgress(payload, { manual })) ?? null;
      if (!feedback || feedback.status === 'saved') {
        this.lastSavedFingerprint = fingerprint;
      }
      this.syncConnectionHealth();
      if (!this.disposed && manual) {
        if (!feedback) {
          this.gameMenu.setSaveUiState('saved', 2500);
        } else if (feedback.status === 'saved') {
          this.gameMenu.setSaveUiState('saved', 2500);
          this.showToast(feedback.message, 'info');
        } else if (feedback.status === 'offline') {
          this.gameMenu.setSaveUiState('offline', 5000);
          this.showToast(feedback.message, 'warning');
        } else {
          this.gameMenu.setSaveUiState('error', 4000);
          this.showToast(feedback.message, 'warning');
        }
      }
      return feedback;
    } catch {
      if (!this.disposed && manual) {
        this.gameMenu.setSaveUiState('offline', 5000);
        this.showToast(
          'Revisá tu conexión a internet. No te preocupes, guardamos tu partida en local. No cierres el navegador e intentá reconectarte.',
          'warning'
        );
      }
      return null;
    } finally {
      this.isSaving = false;
    }
  }

  private async handleExitWithAutoSave(): Promise<void> {
    if (this.isExiting || this.disposed) return;
    this.isExiting = true;
    this.viewport.setPaused(true);

    // En navegador/móvil sin cuenta no se persiste el progreso al salir
    if (this.resolveConnectionHealth().isSaveLockedGuest) {
      this.onExitToTitle();
      return;
    }

    const overlay = document.createElement('div');
    overlay.className = 'world-exiting-overlay';
    overlay.setAttribute('role', 'status');
    overlay.setAttribute('aria-live', 'polite');
    overlay.innerHTML = `
      <div class="world-exiting-title">
        <span class="gmenu-save-spinner" aria-hidden="true"></span>
        <span>Volviendo al menú · Guardando partida...</span>
      </div>
      <div class="world-exiting-sub">Sincronizando tu progreso de viaje antes de salir</div>
    `;
    this.root.appendChild(overlay);
    this.exitingOverlayEl = overlay;

    try {
      await Promise.race([
        this.triggerSave(false),
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 4500)),
      ]);
    } finally {
      if (!this.disposed) {
        overlay.remove();
        this.exitingOverlayEl = null;
        this.onExitToTitle();
      }
    }
  }

  private updateMapHeader(name: string): void {
    this.activeMapName = name;
    this.mapNameEl.textContent = name;
  }

  private resolveConnectionHealth(): ConnectionHealthSnapshot {
    if (this.getConnectionHealth) {
      return this.getConnectionHealth();
    }
    return computeConnectionHealthSnapshot({
      authState: { status: 'guest', user: null, accessToken: null },
      isBrowserOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
      envelope: null,
    });
  }

  private syncConnectionOrbUi(): void {
    const health = this.resolveConnectionHealth();
    this.connectionOrbEl.classList.remove('is-online', 'is-offline', 'is-guest');
    this.connectionOrbEl.classList.add(`is-${health.tone}`);
    this.connectionOrbEl.title = health.hoverTooltip;
    this.connectionOrbEl.setAttribute('aria-label', health.statusTitle);
  }

  private openConnectionHealthModal(): void {
    this.hideInteractionMenu();
    this.profileDrawer.close();
    this.viewport.setPaused(true);
    this.connectionHealthModal.open({
      getSnapshot: () => this.resolveConnectionHealth(),
      onGuestSaveAttempt: () => {
        this.promptAuthToSave();
      },
      onManualSave: async () => {
        const feedback = await this.triggerSave(true);
        if (feedback && !this.disposed) {
          this.showToast(feedback.message, feedback.status === 'saved' ? 'info' : 'warning');
        }
        this.syncConnectionHealth();
      },
      onClose: () => {
        if (!this.disposed && !this.gameMenu.isOpen() && !this.authRequiredModal.isOpen()) {
          this.viewport.setPaused(false);
        }
      },
    });
  }

  private promptAuthToSave(): void {
    this.hideInteractionMenu();
    this.profileDrawer.close();
    this.viewport.setPaused(true);
    this.authRequiredModal.open({
      onOpenAuth: () => {
        const payload = this.buildCurrentSavePayload();
        this.onRequestAuthToSave?.(payload);
      },
      onCancel: () => {
        if (!this.disposed && !this.gameMenu.isOpen()) {
          this.viewport.setPaused(false);
        }
      },
    });
  }

  private async triggerEventAutoSave(): Promise<void> {
    const health = this.resolveConnectionHealth();
    // Modo invitado (orbe gris): sin autoguardado automático
    if (health.tone === 'guest') return;
    if (health.tone === 'offline') {
      const payload = this.buildCurrentSavePayload();
      this.onSaveLocalBackup?.(payload);
      this.syncConnectionHealth();
      return;
    }
    await this.triggerSave(false);
  }

  private async runPeriodicHybridAutoSave(): Promise<void> {
    if (this.disposed || this.isExiting || this.isSaving) return;
    const health = this.resolveConnectionHealth();
    // Orbe gris (sin cuenta): sin autoguardado periódico
    if (health.tone === 'guest') return;

    const payload = this.buildCurrentSavePayload();
    const fingerprint = JSON.stringify(payload);
    const hasChanged = fingerprint !== this.lastSavedFingerprint;

    if (!hasChanged && !health.hasPendingLocalChanges) {
      return;
    }

    if (health.tone === 'offline') {
      // Orbe rojo: autoguardado online desactivado, respaldo local periódico (navegador o archivo PC)
      this.onSaveLocalBackup?.(payload);
      this.lastSavedFingerprint = fingerprint;
      this.syncConnectionHealth();
      return;
    }

    await this.triggerSave(false);
  }

  private flushSaveOnHide(): void {
    if (this.disposed || this.isExiting) return;
    const health = this.resolveConnectionHealth();
    if (health.tone === 'guest') return;

    const payload = this.buildCurrentSavePayload();
    const fingerprint = JSON.stringify(payload);
    if (fingerprint === this.lastSavedFingerprint && !health.hasPendingLocalChanges) {
      return;
    }

    this.onSaveLocalBackup?.(payload);
    this.lastSavedFingerprint = fingerprint;

    if (health.tone === 'online') {
      void this.onSaveProgress?.(payload, { manual: false, keepalive: true });
    }
  }

  private readonly handleDocumentVisibilityChange = (): void => {
    if (document.visibilityState === 'hidden') {
      this.flushSaveOnHide();
    } else if (document.visibilityState === 'visible') {
      void this.runConnectionHeartbeat();
    }
  };

  private readonly handlePageHide = (): void => {
    this.flushSaveOnHide();
  };

  private async runConnectionHeartbeat(): Promise<void> {
    if (this.disposed || this.isExiting || this.isProbingConnection) return;
    if (!this.onProbeConnection) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    const before = this.resolveConnectionHealth();
    // En modo invitado (orbe gris) no hace falta sondear el servidor
    if (before.tone === 'guest') return;

    this.isProbingConnection = true;
    try {
      const reachable = await this.onProbeConnection();
      if (this.disposed) return;

      this.syncConnectionHealth();
      const after = this.resolveConnectionHealth();

      // Si recuperó conexión tras haber estado offline y quedaron cambios locales, sincronizar en silencio
      if (before.tone === 'offline' && reachable && after.tone === 'online') {
        if (after.hasPendingLocalChanges) {
          const feedback = await this.triggerSave(false);
          if (feedback?.status === 'saved' && !this.disposed) {
            this.showToast('☁ Conexión recuperada: tu partida se sincronizó en la nube');
          }
        }
      }
    } finally {
      this.isProbingConnection = false;
    }
  }

  private readonly handleNetworkStatusChange = (): void => {
    if (this.disposed) return;
    this.syncConnectionHealth();
    void this.runConnectionHeartbeat();
  };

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

  private hasExternalModalOpen(): boolean {
    const modals = document.querySelectorAll<HTMLElement>('[aria-modal="true"]');
    for (const modal of modals) {
      if (!this.root.contains(modal) && !modal.classList.contains('hidden')) {
        return true;
      }
    }
    return false;
  }

  private handleBookOrOverlayToggle(source: 'escape' | 'tab'): void {
    if (this.disposed || this.hasExternalModalOpen()) return;

    if (this.authRequiredModal.isOpen()) {
      if (source === 'escape') {
        this.authRequiredModal.close();
      }
      return;
    }
    if (this.connectionHealthModal.isOpen()) {
      if (source === 'escape') {
        this.connectionHealthModal.close();
      }
      return;
    }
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
  }

  private readonly handleGlobalKeyDown = (event: KeyboardEvent): void => {
    if (this.disposed || this.hasExternalModalOpen()) return;
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.isContentEditable ||
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      return;
    }

    const bookToggleKey = resolveBookToggleKey(event);
    if (bookToggleKey === 'tab') {
      if (this.authRequiredModal.isOpen() || this.connectionHealthModal.isOpen()) {
        return;
      }
      event.preventDefault();
      this.handleBookOrOverlayToggle('tab');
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
