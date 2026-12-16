import { createClient } from '@aws-amplifygen3/backend-client-js';

export interface AuthUserProfile {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  createdAt?: string;
}

export type AuthStatus = 'loading' | 'authenticated' | 'guest' | 'unavailable';

export interface AuthState {
  status: AuthStatus;
  user: AuthUserProfile | null;
  accessToken: string | null;
}

export type AuthActionResult<T = undefined> =
  | {
      ok: true;
      data?: T;
      message?: string;
      needsEmailVerification?: boolean;
    }
  | {
      ok: false;
      code: string;
      message: string;
    };

export interface AuthErrorLike {
  code?: string;
  message?: string;
  status?: number;
}

export interface AuthSessionLike {
  access_token?: string;
  user?: {
    id: string;
    email?: string | null;
    name?: string | null;
    emailVerified?: boolean;
    created_at?: string;
  } | null;
}

export interface AuthClientLike {
  auth: {
    getSession: () => Promise<{
      data: { session: AuthSessionLike | null };
      error: AuthErrorLike | null;
    }>;
    signUp: {
      email: (params: {
        email: string;
        password: string;
        name?: string;
        callbackURL?: string;
      }) => Promise<{
        data: { user: AuthSessionLike['user'] | null; session: AuthSessionLike | null };
        error: AuthErrorLike | null;
      }>;
    };
    signIn: {
      email: (params: {
        email: string;
        password: string;
      }) => Promise<{
        data: { session?: AuthSessionLike | null };
        error: AuthErrorLike | null;
      }>;
      social: (params: {
        provider: string;
        callbackURL?: string;
      }) => Promise<{
        data: { provider: string; url: string | null };
        error: AuthErrorLike | null;
      }>;
    };
    signOut: () => Promise<{ error: AuthErrorLike | null }>;
    resendVerificationEmail: (params: {
      email: string;
      callbackURL?: string;
    }) => Promise<{ data: unknown; error: AuthErrorLike | null }>;
    requestPasswordReset: (params: {
      email: string;
      redirectTo?: string;
    }) => Promise<{ data: unknown; error: AuthErrorLike | null }>;
    resetPassword: (params: {
      token: string;
      newPassword: string;
    }) => Promise<{ data: unknown; error: AuthErrorLike | null }>;
    updateUser: (params: {
      name?: string;
    }) => Promise<{ data: { user: AuthSessionLike['user'] | null }; error: AuthErrorLike | null }>;
  };
  from?: (table: string) => {
    upsert: (
      values: Record<string, unknown>,
      options?: { onConflict?: string }
    ) => Promise<{ error: AuthErrorLike | null }>;
  };
}

export interface KimawenAuthServiceOptions {
  backendUrl?: string;
  publishableKey?: string;
  clientFactory?: (url: string, key: string) => AuthClientLike;
  getOrigin?: () => string;
  fetchImpl?: typeof fetch;
}

const DEFAULT_ERROR_MESSAGE = 'No pudimos completar la operación de cuenta. Intentá nuevamente.';

export function mapAuthErrorToSpanish(error: AuthErrorLike | null | undefined): {
  code: string;
  message: string;
} {
  if (!error) {
    return { code: 'UNKNOWN_ERROR', message: DEFAULT_ERROR_MESSAGE };
  }

  const code = String(error.code ?? '').trim();
  if (error.status === 0) {
    return {
      code: code || 'NETWORK_ERROR',
      message: 'No pudimos conectar con el servidor de cuentas. Revisá tu conexión e intentá otra vez.',
    };
  }

  switch (code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
    case 'INVALID_CREDENTIALS':
      return {
        code,
        message: 'Correo electrónico o contraseña incorrectos.',
      };
    case 'EMAIL_NOT_VERIFIED':
      return {
        code,
        message:
          'Tu correo todavía no fue verificado. Revisá tu bandeja de entrada o spam y abrí el enlace de confirmación.',
      };
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
    case 'USER_ALREADY_EXISTS':
      return {
        code,
        message: 'Ya existe una cuenta registrada con ese correo electrónico.',
      };
    case 'PASSWORD_TOO_SHORT':
      return {
        code,
        message: 'La contraseña debe tener al menos 8 caracteres.',
      };
    case 'PASSWORD_TOO_LONG':
      return {
        code,
        message: 'La contraseña supera el largo máximo permitido.',
      };
    case 'INVALID_EMAIL':
    case 'VALIDATION_ERROR':
      return {
        code,
        message: 'Revisá que el correo y los datos ingresados tengan un formato válido.',
      };
    case 'INVALID_TOKEN':
    case 'TOKEN_EXPIRED':
      return {
        code,
        message: 'El enlace expiró o ya fue utilizado. Solicitá uno nuevo.',
      };
    case 'over_request_rate_limit':
    case 'TOO_MANY_REQUESTS':
      return {
        code,
        message: 'Demasiados intentos seguidos. Esperá un minuto antes de volver a solicitar un correo.',
      };
    case 'PROVIDER_NOT_FOUND':
      return {
        code,
        message: 'El acceso con Google aún no está habilitado en este entorno.',
      };
    case 'INVALID_ORIGIN':
    case 'INVALID_CALLBACK_URL':
      return {
        code,
        message: 'Este origen no está autorizado para iniciar sesión en este backend.',
      };
    case 'DATABASE_UNAVAILABLE':
    case 'DATABASE_CONNECTION_LIMIT':
      return {
        code,
        message: 'El servidor está despertando. Esperá unos segundos y volvé a intentarlo.',
      };
    default:
      return {
        code: code || 'AUTH_ERROR',
        message: error.message?.trim() || DEFAULT_ERROR_MESSAGE,
      };
  }
}

export function extractPasswordResetTokenFromSearch(search: string): string | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const token = params.get('token')?.trim() ?? '';
  if (!token) return null;
  const action = params.get('auth_action')?.trim() ?? '';
  // Acepta enlaces generados por Kimawen (`?auth_action=reset-password&token=...`)
  // o enlaces directos de restablecimiento con `?token=...` sin otros códigos OAuth.
  if (action === 'reset-password' || (!params.has('code') && !params.has('state'))) {
    return token;
  }
  return null;
}

export function shouldOpenAccountModalFromSearch(search: string): boolean {
  if (!search) return false;
  const params = new URLSearchParams(search);
  return params.get('auth_action')?.trim() === 'open-account';
}

export function buildSafeCallbackUrl(origin: string, pathAndQuery = '/'): string | undefined {
  const cleanOrigin = origin.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(cleanOrigin)) {
    return undefined;
  }
  const normalizedPath = pathAndQuery.startsWith('/') ? pathAndQuery : `/${pathAndQuery}`;
  return `${cleanOrigin}${normalizedPath}`;
}

function normalizeUser(raw: AuthSessionLike['user'] | null | undefined): AuthUserProfile | null {
  if (!raw?.id) return null;
  const email = typeof raw.email === 'string' ? raw.email.trim() : '';
  const fallbackName = email ? email.split('@')[0] : 'Viajero';
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : fallbackName;
  return {
    id: raw.id,
    email,
    name,
    emailVerified: Boolean(raw.emailVerified),
    createdAt: raw.created_at,
  };
}

function defaultClientFactory(url: string, key: string): AuthClientLike {
  return createClient(url, key, {
    auth: {
      locale: 'es',
      sessionStore: 'cookie',
    },
  }) as unknown as AuthClientLike;
}

export class KimawenAuthService {
  private readonly backendUrl: string;
  private readonly publishableKey: string;
  private readonly clientFactory: (url: string, key: string) => AuthClientLike;
  private readonly getOrigin: () => string;
  private readonly fetchImpl: typeof fetch;

  private client: AuthClientLike | null = null;
  private state: AuthState;
  private readonly listeners = new Set<(state: AuthState) => void>();

  constructor(options: KimawenAuthServiceOptions = {}) {
    this.backendUrl = (options.backendUrl ?? import.meta.env.AMPLIFY_BACKEND_URL ?? '').trim();
    this.publishableKey = (
      options.publishableKey ??
      import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ??
      ''
    ).trim();
    this.clientFactory = options.clientFactory ?? defaultClientFactory;
    this.getOrigin =
      options.getOrigin ??
      (() => (typeof window !== 'undefined' ? window.location.origin : ''));
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);

    this.state = {
      status: this.isConfigured() ? 'loading' : 'unavailable',
      user: null,
      accessToken: null,
    };
  }

  public isConfigured(): boolean {
    return Boolean(this.backendUrl && this.publishableKey);
  }

  public getState(): AuthState {
    return { ...this.state };
  }

  public subscribe(listener: (state: AuthState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setState(next: AuthState): void {
    this.state = next;
    const snapshot = this.getState();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  private ensureClient(): AuthClientLike | null {
    if (!this.isConfigured()) return null;
    if (!this.client) {
      this.client = this.clientFactory(this.backendUrl, this.publishableKey);
    }
    return this.client;
  }

  private async ensurePlayerRow(user: AuthUserProfile, provider: 'email' | 'google' = 'email'): Promise<void> {
    const client = this.ensureClient();
    if (!client?.from) return;
    try {
      await client.from('players').upsert(
        {
          display_name: user.name,
          auth_provider: provider,
          preferred_locale: 'es',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
    } catch {
      // No bloquear la sesión si la tabla aún no fue migrada en el entorno local
    }
  }

  public async initialize(): Promise<AuthState> {
    const client = this.ensureClient();
    if (!client) {
      this.setState({ status: 'unavailable', user: null, accessToken: null });
      return this.getState();
    }

    try {
      const { data } = await client.auth.getSession();
      const user = normalizeUser(data?.session?.user);
      if (user) {
        this.setState({
          status: 'authenticated',
          user,
          accessToken: data.session?.access_token ?? null,
        });
        void this.ensurePlayerRow(user);
      } else {
        this.setState({ status: 'guest', user: null, accessToken: null });
      }
    } catch {
      this.setState({ status: 'guest', user: null, accessToken: null });
    }

    return this.getState();
  }

  public async signUpWithEmail(params: {
    email: string;
    password: string;
    name?: string;
  }): Promise<AuthActionResult> {
    const client = this.ensureClient();
    if (!client) {
      return {
        ok: false,
        code: 'AUTH_UNAVAILABLE',
        message: 'La autenticación en la nube no está configurada en este entorno local.',
      };
    }

    const email = params.email.trim().toLowerCase();
    const password = params.password;
    const name = params.name?.trim() || email.split('@')[0] || 'Viajero';
    const callbackURL = buildSafeCallbackUrl(this.getOrigin(), '/');

    const { data, error } = await client.auth.signUp.email({
      email,
      password,
      name,
      ...(callbackURL ? { callbackURL } : {}),
    });

    if (error) {
      return { ok: false, ...mapAuthErrorToSpanish(error) };
    }

    const user = normalizeUser(data?.session?.user ?? data?.user);
    if (data?.session && user) {
      this.setState({
        status: 'authenticated',
        user,
        accessToken: data.session.access_token ?? null,
      });
      void this.ensurePlayerRow(user, 'email');
      return {
        ok: true,
        needsEmailVerification: false,
        message: `¡Bienvenido a Kimawen, ${user.name}!`,
      };
    }

    return {
      ok: true,
      needsEmailVerification: true,
      message:
        'Te enviamos un enlace de confirmación a tu correo electrónico. Abrilo para activar tu cuenta e iniciar sesión.',
    };
  }

  public async signInWithEmail(params: {
    email: string;
    password: string;
  }): Promise<AuthActionResult> {
    const client = this.ensureClient();
    if (!client) {
      return {
        ok: false,
        code: 'AUTH_UNAVAILABLE',
        message: 'La autenticación en la nube no está configurada en este entorno local.',
      };
    }

    const email = params.email.trim().toLowerCase();
    const { data, error } = await client.auth.signIn.email({
      email,
      password: params.password,
    });

    if (error) {
      return { ok: false, ...mapAuthErrorToSpanish(error) };
    }

    const session = data?.session ?? (await client.auth.getSession()).data?.session ?? null;
    const user = normalizeUser(session?.user);
    if (user) {
      this.setState({
        status: 'authenticated',
        user,
        accessToken: session?.access_token ?? null,
      });
      void this.ensurePlayerRow(user, 'email');
      return {
        ok: true,
        message: `Sesión iniciada como ${user.name}.`,
      };
    }

    return {
      ok: false,
      code: 'SESSION_NOT_FOUND',
      message: 'No pudimos iniciar tu sesión. Intentá nuevamente.',
    };
  }

  public async signInWithGoogle(): Promise<AuthActionResult<{ redirectUrl: string }>> {
    const client = this.ensureClient();
    if (!client) {
      return {
        ok: false,
        code: 'AUTH_UNAVAILABLE',
        message: 'El acceso con Google requiere conexión con el backend de AWS Amplify.',
      };
    }

    const callbackURL = buildSafeCallbackUrl(this.getOrigin(), '/');
    const { data, error } = await client.auth.signIn.social({
      provider: 'google',
      ...(callbackURL ? { callbackURL } : {}),
    });

    if (error) {
      return { ok: false, ...mapAuthErrorToSpanish(error) };
    }

    const redirectUrl = data?.url?.trim() ?? '';
    if (!redirectUrl) {
      return {
        ok: false,
        code: 'GOOGLE_REDIRECT_MISSING',
        message: 'No pudimos obtener la dirección de acceso de Google. Intentá nuevamente.',
      };
    }

    return {
      ok: true,
      data: { redirectUrl },
    };
  }

  public async resendVerificationEmail(email: string): Promise<AuthActionResult> {
    const client = this.ensureClient();
    if (!client) {
      return {
        ok: false,
        code: 'AUTH_UNAVAILABLE',
        message: 'La autenticación en la nube no está configurada en este entorno local.',
      };
    }

    const callbackURL = buildSafeCallbackUrl(this.getOrigin(), '/');
    const { error } = await client.auth.resendVerificationEmail({
      email: email.trim().toLowerCase(),
      ...(callbackURL ? { callbackURL } : {}),
    });

    if (error) {
      return { ok: false, ...mapAuthErrorToSpanish(error) };
    }

    return {
      ok: true,
      message: 'Si el correo está pendiente de verificación, enviamos un nuevo enlace (revisá también spam).',
    };
  }

  public async requestPasswordReset(email: string): Promise<AuthActionResult> {
    const client = this.ensureClient();
    if (!client) {
      return {
        ok: false,
        code: 'AUTH_UNAVAILABLE',
        message: 'La autenticación en la nube no está configurada en este entorno local.',
      };
    }

    const redirectTo = buildSafeCallbackUrl(this.getOrigin(), '/?auth_action=reset-password');
    const { error } = await client.auth.requestPasswordReset({
      email: email.trim().toLowerCase(),
      ...(redirectTo ? { redirectTo } : {}),
    });

    if (error) {
      return { ok: false, ...mapAuthErrorToSpanish(error) };
    }

    return {
      ok: true,
      message: 'Si el correo está registrado, te enviamos un enlace para restablecer tu contraseña.',
    };
  }

  public async resetPassword(params: {
    token: string;
    newPassword: string;
  }): Promise<AuthActionResult> {
    const client = this.ensureClient();
    if (!client) {
      return {
        ok: false,
        code: 'AUTH_UNAVAILABLE',
        message: 'La autenticación en la nube no está configurada en este entorno local.',
      };
    }

    const { error } = await client.auth.resetPassword({
      token: params.token.trim(),
      newPassword: params.newPassword,
    });

    if (error) {
      return { ok: false, ...mapAuthErrorToSpanish(error) };
    }

    return {
      ok: true,
      message: 'Contraseña actualizada correctamente. Ya podés iniciar sesión.',
    };
  }

  public async updateDisplayName(name: string): Promise<AuthActionResult> {
    const client = this.ensureClient();
    if (!client) {
      return {
        ok: false,
        code: 'AUTH_UNAVAILABLE',
        message: 'La autenticación en la nube no está configurada en este entorno local.',
      };
    }

    const cleanName = name.trim();
    if (cleanName.length < 2 || cleanName.length > 40) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        message: 'El nombre visible debe tener entre 2 y 40 caracteres.',
      };
    }

    const { data, error } = await client.auth.updateUser({ name: cleanName });
    if (error) {
      return { ok: false, ...mapAuthErrorToSpanish(error) };
    }

    const updatedUser =
      normalizeUser(data?.user) ??
      (this.state.user ? { ...this.state.user, name: cleanName } : null);
    if (updatedUser) {
      this.setState({
        ...this.state,
        status: 'authenticated',
        user: updatedUser,
      });
      void this.ensurePlayerRow(updatedUser);
    }

    return {
      ok: true,
      message: 'Nombre de cuenta actualizado.',
    };
  }

  public async signOut(): Promise<AuthActionResult> {
    const client = this.ensureClient();
    if (!client) {
      this.setState({ status: 'unavailable', user: null, accessToken: null });
      return { ok: true, message: 'Sesión cerrada.' };
    }

    const { error } = await client.auth.signOut();
    this.setState({ status: 'guest', user: null, accessToken: null });

    if (error) {
      return { ok: false, ...mapAuthErrorToSpanish(error) };
    }

    return {
      ok: true,
      message: 'Cerraste sesión. Seguís pudiendo jugar como invitado local.',
    };
  }

  public async deleteAccount(confirmation: string): Promise<AuthActionResult> {
    const cleanConfirmation = confirmation.trim().toUpperCase();
    if (cleanConfirmation !== 'ELIMINAR') {
      return {
        ok: false,
        code: 'CONFIRMATION_REQUIRED',
        message: 'Debés escribir ELIMINAR para confirmar el borrado definitivo de tu cuenta.',
      };
    }

    const client = this.ensureClient();
    if (!client) {
      return {
        ok: false,
        code: 'AUTH_UNAVAILABLE',
        message: 'La eliminación de cuentas requiere conexión con el backend de AWS Amplify.',
      };
    }

    let accessToken = this.state.accessToken;
    try {
      const { data } = await client.auth.getSession();
      if (data?.session?.access_token) {
        accessToken = data.session.access_token;
      }
    } catch {
      // Continuar con la cookie de sesión / token actual
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
      }

      const response = await this.fetchImpl('/api/me', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ confirmation: cleanConfirmation }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };

      if (!response.ok) {
        return {
          ok: false,
          code: `HTTP_${response.status}`,
          message:
            payload.error?.trim() ||
            payload.message?.trim() ||
            'No pudimos eliminar tu cuenta en este momento. Intentá nuevamente.',
        };
      }

      await client.auth.signOut().catch(() => {});
      this.setState({ status: 'guest', user: null, accessToken: null });
      return {
        ok: true,
        message:
          payload.message?.trim() ||
          'Tu cuenta de Kimawen y todos tus datos asociados fueron eliminados definitivamente.',
      };
    } catch {
      return {
        ok: false,
        code: 'NETWORK_ERROR',
        message: 'No pudimos conectar con el servidor para eliminar tu cuenta. Intentá nuevamente.',
      };
    }
  }
}

let sharedAuthService: KimawenAuthService | null = null;

export function getAuthService(): KimawenAuthService {
  if (!sharedAuthService) {
    sharedAuthService = new KimawenAuthService();
  }
  return sharedAuthService;
}
