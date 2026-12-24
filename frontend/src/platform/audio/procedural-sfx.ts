import type { SfxId } from '../../core/audio';

const noiseBufferCache = new WeakMap<AudioContext, { white: AudioBuffer; warm: AudioBuffer }>();

function getNoiseBuffers(ctx: AudioContext): { white: AudioBuffer; warm: AudioBuffer } {
  const existing = noiseBufferCache.get(ctx);
  if (existing) return existing;

  const length = Math.max(1, Math.floor(ctx.sampleRate * 1.5));
  const white = ctx.createBuffer(1, length, ctx.sampleRate);
  const warm = ctx.createBuffer(1, length, ctx.sampleRate);
  const whiteData = white.getChannelData(0);
  const warmData = warm.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i += 1) {
    const w = Math.random() * 2 - 1;
    whiteData[i] = w;
    // Filtro rosa/cálido suave para papel, pasto, brisa y hojas
    b0 = 0.997 * b0 + w * 0.029;
    b1 = 0.985 * b1 + w * 0.032;
    b2 = 0.95 * b2 + w * 0.048;
    warmData[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.14) * 1.6));
  }

  const pair = { white, warm };
  noiseBufferCache.set(ctx, pair);
  return pair;
}

function playTone(
  ctx: AudioContext,
  dest: AudioNode,
  opts: {
    type?: OscillatorType;
    startFreq: number;
    endFreq?: number;
    startTime: number;
    duration: number;
    gain: number;
    attack?: number;
  }
): void {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(Math.max(30, opts.startFreq), opts.startTime);
  if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(30, opts.endFreq),
      opts.startTime + opts.duration
    );
  }

  const attack = Math.min(opts.attack ?? 0.008, opts.duration * 0.4);
  env.gain.setValueAtTime(0.0001, opts.startTime);
  env.gain.linearRampToValueAtTime(opts.gain, opts.startTime + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

  osc.connect(env);
  env.connect(dest);
  osc.start(opts.startTime);
  osc.stop(opts.startTime + opts.duration + 0.02);
}

function playFilteredNoise(
  ctx: AudioContext,
  dest: AudioNode,
  opts: {
    warm?: boolean;
    filterType: BiquadFilterType;
    startFreq: number;
    endFreq?: number;
    q?: number;
    startTime: number;
    duration: number;
    gain: number;
    attack?: number;
  }
): void {
  const buffers = getNoiseBuffers(ctx);
  const src = ctx.createBufferSource();
  src.buffer = opts.warm ? buffers.warm : buffers.white;
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType;
  filter.Q.value = opts.q ?? 1.2;
  filter.frequency.setValueAtTime(opts.startFreq, opts.startTime);
  if (opts.endFreq !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(40, opts.endFreq),
      opts.startTime + opts.duration
    );
  }

  const env = ctx.createGain();
  const attack = Math.min(opts.attack ?? 0.012, opts.duration * 0.4);
  env.gain.setValueAtTime(0.0001, opts.startTime);
  env.gain.linearRampToValueAtTime(opts.gain, opts.startTime + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, opts.startTime + opts.duration);

  src.connect(filter);
  filter.connect(env);
  env.connect(dest);

  const offset = Math.random() * 0.5;
  src.start(opts.startTime, offset);
  src.stop(opts.startTime + opts.duration + 0.03);
}

/**
 * Sintetizador cálido y orgánico de respaldo (Web Audio API) para todos los SFX de Kimawen.
 * Se ejecuta cuando el cue no tiene un archivo `.ogg`/`.mp3` registrado en `public/audio/manifest.json`.
 */
export function playProceduralSfx(
  ctx: AudioContext,
  destination: AudioNode,
  id: SfxId,
  gainScale: number,
  pitchRate: number
): void {
  const now = ctx.currentTime + 0.004;
  const g = Math.max(0.01, gainScale);
  const p = Math.max(0.7, Math.min(1.4, pitchRate));

  switch (id) {
    // ── A. UI y Libro ───────────────────────────────────────────────────
    case 'sfx_ui_click': {
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 510 * p,
        endFreq: 250 * p,
        startTime: now,
        duration: 0.065,
        gain: 0.28 * g,
        attack: 0.004,
      });
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 980 * p,
        endFreq: 720 * p,
        startTime: now,
        duration: 0.03,
        gain: 0.1 * g,
        attack: 0.002,
      });
      return;
    }

    case 'sfx_ui_hover': {
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 340 * p,
        endFreq: 390 * p,
        startTime: now,
        duration: 0.04,
        gain: 0.12 * g,
        attack: 0.005,
      });
      return;
    }

    case 'sfx_libro_abrir': {
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 148 * p,
        endFreq: 86 * p,
        startTime: now,
        duration: 0.13,
        gain: 0.28 * g,
        attack: 0.008,
      });
      playFilteredNoise(ctx, destination, {
        warm: true,
        filterType: 'bandpass',
        startFreq: 900 * p,
        endFreq: 2100 * p,
        q: 1.0,
        startTime: now + 0.03,
        duration: 0.24,
        gain: 0.34 * g,
        attack: 0.04,
      });
      return;
    }

    case 'sfx_libro_cerrar': {
      playFilteredNoise(ctx, destination, {
        warm: true,
        filterType: 'bandpass',
        startFreq: 1700 * p,
        endFreq: 720 * p,
        q: 1.1,
        startTime: now,
        duration: 0.11,
        gain: 0.22 * g,
        attack: 0.01,
      });
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 165 * p,
        endFreq: 68 * p,
        startTime: now + 0.04,
        duration: 0.14,
        gain: 0.36 * g,
        attack: 0.005,
      });
      return;
    }

    case 'sfx_libro_pagina': {
      playFilteredNoise(ctx, destination, {
        warm: true,
        filterType: 'bandpass',
        startFreq: 1100 * p,
        endFreq: 2450 * p,
        q: 1.4,
        startTime: now,
        duration: 0.14,
        gain: 0.28 * g,
        attack: 0.025,
      });
      playFilteredNoise(ctx, destination, {
        warm: true,
        filterType: 'bandpass',
        startFreq: 1900 * p,
        endFreq: 950 * p,
        q: 1.2,
        startTime: now + 0.11,
        duration: 0.13,
        gain: 0.2 * g,
        attack: 0.02,
      });
      return;
    }

    case 'sfx_carta_voltear': {
      playFilteredNoise(ctx, destination, {
        warm: true,
        filterType: 'bandpass',
        startFreq: 1400 * p,
        endFreq: 2600 * p,
        q: 1.5,
        startTime: now,
        duration: 0.11,
        gain: 0.26 * g,
        attack: 0.01,
      });
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 659.25 * p, // E5
        startTime: now + 0.04,
        duration: 0.24,
        gain: 0.18 * g,
        attack: 0.008,
      });
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 987.77 * p, // B5
        startTime: now + 0.09,
        duration: 0.28,
        gain: 0.15 * g,
        attack: 0.01,
      });
      return;
    }

    case 'sfx_mapa_marcador': {
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 640 * p,
        endFreq: 380 * p,
        startTime: now,
        duration: 0.075,
        gain: 0.26 * g,
        attack: 0.004,
      });
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 880 * p,
        startTime: now + 0.045,
        duration: 0.16,
        gain: 0.16 * g,
        attack: 0.006,
      });
      return;
    }

    case 'sfx_notif_suave': {
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 783.99 * p, // G5
        startTime: now,
        duration: 0.22,
        gain: 0.18 * g,
        attack: 0.008,
      });
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 1174.66 * p, // D6
        startTime: now + 0.1,
        duration: 0.3,
        gain: 0.14 * g,
        attack: 0.01,
      });
      return;
    }

    // ── B. Movimiento ───────────────────────────────────────────────────
    case 'sfx_paso_pasto_01':
    case 'sfx_paso_pasto_02': {
      const alt = id.endsWith('02') ? 1.07 : 0.94;
      playFilteredNoise(ctx, destination, {
        warm: true,
        filterType: 'bandpass',
        startFreq: 1350 * p * alt,
        endFreq: 820 * p * alt,
        q: 1.3,
        startTime: now,
        duration: 0.075,
        gain: 0.26 * g,
        attack: 0.008,
      });
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 105 * p * alt,
        endFreq: 68 * p,
        startTime: now,
        duration: 0.055,
        gain: 0.12 * g,
        attack: 0.005,
      });
      return;
    }

    case 'sfx_paso_tierra_01':
    case 'sfx_paso_tierra_02': {
      const alt = id.endsWith('02') ? 1.08 : 0.93;
      playFilteredNoise(ctx, destination, {
        warm: true,
        filterType: 'bandpass',
        startFreq: 780 * p * alt,
        endFreq: 480 * p * alt,
        q: 1.1,
        startTime: now,
        duration: 0.07,
        gain: 0.28 * g,
        attack: 0.006,
      });
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 132 * p * alt,
        endFreq: 74 * p,
        startTime: now,
        duration: 0.065,
        gain: 0.18 * g,
        attack: 0.004,
      });
      return;
    }

    case 'sfx_paso_madera_01':
    case 'sfx_paso_madera_02': {
      const alt = id.endsWith('02') ? 1.09 : 0.92;
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 215 * p * alt,
        endFreq: 132 * p * alt,
        startTime: now,
        duration: 0.075,
        gain: 0.28 * g,
        attack: 0.003,
      });
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 560 * p * alt,
        endFreq: 390 * p,
        startTime: now,
        duration: 0.032,
        gain: 0.14 * g,
        attack: 0.002,
      });
      return;
    }

    case 'sfx_salto': {
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 250 * p,
        endFreq: 510 * p,
        startTime: now,
        duration: 0.13,
        gain: 0.22 * g,
        attack: 0.008,
      });
      playFilteredNoise(ctx, destination, {
        warm: true,
        filterType: 'bandpass',
        startFreq: 700 * p,
        endFreq: 1650 * p,
        q: 1.4,
        startTime: now,
        duration: 0.11,
        gain: 0.16 * g,
        attack: 0.015,
      });
      return;
    }

    case 'sfx_aterrizaje': {
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 145 * p,
        endFreq: 62 * p,
        startTime: now,
        duration: 0.1,
        gain: 0.28 * g,
        attack: 0.004,
      });
      playFilteredNoise(ctx, destination, {
        warm: true,
        filterType: 'lowpass',
        startFreq: 750 * p,
        endFreq: 320 * p,
        q: 0.9,
        startTime: now,
        duration: 0.09,
        gain: 0.22 * g,
        attack: 0.005,
      });
      return;
    }

    // ── C. Interactividad y Granja ──────────────────────────────────────
    case 'sfx_tala_golpe': {
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 195 * p,
        endFreq: 86 * p,
        startTime: now,
        duration: 0.11,
        gain: 0.42 * g,
        attack: 0.003,
      });
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 420 * p,
        endFreq: 240 * p,
        startTime: now,
        duration: 0.06,
        gain: 0.22 * g,
        attack: 0.002,
      });
      playFilteredNoise(ctx, destination, {
        warm: false,
        filterType: 'bandpass',
        startFreq: 1200 * p,
        endFreq: 680 * p,
        q: 1.5,
        startTime: now,
        duration: 0.075,
        gain: 0.24 * g,
        attack: 0.003,
      });
      return;
    }

    case 'sfx_tala_caida': {
      // Crujido breve + caída amortiguada + lluvia de hojas
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 260 * p,
        endFreq: 140 * p,
        startTime: now,
        duration: 0.16,
        gain: 0.22 * g,
        attack: 0.01,
      });
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 118 * p,
        endFreq: 46 * p,
        startTime: now + 0.12,
        duration: 0.28,
        gain: 0.44 * g,
        attack: 0.008,
      });
      playFilteredNoise(ctx, destination, {
        warm: true,
        filterType: 'bandpass',
        startFreq: 1650 * p,
        endFreq: 680 * p,
        q: 0.9,
        startTime: now + 0.08,
        duration: 0.42,
        gain: 0.34 * g,
        attack: 0.04,
      });
      return;
    }

    case 'sfx_minar_golpe': {
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 1380 * p,
        endFreq: 1220 * p,
        startTime: now,
        duration: 0.11,
        gain: 0.24 * g,
        attack: 0.002,
      });
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 2120 * p,
        endFreq: 1960 * p,
        startTime: now,
        duration: 0.08,
        gain: 0.14 * g,
        attack: 0.002,
      });
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 165 * p,
        endFreq: 78 * p,
        startTime: now,
        duration: 0.09,
        gain: 0.32 * g,
        attack: 0.003,
      });
      return;
    }

    case 'sfx_sembrar': {
      playFilteredNoise(ctx, destination, {
        warm: true,
        filterType: 'bandpass',
        startFreq: 740 * p,
        endFreq: 500 * p,
        q: 1.0,
        startTime: now,
        duration: 0.12,
        gain: 0.28 * g,
        attack: 0.01,
      });
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 370 * p,
        endFreq: 610 * p,
        startTime: now + 0.05,
        duration: 0.11,
        gain: 0.2 * g,
        attack: 0.006,
      });
      return;
    }

    case 'sfx_regar': {
      // Salpicadura orgánica con 3 pulsos suaves de agua
      for (let i = 0; i < 3; i += 1) {
        const t = now + i * 0.11;
        playFilteredNoise(ctx, destination, {
          warm: true,
          filterType: 'bandpass',
          startFreq: (1050 + i * 240) * p,
          endFreq: (1850 + i * 160) * p,
          q: 1.8,
          startTime: t,
          duration: 0.16,
          gain: (0.24 - i * 0.03) * g,
          attack: 0.02,
        });
      }
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 620 * p,
        endFreq: 980 * p,
        startTime: now + 0.08,
        duration: 0.14,
        gain: 0.12 * g,
        attack: 0.01,
      });
      return;
    }

    case 'sfx_cosechar': {
      const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5
      notes.forEach((freq, idx) => {
        playTone(ctx, destination, {
          type: 'triangle',
          startFreq: freq * p,
          startTime: now + idx * 0.055,
          duration: 0.17,
          gain: (0.22 - idx * 0.02) * g,
          attack: 0.006,
        });
      });
      return;
    }

    // ── D. Almacenamiento Dual ──────────────────────────────────────────
    case 'sfx_cofre_abrir': {
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 210 * p,
        endFreq: 315 * p,
        startTime: now,
        duration: 0.16,
        gain: 0.22 * g,
        attack: 0.02,
      });
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 490 * p,
        endFreq: 360 * p,
        startTime: now + 0.09,
        duration: 0.08,
        gain: 0.2 * g,
        attack: 0.004,
      });
      return;
    }

    case 'sfx_cofre_cerrar': {
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 245 * p,
        endFreq: 108 * p,
        startTime: now,
        duration: 0.14,
        gain: 0.34 * g,
        attack: 0.004,
      });
      playFilteredNoise(ctx, destination, {
        warm: true,
        filterType: 'lowpass',
        startFreq: 650 * p,
        startTime: now + 0.02,
        duration: 0.08,
        gain: 0.2 * g,
        attack: 0.004,
      });
      return;
    }

    case 'sfx_mochila_abrir': {
      playFilteredNoise(ctx, destination, {
        warm: true,
        filterType: 'bandpass',
        startFreq: 1150 * p,
        endFreq: 1950 * p,
        q: 1.5,
        startTime: now,
        duration: 0.13,
        gain: 0.26 * g,
        attack: 0.015,
      });
      return;
    }

    case 'sfx_item_tomar': {
      playTone(ctx, destination, {
        type: 'sine',
        startFreq: 440 * p,
        endFreq: 620 * p,
        startTime: now,
        duration: 0.065,
        gain: 0.22 * g,
        attack: 0.004,
      });
      return;
    }

    case 'sfx_item_soltar': {
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 460 * p,
        endFreq: 285 * p,
        startTime: now,
        duration: 0.075,
        gain: 0.26 * g,
        attack: 0.004,
      });
      return;
    }

    case 'sfx_item_error': {
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 235 * p,
        endFreq: 215 * p,
        startTime: now,
        duration: 0.08,
        gain: 0.24 * g,
        attack: 0.004,
      });
      playTone(ctx, destination, {
        type: 'triangle',
        startFreq: 185 * p,
        endFreq: 165 * p,
        startTime: now + 0.095,
        duration: 0.11,
        gain: 0.24 * g,
        attack: 0.004,
      });
      return;
    }

    // ── E. Emotes ───────────────────────────────────────────────────────
    case 'sfx_emote_silbido': {
      const whistleNotes: readonly { freq: number; delay: number; dur: number }[] = [
        { freq: 783.99, delay: 0.0, dur: 0.16 }, // G5
        { freq: 880.0, delay: 0.16, dur: 0.14 }, // A5
        { freq: 987.77, delay: 0.3, dur: 0.18 }, // B5
        { freq: 1174.66, delay: 0.5, dur: 0.34 }, // D6
      ];
      for (const note of whistleNotes) {
        playTone(ctx, destination, {
          type: 'sine',
          startFreq: note.freq * p,
          endFreq: note.freq * p * 1.015,
          startTime: now + note.delay,
          duration: note.dur,
          gain: 0.17 * g,
          attack: 0.028,
        });
      }
      return;
    }
  }
}
