import '../../styles/title-settings-modal.css';
import type { ConnectionHealthSnapshot } from '../../core/save';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatLastSaved(iso: string | null): string {
  if (!iso) return 'Sin registros aún';
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export interface ConnectionHealthModalOptions {
  readonly getSnapshot: () => ConnectionHealthSnapshot;
  readonly onManualSave: () => Promise<void>;
  readonly onGuestSaveAttempt?: () => void;
  readonly onClose?: () => void;
}

/**
 * Panel modal compacto de estado de conexión y autoguardado al pulsar el orbe del HUD (#018).
 */
export class ConnectionHealthModal {
  private backdropEl: HTMLDivElement | null = null;
  private opened = false;
  private isSyncing = false;
  private currentOptions: ConnectionHealthModalOptions | null = null;

  public isOpen(): boolean {
    return this.opened;
  }

  public open(options: ConnectionHealthModalOptions): void {
    this.close();
    this.opened = true;
    this.isSyncing = false;
    this.currentOptions = options;

    const backdrop = document.createElement('div');
    backdrop.className = 'kimawen-settings-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'kimawen-conn-health-title');

    backdrop.addEventListener('click', this.handleBackdropClick);
    document.body.appendChild(backdrop);
    this.backdropEl = backdrop;
    window.addEventListener('keydown', this.handleKeyDown);

    this.render();
  }

  public refresh(): void {
    if (!this.opened) return;
    this.render();
  }

  public close(): void {
    if (!this.opened) return;
    const onClose = this.currentOptions?.onClose;
    this.opened = false;
    this.isSyncing = false;
    window.removeEventListener('keydown', this.handleKeyDown);
    this.backdropEl?.removeEventListener('click', this.handleBackdropClick);
    this.backdropEl?.remove();
    this.backdropEl = null;
    this.currentOptions = null;
    onClose?.();
  }

  private render(): void {
    if (!this.backdropEl || !this.currentOptions) return;
    const snap = this.currentOptions.getSnapshot();
    const platformLabel = snap.platform === 'pc' ? 'Escritorio PC (archivo local)' : 'Navegador Web';
    const versionLabel = snap.isSaveLockedGuest
      ? 'Sin guardar (requiere cuenta)'
      : snap.saveVersion
        ? `Nube v${snap.saveVersion}`
        : 'Solo local (PC)';
    const actionLabel = this.isSyncing
      ? 'Guardando...'
      : snap.isSaveLockedGuest
        ? '💾 Guardar partida'
        : snap.tone === 'offline'
          ? '🔄 Reintentar conexión y guardar'
          : snap.tone === 'online'
            ? '💾 Guardar y sincronizar ahora'
            : '💾 Guardar partida en PC';
    const saveBtnClass = snap.isSaveLockedGuest
      ? 'kimawen-settings-btn world-conn-save-btn-guest-locked'
      : 'kimawen-settings-btn kimawen-settings-btn-primary';

    this.backdropEl.innerHTML = `
      <div class="kimawen-settings-card world-conn-modal-card">
        <span class="kimawen-settings-corner corner-tl" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-tr" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-bl" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-br" aria-hidden="true"></span>

        <header class="kimawen-settings-header">
          <div class="world-conn-header-main">
            <span class="kimawen-settings-eyebrow">SALUD DE CONEXIÓN Y GUARDADO</span>
            <h2 id="kimawen-conn-health-title" class="kimawen-settings-title world-conn-title">
              <span class="world-connection-orb is-${snap.tone} is-lg" aria-hidden="true"></span>
              <span>${escapeHtml(snap.statusTitle)}</span>
            </h2>
          </div>
          <button
            type="button"
            class="kimawen-settings-close"
            data-conn-action="close"
            title="Cerrar (Esc)"
            aria-label="Cerrar estado de conexión"
          >✕</button>
        </header>

        <div class="kimawen-settings-body world-conn-body">
          <div class="world-conn-stats-grid">
            <div class="world-conn-stat">
              <span class="world-conn-stat-label">Entorno</span>
              <strong class="world-conn-stat-value">${escapeHtml(platformLabel)}</strong>
            </div>
            <div class="world-conn-stat">
              <span class="world-conn-stat-label">Versión guardada</span>
              <strong class="world-conn-stat-value">${escapeHtml(versionLabel)}</strong>
            </div>
            <div class="world-conn-stat world-conn-stat-wide">
              <span class="world-conn-stat-label">Autoguardado</span>
              <strong class="world-conn-stat-value">${escapeHtml(snap.autosaveLabel)}</strong>
            </div>
            <div class="world-conn-stat world-conn-stat-wide">
              <span class="world-conn-stat-label">Último guardado</span>
              <strong class="world-conn-stat-value">${escapeHtml(formatLastSaved(snap.lastSavedAt))}</strong>
            </div>
          </div>

          <p class="world-conn-guidance is-${snap.tone}">
            ${escapeHtml(snap.guidance)}
          </p>
        </div>

        <footer class="kimawen-settings-footer kimawen-confirm-actions">
          <button
            type="button"
            class="kimawen-settings-btn"
            data-conn-action="close"
          >
            Cerrar
          </button>
          <button
            type="button"
            class="${saveBtnClass}"
            data-conn-action="save-now"
            ${this.isSyncing ? 'disabled' : ''}
          >
            ${escapeHtml(actionLabel)}
          </button>
        </footer>
      </div>
    `;
  }

  private readonly handleBackdropClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (target === this.backdropEl) {
      this.close();
      return;
    }

    const btn = target.closest<HTMLButtonElement>('[data-conn-action]');
    if (!btn) return;
    const action = btn.dataset.connAction;
    if (action === 'close') {
      this.close();
    } else if (action === 'save-now' && !this.isSyncing && this.currentOptions) {
      const snap = this.currentOptions.getSnapshot();
      if (snap.isSaveLockedGuest && this.currentOptions.onGuestSaveAttempt) {
        const triggerAuthPrompt = this.currentOptions.onGuestSaveAttempt;
        this.close();
        triggerAuthPrompt();
        return;
      }
      this.isSyncing = true;
      this.render();
      void this.currentOptions.onManualSave().finally(() => {
        this.isSyncing = false;
        this.render();
      });
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.opened) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    }
  };
}
