import { describe, expect, it } from 'vitest';
import {
  AUDIO_CATALOG,
  EMPTY_AUDIO_MANIFEST,
  parseAudioManifest,
  pickFootstepSfxId,
  resolveFootstepSurface,
  resolveHarvestHitSfxId,
  resolveManifestTrackUrl,
} from '../src/core/audio';
import {
  createDefaultObjectInteractivityConfig,
  resolveObjectActionSfx,
} from '../src/core/gameplay';

describe('audio-catalog', () => {
  it('incluye todas las pistas BGM, ambientes y SFX prioritarios con ganancia válida', () => {
    const entries = Object.values(AUDIO_CATALOG);
    expect(entries.length).toBeGreaterThanOrEqual(30);
    for (const cue of entries) {
      expect(cue.baseGain).toBeGreaterThan(0);
      expect(cue.baseGain).toBeLessThanOrEqual(1);
      expect(cue.suggestedFile.endsWith('.ogg')).toBe(true);
    }
    expect(AUDIO_CATALOG.bgm_menu_atardecer.channel).toBe('music');
    expect(AUDIO_CATALOG.amb_viento_y_pajaros.channel).toBe('ambient');
    expect(AUDIO_CATALOG.sfx_libro_pagina.channel).toBe('sfx');
  });

  it('clasifica correctamente superficies de pasos (puente madera, tierra, pasto)', () => {
    expect(resolveFootstepSurface('terrain-grass-warm', 0.22, false)).toBe('wood');
    expect(resolveFootstepSurface('terrain-grass-warm', 0, true)).toBe('dirt');
    expect(resolveFootstepSurface('terrain-dirt-path', 0, false)).toBe('dirt');
    expect(resolveFootstepSurface('terrain-stone-cobble', 0, false)).toBe('dirt');
    expect(resolveFootstepSurface('terrain-grass-flowers', 0, false)).toBe('grass');

    expect(pickFootstepSfxId('wood', 0)).toBe('sfx_paso_madera_01');
    expect(pickFootstepSfxId('wood', 1)).toBe('sfx_paso_madera_02');
    expect(pickFootstepSfxId('dirt', 2)).toBe('sfx_paso_tierra_01');
    expect(pickFootstepSfxId('grass', 3)).toBe('sfx_paso_pasto_02');
  });

  it('distingue impacto de tala vs minería según asset o herramienta', () => {
    expect(resolveHarvestHitSfxId('tree-oak-warm', 'axe')).toBe('sfx_tala_golpe');
    expect(resolveHarvestHitSfxId('res-rock-mossy', 'pickaxe')).toBe('sfx_minar_golpe');
    expect(resolveHarvestHitSfxId('res-stone-boulder', null)).toBe('sfx_minar_golpe');
  });

  it('parsea manifest.json filtrando rutas inseguras y conservando créditos', () => {
    expect(parseAudioManifest(null)).toEqual(EMPTY_AUDIO_MANIFEST);

    const parsed = parseAudioManifest({
      version: 1,
      tracks: {
        bgm_menu_atardecer: '/bgm/bgm_menu_atardecer.mp3',
        sfx_ui_click: 'sfx/click.ogg',
        inseguro_traversal: '../secret.ogg',
        inseguro_url: 'https://evil.test/a.mp3',
      },
      credits: ['Made with ElevenMusic', '  ', 'Kenney.nl (CC0)'],
    });

    expect(parsed.tracks).toEqual({
      bgm_menu_atardecer: 'bgm/bgm_menu_atardecer.mp3',
      sfx_ui_click: 'sfx/click.ogg',
    });
    expect(parsed.credits).toEqual(['Made with ElevenMusic', 'Kenney.nl (CC0)']);
    expect(resolveManifestTrackUrl(parsed, 'bgm_menu_atardecer')).toBe(
      './audio/bgm/bgm_menu_atardecer.mp3'
    );
    expect(resolveManifestTrackUrl(parsed, 'bgm_valle_dia')).toBeNull();
  });

  it('resuelve sonidos personalizados por objeto respetando fallback y silencio explícito (none)', () => {
    const base = createDefaultObjectInteractivityConfig('tree-oak-warm');

    // Sin override -> usa fallback
    expect(resolveObjectActionSfx(base, 'onHitSfx', 'sfx_tala_golpe')).toBe('sfx_tala_golpe');
    expect(resolveObjectActionSfx(base, 'onInspectSfx', null)).toBeNull();

    // Con override personalizado -> usa el SFX configurado
    const custom = {
      ...base,
      sounds: {
        onHitSfx: 'sfx_minar_golpe' as const,
        onDestroySfx: 'none' as const,
      },
    };
    expect(resolveObjectActionSfx(custom, 'onHitSfx', 'sfx_tala_golpe')).toBe('sfx_minar_golpe');
    expect(resolveObjectActionSfx(custom, 'onDestroySfx', 'sfx_tala_caida')).toBeNull();
  });
});
