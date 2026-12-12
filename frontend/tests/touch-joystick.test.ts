import { describe, expect, it } from 'vitest';
import { computeJoystickState } from '../src/platform/touch-joystick';

describe('computeJoystickState', () => {
  it('devuelve vector cero cuando el desplazamiento está dentro de la zona muerta', () => {
    const idle = computeJoystickState(100, 100, 100, 100, 50, 0.2);
    expect(idle.vector).toEqual({ x: 0, y: 0 });
    expect(idle.knobX).toBe(0);
    expect(idle.knobY).toBe(0);

    const tinyDrag = computeJoystickState(100, 100, 108, 100, 50, 0.2);
    expect(tinyDrag.vector).toEqual({ x: 0, y: 0 });
    expect(tinyDrag.knobX).toBeCloseTo(8);
  });

  it('limita la palanca visual al radio máximo y entrega vector unitario en 360°', () => {
    // Arrastre en diagonal (45°) superando ampliamente el radio máximo de 50 px
    const diagonal = computeJoystickState(100, 100, 200, 200, 50, 0.14);

    expect(Math.hypot(diagonal.vector.x, diagonal.vector.y)).toBeCloseTo(1, 5);
    expect(diagonal.vector.x).toBeCloseTo(Math.SQRT1_2, 4);
    expect(diagonal.vector.y).toBeCloseTo(Math.SQRT1_2, 4);

    expect(Math.hypot(diagonal.knobX, diagonal.knobY)).toBeCloseTo(50, 4);
  });

  it('escala proporcionalmente la velocidad entre la zona muerta y el borde del anillo', () => {
    // Radio 100, deadZone 0.2 -> a distancia 60 (0.6 del radio), la magnitud escalada es (0.6 - 0.2) / 0.8 = 0.5
    const half = computeJoystickState(0, 0, 0, -60, 100, 0.2);

    expect(half.vector.x).toBeCloseTo(0);
    expect(half.vector.y).toBeCloseTo(-0.5, 5);
    expect(half.knobY).toBeCloseTo(-60);
  });

  it('maneja radio máximo no positivo devolviendo vector cero', () => {
    const invalid = computeJoystickState(10, 10, 50, 50, 0);
    expect(invalid).toEqual({ vector: { x: 0, y: 0 }, knobX: 0, knobY: 0 });
  });
});
