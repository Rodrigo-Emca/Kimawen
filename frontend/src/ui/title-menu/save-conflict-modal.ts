import '../../styles/title-settings-modal.css';
import type { SaveEnvelope } from '../../core/save';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDateTime(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export interface SaveConflictModalOptions {
  readonly localEnvelope: SaveEnvelope;
  readonly remoteEnvelope: SaveEnvelope;
  readonly onResolve: (choice: 'use-cloud' | 'use-local') => void;
  readonly onCancel?: () => void;
}

/**
 * Modal de resolución de conflicto entre la partida local y la partida guardada en la nube (#018).
 */
export class SaveConflictModal {
  private backdropEl: HTMLDivElement | null = null;
  private opened = false;
  private currentOptions: SaveConflictModalOptions | null = null;

  public isOpen(): boolean {
    return this.opened;
  }

  public open(options: SaveConflictModalOptions): void {
    this.close();
    this.opened = true;
    this.currentOptions = options;

    const { localEnvelope, remoteEnvelope } = options;

    const backdrop = document.createElement('div');
    backdrop.className = 'kimawen-settings-backdrop kimawen-confirm-backdrop';
    backdrop.setAttribute('role', 'alertdialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'kimawen-conflict-title');

    backdrop.innerHTML = `
      <div class="kimawen-settings-card kimawen-confirm-card">
        <span class="kimawen-settings-corner corner-tl" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-tr" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-bl" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-br" aria-hidden="true"></span>

        <header class="kimawen-settings-header">
          <div>
            <span class="kimawen-settings-eyebrow kimawen-confirm-eyebrow">SINCRONIZACIÓN DE PARTIDA</span>
            <h2 id="kimawen-conflict-title" class="kimawen-settings-title">☁ Dos versiones de tu viaje</h2>
          </div>
          <button
            type="button"
            class="kimawen-settings-close"
            data-conflict-action="cancel"
            title="Decidir luego (Esc)"
            aria-label="Cerrar"
          >✕</button>
        </header>

        <div class="kimawen-settings-body">
          <p class="kimawen-confirm-text">
            Encontramos una partida guardada en la <strong>nube</strong> y otra distinta en
            <strong>este dispositivo</strong>. Elegí cuál querés conservar:
          </p>

          <div class="kimawen-confirm-profile-card">
            <div class="kimawen-confirm-profile-meta">
              <span class="kimawen-confirm-profile-label">☁ Partida en la nube (v${remoteEnvelope.saveVersion})</span>
              <strong>${escapeHtml(remoteEnvelope.characterName)}</strong>
              <span>Último guardado: ${escapeHtml(formatDateTime(remoteEnvelope.updatedAt))}</span>
            </div>
          </div>

          <div class="kimawen-confirm-profile-card">
            <div class="kimawen-confirm-profile-meta">
              <span class="kimawen-confirm-profile-label">💻 Partida en este dispositivo (v${localEnvelope.saveVersion})</span>
              <strong>${escapeHtml(localEnvelope.characterName)}</strong>
              <span>Último guardado: ${escapeHtml(formatDateTime(localEnvelope.updatedAt))}</span>
            </div>
          </div>
        </div>

        <footer class="kimawen-settings-footer kimawen-confirm-actions">
          <button
            type="button"
            class="kimawen-settings-btn"
            data-conflict-action="use-local"
          >
            💻 Subir versión local
          </button>
          <button
            type="button"
            class="kimawen-settings-btn kimawen-settings-btn-primary"
            data-conflict-action="use-cloud"
          >
            ☁ Usar partida de la nube
          </button>
        </footer>
      </div>
    `;

    backdrop.addEventListener('click', this.handleBackdropClick);
    document.body.appendChild(backdrop);
    this.backdropEl = backdrop;
    window.addEventListener('keydown', this.handleKeyDown);

    const cloudBtn = backdrop.querySelector<HTMLButtonElement>('[data-conflict-action="use-cloud"]');
    cloudBtn?.focus();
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

    const actionBtn = target.closest<HTMLButtonElement>('[data-conflict-action]');
    if (!actionBtn) return;

    const action = actionBtn.dataset.conflictAction;
    if (action === 'cancel') {
      const onCancel = this.currentOptions?.onCancel;
      this.close();
      onCancel?.();
    } else if (action === 'use-cloud' || action === 'use-local') {
      const onResolve = this.currentOptions?.onResolve;
      this.close();
      onResolve?.(action);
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
