import * as THREE from 'three';
import type { TileCoord } from '../../core/map-editor';
import {
  clampTargetToMap,
  clampZoomHalfHeight,
  computeIsometricCameraPosition,
  DEFAULT_VIEW_HALF_HEIGHT,
  DEFAULT_YAW_RAD,
  getCameraPanBasis,
  getCompassAngleDeg,
  worldToTile,
  worldToTileHit,
  type TileCornerHit,
} from './camera-math';

export interface CameraSnapshot {
  targetX: number;
  targetZ: number;
  yawRad: number;
  yawDeg: number;
  viewHalfHeight: number;
  zoomPercent: number;
}

export interface IsometricCameraOptions {
  domElement: HTMLElement;
  mapWidth: number;
  mapHeight: number;
  allowLeftDragPan?: boolean;
  canStartLeftPan?: (clientX: number, clientY: number) => boolean;
  onCameraChange?: (snapshot: CameraSnapshot) => void;
}

const KEY_PAN_SPEED_MULTIPLIER = 1.45;
const KEY_ROTATE_SPEED_RAD = 1.65;
const SMOOTH_FACTOR = 14;
const GROUND_PLANE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

/**
 * Cámara ortográfica HD-2D isométrica para mapas amplios (80×80 o más):
 * - Ángulo vertical fijo (sin inclinación libre con el mouse).
 * - Rotación horizontal fluida con Q / E (estilo Los Sims 4).
 * - Paneo relativo a la cámara con WASD / flechas / arrastre del mouse.
 * - Zoom suave con rueda o botones.
 */
export class IsometricCameraController {
  public readonly camera: THREE.OrthographicCamera;

  private readonly domElement: HTMLElement;
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly intersection = new THREE.Vector3();
  private readonly pressedKeys = new Set<string>();
  private readonly onCameraChange?: (snapshot: CameraSnapshot) => void;

  private mapWidth: number;
  private mapHeight: number;
  private aspect = 16 / 9;
  private allowLeftDragPan: boolean;
  private canStartLeftPan?: (clientX: number, clientY: number) => boolean;

  private targetX: number;
  private targetZ: number;
  private desiredTargetX: number;
  private desiredTargetZ: number;

  private yawRad = DEFAULT_YAW_RAD;
  private desiredYawRad = DEFAULT_YAW_RAD;

  private halfHeight = DEFAULT_VIEW_HALF_HEIGHT;
  private desiredHalfHeight = DEFAULT_VIEW_HALF_HEIGHT;

  private isDragging = false;
  private activePointerId: number | null = null;
  private dragStartWorld = new THREE.Vector3();

  constructor(options: IsometricCameraOptions) {
    this.domElement = options.domElement;
    this.mapWidth = options.mapWidth;
    this.mapHeight = options.mapHeight;
    this.allowLeftDragPan = options.allowLeftDragPan ?? true;
    this.canStartLeftPan = options.canStartLeftPan;
    this.onCameraChange = options.onCameraChange;

    this.targetX = options.mapWidth / 2;
    this.targetZ = options.mapHeight / 2;
    this.desiredTargetX = this.targetX;
    this.desiredTargetZ = this.targetZ;

    this.camera = new THREE.OrthographicCamera(-16, 16, 9, -9, -200, 450);
    this.applyCameraTransform();
    this.bindEvents();
  }

  public setMapBounds(width: number, height: number, recenter = true): void {
    this.mapWidth = width;
    this.mapHeight = height;
    if (recenter) {
      this.resetView();
    } else {
      const clamped = clampTargetToMap(this.desiredTargetX, this.desiredTargetZ, width, height);
      this.desiredTargetX = clamped.x;
      this.desiredTargetZ = clamped.z;
    }
  }

  public setAllowLeftDragPan(enabled: boolean): void {
    this.allowLeftDragPan = enabled;
  }

  public setCanStartLeftPan(
    predicate: ((clientX: number, clientY: number) => boolean) | undefined
  ): void {
    this.canStartLeftPan = predicate;
  }

  public resize(width: number, height: number): void {
    if (width <= 0 || height <= 0) return;
    this.aspect = width / height;
    this.updateProjection();
  }

  public rotateByDegrees(deltaDeg: number): void {
    this.desiredYawRad += (deltaDeg * Math.PI) / 180;
  }

  public zoomByFactor(factor: number): void {
    this.desiredHalfHeight = clampZoomHalfHeight(this.desiredHalfHeight * factor);
  }

  public resetView(): void {
    this.desiredTargetX = this.mapWidth / 2;
    this.desiredTargetZ = this.mapHeight / 2;
    this.desiredYawRad = DEFAULT_YAW_RAD;
    this.desiredHalfHeight = DEFAULT_VIEW_HALF_HEIGHT;
  }

  public getYawRad(): number {
    return this.yawRad;
  }

  public getSnapshot(): CameraSnapshot {
    return {
      targetX: this.targetX,
      targetZ: this.targetZ,
      yawRad: this.yawRad,
      yawDeg: getCompassAngleDeg(this.yawRad),
      viewHalfHeight: this.halfHeight,
      zoomPercent: Math.round((DEFAULT_VIEW_HALF_HEIGHT / this.halfHeight) * 100),
    };
  }

  public screenToWorld(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -(((clientY - rect.top) / rect.height) * 2 - 1);

    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(GROUND_PLANE, this.intersection);
    return hit ? this.intersection.clone() : null;
  }

  public screenToTile(clientX: number, clientY: number): TileCoord | null {
    const world = this.screenToWorld(clientX, clientY);
    if (!world) return null;
    return worldToTile(world.x, world.z);
  }

  public screenToTileHit(clientX: number, clientY: number): TileCornerHit | null {
    const world = this.screenToWorld(clientX, clientY);
    if (!world) return null;
    return worldToTileHit(world.x, world.z);
  }

  public update(dt: number): boolean {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.handleKeyboardMotion(clampedDt);

    const alpha = 1 - Math.exp(-SMOOTH_FACTOR * clampedDt);
    const prevX = this.targetX;
    const prevZ = this.targetZ;
    const prevYaw = this.yawRad;
    const prevHalf = this.halfHeight;

    this.targetX += (this.desiredTargetX - this.targetX) * alpha;
    this.targetZ += (this.desiredTargetZ - this.targetZ) * alpha;
    this.yawRad += (this.desiredYawRad - this.yawRad) * alpha;
    this.halfHeight += (this.desiredHalfHeight - this.halfHeight) * alpha;

    const moved =
      Math.abs(this.targetX - prevX) > 1e-4 ||
      Math.abs(this.targetZ - prevZ) > 1e-4 ||
      Math.abs(this.yawRad - prevYaw) > 1e-4 ||
      Math.abs(this.halfHeight - prevHalf) > 1e-4;

    if (moved) {
      this.applyCameraTransform();
      this.onCameraChange?.(this.getSnapshot());
    }

    return moved;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.domElement.removeEventListener('wheel', this.handleWheel);
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.domElement.removeEventListener('pointercancel', this.handlePointerUp);
    this.domElement.removeEventListener('contextmenu', this.handleContextMenu);
  }

  private handleKeyboardMotion(dt: number): void {
    const basis = getCameraPanBasis(this.yawRad);
    let moveForward = 0;
    let moveRight = 0;

    if (this.pressedKeys.has('KeyW') || this.pressedKeys.has('ArrowUp')) moveForward += 1;
    if (this.pressedKeys.has('KeyS') || this.pressedKeys.has('ArrowDown')) moveForward -= 1;
    if (this.pressedKeys.has('KeyD') || this.pressedKeys.has('ArrowRight')) moveRight += 1;
    if (this.pressedKeys.has('KeyA') || this.pressedKeys.has('ArrowLeft')) moveRight -= 1;

    if (moveForward !== 0 || moveRight !== 0) {
      const length = Math.hypot(moveForward, moveRight);
      const speed = this.halfHeight * KEY_PAN_SPEED_MULTIPLIER * dt;
      const dx = (basis.forward.x * moveForward + basis.right.x * moveRight) / length;
      const dz = (basis.forward.z * moveForward + basis.right.z * moveRight) / length;

      const clamped = clampTargetToMap(
        this.desiredTargetX + dx * speed,
        this.desiredTargetZ + dz * speed,
        this.mapWidth,
        this.mapHeight
      );
      this.desiredTargetX = clamped.x;
      this.desiredTargetZ = clamped.z;
    }

    // Rotación horizontal estilo Los Sims 4: Q gira a la izquierda, E a la derecha
    if (this.pressedKeys.has('KeyQ')) {
      this.desiredYawRad -= KEY_ROTATE_SPEED_RAD * dt;
    }
    if (this.pressedKeys.has('KeyE')) {
      this.desiredYawRad += KEY_ROTATE_SPEED_RAD * dt;
    }
  }

  private applyCameraTransform(): void {
    this.updateProjection();
    const pos = computeIsometricCameraPosition(this.targetX, this.targetZ, this.yawRad);
    this.camera.position.set(pos.x, pos.y, pos.z);
    this.camera.lookAt(this.targetX, 0, this.targetZ);
    this.camera.updateMatrixWorld();
  }

  private updateProjection(): void {
    const halfWidth = this.halfHeight * this.aspect;
    this.camera.left = -halfWidth;
    this.camera.right = halfWidth;
    this.camera.top = this.halfHeight;
    this.camera.bottom = -this.halfHeight;
    this.camera.updateProjectionMatrix();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.domElement.addEventListener('wheel', this.handleWheel, { passive: false });
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.domElement.addEventListener('pointercancel', this.handlePointerUp);
    this.domElement.addEventListener('contextmenu', this.handleContextMenu);
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.isTypingTarget(event.target)) return;

    if (
      event.code === 'KeyW' ||
      event.code === 'KeyA' ||
      event.code === 'KeyS' ||
      event.code === 'KeyD' ||
      event.code === 'KeyQ' ||
      event.code === 'KeyE' ||
      event.code === 'ArrowUp' ||
      event.code === 'ArrowDown' ||
      event.code === 'ArrowLeft' ||
      event.code === 'ArrowRight'
    ) {
      this.pressedKeys.add(event.code);
      return;
    }

    if (event.code === 'Equal' || event.code === 'NumpadAdd') {
      this.zoomByFactor(0.86);
    } else if (event.code === 'Minus' || event.code === 'NumpadSubtract') {
      this.zoomByFactor(1.16);
    } else if (event.code === 'Home' || event.code === 'KeyC') {
      this.resetView();
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.pressedKeys.delete(event.code);
  };

  private readonly handleBlur = (): void => {
    this.pressedKeys.clear();
    this.isDragging = false;
    this.activePointerId = null;
  };

  private readonly handleWheel = (event: WheelEvent): void => {
    event.preventDefault();
    const factor = event.deltaY > 0 ? 1.12 : 0.89;
    this.zoomByFactor(factor);
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    const leftPanAllowed =
      this.allowLeftDragPan &&
      event.button === 0 &&
      (!this.canStartLeftPan || this.canStartLeftPan(event.clientX, event.clientY));
    const canPan = event.button === 1 || event.button === 2 || leftPanAllowed;

    if (!canPan) return;

    const worldHit = this.screenToWorld(event.clientX, event.clientY);
    if (!worldHit) return;

    this.isDragging = true;
    this.activePointerId = event.pointerId;
    this.dragStartWorld.copy(worldHit);
    this.domElement.setPointerCapture(event.pointerId);
    this.domElement.classList.add('is-panning');
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (!this.isDragging || event.pointerId !== this.activePointerId) return;

    // Proyectamos sobre el plano del suelo usando la cámara temporalmente en el punto de inicio del arrastre
    const currentHit = this.screenToWorld(event.clientX, event.clientY);
    if (!currentHit) return;

    const deltaX = this.dragStartWorld.x - currentHit.x;
    const deltaZ = this.dragStartWorld.z - currentHit.z;

    const clamped = clampTargetToMap(
      this.targetX + deltaX,
      this.targetZ + deltaZ,
      this.mapWidth,
      this.mapHeight
    );
    this.desiredTargetX = clamped.x;
    this.desiredTargetZ = clamped.z;
    this.targetX = clamped.x;
    this.targetZ = clamped.z;
    this.applyCameraTransform();
    this.onCameraChange?.(this.getSnapshot());
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (!this.isDragging || event.pointerId !== this.activePointerId) return;
    this.isDragging = false;
    this.activePointerId = null;
    if (this.domElement.hasPointerCapture(event.pointerId)) {
      this.domElement.releasePointerCapture(event.pointerId);
    }
    this.domElement.classList.remove('is-panning');
  };

  private readonly handleContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };
}
