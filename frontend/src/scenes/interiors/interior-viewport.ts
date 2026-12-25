import {
  findNearbyInteriorPortal,
  findPortalAtSceneClick,
  findTriggeredInteriorPortal,
  getPlacementCellCorners,
  isCellBlockedInZone,
  isOnLadderInInterior,
  isPointWalkableInInterior,
  resolveInteriorMovement,
  type InteriorMapDefinition,
  type InteriorPortal,
  type ScenePoint2D,
  type TreeRefugeVisualState,
} from '../../core/interiors';
import type { Vector2 } from '../../core/types';
import { getAudioEngine } from '../../platform/audio';
import { DEFAULT_CHARACTER_SPRITESHEET_URL } from '../world/player-mesh';
import { TreeCanopyRenderer, computeLadderSwayX } from './tree-canopy-renderer';

const SHEET_COLS = 3;
const SHEET_ROWS = 3;
const SPAWN_PORTAL_GRACE_SEC = 0.7;

export interface InteriorSceneViewportOptions {
  container: HTMLElement;
  map: InteriorMapDefinition;
  spawnKey?: string;
  visualState?: TreeRefugeVisualState;
  characterSpriteSheetUrl?: string;
  playerName?: string | null;
  showNameplate?: boolean;
  onPortalActivate: (portal: InteriorPortal) => void;
  onPauseToggle?: () => void;
  onNotify?: (message: string) => void;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

/**
 * Visor 2.5D dedicado para los interiores conectados del Gran Árbol-Refugio
 * (`Copas del Árbol-Refugio` e `Interior de la Casa en el Árbol`).
 * Comparte el mismo spritesheet animado del jugador, controles (`WASD`/Flechas/Clic/Joystick),
 * audio de pasos sobre madera, portales con aviso cálido y visualización DEV (`G`) de zonas colocables.
 */
export class InteriorSceneViewport {
  private readonly container: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly resizeObserver: ResizeObserver;
  private readonly onPortalActivate: (portal: InteriorPortal) => void;
  private readonly onPauseToggle?: () => void;
  private readonly onNotify?: (message: string) => void;

  private map: InteriorMapDefinition;
  private visualState: TreeRefugeVisualState;
  private playerName: string | null;
  private showNameplate: boolean;

  private playerX = 0;
  private playerY = 0;
  private facingRad = Math.PI / 2;
  private walkCycle = 0;
  private isMoving = false;
  private onLadder = false;
  private footstepTimer = 0.2;
  private footstepIndex = 0;
  private spawnGraceSec = SPAWN_PORTAL_GRACE_SEC;
  private portalTriggered = false;
  private suppressedPortalId: string | null = null;

  private clickTarget: ScenePoint2D | null = null;
  private pendingPortalTarget: InteriorPortal | null = null;
  private nearbyPortal: InteriorPortal | null = null;

  private camX = 0;
  private camY = 0;
  private zoom = 1;
  private targetZoom = 1;

  private readonly keysPressed = new Set<string>();
  private joystickVector: Vector2 = { x: 0, y: 0 };
  private readonly imageCache = new Map<string, HTMLImageElement>();
  private readonly spriteSheetImg: HTMLImageElement;
  private readonly canopyRenderer = new TreeCanopyRenderer();
  private motes: AmbientMote[] = [];

  private showPlacementOverlay = false;
  private paused = false;
  private disposed = false;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsedSec = 0;

  constructor(options: InteriorSceneViewportOptions) {
    this.container = options.container;
    this.map = options.map;
    this.visualState = options.visualState ?? 'abandoned';
    this.playerName = options.playerName ?? null;
    this.showNameplate = options.showNameplate ?? true;
    this.onPortalActivate = options.onPortalActivate;
    this.onPauseToggle = options.onPauseToggle;
    this.onNotify = options.onNotify;

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'world-viewport-canvas interior-viewport-canvas';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'block';
    this.container.appendChild(this.canvas);

    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('No se pudo inicializar el contexto 2D de InteriorSceneViewport.');
    }
    this.ctx = ctx;

    this.spriteSheetImg = new Image();
    this.spriteSheetImg.src =
      options.characterSpriteSheetUrl ?? DEFAULT_CHARACTER_SPRITESHEET_URL;

    this.applyMap(options.map, options.spawnKey ?? 'default', this.visualState);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();
    this.bindEvents();
    this.startLoop();
  }

  public setMap(
    map: InteriorMapDefinition,
    spawnKey = 'default',
    visualState: TreeRefugeVisualState = this.visualState
  ): void {
    this.applyMap(map, spawnKey, visualState);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keysPressed.clear();
      this.joystickVector = { x: 0, y: 0 };
    }
  }

  /**
   * Restaura el control tras rechazar el modal de confirmación de un portal y evita
   * re-dispararlo automáticamente hasta que el personaje se aleje del umbral y vuelva a acercarse.
   */
  public dismissPortalPrompt(portalId?: string): void {
    this.portalTriggered = false;
    if (portalId) {
      this.suppressedPortalId = portalId;
    }
    this.clickTarget = null;
    this.pendingPortalTarget = null;
    this.keysPressed.clear();
    this.joystickVector = { x: 0, y: 0 };
    this.paused = false;
  }

  public setJoystickVector(vec: Vector2): void {
    this.joystickVector = { x: vec.x, y: vec.y };
  }

  public setShowPlayerNameplate(visible: boolean): void {
    this.showNameplate = visible;
  }

  public getCurrentMap(): InteriorMapDefinition {
    return this.map;
  }

  public getPlayerPosition(): ScenePoint2D {
    return { x: this.playerX, y: this.playerY };
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    this.canopyRenderer.dispose();
    this.canvas.remove();
  }

  private applyMap(
    map: InteriorMapDefinition,
    spawnKey: string,
    visualState: TreeRefugeVisualState
  ): void {
    this.map = map;
    this.visualState = visualState;
    const spawn = map.spawns[spawnKey] ?? map.spawns.default ?? {
      x: map.width * 0.5,
      y: map.height * 0.5,
      facingRad: Math.PI / 2,
    };

    this.playerX = spawn.x;
    this.playerY = spawn.y;
    this.facingRad = spawn.facingRad;
    this.walkCycle = 0;
    this.isMoving = false;
    this.onLadder = isOnLadderInInterior(map, this.playerX, this.playerY);
    this.clickTarget = null;
    this.pendingPortalTarget = null;
    this.nearbyPortal = findNearbyInteriorPortal(map, this.playerX, this.playerY);
    this.spawnGraceSec = SPAWN_PORTAL_GRACE_SEC;
    this.portalTriggered = false;
    this.suppressedPortalId = null;

    this.camX = this.playerX;
    this.camY = this.playerY;
    this.zoom = map.defaultZoom;
    this.targetZoom = map.defaultZoom;

    for (const layer of map.layers) {
      const url =
        visualState === 'repaired' && layer.repairedImageUrl
          ? layer.repairedImageUrl
          : layer.imageUrl;
      this.preloadImage(url);
    }

    this.motes = Array.from({ length: map.atmosphere === 'canopy' ? 28 : 18 }, (_, i) => ({
      x: ((i * 197.3) % map.width),
      y: ((i * 131.7) % map.height),
      vx: map.atmosphere === 'canopy' ? 12 + (i % 5) * 3 : 4 + (i % 3) * 2,
      vy: map.atmosphere === 'canopy' ? 5 + (i % 4) * 2 : -3 + (i % 3),
      size: 2 + (i % 3),
      phase: i * 0.85,
    }));
  }

  private preloadImage(url: string): HTMLImageElement {
    const existing = this.imageCache.get(url);
    if (existing) return existing;
    const img = new Image();
    img.src = url;
    this.imageCache.set(url, img);
    return img;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  private readonly handleBlur = (): void => {
    this.keysPressed.clear();
    this.joystickVector = { x: 0, y: 0 };
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.disposed) return;
    const target = event.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    const key = event.key.toLowerCase();
    if (key === 'escape') {
      event.preventDefault();
      this.onPauseToggle?.();
      return;
    }

    if (this.paused) return;

    if (key === 'e' || key === 'enter') {
      if (this.nearbyPortal && !this.portalTriggered) {
        event.preventDefault();
        this.activatePortal(this.nearbyPortal);
      }
      return;
    }

    if (key === 'r') {
      if (!this.map.lockZoom) {
        this.targetZoom = this.map.defaultZoom;
      }
      return;
    }

    if (import.meta.env.DEV && key === 'g') {
      this.showPlacementOverlay = !this.showPlacementOverlay;
      this.onNotify?.(
        this.showPlacementOverlay
          ? 'DEV: Límites colocables y zonas caminables visibles (G)'
          : 'DEV: Capa de límites oculta'
      );
      return;
    }

    if (
      key === 'w' ||
      key === 'a' ||
      key === 's' ||
      key === 'd' ||
      key === 'arrowup' ||
      key === 'arrowdown' ||
      key === 'arrowleft' ||
      key === 'arrowright' ||
      key === 'shift'
    ) {
      this.keysPressed.add(key);
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keysPressed.delete(event.key.toLowerCase());
  };

  private readonly handleWheel = (event: WheelEvent): void => {
    if (this.paused || this.disposed) return;
    event.preventDefault();
    if (this.map.lockZoom) return;
    const step = event.deltaY > 0 ? -0.1 : 0.1;
    this.targetZoom = Math.max(
      this.map.minZoom,
      Math.min(this.map.maxZoom, this.targetZoom + step)
    );
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (this.paused || this.disposed || event.button !== 0 || this.portalTriggered) return;
    const scenePt = this.screenToScene(event.clientX, event.clientY);
    if (!scenePt) return;

    const clickedPortal = findPortalAtSceneClick(this.map, scenePt.x, scenePt.y);
    if (clickedPortal) {
      const dist = Math.hypot(this.playerX - clickedPortal.x, this.playerY - clickedPortal.y);
      if (dist <= clickedPortal.interactRadius) {
        this.activatePortal(clickedPortal);
        return;
      }
      this.clickTarget = { x: clickedPortal.x, y: clickedPortal.y };
      this.pendingPortalTarget = clickedPortal;
      return;
    }

    this.pendingPortalTarget = null;
    if (isPointWalkableInInterior(this.map, scenePt.x, scenePt.y)) {
      this.clickTarget = scenePt;
    } else {
      // Buscar el punto caminable más cercano hacia el clic para caminar hasta la baranda/pared
      const dx = scenePt.x - this.playerX;
      const dy = scenePt.y - this.playerY;
      const len = Math.hypot(dx, dy);
      if (len > 8) {
        this.clickTarget = {
          x: this.playerX + dx,
          y: this.playerY + dy,
        };
      }
    }
  };

  private activatePortal(portal: InteriorPortal): void {
    if (this.portalTriggered) return;
    this.portalTriggered = true;
    this.clickTarget = null;
    this.pendingPortalTarget = null;
    this.keysPressed.clear();
    getAudioEngine().playSfx('sfx_ui_click');
    this.onPortalActivate(portal);
  }

  private computeViewportTransform(): { scale: number; offsetX: number; offsetY: number } {
    const cssW = Math.max(1, this.container.clientWidth);
    const cssH = Math.max(1, this.container.clientHeight);
    const fitScale = Math.min(cssW / this.map.width, cssH / this.map.height);
    const scale =
      this.map.atmosphere === 'room'
        ? Math.max(fitScale, 0.72) * this.zoom
        : Math.max(fitScale * 1.18, 0.78) * this.zoom;

    const halfViewW = cssW / (2 * scale);
    const halfViewH = cssH / (2 * scale);

    let clampedCamX = this.camX;
    let clampedCamY = this.camY;
    if (this.map.width <= halfViewW * 2) {
      clampedCamX = this.map.width * 0.5;
    } else {
      clampedCamX = Math.max(halfViewW, Math.min(this.map.width - halfViewW, clampedCamX));
    }
    if (this.map.height <= halfViewH * 2) {
      clampedCamY = this.map.height * 0.5;
    } else {
      clampedCamY = Math.max(halfViewH, Math.min(this.map.height - halfViewH, clampedCamY));
    }

    return {
      scale,
      offsetX: cssW * 0.5 - clampedCamX * scale,
      offsetY: cssH * 0.5 - clampedCamY * scale,
    };
  }

  private screenToScene(clientX: number, clientY: number): ScenePoint2D | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const { scale, offsetX, offsetY } = this.computeViewportTransform();
    return {
      x: (localX - offsetX) / scale,
      y: (localY - offsetY) / scale,
    };
  }

  private resize(): void {
    const cssW = Math.max(1, this.container.clientWidth);
    const cssH = Math.max(1, this.container.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private startLoop(): void {
    this.lastTimestamp = performance.now();
    const tick = (now: number): void => {
      if (this.disposed) return;
      const dtSec = Math.min(0.08, Math.max(0.001, (now - this.lastTimestamp) / 1000));
      this.lastTimestamp = now;
      this.elapsedSec += dtSec;

      if (!this.paused) {
        this.step(dtSec);
      }
      this.render();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private step(dtSec: number): void {
    if (this.spawnGraceSec > 0) {
      this.spawnGraceSec = Math.max(0, this.spawnGraceSec - dtSec);
    }

    let inX = 0;
    let inY = 0;
    if (this.keysPressed.has('a') || this.keysPressed.has('arrowleft')) inX -= 1;
    if (this.keysPressed.has('d') || this.keysPressed.has('arrowright')) inX += 1;
    if (this.keysPressed.has('w') || this.keysPressed.has('arrowup')) inY -= 1;
    if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) inY += 1;

    if (Math.hypot(this.joystickVector.x, this.joystickVector.y) > 0.08) {
      inX = this.joystickVector.x;
      inY = -this.joystickVector.y;
    }

    const hasManual = Math.hypot(inX, inY) > 0.05;
    if (hasManual) {
      this.clickTarget = null;
      this.pendingPortalTarget = null;
    }

    const isSprint = this.keysPressed.has('shift');
    const speed = isSprint ? this.map.runSpeedPx : this.map.walkSpeedPx;

    let moveDx = 0;
    let moveDy = 0;

    if (hasManual) {
      const len = Math.hypot(inX, inY);
      moveDx = (inX / len) * speed * dtSec;
      moveDy = (inY / len) * speed * dtSec;
    } else if (this.clickTarget) {
      const toX = this.clickTarget.x - this.playerX;
      const toY = this.clickTarget.y - this.playerY;
      const dist = Math.hypot(toX, toY);
      if (dist <= 8) {
        this.clickTarget = null;
        if (this.pendingPortalTarget) {
          this.activatePortal(this.pendingPortalTarget);
          return;
        }
      } else {
        const stepLen = Math.min(dist, speed * dtSec);
        moveDx = (toX / dist) * stepLen;
        moveDy = (toY / dist) * stepLen;
      }
    }

    const prevX = this.playerX;
    const prevY = this.playerY;

    if (Math.hypot(moveDx, moveDy) > 0.01) {
      const res = resolveInteriorMovement(this.map, this.playerX, this.playerY, moveDx, moveDy);
      this.playerX = res.x;
      this.playerY = res.y;
      this.onLadder = res.onLadder;

      const actualDist = Math.hypot(this.playerX - prevX, this.playerY - prevY);
      if (actualDist > 0.25) {
        this.isMoving = true;
        this.facingRad = this.onLadder ? -Math.PI / 2 : Math.atan2(this.playerY - prevY, this.playerX - prevX);
        this.walkCycle += dtSec * (isSprint ? 13 : 9.2);
        this.footstepTimer += dtSec;
        const stepGap = isSprint ? 0.25 : 0.36;
        if (this.footstepTimer >= stepGap) {
          this.footstepTimer = 0;
          const stepSfx = this.footstepIndex % 2 === 0 ? 'sfx_paso_madera_01' : 'sfx_paso_madera_02';
          this.footstepIndex += 1;
          getAudioEngine().playSfx(stepSfx);
        }
      } else {
        this.isMoving = false;
        if (this.clickTarget) {
          this.clickTarget = null;
          this.pendingPortalTarget = null;
        }
      }
    } else {
      this.isMoving = false;
      this.onLadder = isOnLadderInInterior(this.map, this.playerX, this.playerY);
    }

    this.nearbyPortal = findNearbyInteriorPortal(this.map, this.playerX, this.playerY);

    // Liberar supresión del portal rechazado en cuanto el personaje se aleja del umbral
    if (this.suppressedPortalId) {
      const suppressed = this.map.portals.find((p) => p.id === this.suppressedPortalId);
      if (
        !suppressed ||
        Math.hypot(this.playerX - suppressed.x, this.playerY - suppressed.y) >
          suppressed.triggerRadius + 22
      ) {
        this.suppressedPortalId = null;
      }
    }

    if (!this.portalTriggered && this.spawnGraceSec <= 0 && this.isMoving) {
      const triggered = findTriggeredInteriorPortal(this.map, this.playerX, this.playerY);
      if (triggered && triggered.id !== this.suppressedPortalId) {
        this.activatePortal(triggered);
        return;
      }
    }

    // Cámara suave + zoom suave
    const followAlpha = 1 - Math.exp(-8.5 * dtSec);
    this.camX += (this.playerX - this.camX) * followAlpha;
    this.camY += (this.playerY - this.camY) * followAlpha;
    this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-10 * dtSec));

    for (const mote of this.motes) {
      mote.x = (mote.x + mote.vx * dtSec + this.map.width) % this.map.width;
      mote.y = (mote.y + mote.vy * dtSec + this.map.height) % this.map.height;
    }
  }

  private render(): void {
    const cssW = Math.max(1, this.container.clientWidth);
    const cssH = Math.max(1, this.container.clientHeight);
    const ctx = this.ctx;

    // Fondo atmosférico (fuera del encuadre de la escena)
    ctx.fillStyle = this.map.backgroundColor;
    ctx.fillRect(0, 0, cssW, cssH);

    const { scale, offsetX, offsetY } = this.computeViewportTransform();

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // 0. En Copas del Árbol-Refugio: fondo estático del valle visto desde arriba (pasto, claro, árboles, fogata y cofre)
    if (this.map.proceduralCanopyStructures) {
      this.canopyRenderer.renderValleyBelowBackdrop(ctx, this.map.width, this.map.height);
    }

    // 1. Capas de fondo (árbol gigante y casa exterior, o fondo de habitación interior)
    for (const layer of this.map.layers) {
      if (layer.layer !== 'background') continue;
      const url =
        this.visualState === 'repaired' && layer.repairedImageUrl
          ? layer.repairedImageUrl
          : layer.imageUrl;
      const img = this.imageCache.get(url);
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, layer.x, layer.y, layer.width, layer.height);
      }
    }

    // 1b. Estructuras procedurales traseras (pisos de plataformas, barandas traseras, escalera con balanceo y tablas/cuerda trasera del puente)
    if (this.map.proceduralCanopyStructures) {
      this.canopyRenderer.renderBackStructures(ctx, this.elapsedSec, this.onLadder, this.isMoving);
    }

    // 2. Indicadores cálidos suaves en los portales (hueco del tronco / puerta de la casa)
    for (const portal of this.map.portals) {
      const pulse = 0.55 + Math.sin(this.elapsedSec * 3.2) * 0.25;
      const isNear = this.nearbyPortal?.id === portal.id;
      const r = isNear ? 28 : 20;
      const grad = ctx.createRadialGradient(portal.x, portal.y, 2, portal.x, portal.y, r);
      grad.addColorStop(0, `rgba(255, 226, 150, ${isNear ? 0.52 : 0.26 * pulse})`);
      grad.addColorStop(1, 'rgba(255, 210, 120, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(portal.x, portal.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Marcador de destino por clic
    if (this.clickTarget) {
      const pulse = 1 + Math.sin(this.elapsedSec * 6) * 0.14;
      ctx.strokeStyle = 'rgba(255, 223, 142, 0.88)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(this.clickTarget.x, this.clickTarget.y, 14 * pulse, 8 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 4. Capa DEV de zonas colocables y límites caminables (tecla G en DEV)
    if (import.meta.env.DEV && this.showPlacementOverlay) {
      this.renderPlacementOverlay(ctx);
    }

    // 5. Personaje Kaelo (mismo spritesheet Soft Pixel Art 3×3)
    this.renderPlayer(ctx);

    // 5b. Estructuras procedurales delanteras (barandas frontales de plataformas, cuerda frontal del puente y barandas completas del porche DELANTE de Kaelo)
    if (this.map.proceduralCanopyStructures) {
      this.canopyRenderer.renderFrontStructures(ctx);
    }

    // 6. Motas atmosféricas cálidas (polen en copas / polvo dorado en rayo de sol interior)
    for (const mote of this.motes) {
      const a = 0.22 + Math.sin(this.elapsedSec * 2.1 + mote.phase) * 0.16;
      ctx.fillStyle =
        this.map.atmosphere === 'canopy'
          ? `rgba(248, 232, 168, ${a})`
          : `rgba(255, 228, 170, ${a * 0.85})`;
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, mote.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Aviso contextual flotante junto al portal activo (Madera y Pergamino)
    if (this.nearbyPortal && !this.portalTriggered) {
      this.renderPortalPrompt(ctx, this.nearbyPortal);
    }

    ctx.restore();
  }

  private renderPlayer(ctx: CanvasRenderingContext2D): void {
    const h = this.map.characterHeightPx;
    const w = h;
    const swayX =
      this.onLadder && this.map.proceduralCanopyStructures
        ? computeLadderSwayX(this.playerY, this.elapsedSec, true, this.isMoving)
        : 0;
    const drawX = this.playerX + swayX;

    // Sombra suave bajo los pies
    if (!this.onLadder) {
      const shGrad = ctx.createRadialGradient(
        drawX,
        this.playerY,
        2,
        drawX,
        this.playerY,
        w * 0.26
      );
      shGrad.addColorStop(0, 'rgba(27, 17, 20, 0.36)');
      shGrad.addColorStop(1, 'rgba(27, 17, 20, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(drawX, this.playerY + 2, w * 0.26, w * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.spriteSheetImg.complete && this.spriteSheetImg.naturalWidth > 0) {
      const frameW = this.spriteSheetImg.naturalWidth / SHEET_COLS;
      const frameH = this.spriteSheetImg.naturalHeight / SHEET_ROWS;

      let rowIndex = 0; // Frente
      let flipX = false;
      if (this.onLadder) {
        rowIndex = 2; // Espalda subiendo escalera
      } else {
        const cos = Math.cos(this.facingRad);
        const sin = Math.sin(this.facingRad);
        if (Math.abs(cos) > Math.abs(sin) * 1.1) {
          rowIndex = 1; // Costado
          flipX = cos < 0;
        } else {
          rowIndex = sin < 0 ? 2 : 0; // Arriba = Espalda, Abajo = Frente
        }
      }

      const colIndex = this.isMoving ? (Math.floor(this.walkCycle) % 2 === 0 ? 1 : 2) : 0;
      const bounceY = this.isMoving ? Math.abs(Math.sin(this.walkCycle)) * 4.5 : 0;

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(drawX, this.playerY - bounceY + h * 0.05);
      if (flipX) ctx.scale(-1, 1);
      ctx.drawImage(
        this.spriteSheetImg,
        colIndex * frameW,
        rowIndex * frameH,
        frameW,
        frameH,
        -w * 0.5,
        -h,
        w,
        h
      );
      ctx.restore();
    }

    if (this.showNameplate && this.playerName) {
      ctx.save();
      ctx.font = '600 13px Inter, Nunito, sans-serif';
      const label = this.playerName;
      const textW = ctx.measureText(label).width;
      const pillW = textW + 16;
      const pillH = 22;
      const px = drawX - pillW / 2;
      const py = this.playerY - h - 18;
      ctx.fillStyle = 'rgba(43, 30, 27, 0.72)';
      ctx.strokeStyle = 'rgba(229, 181, 103, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(px, py, pillW, pillH, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#efe2c6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, drawX, py + pillH / 2 + 0.5);
      ctx.restore();
    }
  }

  private renderPortalPrompt(ctx: CanvasRenderingContext2D, portal: InteriorPortal): void {
    const label = `${portal.icon} ${portal.actionLabel} [E]`;
    ctx.save();
    ctx.font = '600 14px Inter, Nunito, sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = textW + 24;
    const pillH = 30;
    const bob = Math.sin(this.elapsedSec * 4) * 3;
    const px = portal.x - pillW * 0.5;
    const py = portal.y - 54 + bob;

    ctx.fillStyle = 'rgba(58, 35, 20, 0.92)';
    ctx.strokeStyle = '#e5b567';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(px, py, pillW, pillH, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#efe2c6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, portal.x, py + pillH * 0.5 + 0.5);
    ctx.restore();
  }

  private renderPlacementOverlay(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    // Polígonos caminables
    for (const region of this.map.walkableRegions) {
      ctx.strokeStyle =
        region.kind === 'ladder' ? 'rgba(130, 220, 255, 0.85)' : 'rgba(255, 232, 160, 0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      region.polygon.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      ctx.stroke();
    }

    // Grillas de zonas colocables
    for (const zone of this.map.placementZones) {
      for (let r = 0; r < zone.rows; r += 1) {
        for (let c = 0; c < zone.cols; c += 1) {
          const corners = getPlacementCellCorners(zone, c, r);
          const blocked = isCellBlockedInZone(zone, c, r);
          ctx.fillStyle = blocked
            ? 'rgba(214, 92, 74, 0.34)'
            : 'rgba(128, 214, 120, 0.24)';
          ctx.strokeStyle = blocked
            ? 'rgba(255, 146, 130, 0.8)'
            : 'rgba(229, 245, 178, 0.75)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          corners.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }
}
