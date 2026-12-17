import { describe, expect, it, vi } from 'vitest';
import {
  isEscapeKeyLockSupported,
  isFullscreenActive,
  isFullscreenSupported,
  lockEscapeKeyForFullscreen,
  shouldPromptLandscape,
  toggleFullscreen,
  unlockEscapeKeyForFullscreen,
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

  it('bloquea Escape con Keyboard Lock al entrar a Pantalla Completa y lo libera al salir (B-009)', async () => {
    let activeElement: Element | null = null;
    const lockMock = vi.fn(async () => {});
    const unlockMock = vi.fn();

    const fakeNav = {
      keyboard: {
        lock: lockMock,
        unlock: unlockMock,
      },
    } as unknown as Navigator;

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

    expect(isEscapeKeyLockSupported(fakeNav)).toBe(true);

    const entered = await toggleFullscreen(fakeTarget, fakeDoc, false, fakeNav);
    expect(entered).toBe(true);
    expect(lockMock).toHaveBeenCalledWith(['Escape']);

    const exited = await toggleFullscreen(fakeTarget, fakeDoc, false, fakeNav);
    expect(exited).toBe(false);
    expect(unlockMock).toHaveBeenCalledTimes(1);
  });

  it('degrada sin errores si el navegador no soporta Keyboard Lock o si lock() falla', async () => {
    const unsupportedNav = {} as Navigator;
    expect(isEscapeKeyLockSupported(unsupportedNav)).toBe(false);
    expect(await lockEscapeKeyForFullscreen(unsupportedNav)).toBe(false);
    expect(() => unlockEscapeKeyForFullscreen(unsupportedNav)).not.toThrow();

    const rejectingNav = {
      keyboard: {
        lock: vi.fn(async () => {
          throw new Error('Not allowed');
        }),
        unlock: vi.fn(() => {
          throw new Error('Already unlocked');
        }),
      },
    } as unknown as Navigator;

    expect(await lockEscapeKeyForFullscreen(rejectingNav)).toBe(false);
    expect(() => unlockEscapeKeyForFullscreen(rejectingNav)).not.toThrow();
  });
});
