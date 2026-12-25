import '../../styles/title-settings-modal.css';
import { getAudioSettingsStore } from '../../core/services/audio-settings';
import {
  CameraSettingsStore,
  MAX_CAMERA_SPEED,
  MIN_CAMERA_SPEED,
} from '../../core/services/camera-settings';
import { WorldUiSettingsStore } from '../../core/services/world-ui-settings';
import { getAudioEngine } from '../../platform/audio';
import {
  isFullscreenActive,
  isFullscreenSupported,
  onFullscreenChange,
  toggleFullscreen,
} from '../../platform/fullscreen';

export interface TitleSettingsModalOptions {
  /**
   * Callback inyectado EXCLUSIVAMENTE bajo `import.meta.env.DEV` en `src/main.ts`.
   * En compilaciones de Producción llega `undefined` y la sección Desarrollador
   * nunca se renderiza ni importa ningún módulo dev (`T-036`).
   */
  onOpenDevMode?: () => void;
  /** Solo DEV: indica si «Iniciar aventura» muestra el Test del Viajero y creación de personaje. */
  getDevOnboardingEnabled?: () => boolean;
  /** Solo DEV: activa o desactiva el Test del Viajero y creación de personaje al iniciar aventura. */
  onToggleDevOnboarding?: (enabled: boolean) => void;
  /** Solo DEV: nombre del personaje de prueba usado cuando se salta la etapa de creación. */
  devQuickStartName?: string;
  onNotify?: (message: string) => void;
}

/**
 * Panel de Ajustes de la pantalla inicial (`⚙ Ajustes`):
 * centraliza audio, cámara, preferencias visuales y, únicamente en entorno local
 * de desarrollo, el acceso al Centro de Desarrollador (`T-036`).
 */
export class TitleSettingsModal {
  private readonly onOpenDevMode?: () => void;
  private readonly getDevOnboardingEnabled?: () => boolean;
  private readonly onToggleDevOnboarding?: (enabled: boolean) => void;
  private readonly devQuickStartName: string;
  private readonly onNotify?: (message: string) => void;
  private readonly audioStore = getAudioSettingsStore();
  private readonly cameraStore = new CameraSettingsStore();
  private readonly worldUiStore = new WorldUiSettingsStore();

  private backdropEl: HTMLDivElement | null = null;
  private unsubscribeFullscreen: (() => void) | null = null;
  private opened = false;

  constructor(options: TitleSettingsModalOptions = {}) {
    this.onOpenDevMode = options.onOpenDevMode;
    this.getDevOnboardingEnabled = options.getDevOnboardingEnabled;
    this.onToggleDevOnboarding = options.onToggleDevOnboarding;
    this.devQuickStartName = options.devQuickStartName ?? 'Kaelo';
    this.onNotify = options.onNotify;
  }

  public isOpen(): boolean {
    return this.opened;
  }

  public open(): void {
    if (this.opened) return;
    this.opened = true;

    const backdrop = document.createElement('div');
    backdrop.className = 'kimawen-settings-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Ajustes de Kimawen');

    const audio = this.audioStore.getSettings();
    const audioCredits = getAudioEngine().getActiveCredits();
    const audioCreditsHtml =
      audioCredits.length > 0
        ? `<p class="kimawen-settings-note">Créditos de audio: ${audioCredits.join(' · ')}</p>`
        : '';
    const camera = this.cameraStore.getSettings();
    const worldUi = this.worldUiStore.getSettings();
    const fsSupported = isFullscreenSupported();
    const fsActive = isFullscreenActive();

    const devOnboardingEnabled =
      import.meta.env.DEV && this.getDevOnboardingEnabled
        ? this.getDevOnboardingEnabled()
        : true;

    const devSectionHtml =
      import.meta.env.DEV && this.onOpenDevMode
        ? `
        <section class="kimawen-settings-section kimawen-settings-dev-box">
          <div class="kimawen-settings-section-head">
            <h3>🛠 Modo Desarrollador</h3>
            <span class="kimawen-settings-dev-badge">Solo local DEV</span>
          </div>
          <label class="kimawen-settings-toggle">
            <input
              type="checkbox"
              data-settings-dev-onboarding
              ${devOnboardingEnabled ? 'checked' : ''}
            />
            <span>Activar Test del Viajero y creación de personaje</span>
          </label>
          <p class="kimawen-settings-note">
            Desactivado: «Iniciar aventura» entra directo al mapa jugable con el personaje de prueba <code>${this.devQuickStartName}</code>.
          </p>
          <button
            type="button"
            class="kimawen-settings-btn kimawen-settings-btn-dev"
            data-settings-action="open-dev-mode"
          >
            <span>🛠</span>
            <span>Abrir Centro de Desarrollador</span>
          </button>
        </section>
      `
        : '';

    backdrop.innerHTML = `
      <div class="kimawen-settings-card kimawen-settings-card--preferences">
        <span class="kimawen-settings-corner corner-tl" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-tr" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-bl" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-br" aria-hidden="true"></span>

        <header class="kimawen-settings-header">
          <div>
            <span class="kimawen-settings-eyebrow">KIMAWEN · PREFERENCIAS</span>
            <h2 class="kimawen-settings-title">⚙ Ajustes</h2>
          </div>
          <button
            type="button"
            class="kimawen-settings-close"
            data-settings-action="close"
            title="Cerrar Ajustes (Esc)"
            aria-label="Cerrar Ajustes"
          >✕</button>
        </header>

        <div class="kimawen-settings-body">
          <section class="kimawen-settings-section">
            <div class="kimawen-settings-section-head">
              <h3>🔊 Audio</h3>
              <button type="button" class="kimawen-settings-mini-btn" data-settings-action="reset-audio">
                Restaurar
              </button>
            </div>

            <div class="kimawen-settings-grid-3">
              <label class="kimawen-settings-slider-row">
                <div class="kimawen-settings-slider-top">
                  <span>Música</span>
                  <strong data-settings-audio-value="music">${Math.round(audio.musicVolume * 100)}%</strong>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value="${Math.round(audio.musicVolume * 100)}"
                  data-settings-audio="music"
                />
              </label>

              <label class="kimawen-settings-slider-row">
                <div class="kimawen-settings-slider-top">
                  <span>Ambiente</span>
                  <strong data-settings-audio-value="ambient">${Math.round(audio.ambientVolume * 100)}%</strong>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value="${Math.round(audio.ambientVolume * 100)}"
                  data-settings-audio="ambient"
                />
              </label>

              <label class="kimawen-settings-slider-row">
                <div class="kimawen-settings-slider-top">
                  <span>Efectos (SFX)</span>
                  <strong data-settings-audio-value="sfx">${Math.round(audio.sfxVolume * 100)}%</strong>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value="${Math.round(audio.sfxVolume * 100)}"
                  data-settings-audio="sfx"
                />
              </label>
            </div>
            ${audioCreditsHtml}
          </section>

          <section class="kimawen-settings-section">
            <div class="kimawen-settings-section-head">
              <h3>🎥 Cámara y HUD</h3>
              <button type="button" class="kimawen-settings-mini-btn" data-settings-action="reset-camera">
                Restaurar
              </button>
            </div>

            <label class="kimawen-settings-slider-row">
              <div class="kimawen-settings-slider-top">
                <span>Movimiento de cámara (clic derecho)</span>
                <strong data-settings-cam-value="pan">${camera.panSpeed.toFixed(1)}×</strong>
              </div>
              <input
                type="range"
                min="${MIN_CAMERA_SPEED}"
                max="${MAX_CAMERA_SPEED}"
                step="0.1"
                value="${camera.panSpeed.toFixed(1)}"
                data-settings-cam="pan"
              />
            </label>

            <label class="kimawen-settings-slider-row">
              <div class="kimawen-settings-slider-top">
                <span>Velocidad de zoom</span>
                <strong data-settings-cam-value="zoom">${camera.zoomSpeed.toFixed(1)}×</strong>
              </div>
              <input
                type="range"
                min="${MIN_CAMERA_SPEED}"
                max="${MAX_CAMERA_SPEED}"
                step="0.1"
                value="${camera.zoomSpeed.toFixed(1)}"
                data-settings-cam="zoom"
              />
            </label>

            <label class="kimawen-settings-toggle">
              <input
                type="checkbox"
                data-settings-nameplate
                ${worldUi.showPlayerNameplate ? 'checked' : ''}
              />
              <span>Mostrar etiqueta de nombre sobre el personaje</span>
            </label>
          </section>

          ${
            fsSupported
              ? `
            <section class="kimawen-settings-section kimawen-settings-inline-section">
              <div class="kimawen-settings-inline-meta">
                <h3>🖥 Pantalla</h3>
                <span class="kimawen-settings-hint">Atajo: <kbd>F</kbd></span>
              </div>
              <button
                type="button"
                class="kimawen-settings-btn kimawen-settings-inline-btn"
                data-settings-action="toggle-fullscreen"
              >
                <span aria-hidden="true">⛶</span>
                <span data-settings-fs-label>${
                  fsActive ? 'Salir de pantalla completa' : 'Activar pantalla completa'
                }</span>
              </button>
            </section>
          `
              : ''
          }

          ${devSectionHtml}
        </div>

        <footer class="kimawen-settings-footer">
          <button
            type="button"
            class="kimawen-settings-btn kimawen-settings-btn-primary"
            data-settings-action="close"
          >
            ✦ Listo
          </button>
        </footer>
      </div>
    `;

    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) {
        this.close();
        return;
      }
      const btn = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>(
        '[data-settings-action]'
      );
      if (!btn) return;
      const action = btn.dataset.settingsAction;
      if (action === 'close') {
        this.close();
      } else if (action === 'toggle-fullscreen') {
        void toggleFullscreen(document.documentElement, document, false);
      } else if (action === 'reset-audio') {
        const defaults = this.audioStore.resetDefaults();
        this.syncAudioInputs(
          backdrop,
          defaults.musicVolume,
          defaults.ambientVolume,
          defaults.sfxVolume
        );
        getAudioEngine().playSfx('sfx_ui_click');
        this.onNotify?.('Audio restaurado a los valores iniciales');
      } else if (action === 'reset-camera') {
        const defaults = this.cameraStore.resetDefaults();
        this.syncCameraInputs(backdrop, defaults.panSpeed, defaults.zoomSpeed);
        this.onNotify?.('Velocidades de cámara restauradas');
      } else if (action === 'open-dev-mode' && this.onOpenDevMode) {
        const openDev = this.onOpenDevMode;
        this.close();
        openDev();
      }
    });

    backdrop.addEventListener('input', (event) => {
      const target = event.target as HTMLInputElement | null;
      if (!target) return;

      const audioKey = target.dataset.settingsAudio;
      if (audioKey === 'music' || audioKey === 'ambient' || audioKey === 'sfx') {
        const val = Number(target.value) / 100;
        const updated =
          audioKey === 'music'
            ? this.audioStore.setMusicVolume(val)
            : audioKey === 'ambient'
              ? this.audioStore.setAmbientVolume(val)
              : this.audioStore.setSfxVolume(val);
        this.syncAudioInputs(
          backdrop,
          updated.musicVolume,
          updated.ambientVolume,
          updated.sfxVolume
        );
        return;
      }

      const camKey = target.dataset.settingsCam;
      if (camKey === 'pan' || camKey === 'zoom') {
        const panEl = backdrop.querySelector<HTMLInputElement>('[data-settings-cam="pan"]');
        const zoomEl = backdrop.querySelector<HTMLInputElement>('[data-settings-cam="zoom"]');
        const updated = this.cameraStore.update({
          panSpeed: Number(panEl?.value ?? 1),
          zoomSpeed: Number(zoomEl?.value ?? 1),
        });
        this.syncCameraInputs(backdrop, updated.panSpeed, updated.zoomSpeed);
      }
    });

    backdrop.addEventListener('change', (event) => {
      const target = event.target as HTMLInputElement | null;
      if (!target) return;
      if (target.dataset.settingsAudio === 'sfx') {
        getAudioEngine().playSfx('sfx_ui_click');
        return;
      }
      if (target.hasAttribute('data-settings-nameplate')) {
        this.worldUiStore.setShowPlayerNameplate(target.checked);
        return;
      }
      if (import.meta.env.DEV && target.hasAttribute('data-settings-dev-onboarding')) {
        this.onToggleDevOnboarding?.(target.checked);
        this.onNotify?.(
          target.checked
            ? '🛠 Test y creación de personaje activados'
            : `🛠 Inicio rápido DEV activo: «Iniciar aventura» entra directo como ${this.devQuickStartName}`
        );
      }
    });

    this.unsubscribeFullscreen = onFullscreenChange((active) => {
      const label = backdrop.querySelector<HTMLElement>('[data-settings-fs-label]');
      if (label) {
        label.textContent = active ? 'Salir de pantalla completa' : 'Activar pantalla completa';
      }
    });

    this.backdropEl = backdrop;
    document.body.appendChild(backdrop);
    window.addEventListener('keydown', this.handleKeyDown);
  }

  public close(): void {
    if (!this.opened) return;
    this.opened = false;
    window.removeEventListener('keydown', this.handleKeyDown);
    this.unsubscribeFullscreen?.();
    this.unsubscribeFullscreen = null;
    this.backdropEl?.remove();
    this.backdropEl = null;
  }

  public dispose(): void {
    this.close();
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    }
  };

  private syncAudioInputs(
    root: HTMLElement,
    musicVolume: number,
    ambientVolume: number,
    sfxVolume: number
  ): void {
    const musicInput = root.querySelector<HTMLInputElement>('[data-settings-audio="music"]');
    const ambientInput = root.querySelector<HTMLInputElement>('[data-settings-audio="ambient"]');
    const sfxInput = root.querySelector<HTMLInputElement>('[data-settings-audio="sfx"]');
    const musicVal = root.querySelector<HTMLElement>('[data-settings-audio-value="music"]');
    const ambientVal = root.querySelector<HTMLElement>('[data-settings-audio-value="ambient"]');
    const sfxVal = root.querySelector<HTMLElement>('[data-settings-audio-value="sfx"]');
    if (musicInput) musicInput.value = String(Math.round(musicVolume * 100));
    if (ambientInput) ambientInput.value = String(Math.round(ambientVolume * 100));
    if (sfxInput) sfxInput.value = String(Math.round(sfxVolume * 100));
    if (musicVal) musicVal.textContent = `${Math.round(musicVolume * 100)}%`;
    if (ambientVal) ambientVal.textContent = `${Math.round(ambientVolume * 100)}%`;
    if (sfxVal) sfxVal.textContent = `${Math.round(sfxVolume * 100)}%`;
  }

  private syncCameraInputs(
    root: HTMLElement,
    panSpeed: number,
    zoomSpeed: number
  ): void {
    const setPair = (key: string, val: number): void => {
      const input = root.querySelector<HTMLInputElement>(`[data-settings-cam="${key}"]`);
      const readout = root.querySelector<HTMLElement>(`[data-settings-cam-value="${key}"]`);
      if (input) input.value = val.toFixed(1);
      if (readout) readout.textContent = `${val.toFixed(1)}×`;
    };
    setPair('pan', panSpeed);
    setPair('zoom', zoomSpeed);
  }
}
