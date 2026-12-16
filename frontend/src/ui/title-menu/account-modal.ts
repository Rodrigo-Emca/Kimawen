import '../../styles/account-modal.css';
import type { LegalDocId } from '../../config/legal-documents';
import type { AuthState, KimawenAuthService } from '../../core/services/auth-service';
import { LegalDocumentModal } from './legal-document-modal';

export type AccountModalTab = 'sign-in' | 'sign-up' | 'forgot' | 'reset';

export interface AccountModalOptions {
  authService: KimawenAuthService;
  onNotify?: (message: string) => void;
  onPasswordResetCompleted?: () => void;
  onAccountDeleted?: () => void;
}

interface NoticeState {
  tone: 'error' | 'success' | 'info';
  text: string;
}

const GOOGLE_ICON_SVG = `
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
    <path fill="#FBBC05" d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24.01 24.01 0 0 0 0 21.56l7.98-6.19z"/>
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
  </svg>
`;

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class AccountModal {
  private readonly authService: KimawenAuthService;
  private readonly onNotify?: (message: string) => void;
  private readonly onPasswordResetCompleted?: () => void;
  private readonly onAccountDeleted?: () => void;

  private backdropEl: HTMLDivElement | null = null;
  private readonly legalModal = new LegalDocumentModal();
  private unsubscribeAuth: (() => void) | null = null;
  private authState: AuthState;
  private opened = false;
  private activeTab: AccountModalTab = 'sign-in';
  private busy = false;
  private notice: NoticeState | null = null;
  private pendingVerificationEmail = '';
  private resetToken = '';
  private showDeleteConfirm = false;
  private deleteConfirmText = '';
  private onBeforeGoogleRedirectCb: (() => void) | null = null;
  private onAuthSuccessCb: ((state: AuthState) => Promise<void> | void) | null = null;
  private onCloseCb: (() => void) | null = null;

  constructor(options: AccountModalOptions) {
    this.authService = options.authService;
    this.onNotify = options.onNotify;
    this.onPasswordResetCompleted = options.onPasswordResetCompleted;
    this.onAccountDeleted = options.onAccountDeleted;
    this.authState = this.authService.getState();
  }

  public isOpen(): boolean {
    return this.opened;
  }

  public open(
    options: {
      initialTab?: AccountModalTab;
      resetToken?: string;
      initialNotice?: string;
      onBeforeGoogleRedirect?: () => void;
      onAuthSuccess?: (state: AuthState) => Promise<void> | void;
      onClose?: () => void;
    } = {}
  ): void {
    if (options.resetToken) {
      this.resetToken = options.resetToken;
      this.activeTab = 'reset';
    } else if (options.initialTab) {
      this.activeTab = options.initialTab;
    } else {
      this.activeTab = 'sign-in';
    }

    this.onBeforeGoogleRedirectCb = options.onBeforeGoogleRedirect ?? null;
    this.onAuthSuccessCb = options.onAuthSuccess ?? null;
    this.onCloseCb = options.onClose ?? null;
    this.notice = options.initialNotice
      ? { tone: 'info', text: options.initialNotice }
      : null;
    this.showDeleteConfirm = false;
    this.deleteConfirmText = '';
    if (this.opened) {
      this.render();
      return;
    }

    this.opened = true;
    const backdrop = document.createElement('div');
    backdrop.className = 'kimawen-account-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', 'Cuenta de Kimawen');
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) {
        this.close();
      }
    });

    this.backdropEl = backdrop;
    document.body.append(backdrop);
    window.addEventListener('keydown', this.handleKeyDown);

    this.unsubscribeAuth = this.authService.subscribe((state) => {
      this.authState = state;
      if (this.opened) {
        this.render();
      }
    });
  }

  public close(): void {
    if (!this.opened) return;
    const onClose = this.onCloseCb;
    this.opened = false;
    this.onBeforeGoogleRedirectCb = null;
    this.onAuthSuccessCb = null;
    this.onCloseCb = null;
    this.legalModal.close();
    window.removeEventListener('keydown', this.handleKeyDown);
    this.unsubscribeAuth?.();
    this.unsubscribeAuth = null;
    this.backdropEl?.remove();
    this.backdropEl = null;
    onClose?.();
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      if (this.legalModal.isOpen()) return;
      event.preventDefault();
      this.close();
    }
  };

  private renderNoticeHtml(): string {
    if (!this.notice) return '';
    return `<div class="kimawen-account-notice is-${this.notice.tone}" role="status">${escapeHtml(
      this.notice.text
    )}</div>`;
  }

  private renderSignedInBody(): string {
    const user = this.authState.user!;
    const verifiedBadge = user.emailVerified
      ? '<span class="kimawen-account-badge is-verified">✓ Correo verificado</span>'
      : '<span class="kimawen-account-badge is-pending">⏳ Verificación pendiente</span>';

    return `
      ${this.renderNoticeHtml()}
      <section class="kimawen-account-profile-box">
        <p class="kimawen-account-profile-name">${escapeHtml(user.name)}</p>
        <p class="kimawen-account-profile-email">${escapeHtml(user.email || 'Cuenta conectada')}</p>
        ${verifiedBadge}
      </section>

      <form class="kimawen-account-form" data-account-form="update-name">
        <label class="kimawen-account-field">
          <span>Nombre visible</span>
          <input
            type="text"
            name="displayName"
            minlength="2"
            maxlength="40"
            required
            value="${escapeHtml(user.name)}"
            ${this.busy ? 'disabled' : ''}
          />
        </label>
        <button type="submit" class="kimawen-account-secondary-btn" ${this.busy ? 'disabled' : ''}>
          ${this.busy ? 'Guardando...' : 'Guardar nombre visible'}
        </button>
      </form>

      <button
        type="button"
        class="kimawen-account-danger-btn"
        data-account-action="sign-out"
        ${this.busy ? 'disabled' : ''}
      >
        ${this.busy ? 'Cerrando sesión...' : 'Cerrar sesión'}
      </button>

      <div class="kimawen-account-danger-zone">
        ${
          this.showDeleteConfirm
            ? `
          <div class="kimawen-account-danger-box" role="alert">
            <p class="kimawen-account-danger-title">⚠ Eliminar cuenta de Kimawen</p>
            <p class="kimawen-account-danger-text">
              Esta acción es <strong>permanente e irreversible</strong>. Perderás definitivamente tu
              cuenta vinculada (Google o Email), tus partidas guardadas, tu personaje, progreso en
              el mapa, ítems y cualquier dinero o moneda acumulada en la cuenta.
            </p>
            <p class="kimawen-account-danger-subtext">
              Solo se elimina tu cuenta dentro de Kimawen; tu cuenta personal de Google/Gmail no se
              verá afectada.
            </p>
            <form class="kimawen-account-form" data-account-form="delete-account">
              <label class="kimawen-account-field">
                <span>Para confirmar, escribí <strong>ELIMINAR</strong></span>
                <input
                  type="text"
                  name="deleteConfirmation"
                  autocomplete="off"
                  placeholder="ELIMINAR"
                  value="${escapeHtml(this.deleteConfirmText)}"
                  data-account-input="delete-confirmation"
                  ${this.busy ? 'disabled' : ''}
                />
              </label>
              <div class="kimawen-account-danger-actions">
                <button
                  type="button"
                  class="kimawen-account-secondary-btn"
                  data-account-action="cancel-delete"
                  ${this.busy ? 'disabled' : ''}
                >Cancelar</button>
                <button
                  type="submit"
                  class="kimawen-account-delete-confirm-btn"
                  data-account-action="confirm-delete-submit"
                  ${this.busy || this.deleteConfirmText.trim().toUpperCase() !== 'ELIMINAR' ? 'disabled' : ''}
                >${this.busy ? 'Eliminando...' : 'Eliminar definitivamente'}</button>
              </div>
            </form>
          </div>
        `
            : `
          <button
            type="button"
            class="kimawen-account-danger-toggle"
            data-account-action="open-delete"
            ${this.busy ? 'disabled' : ''}
          >
            🗑 Eliminar mi cuenta de Kimawen
          </button>
        `
        }
      </div>
    `;
  }

  private renderGuestBody(): string {
    const unavailable = this.authState.status === 'unavailable';
    const unavailableHtml = unavailable
      ? `
        <div class="kimawen-account-notice is-info">
          Modo local sin backend de cuentas: el acceso con Google y Email se habilita en
          <strong>preview</strong>, <strong>producción</strong> o con el stack local de Amplify.
        </div>
      `
      : '';

    const resendHtml = this.pendingVerificationEmail
      ? `
        <button
          type="button"
          class="kimawen-account-secondary-btn"
          data-account-action="resend-verification"
          ${this.busy ? 'disabled' : ''}
        >
          Reenviar correo de verificación a ${escapeHtml(this.pendingVerificationEmail)}
        </button>
      `
      : '';

    if (this.activeTab === 'reset') {
      return `
        ${unavailableHtml}
        ${this.renderNoticeHtml()}
        <p class="kimawen-account-guest-hint">
          Elegí tu nueva contraseña para volver a entrar a Kimawen.
        </p>
        <form class="kimawen-account-form" data-account-form="reset-password">
          <label class="kimawen-account-field">
            <span>Nueva contraseña (mínimo 8 caracteres)</span>
            <input
              type="password"
              name="newPassword"
              minlength="8"
              maxlength="128"
              required
              autocomplete="new-password"
              ${this.busy || unavailable ? 'disabled' : ''}
            />
          </label>
          <button
            type="submit"
            class="kimawen-account-submit"
            ${this.busy || unavailable ? 'disabled' : ''}
          >
            ${this.busy ? 'Actualizando...' : 'Guardar nueva contraseña'}
          </button>
        </form>
        <button type="button" class="kimawen-account-secondary-btn" data-account-tab="sign-in">
          Volver a iniciar sesión
        </button>
      `;
    }

    let formHtml = '';
    if (this.activeTab === 'sign-in') {
      formHtml = `
        <form class="kimawen-account-form" data-account-form="sign-in">
          <label class="kimawen-account-field">
            <span>Correo electrónico</span>
            <input
              type="email"
              name="email"
              required
              autocomplete="email"
              placeholder="tu@correo.com"
              value="${escapeHtml(this.pendingVerificationEmail)}"
              ${this.busy || unavailable ? 'disabled' : ''}
            />
          </label>
          <label class="kimawen-account-field">
            <span>Contraseña</span>
            <input
              type="password"
              name="password"
              minlength="8"
              required
              autocomplete="current-password"
              placeholder="Tu contraseña"
              ${this.busy || unavailable ? 'disabled' : ''}
            />
          </label>
          <button
            type="submit"
            class="kimawen-account-submit"
            ${this.busy || unavailable ? 'disabled' : ''}
          >
            ${this.busy ? 'Ingresando...' : 'Iniciar sesión'}
          </button>
        </form>
      `;
    } else if (this.activeTab === 'sign-up') {
      formHtml = `
        <form class="kimawen-account-form" data-account-form="sign-up">
          <label class="kimawen-account-field">
            <span>Nombre visible</span>
            <input
              type="text"
              name="name"
              minlength="2"
              maxlength="40"
              required
              autocomplete="name"
              placeholder="Ej. Viajero del Valle"
              ${this.busy || unavailable ? 'disabled' : ''}
            />
          </label>
          <label class="kimawen-account-field">
            <span>Correo electrónico</span>
            <input
              type="email"
              name="email"
              required
              autocomplete="email"
              placeholder="tu@correo.com"
              ${this.busy || unavailable ? 'disabled' : ''}
            />
          </label>
          <label class="kimawen-account-field">
            <span>Contraseña (mínimo 8 caracteres)</span>
            <input
              type="password"
              name="password"
              minlength="8"
              maxlength="128"
              required
              autocomplete="new-password"
              placeholder="Mínimo 8 caracteres"
              ${this.busy || unavailable ? 'disabled' : ''}
            />
          </label>
          <button
            type="submit"
            class="kimawen-account-submit"
            ${this.busy || unavailable ? 'disabled' : ''}
          >
            ${this.busy ? 'Creando cuenta...' : 'Crear cuenta y verificar correo'}
          </button>
        </form>
      `;
    } else {
      formHtml = `
        <form class="kimawen-account-form" data-account-form="forgot">
          <label class="kimawen-account-field">
            <span>Correo de tu cuenta</span>
            <input
              type="email"
              name="email"
              required
              autocomplete="email"
              placeholder="tu@correo.com"
              ${this.busy || unavailable ? 'disabled' : ''}
            />
          </label>
          <button
            type="submit"
            class="kimawen-account-submit"
            ${this.busy || unavailable ? 'disabled' : ''}
          >
            ${this.busy ? 'Enviando enlace...' : 'Enviar enlace de recuperación'}
          </button>
        </form>
      `;
    }

    return `
      <p class="kimawen-account-guest-hint">
        Podés seguir jugando como <strong>invitado local</strong> o iniciar sesión para vincular tu
        cuenta con <strong>Google</strong> o <strong>Email</strong>.
      </p>
      ${unavailableHtml}
      ${this.renderNoticeHtml()}
      ${resendHtml}

      <button
        type="button"
        class="kimawen-account-google-btn"
        data-account-action="google"
        ${this.busy || unavailable ? 'disabled' : ''}
      >
        ${GOOGLE_ICON_SVG}
        <span>${this.busy ? 'Conectando con Google...' : 'Continuar con Google'}</span>
      </button>

      <div class="kimawen-account-divider">o con tu correo</div>

      <div class="kimawen-account-tabs" role="tablist">
        <button
          type="button"
          class="kimawen-account-tab ${this.activeTab === 'sign-in' ? 'is-active' : ''}"
          data-account-tab="sign-in"
          role="tab"
          aria-selected="${this.activeTab === 'sign-in'}"
        >Iniciar sesión</button>
        <button
          type="button"
          class="kimawen-account-tab ${this.activeTab === 'sign-up' ? 'is-active' : ''}"
          data-account-tab="sign-up"
          role="tab"
          aria-selected="${this.activeTab === 'sign-up'}"
        >Crear cuenta</button>
        <button
          type="button"
          class="kimawen-account-tab ${this.activeTab === 'forgot' ? 'is-active' : ''}"
          data-account-tab="forgot"
          role="tab"
          aria-selected="${this.activeTab === 'forgot'}"
        >Recuperar</button>
      </div>

      ${formHtml}
    `;
  }

  private render(): void {
    if (!this.backdropEl) return;

    const isSignedIn = this.authState.status === 'authenticated' && Boolean(this.authState.user);
    const title = isSignedIn ? 'Tu Cuenta' : 'Cuenta · Google / Email';

    this.backdropEl.innerHTML = `
      <div class="kimawen-account-card">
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
              width="44"
              height="44"
            />
            <div>
              <span class="kimawen-account-eyebrow">KIMAWEN · IDENTIDAD</span>
              <h2 class="kimawen-account-title">${title}</h2>
            </div>
          </div>
          <button
            type="button"
            class="kimawen-account-close"
            data-account-action="close"
            title="Cerrar (Esc)"
            aria-label="Cerrar ventana de cuenta"
          >✕</button>
        </header>

        <div class="kimawen-account-body">
          ${isSignedIn ? this.renderSignedInBody() : this.renderGuestBody()}
        </div>

        <footer class="kimawen-account-footer">
          Al crear una cuenta o iniciar sesión aceptás las
          <a href="./terminos.html" data-account-legal="terminos" target="_blank" rel="noopener">Condiciones del Servicio</a>
          y la
          <a href="./privacidad.html" data-account-legal="privacidad" target="_blank" rel="noopener">Política de Privacidad</a>.
        </footer>
      </div>
    `;

    this.bindEvents();
  }

  private bindEvents(): void {
    if (!this.backdropEl) return;

    this.backdropEl
      .querySelector<HTMLButtonElement>('[data-account-action="close"]')
      ?.addEventListener('click', () => this.close());

    this.backdropEl.querySelectorAll<HTMLAnchorElement>('[data-account-legal]').forEach((link) => {
      link.addEventListener('click', (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) {
          return;
        }
        const docId = link.dataset.accountLegal as LegalDocId | undefined;
        if (!docId) return;
        event.preventDefault();
        this.legalModal.open(docId);
      });
    });

    this.backdropEl.querySelectorAll<HTMLButtonElement>('[data-account-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.accountTab as AccountModalTab | undefined;
        if (!tab || this.busy) return;
        this.activeTab = tab;
        this.notice = null;
        this.render();
      });
    });

    this.backdropEl
      .querySelector<HTMLButtonElement>('[data-account-action="google"]')
      ?.addEventListener('click', () => {
        void this.handleGoogleSignIn();
      });

    this.backdropEl
      .querySelector<HTMLButtonElement>('[data-account-action="sign-out"]')
      ?.addEventListener('click', () => {
        void this.handleSignOut();
      });

    this.backdropEl
      .querySelector<HTMLButtonElement>('[data-account-action="resend-verification"]')
      ?.addEventListener('click', () => {
        void this.handleResendVerification();
      });

    this.backdropEl
      .querySelector<HTMLButtonElement>('[data-account-action="open-delete"]')
      ?.addEventListener('click', () => {
        if (this.busy) return;
        this.showDeleteConfirm = true;
        this.deleteConfirmText = '';
        this.notice = null;
        this.render();
      });

    this.backdropEl
      .querySelector<HTMLButtonElement>('[data-account-action="cancel-delete"]')
      ?.addEventListener('click', () => {
        if (this.busy) return;
        this.showDeleteConfirm = false;
        this.deleteConfirmText = '';
        this.render();
      });

    const deleteInput = this.backdropEl.querySelector<HTMLInputElement>(
      '[data-account-input="delete-confirmation"]'
    );
    const deleteSubmitBtn = this.backdropEl.querySelector<HTMLButtonElement>(
      '[data-account-action="confirm-delete-submit"]'
    );
    deleteInput?.addEventListener('input', () => {
      this.deleteConfirmText = deleteInput.value;
      if (deleteSubmitBtn) {
        deleteSubmitBtn.disabled =
          this.busy || this.deleteConfirmText.trim().toUpperCase() !== 'ELIMINAR';
      }
    });

    this.backdropEl.querySelectorAll<HTMLFormElement>('[data-account-form]').forEach((form) => {
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const formType = form.dataset.accountForm;
        const formData = new FormData(form);
        if (formType === 'sign-in') {
          void this.handleEmailSignIn(
            String(formData.get('email') ?? ''),
            String(formData.get('password') ?? '')
          );
        } else if (formType === 'sign-up') {
          void this.handleEmailSignUp(
            String(formData.get('name') ?? ''),
            String(formData.get('email') ?? ''),
            String(formData.get('password') ?? '')
          );
        } else if (formType === 'forgot') {
          void this.handleForgotPassword(String(formData.get('email') ?? ''));
        } else if (formType === 'reset-password') {
          void this.handleResetPassword(String(formData.get('newPassword') ?? ''));
        } else if (formType === 'update-name') {
          void this.handleUpdateDisplayName(String(formData.get('displayName') ?? ''));
        } else if (formType === 'delete-account') {
          void this.handleDeleteAccount(String(formData.get('deleteConfirmation') ?? ''));
        }
      });
    });
  }

  private async handleGoogleSignIn(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.notice = null;
    this.render();

    const result = await this.authService.signInWithGoogle();
    if (!result.ok) {
      this.busy = false;
      this.notice = { tone: 'error', text: result.message };
      this.render();
      return;
    }

    if (result.data?.redirectUrl) {
      this.onBeforeGoogleRedirectCb?.();
      window.location.assign(result.data.redirectUrl);
    }
  }

  private async handleEmailSignIn(email: string, password: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.notice = null;
    this.render();

    const result = await this.authService.signInWithEmail({ email, password });
    this.busy = false;

    if (!result.ok) {
      if (result.code === 'EMAIL_NOT_VERIFIED') {
        this.pendingVerificationEmail = email.trim().toLowerCase();
        this.notice = {
          tone: 'error',
          text: 'Validá tu mail antes de iniciar sesión y guardar tu progreso. Podés reenviar el correo de verificación abajo.',
        };
      } else {
        this.notice = { tone: 'error', text: result.message };
      }
      this.render();
      return;
    }

    const latest = this.authService.getState();
    if (latest.user && !latest.user.emailVerified) {
      this.pendingVerificationEmail = latest.user.email || email.trim().toLowerCase();
      this.notice = {
        tone: 'error',
        text: 'Validá tu mail para poder guardar tu progreso en la nube.',
      };
      this.render();
      return;
    }

    this.pendingVerificationEmail = '';
    this.notice = { tone: 'success', text: result.message ?? 'Sesión iniciada.' };
    this.onNotify?.(result.message ?? 'Sesión iniciada.');
    this.render();
    if (this.onAuthSuccessCb && latest.status === 'authenticated') {
      await this.onAuthSuccessCb(latest);
    }
  }

  private async handleEmailSignUp(name: string, email: string, password: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.notice = null;
    this.render();

    const result = await this.authService.signUpWithEmail({ name, email, password });
    this.busy = false;

    if (!result.ok) {
      this.notice = { tone: 'error', text: result.message };
      this.render();
      return;
    }

    if (result.needsEmailVerification) {
      this.pendingVerificationEmail = email.trim().toLowerCase();
      this.activeTab = 'sign-in';
      this.notice = {
        tone: 'info',
        text: 'Validá tu mail: te enviamos un enlace de confirmación a tu correo. Una vez validado, iniciá sesión para guardar tu progreso.',
      };
      this.render();
      return;
    }

    const latest = this.authService.getState();
    if (latest.user && !latest.user.emailVerified) {
      this.pendingVerificationEmail = latest.user.email || email.trim().toLowerCase();
      this.notice = {
        tone: 'info',
        text: 'Validá tu mail para activar el guardado en la nube.',
      };
      this.render();
      return;
    }

    this.notice = { tone: 'success', text: result.message ?? 'Cuenta creada correctamente.' };
    this.onNotify?.(result.message ?? 'Cuenta creada correctamente.');
    this.render();
    if (this.onAuthSuccessCb && latest.status === 'authenticated') {
      await this.onAuthSuccessCb(latest);
    }
  }

  private async handleResendVerification(): Promise<void> {
    if (this.busy || !this.pendingVerificationEmail) return;
    this.busy = true;
    this.render();

    const result = await this.authService.resendVerificationEmail(this.pendingVerificationEmail);
    this.busy = false;
    this.notice = {
      tone: result.ok ? 'info' : 'error',
      text: result.message ?? 'Correo enviado.',
    };
    this.render();
  }

  private async handleForgotPassword(email: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.notice = null;
    this.render();

    const result = await this.authService.requestPasswordReset(email);
    this.busy = false;
    this.notice = {
      tone: result.ok ? 'info' : 'error',
      text: result.message ?? 'Revisá tu correo electrónico.',
    };
    this.render();
  }

  private async handleResetPassword(newPassword: string): Promise<void> {
    if (this.busy || !this.resetToken) return;
    this.busy = true;
    this.notice = null;
    this.render();

    const result = await this.authService.resetPassword({
      token: this.resetToken,
      newPassword,
    });
    this.busy = false;

    if (!result.ok) {
      this.notice = { tone: 'error', text: result.message };
      this.render();
      return;
    }

    this.resetToken = '';
    this.activeTab = 'sign-in';
    this.notice = { tone: 'success', text: result.message ?? 'Contraseña actualizada.' };
    this.onPasswordResetCompleted?.();
    this.onNotify?.(result.message ?? 'Contraseña actualizada.');
    this.render();
  }

  private async handleUpdateDisplayName(displayName: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.notice = null;
    this.render();

    const result = await this.authService.updateDisplayName(displayName);
    this.busy = false;
    this.notice = {
      tone: result.ok ? 'success' : 'error',
      text: result.message ?? 'Perfil actualizado.',
    };
    if (result.ok) {
      this.onNotify?.(result.message ?? 'Nombre actualizado.');
    }
    this.render();
  }

  private async handleSignOut(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.notice = null;
    this.render();

    const result = await this.authService.signOut();
    this.busy = false;
    this.activeTab = 'sign-in';
    this.notice = {
      tone: result.ok ? 'info' : 'error',
      text: result.message ?? 'Sesión cerrada.',
    };
    if (result.ok) {
      this.onNotify?.(result.message ?? 'Sesión cerrada.');
    }
    this.render();
  }

  private async handleDeleteAccount(confirmation: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.notice = null;
    this.render();

    const result = await this.authService.deleteAccount(confirmation);
    this.busy = false;

    if (!result.ok) {
      this.notice = { tone: 'error', text: result.message };
      this.render();
      return;
    }

    this.showDeleteConfirm = false;
    this.deleteConfirmText = '';
    this.activeTab = 'sign-in';
    this.onAccountDeleted?.();
    this.notice = {
      tone: 'info',
      text:
        result.message ??
        'Tu cuenta de Kimawen fue eliminada definitivamente.',
    };
    this.onNotify?.(result.message ?? 'Cuenta de Kimawen eliminada definitivamente.');
    this.render();
  }
}
