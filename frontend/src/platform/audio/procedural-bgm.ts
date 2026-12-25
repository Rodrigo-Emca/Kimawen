import type { AmbientTrackId, BgmTrackId } from '../../core/audio';

export interface ProceduralLoopHandle {
  stop: (fadeOutSec?: number) => void;
}

interface BgmStep {
  readonly bass?: number;
  readonly chord?: readonly number[];
  readonly melody?: number;
  readonly flute?: number;
}

interface BgmComposition {
  readonly stepDurationSec: number;
  readonly steps: readonly BgmStep[];
  readonly warmthCutoffHz: number;
}

// Notas musicales (Hz) en afinación estándar A4=440
const N = {
  A2: 110.0,
  B2: 123.47,
  C3: 130.81,
  D3: 146.83,
  E3: 164.81,
  Fs3: 185.0,
  G3: 196.0,
  A3: 220.0,
  B3: 246.94,
  C4: 261.63,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  Fs4: 369.99,
  G4: 392.0,
  A4: 440.0,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  Fs5: 739.99,
  G5: 783.99,
  A5: 880.0,
} as const;

/**
 * Composiciones cálidas, tranquilas y sin fatiga auditiva (guitarra suave / kalimba / caja musical / flauta)
 * usadas como respaldo automático hasta que el creador agregue pistas `.ogg`/`.mp3` reales.
 */
const BGM_COMPOSITIONS: Readonly<Record<BgmTrackId, BgmComposition>> = {
  // 76 BPM · Atardecer nostálgico en Re mayor (guitarra arpegiada + caja musical suave)
  bgm_menu_atardecer: {
    stepDurationSec: 0.78,
    warmthCutoffHz: 1550,
    steps: [
      { bass: N.D3, chord: [N.A3, N.Fs4], melody: N.A4 },
      { chord: [N.D4], melody: N.Fs5 },
      { chord: [N.A3, N.E4] },
      { melody: N.E5 },
      { bass: N.B2, chord: [N.Fs3, N.D4], melody: N.D5 },
      { chord: [N.A3] },
      { chord: [N.Fs3, N.B3], flute: N.A4 },
      { melody: N.B4 },
      { bass: N.G3, chord: [N.B3, N.D4], melody: N.G4 },
      { chord: [N.D4], melody: N.B4 },
      { chord: [N.B3, N.E4] },
      { flute: N.D5 },
      { bass: N.A2, chord: [N.E3, N.A3], melody: N.E4 },
      { chord: [N.A3, N.D4] },
      { chord: [N.E3, N.G3], melody: N.Fs4 },
      {},
    ],
  },

  // 84 BPM · Valle pastoral de día en Sol mayor pentatónico (kalimba + flauta de madera)
  bgm_valle_dia: {
    stepDurationSec: 0.71,
    warmthCutoffHz: 1750,
    steps: [
      { bass: N.G3, chord: [N.B3, N.D4], melody: N.B4 },
      { melody: N.D5 },
      { chord: [N.D4], melody: N.E5 },
      {},
      { bass: N.E3, chord: [N.G3, N.B3], flute: N.D5 },
      { chord: [N.B3] },
      { melody: N.B4 },
      { melody: N.A4 },
      { bass: N.C3, chord: [N.E3, N.G3], melody: N.G4 },
      { chord: [N.G3], melody: N.A4 },
      { melody: N.B4 },
      { flute: N.E5 },
      { bass: N.D3, chord: [N.Fs3, N.A3], melody: N.D5 },
      { chord: [N.A3] },
      { melody: N.A4 },
      {},
    ],
  },

  // 68 BPM · Libro antiguo «Guía del Viajero» (arpa cálida minimalista + espacios tranquilos)
  bgm_libro_viajero: {
    stepDurationSec: 0.88,
    warmthCutoffHz: 1350,
    steps: [
      { bass: N.A2, chord: [N.E3, N.C4], melody: N.E4 },
      {},
      { chord: [N.A3], melody: N.A4 },
      {},
      { bass: N.C3, chord: [N.G3, N.E4], melody: N.G4 },
      {},
      { chord: [N.C4], melody: N.E5 },
      {},
      { bass: N.D3, chord: [N.A3, N.F4], melody: N.D5 },
      {},
      { chord: [N.A3], melody: N.C5 },
      {},
      { bass: N.E3, chord: [N.B3, N.G4], melody: N.B4 },
      {},
      {},
      {},
    ],
  },

  // 78 BPM · Test del Viajero (místico suave estilo andino/folk en La menor pentatónico)
  bgm_test_viajero: {
    stepDurationSec: 0.76,
    warmthCutoffHz: 1650,
    steps: [
      { bass: N.A2, chord: [N.E3, N.A3], flute: N.E5 },
      { melody: N.C5 },
      { chord: [N.A3], melody: N.D5 },
      {},
      { bass: N.G3, chord: [N.D4], flute: N.C5 },
      { melody: N.A4 },
      { chord: [N.B3], melody: N.G4 },
      {},
      { bass: N.C3, chord: [N.G3, N.C4], melody: N.E4 },
      { melody: N.G4 },
      { flute: N.A4 },
      { melody: N.C5 },
      { bass: N.E3, chord: [N.B3], melody: N.B4 },
      {},
      { flute: N.A4 },
      {},
    ],
  },

  // 64 BPM · Noche serena junto a la cabaña
  bgm_valle_noche: {
    stepDurationSec: 0.94,
    warmthCutoffHz: 1180,
    steps: [
      { bass: N.E3, chord: [N.B3, N.G4] },
      { melody: N.E4 },
      {},
      { melody: N.G4 },
      { bass: N.C3, chord: [N.G3, N.E4] },
      {},
      { melody: N.D4 },
      {},
      { bass: N.A2, chord: [N.E3, N.C4] },
      { melody: N.A4 },
      {},
      {},
      { bass: N.B2, chord: [N.Fs3, N.D4] },
      {},
      { melody: N.B3 },
      {},
    ],
  },

  // 96 BPM · Pueblo y mercado cálido
  bgm_pueblo_mercado: {
    stepDurationSec: 0.62,
    warmthCutoffHz: 1900,
    steps: [
      { bass: N.G3, chord: [N.B3, N.D4], melody: N.D5 },
      { melody: N.E5 },
      { chord: [N.D4], melody: N.G5 },
      { melody: N.E5 },
      { bass: N.C3, chord: [N.E3, N.G3], melody: N.C5 },
      { melody: N.D5 },
      { chord: [N.G3], melody: N.E5 },
      {},
      { bass: N.D3, chord: [N.Fs3, N.A3], melody: N.Fs5 },
      { melody: N.E5 },
      { chord: [N.A3], melody: N.D5 },
      { melody: N.B4 },
      { bass: N.G3, chord: [N.B3, N.D4], melody: N.G4 },
      { melody: N.A4 },
      { melody: N.B4 },
      {},
    ],
  },
};

function playPluckedVoice(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
  duration: number,
  gain: number,
  type: OscillatorType = 'triangle'
): void {
  const osc = ctx.createOscillator();
  const harmonic = ctx.createOscillator();
  const env = ctx.createGain();
  const harmGain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, startTime);

  harmonic.type = 'sine';
  harmonic.frequency.setValueAtTime(freq * 2, startTime);
  harmGain.gain.setValueAtTime(0.16, startTime);

  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gain, startTime + 0.025);
  env.gain.exponentialRampToValueAtTime(gain * 0.25, startTime + duration * 0.45);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(env);
  harmonic.connect(harmGain);
  harmGain.connect(env);
  env.connect(dest);

  osc.start(startTime);
  harmonic.start(startTime);
  osc.stop(startTime + duration + 0.04);
  harmonic.stop(startTime + duration + 0.04);
}

function playSoftFluteVoice(
  ctx: AudioContext,
  dest: AudioNode,
  freq: number,
  startTime: number,
  duration: number,
  gain: number
): void {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq * 0.992, startTime);
  osc.frequency.exponentialRampToValueAtTime(freq, startTime + 0.09);

  env.gain.setValueAtTime(0.0001, startTime);
  env.gain.linearRampToValueAtTime(gain, startTime + 0.14);
  env.gain.setValueAtTime(gain * 0.88, startTime + duration * 0.65);
  env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  osc.connect(env);
  env.connect(dest);
  osc.start(startTime);
  osc.stop(startTime + duration + 0.04);
}

/**
 * Inicia un bucle musical cálido en Web Audio API con fade-in/fade-out sin cortes.
 */
export function startProceduralBgm(
  ctx: AudioContext,
  destination: AudioNode,
  trackId: BgmTrackId,
  baseGain: number,
  fadeInSec = 0.75
): ProceduralLoopHandle {
  const composition = BGM_COMPOSITIONS[trackId];
  const bus = ctx.createGain();
  const warmthFilter = ctx.createBiquadFilter();
  warmthFilter.type = 'lowpass';
  warmthFilter.frequency.value = composition.warmthCutoffHz;
  warmthFilter.Q.value = 0.6;

  const now = ctx.currentTime;
  bus.gain.setValueAtTime(0.0001, now);
  bus.gain.linearRampToValueAtTime(Math.max(0.001, baseGain), now + fadeInSec);

  warmthFilter.connect(bus);
  bus.connect(destination);

  let stepIdx = 0;
  let stopped = false;

  const playStep = (): void => {
    if (stopped || ctx.state === 'closed') return;
    const step = composition.steps[stepIdx % composition.steps.length];
    stepIdx += 1;

    const t = ctx.currentTime + 0.02;
    const stepSec = composition.stepDurationSec;

    if (step.bass) {
      playPluckedVoice(ctx, warmthFilter, step.bass, t, stepSec * 1.9, 0.18, 'sine');
    }
    if (step.chord) {
      step.chord.forEach((freq, idx) => {
        playPluckedVoice(
          ctx,
          warmthFilter,
          freq,
          t + idx * 0.045,
          stepSec * 1.55,
          0.11,
          'triangle'
        );
      });
    }
    if (step.melody) {
      playPluckedVoice(ctx, warmthFilter, step.melody, t + 0.02, stepSec * 1.45, 0.14, 'triangle');
    }
    if (step.flute) {
      playSoftFluteVoice(ctx, warmthFilter, step.flute, t + 0.05, stepSec * 1.85, 0.12);
    }
  };

  playStep();
  const intervalId = window.setInterval(playStep, Math.round(composition.stepDurationSec * 1000));

  return {
    stop(fadeOutSec = 0.65): void {
      if (stopped) return;
      stopped = true;
      window.clearInterval(intervalId);
      try {
        const t = ctx.currentTime;
        bus.gain.cancelScheduledValues(t);
        bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), t);
        bus.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.05, fadeOutSec));
        window.setTimeout(() => {
          try {
            warmthFilter.disconnect();
            bus.disconnect();
          } catch {
            // Ya desconectado
          }
        }, Math.round((fadeOutSec + 0.12) * 1000));
      } catch {
        // Ignorar si AudioContext se cerró
      }
    },
  };
}

function createBrownNoiseLoop(ctx: AudioContext): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * 4));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = Math.max(-1, Math.min(1, last * 3.2));
  }
  return buffer;
}

/**
 * Inicia una cama ambiental suave (brisa + pájaros lejanos, grillos o fogata) en Web Audio API.
 */
export function startProceduralAmbient(
  ctx: AudioContext,
  destination: AudioNode,
  trackId: AmbientTrackId,
  baseGain: number,
  fadeInSec = 1.0
): ProceduralLoopHandle {
  const bus = ctx.createGain();
  const now = ctx.currentTime;
  bus.gain.setValueAtTime(0.0001, now);
  bus.gain.linearRampToValueAtTime(Math.max(0.001, baseGain), now + fadeInSec);
  bus.connect(destination);

  const noiseSource = ctx.createBufferSource();
  noiseSource.buffer = createBrownNoiseLoop(ctx);
  noiseSource.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = trackId === 'amb_fogata_suave' ? 'lowpass' : 'bandpass';
  filter.frequency.value =
    trackId === 'amb_fogata_suave' ? 280 : trackId === 'amb_noche_grillos' ? 320 : 380;
  filter.Q.value = trackId === 'amb_fogata_suave' ? 0.7 : 0.9;

  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.type = 'sine';
  lfo.frequency.value = trackId === 'amb_fogata_suave' ? 0.28 : 0.11;
  lfoGain.gain.value = trackId === 'amb_fogata_suave' ? 75 : 130;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);

  const bedGain = ctx.createGain();
  bedGain.gain.value = trackId === 'amb_noche_grillos' ? 0.14 : 0.22;

  noiseSource.connect(filter);
  filter.connect(bedGain);
  bedGain.connect(bus);

  noiseSource.start(now);
  lfo.start(now);

  let stopped = false;
  let accentTimer: number | undefined;

  const scheduleAccent = (): void => {
    if (stopped || ctx.state === 'closed') return;
    const delayMs =
      trackId === 'amb_viento_y_pajaros'
        ? 4500 + Math.random() * 6500
        : trackId === 'amb_noche_grillos'
          ? 2200 + Math.random() * 2800
          : 1200 + Math.random() * 2400;

    accentTimer = window.setTimeout(() => {
      if (stopped || ctx.state === 'closed') return;
      const t = ctx.currentTime + 0.02;

      if (trackId === 'amb_viento_y_pajaros') {
        // Dos trinos breves y lejanos
        const base = 1850 + Math.random() * 520;
        for (let i = 0; i < 2; i += 1) {
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(base, t + i * 0.16);
          osc.frequency.exponentialRampToValueAtTime(base * 1.22, t + i * 0.16 + 0.09);
          env.gain.setValueAtTime(0.0001, t + i * 0.16);
          env.gain.linearRampToValueAtTime(0.045, t + i * 0.16 + 0.025);
          env.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.16 + 0.12);
          osc.connect(env);
          env.connect(bus);
          osc.start(t + i * 0.16);
          osc.stop(t + i * 0.16 + 0.14);
        }
      } else if (trackId === 'amb_noche_grillos') {
        for (let i = 0; i < 3; i += 1) {
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(3400, t + i * 0.075);
          env.gain.setValueAtTime(0.0001, t + i * 0.075);
          env.gain.linearRampToValueAtTime(0.024, t + i * 0.075 + 0.015);
          env.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.075 + 0.055);
          osc.connect(env);
          env.connect(bus);
          osc.start(t + i * 0.075);
          osc.stop(t + i * 0.075 + 0.065);
        }
      } else {
        // Chisporroteo suave de fogata
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(920 + Math.random() * 520, t);
        osc.frequency.exponentialRampToValueAtTime(240, t + 0.035);
        env.gain.setValueAtTime(0.0001, t);
        env.gain.linearRampToValueAtTime(0.06, t + 0.004);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
        osc.connect(env);
        env.connect(bus);
        osc.start(t);
        osc.stop(t + 0.05);
      }

      scheduleAccent();
    }, delayMs);
  };

  scheduleAccent();

  return {
    stop(fadeOutSec = 0.8): void {
      if (stopped) return;
      stopped = true;
      if (accentTimer !== undefined) {
        window.clearTimeout(accentTimer);
        accentTimer = undefined;
      }
      try {
        const t = ctx.currentTime;
        bus.gain.cancelScheduledValues(t);
        bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), t);
        bus.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.05, fadeOutSec));
        window.setTimeout(() => {
          try {
            noiseSource.stop();
            lfo.stop();
            noiseSource.disconnect();
            lfo.disconnect();
            lfoGain.disconnect();
            filter.disconnect();
            bedGain.disconnect();
            bus.disconnect();
          } catch {
            // Ya detenido
          }
        }, Math.round((fadeOutSec + 0.12) * 1000));
      } catch {
        // Ignorar si AudioContext se cerró
      }
    },
  };
}
