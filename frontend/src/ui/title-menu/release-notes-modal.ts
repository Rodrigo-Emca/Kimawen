import '../../styles/title-settings-modal.css';
import { APP_VERSION, formatAppVersionLabel } from '../../config/app-version';
import type { ReleaseNoteEntry } from '../../config/release-notes';
import {
  getReleaseNoteForVersion,
  type MaintenanceStatusEvaluation,
} from '../../core/services/release-status';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getReleaseKindLabel(kind: ReleaseNoteEntry['kind']): string {
  if (kind === 'MAJOR') return 'Lanzamiento Mayor';
  if (kind === 'MINOR') return 'Actualización';
  return 'Corrección';
}

export interface ReleaseNotesModalOptions {
  readonly notes: readonly ReleaseNoteEntry[];
  readonly maintenance: MaintenanceStatusEvaluation;
  readonly currentVersion?: string;
  readonly onClose?: () => void;
}

/**
 * Modal de Notas de la Versión y Avisos de Actualización Programada en la pantalla inicial (#28 / T-030).
 */
export class ReleaseNotesModal {
  private backdropEl: HTMLDivElement | null = null;
  private opened = false;
  private onCloseCb?: () => void;

  public isOpen(): boolean {
    return this.opened;
  }

  public open(options: ReleaseNotesModalOptions): void {
    this.close();
    this.opened = true;
    this.onCloseCb = options.onClose;

    const currentVersion = options.currentVersion ?? APP_VERSION;
    const latest = getReleaseNoteForVersion(options.notes, currentVersion);
    const previousNotes = options.notes.filter((entry) => entry !== latest);
    const { maintenance } = options;

    const maintenanceHtml =
      maintenance.phase === 'active' || maintenance.phase === 'upcoming'
        ? `
        <section class="kimawen-release-maintenance-box is-${maintenance.phase}">
          <div class="kimawen-settings-section-head">
            <h3>${maintenance.phase === 'active' ? '🛠' : '📅'} ${escapeHtml(maintenance.bannerTitle)}</h3>
            <span class="kimawen-release-phase-badge is-${maintenance.phase}">
              ${maintenance.phase === 'active' ? 'En progreso' : 'Programada · ART'}
            </span>
          </div>
          <p class="kimawen-release-summary">${escapeHtml(maintenance.bannerText)}</p>
          <div class="kimawen-release-schedule-chip">
            🕒 ${escapeHtml(maintenance.formattedWindowArt)}
          </div>
        </section>
      `
        : '';

    const latestHtml = latest
      ? `
        <section class="kimawen-settings-section kimawen-release-latest-box">
          <div class="kimawen-settings-section-head">
            <h3>✦ v${escapeHtml(latest.version)} · ${escapeHtml(latest.title)}</h3>
            <span class="kimawen-settings-dev-badge">${escapeHtml(getReleaseKindLabel(latest.kind))}</span>
          </div>
          <span class="kimawen-release-date">Publicado el ${escapeHtml(latest.date)}</span>
          <p class="kimawen-release-summary">${escapeHtml(latest.summary)}</p>
          <ul class="kimawen-release-list">
            ${latest.highlights.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
          </ul>
        </section>
      `
      : '';

    const previousHtml =
      previousNotes.length > 0
        ? `
        <details class="kimawen-release-history">
          <summary>Historial de versiones anteriores (${previousNotes.length})</summary>
          <div class="kimawen-release-history-list">
            ${previousNotes
              .map(
                (entry) => `
              <article class="kimawen-release-history-item">
                <div class="kimawen-release-history-head">
                  <strong>v${escapeHtml(entry.version)} · ${escapeHtml(entry.title)}</strong>
                  <span>${escapeHtml(entry.date)}</span>
                </div>
                <ul class="kimawen-release-list">
                  ${entry.highlights.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
                </ul>
              </article>
            `
              )
              .join('')}
          </div>
        </details>
      `
        : '';

    const backdrop = document.createElement('div');
    backdrop.className = 'kimawen-settings-backdrop kimawen-release-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-labelledby', 'kimawen-release-notes-title');

    backdrop.innerHTML = `
      <div class="kimawen-settings-card kimawen-release-card">
        <span class="kimawen-settings-corner corner-tl" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-tr" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-bl" aria-hidden="true"></span>
        <span class="kimawen-settings-corner corner-br" aria-hidden="true"></span>

        <header class="kimawen-settings-header">
          <div>
            <span class="kimawen-settings-eyebrow">${escapeHtml(formatAppVersionLabel(currentVersion).toUpperCase())} · NOTAS DE LA VERSIÓN</span>
            <h2 id="kimawen-release-notes-title" class="kimawen-settings-title">📜 Novedades del Valle</h2>
          </div>
          <button
            type="button"
            class="kimawen-settings-close"
            data-release-action="close"
            title="Cerrar novedades (Esc)"
            aria-label="Cerrar notas de la versión"
          >✕</button>
        </header>

        <div class="kimawen-settings-body">
          ${maintenanceHtml}
          ${latestHtml}
          ${previousHtml}
        </div>

        <footer class="kimawen-settings-footer">
          <button type="button" class="kimawen-settings-btn kimawen-settings-btn-primary" data-release-action="close">
            ¡Entendido!
          </button>
        </footer>
      </div>
    `;

    backdrop.addEventListener('click', this.handleBackdropClick);
    document.body.appendChild(backdrop);
    this.backdropEl = backdrop;
    window.addEventListener('keydown', this.handleKeyDown);
  }

  public close(): void {
    if (!this.opened) return;
    this.opened = false;
    window.removeEventListener('keydown', this.handleKeyDown);
    this.backdropEl?.removeEventListener('click', this.handleBackdropClick);
    this.backdropEl?.remove();
    this.backdropEl = null;
    const cb = this.onCloseCb;
    this.onCloseCb = undefined;
    cb?.();
  }

  private readonly handleBackdropClick = (event: MouseEvent): void => {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    if (target === this.backdropEl || target.closest('[data-release-action="close"]')) {
      this.close();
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
