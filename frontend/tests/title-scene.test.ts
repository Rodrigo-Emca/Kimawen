import { describe, expect, it } from 'vitest';
import { KIMAWEN_PALETTE } from '../src/config/theme';
import { createFireflies, SCENE_HEIGHT, SCENE_WIDTH } from '../src/scenes/title';

describe('Pantalla inicial de Kimawen (paleta y escena)', () => {
  it('define la paleta cálida completa en formato hexadecimal válido', () => {
    const entries = Object.entries(KIMAWEN_PALETTE);
    expect(entries.length).toBeGreaterThanOrEqual(12);
    for (const [, hex] of entries) {
      expect(hex).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });

  it('genera luciérnagas deterministas dentro de los límites de la escena soft-pixel', () => {
    const a = createFireflies(18, 123);
    const b = createFireflies(18, 123);

    expect(a).toHaveLength(18);
    expect(a).toEqual(b);

    for (const fly of a) {
      expect(fly.x).toBeGreaterThanOrEqual(0);
      expect(fly.x).toBeLessThanOrEqual(SCENE_WIDTH);
      expect(fly.y).toBeGreaterThanOrEqual(116);
      expect(fly.y).toBeLessThanOrEqual(SCENE_HEIGHT);
    }
  });
});
