import * as THREE from 'three';
import {
  DEFAULT_CAMERA_SETTINGS,
  type WorldCameraSettings,
} from '../../core/services/camera-settings';
import {
  clamp,
  clampTargetToMap,
  computeIsometricCameraPosition,
  DEFAULT_YAW_RAD,
  getCameraPanBasis,
  getCompassAngleDeg,
  ISO_PITCH_RAD,
  normalizeAngleRad,
} from '../editor/camera-math';

/** Escala base de referencia (100%) usada para calcular porcentajes de zoom. */
export const WORLD_DEFAULT_HALF_HEIGHT = 7.4;
/** Zoom inicial y límite mínimo en reposo (125%): vista cercana y acogedora del personaje. */
export const WORLD_INITIAL_HALF_HEIGHT = WORLD_DEFAULT_HALF_HEIGHT / 1.25; // 5.92 -> 125%
/** Acercamiento máximo (250%): permite ver bien de cerca al personaje y los detalles HD-2D. */
export const WORLD_MIN_HALF_HEIGHT = WORLD_DEFAULT_HALF_HEIGHT / 2.5; // 2.96 -> 250%
/** Límite de alejamiento en reposo (125%): no permite fijar un zoom menor a 125%. */
export const WORLD_MAX_HALF_HEIGHT = WORLD_INITIAL_HALF_HEIGHT; // 5.92 -> 125%
/** Alejamiento elástico temporal con la rueda del mouse (hasta 100%) que vuelve a 125% al soltar. */
export const WORLD_ELASTIC_MAX_HALF_HEIGHT = WORLD_DEFAULT_HALF_HEIGHT; // 7.4 -> 100%

const ELASTIC_ZOOM_HOLD_SEC = 0.2;
const ELASTIC_ZOOM_SPRING_RATE = 7.5;

/** Radio máximo (en tiles) que el jugador puede desplazar la vista con clic derecho. */
export const MAX_CAMERA_PEEK_RADIUS = 7.5;

const FOLLOW_LERP_RATE = 8.5;
const ROTATION_LERP_RATE = 10;
const BASE_KEY_ROTATE_SPEED = 1.1; // rad/seg base con Q/E (calibrado más suave)
const BASE_MIDDLE_DRAG_ROTATE_SENSITIVITY = 0.0045; // rad/px base con clic en rueda
const BASE_WHEEL_ZOOM_STEP = 0.115;
const BASE_BUTTON_ZOOM_STEP = 0.16;

export interface WorldCameraSnapshot {
  angleDeg: number;
  zoomPercent: number;
}

export interface FollowCameraOptions {
  domElement: HTMLElement;
  mapWidth: number;
  mapHeight: number;
  settings?: Readonly<WorldCameraSettings>;
  onCameraChange?: (snapshot: WorldCameraSnapshot) => void;
}

/**
 * Cámara ortográfica HD-2D con pitch isométrico fijo (~35.264°) que sigue suavemente
 * al personaje por el mapa:
 * - Girar mapa: teclas `Q`/`E` o clic en la rueda del mouse (botón central) + arrastrar a los lados.
 * - Ojeada/paneo suave sin mover al personaje: clic derecho + arrastrar (vuelve al personaje al caminar o pulsar R).
 * - Zoom: rueda del mouse o botones `+/-`, acotado para acercar bien al personaje sin mostrar el mapa entero.
 */
export class WorldFollowCamera {
  public readonly camera: THREE.OrthographicCamera;

  private readonly domElement: HTMLElement;
  private readonly onCameraChange?: (snapshot: WorldCameraSnapshot) => void;
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly ndcPointer = new THREE.Vector2();
  private readonly hitPoint = new THREE.Vector3();

  private mapWidth: number;
  private mapHeight: number;
  private aspect = 16 / 9;

  private playerTargetX = 0;
  private playerTargetZ = 0;
  private peekOffsetX = 0;
  private peekOffsetZ = 0;

  private currentTargetX = 0;
  private currentTargetZ = 0;

  private yawRad = DEFAULT_YAW_RAD;
  private targetYawRad = DEFAULT_YAW_RAD;
  private halfHeight = WORLD_INITIAL_HALF_HEIGHT;
  private targetHalfHeight = WORLD_INITIAL_HALF_HEIGHT;
  private elasticZoomHoldSec = 0;

  private rotateLeftHeld = false;
  private rotateRightHeld = false;
  private settings: WorldCameraSettings;
  private activeDragMode: 'rotate' | 'pan' | null = null;
  private activeDragPointerId: number | null = null;
  private lastDragX = 0;
  private lastDragY = 0;
  private lastNotifiedKey = '';

  constructor(options: FollowCameraOptions) {
    this.domElement = options.domElement;
    this.mapWidth = options.mapWidth;
    this.mapHeight = options.mapHeight;
    this.settings = { ...(options.settings ?? DEFAULT_CAMERA_SETTINGS) };
    this.onCameraChange = options.onCameraChange;

    this.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.5, 420);
    this.bindEvents();
    this.applyCameraTransform(true);
  }

  public setMapBounds(width: number, height: number): void {
    this.mapWidth = width;
    this.mapHeight = height;
  }

  public setAspect(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.aspect = width / height;
    this.updateFrustum();
  }

  public snapTo(x: number, z: number): void {
    const clamped = clampTargetToMap(x, z, this.mapWidth, this.mapHeight);
    this.playerTargetX = clamped.x;
    this.playerTargetZ = clamped.z;
    this.peekOffsetX = 0;
    this.peekOffsetZ = 0;
    this.currentTargetX = clamped.x;
    this.currentTargetZ = clamped.z;
    this.applyCameraTransform(true);
  }

  public setFollowTarget(x: number, z: number): void {
    const clamped = clampTargetToMap(x, z, this.mapWidth, this.mapHeight);
    this.playerTargetX = clamped.x;
    this.playerTargetZ = clamped.z;
  }

  /**
   * Suavemente vuelve a centrar la cámara sobre el personaje (ej. cuando el jugador vuelve a caminar).
   */
  public clearPeekOffset(): void {
    if (this.activeDragMode === 'pan') return;
    this.peekOffsetX = 0;
    this.peekOffsetZ = 0;
  }

  public cancelInteractions(): void {
    this.rotateLeftHeld = false;
    this.rotateRightHeld = false;
    this.endDrag();
  }

  public setSettings(settings: Readonly<WorldCameraSettings>): void {
    this.settings = { ...settings };
  }

  public getSettings(): Readonly<WorldCameraSettings> {
    return { ...this.settings };
  }

  public setRotationKeys(leftHeld: boolean, rightHeld: boolean): void {
    this.rotateLeftHeld = leftHeld;
    this.rotateRightHeld = rightHeld;
  }

  public rotateByStep(deltaDeg: number): void {
    this.targetYawRad += (deltaDeg * Math.PI) / 180;
  }

  public resetView(): void {
    this.targetYawRad = DEFAULT_YAW_RAD;
    this.targetHalfHeight = WORLD_INITIAL_HALF_HEIGHT;
    this.elasticZoomHoldSec = 0;
    this.peekOffsetX = 0;
    this.peekOffsetZ = 0;
  }

  public adjustZoom(factor: number, allowElasticOverscroll = false): void {
    const upperLimit = allowElasticOverscroll
      ? WORLD_ELASTIC_MAX_HALF_HEIGHT
      : WORLD_MAX_HALF_HEIGHT;
    this.targetHalfHeight = clamp(
      this.targetHalfHeight * factor,
      WORLD_MIN_HALF_HEIGHT,
      upperLimit
    );
    if (allowElasticOverscroll && this.targetHalfHeight > WORLD_MAX_HALF_HEIGHT) {
      this.elasticZoomHoldSec = ELASTIC_ZOOM_HOLD_SEC;
    } else if (this.targetHalfHeight <= WORLD_MAX_HALF_HEIGHT) {
      this.elasticZoomHoldSec = 0;
    }
  }

  public zoomByStep(direction: 'in' | 'out', source: 'wheel' | 'button' = 'button'): void {
    const baseStep = source === 'wheel' ? BASE_WHEEL_ZOOM_STEP : BASE_BUTTON_ZOOM_STEP;
    const scaledStep = baseStep * this.settings.zoomSpeed;
    const factor = direction === 'in' ? Math.exp(-scaledStep) : Math.exp(scaledStep);
    this.adjustZoom(factor, source === 'wheel' && direction === 'out');
  }

  public getYawRad(): number {
    return this.yawRad;
  }

  public getTargetPosition(): { x: number; z: number } {
    return { x: this.currentTargetX, z: this.currentTargetZ };
  }

  public getSnapshot(): WorldCameraSnapshot {
    return {
      angleDeg: getCompassAngleDeg(this.yawRad),
      zoomPercent: Math.round((WORLD_DEFAULT_HALF_HEIGHT / this.halfHeight) * 100),
    };
  }

  public createRaycasterFromScreen(clientX: number, clientY: number): THREE.Raycaster | null {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.ndcPointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.ndcPointer, this.camera);
    return this.raycaster;
  }

  public screenToWorldGround(clientX: number, clientY: number): { x: number; z: number } | null {
    const raycaster = this.createRaycasterFromScreen(clientX, clientY);
    if (!raycaster) return null;
    const hit = raycaster.ray.intersectPlane(this.groundPlane, this.hitPoint);
    if (!hit) return null;
    return { x: hit.x, z: hit.z };
  }

  public update(dtSec: number): boolean {
    const safeDt = Math.max(0, Math.min(dtSec, 0.1));

    if (this.rotateLeftHeld) {
      this.targetYawRad -= BASE_KEY_ROTATE_SPEED * this.settings.rotationSpeed * safeDt;
    }
    if (this.rotateRightHeld) {
      this.targetYawRad += BASE_KEY_ROTATE_SPEED * this.settings.rotationSpeed * safeDt;
    }

    const desired = clampTargetToMap(
      this.playerTargetX + this.peekOffsetX,
      this.playerTargetZ + this.peekOffsetZ,
      this.mapWidth,
      this.mapHeight
    );

    const followAlpha = 1 - Math.exp(-FOLLOW_LERP_RATE * safeDt);
    const rotAlpha = 1 - Math.exp(-ROTATION_LERP_RATE * safeDt);

    this.currentTargetX += (desired.x - this.currentTargetX) * followAlpha;
    this.currentTargetZ += (desired.z - this.currentTargetZ) * followAlpha;

    const prevYaw = this.yawRad;
    if (this.targetHalfHeight > WORLD_MAX_HALF_HEIGHT) {
      if (this.elasticZoomHoldSec > 0) {
        this.elasticZoomHoldSec = Math.max(0, this.elasticZoomHoldSec - safeDt);
      } else {
        const springAlpha = 1 - Math.exp(-ELASTIC_ZOOM_SPRING_RATE * safeDt);
        this.targetHalfHeight += (WORLD_MAX_HALF_HEIGHT - this.targetHalfHeight) * springAlpha;
        if (Math.abs(this.targetHalfHeight - WORLD_MAX_HALF_HEIGHT) < 0.005) {
          this.targetHalfHeight = WORLD_MAX_HALF_HEIGHT;
        }
      }
    }

    this.yawRad += (this.targetYawRad - this.yawRad) * rotAlpha;
    this.halfHeight += (this.targetHalfHeight - this.halfHeight) * rotAlpha;

    this.updateFrustum();
    this.applyCameraTransform(false);

    return Math.abs(this.yawRad - prevYaw) > 0.0001;
  }

  public dispose(): void {
    this.endDrag();
    this.domElement.removeEventListener('wheel', this.handleWheel);
    this.domElement.removeEventListener('mousedown', this.handleMouseDown);
    this.domElement.removeEventListener('auxclick', this.handleAuxClick);
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
  }

  private bindEvents(): void {
    this.domElement.addEventListener('wheel', this.handleWheel, { passive: false });
    this.domElement.addEventListener('mousedown', this.handleMouseDown);
    this.domElement.addEventListener('auxclick', this.handleAuxClick);
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.domElement.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  }

  private readonly handleContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private readonly handleMouseDown = (event: MouseEvent): void => {
    // Evita el ícono nativo de autoscroll del navegador al pulsar la rueda del mouse
    if (event.button === 1) {
      event.preventDefault();
    }
  };

  private readonly handleAuxClick = (event: MouseEvent): void => {
    if (event.button === 1) {
      event.preventDefault();
    }
  };

  private readonly handleWheel = (event: WheelEvent): void => {
    event.preventDefault();
    this.zoomByStep(event.deltaY > 0 ? 'out' : 'in', 'wheel');
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (event.button === 1) {
      // Clic en la rueda + mover a los costados: rotar el mapa horizontalmente
      event.preventDefault();
      this.activeDragMode = 'rotate';
      this.activeDragPointerId = event.pointerId;
      this.lastDragX = event.clientX;
      this.lastDragY = event.clientY;
      this.domElement.style.cursor = 'ew-resize';
      return;
    }

    if (event.button === 2) {
      // Clic derecho + arrastrar: mover suavemente la cámara (sin mover al personaje)
      event.preventDefault();
      this.activeDragMode = 'pan';
      this.activeDragPointerId = event.pointerId;
      this.lastDragX = event.clientX;
      this.lastDragY = event.clientY;
      this.domElement.style.cursor = 'grabbing';
    }
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (!this.activeDragMode || event.pointerId !== this.activeDragPointerId) return;

    const dx = event.clientX - this.lastDragX;
    const dy = event.clientY - this.lastDragY;
    this.lastDragX = event.clientX;
    this.lastDragY = event.clientY;

    if (this.activeDragMode === 'rotate') {
      this.targetYawRad -= dx * BASE_MIDDLE_DRAG_ROTATE_SENSITIVITY * this.settings.rotationSpeed;
      return;
    }

    // Paneo de cámara con clic derecho relativo al ángulo actual y escala de zoom
    const viewportHeight = Math.max(1, this.domElement.clientHeight);
    const unitsPerPixel = ((this.halfHeight * 2) / viewportHeight) * this.settings.panSpeed;
    const basis = getCameraPanBasis(this.yawRad);

    // Arrastrar el terreno como "agarrar el mapa": mover a la derecha desplaza el encuadre hacia la izquierda
    const moveRight = -dx * unitsPerPixel;
    const moveForward = (dy * unitsPerPixel) / Math.sin(ISO_PITCH_RAD);

    let nextX = this.peekOffsetX + basis.right.x * moveRight + basis.forward.x * moveForward;
    let nextZ = this.peekOffsetZ + basis.right.z * moveRight + basis.forward.z * moveForward;

    // Limitamos el radio de ojeada alrededor del personaje para incentivar la exploración
    const dist = Math.hypot(nextX, nextZ);
    if (dist > MAX_CAMERA_PEEK_RADIUS) {
      const scale = MAX_CAMERA_PEEK_RADIUS / dist;
      nextX *= scale;
      nextZ *= scale;
    }

    this.peekOffsetX = nextX;
    this.peekOffsetZ = nextZ;
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (this.activeDragPointerId !== null && event.pointerId !== this.activeDragPointerId) {
      return;
    }
    this.endDrag();
  };

  private endDrag(): void {
    this.activeDragMode = null;
    this.activeDragPointerId = null;
    this.domElement.style.cursor = '';
  }

  private updateFrustum(): void {
    const halfW = this.halfHeight * this.aspect;
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = this.halfHeight;
    this.camera.bottom = -this.halfHeight;
    this.camera.updateProjectionMatrix();
  }

  private applyCameraTransform(forceNotify: boolean): void {
    const pos = computeIsometricCameraPosition(
      this.currentTargetX,
      this.currentTargetZ,
      normalizeAngleRad(this.yawRad)
    );
    this.camera.position.set(pos.x, pos.y, pos.z);
    this.camera.lookAt(this.currentTargetX, 0.35, this.currentTargetZ);
    this.camera.updateMatrixWorld();

    if (!this.onCameraChange) return;
    const snap = this.getSnapshot();
    const key = `${snap.angleDeg}:${snap.zoomPercent}`;
    if (forceNotify || key !== this.lastNotifiedKey) {
      this.lastNotifiedKey = key;
      this.onCameraChange(snap);
    }
  }
}
