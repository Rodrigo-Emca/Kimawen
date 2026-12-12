import type { CharacterFaceRig } from '../../core/characters';
import type { ActiveIdleEmoteKind } from '../../core/world';
import {
  DEFAULT_CHARACTER_FACE_RIG,
  EXPRESSION_CELL_SIZE,
  EXPRESSION_COL_INDEX,
  buildCharacterExpressionCanvas,
} from '../../scenes/world/face-expression-canvas';

export type PreviewDirection = 'front' | 'side' | 'back';
export type PreviewAnimMode = 'idle' | 'walk' | 'run' | 'sleep' | 'whistle' | 'play';

const ROW_BY_DIRECTION: Readonly<Record<PreviewDirection, number>> = {
  front: 0,
  side: 1,
  back: 2,
};

/** Secuencia de 4 tiempos idéntica al mundo 3D: Paso A -> Neutro -> Paso B -> Neutro. */
const WALK_SEQUENCE: readonly number[] = [1, 0, 2, 0];
const WALK_STEP_SECONDS = 0.2;
const RUN_STEP_SECONDS = 0.125;
const ATLAS_COLS = 3;
const ATLAS_ROWS = 3;

const EMOTE_SYMBOLS: Readonly<
  Record<ActiveIdleEmoteKind, readonly { text: string; color: string; stroke: string }[]>
> = {
  sleep: [
    { text: 'z', color: '#e8dcff', stroke: '#35263a' },
    { text: 'Z', color: '#f7ecff', stroke: '#35263a' },
  ],
  whistle: [
    { text: '♪', color: '#ffd88a', stroke: '#3a241b' },
    { text: '♫', color: '#ffe8ad', stroke: '#3a241b' },
  ],
  play: [
    { text: '✦', color: '#ffe599', stroke: '#3a241b' },
    { text: '✿', color: '#f5b895', stroke: '#3a241b' },
  ],
};

function isEmoteMode(mode: PreviewAnimMode): mode is ActiveIdleEmoteKind {
  return mode === 'sleep' || mode === 'whistle' || mode === 'play';
}

/**
 * Visor liviano en Canvas 2D del spritesheet `3×3` Soft Pixel Art para la pantalla de
 * creación y el Editor Dev de personajes (soporta Frente/Perfil/Espalda y modos
 * Quieto, Caminar, Correr, Dormir, Silbar y Jugar con gestos faciales en vivo).
 */
export class CharacterSpritePreview {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly imageCache = new Map<string, HTMLImageElement>();

  private currentUrl = '';
  private currentFaceRig: CharacterFaceRig = DEFAULT_CHARACTER_FACE_RIG;
  private currentImage: HTMLImageElement | null = null;
  private expressionCanvas: HTMLCanvasElement | null = null;
  private direction: PreviewDirection = 'front';
  private mode: PreviewAnimMode = 'walk';
  private elapsedSec = 0;
  private lastTimestamp = 0;
  private rafId: number | null = null;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    if (this.ctx) {
      this.ctx.imageSmoothingEnabled = false;
    }
    this.startLoop();
  }

  public setSpriteSheet(url: string, faceRig?: CharacterFaceRig): void {
    const nextRig = faceRig ?? DEFAULT_CHARACTER_FACE_RIG;
    if (this.currentUrl === url && this.currentFaceRig === nextRig && this.currentImage) {
      return;
    }
    this.currentUrl = url;
    this.currentFaceRig = nextRig;
    this.expressionCanvas = null;

    const cached = this.imageCache.get(url);
    if (cached && cached.complete && cached.naturalWidth > 0) {
      this.currentImage = cached;
      this.expressionCanvas = buildCharacterExpressionCanvas(cached, this.currentFaceRig);
      this.drawFrame();
      return;
    }

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (this.disposed) return;
      this.imageCache.set(url, img);
      if (this.currentUrl === url) {
        this.currentImage = img;
        this.expressionCanvas = buildCharacterExpressionCanvas(img, this.currentFaceRig);
        this.drawFrame();
      }
    };
    img.src = url;
    this.imageCache.set(url, img);
  }

  public setDirection(direction: PreviewDirection): void {
    this.direction = direction;
    this.drawFrame();
  }

  public getDirection(): PreviewDirection {
    return this.direction;
  }

  public setMode(mode: PreviewAnimMode): void {
    if (this.mode !== mode) {
      this.mode = mode;
      this.elapsedSec = 0;
    }
    this.drawFrame();
  }

  public getMode(): PreviewAnimMode {
    return this.mode;
  }

  public setWalking(walking: boolean): void {
    this.setMode(walking ? 'walk' : 'idle');
  }

  public isWalking(): boolean {
    return this.mode === 'walk' || this.mode === 'run';
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private startLoop(): void {
    const tick = (timestamp: number): void => {
      if (this.disposed) return;
      if (this.lastTimestamp === 0) {
        this.lastTimestamp = timestamp;
      }
      const dt = Math.min(0.1, Math.max(0, (timestamp - this.lastTimestamp) / 1000));
      this.lastTimestamp = timestamp;
      this.elapsedSec += dt;

      this.drawFrame();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private drawFrame(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    const t = this.elapsedSec;
    let offsetY = 0;
    let scaleX = 1;
    let scaleY = 1;
    let tiltRad = 0;
    let shadowFactor = 1;

    if (this.mode === 'walk') {
      const bob = Math.abs(Math.sin((t / WALK_STEP_SECONDS) * Math.PI));
      offsetY = -bob * 3.5;
      scaleY = 1 + Math.sin((t / WALK_STEP_SECONDS) * Math.PI * 2) * 0.012;
      shadowFactor = 1 - bob * 0.08;
      if (this.direction === 'side') tiltRad = 0.02;
    } else if (this.mode === 'run') {
      const bob = Math.abs(Math.sin((t / RUN_STEP_SECONDS) * Math.PI));
      offsetY = -bob * 7.5;
      scaleY = 1 + Math.sin((t / RUN_STEP_SECONDS) * Math.PI * 2) * 0.026;
      scaleX = 1 - Math.sin((t / RUN_STEP_SECONDS) * Math.PI * 2) * 0.014;
      shadowFactor = 1 - bob * 0.16;
      if (this.direction === 'side') tiltRad = 0.055;
    } else if (this.mode === 'sleep') {
      const slowBreath = Math.sin(t * 1.6);
      scaleX = 1.03 - slowBreath * 0.016;
      scaleY = 0.94 + slowBreath * 0.024;
      tiltRad = Math.sin(t * 1.15) * 0.042;
    } else if (this.mode === 'whistle') {
      const beat = Math.abs(Math.sin(t * 4.0));
      offsetY = -beat * 4.0;
      scaleX = 1 - beat * 0.014;
      scaleY = 1 + beat * 0.022;
      tiltRad = Math.sin(t * 2.0) * 0.036;
      shadowFactor = 1 - beat * 0.06;
    } else if (this.mode === 'play') {
      const wave = Math.sin(t * 5.0);
      const miniHop = wave > 0 ? wave * wave : 0;
      offsetY = -miniHop * 14;
      scaleX = 1 - miniHop * 0.04;
      scaleY = 1 + miniHop * 0.06;
      tiltRad = Math.sin(t * 2.5) * 0.05;
      shadowFactor = 1 - miniHop * 0.24;
    } else {
      const breathe = Math.sin(t * 2.6);
      scaleX = 1 - breathe * 0.008;
      scaleY = 1 + breathe * 0.014;
    }

    // Sombra suave de contacto en el pedestal
    ctx.save();
    ctx.fillStyle = 'rgba(34, 24, 20, 0.34)';
    ctx.beginPath();
    ctx.ellipse(
      w * 0.5,
      h * 0.89,
      w * 0.24 * shadowFactor,
      h * 0.055 * shadowFactor,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    const img = this.currentImage;
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const drawSize = Math.min(w, h) * 0.9;
    const pivotX = w * 0.5;
    const pivotY = h * 0.91 + offsetY;

    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(tiltRad);
    ctx.scale(scaleX, scaleY);
    ctx.imageSmoothingEnabled = false;

    const useExpressionAtlas =
      isEmoteMode(this.mode) &&
      this.expressionCanvas !== null &&
      (this.direction === 'front' || this.direction === 'side');

    if (useExpressionAtlas && this.expressionCanvas && isEmoteMode(this.mode)) {
      const exprCol = EXPRESSION_COL_INDEX[this.mode];
      const exprRow = this.direction === 'front' ? 0 : 1;
      ctx.drawImage(
        this.expressionCanvas,
        exprCol * EXPRESSION_CELL_SIZE,
        exprRow * EXPRESSION_CELL_SIZE,
        EXPRESSION_CELL_SIZE,
        EXPRESSION_CELL_SIZE,
        Math.round(-drawSize * 0.5),
        Math.round(-drawSize),
        Math.round(drawSize),
        Math.round(drawSize)
      );
    } else {
      const cellW = img.naturalWidth / ATLAS_COLS;
      const cellH = img.naturalHeight / ATLAS_ROWS;
      const row = ROW_BY_DIRECTION[this.direction];
      const col =
        this.mode === 'walk'
          ? WALK_SEQUENCE[Math.floor(t / WALK_STEP_SECONDS) % WALK_SEQUENCE.length]
          : this.mode === 'run'
            ? WALK_SEQUENCE[Math.floor(t / RUN_STEP_SECONDS) % WALK_SEQUENCE.length]
            : 0;

      ctx.drawImage(
        img,
        col * cellW,
        row * cellH,
        cellW,
        cellH,
        Math.round(-drawSize * 0.5),
        Math.round(-drawSize),
        Math.round(drawSize),
        Math.round(drawSize)
      );
    }
    ctx.restore();

    if (isEmoteMode(this.mode)) {
      this.drawFloatingEmoteSymbols(ctx, this.mode, w, h, t);
    }
  }

  private drawFloatingEmoteSymbols(
    ctx: CanvasRenderingContext2D,
    kind: ActiveIdleEmoteKind,
    w: number,
    h: number,
    t: number
  ): void {
    const symbols = EMOTE_SYMBOLS[kind];
    const period = kind === 'sleep' ? 1.85 : kind === 'whistle' ? 1.5 : 1.35;

    ctx.save();
    ctx.font = '700 20px "Pixelify Sans", "Nunito", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;

    for (let i = 0; i < 2; i += 1) {
      const phase = ((t + i * (period * 0.5)) % period) / period;
      const fade = Math.min(1, phase / 0.2) * Math.min(1, (1 - phase) / 0.3);
      const sym = symbols[i % symbols.length];

      let sx = w * 0.5;
      let sy = h * 0.22;
      if (kind === 'sleep') {
        sx = w * 0.64 + phase * 22 + Math.sin(phase * Math.PI * 2) * 4;
        sy = h * 0.28 - phase * 28;
      } else if (kind === 'whistle') {
        const dir = i === 0 ? 1 : -1;
        sx = w * 0.5 + dir * (22 + phase * 18) + Math.sin(phase * Math.PI * 3) * 5;
        sy = h * 0.26 - phase * 30;
      } else {
        const dir = i === 0 ? -1 : 1;
        sx = w * 0.5 + dir * (26 + phase * 10);
        sy = h * 0.24 - phase * 22;
      }

      ctx.globalAlpha = fade * 0.95;
      ctx.strokeStyle = sym.stroke;
      ctx.strokeText(sym.text, sx, sy);
      ctx.fillStyle = sym.color;
      ctx.fillText(sym.text, sx, sy);
    }
    ctx.restore();
  }
}
