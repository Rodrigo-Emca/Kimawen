import * as THREE from 'three';
import { getAssetById, type AssetDefinition } from '../../assets/library';
import { pickFootstepSfxId, resolveFootstepSurface } from '../../core/audio';
import type { CharacterFaceRig } from '../../core/characters';
import type {
  FarmPlotRuntimeState,
  RegrowingObjectRuntimeState,
} from '../../core/gameplay';
import {
  findObjectsAt,
  getRotatedFootprint,
  type MapDocument,
  type PlacedObject,
} from '../../core/map-editor';
import type { SavedHomesteadPlacedObject } from '../../core/save';
import type { WorldCameraSettings } from '../../core/services/camera-settings';
import type { Vector2 } from '../../core/types';
import {
  buildObjectInteractionMenu,
  buildWorldCollisionMap,
  createInitialIdleEmoteState,
  createInitialJumpState,
  createInitialPlayerState,
  findApproachTileForObject,
  findFrontApproachForObject,
  findWorldPath,
  getSurfaceElevationAt,
  getValleyBoundaryMessage,
  isInteractiveWorldAsset,
  isPushingAgainstValleyBoundary,
  isTileWalkable,
  PLAYER_RUN_SPEED,
  PLAYER_WALK_SPEED,
  resetIdleEmoteState,
  stepIdleEmoteState,
  stepPlayerJump,
  stepPlayerState,
  triggerPlayerJump,
  type ActiveIdleEmoteKind,
  type IdleEmoteKind,
  type ObjectInteractionMenu,
  type PlayerIdleEmoteState,
  type PlayerJumpState,
  type PlayerState,
  type Waypoint,
  type WorldCollisionMap,
} from '../../core/world';
import { getAudioEngine } from '../../platform/audio';
import { getCameraPanBasis } from '../editor/camera-math';
import { PixelMaterialPalette } from '../editor/pixel-textures';
import { PropsRenderLayer } from '../editor/props-layer';
import { TerrainMeshLayer } from '../editor/terrain-mesh';
import { EditorTextureCache } from '../editor/texture-cache';
import { WorldDustParticles } from './dust-particles';
import { FarmCropsRenderLayer } from './farm-crops-layer';
import { WorldFollowCamera, type WorldCameraSnapshot } from './follow-camera';
import { PlayerCharacterMesh } from './player-mesh';
import { TreeRegrowthRenderLayer } from './tree-regrowth-layer';
import { WorldHorizonLayer } from './world-horizon-layer';

const SUN_OFFSET = new THREE.Vector3(27, 26, 5);
const CLICK_MAX_DRAG_PX = 6;
const HOLD_MOVE_DELAY_MS = 170;
const HOLD_STOP_RADIUS = 0.24;
const WAYPOINT_ARRIVAL_DIST = 0.2;

export interface WorldObjectInteractEvent {
  menu: ObjectInteractionMenu;
  clientX: number;
  clientY: number;
}

export interface WorldViewportOptions {
  container: HTMLElement;
  map: MapDocument;
  characterSpriteSheetUrl?: string;
  characterFaceRig?: CharacterFaceRig;
  playerName?: string | null;
  showNameplate?: boolean;
  initialPlayerPosition?: { x: number; z: number; facingRad?: number } | null;
  cameraSettings?: Readonly<WorldCameraSettings>;
  onCameraChange?: (snapshot: WorldCameraSnapshot) => void;
  onPauseToggle?: () => void;
  onPlayerInteract?: (event: { clientX: number; clientY: number }) => void;
  buildMenuForObject?: (asset: AssetDefinition, object: PlacedObject) => ObjectInteractionMenu;
  onObjectInteract?: (event: WorldObjectInteractEvent) => void;
  onDismissInteraction?: () => void;
  onCancelPendingAction?: () => void;
  onNavigationBlocked?: (message: string) => void;
  /** Se dispara cuando el jugador entra o sale del área cercana al hueco de entrada del Gran Árbol-Refugio. */
  onTreeRefugeProximityChange?: (near: boolean, treeObject: PlacedObject | null) => void;
  /** Se dispara cuando el jugador se acerca justo al umbral del hueco base del Gran Árbol-Refugio para preguntar si desea entrar. */
  onTreeRefugeHollowEnter?: (treeObject: PlacedObject) => void;
  /**
   * Reloj unificado de entidades con estado temporal (cultivos, rebrotes de árboles, etc.):
   * se invoca desde el bucle de render cada ~250 ms reales sin quedar bloqueado por pausa.
   */
  onWorldClockTick?: (nowMs: number) => void;
}

/**
 * Escena HD-2D jugable de Kimawen en Three.js (sin herramientas del Editor de Mapas).
 * Soporta movimiento manual (`WASD`/Flechas + Joystick táctil), caminata automática con
 * clic izquierdo (A* + `Shift` para correr durante la ruta), diagnóstico de obstáculos
 * e interacción contextual estilo Los Sims al hacer clic en objetos del entorno.
 */
export class WorldViewport {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly textureCache: EditorTextureCache;
  private readonly pixelPalette: PixelMaterialPalette;
  private readonly terrainLayer: TerrainMeshLayer;
  private readonly horizonLayer: WorldHorizonLayer;
  private readonly propsLayer: PropsRenderLayer;
  private readonly farmCropsLayer: FarmCropsRenderLayer;
  private readonly treeRegrowthLayer: TreeRegrowthRenderLayer;
  private readonly playerMesh: PlayerCharacterMesh;
  private readonly dustParticles: WorldDustParticles;
  private readonly followCamera: WorldFollowCamera;
  private readonly resizeObserver: ResizeObserver;

  private readonly destinationGroup = new THREE.Group();
  private readonly destinationOuterRing: THREE.Mesh;
  private readonly destinationInnerDot: THREE.Mesh;
  private readonly destinationGeometries: THREE.BufferGeometry[] = [];
  private readonly destinationMaterials: THREE.Material[] = [];

  private readonly onPauseToggle?: () => void;
  private readonly onPlayerInteract?: (event: { clientX: number; clientY: number }) => void;
  private readonly buildMenuForObject?: (
    asset: AssetDefinition,
    object: PlacedObject
  ) => ObjectInteractionMenu;
  private readonly onObjectInteract?: (event: WorldObjectInteractEvent) => void;
  private readonly onDismissInteraction?: () => void;
  private readonly onCancelPendingAction?: () => void;
  private readonly onNavigationBlocked?: (message: string) => void;
  private readonly onTreeRefugeProximityChange?: (
    near: boolean,
    treeObject: PlacedObject | null
  ) => void;
  private readonly onTreeRefugeHollowEnter?: (treeObject: PlacedObject) => void;
  private readonly onWorldClockTick?: (nowMs: number) => void;
  private lastWorldClockTickMs = 0;
  private nearTreeRefugeUid: string | null = null;
  private suppressedHollowUid: string | null = null;
  private hollowPushSec = 0;

  private map: MapDocument;
  private objectByUid = new Map<string, PlacedObject>();
  private collisionMap: WorldCollisionMap;
  private playerState: PlayerState;
  private jumpState: PlayerJumpState = createInitialJumpState();
  private idleEmoteState: PlayerIdleEmoteState = createInitialIdleEmoteState();
  private sprintDustTimer = 0;
  private footstepTimer = 0;
  private footstepIndex = 0;
  private lastEmoteSoundKind: IdleEmoteKind = 'none';

  private readonly keysPressed = new Set<string>();
  private joystickVector: Vector2 = { x: 0, y: 0 };
  private autoPath: Waypoint[] = [];
  private autoGoal: Waypoint | null = null;
  private pendingArrivalAction: { faceX: number; faceZ: number; onArrive: () => void } | null =
    null;
  private objectHitShakes = new Map<
    string,
    { node: THREE.Object3D; baseX: number; baseZ: number; elapsed: number; duration: number }
  >();
  private playerSwingAnim: {
    dirX: number;
    dirZ: number;
    elapsed: number;
    duration: number;
  } | null = null;
  private lastAutoDist = Infinity;
  private autoStallTimer = 0;
  private boundaryPushSec = 0;
  private lastBoundaryWarningSec = -10;
  private boundaryWarningIndex = 0;

  private leftPointerDown: {
    startX: number;
    startY: number;
    curX: number;
    curY: number;
    pointerId: number;
    downAtMs: number;
    startedOnObject: boolean;
    isHoldMoving: boolean;
  } | null = null;
  private hoveredInteractiveUid: string | null = null;
  private focusedInteractionUid: string | null = null;
  private elapsedSec = 0;
  private paused = false;
  private disposed = false;
  private rafId: number | null = null;
  private lastTimestamp = 0;

  constructor(options: WorldViewportOptions) {
    this.container = options.container;
    this.map = options.map;
    this.onPauseToggle = options.onPauseToggle;
    this.onPlayerInteract = options.onPlayerInteract;
    this.buildMenuForObject = options.buildMenuForObject;
    this.onObjectInteract = options.onObjectInteract;
    this.onDismissInteraction = options.onDismissInteraction;
    this.onCancelPendingAction = options.onCancelPendingAction;
    this.onNavigationBlocked = options.onNavigationBlocked;
    this.onTreeRefugeProximityChange = options.onTreeRefugeProximityChange;
    this.onTreeRefugeHollowEnter = options.onTreeRefugeHollowEnter;
    this.onWorldClockTick = options.onWorldClockTick;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = 'world-viewport-canvas';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x4b6339);

    const hemiLight = new THREE.HemisphereLight(0xffe8c4, 0x62506c, 0.78);
    this.scene.add(hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffd79e, 0.78);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 110;
    const shadowExtent = 26;
    this.sunLight.shadow.camera.left = -shadowExtent;
    this.sunLight.shadow.camera.right = shadowExtent;
    this.sunLight.shadow.camera.top = shadowExtent;
    this.sunLight.shadow.camera.bottom = -shadowExtent;
    this.sunLight.shadow.bias = -0.0003;
    this.sunLight.shadow.normalBias = 0.012;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.textureCache = new EditorTextureCache(this.renderer.capabilities.getMaxAnisotropy());
    this.pixelPalette = new PixelMaterialPalette();
    this.terrainLayer = new TerrainMeshLayer(this.textureCache, this.pixelPalette, {
      hideOuterDioramaSkirt: true,
    });
    this.terrainLayer.setGridVisible(false);
    this.terrainLayer.setTriangleGridVisible(false);
    this.horizonLayer = new WorldHorizonLayer(this.textureCache, this.pixelPalette);

    this.propsLayer = new PropsRenderLayer(this.textureCache, this.pixelPalette);
    this.farmCropsLayer = new FarmCropsRenderLayer();
    this.treeRegrowthLayer = new TreeRegrowthRenderLayer();
    this.playerMesh = new PlayerCharacterMesh({
      spriteSheetUrl: options.characterSpriteSheetUrl,
      faceRig: options.characterFaceRig,
      playerName: options.playerName,
      showNameplate: options.showNameplate,
    });
    this.dustParticles = new WorldDustParticles();

    // Marcador cálido en el suelo para indicar el destino de la caminata automática
    const ringGeo = new THREE.RingGeometry(0.24, 0.34, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffdf8e,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const dotGeo = new THREE.CircleGeometry(0.11, 16);
    dotGeo.rotateX(-Math.PI / 2);
    const dotMat = new THREE.MeshBasicMaterial({
      color: 0xfff5d6,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.destinationGeometries.push(ringGeo, dotGeo);
    this.destinationMaterials.push(ringMat, dotMat);
    this.destinationOuterRing = new THREE.Mesh(ringGeo, ringMat);
    this.destinationInnerDot = new THREE.Mesh(dotGeo, dotMat);
    this.destinationGroup.add(this.destinationOuterRing, this.destinationInnerDot);
    this.destinationGroup.visible = false;

    this.scene.add(this.horizonLayer.group);
    this.scene.add(this.terrainLayer.group);
    this.scene.add(this.propsLayer.group);
    this.scene.add(this.farmCropsLayer.group);
    this.scene.add(this.treeRegrowthLayer.group);
    this.scene.add(this.destinationGroup);
    this.scene.add(this.dustParticles.group);
    this.scene.add(this.playerMesh.group);

    this.collisionMap = buildWorldCollisionMap(this.map);
    this.playerState = createInitialPlayerState(this.map, this.collisionMap);
    if (
      options.initialPlayerPosition &&
      Number.isFinite(options.initialPlayerPosition.x) &&
      Number.isFinite(options.initialPlayerPosition.z)
    ) {
      const rx = options.initialPlayerPosition.x;
      const rz = options.initialPlayerPosition.z;
      if (isTileWalkable(this.collisionMap, Math.floor(rx), Math.floor(rz))) {
        this.playerState = {
          ...this.playerState,
          x: rx,
          z: rz,
          y: getSurfaceElevationAt(this.collisionMap, rx, rz),
          facingRad:
            typeof options.initialPlayerPosition.facingRad === 'number' &&
            Number.isFinite(options.initialPlayerPosition.facingRad)
              ? options.initialPlayerPosition.facingRad
              : 0,
        };
      }
    }

    this.followCamera = new WorldFollowCamera({
      domElement: this.renderer.domElement,
      mapWidth: this.map.width,
      mapHeight: this.map.height,
      mapShape: this.map.shape,
      settings: options.cameraSettings,
      onCameraChange: options.onCameraChange,
    });

    this.rebuildSceneForCurrentMap();

    this.resize();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);

    this.bindEvents();
    options.onCameraChange?.(this.followCamera.getSnapshot());
    this.startLoop();
  }

  public getCanvasElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public getPlayerLocationSnapshot(): { x: number; z: number; facingRad: number } {
    return {
      x: Math.round(this.playerState.x * 100) / 100,
      z: Math.round(this.playerState.z * 100) / 100,
      facingRad: Math.round(this.playerState.facingRad * 1000) / 1000,
    };
  }

  public setMap(map: MapDocument): void {
    this.map = map;
    this.cancelAutoWalk();
    this.collisionMap = buildWorldCollisionMap(map);
    this.playerState = createInitialPlayerState(map, this.collisionMap);
    this.jumpState = createInitialJumpState();
    this.idleEmoteState = createInitialIdleEmoteState();
    this.followCamera.setMapBounds(map.width, map.height, map.shape);
    this.rebuildSceneForCurrentMap();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keysPressed.clear();
      this.joystickVector = { x: 0, y: 0 };
      this.leftPointerDown = null;
      this.clearHoverHighlight();
      this.playerMesh.setHovered(false);
      this.followCamera.cancelInteractions();
    }
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public setCanvasVisible(visible: boolean): void {
    this.renderer.domElement.style.display = visible ? 'block' : 'none';
  }

  /**
   * Coloca al personaje justo fuera del hueco base del Gran Árbol-Refugio al regresar al valle.
   */
  public placePlayerAtTreeRefugeExit(treeObject: PlacedObject | null): void {
    const targetTree =
      treeObject ??
      this.map.objects.find(
        (o) =>
          o.assetId === 'struct-tree-refuge-abandoned' ||
          o.assetId === 'struct-tree-refuge-repaired'
      ) ??
      null;
    if (!targetTree) return;

    const span = getRotatedFootprint(targetTree.footprint, targetTree.rotation);
    const exitX = targetTree.x + span.width * 0.5 + 0.85;
    const exitZ = targetTree.y + span.height * 0.5 + 0.85;
    this.suppressedHollowUid = targetTree.uid;
    this.hollowPushSec = 0;
    if (isTileWalkable(this.collisionMap, Math.floor(exitX), Math.floor(exitZ))) {
      this.cancelAutoWalk();
      this.playerState = {
        ...this.playerState,
        x: exitX,
        z: exitZ,
        y: getSurfaceElevationAt(this.collisionMap, exitX, exitZ),
        facingRad: Math.PI * 0.25,
        isMoving: false,
      };
      this.followCamera.snapTo(exitX, exitZ);
      this.playerMesh.syncFromState(
        this.playerState,
        0,
        this.followCamera.getYawRad(),
        this.jumpState,
        this.idleEmoteState
      );
    }
  }

  public dismissTreeRefugeHollowPrompt(treeUid?: string): void {
    if (treeUid) {
      this.suppressedHollowUid = treeUid;
    }
    this.hollowPushSec = 0;
    this.cancelAutoWalk();
    this.keysPressed.clear();
    this.joystickVector = { x: 0, y: 0 };
    this.leftPointerDown = null;
  }

  public setJoystickVector(vector: Vector2): void {
    this.joystickVector = vector;
  }

  public setCameraSettings(settings: Readonly<WorldCameraSettings>): void {
    this.followCamera.setSettings(settings);
  }

  public rotateCameraByStep(deltaDeg: number): void {
    this.followCamera.rotateByStep(deltaDeg);
  }

  public zoomIn(): void {
    this.followCamera.zoomByStep('in', 'button');
  }

  public zoomOut(): void {
    this.followCamera.zoomByStep('out', 'button');
  }

  public resetCamera(): void {
    this.followCamera.resetView();
  }

  public setCharacterSpriteSheet(url: string, faceRig?: CharacterFaceRig): void {
    this.playerMesh.setSpriteSheet(url, faceRig);
  }

  public setNameplateVisible(visible: boolean): void {
    this.playerMesh.setNameplateVisible(visible);
  }

  public notifyPlayerAction(): void {
    this.idleEmoteState = resetIdleEmoteState(this.idleEmoteState);
  }

  public playIdleEmote(kind: ActiveIdleEmoteKind): void {
    if (this.paused) return;
    this.cancelAutoWalk();
    this.idleEmoteState = {
      inactivitySec: 20,
      nextTriggerSec: 18,
      activeEmote: kind,
      emoteElapsedSec: 0,
      emoteDurationSec: 7.5,
      lastEmote: kind,
    };
    this.lastEmoteSoundKind = kind;
    if (kind === 'whistle') {
      getAudioEngine().playSfx('sfx_emote_silbido');
    }
  }

  /**
   * Dispara un pequeño salto cosmético (`Space`) si el personaje está en tierra y no en pausa.
   */
  public triggerJump(): void {
    if (this.paused) return;
    this.idleEmoteState = resetIdleEmoteState(this.idleEmoteState);
    const next = triggerPlayerJump(this.jumpState);
    if (next.justJumped) {
      this.jumpState = next;
      this.dustParticles.emitTakeoffPuff(this.playerState.x, this.playerState.y, this.playerState.z);
      getAudioEngine().playSfx('sfx_salto');
    }
  }

  public cancelAutoWalk(): void {
    this.autoPath = [];
    this.autoGoal = null;
    this.pendingArrivalAction = null;
    this.lastAutoDist = Infinity;
    this.autoStallTimer = 0;
    this.destinationGroup.visible = false;
  }

  public faceWorldPoint(targetX: number, targetZ: number): void {
    const dx = targetX - this.playerState.x;
    const dz = targetZ - this.playerState.z;
    if (Math.hypot(dx, dz) > 0.01) {
      this.playerState = {
        ...this.playerState,
        facingRad: Math.atan2(dx, dz),
      };
    }
  }

  public getObjectWorldCenter(object: PlacedObject): {
    x: number;
    y: number;
    z: number;
    height: number;
  } {
    const asset = getAssetById(object.assetId);
    const fp = asset
      ? getRotatedFootprint(asset.footprint, object.rotation)
      : { width: 1, height: 1 };
    return {
      x: object.x + fp.width * 0.5,
      y: 0,
      z: object.y + fp.height * 0.5,
      height: asset?.heightTiles ?? 1.4,
    };
  }

  /**
   * Acerca al jugador al borde del objeto si hace falta y ejecuta `onArrive` al llegar.
   */
  public walkToObjectAndRun(object: PlacedObject, onArrive: () => void): void {
    const center = this.getObjectWorldCenter(object);
    const asset = getAssetById(object.assetId);
    const fp = asset
      ? getRotatedFootprint(asset.footprint, object.rotation)
      : { width: 1, height: 1 };
    const reachRadius = Math.max(fp.width, fp.height) * 0.5 + 1.25;
    const dist = Math.hypot(center.x - this.playerState.x, center.z - this.playerState.z);

    if (dist <= reachRadius) {
      this.cancelAutoWalk();
      this.faceWorldPoint(center.x, center.z);
      onArrive();
      return;
    }

    const approach = findApproachTileForObject(
      this.map,
      this.collisionMap,
      object,
      this.playerState.x,
      this.playerState.z
    );
    if (!approach) {
      this.onNavigationBlocked?.('No es posible llegar ahí por ahora (Obstáculo: Camino bloqueado)');
      return;
    }
    const started = this.startAutoWalkTo(approach.x, approach.z);
    if (!started) {
      return;
    }
    if (this.autoPath.length > 0) {
      this.pendingArrivalAction = { faceX: center.x, faceZ: center.z, onArrive };
    } else {
      this.faceWorldPoint(center.x, center.z);
      onArrive();
    }
  }

  /**
   * Regla estricta de acceso frontal (cofres de almacenamiento y cofres de tesoro):
   * - Obliga al jugador a caminar y pararse directamente frente a la cara frontal del objeto.
   * - Si hay obstáculos impidiendo ponerse frente a él (aunque el jugador esté de costado o atrás),
   *   informa el obstáculo y NO ejecuta `onArrive`.
   */
  public walkToObjectFrontAndRun(object: PlacedObject, onArrive: () => void): void {
    const center = this.getObjectWorldCenter(object);
    const front = findFrontApproachForObject(
      this.map,
      this.collisionMap,
      object,
      this.playerState.x,
      this.playerState.z
    );

    if (!front.ok) {
      this.cancelAutoWalk();
      this.onNavigationBlocked?.(front.message);
      return;
    }

    if (front.alreadyInFront) {
      this.cancelAutoWalk();
      this.faceWorldPoint(center.x, center.z);
      onArrive();
      return;
    }

    this.autoPath = front.waypoints;
    this.autoGoal = front.waypoints[front.waypoints.length - 1] ?? front.waypoint;
    this.lastAutoDist = Infinity;
    this.autoStallTimer = 0;

    if (this.autoGoal) {
      const elev = getSurfaceElevationAt(this.collisionMap, this.autoGoal.x, this.autoGoal.z);
      this.destinationGroup.position.set(this.autoGoal.x, elev + 0.032, this.autoGoal.z);
      this.destinationGroup.visible = true;
    }

    if (this.autoPath.length > 0) {
      this.pendingArrivalAction = { faceX: center.x, faceZ: center.z, onArrive };
    } else {
      this.faceWorldPoint(center.x, center.z);
      onArrive();
    }
  }

  public getObjectByUid(uid: string): PlacedObject | undefined {
    return this.objectByUid.get(uid);
  }

  public applyHomesteadObjects(
    removedObjectIds: ReadonlySet<string>,
    placedObjects: readonly SavedHomesteadPlacedObject[]
  ): void {
    let changed = false;
    if (removedObjectIds.size > 0) {
      const before = this.map.objects.length;
      this.map.objects = this.map.objects.filter((obj) => !removedObjectIds.has(obj.uid));
      if (this.map.objects.length !== before) changed = true;
    }
    const existingUids = new Set(this.map.objects.map((o) => o.uid));
    for (const placed of placedObjects) {
      if (existingUids.has(placed.id) || removedObjectIds.has(placed.id)) continue;
      const asset = getAssetById(placed.assetId);
      if (!asset) continue;
      this.map.objects.push({
        uid: placed.id,
        assetId: placed.assetId,
        x: placed.x,
        y: placed.y,
        rotation: 0,
        footprint: { ...asset.footprint },
      });
      existingUids.add(placed.id);
      changed = true;
    }
    if (changed) {
      this.refreshMapObjectsInPlace();
    }
  }

  public removeObjectFromScene(
    uid: string,
    replacementAssetId?: string | null
  ): PlacedObject | null {
    const idx = this.map.objects.findIndex((o) => o.uid === uid);
    if (idx === -1) return null;
    const removed = this.map.objects[idx];
    this.map.objects.splice(idx, 1);

    let replacement: PlacedObject | null = null;
    if (replacementAssetId) {
      const repAsset = getAssetById(replacementAssetId);
      const oldAsset = getAssetById(removed.assetId);
      if (repAsset) {
        const oldFp = oldAsset
          ? getRotatedFootprint(oldAsset.footprint, removed.rotation)
          : { width: 1, height: 1 };
        const rx = removed.x + Math.floor((oldFp.width - repAsset.footprint.width) / 2);
        const ry = removed.y + Math.floor((oldFp.height - repAsset.footprint.height) / 2);
        const created: PlacedObject = {
          uid: `rep_${removed.uid}_${Date.now().toString(36)}`,
          assetId: repAsset.id,
          x: Math.max(0, Math.min(this.map.width - repAsset.footprint.width, rx)),
          y: Math.max(0, Math.min(this.map.height - repAsset.footprint.height, ry)),
          rotation: 0,
          footprint: { ...repAsset.footprint },
        };
        replacement = created;
        this.map.objects.push(created);
      }
    }

    this.refreshMapObjectsInPlace();
    return replacement;
  }

  public triggerObjectHitFeedback(uid: string, worldX: number, worldZ: number): void {
    this.dustParticles.emitLandingPuff(worldX, 0.16, worldZ);
    const dx = worldX - this.playerState.x;
    const dz = worldZ - this.playerState.z;
    const dist = Math.hypot(dx, dz) || 1;
    this.playerSwingAnim = {
      dirX: dx / dist,
      dirZ: dz / dist,
      elapsed: 0,
      duration: 0.22,
    };

    const node = this.propsLayer.getRenderedObjectNode(uid);
    if (!node) return;
    const existing = this.objectHitShakes.get(uid);
    const baseX = existing ? existing.baseX : node.position.x;
    const baseZ = existing ? existing.baseZ : node.position.z;
    this.objectHitShakes.set(uid, {
      node,
      baseX,
      baseZ,
      elapsed: 0,
      duration: 0.22,
    });
  }

  public syncFarmPlots(plots: ReadonlyMap<string, FarmPlotRuntimeState>, nowMs: number): void {
    this.farmCropsLayer.sync(plots, nowMs);
  }

  public syncRegrowingNodes(
    nodes: ReadonlyMap<string, RegrowingObjectRuntimeState>,
    nowMs: number
  ): void {
    const newlySprouted = this.treeRegrowthLayer.sync(nodes, nowMs);
    for (const pos of newlySprouted) {
      this.dustParticles.emitLandingPuff(pos.x, 0.45, pos.z);
    }
  }

  /**
   * Restaura un árbol/recurso a su forma adulta original al completar su ciclo de regeneración,
   * retirando el tocón marcador y reconstruyendo las colisiones y mallas en vivo.
   */
  public restoreRegrownObjectToScene(entry: RegrowingObjectRuntimeState): boolean {
    const originalAsset = getAssetById(entry.originalAssetId);
    if (!originalAsset) return false;

    this.map.objects = this.map.objects.filter(
      (o) => o.uid !== entry.placeholderUid && o.uid !== entry.originalUid
    );
    this.map.objects.push({
      uid: entry.originalUid,
      assetId: entry.originalAssetId,
      x: entry.originalX,
      y: entry.originalY,
      rotation: entry.originalRotation,
      footprint: { ...originalAsset.footprint },
    });
    this.refreshMapObjectsInPlace();
    this.dustParticles.emitLandingPuff(
      entry.originalX + originalAsset.footprint.width * 0.5,
      0.35,
      entry.originalY + originalAsset.footprint.height * 0.5
    );
    return true;
  }

  public setFocusedInteractionObject(uid: string | null): void {
    this.focusedInteractionUid = uid;
    if (uid !== null) {
      this.propsLayer.setHoveredObject(uid, 'select');
    } else {
      this.propsLayer.setHoveredObject(this.hoveredInteractiveUid, 'select');
    }
  }

  public getObjectScreenFocusPoint(
    object: PlacedObject
  ): { clientX: number; clientY: number } | null {
    const center = this.getObjectWorldCenter(object);
    const focusY = Math.min(0.95, Math.max(0.15, center.height * 0.36));
    const projected = this.projectWorldToScreen(center.x, focusY, center.z);
    if (!projected.visible) return null;
    const rect = this.container.getBoundingClientRect();
    return {
      clientX: rect.left + projected.x,
      clientY: rect.top + projected.y,
    };
  }

  public getPlayerScreenFocusPoint(): { clientX: number; clientY: number } | null {
    const projected = this.projectWorldToScreen(
      this.playerState.x,
      this.playerState.y + 0.72,
      this.playerState.z
    );
    if (!projected.visible) return null;
    const rect = this.container.getBoundingClientRect();
    return {
      clientX: rect.left + projected.x,
      clientY: rect.top + projected.y,
    };
  }

  public projectWorldToScreen(
    worldX: number,
    worldY: number,
    worldZ: number
  ): { x: number; y: number; visible: boolean } {
    const vec = new THREE.Vector3(worldX, worldY, worldZ);
    vec.project(this.followCamera.camera);
    const width = this.container.clientWidth || 1;
    const height = this.container.clientHeight || 1;
    return {
      x: (vec.x * 0.5 + 0.5) * width,
      y: (-vec.y * 0.5 + 0.5) * height,
      visible: vec.z >= -1 && vec.z <= 1,
    };
  }

  private refreshMapObjectsInPlace(): void {
    this.objectHitShakes.clear();
    this.objectByUid = new Map(this.map.objects.map((obj) => [obj.uid, obj]));
    this.collisionMap = buildWorldCollisionMap(this.map);
    this.clearHoverHighlight();
    this.propsLayer.rebuild(this.map);
    this.propsLayer.updateCameraYaw(this.followCamera.getYawRad());
  }

  /**
   * Inicia una caminata automática (A*) hasta el borde accesible más cercano de un objeto
   * (usado por la opción «Ir aquí» del menú contextual estilo Los Sims).
   */
  public walkToObject(object: PlacedObject): void {
    const approach = findApproachTileForObject(
      this.map,
      this.collisionMap,
      object,
      this.playerState.x,
      this.playerState.z
    );
    if (!approach) {
      this.onNavigationBlocked?.('No es posible llegar ahí por ahora (Obstáculo: Camino bloqueado)');
      return;
    }
    this.startAutoWalkTo(approach.x, approach.z);
  }

  public getPlayerTile(): { x: number; y: number } {
    return {
      x: Math.floor(this.playerState.x),
      y: Math.floor(this.playerState.z),
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.unbindEvents();
    this.resizeObserver.disconnect();
    this.followCamera.dispose();
    this.terrainLayer.dispose();
    this.horizonLayer.dispose();
    this.propsLayer.dispose();
    this.farmCropsLayer.dispose();
    this.treeRegrowthLayer.dispose();
    this.playerMesh.dispose();
    this.dustParticles.dispose();
    for (const geo of this.destinationGeometries) geo.dispose();
    for (const mat of this.destinationMaterials) mat.dispose();
    this.textureCache.dispose();
    this.pixelPalette.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private rebuildSceneForCurrentMap(): void {
    this.objectByUid = new Map(this.map.objects.map((obj) => [obj.uid, obj]));
    this.clearHoverHighlight();
    this.terrainLayer.rebuild(this.map);
    this.horizonLayer.rebuild(this.map);
    this.propsLayer.rebuild(this.map);
    this.followCamera.snapTo(this.playerState.x, this.playerState.z);
    const yawRad = this.followCamera.getYawRad();
    this.playerMesh.syncFromState(this.playerState, 0, yawRad);
    this.propsLayer.updateCameraYaw(yawRad);
    this.syncSunShadowFocus();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    this.renderer.domElement.addEventListener('pointerdown', this.handleCanvasPointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.handleCanvasPointerMove);
    this.renderer.domElement.addEventListener('pointerleave', this.handleCanvasPointerLeave);
    window.addEventListener('pointermove', this.handleWindowPointerMove);
    window.addEventListener('pointerup', this.handleWindowPointerUp);
    window.addEventListener('pointercancel', this.handleWindowPointerUp);
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.renderer.domElement.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.handleCanvasPointerMove);
    this.renderer.domElement.removeEventListener('pointerleave', this.handleCanvasPointerLeave);
    window.removeEventListener('pointermove', this.handleWindowPointerMove);
    window.removeEventListener('pointerup', this.handleWindowPointerUp);
    window.removeEventListener('pointercancel', this.handleWindowPointerUp);
  }

  private readonly handleWindowBlur = (): void => {
    this.keysPressed.clear();
    this.joystickVector = { x: 0, y: 0 };
    this.leftPointerDown = null;
    this.clearHoverHighlight();
    this.playerMesh.setHovered(false);
    this.followCamera.cancelInteractions();
  };

  private readonly handleCanvasPointerDown = (event: PointerEvent): void => {
    if (this.paused || event.button !== 0 || event.pointerType === 'touch') return;
    this.idleEmoteState = resetIdleEmoteState(this.idleEmoteState);
    const startedOnObject =
      this.isPointerOverPlayer(event.clientX, event.clientY) ||
      this.pickInteractiveObjectAt(event.clientX, event.clientY) !== null;
    this.leftPointerDown = {
      startX: event.clientX,
      startY: event.clientY,
      curX: event.clientX,
      curY: event.clientY,
      pointerId: event.pointerId,
      downAtMs: performance.now(),
      startedOnObject,
      isHoldMoving: false,
    };
  };

  private readonly handleWindowPointerMove = (event: PointerEvent): void => {
    if (!this.leftPointerDown || event.pointerId !== this.leftPointerDown.pointerId) return;
    this.leftPointerDown.curX = event.clientX;
    this.leftPointerDown.curY = event.clientY;

    if (!this.leftPointerDown.startedOnObject && !this.leftPointerDown.isHoldMoving) {
      const movedPx = Math.hypot(
        event.clientX - this.leftPointerDown.startX,
        event.clientY - this.leftPointerDown.startY
      );
      if (movedPx > CLICK_MAX_DRAG_PX) {
        this.activateHoldMove();
      }
    }
  };

  private activateHoldMove(): void {
    if (!this.leftPointerDown || this.leftPointerDown.isHoldMoving) return;
    this.leftPointerDown.isHoldMoving = true;
    this.cancelAutoWalk();
    this.clearHoverHighlight();
    this.onDismissInteraction?.();
  }

  private readonly handleCanvasPointerMove = (event: PointerEvent): void => {
    if (this.paused || event.pointerType === 'touch') return;
    // Si se está arrastrando con rueda o clic derecho, no cambiamos el cursor de hover
    if (event.buttons !== 0) return;

    const overPlayer = this.isPointerOverPlayer(event.clientX, event.clientY);
    const picked = overPlayer ? null : this.pickInteractiveObjectAt(event.clientX, event.clientY);
    const nextUid = picked ? picked.uid : null;
    if (nextUid !== this.hoveredInteractiveUid) {
      this.hoveredInteractiveUid = nextUid;
      if (this.focusedInteractionUid === null) {
        this.propsLayer.setHoveredObject(nextUid, 'select');
      }
    }
    this.renderer.domElement.style.cursor = overPlayer || nextUid ? 'pointer' : '';
    this.playerMesh.setHovered(overPlayer);
  };

  private isPointerOverPlayer(clientX: number, clientY: number): boolean {
    const raycaster = this.followCamera.createRaycasterFromScreen(clientX, clientY);
    if (!raycaster) return false;
    return raycaster.intersectObjects(this.playerMesh.getHoverTargetMeshes(), false).length > 0;
  }

  private readonly handleCanvasPointerLeave = (): void => {
    this.clearHoverHighlight();
    this.playerMesh.setHovered(false);
  };

  private readonly handleWindowPointerUp = (event: PointerEvent): void => {
    if (!this.leftPointerDown || event.pointerId !== this.leftPointerDown.pointerId) return;
    const state = this.leftPointerDown;
    this.leftPointerDown = null;

    if (state.isHoldMoving) {
      this.destinationGroup.visible = false;
      return;
    }

    if (this.paused) return;
    const movedPx = Math.hypot(event.clientX - state.startX, event.clientY - state.startY);
    if (movedPx > CLICK_MAX_DRAG_PX) return;

    this.handleSimpleLeftClick(event.clientX, event.clientY);
  };

  private handleSimpleLeftClick(clientX: number, clientY: number): void {
    // 0. ¿El clic tocó al personaje propio? -> Menú contextual estilo Los Sims («Mi Perfil», Bolsa, Gestos)
    if (this.isPointerOverPlayer(clientX, clientY)) {
      this.cancelAutoWalk();
      this.onPlayerInteract?.({ clientX, clientY });
      return;
    }

    // 1. ¿El clic tocó un objeto interactivo (árbol, cabaña, roca, huerta, muelle, etc.)?
    const interactiveObject = this.pickInteractiveObjectAt(clientX, clientY);
    if (interactiveObject) {
      const asset = getAssetById(interactiveObject.assetId);
      if (asset) {
        this.cancelAutoWalk();
        this.onCancelPendingAction?.();
        const menu = this.buildMenuForObject
          ? this.buildMenuForObject(asset, interactiveObject)
          : buildObjectInteractionMenu(asset, interactiveObject);
        this.onObjectInteract?.({ menu, clientX, clientY });
        return;
      }
    }

    // 2. Clic en el terreno: cerramos cualquier menú contextual y calculamos ruta automática A*
    this.onDismissInteraction?.();
    this.onCancelPendingAction?.();
    const ground = this.followCamera.screenToWorldGround(clientX, clientY);
    if (!ground) return;
    this.startAutoWalkTo(ground.x, ground.z);
  }

  private startAutoWalkTo(targetX: number, targetZ: number): boolean {
    const result = findWorldPath(
      this.map,
      this.collisionMap,
      this.playerState.x,
      this.playerState.z,
      targetX,
      targetZ
    );

    if (!result.ok) {
      this.cancelAutoWalk();
      if (result.obstacleLabel === 'Límite del valle') {
        const msg = getValleyBoundaryMessage(this.boundaryWarningIndex);
        this.boundaryWarningIndex += 1;
        this.lastBoundaryWarningSec = this.elapsedSec;
        this.onNavigationBlocked?.(msg);
      } else {
        this.onNavigationBlocked?.(result.message);
      }
      return false;
    }

    this.autoPath = result.waypoints;
    this.autoGoal = result.waypoints[result.waypoints.length - 1] ?? null;
    this.lastAutoDist = Infinity;
    this.autoStallTimer = 0;

    if (this.autoGoal) {
      const elev = getSurfaceElevationAt(this.collisionMap, this.autoGoal.x, this.autoGoal.z);
      this.destinationGroup.position.set(this.autoGoal.x, elev + 0.032, this.autoGoal.z);
      this.destinationGroup.visible = true;
    }
    return true;
  }

  private pickInteractiveObjectAt(clientX: number, clientY: number): PlacedObject | null {
    // 1. Raycast 3D directo (captura copas de árboles, techos de cabañas, cercas, rocas)
    const raycaster = this.followCamera.createRaycasterFromScreen(clientX, clientY);
    if (raycaster) {
      const uid = this.propsLayer.pickObjectUid(raycaster);
      if (uid) {
        const obj = this.objectByUid.get(uid);
        if (obj) {
          const asset = getAssetById(obj.assetId);
          if (asset && isInteractiveWorldAsset(asset)) {
            return obj;
          }
        }
      }
    }

    // 2. Respaldo sobre el tile del suelo (ideal para parcelas planas de huerta u objetos bajos)
    const ground = this.followCamera.screenToWorldGround(clientX, clientY);
    if (!ground) return null;
    const objectsAtTile = findObjectsAt(this.map, Math.floor(ground.x), Math.floor(ground.z));
    for (let i = objectsAtTile.length - 1; i >= 0; i -= 1) {
      const obj = objectsAtTile[i];
      const asset = getAssetById(obj.assetId);
      if (asset && isInteractiveWorldAsset(asset)) {
        return obj;
      }
    }
    return null;
  }

  private clearHoverHighlight(): void {
    if (this.hoveredInteractiveUid !== null) {
      this.hoveredInteractiveUid = null;
      if (this.focusedInteractionUid === null) {
        this.propsLayer.setHoveredObject(null);
      }
      if (this.renderer.domElement.style.cursor === 'pointer') {
        this.renderer.domElement.style.cursor = '';
      }
    }
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      event.preventDefault();
      this.onPauseToggle?.();
      return;
    }

    if (this.paused) return;

    const code = event.code;
    if (code === 'Space') {
      event.preventDefault();
      this.triggerJump();
      return;
    }

    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ShiftLeft' ||
      code === 'ShiftRight'
    ) {
      event.preventDefault();
      this.keysPressed.add(code);
      return;
    }

    if (code === 'KeyR' && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      this.followCamera.resetView();
      return;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keysPressed.delete(event.code);
  };

  private readManualMovementInput(): { forward: number; right: number; sprint: boolean } {
    let forward = 0;
    let right = 0;

    if (this.keysPressed.has('KeyW') || this.keysPressed.has('ArrowUp')) forward += 1;
    if (this.keysPressed.has('KeyS') || this.keysPressed.has('ArrowDown')) forward -= 1;
    if (this.keysPressed.has('KeyD') || this.keysPressed.has('ArrowRight')) right += 1;
    if (this.keysPressed.has('KeyA') || this.keysPressed.has('ArrowLeft')) right -= 1;

    if (Math.hypot(this.joystickVector.x, this.joystickVector.y) > 0.01) {
      right += this.joystickVector.x;
      forward += -this.joystickVector.y;
    }

    const sprint =
      this.keysPressed.has('ShiftLeft') || this.keysPressed.has('ShiftRight');

    return { forward, right, sprint };
  }

  private computeHoldCursorInput(
    cameraYawRad: number,
    sprint: boolean
  ): { forward: number; right: number; sprint: boolean } {
    if (!this.leftPointerDown || !this.leftPointerDown.isHoldMoving) {
      return { forward: 0, right: 0, sprint: false };
    }

    const ground = this.followCamera.screenToWorldGround(
      this.leftPointerDown.curX,
      this.leftPointerDown.curY
    );
    if (!ground) {
      this.destinationGroup.visible = false;
      return { forward: 0, right: 0, sprint: false };
    }

    const clampedX = Math.max(0.5, Math.min(this.map.width - 0.5, ground.x));
    const clampedZ = Math.max(0.5, Math.min(this.map.height - 0.5, ground.z));
    const elev = getSurfaceElevationAt(this.collisionMap, clampedX, clampedZ);
    this.destinationGroup.position.set(clampedX, elev + 0.032, clampedZ);
    this.destinationGroup.visible = true;

    const dx = clampedX - this.playerState.x;
    const dz = clampedZ - this.playerState.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= HOLD_STOP_RADIUS) {
      return { forward: 0, right: 0, sprint: false };
    }

    const dirX = dx / dist;
    const dirZ = dz / dist;
    const sinYaw = Math.sin(cameraYawRad);
    const cosYaw = Math.cos(cameraYawRad);

    return {
      forward: -sinYaw * dirX - cosYaw * dirZ,
      right: cosYaw * dirX - sinYaw * dirZ,
      sprint,
    };
  }

  private computeAutoWalkInput(
    cameraYawRad: number,
    sprint: boolean,
    dtSec: number
  ): { forward: number; right: number; sprint: boolean } {
    while (this.autoPath.length > 0) {
      const target = this.autoPath[0];
      const dx = target.x - this.playerState.x;
      const dz = target.z - this.playerState.z;
      const dist = Math.hypot(dx, dz);

      if (dist <= WAYPOINT_ARRIVAL_DIST) {
        this.autoPath.shift();
        this.lastAutoDist = Infinity;
        this.autoStallTimer = 0;
        continue;
      }

      // Protección ante un bloqueo inesperado durante el trayecto
      if (dist >= this.lastAutoDist - 0.002) {
        this.autoStallTimer += dtSec;
        if (this.autoStallTimer > 0.55) {
          this.cancelAutoWalk();
          return { forward: 0, right: 0, sprint: false };
        }
      } else {
        this.autoStallTimer = 0;
      }
      this.lastAutoDist = dist;

      // Convertimos la dirección de mundo (dx, dz) a la base relativa de la cámara
      const dirX = dx / dist;
      const dirZ = dz / dist;
      const sinYaw = Math.sin(cameraYawRad);
      const cosYaw = Math.cos(cameraYawRad);

      const forward = -sinYaw * dirX - cosYaw * dirZ;
      const right = cosYaw * dirX - sinYaw * dirZ;
      return { forward, right, sprint };
    }

    // Llegamos al destino
    const arrival = this.pendingArrivalAction;
    this.cancelAutoWalk();
    if (arrival) {
      this.faceWorldPoint(arrival.faceX, arrival.faceZ);
      arrival.onArrive();
    }
    return { forward: 0, right: 0, sprint: false };
  }

  private syncSunShadowFocus(): void {
    const focus = this.followCamera.getTargetPosition();
    this.sunLight.target.position.set(focus.x, 0, focus.z);
    this.sunLight.position.set(
      focus.x + SUN_OFFSET.x,
      SUN_OFFSET.y,
      focus.z + SUN_OFFSET.z
    );
    this.sunLight.target.updateMatrixWorld();
  }

  private checkTreeRefugeEntranceProximity(
    wishDirX: number,
    wishDirZ: number,
    dtSec: number
  ): void {
    if (!this.onTreeRefugeProximityChange && !this.onTreeRefugeHollowEnter) return;
    let matched: PlacedObject | null = null;
    let matchedDist = Infinity;
    let matchedTrunkX = 0;
    let matchedTrunkZ = 0;
    let suppressedDist = Infinity;

    for (const obj of this.map.objects) {
      if (
        obj.assetId !== 'struct-tree-refuge-abandoned' &&
        obj.assetId !== 'struct-tree-refuge-repaired'
      ) {
        continue;
      }
      const span = getRotatedFootprint(obj.footprint, obj.rotation);
      const baseX = obj.x + span.width * 0.5;
      const baseZ = obj.y + span.height * 0.5;
      // Posición exacta justo frente al hueco oscuro de la base del árbol
      const hollowX = baseX + 0.65;
      const hollowZ = baseZ + 0.65;
      const dist = Math.hypot(this.playerState.x - hollowX, this.playerState.z - hollowZ);
      if (obj.uid === this.suppressedHollowUid) {
        suppressedDist = dist;
      }
      if (dist <= 1.15 && dist < matchedDist) {
        matched = obj;
        matchedDist = dist;
        matchedTrunkX = baseX - 0.55;
        matchedTrunkZ = baseZ - 0.55;
      }
    }

    if (this.suppressedHollowUid && suppressedDist > 1.05) {
      this.suppressedHollowUid = null;
    }

    const nextUid = matched?.uid ?? null;
    if (nextUid !== this.nearTreeRefugeUid) {
      this.nearTreeRefugeUid = nextUid;
      this.onTreeRefugeProximityChange?.(matched !== null, matched);
    }

    // Solo dispara el modal si el jugador está justo frente al agujero (`<= 0.62` tiles)
    // e intenta avanzar activamente hacia adentro (con W/teclas o arrastrando con el mouse).
    const wishLen = Math.hypot(wishDirX, wishDirZ);
    if (
      matched &&
      matchedDist <= 0.62 &&
      wishLen > 0.05 &&
      this.onTreeRefugeHollowEnter &&
      matched.uid !== this.suppressedHollowUid &&
      !this.pendingArrivalAction
    ) {
      const toX = matchedTrunkX - this.playerState.x;
      const toZ = matchedTrunkZ - this.playerState.z;
      const toLen = Math.hypot(toX, toZ) || 1;
      const pushDot = (wishDirX / wishLen) * (toX / toLen) + (wishDirZ / wishLen) * (toZ / toLen);
      if (pushDot > 0.35) {
        this.hollowPushSec += dtSec;
        if (this.hollowPushSec >= 0.12) {
          this.hollowPushSec = 0;
          this.suppressedHollowUid = matched.uid;
          this.cancelAutoWalk();
          this.keysPressed.clear();
          this.leftPointerDown = null;
          this.onTreeRefugeHollowEnter(matched);
        }
        return;
      }
    }

    this.hollowPushSec = 0;
  }

  private resize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height, false);
    this.followCamera.setAspect(width, height);
  }

  private startLoop(): void {
    const tick = (timestamp: number): void => {
      if (this.disposed) return;
      const dtSec =
        this.lastTimestamp === 0 ? 0.016 : Math.min((timestamp - this.lastTimestamp) / 1000, 0.1);
      this.lastTimestamp = timestamp;
      this.elapsedSec += dtSec;

      if (!this.paused) {
        // Si mantiene presionado clic izquierdo sobre terreno por >170ms, activa seguimiento continuo
        if (
          this.leftPointerDown &&
          !this.leftPointerDown.startedOnObject &&
          !this.leftPointerDown.isHoldMoving &&
          performance.now() - this.leftPointerDown.downAtMs >= HOLD_MOVE_DELAY_MS
        ) {
          this.activateHoldMove();
        }

        const manual = this.readManualMovementInput();
        const hasManualMove = Math.hypot(manual.right, manual.forward) > 0.01;
        let activeInput = manual;

        if (hasManualMove) {
          if (this.autoPath.length > 0) {
            this.cancelAutoWalk();
          }
          if (this.leftPointerDown?.isHoldMoving) {
            this.destinationGroup.visible = false;
          }
          this.onDismissInteraction?.();
          this.onCancelPendingAction?.();
        } else if (this.leftPointerDown?.isHoldMoving) {
          activeInput = this.computeHoldCursorInput(
            this.followCamera.getYawRad(),
            manual.sprint
          );
        } else if (this.autoPath.length > 0) {
          // Shift también permite correr durante la caminata automática
          activeInput = this.computeAutoWalkInput(
            this.followCamera.getYawRad(),
            manual.sprint,
            dtSec
          );
        }

        const prevX = this.playerState.x;
        const prevZ = this.playerState.z;
        const moveYaw = this.followCamera.getYawRad();

        this.playerState = stepPlayerState(
          this.playerState,
          activeInput,
          moveYaw,
          dtSec,
          this.collisionMap
        );

        // Dirección deseada en coordenadas de mundo (teclado, joystick o mouse)
        const moveBasis = getCameraPanBasis(moveYaw);
        const wishDirX =
          moveBasis.forward.x * activeInput.forward + moveBasis.right.x * activeInput.right;
        const wishDirZ =
          moveBasis.forward.z * activeInput.forward + moveBasis.right.z * activeInput.right;

        // Si el jugador empuja activamente contra el límite del valle, mostrar un aviso inmersivo
        const isManualOrHold = hasManualMove || Boolean(this.leftPointerDown?.isHoldMoving);
        if (isManualOrHold && (activeInput.forward !== 0 || activeInput.right !== 0)) {
          const speed = activeInput.sprint ? PLAYER_RUN_SPEED : PLAYER_WALK_SPEED;
          const expectedDist = speed * Math.min(dtSec, 0.1);
          if (
            isPushingAgainstValleyBoundary(
              this.map,
              prevX,
              prevZ,
              wishDirX,
              wishDirZ,
              this.playerState.x,
              this.playerState.z,
              expectedDist
            )
          ) {
            this.boundaryPushSec += dtSec;
            if (
              this.boundaryPushSec >= 0.16 &&
              this.elapsedSec - this.lastBoundaryWarningSec >= 3.8
            ) {
              const msg = getValleyBoundaryMessage(this.boundaryWarningIndex);
              this.boundaryWarningIndex += 1;
              this.lastBoundaryWarningSec = this.elapsedSec;
              this.boundaryPushSec = 0;
              this.onNavigationBlocked?.(msg);
            }
          } else {
            this.boundaryPushSec = 0;
          }
        } else {
          this.boundaryPushSec = 0;
        }
        this.jumpState = stepPlayerJump(this.jumpState, dtSec);
        if (this.jumpState.justLanded) {
          this.dustParticles.emitLandingPuff(
            this.playerState.x,
            this.playerState.y,
            this.playerState.z
          );
          getAudioEngine().playSfx('sfx_aterrizaje');
        }

        if (this.playerState.isMoving && !this.jumpState.isJumping) {
          const stepIntervalSec = this.playerState.isSprinting ? 0.27 : 0.39;
          this.footstepTimer += dtSec;
          if (this.footstepTimer >= stepIntervalSec) {
            this.footstepTimer = 0;
            this.playFootstepForCurrentTile();
          }
        } else {
          this.footstepTimer = 0.22;
        }

        if (this.playerState.isSprinting && !this.jumpState.isJumping) {
          this.sprintDustTimer += dtSec;
          if (this.sprintDustTimer >= 0.16) {
            this.sprintDustTimer = 0;
            this.dustParticles.emitSprintStep(
              this.playerState.x,
              this.playerState.y,
              this.playerState.z,
              this.playerState.facingRad
            );
          }
        } else {
          this.sprintDustTimer = 0.1;
        }

        const isPlayerActive =
          this.playerState.isMoving ||
          this.jumpState.isJumping ||
          hasManualMove ||
          this.autoPath.length > 0 ||
          Boolean(this.leftPointerDown);
        this.idleEmoteState = stepIdleEmoteState(this.idleEmoteState, dtSec, isPlayerActive);
        if (this.idleEmoteState.activeEmote !== this.lastEmoteSoundKind) {
          this.lastEmoteSoundKind = this.idleEmoteState.activeEmote;
          if (this.idleEmoteState.activeEmote === 'whistle') {
            getAudioEngine().playSfx('sfx_emote_silbido');
          }
        }

        const activeYaw = this.followCamera.getYawRad();
        this.playerMesh.syncFromState(
          this.playerState,
          dtSec,
          activeYaw,
          this.jumpState,
          this.idleEmoteState
        );
        this.dustParticles.update(dtSec, activeYaw);
        this.farmCropsLayer.update(this.elapsedSec);
        this.treeRegrowthLayer.update(this.elapsedSec);
        this.stepObjectHitShakes(dtSec);
        this.stepPlayerSwingAnim(dtSec);
        if (this.playerState.isMoving) {
          this.followCamera.clearPeekOffset();
        }
        this.followCamera.setFollowTarget(this.playerState.x, this.playerState.z);
        this.checkTreeRefugeEntranceProximity(wishDirX, wishDirZ, dtSec);
      }

      if (this.destinationGroup.visible) {
        const pulse = 1 + Math.sin(this.elapsedSec * 5.2) * 0.14;
        this.destinationOuterRing.scale.setScalar(pulse);
      }

      this.followCamera.update(dtSec);
      this.propsLayer.updateAmbientProps(
        this.elapsedSec,
        dtSec,
        this.playerState.x,
        this.playerState.z
      );
      const playerDepthNudge = this.propsLayer.resolveElongatedPropDepthBias(
        this.playerState.x,
        this.playerState.y,
        this.playerState.z
      );
      this.playerMesh.setOrthoDepthNudge(playerDepthNudge);
      this.propsLayer.updatePlayerOcclusion(
        this.playerState.x,
        this.playerState.y,
        this.playerState.z,
        this.followCamera.camera,
        dtSec
      );
      this.syncSunShadowFocus();

      // Reloj unificado de entidades con estado temporal: sincroniza antes de renderizar (incluso en pausa)
      if (this.onWorldClockTick) {
        const nowMs = Date.now();
        if (nowMs - this.lastWorldClockTickMs >= 250) {
          this.lastWorldClockTickMs = nowMs;
          this.onWorldClockTick(nowMs);
        }
      }

      this.renderer.render(this.scene, this.followCamera.camera);
      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  private playFootstepForCurrentTile(): void {
    const tileX = Math.max(0, Math.min(this.map.width - 1, Math.floor(this.playerState.x)));
    const tileY = Math.max(0, Math.min(this.map.height - 1, Math.floor(this.playerState.z)));
    const paletteIdx = this.map.terrainCells[tileY * this.map.width + tileX] ?? 0;
    const terrainId = this.map.terrainPalette[paletteIdx] ?? null;
    const objectsAtTile = findObjectsAt(this.map, tileX, tileY);
    const hasTilledSoil = objectsAtTile.some((o) => o.assetId === 'terrain-soil-tilled');
    const surface = resolveFootstepSurface(terrainId, this.playerState.y, hasTilledSoil);
    const sfxId = pickFootstepSfxId(surface, this.footstepIndex);
    this.footstepIndex += 1;
    getAudioEngine().playSfx(sfxId, {
      volumeScale: this.playerState.isSprinting ? 1.15 : 0.9,
    });
  }

  private stepPlayerSwingAnim(dtSec: number): void {
    if (!this.playerSwingAnim) return;
    this.playerSwingAnim.elapsed += dtSec;
    if (this.playerSwingAnim.elapsed >= this.playerSwingAnim.duration) {
      this.playerSwingAnim = null;
      return;
    }
    const t = this.playerSwingAnim.elapsed / this.playerSwingAnim.duration;
    const lunge = Math.sin(t * Math.PI) * 0.16;
    this.playerMesh.group.position.x = this.playerState.x + this.playerSwingAnim.dirX * lunge;
    this.playerMesh.group.position.z = this.playerState.z + this.playerSwingAnim.dirZ * lunge;
  }

  private stepObjectHitShakes(dtSec: number): void {
    if (this.objectHitShakes.size === 0) return;
    for (const [uid, shake] of this.objectHitShakes.entries()) {
      shake.elapsed += dtSec;
      if (shake.elapsed >= shake.duration) {
        shake.node.position.x = shake.baseX;
        shake.node.position.z = shake.baseZ;
        this.objectHitShakes.delete(uid);
      } else {
        const progress = shake.elapsed / shake.duration;
        const amp = (1 - progress) * 0.11;
        const wave = Math.sin(progress * Math.PI * 5);
        shake.node.position.x = shake.baseX + wave * amp;
        shake.node.position.z = shake.baseZ - wave * amp * 0.6;
      }
    }
  }
}
