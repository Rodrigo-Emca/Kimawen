export type AudioChannel = 'music' | 'ambient' | 'sfx';

export type BgmTrackId =
  | 'bgm_menu_atardecer'
  | 'bgm_valle_dia'
  | 'bgm_libro_viajero'
  | 'bgm_test_viajero'
  | 'bgm_valle_noche'
  | 'bgm_pueblo_mercado';

export type AmbientTrackId = 'amb_viento_y_pajaros' | 'amb_noche_grillos' | 'amb_fogata_suave';

export type SfxId =
  // A. UI y Libro «Guía del Viajero»
  | 'sfx_ui_click'
  | 'sfx_ui_hover'
  | 'sfx_libro_abrir'
  | 'sfx_libro_cerrar'
  | 'sfx_libro_pagina'
  | 'sfx_carta_voltear'
  | 'sfx_mapa_marcador'
  | 'sfx_notif_suave'
  // B. Movimiento del personaje
  | 'sfx_paso_pasto_01'
  | 'sfx_paso_pasto_02'
  | 'sfx_paso_tierra_01'
  | 'sfx_paso_tierra_02'
  | 'sfx_paso_madera_01'
  | 'sfx_paso_madera_02'
  | 'sfx_salto'
  | 'sfx_aterrizaje'
  // C. Interactividad por PS y Granja
  | 'sfx_tala_golpe'
  | 'sfx_tala_caida'
  | 'sfx_minar_golpe'
  | 'sfx_sembrar'
  | 'sfx_regar'
  | 'sfx_cosechar'
  // D. Almacenamiento Dual: Cofre y Mochila
  | 'sfx_cofre_abrir'
  | 'sfx_cofre_cerrar'
  | 'sfx_mochila_abrir'
  | 'sfx_item_tomar'
  | 'sfx_item_soltar'
  | 'sfx_item_error'
  // E. Emotes
  | 'sfx_emote_silbido';

export type AudioCueId = BgmTrackId | AmbientTrackId | SfxId;

export type FootstepSurface = 'grass' | 'dirt' | 'wood';

export interface AudioCueDefinition {
  readonly id: AudioCueId;
  readonly channel: AudioChannel;
  readonly label: string;
  readonly baseGain: number;
  readonly minIntervalMs: number;
  readonly pitchJitter: number;
  readonly loop: boolean;
  readonly suggestedFile: string;
}

export interface AudioManifest {
  readonly version: number;
  /** Mapa `cueId -> ruta relativa dentro de public/audio/` (ej. `bgm/bgm_menu_atardecer.ogg`) */
  readonly tracks: Readonly<Record<string, string>>;
  /** Acreditaciones opcionales (ej. `"Made with ElevenMusic"`) */
  readonly credits: readonly string[];
}

export const EMPTY_AUDIO_MANIFEST: AudioManifest = {
  version: 1,
  tracks: {},
  credits: [],
};

export const AUDIO_CATALOG: Readonly<Record<AudioCueId, AudioCueDefinition>> = {
  // ── BGM ─────────────────────────────────────────────────────────────────
  bgm_menu_atardecer: {
    id: 'bgm_menu_atardecer',
    channel: 'music',
    label: 'Atardecer en el Valle (Menú)',
    baseGain: 0.72,
    minIntervalMs: 0,
    pitchJitter: 0,
    loop: true,
    suggestedFile: 'bgm/bgm_menu_atardecer.ogg',
  },
  bgm_valle_dia: {
    id: 'bgm_valle_dia',
    channel: 'music',
    label: 'Brisa del Valle (Día)',
    baseGain: 0.68,
    minIntervalMs: 0,
    pitchJitter: 0,
    loop: true,
    suggestedFile: 'bgm/bgm_valle_dia.ogg',
  },
  bgm_libro_viajero: {
    id: 'bgm_libro_viajero',
    channel: 'music',
    label: 'Guía del Viajero (Libro)',
    baseGain: 0.62,
    minIntervalMs: 0,
    pitchJitter: 0,
    loop: true,
    suggestedFile: 'bgm/bgm_libro_viajero.ogg',
  },
  bgm_test_viajero: {
    id: 'bgm_test_viajero',
    channel: 'music',
    label: 'Test del Viajero',
    baseGain: 0.68,
    minIntervalMs: 0,
    pitchJitter: 0,
    loop: true,
    suggestedFile: 'bgm/bgm_test_viajero.ogg',
  },
  bgm_valle_noche: {
    id: 'bgm_valle_noche',
    channel: 'music',
    label: 'Noche en la Cabaña',
    baseGain: 0.64,
    minIntervalMs: 0,
    pitchJitter: 0,
    loop: true,
    suggestedFile: 'bgm/bgm_valle_noche.ogg',
  },
  bgm_pueblo_mercado: {
    id: 'bgm_pueblo_mercado',
    channel: 'music',
    label: 'Pueblo y Mercado',
    baseGain: 0.7,
    minIntervalMs: 0,
    pitchJitter: 0,
    loop: true,
    suggestedFile: 'bgm/bgm_pueblo_mercado.ogg',
  },

  // ── Ambiente ────────────────────────────────────────────────────────────
  amb_viento_y_pajaros: {
    id: 'amb_viento_y_pajaros',
    channel: 'ambient',
    label: 'Viento suave y pájaros del valle',
    baseGain: 0.55,
    minIntervalMs: 0,
    pitchJitter: 0,
    loop: true,
    suggestedFile: 'ambient/amb_viento_y_pajaros.ogg',
  },
  amb_noche_grillos: {
    id: 'amb_noche_grillos',
    channel: 'ambient',
    label: 'Grillos nocturnos',
    baseGain: 0.5,
    minIntervalMs: 0,
    pitchJitter: 0,
    loop: true,
    suggestedFile: 'ambient/amb_noche_grillos.ogg',
  },
  amb_fogata_suave: {
    id: 'amb_fogata_suave',
    channel: 'ambient',
    label: 'Fogata y chimenea suave',
    baseGain: 0.52,
    minIntervalMs: 0,
    pitchJitter: 0,
    loop: true,
    suggestedFile: 'ambient/amb_fogata_suave.ogg',
  },

  // ── A. UI y Libro ───────────────────────────────────────────────────────
  sfx_ui_click: {
    id: 'sfx_ui_click',
    channel: 'sfx',
    label: 'Clic UI madera cálida',
    baseGain: 0.58,
    minIntervalMs: 45,
    pitchJitter: 0.04,
    loop: false,
    suggestedFile: 'sfx/sfx_ui_click.ogg',
  },
  sfx_ui_hover: {
    id: 'sfx_ui_hover',
    channel: 'sfx',
    label: 'Hover sutil UI',
    baseGain: 0.24,
    minIntervalMs: 55,
    pitchJitter: 0.03,
    loop: false,
    suggestedFile: 'sfx/sfx_ui_hover.ogg',
  },
  sfx_libro_abrir: {
    id: 'sfx_libro_abrir',
    channel: 'sfx',
    label: 'Abrir Guía del Viajero',
    baseGain: 0.72,
    minIntervalMs: 120,
    pitchJitter: 0.03,
    loop: false,
    suggestedFile: 'sfx/sfx_libro_abrir.ogg',
  },
  sfx_libro_cerrar: {
    id: 'sfx_libro_cerrar',
    channel: 'sfx',
    label: 'Cerrar Guía del Viajero',
    baseGain: 0.7,
    minIntervalMs: 120,
    pitchJitter: 0.03,
    loop: false,
    suggestedFile: 'sfx/sfx_libro_cerrar.ogg',
  },
  sfx_libro_pagina: {
    id: 'sfx_libro_pagina',
    channel: 'sfx',
    label: 'Pasar página de pergamino',
    baseGain: 0.62,
    minIntervalMs: 90,
    pitchJitter: 0.06,
    loop: false,
    suggestedFile: 'sfx/sfx_libro_pagina.ogg',
  },
  sfx_carta_voltear: {
    id: 'sfx_carta_voltear',
    channel: 'sfx',
    label: 'Voltear carta 3D del Test',
    baseGain: 0.68,
    minIntervalMs: 90,
    pitchJitter: 0.05,
    loop: false,
    suggestedFile: 'sfx/sfx_carta_voltear.ogg',
  },
  sfx_mapa_marcador: {
    id: 'sfx_mapa_marcador',
    channel: 'sfx',
    label: 'Colocar marcador en el Atlas',
    baseGain: 0.65,
    minIntervalMs: 90,
    pitchJitter: 0.05,
    loop: false,
    suggestedFile: 'sfx/sfx_mapa_marcador.ogg',
  },
  sfx_notif_suave: {
    id: 'sfx_notif_suave',
    channel: 'sfx',
    label: 'Notificación cálida',
    baseGain: 0.56,
    minIntervalMs: 220,
    pitchJitter: 0.02,
    loop: false,
    suggestedFile: 'sfx/sfx_notif_suave.ogg',
  },

  // ── B. Movimiento ───────────────────────────────────────────────────────
  sfx_paso_pasto_01: {
    id: 'sfx_paso_pasto_01',
    channel: 'sfx',
    label: 'Paso en pasto 01',
    baseGain: 0.34,
    minIntervalMs: 120,
    pitchJitter: 0.09,
    loop: false,
    suggestedFile: 'sfx/sfx_paso_pasto_01.ogg',
  },
  sfx_paso_pasto_02: {
    id: 'sfx_paso_pasto_02',
    channel: 'sfx',
    label: 'Paso en pasto 02',
    baseGain: 0.34,
    minIntervalMs: 120,
    pitchJitter: 0.09,
    loop: false,
    suggestedFile: 'sfx/sfx_paso_pasto_02.ogg',
  },
  sfx_paso_tierra_01: {
    id: 'sfx_paso_tierra_01',
    channel: 'sfx',
    label: 'Paso en tierra 01',
    baseGain: 0.38,
    minIntervalMs: 120,
    pitchJitter: 0.09,
    loop: false,
    suggestedFile: 'sfx/sfx_paso_tierra_01.ogg',
  },
  sfx_paso_tierra_02: {
    id: 'sfx_paso_tierra_02',
    channel: 'sfx',
    label: 'Paso en tierra 02',
    baseGain: 0.38,
    minIntervalMs: 120,
    pitchJitter: 0.09,
    loop: false,
    suggestedFile: 'sfx/sfx_paso_tierra_02.ogg',
  },
  sfx_paso_madera_01: {
    id: 'sfx_paso_madera_01',
    channel: 'sfx',
    label: 'Paso en madera 01',
    baseGain: 0.44,
    minIntervalMs: 120,
    pitchJitter: 0.08,
    loop: false,
    suggestedFile: 'sfx/sfx_paso_madera_01.ogg',
  },
  sfx_paso_madera_02: {
    id: 'sfx_paso_madera_02',
    channel: 'sfx',
    label: 'Paso en madera 02',
    baseGain: 0.44,
    minIntervalMs: 120,
    pitchJitter: 0.08,
    loop: false,
    suggestedFile: 'sfx/sfx_paso_madera_02.ogg',
  },
  sfx_salto: {
    id: 'sfx_salto',
    channel: 'sfx',
    label: 'Salto corto',
    baseGain: 0.52,
    minIntervalMs: 140,
    pitchJitter: 0.05,
    loop: false,
    suggestedFile: 'sfx/sfx_salto.ogg',
  },
  sfx_aterrizaje: {
    id: 'sfx_aterrizaje',
    channel: 'sfx',
    label: 'Aterrizaje suave',
    baseGain: 0.48,
    minIntervalMs: 140,
    pitchJitter: 0.06,
    loop: false,
    suggestedFile: 'sfx/sfx_aterrizaje.ogg',
  },

  // ── C. Interactividad y Granja ──────────────────────────────────────────
  sfx_tala_golpe: {
    id: 'sfx_tala_golpe',
    channel: 'sfx',
    label: 'Golpe de tala en madera',
    baseGain: 0.72,
    minIntervalMs: 120,
    pitchJitter: 0.08,
    loop: false,
    suggestedFile: 'sfx/sfx_tala_golpe.ogg',
  },
  sfx_tala_caida: {
    id: 'sfx_tala_caida',
    channel: 'sfx',
    label: 'Caída de árbol / recurso completado',
    baseGain: 0.82,
    minIntervalMs: 250,
    pitchJitter: 0.04,
    loop: false,
    suggestedFile: 'sfx/sfx_tala_caida.ogg',
  },
  sfx_minar_golpe: {
    id: 'sfx_minar_golpe',
    channel: 'sfx',
    label: 'Golpe de pico en piedra',
    baseGain: 0.72,
    minIntervalMs: 120,
    pitchJitter: 0.08,
    loop: false,
    suggestedFile: 'sfx/sfx_minar_golpe.ogg',
  },
  sfx_sembrar: {
    id: 'sfx_sembrar',
    channel: 'sfx',
    label: 'Sembrar semilla en parcela',
    baseGain: 0.65,
    minIntervalMs: 120,
    pitchJitter: 0.06,
    loop: false,
    suggestedFile: 'sfx/sfx_sembrar.ogg',
  },
  sfx_regar: {
    id: 'sfx_regar',
    channel: 'sfx',
    label: 'Regar cultivo',
    baseGain: 0.68,
    minIntervalMs: 160,
    pitchJitter: 0.05,
    loop: false,
    suggestedFile: 'sfx/sfx_regar.ogg',
  },
  sfx_cosechar: {
    id: 'sfx_cosechar',
    channel: 'sfx',
    label: 'Cosechar fruto maduro',
    baseGain: 0.72,
    minIntervalMs: 120,
    pitchJitter: 0.05,
    loop: false,
    suggestedFile: 'sfx/sfx_cosechar.ogg',
  },

  // ── D. Almacenamiento Dual ──────────────────────────────────────────────
  sfx_cofre_abrir: {
    id: 'sfx_cofre_abrir',
    channel: 'sfx',
    label: 'Abrir cofre de madera',
    baseGain: 0.7,
    minIntervalMs: 140,
    pitchJitter: 0.03,
    loop: false,
    suggestedFile: 'sfx/sfx_cofre_abrir.ogg',
  },
  sfx_cofre_cerrar: {
    id: 'sfx_cofre_cerrar',
    channel: 'sfx',
    label: 'Cerrar cofre de madera',
    baseGain: 0.68,
    minIntervalMs: 140,
    pitchJitter: 0.03,
    loop: false,
    suggestedFile: 'sfx/sfx_cofre_cerrar.ogg',
  },
  sfx_mochila_abrir: {
    id: 'sfx_mochila_abrir',
    channel: 'sfx',
    label: 'Abrir mochila / cambiar bolsillo',
    baseGain: 0.54,
    minIntervalMs: 90,
    pitchJitter: 0.05,
    loop: false,
    suggestedFile: 'sfx/sfx_mochila_abrir.ogg',
  },
  sfx_item_tomar: {
    id: 'sfx_item_tomar',
    channel: 'sfx',
    label: 'Tomar ítem',
    baseGain: 0.56,
    minIntervalMs: 55,
    pitchJitter: 0.05,
    loop: false,
    suggestedFile: 'sfx/sfx_item_tomar.ogg',
  },
  sfx_item_soltar: {
    id: 'sfx_item_soltar',
    channel: 'sfx',
    label: 'Soltar / mover ítem',
    baseGain: 0.6,
    minIntervalMs: 55,
    pitchJitter: 0.05,
    loop: false,
    suggestedFile: 'sfx/sfx_item_soltar.ogg',
  },
  sfx_item_error: {
    id: 'sfx_item_error',
    channel: 'sfx',
    label: 'Error de slot o sin espacio',
    baseGain: 0.58,
    minIntervalMs: 140,
    pitchJitter: 0.02,
    loop: false,
    suggestedFile: 'sfx/sfx_item_error.ogg',
  },

  // ── E. Emotes ───────────────────────────────────────────────────────────
  sfx_emote_silbido: {
    id: 'sfx_emote_silbido',
    channel: 'sfx',
    label: 'Silbido alegre en reposo',
    baseGain: 0.52,
    minIntervalMs: 1200,
    pitchJitter: 0.04,
    loop: false,
    suggestedFile: 'sfx/sfx_emote_silbido.ogg',
  },
};

export function getAudioCueDefinition(id: AudioCueId): AudioCueDefinition {
  return AUDIO_CATALOG[id];
}

/**
 * Clasifica la superficie bajo los pies del jugador para elegir pasos orgánicos.
 */
export function resolveFootstepSurface(
  terrainId: string | null | undefined,
  surfaceElevation: number,
  hasTilledSoil = false
): FootstepSurface {
  if (surfaceElevation > 0.05) {
    return 'wood';
  }
  if (hasTilledSoil) {
    return 'dirt';
  }
  if (!terrainId) {
    return 'grass';
  }
  const lower = terrainId.toLowerCase();
  if (
    lower.includes('dirt') ||
    lower.includes('sand') ||
    lower.includes('stone') ||
    lower.includes('cobble') ||
    lower.includes('soil')
  ) {
    return 'dirt';
  }
  if (lower.includes('wood') || lower.includes('bridge') || lower.includes('dock')) {
    return 'wood';
  }
  return 'grass';
}

export function pickFootstepSfxId(surface: FootstepSurface, stepIndex: number): SfxId {
  const odd = Math.abs(stepIndex) % 2 === 1;
  if (surface === 'wood') {
    return odd ? 'sfx_paso_madera_02' : 'sfx_paso_madera_01';
  }
  if (surface === 'dirt') {
    return odd ? 'sfx_paso_tierra_02' : 'sfx_paso_tierra_01';
  }
  return odd ? 'sfx_paso_pasto_02' : 'sfx_paso_pasto_01';
}

/**
 * Decide si un golpe de recolección suena a piedra/minería o a madera/tala.
 */
export function resolveHarvestHitSfxId(
  assetId: string,
  requiredToolTag?: string | null
): 'sfx_tala_golpe' | 'sfx_minar_golpe' {
  const lowerAsset = assetId.toLowerCase();
  const lowerTool = (requiredToolTag ?? '').toLowerCase();
  if (
    lowerTool.includes('pick') ||
    lowerTool.includes('pico') ||
    lowerAsset.includes('rock') ||
    lowerAsset.includes('stone') ||
    lowerAsset.includes('ore') ||
    lowerAsset.includes('mineral')
  ) {
    return 'sfx_minar_golpe';
  }
  return 'sfx_tala_golpe';
}

/**
 * Parsea de forma segura `public/audio/manifest.json` para habilitar archivos reales `.ogg`/`.mp3`
 * sin romper el motor si el archivo está vacío o parcialmente editado.
 */
export function parseAudioManifest(raw: unknown): AudioManifest {
  if (!raw || typeof raw !== 'object') {
    return EMPTY_AUDIO_MANIFEST;
  }
  const obj = raw as Record<string, unknown>;
  const version = typeof obj.version === 'number' && Number.isFinite(obj.version) ? obj.version : 1;

  const tracks: Record<string, string> = {};
  if (obj.tracks && typeof obj.tracks === 'object' && !Array.isArray(obj.tracks)) {
    for (const [key, value] of Object.entries(obj.tracks as Record<string, unknown>)) {
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (trimmed && !trimmed.includes('..') && !/^https?:\/\//i.test(trimmed)) {
          tracks[key] = trimmed.replace(/^\/+/, '');
        }
      }
    }
  }

  const credits: string[] = [];
  if (Array.isArray(obj.credits)) {
    for (const item of obj.credits) {
      if (typeof item === 'string' && item.trim()) {
        credits.push(item.trim());
      }
    }
  }

  return { version, tracks, credits };
}

/**
 * Construye la URL pública relativa a `./audio/` si el cue está declarado en `manifest.json`.
 */
export function resolveManifestTrackUrl(
  manifest: AudioManifest,
  id: AudioCueId,
  basePath = './audio/'
): string | null {
  const entry = manifest.tracks[id];
  if (!entry) return null;
  const normalizedBase = basePath.endsWith('/') ? basePath : `${basePath}/`;
  return `${normalizedBase}${entry}`;
}
