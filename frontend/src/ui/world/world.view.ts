import { resolveHarvestHitSfxId } from '../../core/audio';
import {
  addItemToBag,
  consumeItemFromBag,
  createPlayerCharacterProfile,
  createStarterEquipmentState,
  equipItemFromBag,
  getDefaultPlayableCharacter,
  moveBagItemInPocket,
  refreshEquipmentDefinitionsFromCatalog,
  type PlayerCharacterProfile,
  type PlayerEquipmentState,
} from '../../core/characters';
import {
  advanceFarmPlot,
  applyHarvestHit,
  createEmptyChestStorage,
  createPlantedFarmPlot,
  createRegrowingObjectState,
  depositBagItemToChest,
  depositResourcesFromBagToChest,
  getGameplayItemById,
  getObjectInteractivityConfig,
  harvestFarmPlot,
  inspectRegrowingObject,
  makeFarmPlotKey,
  moveChestItemInGrid,
  recoverOrphanRegrowingStumps,
  resolveChestStorageId,
  resolveHarvestTool,
  resolveObjectActionSfx,
  restoreChestsFromSave,
  restoreFarmPlotsFromSave,
  restoreRegrowingObjectsFromSave,
  serializeChestsToSave,
  serializeFarmPlotsToSave,
  serializeRegrowingObjectsToSave,
  sortAndCompactChest,
  waterFarmPlot,
  withdrawChestItemToBag,
  type BagPocketId,
  type ChestStorageState,
  type FarmPlotRuntimeState,
  type ObjectRuntimeHealth,
  type RegrowingObjectRuntimeState,
} from '../../core/gameplay';
import {
  getInteriorMapById,
  type InteriorMapId,
  type InteriorPortal,
  type TreeRefugeVisualState,
  type WorldSceneLocationId,
} from '../../core/interiors';
import { createStarterValleyMap, type PlacedObject } from '../../core/map-editor';
import {
  CONNECTION_HEALTH_PING_INTERVAL_MS,
  computeConnectionHealthSnapshot,
  createEmptySavePayload,
  restoreEquipmentFromSaveInventory,
  serializeEquipmentToSaveInventory,
  type ConnectionHealthSnapshot,
  type KimawenSavePayloadV1,
  type SaveEnvelope,
  type SavedHomesteadPlacedObject,
} from '../../core/save';
import { getAudioSettingsStore, type AudioSettingsStore } from '../../core/services/audio-settings';
import { CameraSettingsStore } from '../../core/services/camera-settings';
import { PLAYER_WORLD_DISCOVERY_STORAGE_KEY } from '../../core/services/title-menu-state';
import { WorldUiSettingsStore } from '../../core/services/world-ui-settings';
import {
  buildObjectInteractionMenu,
  loadWorldMap,
  resolveBookToggleKey,
  type ActiveIdleEmoteKind,
  type ObjectInteractionMenu,
  type PublishedMapEntry,
  type RadialMenuActionInput,
  type WorldMapLoadResult,
} from '../../core/world';
import { getAudioEngine } from '../../platform/audio';
import { TouchJoystickController } from '../../platform/touch-joystick';
import { InteriorSceneViewport } from '../../scenes/interiors';
import { WorldViewport, type WorldObjectInteractEvent } from '../../scenes/world';
import { AuthRequiredToSaveModal } from './auth-required-save-modal';
import { ChestStorageModal } from './chest-storage-modal';
import { ConnectionHealthModal } from './connection-health-modal';
import { GameMenuView } from './game-menu.view';
import { PlayerProfileDrawer } from './player-profile-drawer';
import { RadialContextMenu } from './radial-context-menu';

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
  private readonly chestModal: ChestStorageModal;
  private readonly connectionHealthModal = new ConnectionHealthModal();
  private readonly authRequiredModal = new AuthRequiredToSaveModal();

  private readonly mapNameEl: HTMLElement;
  private readonly connectionOrbEl: HTMLButtonElement;
  private readonly toastEl: HTMLElement;
  private readonly radialMenu: RadialContextMenu;
  private readonly floatingFeedbackLayerEl: HTMLElement;
  private readonly interiorHostEl: HTMLElement;
  private readonly sceneFadeEl: HTMLElement;
  private readonly portalPromptEl: HTMLButtonElement;
  private readonly portalModalEl: HTMLElement;
  private readonly portalModalIconEl: HTMLElement;
  private readonly portalModalTitleEl: HTMLElement;
  private readonly portalModalMessageEl: HTMLElement;
  private readonly portalModalAcceptBtn: HTMLButtonElement;
  private readonly portalModalRejectBtn: HTMLButtonElement;

  private activeLocation: WorldSceneLocationId = 'valley';
  private interiorViewport: InteriorSceneViewport | null = null;
  private nearTreeRefugeObj: PlacedObject | null = null;
  private lastEnteredTreeObj: PlacedObject | null = null;
  private isTransitioningLocation = false;
  private pendingPortalConfirm: {
    onAccept: () => void;
    onReject: () => void;
  } | null = null;

  private equipmentState: PlayerEquipmentState = createStarterEquipmentState();
  private chestStorages = new Map<string, ChestStorageState>();
  private activeChestId: string | null = null;
  private activeChestAssetId: string | null = null;
  private readonly objectHealthMap = new Map<string, ObjectRuntimeHealth>();
  private farmPlots = new Map<string, FarmPlotRuntimeState>();
  private regrowingNodes = new Map<string, RegrowingObjectRuntimeState>();
  private readonly removedObjectIds = new Set<string>();
  private placedReplacementObjects: SavedHomesteadPlacedObject[] = [];
  private activeHarvestLoop: { uid: string; timerId: number } | null = null;
  private farmTickIntervalId: number | undefined;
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
    this.equipmentState = refreshEquipmentDefinitionsFromCatalog(
      options.initialSave
        ? restoreEquipmentFromSaveInventory(options.initialSave.payload.inventory)
        : createStarterEquipmentState()
    );
    this.chestStorages = restoreChestsFromSave(options.initialSave?.payload.inventory.chests);
    const savedHomestead = options.initialSave?.payload.homestead;
    if (savedHomestead && savedHomestead.mapId === this.activeFilename) {
      const nowMs = Date.now();
      const restoredRegrow = restoreRegrowingObjectsFromSave(savedHomestead.regrowingNodes, nowMs);
      this.regrowingNodes = restoredRegrow.active;
      const maturedSet = new Set(restoredRegrow.maturedOriginalUids);
      const activePlaceholderSet = new Set(this.regrowingNodes.keys());

      for (const id of savedHomestead.removedObjectIds) {
        if (!maturedSet.has(id)) {
          this.removedObjectIds.add(id);
        }
      }
      this.placedReplacementObjects = savedHomestead.placedObjects.filter((obj) => {
        // Si era un tocón de un árbol que ya maduró offline, descartarlo para que reaparezca el adulto
        const wasMaturedPlaceholder =
          savedHomestead.regrowingNodes?.some(
            (n) => n.placeholderUid === obj.id && maturedSet.has(n.originalUid)
          ) ?? false;
        if (wasMaturedPlaceholder && !activePlaceholderSet.has(obj.id)) {
          return false;
        }
        return true;
      });
      // Adopta también tocones de árboles talados en partidas previas sin `regrowingNodes`
      const recoveredOrphans = recoverOrphanRegrowingStumps(
        options.initialLoad.map.objects,
        this.removedObjectIds,
        this.placedReplacementObjects,
        this.regrowingNodes,
        nowMs
      );
      for (const orphan of recoveredOrphans) {
        const orphanInfo = inspectRegrowingObject(orphan, nowMs);
        if (orphanInfo.stage === 'adult') {
          this.removedObjectIds.delete(orphan.originalUid);
          this.placedReplacementObjects = this.placedReplacementObjects.filter(
            (o) => o.id !== orphan.placeholderUid
          );
        } else {
          this.regrowingNodes.set(orphan.placeholderUid, orphan);
        }
      }
      this.farmPlots = restoreFarmPlotsFromSave(savedHomestead.crops, nowMs);
    }
    this.cameraSettingsStore = new CameraSettingsStore();
    this.audioSettingsStore = getAudioSettingsStore();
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
    const radialHostEl = this.requireElement<HTMLElement>('[data-world-radial-menu]');
    this.radialMenu = new RadialContextMenu(radialHostEl, this.root);
    this.floatingFeedbackLayerEl = this.requireElement<HTMLElement>('[data-world-floating-layer]');
    this.interiorHostEl = this.requireElement<HTMLElement>('[data-world-interior-host]');
    this.sceneFadeEl = this.requireElement<HTMLElement>('[data-world-scene-fade]');
    this.portalPromptEl = this.requireElement<HTMLButtonElement>('[data-world-portal-prompt]');
    this.portalModalEl = this.requireElement<HTMLElement>('[data-world-portal-modal]');
    this.portalModalIconEl = this.requireElement<HTMLElement>('[data-world-portal-modal-icon]');
    this.portalModalTitleEl = this.requireElement<HTMLElement>('[data-world-portal-modal-title]');
    this.portalModalMessageEl = this.requireElement<HTMLElement>('[data-world-portal-modal-message]');
    this.portalModalAcceptBtn = this.requireElement<HTMLButtonElement>('[data-world-portal-modal-accept]');
    this.portalModalRejectBtn = this.requireElement<HTMLButtonElement>('[data-world-portal-modal-reject]');

    this.portalPromptEl.addEventListener('click', () => {
      if (this.activeLocation === 'valley' && this.nearTreeRefugeObj) {
        this.promptEnterTreeRefuge(this.nearTreeRefugeObj);
      }
    });
    this.portalModalAcceptBtn.addEventListener('click', () => {
      this.acceptPortalConfirmModal();
    });
    this.portalModalRejectBtn.addEventListener('click', () => {
      this.rejectPortalConfirmModal();
    });
    this.portalModalEl.addEventListener('click', (event) => {
      if (event.target === this.portalModalEl) {
        this.rejectPortalConfirmModal();
      }
    });

    const profileHostEl = this.requireElement<HTMLElement>('[data-world-profile-host]');
    this.profileDrawer = new PlayerProfileDrawer({
      host: profileHostEl,
      profile: this.characterProfile,
      initialEquipmentState: this.equipmentState,
      onEquipmentChange: (next) => {
        this.equipmentState = next;
        this.gameMenu.refreshIfOpen();
        this.chestModal.refresh();
        void this.triggerEventAutoSave();
      },
      onNotify: (msg) => this.showToast(msg),
    });

    const chestHostEl = this.requireElement<HTMLElement>('[data-world-chest-host]');
    this.chestModal = new ChestStorageModal({
      host: chestHostEl,
      getPlayerName: () => this.characterProfile.name,
      getEquipmentState: () => this.equipmentState,
      getActiveChest: () => (this.activeChestId ? this.chestStorages.get(this.activeChestId) ?? null : null),
      onDepositBagItem: (bagIndex, qty, pos) =>
        this.handleDepositBagItemToActiveChest(bagIndex, qty, pos),
      onWithdrawChestItem: (chestIndex, qty, pos) =>
        this.handleWithdrawActiveChestItemToBag(chestIndex, qty, pos),
      onMoveBagItem: (bagIndex, tx, ty) => this.handleMoveBagItemInPocket(bagIndex, tx, ty),
      onMoveChestItem: (chestIndex, tx, ty) => this.handleMoveActiveChestItem(chestIndex, tx, ty),
      onDepositAllResources: () => this.handleDepositAllResourcesToActiveChest(),
      onSortChest: () => this.handleSortActiveChest(),
      onClose: () => {
        const closingAssetId = this.activeChestAssetId;
        this.activeChestId = null;
        this.activeChestAssetId = null;
        const closeCfg = closingAssetId
          ? getObjectInteractivityConfig(closingAssetId)
          : null;
        const closeSfx = resolveObjectActionSfx(closeCfg, 'onCloseSfx', 'sfx_cofre_cerrar');
        if (closeSfx) getAudioEngine().playSfx(closeSfx);
        if (
          !this.disposed &&
          !this.gameMenu.isOpen() &&
          !this.authRequiredModal.isOpen() &&
          !this.connectionHealthModal.isOpen()
        ) {
          this.setActiveScenePaused(false);
          this.stepLiveWorldEntities();
        }
      },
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
        this.audioSettingsStore.update(patch);
      },
      onResetAudio: () => {
        this.audioSettingsStore.resetDefaults();
        getAudioEngine().playSfx('sfx_ui_click');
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
          this.setActiveScenePaused(true);
          getAudioEngine().setBgm('bgm_libro_viajero', 0.65);
          void this.triggerEventAutoSave();
        } else {
          this.setActiveScenePaused(false);
          if (!this.disposed && !this.isExiting) {
            getAudioEngine().setBgm('bgm_valle_dia', 0.75);
          }
          this.stepLiveWorldEntities();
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
      buildMenuForObject: (asset, object) => {
        this.stepLiveWorldEntities();
        return buildObjectInteractionMenu(asset, object, {
          equipment: this.equipmentState,
          healthMap: this.objectHealthMap,
          farmPlots: this.farmPlots,
          regrowingNodes: this.regrowingNodes,
          chests: this.chestStorages,
          nowMs: Date.now(),
        });
      },
      onObjectInteract: (event) => this.showInteractionMenu(event),
      onDismissInteraction: () => this.hideInteractionMenu(),
      onCancelPendingAction: () => this.stopActiveHarvestLoop(),
      onNavigationBlocked: (message) => this.showToast(message, 'warning'),
      onTreeRefugeProximityChange: (near, treeObj) => {
        this.nearTreeRefugeObj = near ? treeObj : null;
        this.syncValleyPortalPrompt();
      },
      onTreeRefugeHollowEnter: (treeObj) => {
        if (this.activeLocation === 'valley' && !this.gameMenu.isOpen() && !this.isTransitioningLocation) {
          this.promptEnterTreeRefuge(treeObj);
        }
      },
      onWorldClockTick: (nowMs) => this.stepLiveWorldEntities(nowMs),
    });

    const initNow = Date.now();
    this.viewport.applyHomesteadObjects(this.removedObjectIds, this.placedReplacementObjects);
    this.viewport.syncFarmPlots(this.farmPlots, initNow);
    this.viewport.syncRegrowingNodes(this.regrowingNodes, initNow);

    this.joystickController = new TouchJoystickController(
      {
        canvasSurface: this.viewport.getCanvasElement(),
        portraitPadSurface: touchPadEl,
        floatingJoystickEl,
        floatingKnobEl,
        dockedJoystickEl,
        dockedKnobEl,
      },
      (vector) => {
        if (this.activeLocation === 'valley') {
          this.viewport.setJoystickVector(vector);
        } else {
          this.interiorViewport?.setJoystickVector(vector);
        }
      },
      () => !this.disposed && !this.isActiveScenePaused()
    );

    this.bindHudEvents();
    this.syncConnectionOrbUi();
    this.lastSavedFingerprint = JSON.stringify(this.buildCurrentSavePayload());
    window.addEventListener('keydown', this.handleGlobalKeyDown);
    window.addEventListener('online', this.handleNetworkStatusChange);
    window.addEventListener('offline', this.handleNetworkStatusChange);
    window.addEventListener('focus', this.handleWindowFocus);
    document.addEventListener('visibilitychange', this.handleDocumentVisibilityChange);
    window.addEventListener('pagehide', this.handlePageHide);

    this.autoSaveIntervalId = window.setInterval(() => {
      void this.runPeriodicHybridAutoSave();
    }, HYBRID_AUTOSAVE_INTERVAL_MS);

    this.connectionPingIntervalId = window.setInterval(() => {
      void this.runConnectionHeartbeat();
    }, CONNECTION_HEALTH_PING_INTERVAL_MS);
    void this.runConnectionHeartbeat();

    this.farmTickIntervalId = window.setInterval(() => {
      this.stepLiveWorldEntities();
    }, 500);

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
    this.chestModal.close(false);
    this.exitingOverlayEl?.remove();
    this.exitingOverlayEl = null;
    this.stopActiveHarvestLoop();
    if (this.farmTickIntervalId !== undefined) {
      window.clearInterval(this.farmTickIntervalId);
      this.farmTickIntervalId = undefined;
    }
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
    window.removeEventListener('focus', this.handleWindowFocus);
    document.removeEventListener('visibilitychange', this.handleDocumentVisibilityChange);
    window.removeEventListener('pagehide', this.handlePageHide);
    this.joystickController.destroy();
    this.gameMenu.dispose();
    this.profileDrawer.dispose();
    this.interiorViewport?.dispose();
    this.interiorViewport = null;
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

        <button
          type="button"
          class="world-portal-prompt hidden"
          data-world-portal-prompt
        >🚪 Entrar al Árbol-Refugio [E]</button>

        <div class="world-interior-host hidden" data-world-interior-host></div>

        <div
          class="world-portal-modal-backdrop hidden"
          data-world-portal-modal
          role="dialog"
          aria-modal="true"
          aria-labelledby="world-portal-modal-title"
        >
          <div class="world-portal-modal-card">
            <div class="world-portal-modal-header">
              <span class="world-portal-modal-icon" data-world-portal-modal-icon aria-hidden="true">🚪</span>
              <h3 class="world-portal-modal-title" id="world-portal-modal-title" data-world-portal-modal-title>
                Confirmar paso
              </h3>
            </div>
            <p class="world-portal-modal-message" data-world-portal-modal-message></p>
            <div class="world-portal-modal-actions">
              <button
                type="button"
                class="world-portal-modal-btn is-secondary"
                data-world-portal-modal-reject
              >Rechazar</button>
              <button
                type="button"
                class="world-portal-modal-btn is-primary"
                data-world-portal-modal-accept
              >Aceptar</button>
            </div>
          </div>
        </div>

        <div class="world-scene-fade" data-world-scene-fade aria-hidden="true"></div>

        <div class="world-floating-layer" data-world-floating-layer aria-hidden="true"></div>

        <div
          class="world-radial-host hidden"
          data-world-radial-menu
        ></div>

        <div class="world-profile-host hidden" data-world-profile-host></div>

        <div class="world-chest-host hidden" data-world-chest-host></div>

        <div class="hidden" data-world-game-menu-host></div>

        <div class="world-controls-hint" aria-hidden="true">
          Clic izq. caminar / interactuar · <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> mover · <kbd>Shift</kbd> correr · <kbd>Space</kbd> saltar · <kbd>M</kbd> mapa · <kbd>Tab</kbd>/<kbd>Esc</kbd> guía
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
        serializeChestsToSave(this.chestStorages)
      ),
      world: worldProgress,
      homestead: {
        mapId: this.activeFilename,
        tileOverrides: this.baseSavePayload.homestead.tileOverrides,
        placedObjects: [...this.placedReplacementObjects],
        removedObjectIds: [...this.removedObjectIds],
        crops: serializeFarmPlotsToSave(this.farmPlots.values(), Date.now()),
        regrowingNodes: serializeRegrowingObjectsToSave(this.regrowingNodes.values()),
      },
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
          this.stepLiveWorldEntities();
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
          this.stepLiveWorldEntities();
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
      this.stepLiveWorldEntities();
      void this.runConnectionHeartbeat();
    }
  };

  private readonly handleWindowFocus = (): void => {
    if (this.disposed) return;
    this.stepLiveWorldEntities();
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
    this.viewport.setFocusedInteractionObject(null);
    const title = this.characterProfile.name;
    const anchor = this.viewport.getPlayerScreenFocusPoint() ?? event;

    this.radialMenu.open({
      title,
      icon: '🐾',
      subtitle: `${this.characterProfile.latinSpeciesName} · Acciones del viajero`,
      actions: [
        { id: 'open-profile', icon: '✦', label: 'Mi Perfil', primary: true, tooltip: 'Mi Perfil (rápido)' },
        { id: 'open-bag', icon: '🎒', label: 'Bolsa', tooltip: 'Abrir Bolsa' },
        { id: 'open-guide', icon: '📖', label: 'Guía', tooltip: 'Abrir Guía del Viajero' },
        { id: 'open-activities', icon: '📊', label: 'Bonus', tooltip: 'Actividades y Bonus' },
        { id: 'emote-whistle', icon: '♪', label: 'Silbar', tooltip: 'Silbar melodía' },
        { id: 'emote-play', icon: '✿', label: 'Jugar', tooltip: 'Jugar / Distraerse' },
        { id: 'emote-sleep', icon: '💤', label: 'Dormitar', tooltip: 'Dormitar' },
      ],
      anchorClientX: anchor.clientX,
      anchorClientY: anchor.clientY,
      onSelectAction: (actionId) => this.handlePlayerActionClick(actionId),
      onClose: () => this.hideInteractionMenu(),
    });
  }

  private handlePlayerActionClick(actionId: string): void {
    this.hideInteractionMenu();
    switch (actionId) {
      case 'open-profile':
        this.profileDrawer.open({ tab: 'equipment' });
        break;
      case 'open-bag':
        getAudioEngine().playSfx('sfx_mochila_abrir');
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

  private toRadialActionInput(
    action: ObjectInteractionMenu['actions'][number],
    hasPrimary: boolean
  ): RadialMenuActionInput {
    const submenu = action.submenu;
    const subHasPrimary = submenu ? submenu.actions.some((a) => a.primary) : false;
    return {
      id: action.id,
      label: action.label,
      icon: action.icon,
      badge: action.badge,
      primary: action.primary || (!hasPrimary && action.kind === 'walk-here'),
      disabled: action.disabled,
      tooltip: action.tooltip ?? action.label,
      ...(submenu
        ? {
            submenu: {
              title: submenu.title,
              icon: submenu.icon,
              subtitle: submenu.subtitle,
              actions: submenu.actions.map((subAction) =>
                this.toRadialActionInput(subAction, subHasPrimary)
              ),
            },
          }
        : {}),
    };
  }

  private findInteractionActionById(
    actions: readonly ObjectInteractionMenu['actions'][number][],
    actionId: string
  ): ObjectInteractionMenu['actions'][number] | null {
    for (const action of actions) {
      if (action.id === actionId) return action;
      if (action.submenu) {
        const nested = this.findInteractionActionById(action.submenu.actions, actionId);
        if (nested) return nested;
      }
    }
    return null;
  }

  private showInteractionMenu(event: WorldObjectInteractEvent): void {
    this.activeInteractionMenu = event.menu;
    this.viewport.setFocusedInteractionObject(event.menu.object.uid);
    const anchor = this.viewport.getObjectScreenFocusPoint(event.menu.object) ?? {
      clientX: event.clientX,
      clientY: event.clientY,
    };
    const hasPrimary = event.menu.actions.some((a) => a.primary);

    this.radialMenu.open({
      title: event.menu.title,
      icon: event.menu.icon,
      subtitle: event.menu.subtitle,
      actions: event.menu.actions.map((action) => this.toRadialActionInput(action, hasPrimary)),
      anchorClientX: anchor.clientX,
      anchorClientY: anchor.clientY,
      onSelectAction: (actionId) => this.handleObjectActionClick(actionId),
      onClose: () => this.hideInteractionMenu(),
    });
  }

  private hideInteractionMenu(): void {
    this.activeInteractionMenu = null;
    this.radialMenu.close(false);
    this.viewport.setFocusedInteractionObject(null);
  }

  private handleObjectActionClick(actionId: string): void {
    const menu = this.activeInteractionMenu;
    if (!menu) return;
    const action = this.findInteractionActionById(menu.actions, actionId);
    this.hideInteractionMenu();
    if (!action) return;

    if (action.kind === 'walk-here') {
      this.stopActiveHarvestLoop();
      this.viewport.walkToObject(menu.object);
      return;
    }

    if (action.kind === 'enter-interior') {
      this.stopActiveHarvestLoop();
      this.viewport.walkToObjectAndRun(menu.object, () => {
        void this.enterTreeRefugeFromValley(menu.object);
      });
      return;
    }

    if (action.kind === 'harvest') {
      this.startHarvestInteraction(menu.object);
      return;
    }

    if (action.kind === 'open-storage') {
      const storageId = action.payload || resolveChestStorageId(menu.object.uid, menu.object.assetId);
      this.stopActiveHarvestLoop();
      this.viewport.walkToObjectFrontAndRun(menu.object, () => {
        this.openChestStorage(storageId, menu.object.assetId, menu.title);
      });
      return;
    }

    if (action.kind === 'plant-seed' && action.payload) {
      const seedId = action.payload;
      this.stopActiveHarvestLoop();
      this.viewport.walkToObjectAndRun(menu.object, () => {
        this.executePlantSeed(menu.object, seedId);
      });
      return;
    }

    if (action.kind === 'water-crop') {
      this.stopActiveHarvestLoop();
      this.viewport.walkToObjectAndRun(menu.object, () => {
        this.executeWaterCrop(menu.object);
      });
      return;
    }

    if (action.kind === 'harvest-crop') {
      this.stopActiveHarvestLoop();
      this.viewport.walkToObjectAndRun(menu.object, () => {
        this.executeHarvestCrop(menu.object);
      });
      return;
    }

    if (action.kind === 'clear-crop') {
      this.stopActiveHarvestLoop();
      this.viewport.walkToObjectAndRun(menu.object, () => {
        this.executeClearCrop(menu.object);
      });
      return;
    }

    if (action.kind === 'inspect') {
      const inspectCfg = getObjectInteractivityConfig(menu.object.assetId);
      const inspectSfx = resolveObjectActionSfx(inspectCfg, 'onInspectSfx', null);
      if (inspectSfx) getAudioEngine().playSfx(inspectSfx);
      this.showToast(action.placeholderMessage ?? `Observas «${menu.title}».`);
      return;
    }

    this.showToast(action.placeholderMessage ?? `${action.label} · Próximamente`);
  }

  private commitEquipmentState(next: PlayerEquipmentState): void {
    this.equipmentState = next;
    this.profileDrawer.setEquipmentState(next);
    this.gameMenu.refreshIfOpen();
    this.chestModal.refresh();
  }

  private openChestStorage(storageId: string, assetId: string, fallbackLabel: string): void {
    if (this.disposed) return;
    if (!this.chestStorages.has(storageId)) {
      this.chestStorages.set(
        storageId,
        createEmptyChestStorage(storageId, {
          assetId,
          label: fallbackLabel,
        })
      );
    }
    this.activeChestId = storageId;
    this.activeChestAssetId = assetId;
    this.hideInteractionMenu();
    this.profileDrawer.close();
    if (this.gameMenu.isOpen()) {
      this.gameMenu.close();
    }
    this.viewport.setPaused(true);
    const openCfg = getObjectInteractivityConfig(assetId);
    const openSfx = resolveObjectActionSfx(openCfg, 'onOpenSfx', 'sfx_cofre_abrir');
    if (openSfx) getAudioEngine().playSfx(openSfx);
    this.chestModal.open();
  }

  private handleDepositBagItemToActiveChest(
    bagIndex: number,
    qty?: number,
    preferredChestPos?: { x: number; y: number }
  ): void {
    if (!this.activeChestId) return;
    const chest = this.chestStorages.get(this.activeChestId);
    if (!chest) return;

    const res = depositBagItemToChest(this.equipmentState, chest, bagIndex, qty, preferredChestPos);
    if (res.movedQty > 0) {
      this.chestStorages.set(this.activeChestId, res.chest);
      this.commitEquipmentState(res.equipment);
      getAudioEngine().playSfx('sfx_item_soltar');
      this.chestModal.setNotice(
        res.message ??
          (res.item
            ? `Guardaste ${res.movedQty}× ${res.item.name} en el cofre.`
            : '')
      );
      void this.triggerEventAutoSave();
    } else if (res.message) {
      getAudioEngine().playSfx('sfx_item_error');
      this.chestModal.setNotice(res.message);
    }
  }

  private handleWithdrawActiveChestItemToBag(
    chestIndex: number,
    qty?: number,
    preferredBagPos?: { x: number; y: number }
  ): BagPocketId | null {
    if (!this.activeChestId) return null;
    const chest = this.chestStorages.get(this.activeChestId);
    if (!chest) return null;

    const res = withdrawChestItemToBag(
      this.equipmentState,
      chest,
      chestIndex,
      qty,
      preferredBagPos
    );
    if (res.movedQty > 0) {
      this.chestStorages.set(this.activeChestId, res.chest);
      this.commitEquipmentState(res.equipment);
      getAudioEngine().playSfx('sfx_item_soltar');
      this.chestModal.setNotice(
        res.message ??
          (res.item
            ? `Retiraste ${res.movedQty}× ${res.item.name} a tu mochila.`
            : '')
      );
      void this.triggerEventAutoSave();
      return res.targetPocket ?? null;
    } else if (res.message) {
      getAudioEngine().playSfx('sfx_item_error');
      this.chestModal.setNotice(res.message);
    }
    return null;
  }

  private handleMoveBagItemInPocket(bagIndex: number, targetX: number, targetY: number): void {
    const res = moveBagItemInPocket(this.equipmentState, bagIndex, targetX, targetY);
    if (!res.moved) {
      getAudioEngine().playSfx('sfx_item_error');
      return;
    }
    this.commitEquipmentState(res.state);
    getAudioEngine().playSfx('sfx_item_soltar');
    if (res.merged) {
      this.chestModal.setNotice('Grupos combinados dentro de la mochila.');
    }
    void this.triggerEventAutoSave();
  }

  private handleMoveActiveChestItem(chestIndex: number, targetX: number, targetY: number): void {
    if (!this.activeChestId) return;
    const chest = this.chestStorages.get(this.activeChestId);
    if (!chest) return;
    const res = moveChestItemInGrid(chest, chestIndex, targetX, targetY);
    if (!res.moved) {
      getAudioEngine().playSfx('sfx_item_error');
      return;
    }
    this.chestStorages.set(this.activeChestId, res.chest);
    getAudioEngine().playSfx('sfx_item_soltar');
    this.chestModal.refresh();
    if (res.merged) {
      this.chestModal.setNotice('Grupos combinados dentro del cofre.');
    }
    void this.triggerEventAutoSave();
  }

  private handleDepositAllResourcesToActiveChest(): void {
    if (!this.activeChestId) return;
    const chest = this.chestStorages.get(this.activeChestId);
    if (!chest) return;

    const res = depositResourcesFromBagToChest(this.equipmentState, chest);
    if (res.movedTotal > 0) {
      this.chestStorages.set(this.activeChestId, res.chest);
      this.commitEquipmentState(res.equipment);
      getAudioEngine().playSfx('sfx_item_soltar');
      this.chestModal.setNotice(
        res.message ?? `Guardaste ${res.movedTotal} unidades de recursos en el cofre.`
      );
      void this.triggerEventAutoSave();
    } else {
      getAudioEngine().playSfx('sfx_item_error');
      this.chestModal.setNotice(
        res.message ?? 'No hay recursos ni cosechas pendientes para guardar en el cofre.'
      );
    }
  }

  private handleSortActiveChest(): void {
    if (!this.activeChestId) return;
    const chest = this.chestStorages.get(this.activeChestId);
    if (!chest) return;

    const sorted = sortAndCompactChest(chest);
    this.chestStorages.set(this.activeChestId, sorted);
    getAudioEngine().playSfx('sfx_item_soltar');
    this.chestModal.setNotice('Cofre ordenado y stacks compactados.');
    this.chestModal.refresh();
    void this.triggerEventAutoSave();
  }

  private stopActiveHarvestLoop(): void {
    if (this.activeHarvestLoop) {
      window.clearTimeout(this.activeHarvestLoop.timerId);
      this.activeHarvestLoop = null;
    }
  }

  private startHarvestInteraction(object: PlacedObject): void {
    this.stopActiveHarvestLoop();
    const config = getObjectInteractivityConfig(object.assetId);
    if (!config || config.mode !== 'harvestable') {
      this.showToast('Este objeto no es recolectable.', 'warning');
      return;
    }

    const resolved = resolveHarvestTool(this.equipmentState, config);
    if (!resolved.ok) {
      this.showToast(resolved.reason ?? 'No tienes la herramienta adecuada.', 'warning');
      return;
    }

    if (resolved.bagIndexToAutoEquip !== null) {
      const equippedOutcome = equipItemFromBag(this.equipmentState, resolved.bagIndexToAutoEquip);
      if (equippedOutcome.changed) {
        this.commitEquipmentState(equippedOutcome.state);
        if (resolved.toolItem) {
          this.showToast(`${resolved.toolItem.icon} Equipaste ${resolved.toolItem.name}`);
        }
      }
    }

    this.viewport.walkToObjectAndRun(object, () => {
      if (this.disposed) return;
      this.executeHarvestStep(object.uid);
    });
  }

  private executeHarvestStep(uid: string): void {
    if (this.disposed || this.viewport.isPaused()) {
      this.stopActiveHarvestLoop();
      return;
    }

    const object = this.viewport.getObjectByUid(uid);
    if (!object) {
      this.stopActiveHarvestLoop();
      return;
    }

    const config = getObjectInteractivityConfig(object.assetId);
    if (!config || config.mode !== 'harvestable') {
      this.stopActiveHarvestLoop();
      return;
    }

    const resolved = resolveHarvestTool(this.equipmentState, config);
    if (!resolved.ok) {
      this.stopActiveHarvestLoop();
      this.showToast(resolved.reason ?? 'Falta herramienta para continuar.', 'warning');
      return;
    }

    const center = this.viewport.getObjectWorldCenter(object);
    this.viewport.faceWorldPoint(center.x, center.z);
    this.viewport.notifyPlayerAction();

    const outcome = applyHarvestHit(this.objectHealthMap, uid, config, resolved.attackDamage);
    this.viewport.triggerObjectHitFeedback(uid, center.x, center.z);
    const hitSfx = resolveObjectActionSfx(
      config,
      'onHitSfx',
      resolveHarvestHitSfxId(object.assetId, config.requiredToolKind)
    );
    if (hitSfx) getAudioEngine().playSfx(hitSfx);

    if (!outcome.destroyed) {
      const intervalMs = Math.max(180, Math.round(1000 / Math.max(0.1, resolved.hitsPerSecond)));
      const timerId = window.setTimeout(() => {
        this.activeHarvestLoop = null;
        this.executeHarvestStep(uid);
      }, intervalMs);
      this.activeHarvestLoop = { uid, timerId };
      return;
    }

    // Objeto talado / recolectado completamente
    const destroySfx = resolveObjectActionSfx(config, 'onDestroySfx', 'sfx_tala_caida');
    if (destroySfx) getAudioEngine().playSfx(destroySfx);
    this.stopActiveHarvestLoop();
    this.removedObjectIds.add(uid);
    this.placedReplacementObjects = this.placedReplacementObjects.filter((o) => o.id !== uid);

    const replacementAssetId =
      config.regrowth?.enabled && !outcome.leaveAssetId ? 'res-stump' : outcome.leaveAssetId;
    const replacement = this.viewport.removeObjectFromScene(uid, replacementAssetId);
    if (replacement) {
      this.placedReplacementObjects.push({
        id: replacement.uid,
        assetId: replacement.assetId,
        x: replacement.x,
        y: replacement.y,
      });

      if (config.regrowth?.enabled) {
        const nowMs = Date.now();
        const regrowEntry = createRegrowingObjectState({
          originalUid: uid,
          placeholderUid: replacement.uid,
          originalAssetId: object.assetId,
          originalX: object.x,
          originalY: object.y,
          originalRotation: object.rotation,
          stumpX: replacement.x,
          stumpY: replacement.y,
          regrowth: config.regrowth,
          felledAtMs: nowMs,
        });
        this.regrowingNodes.set(replacement.uid, regrowEntry);
        this.viewport.syncRegrowingNodes(this.regrowingNodes, nowMs);
      }
    }

    let nextEquipment = this.equipmentState;
    const lootSummaryParts: string[] = [];
    let overflowNotice: string | null = null;
    for (const drop of outcome.drops) {
      const added = addItemToBag(nextEquipment, drop.itemId, drop.qty);
      nextEquipment = added.state;
      if (added.added > 0) {
        lootSummaryParts.push(`+${added.added} ${drop.itemIcon} ${drop.itemName}`);
      }
      if (added.overflow > 0 && added.message) {
        overflowNotice = added.message;
      }
    }
    this.commitEquipmentState(nextEquipment);

    if (lootSummaryParts.length > 0) {
      const lootText = lootSummaryParts.join(' · ');
      this.spawnFloatingFeedback(center.x, 1.35, center.z, lootText, 'loot');
      this.showToast(overflowNotice ? `${lootText} (${overflowNotice})` : `Obtenido: ${lootText}`);
    } else if (overflowNotice) {
      this.showToast(overflowNotice, 'warning');
    }

    void this.triggerEventAutoSave();
  }

  private executePlantSeed(object: PlacedObject, seedItemId: string): void {
    const plotKey = makeFarmPlotKey(object.x, object.y);
    if (this.farmPlots.has(plotKey)) {
      this.showToast('Esta parcela ya tiene un cultivo sembrado.', 'warning');
      return;
    }

    const seedDef = getGameplayItemById(seedItemId);
    if (!seedDef?.cropProfile) {
      this.showToast('Semilla no válida.', 'warning');
      return;
    }

    const consumed = consumeItemFromBag(this.equipmentState, seedItemId, 1);
    if (!consumed.consumed) {
      this.showToast('No te quedan esas semillas en la bolsa.', 'warning');
      return;
    }

    const nowMs = Date.now();
    this.commitEquipmentState(consumed.state);
    this.farmPlots.set(plotKey, createPlantedFarmPlot(object.x, object.y, seedItemId, nowMs));
    this.viewport.syncFarmPlots(this.farmPlots, nowMs);
    this.viewport.notifyPlayerAction();
    const plantSfx = resolveObjectActionSfx(
      getObjectInteractivityConfig(object.assetId),
      'onPlantSfx',
      'sfx_sembrar'
    );
    if (plantSfx) getAudioEngine().playSfx(plantSfx);

    const center = this.viewport.getObjectWorldCenter(object);
    this.spawnFloatingFeedback(center.x, 0.85, center.z, `🌱 ${seedDef.name}`, 'farm');
    this.showToast(`🌱 Plantaste ${seedDef.name}. ¡Regala (💧) para iniciar su crecimiento!`);
    void this.triggerEventAutoSave();
  }

  private executeWaterCrop(object: PlacedObject): void {
    const plotKey = makeFarmPlotKey(object.x, object.y);
    const existing = this.farmPlots.get(plotKey);
    if (!existing) return;

    const nowMs = Date.now();
    const watered = waterFarmPlot(existing, nowMs);
    this.farmPlots.set(plotKey, watered);
    this.viewport.syncFarmPlots(this.farmPlots, nowMs);
    this.viewport.notifyPlayerAction();
    const waterSfx = resolveObjectActionSfx(
      getObjectInteractivityConfig(object.assetId),
      'onWaterSfx',
      'sfx_regar'
    );
    if (waterSfx) getAudioEngine().playSfx(waterSfx);

    const center = this.viewport.getObjectWorldCenter(object);
    this.viewport.triggerObjectHitFeedback(object.uid, center.x, center.z);
    this.spawnFloatingFeedback(center.x, 0.9, center.z, '💧 Regado', 'water');
    this.showToast('💧 Parcela regada. El cultivo está creciendo.');
    void this.triggerEventAutoSave();
  }

  private executeHarvestCrop(object: PlacedObject): void {
    const plotKey = makeFarmPlotKey(object.x, object.y);
    const existing = this.farmPlots.get(plotKey);
    if (!existing) return;

    const nowMs = Date.now();
    const result = harvestFarmPlot(existing, nowMs);
    if (!result) {
      this.showToast('El cultivo todavía no está listo para cosechar.', 'warning');
      return;
    }

    const added = addItemToBag(this.equipmentState, result.itemId, result.qty);
    if (added.added === 0) {
      this.showToast(added.message ?? 'Tu bolsa está llena.', 'warning');
      return;
    }

    this.commitEquipmentState(added.state);
    if (result.nextPlot) {
      this.farmPlots.set(plotKey, result.nextPlot);
    } else {
      this.farmPlots.delete(plotKey);
    }
    this.viewport.syncFarmPlots(this.farmPlots, nowMs);
    this.viewport.notifyPlayerAction();
    const harvestSfx = resolveObjectActionSfx(
      getObjectInteractivityConfig(object.assetId),
      'onHarvestSfx',
      'sfx_cosechar'
    );
    if (harvestSfx) getAudioEngine().playSfx(harvestSfx);

    const center = this.viewport.getObjectWorldCenter(object);
    const lootText = `+${added.added} ${result.itemIcon} ${result.itemName}`;
    this.spawnFloatingFeedback(center.x, 1.05, center.z, lootText, 'loot');
    this.showToast(
      result.regrew
        ? `🧺 Cosechaste ${lootText} (la planta rebrotará al regarla).`
        : `🧺 Cosechaste ${lootText}.`
    );
    void this.triggerEventAutoSave();
  }

  private executeClearCrop(object: PlacedObject): void {
    const plotKey = makeFarmPlotKey(object.x, object.y);
    if (!this.farmPlots.delete(plotKey)) return;
    this.viewport.syncFarmPlots(this.farmPlots, Date.now());
    this.showToast('🗑 Cultivo retirado. La parcela volvió a quedar libre.');
    void this.triggerEventAutoSave();
  }

  /**
   * Reloj unificado de entidades con estado temporal (`WorldClock`):
   * actualiza determinísticamente cultivos, rebrotes de árboles y cualquier futura entidad
   * basada en tiempo real (`Date.now()`), sincronizando capas 3D y colisiones en vivo.
   */
  private stepLiveWorldEntities(nowMs: number = Date.now()): void {
    if (this.disposed) return;

    if (this.farmPlots.size > 0) {
      for (const [key, plot] of this.farmPlots.entries()) {
        this.farmPlots.set(key, advanceFarmPlot(plot, nowMs));
      }
      this.viewport.syncFarmPlots(this.farmPlots, nowMs);
    }

    if (this.regrowingNodes.size > 0) {
      const maturedEntries: RegrowingObjectRuntimeState[] = [];
      for (const entry of this.regrowingNodes.values()) {
        const info = inspectRegrowingObject(entry, nowMs);
        if (info.stage === 'adult') {
          maturedEntries.push(entry);
        }
      }

      if (maturedEntries.length > 0) {
        for (const entry of maturedEntries) {
          this.regrowingNodes.delete(entry.placeholderUid);
          this.removedObjectIds.delete(entry.originalUid);
          this.placedReplacementObjects = this.placedReplacementObjects.filter(
            (o) => o.id !== entry.placeholderUid
          );
          this.viewport.restoreRegrownObjectToScene(entry);
        }
        void this.triggerEventAutoSave();
      }
      this.viewport.syncRegrowingNodes(this.regrowingNodes, nowMs);
    }
  }

  private spawnFloatingFeedback(
    worldX: number,
    worldY: number,
    worldZ: number,
    text: string,
    tone: 'damage' | 'loot' | 'water' | 'farm'
  ): void {
    const screen = this.viewport.projectWorldToScreen(worldX, worldY, worldZ);
    if (!screen.visible) return;
    const el = document.createElement('div');
    el.className = `world-floating-text is-${tone}`;
    el.textContent = text;
    el.style.left = `${Math.round(screen.x)}px`;
    el.style.top = `${Math.round(screen.y)}px`;
    this.floatingFeedbackLayerEl.appendChild(el);
    window.setTimeout(() => {
      el.remove();
    }, 1150);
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

    if (this.pendingPortalConfirm) {
      if (source === 'escape') {
        this.rejectPortalConfirmModal();
      }
      return;
    }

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
    if (this.chestModal.isOpen()) {
      if (source === 'escape') {
        this.chestModal.close(true);
      }
      return;
    }
    if (this.gameMenu.handleEscape()) {
      return;
    }
    if (this.radialMenu.isOpen()) {
      this.hideInteractionMenu();
      return;
    }
    if (this.profileDrawer.isOpen()) {
      this.profileDrawer.close();
      return;
    }
    this.gameMenu.open('hub');
  }

  private setActiveScenePaused(paused: boolean): void {
    if (this.activeLocation === 'valley') {
      this.viewport.setPaused(paused);
    } else {
      this.viewport.setPaused(true);
      this.interiorViewport?.setPaused(paused);
    }
  }

  private isActiveScenePaused(): boolean {
    if (this.pendingPortalConfirm !== null) return true;
    if (this.activeLocation === 'valley') {
      return this.viewport.isPaused();
    }
    return this.gameMenu.isOpen() || this.isTransitioningLocation;
  }

  private syncValleyPortalPrompt(): void {
    const show =
      this.activeLocation === 'valley' &&
      this.nearTreeRefugeObj !== null &&
      !this.isTransitioningLocation &&
      !this.gameMenu.isOpen() &&
      this.pendingPortalConfirm === null;
    this.portalPromptEl.classList.toggle('hidden', !show);
  }

  private openPortalConfirmModal(config: {
    icon: string;
    title: string;
    message: string;
    onAccept: () => void;
    onReject: () => void;
  }): void {
    if (this.pendingPortalConfirm || this.isTransitioningLocation || this.disposed) return;
    this.hideInteractionMenu();
    this.stopActiveHarvestLoop();
    this.joystickController.reset();
    this.setActiveScenePaused(true);

    this.pendingPortalConfirm = {
      onAccept: config.onAccept,
      onReject: config.onReject,
    };
    this.portalModalIconEl.textContent = config.icon;
    this.portalModalTitleEl.textContent = config.title;
    this.portalModalMessageEl.textContent = config.message;
    this.portalModalEl.classList.remove('hidden');
    this.syncValleyPortalPrompt();
    getAudioEngine().playSfx('sfx_ui_click');
    this.portalModalAcceptBtn.focus();
  }

  private acceptPortalConfirmModal(): void {
    const pending = this.pendingPortalConfirm;
    if (!pending) return;
    this.pendingPortalConfirm = null;
    this.portalModalEl.classList.add('hidden');
    getAudioEngine().playSfx('sfx_ui_click');
    pending.onAccept();
  }

  private rejectPortalConfirmModal(): void {
    const pending = this.pendingPortalConfirm;
    if (!pending) return;
    this.pendingPortalConfirm = null;
    this.portalModalEl.classList.add('hidden');
    getAudioEngine().playSfx('sfx_ui_click');
    pending.onReject();
    if (!this.disposed && !this.gameMenu.isOpen() && !this.isTransitioningLocation) {
      this.setActiveScenePaused(false);
    }
    this.syncValleyPortalPrompt();
  }

  private promptEnterTreeRefuge(treeObj: PlacedObject): void {
    this.openPortalConfirmModal({
      icon: '🌳',
      title: 'Gran Árbol-Refugio',
      message: '¿Quieres entrar al interior del Gran Árbol-Refugio?',
      onAccept: () => {
        void this.enterTreeRefugeFromValley(treeObj);
      },
      onReject: () => {
        this.viewport.dismissTreeRefugeHollowPrompt(treeObj.uid);
      },
    });
  }

  private promptInteriorPortal(portal: InteriorPortal): void {
    this.openPortalConfirmModal({
      icon: portal.icon,
      title: portal.confirmTitle,
      message: portal.confirmMessage,
      onAccept: () => {
        void this.transitionToLocation(portal.targetLocation, portal.targetSpawnKey);
      },
      onReject: () => {
        this.interiorViewport?.dismissPortalPrompt(portal.id);
      },
    });
  }

  private resolveTreeRefugeVisualState(): TreeRefugeVisualState {
    if (this.lastEnteredTreeObj?.assetId === 'struct-tree-refuge-repaired') {
      return 'repaired';
    }
    return 'abandoned';
  }

  private async enterTreeRefugeFromValley(treeObj: PlacedObject): Promise<void> {
    this.lastEnteredTreeObj = treeObj;
    await this.transitionToLocation('arbol-refugio-copas', 'from-valley');
  }

  private async transitionToLocation(
    target: WorldSceneLocationId,
    spawnKey = 'default'
  ): Promise<void> {
    if (this.isTransitioningLocation || this.disposed) return;
    this.isTransitioningLocation = true;
    this.hideInteractionMenu();
    this.stopActiveHarvestLoop();
    this.portalPromptEl.classList.add('hidden');
    this.setActiveScenePaused(true);

    getAudioEngine().playSfx('sfx_paso_madera_01');
    this.sceneFadeEl.classList.add('is-opaque');
    await new Promise<void>((resolve) => window.setTimeout(resolve, 270));
    if (this.disposed) return;

    if (target === 'valley') {
      this.interiorViewport?.dispose();
      this.interiorViewport = null;
      this.interiorHostEl.classList.add('hidden');
      this.activeLocation = 'valley';
      this.viewport.setCanvasVisible(true);
      this.viewport.placePlayerAtTreeRefugeExit(this.lastEnteredTreeObj);
      this.updateMapHeader(this.activeMapName);
      this.viewport.setPaused(false);
    } else {
      const interiorMap = getInteriorMapById(target as InteriorMapId);
      const visualState = this.resolveTreeRefugeVisualState();
      this.viewport.setPaused(true);
      this.viewport.setCanvasVisible(false);
      this.interiorHostEl.classList.remove('hidden');
      this.activeLocation = target;

      if (this.interiorViewport) {
        this.interiorViewport.setMap(interiorMap, spawnKey, visualState);
        this.interiorViewport.setPaused(false);
      } else {
        this.interiorViewport = new InteriorSceneViewport({
          container: this.interiorHostEl,
          map: interiorMap,
          spawnKey,
          visualState,
          characterSpriteSheetUrl: this.characterProfile.spriteSheetUrl,
          playerName: this.characterProfile.name,
          showNameplate: this.worldUiSettingsStore.getSettings().showPlayerNameplate,
          onPortalActivate: (portal: InteriorPortal) => {
            this.promptInteriorPortal(portal);
          },
          onPauseToggle: () => {
            this.handleBookOrOverlayToggle('escape');
          },
          onNotify: (msg) => this.showToast(msg),
        });
      }
      this.updateMapHeader(interiorMap.name);
      this.showToast(`✦ ${interiorMap.name}`);
    }

    await new Promise<void>((resolve) => window.setTimeout(resolve, 75));
    if (this.disposed) return;
    this.sceneFadeEl.classList.remove('is-opaque');
    await new Promise<void>((resolve) => window.setTimeout(resolve, 300));
    this.isTransitioningLocation = false;
    this.syncValleyPortalPrompt();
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

    if (this.pendingPortalConfirm) {
      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.acceptPortalConfirmModal();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.rejectPortalConfirmModal();
      }
      return;
    }

    const bookToggleKey = resolveBookToggleKey(event);
    if (bookToggleKey === 'tab') {
      if (
        this.authRequiredModal.isOpen() ||
        this.connectionHealthModal.isOpen() ||
        this.chestModal.isOpen()
      ) {
        return;
      }
      event.preventDefault();
      this.handleBookOrOverlayToggle('tab');
      return;
    }

    if (this.chestModal.isOpen()) {
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const key = event.key.toLowerCase();
    if (
      key === 'e' &&
      this.activeLocation === 'valley' &&
      this.nearTreeRefugeObj &&
      !this.gameMenu.isOpen() &&
      !this.isTransitioningLocation
    ) {
      event.preventDefault();
      this.promptEnterTreeRefuge(this.nearTreeRefugeObj);
      return;
    }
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
