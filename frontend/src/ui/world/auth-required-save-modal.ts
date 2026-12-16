import '../../styles/title-settings-modal.css';

export interface AuthRequiredSaveModalOptions {
  readonly onOpenAuth: () => void;
  readonly onCancel?: () => void;
}

/**
 * Modal mostrado cuando un jugador sin cuenta en navegador/móvil pulsa «Guardar» (#018).
 */
export class AuthRequiredToSaveModal {
  private backdropEl: HTMLDivElement | null = null;
  private opened = false;
  private currentOptions: AuthRequiredSaveModalOptions | null = null;

  public isOpen(): boolean {
    return this.opened;
  }

  public open(options: AuthRequiredSaveModalOptions): void {
    this.close();
    this.opened = true;
    this.currentOptions = options;

    const backdrop = document.createElement('div');
    backdrop.className = 'kimawen-settings-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'kimawen-auth-save-title');

    backdrop.innerHTML = `
      <div class="kimawen-settings-card world-conn-modal-card">
        <span class="kimawen-settings-corner corner-tl" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-tr" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-bl" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-br" aria-hidden="true"></span>

        <header class="kimawen-settings-header">
          <div>
            <span class="kimawen-settings-eyebrow">GUARDADO EN LA NUBE</span>
            <h2 id="kimawen-auth-save-title" class="kimawen-settings-title">
              🔒 Cuenta requerida para guardar
            </h2>
          </div>
          <button
            type="button"
            class="kimawen-settings-close"
            data-auth-save-action="cancel"
            title="Cerrar (Esc)"
            aria-label="Cerrar aviso"
          >✕</button>
        </header>

        <div class="kimawen-settings-body world-conn-body">
          <p class="kimawen-confirm-text">
            <strong>Para guardar tu progreso, por favor registrate o logueate con tu cuenta.</strong>
          </p>
          <p class="kimawen-confirm-subtext">
            Al conectarte con <strong>Google</strong> tu partida se guardará automáticamente al completar el ingreso.
            Si elegís <strong>correo y contraseña</strong>, asegurate de tener tu correo verificado para activar el guardado.
          </p>
        </div>

        <footer class="kimawen-settings-footer kimawen-confirm-actions">
          <button
            type="button"
            class="kimawen-settings-btn"
            data-auth-save-action="cancel"
          >
            Seguir sin guardar
          </button>
          <button
            type="button"
            class="kimawen-settings-btn kimawen-settings-btn-primary"
            data-auth-save-action="open-auth"
          >
            ✦ Iniciar sesión / Registrarse
          </button>
        </footer>
      </div>
    `;

    backdrop.addEventListener('click', this.handleBackdropClick);
    document.body.appendChild(backdrop);
    this.backdropEl = backdrop;
    window.addEventListener('keydown', this.handleKeyDown);

    const authBtn = backdrop.querySelector<HTMLButtonElement>('[data-auth-save-action="open-auth"]');
    authBtn?.focus();
  }

  public close(): void {
    if (!this.opened) return;
    this.opened = false;
    window.removeEventListener('keydown', this.handleKeyDown);
    this.backdropEl?.removeEventListener('click', this.handleBackdropClick);
    this.backdropEl?.remove();
    this.backdropEl = null;
    this.currentOptions = null;
  }

  private readonly handleBackdropClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (target === this.backdropEl) {
      const onCancel = this.currentOptions?.onCancel;
      this.close();
      onCancel?.();
      return;
    }

    const btn = target.closest<HTMLButtonElement>('[data-auth-save-action]');
    if (!btn) return;
    const action = btn.dataset.authSaveAction;
    if (action === 'cancel') {
      const onCancel = this.currentOptions?.onCancel;
      this.close();
      onCancel?.();
    } else if (action === 'open-auth') {
      const onOpenAuth = this.currentOptions?.onOpenAuth;
      this.close();
      onOpenAuth?.();
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.opened) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      const onCancel = this.currentOptions?.onCancel;
      this.close();
      onCancel?.();
    }
  };
}
