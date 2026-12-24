import {
  EMPTY_AUDIO_MANIFEST,
  getAudioCueDefinition,
  parseAudioManifest,
  resolveManifestTrackUrl,
  type AmbientTrackId,
  type AudioCueId,
  type AudioManifest,
  type BgmTrackId,
  type SfxId,
} from '../../core/audio';
import {
  getAudioSettingsStore,
  type AudioSettings,
  type AudioSettingsStore,
} from '../../core/services/audio-settings';
import {
  startProceduralAmbient,
  startProceduralBgm,
  type ProceduralLoopHandle,
} from './procedural-bgm';
import { playProceduralSfx } from './procedural-sfx';

type ActiveLoopController = ProceduralLoopHandle;

interface ActiveTrackSlot<T extends BgmTrackId | AmbientTrackId> {
  id: T;
  controller: ActiveLoopController;
}

/**
 * Motor híbrido de Audio para Kimawen (Web Audio API):
 * 1. Carga opcionalmente `./audio/manifest.json`: cualquier pista o SFX `.ogg`/`.mp3`
 *    registrado allí reemplaza automáticamente al sintetizador sin cambiar código.
 * 2. Si el cue no tiene archivo real todavía, utiliza síntesis cálida orgánica (`procedural-*`)
 *    para que el juego suene acogedor desde el primer minuto y sin errores 404.
 * 3. Sincroniza en vivo los 3 canales (`Música`, `Ambiente`, `Efectos`) con `AudioSettingsStore`
 *    y respeta la política de autoplay desbloqueando el `AudioContext` en el primer gesto.
 */
export class KimawenAudioEngine {
  private readonly settingsStore: AudioSettingsStore;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private manifest: AudioManifest = EMPTY_AUDIO_MANIFEST;
  private manifestLoaded = false;
  private manifestPromise: Promise<AudioManifest> | null = null;
  private readonly bufferCache = new Map<string, AudioBuffer | null>();
  private readonly bufferLoading = new Map<string, Promise<AudioBuffer | null>>();

  private desiredBgm: BgmTrackId | null = null;
  private desiredAmbient: AmbientTrackId | null = null;
  private activeBgm: ActiveTrackSlot<BgmTrackId> | null = null;
  private activeAmbient: ActiveTrackSlot<AmbientTrackId> | null = null;
  private musicDuckFactor = 1;
  private tabHidden = false;
  private bgmTransitionSeq = 0;
  private ambientTransitionSeq = 0;

  private readonly lastPlayedAt = new Map<AudioCueId, number>();
  private unlockListenersAttached = false;
  private readonly unsubscribeSettings: () => void;

  constructor(settingsStore: AudioSettingsStore = getAudioSettingsStore()) {
    this.settingsStore = settingsStore;
    this.unsubscribeSettings = this.settingsStore.subscribe((settings) => {
      this.applyChannelVolumes(settings);
    });
    this.attachGlobalListeners();
    void this.ensureManifestLoaded();
  }

  public getActiveCredits(): readonly string[] {
    return this.manifest.credits;
  }

  public getManifest(): AudioManifest {
    return this.manifest;
  }

  /**
   * Recarga `public/audio/manifest.json` y limpia caché de buffers (usado por el Editor Dev
   * para escuchar al instante pistas `.ogg`/`.mp3` recién asignadas).
   */
  public async reloadManifest(overrideManifest?: AudioManifest): Promise<AudioManifest> {
    this.bufferCache.clear();
    this.bufferLoading.clear();
    if (overrideManifest) {
      this.manifest = overrideManifest;
      this.manifestLoaded = true;
      this.manifestPromise = Promise.resolve(overrideManifest);
    } else {
      this.manifestLoaded = false;
      this.manifestPromise = null;
      await this.ensureManifestLoaded();
    }

    // Si hay BGM o ambiente sonando, reiniciamos para tomar inmediatamente el archivo actualizado
    if (this.activeBgm) {
      const currentBgm = this.activeBgm.id;
      this.activeBgm.controller.stop(0.25);
      this.activeBgm = null;
      this.desiredBgm = currentBgm;
      void this.syncBgm(0.35);
    }
    if (this.activeAmbient) {
      const currentAmb = this.activeAmbient.id;
      this.activeAmbient.controller.stop(0.25);
      this.activeAmbient = null;
      this.desiredAmbient = currentAmb;
      void this.syncAmbient(0.35);
    }
    return this.manifest;
  }

  public getActiveBgmId(): BgmTrackId | null {
    return this.activeBgm?.id ?? this.desiredBgm;
  }

  public getActiveAmbientId(): AmbientTrackId | null {
    return this.activeAmbient?.id ?? this.desiredAmbient;
  }

  /**
   * Reproduce un efecto de sonido puntual (SFX) con cooldown anti-spam y variación sutil de tono.
   */
  public playSfx(id: SfxId, options?: { volumeScale?: number }): void {
    const settings = this.settingsStore.getSettings();
    if (settings.sfxVolume <= 0 || this.tabHidden) return;

    const cue = getAudioCueDefinition(id);
    const nowMs = Date.now();
    const prev = this.lastPlayedAt.get(id) ?? 0;
    if (cue.minIntervalMs > 0 && nowMs - prev < cue.minIntervalMs) {
      return;
    }
    this.lastPlayedAt.set(id, nowMs);

    const ctx = this.ensureContextRunning(false);
    if (!ctx || !this.sfxGain) return;

    const jitter = cue.pitchJitter > 0 ? 1 + (Math.random() * 2 - 1) * cue.pitchJitter : 1;
    const gainScale = cue.baseGain * (options?.volumeScale ?? 1);
    const fileUrl = resolveManifestTrackUrl(this.manifest, id);

    if (fileUrl) {
      const cached = this.bufferCache.get(fileUrl);
      if (cached) {
        this.playBufferOneShot(ctx, this.sfxGain, cached, gainScale, jitter);
        return;
      }
      if (cached === undefined) {
        void this.loadAudioBuffer(ctx, fileUrl).then((buf) => {
          if (buf && this.ctx && this.sfxGain && this.ctx.state === 'running') {
            this.playBufferOneShot(this.ctx, this.sfxGain, buf, gainScale, jitter);
          } else if (!buf && this.ctx && this.sfxGain && this.ctx.state === 'running') {
            playProceduralSfx(this.ctx, this.sfxGain, id, gainScale, jitter);
          }
        });
        return;
      }
    }

    playProceduralSfx(ctx, this.sfxGain, id, gainScale, jitter);
  }

  /**
   * Establece la pista musical (BGM) deseada para la vista actual con crossfade suave.
   * Pasar `null` silencia la música con fade-out limpio.
   */
  public setBgm(trackId: BgmTrackId | null, fadeSec = 0.75): void {
    if (this.desiredBgm === trackId && (trackId === null || this.activeBgm?.id === trackId)) {
      return;
    }
    this.desiredBgm = trackId;
    void this.syncBgm(fadeSec);
  }

  /**
   * Establece la capa ambiental deseada (viento/pájaros, grillos, fogata) o `null` para detenerla.
   */
  public setAmbient(trackId: AmbientTrackId | null, fadeSec = 0.9): void {
    if (
      this.desiredAmbient === trackId &&
      (trackId === null || this.activeAmbient?.id === trackId)
    ) {
      return;
    }
    this.desiredAmbient = trackId;
    void this.syncAmbient(fadeSec);
  }

  /**
   * Atenúa temporalmente la música (ej. 0.45 al abrir un modal importante) y la restaura con 1.
   */
  public setMusicDuck(factor: number): void {
    this.musicDuckFactor = Math.max(0.1, Math.min(1, factor));
    this.applyChannelVolumes(this.settingsStore.getSettings());
  }

  /**
   * Silencia música y ambiente (ideal al abrir el Modo Desarrollador).
   */
  public stopSceneAudio(fadeSec = 0.4): void {
    this.setBgm(null, fadeSec);
    this.setAmbient(null, fadeSec);
  }

  public dispose(): void {
    this.unsubscribeSettings();
    this.stopSceneAudio(0.08);
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }

  private async syncBgm(fadeSec: number): Promise<void> {
    const seq = ++this.bgmTransitionSeq;
    const targetId = this.desiredBgm;

    if (!targetId) {
      this.activeBgm?.controller.stop(fadeSec);
      this.activeBgm = null;
      return;
    }

    if (this.activeBgm?.id === targetId) return;

    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.musicGain) {
      // Queda en cola y arrancará automáticamente al desbloquear AudioContext en el primer gesto
      return;
    }

    await this.ensureManifestLoaded();
    if (seq !== this.bgmTransitionSeq || this.desiredBgm !== targetId) return;

    const cue = getAudioCueDefinition(targetId);
    const fileUrl = resolveManifestTrackUrl(this.manifest, targetId);
    let buffer: AudioBuffer | null = null;
    if (fileUrl) {
      buffer = await this.loadAudioBuffer(ctx, fileUrl);
      if (seq !== this.bgmTransitionSeq || this.desiredBgm !== targetId) return;
    }

    this.activeBgm?.controller.stop(fadeSec);
    const controller = buffer
      ? this.startBufferLoop(ctx, this.musicGain, buffer, cue.baseGain, fadeSec)
      : startProceduralBgm(ctx, this.musicGain, targetId, cue.baseGain, fadeSec);

    this.activeBgm = { id: targetId, controller };
  }

  private async syncAmbient(fadeSec: number): Promise<void> {
    const seq = ++this.ambientTransitionSeq;
    const targetId = this.desiredAmbient;

    if (!targetId) {
      this.activeAmbient?.controller.stop(fadeSec);
      this.activeAmbient = null;
      return;
    }

    if (this.activeAmbient?.id === targetId) return;

    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.ambientGain) {
      return;
    }

    await this.ensureManifestLoaded();
    if (seq !== this.ambientTransitionSeq || this.desiredAmbient !== targetId) return;

    const cue = getAudioCueDefinition(targetId);
    const fileUrl = resolveManifestTrackUrl(this.manifest, targetId);
    let buffer: AudioBuffer | null = null;
    if (fileUrl) {
      buffer = await this.loadAudioBuffer(ctx, fileUrl);
      if (seq !== this.ambientTransitionSeq || this.desiredAmbient !== targetId) return;
    }

    this.activeAmbient?.controller.stop(fadeSec);
    const controller = buffer
      ? this.startBufferLoop(ctx, this.ambientGain, buffer, cue.baseGain, fadeSec)
      : startProceduralAmbient(ctx, this.ambientGain, targetId, cue.baseGain, fadeSec);

    this.activeAmbient = { id: targetId, controller };
  }

  private ensureContextRunning(fromUserGesture: boolean): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtxCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtxCtor) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtxCtor();
        this.masterGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.ambientGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();

        this.musicGain.connect(this.masterGain);
        this.ambientGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this.applyChannelVolumes(this.settingsStore.getSettings());
      } catch {
        return null;
      }
    }

    if (this.ctx.state === 'suspended') {
      if (fromUserGesture) {
        void this.ctx.resume().then(() => {
          this.onContextUnlocked();
        });
      } else {
        void this.ctx.resume().then(() => {
          this.onContextUnlocked();
        }).catch(() => {});
      }
    } else if (this.ctx.state === 'running' && fromUserGesture) {
      this.onContextUnlocked();
    }

    return this.ctx.state === 'running' ? this.ctx : null;
  }

  private onContextUnlocked(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.applyChannelVolumes(this.settingsStore.getSettings());
    if (this.desiredBgm && !this.activeBgm) {
      void this.syncBgm(0.85);
    }
    if (this.desiredAmbient && !this.activeAmbient) {
      void this.syncAmbient(1.0);
    }
  }

  private applyChannelVolumes(settings: Readonly<AudioSettings>): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.ambientGain || !this.sfxGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const targetMaster = this.tabHidden ? 0.0001 : 1;
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.08);
    this.musicGain.gain.setTargetAtTime(
      Math.max(0, settings.musicVolume * this.musicDuckFactor),
      now,
      0.06
    );
    this.ambientGain.gain.setTargetAtTime(Math.max(0, settings.ambientVolume), now, 0.08);
    this.sfxGain.gain.setTargetAtTime(Math.max(0, settings.sfxVolume), now, 0.03);
  }

  private playBufferOneShot(
    ctx: AudioContext,
    dest: AudioNode,
    buffer: AudioBuffer,
    gainScale: number,
    playbackRate: number
  ): void {
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = playbackRate;
    gain.gain.value = Math.max(0, Math.min(1.5, gainScale));
    src.connect(gain);
    gain.connect(dest);
    src.start();
  }

  private startBufferLoop(
    ctx: AudioContext,
    dest: AudioNode,
    buffer: AudioBuffer,
    baseGain: number,
    fadeInSec: number
  ): ActiveLoopController {
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buffer;
    src.loop = true;

    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.max(0.001, baseGain), now + Math.max(0.05, fadeInSec));

    src.connect(gain);
    gain.connect(dest);
    src.start(now);

    let stopped = false;
    return {
      stop(fadeOutSec = 0.65): void {
        if (stopped) return;
        stopped = true;
        try {
          const t = ctx.currentTime;
          gain.gain.cancelScheduledValues(t);
          gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.05, fadeOutSec));
          window.setTimeout(() => {
            try {
              src.stop();
              src.disconnect();
              gain.disconnect();
            } catch {
              // Ya detenido
            }
          }, Math.round((fadeOutSec + 0.1) * 1000));
        } catch {
          // Ignorar si AudioContext cerró
        }
      },
    };
  }

  private async ensureManifestLoaded(): Promise<AudioManifest> {
    if (this.manifestLoaded) return this.manifest;
    if (this.manifestPromise) return this.manifestPromise;

    if (typeof fetch !== 'function') {
      this.manifestLoaded = true;
      return this.manifest;
    }

    this.manifestPromise = fetch('./audio/manifest.json', { cache: 'no-cache' })
      .then(async (res) => {
        if (!res.ok) return EMPTY_AUDIO_MANIFEST;
        const json: unknown = await res.json();
        return parseAudioManifest(json);
      })
      .catch(() => EMPTY_AUDIO_MANIFEST)
      .then((parsed) => {
        this.manifest = parsed;
        this.manifestLoaded = true;
        return parsed;
      });

    return this.manifestPromise;
  }

  private async loadAudioBuffer(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
    if (this.bufferCache.has(url)) {
      return this.bufferCache.get(url) ?? null;
    }
    const existing = this.bufferLoading.get(url);
    if (existing) return existing;

    const promise = fetch(url)
      .then(async (res) => {
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        return await ctx.decodeAudioData(arr);
      })
      .catch(() => null)
      .then((decoded) => {
        this.bufferCache.set(url, decoded);
        this.bufferLoading.delete(url);
        return decoded;
      });

    this.bufferLoading.set(url, promise);
    return promise;
  }

  private attachGlobalListeners(): void {
    if (this.unlockListenersAttached || typeof window === 'undefined') return;
    this.unlockListenersAttached = true;

    const unlock = (): void => {
      this.ensureContextRunning(true);
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        this.tabHidden = document.visibilityState === 'hidden';
        this.applyChannelVolumes(this.settingsStore.getSettings());
      });
    }
  }
}

let sharedAudioEngine: KimawenAudioEngine | null = null;

export function getAudioEngine(): KimawenAudioEngine {
  if (!sharedAudioEngine) {
    sharedAudioEngine = new KimawenAudioEngine();
  }
  return sharedAudioEngine;
}
