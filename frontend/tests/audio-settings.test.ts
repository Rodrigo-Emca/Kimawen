import { describe, expect, it, vi } from 'vitest';
import {
  AudioSettingsStore,
  clampVolume,
  DEFAULT_AUDIO_SETTINGS,
  type StorageLike,
} from '../src/core/services/audio-settings';

class MemoryStorage implements StorageLike {
  private readonly data = new Map<string, string>();

  public getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  public setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

describe('clampVolume', () => {
  it('limita valores al rango [0, 1] y maneja no finitos', () => {
    expect(clampVolume(-0.5)).toBe(0);
    expect(clampVolume(1.8)).toBe(1);
    expect(clampVolume(0.456)).toBe(0.46);
    expect(clampVolume(Number.NaN)).toBe(0);
  });
});

describe('AudioSettingsStore', () => {
  it('usa valores por defecto de 3 canales, persiste cambios y notifica suscriptores', () => {
    const storage = new MemoryStorage();
    const store = new AudioSettingsStore(storage);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    expect(store.getSettings()).toEqual(DEFAULT_AUDIO_SETTINGS);

    store.setSfxVolume(0.9);
    store.setMusicVolume(0.15);
    store.setAmbientVolume(0.55);
    expect(store.getSettings()).toEqual({
      sfxVolume: 0.9,
      musicVolume: 0.15,
      ambientVolume: 0.55,
    });
    expect(listener).toHaveBeenCalledTimes(3);

    const reloaded = new AudioSettingsStore(storage);
    expect(reloaded.getSettings()).toEqual({
      sfxVolume: 0.9,
      musicVolume: 0.15,
      ambientVolume: 0.55,
    });

    unsubscribe();
    reloaded.resetDefaults();
    expect(reloaded.getSettings()).toEqual(DEFAULT_AUDIO_SETTINGS);
  });

  it('tolera JSON corrupto o valores fuera de rango en storage', () => {
    const storage = new MemoryStorage();
    storage.setItem('kimawen_audio_settings', '{invalido');
    expect(new AudioSettingsStore(storage).getSettings()).toEqual(DEFAULT_AUDIO_SETTINGS);

    storage.setItem(
      'kimawen_audio_settings',
      JSON.stringify({ sfxVolume: 2.5, musicVolume: -1, ambientVolume: 3 })
    );
    expect(new AudioSettingsStore(storage).getSettings()).toEqual({
      sfxVolume: 1,
      musicVolume: 0,
      ambientVolume: 1,
    });
  });

  it('conserva compatibilidad con saves legacy de 2 canales y clave kymos_audio_settings', () => {
    const storage = new MemoryStorage();
    storage.setItem('kymos_audio_settings', JSON.stringify({ sfxVolume: 0.5, musicVolume: 0.25 }));
    expect(new AudioSettingsStore(storage).getSettings()).toEqual({
      sfxVolume: 0.5,
      musicVolume: 0.25,
      ambientVolume: DEFAULT_AUDIO_SETTINGS.ambientVolume,
    });
  });
});
