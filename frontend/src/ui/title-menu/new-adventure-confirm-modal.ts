import '../../styles/title-settings-modal.css';
import type { PlayerCharacterProfile } from '../../core/characters';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface NewAdventureConfirmOptions {
  readonly existingProfile: PlayerCharacterProfile;
  readonly onConfirmDelete: () => void;
  readonly onCancel?: () => void;
}

/**
 * Modal de confirmación antes de iniciar una nueva aventura cuando ya existe una partida (#29 / T-038).
 * Protege la regla de negocio: 1 sola partida por jugador/email.
 */
export class NewAdventureConfirmModal {
  private backdropEl: HTMLDivElement | null = null;
  private opened = false;
  private currentOptions: NewAdventureConfirmOptions | null = null;

  public isOpen(): boolean {
    return this.opened;
  }

  public open(options: NewAdventureConfirmOptions): void {
    this.close();
    this.opened = true;
    this.currentOptions = options;

    const { existingProfile } = options;

    const backdrop = document.createElement('div');
    backdrop.className = 'kimawen-settings-backdrop kimawen-confirm-backdrop';
    backdrop.setAttribute('role', 'alertdialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'kimawen-overwrite-title');

    backdrop.innerHTML = `
      <div class="kimawen-settings-card kimawen-confirm-card">
        <span class="kimawen-settings-corner corner-tl" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-tr" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-bl" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-br" aria-hidden="true"></span>

        <header class="kimawen-settings-header">
          <div>
            <span class="kimawen-settings-eyebrow kimawen-confirm-eyebrow">1 PARTIDA POR JUGADOR · ADVERTENCIA</span>
            <h2 id="kimawen-overwrite-title" class="kimawen-settings-title">⚠ Iniciar nueva aventura</h2>
          </div>
          <button
            type="button"
            class="kimawen-settings-close"
            data-confirm-action="cancel"
            title="Cancelar (Esc)"
            aria-label="Cancelar"
          >✕</button>
        </header>

        <div class="kimawen-settings-body">
          <div class="kimawen-confirm-profile-card">
            <img
              class="kimawen-confirm-portrait"
              src="${escapeHtml(existingProfile.portraitUrl)}"
              alt="${escapeHtml(existingProfile.latinSpeciesName)}"
              width="48"
              height="48"
              draggable="false"
            />
            <div class="kimawen-confirm-profile-meta">
              <span class="kimawen-confirm-profile-label">Partida actual</span>
              <strong>${escapeHtml(existingProfile.name)}</strong>
              <span>${escapeHtml(existingProfile.latinSpeciesName)}</span>
            </div>
          </div>

          <p class="kimawen-confirm-text">
            En Kimawen solo se permite <strong>1 partida por jugador/email</strong>.
            Si inicias una nueva aventura, se <strong>borrará permanentemente</strong> tu partida actual,
            tu exploración del mapa y el personaje <strong>${escapeHtml(existingProfile.name)}</strong>.
          </p>

          <p class="kimawen-confirm-subtext">
            ¿Deseas eliminar la partida anterior y crear un nuevo viajero desde cero?
          </p>
        </div>

        <footer class="kimawen-settings-footer kimawen-confirm-actions">
          <button
            type="button"
            class="kimawen-settings-btn"
            data-confirm-action="cancel"
          >
            Conservar mi partida
          </button>
          <button
            type="button"
            class="kimawen-settings-btn kimawen-settings-btn-danger"
            data-confirm-action="confirm"
          >
            🗑 Borrar y reiniciar
          </button>
        </footer>
      </div>
    `;

    backdrop.addEventListener('click', this.handleBackdropClick);
    document.body.appendChild(backdrop);
    this.backdropEl = backdrop;
    window.addEventListener('keydown', this.handleKeyDown);

    const cancelBtn = backdrop.querySelector<HTMLButtonElement>('[data-confirm-action="cancel"]');
    cancelBtn?.focus();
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

    const actionBtn = target.closest<HTMLButtonElement>('[data-confirm-action]');
    if (!actionBtn) return;

    const action = actionBtn.dataset.confirmAction;
    if (action === 'cancel') {
      const onCancel = this.currentOptions?.onCancel;
      this.close();
      onCancel?.();
    } else if (action === 'confirm') {
      const onConfirm = this.currentOptions?.onConfirmDelete;
      this.close();
      onConfirm?.();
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
