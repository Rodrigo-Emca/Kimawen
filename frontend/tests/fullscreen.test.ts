import { describe, expect, it, vi } from 'vitest';
import {
  isFullscreenActive,
  isFullscreenSupported,
  shouldPromptLandscape,
  toggleFullscreen,
} from '../src/platform/fullscreen';

describe('shouldPromptLandscape', () => {
  it('pide girar a horizontal solo en dispositivos táctiles en orientación vertical', () => {
    expect(shouldPromptLandscape(390, 844, true)).toBe(true);
    expect(shouldPromptLandscape(844, 390, true)).toBe(false);
    expect(shouldPromptLandscape(500, 900, false)).toBe(false);
    expect(shouldPromptLandscape(1920, 1080, false)).toBe(false);
  });
});

describe('toggleFullscreen', () => {
  it('entra y sale de pantalla completa usando la Fullscreen API estándar', async () => {
    let activeElement: Element | null = null;

    const fakeTarget = {
      requestFullscreen: vi.fn(async () => {
        activeElement = fakeTarget as unknown as Element;
      }),
    } as unknown as HTMLElement;

    const fakeDoc = {
      fullscreenEnabled: true,
      get fullscreenElement() {
        return activeElement;
      },
      exitFullscreen: vi.fn(async () => {
        activeElement = null;
      }),
    } as unknown as Document;

    expect(isFullscreenSupported(fakeDoc)).toBe(true);
    expect(isFullscreenActive(fakeDoc)).toBe(false);

    const entered = await toggleFullscreen(fakeTarget, fakeDoc, false);
    expect(entered).toBe(true);
    expect(isFullscreenActive(fakeDoc)).toBe(true);

    const exited = await toggleFullscreen(fakeTarget, fakeDoc, false);
    expect(exited).toBe(false);
    expect(isFullscreenActive(fakeDoc)).toBe(false);
  });

  it('devuelve false sin lanzar error si el navegador no soporta Fullscreen API', async () => {
    const unsupportedDoc = { fullscreenEnabled: false, fullscreenElement: null } as unknown as Document;
    const fakeTarget = {} as HTMLElement;

    expect(isFullscreenSupported(unsupportedDoc)).toBe(false);
    expect(await toggleFullscreen(fakeTarget, unsupportedDoc, false)).toBe(false);
  });
});
