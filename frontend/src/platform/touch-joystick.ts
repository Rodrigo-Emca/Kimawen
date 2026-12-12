import type { Vector2 } from '../core/types';

export type { Vector2 };

export interface JoystickSample {
  vector: Vector2;
  knobX: number;
  knobY: number;
}

export interface TouchJoystickElements {
  canvasSurface: HTMLElement;
  portraitPadSurface: HTMLElement;
  floatingJoystickEl: HTMLElement;
  floatingKnobEl: HTMLElement;
  dockedJoystickEl: HTMLElement;
  dockedKnobEl: HTMLElement;
}

const DEFAULT_MAX_RADIUS = 46;
const DEFAULT_DEAD_ZONE = 0.14;

/**
 * Calcula el vector analógico 360° (magnitud en [0, 1]) y el desplazamiento visual
 * de la palanca dentro de un radio máximo, aplicando una zona muerta suave.
 */
export function computeJoystickState(
  originX: number,
  originY: number,
  currentX: number,
  currentY: number,
  maxRadius = DEFAULT_MAX_RADIUS,
  deadZone = DEFAULT_DEAD_ZONE
): JoystickSample {
  if (maxRadius <= 0) {
    return { vector: { x: 0, y: 0 }, knobX: 0, knobY: 0 };
  }

  const dx = currentX - originX;
  const dy = currentY - originY;
  const distance = Math.hypot(dx, dy);

  if (distance === 0) {
    return { vector: { x: 0, y: 0 }, knobX: 0, knobY: 0 };
  }

  const clampedDistance = Math.min(distance, maxRadius);
  const nx = dx / distance;
  const ny = dy / distance;
  const knobX = nx * clampedDistance;
  const knobY = ny * clampedDistance;

  const normalizedMagnitude = clampedDistance / maxRadius;
  const safeDeadZone = Math.max(0, Math.min(0.9, deadZone));

  if (normalizedMagnitude <= safeDeadZone) {
    return { vector: { x: 0, y: 0 }, knobX, knobY };
  }

  // Re-escala suavemente el rango (deadZone, 1] a (0, 1] para evitar saltos bruscos
  const scaledMagnitude = (normalizedMagnitude - safeDeadZone) / (1 - safeDeadZone);

  return {
    vector: {
      x: nx * scaledMagnitude,
      y: ny * scaledMagnitude,
    },
    knobX,
    knobY,
  };
}

/**
 * Controlador de joystick virtual táctil con doble modo automático:
 * - En pantallas verticales (portrait): usa la base fija inferior (#mobile-touch-pad) para no tapar la arena.
 * - En pantallas horizontales (landscape) o tocando directamente el canvas: muestra un joystick flotante bajo el pulgar.
 */
export class TouchJoystickController {
  private readonly elements: TouchJoystickElements;
  private readonly onVectorChange: (vector: Vector2) => void;
  private readonly isActiveCheck: () => boolean;
  private readonly maxRadius: number;

  private activePointerId: number | null = null;
  private activeMode: 'floating' | 'docked' | null = null;
  private originX = 0;
  private originY = 0;

  constructor(
    elements: TouchJoystickElements,
    onVectorChange: (vector: Vector2) => void,
    isActiveCheck: () => boolean,
    maxRadius = DEFAULT_MAX_RADIUS
  ) {
    this.elements = elements;
    this.onVectorChange = onVectorChange;
    this.isActiveCheck = isActiveCheck;
    this.maxRadius = maxRadius;

    this.elements.canvasSurface.addEventListener('pointerdown', this.handleCanvasPointerDown);
    this.elements.portraitPadSurface.addEventListener('pointerdown', this.handlePadPointerDown);
    window.addEventListener('pointermove', this.handlePointerMove, { passive: false });
    window.addEventListener('pointerup', this.handlePointerEnd);
    window.addEventListener('pointercancel', this.handlePointerEnd);
    window.addEventListener('blur', this.reset);
  }

  public readonly reset = (): void => {
    this.activePointerId = null;
    this.activeMode = null;
    this.elements.floatingJoystickEl.classList.add('hidden');
    this.elements.floatingKnobEl.style.transform = 'translate(0px, 0px)';
    this.elements.dockedJoystickEl.classList.remove('is-active');
    this.elements.dockedKnobEl.style.transform = 'translate(0px, 0px)';
    this.onVectorChange({ x: 0, y: 0 });
  };

  public destroy(): void {
    this.reset();
    this.elements.canvasSurface.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    this.elements.portraitPadSurface.removeEventListener('pointerdown', this.handlePadPointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerEnd);
    window.removeEventListener('pointercancel', this.handlePointerEnd);
    window.removeEventListener('blur', this.reset);
  }

  private readonly handleCanvasPointerDown = (event: PointerEvent): void => {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') {
      return;
    }
    if (!this.isActiveCheck() || this.activePointerId !== null) {
      return;
    }

    event.preventDefault();
    this.activePointerId = event.pointerId;
    this.activeMode = 'floating';
    this.originX = event.clientX;
    this.originY = event.clientY;

    const containerRect = this.elements.canvasSurface.getBoundingClientRect();
    const localX = Math.max(
      this.maxRadius + 8,
      Math.min(containerRect.width - this.maxRadius - 8, event.clientX - containerRect.left)
    );
    const localY = Math.max(
      this.maxRadius + 8,
      Math.min(containerRect.height - this.maxRadius - 8, event.clientY - containerRect.top)
    );

    this.elements.floatingJoystickEl.style.left = `${localX}px`;
    this.elements.floatingJoystickEl.style.top = `${localY}px`;
    this.elements.floatingJoystickEl.classList.remove('hidden');
    this.elements.floatingKnobEl.style.transform = 'translate(0px, 0px)';
    this.originX = containerRect.left + localX;
    this.originY = containerRect.top + localY;
  };

  private readonly handlePadPointerDown = (event: PointerEvent): void => {
    if (!this.isActiveCheck() || this.activePointerId !== null) {
      return;
    }

    event.preventDefault();
    this.activePointerId = event.pointerId;
    this.activeMode = 'docked';

    const ringRect = this.elements.dockedJoystickEl.getBoundingClientRect();
    this.originX = ringRect.left + ringRect.width / 2;
    this.originY = ringRect.top + ringRect.height / 2;

    this.elements.dockedJoystickEl.classList.add('is-active');
    this.updateFromPosition(event.clientX, event.clientY);
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.activePointerId) {
      return;
    }
    if (!this.isActiveCheck()) {
      this.reset();
      return;
    }

    event.preventDefault();
    this.updateFromPosition(event.clientX, event.clientY);
  };

  private readonly handlePointerEnd = (event: PointerEvent): void => {
    if (event.pointerId !== this.activePointerId) {
      return;
    }
    this.reset();
  };

  private updateFromPosition(clientX: number, clientY: number): void {
    const sample = computeJoystickState(
      this.originX,
      this.originY,
      clientX,
      clientY,
      this.maxRadius
    );

    const knob =
      this.activeMode === 'docked' ? this.elements.dockedKnobEl : this.elements.floatingKnobEl;
    knob.style.transform = `translate(${sample.knobX.toFixed(1)}px, ${sample.knobY.toFixed(1)}px)`;

    this.onVectorChange(sample.vector);
  }
}
