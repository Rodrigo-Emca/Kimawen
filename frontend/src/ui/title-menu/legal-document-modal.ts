import { LEGAL_DOCUMENTS, type LegalDocId } from '../../config/legal-documents';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sub-modal legal que se abre sobre el modal de Cuenta sin desmontarlo ni
 * perder los datos que el usuario esté escribiendo en el formulario (`B-007`).
 */
export class LegalDocumentModal {
  private backdropEl: HTMLDivElement | null = null;
  private activeDocId: LegalDocId = 'terminos';
  private opened = false;

  public isOpen(): boolean {
    return this.opened;
  }

  public open(docId: LegalDocId): void {
    this.activeDocId = docId;

    if (this.opened) {
      this.render();
      return;
    }

    this.opened = true;
    const backdrop = document.createElement('div');
    backdrop.className = 'kimawen-legal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) {
        this.close();
      }
    });

    this.backdropEl = backdrop;
    document.body.append(backdrop);
    window.addEventListener('keydown', this.handleKeyDown, true);
    this.render();
  }

  public close(): void {
    if (!this.opened) return;
    this.opened = false;
    window.removeEventListener('keydown', this.handleKeyDown, true);
    this.backdropEl?.remove();
    this.backdropEl = null;
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.close();
    }
  };

  private render(): void {
    if (!this.backdropEl) return;
    const doc = LEGAL_DOCUMENTS[this.activeDocId];
    this.backdropEl.setAttribute('aria-label', `${doc.title} · Kimawen`);

    const sectionsHtml = doc.sections
      .map((section) => {
        const paragraphs = (section.paragraphs ?? [])
          .map((p) => `<p>${escapeHtml(p)}</p>`)
          .join('');
        const bullets =
          section.bullets && section.bullets.length > 0
            ? `<ul>${section.bullets
                .map((item) =>
                  item.lead
                    ? `<li><strong>${escapeHtml(item.lead)}</strong> ${escapeHtml(item.text)}</li>`
                    : `<li>${escapeHtml(item.text)}</li>`
                )
                .join('')}</ul>`
            : '';
        return `<section class="kimawen-legal-section"><h3>${escapeHtml(
          section.heading
        )}</h3>${paragraphs}${bullets}</section>`;
      })
      .join('');

    this.backdropEl.innerHTML = `
      <div class="kimawen-legal-card">
        <span class="kimawen-account-corner corner-tl" aria-hidden="true"></span>
        <span class="kimawen-account-corner corner-tr" aria-hidden="true"></span>
        <span class="kimawen-account-corner corner-bl" aria-hidden="true"></span>
        <span class="kimawen-account-corner corner-br" aria-hidden="true"></span>

        <header class="kimawen-account-header">
          <div class="kimawen-account-brand">
            <img
              src="./assets/brand/kimawen-logo-120.png"
              alt="Kimawen"
              class="kimawen-account-logo"
              width="40"
              height="40"
            />
            <div>
              <span class="kimawen-account-eyebrow">KIMAWEN · DOCUMENTO LEGAL</span>
              <h2 class="kimawen-account-title">${escapeHtml(doc.title)}</h2>
            </div>
          </div>
          <button
            type="button"
            class="kimawen-account-close"
            data-legal-action="close"
            title="Volver a Cuenta (Esc)"
            aria-label="Cerrar documento legal y volver a Cuenta"
          >✕</button>
        </header>

        <div class="kimawen-legal-body">
          <p class="kimawen-legal-meta">Última actualización: ${escapeHtml(doc.updatedAt)}</p>
          <p class="kimawen-legal-intro">${escapeHtml(doc.intro)}</p>
          ${sectionsHtml}
        </div>

        <footer class="kimawen-legal-footer">
          <button
            type="button"
            class="kimawen-legal-back-btn"
            data-legal-action="close"
          >← Volver a Cuenta</button>
          <div class="kimawen-legal-footer-links">
            <button
              type="button"
              class="kimawen-legal-switch-btn"
              data-legal-switch="${doc.otherDocId}"
            >${escapeHtml(doc.otherDocLabel)}</button>
            <a
              class="kimawen-legal-ext-link"
              href="${doc.standaloneHref}"
              target="_blank"
              rel="noopener"
            >Abrir aparte ↗</a>
          </div>
        </footer>
      </div>
    `;

    this.backdropEl.querySelectorAll<HTMLButtonElement>('[data-legal-action="close"]').forEach((btn) => {
      btn.addEventListener('click', () => this.close());
    });

    const switchBtn = this.backdropEl.querySelector<HTMLButtonElement>('[data-legal-switch]');
    switchBtn?.addEventListener('click', () => {
      const target = switchBtn.dataset.legalSwitch as LegalDocId | undefined;
      if (target) {
        this.activeDocId = target;
        this.render();
      }
    });
  }
}
