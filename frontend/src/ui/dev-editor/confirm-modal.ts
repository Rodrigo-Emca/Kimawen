export interface ConfirmModalOptions {
  host: HTMLElement;
}

export interface ConfirmDialogRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  thumbnailUrl?: string;
  onConfirm: () => void;
}

/**
 * Modal liviano de confirmación para acciones destructivas del editor (ej. eliminar un objeto).
 */
export class ConfirmModal {
  private readonly host: HTMLElement;
  private isOpen = false;
  private currentOnConfirm: (() => void) | null = null;

  constructor(options: ConfirmModalOptions) {
    this.host = options.host;
  }

  public isOpened(): boolean {
    return this.isOpen;
  }

  public open(request: ConfirmDialogRequest): void {
    this.isOpen = true;
    this.currentOnConfirm = request.onConfirm;

    const thumbHtml = request.thumbnailUrl
      ? `<div class="dev-confirm-thumb"><img src="${this.escapeHtml(request.thumbnailUrl)}" alt="" /></div>`
      : '';

    this.host.innerHTML = `
      <div class="dev-modal-backdrop" data-confirm-backdrop>
        <div class="dev-modal-card dev-confirm-card" role="alertdialog" aria-modal="true" aria-labelledby="dev-confirm-title">
          <div class="dev-modal-header">
            <h2 id="dev-confirm-title">${this.escapeHtml(request.title)}</h2>
            <button type="button" class="dev-icon-btn" data-confirm-cancel aria-label="Cerrar">✕</button>
          </div>

          <div class="dev-confirm-body">
            ${thumbHtml}
            <p class="dev-confirm-message">${this.escapeHtml(request.message)}</p>
          </div>

          <div class="dev-modal-footer dev-confirm-footer">
            <button type="button" class="dev-hud-btn" data-confirm-cancel>
              ${this.escapeHtml(request.cancelLabel ?? 'Cancelar')}
            </button>
            <button type="button" class="dev-hud-btn dev-btn-danger" data-confirm-accept>
              ${this.escapeHtml(request.confirmLabel ?? 'Eliminar')}
            </button>
          </div>
        </div>
      </div>
    `;

    const backdrop = this.host.querySelector<HTMLElement>('[data-confirm-backdrop]')!;
    const acceptBtn = this.host.querySelector<HTMLButtonElement>('[data-confirm-accept]')!;

    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) this.close();
    });

    this.host.querySelectorAll<HTMLButtonElement>('[data-confirm-cancel]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });

    acceptBtn.addEventListener('click', () => {
      const cb = this.currentOnConfirm;
      this.close();
      cb?.();
    });

    acceptBtn.focus();
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.currentOnConfirm = null;
    this.host.innerHTML = '';
  }

  public dispose(): void {
    this.close();
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
