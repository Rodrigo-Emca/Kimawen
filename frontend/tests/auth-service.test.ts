import { describe, expect, it, vi } from 'vitest';
import { LEGAL_DOCUMENTS } from '../src/config/legal-documents';
import {
  KimawenAuthService,
  buildSafeCallbackUrl,
  extractPasswordResetTokenFromSearch,
  mapAuthErrorToSpanish,
  shouldOpenAccountModalFromSearch,
  type AuthClientLike,
} from '../src/core/services/auth-service';

function createMockAuthClient(overrides: Partial<AuthClientLike['auth']> = {}): AuthClientLike {
  return {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: null }, error: null })),
      signUp: {
        email: vi.fn(async () => ({ data: { user: null, session: null }, error: null })),
      },
      signIn: {
        email: vi.fn(async () => ({ data: { session: null }, error: null })),
        social: vi.fn(async () => ({
          data: { provider: 'google', url: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' },
          error: null,
        })),
      },
      signOut: vi.fn(async () => ({ error: null })),
      resendVerificationEmail: vi.fn(async () => ({ data: { status: true }, error: null })),
      requestPasswordReset: vi.fn(async () => ({ data: { status: true }, error: null })),
      resetPassword: vi.fn(async () => ({ data: { status: true }, error: null })),
      updateUser: vi.fn(async ({ name }) => ({
        data: { user: { id: 'usr-1', email: 'rodrigo@kimawen.test', name: name ?? 'Rodrigo', emailVerified: true } },
        error: null,
      })),
      ...overrides,
    },
    from: vi.fn(() => ({
      upsert: vi.fn(async () => ({ error: null })),
    })),
  };
}

describe('KimawenAuthService y utilidades de autenticación', () => {
  it('mapea códigos de error de Amplify Auth a mensajes claros en español', () => {
    expect(mapAuthErrorToSpanish({ code: 'INVALID_EMAIL_OR_PASSWORD' }).message).toContain(
      'incorrectos'
    );
    expect(mapAuthErrorToSpanish({ code: 'EMAIL_NOT_VERIFIED' }).message).toContain('verificado');
    expect(mapAuthErrorToSpanish({ code: 'over_request_rate_limit' }).message).toContain(
      'Esperá un minuto'
    );
    expect(mapAuthErrorToSpanish({ status: 0, message: 'Failed to fetch' }).code).toBe(
      'NETWORK_ERROR'
    );
  });

  it('extrae el token de restablecimiento de contraseña y descarta callbacks OAuth', () => {
    expect(extractPasswordResetTokenFromSearch('?auth_action=reset-password&token=abc123')).toBe(
      'abc123'
    );
    expect(extractPasswordResetTokenFromSearch('?token=solo-reset')).toBe('solo-reset');
    expect(extractPasswordResetTokenFromSearch('?code=oauth-code&state=xyz&token=ignored')).toBeNull();
    expect(extractPasswordResetTokenFromSearch('')).toBeNull();
  });

  it('detecta el parámetro ?auth_action=open-account y valida los documentos legales in-app (B-007)', () => {
    expect(shouldOpenAccountModalFromSearch('?auth_action=open-account')).toBe(true);
    expect(shouldOpenAccountModalFromSearch('?auth_action=reset-password&token=abc')).toBe(false);
    expect(shouldOpenAccountModalFromSearch('')).toBe(false);

    expect(LEGAL_DOCUMENTS.terminos.sections.length).toBeGreaterThanOrEqual(5);
    expect(LEGAL_DOCUMENTS.privacidad.sections.length).toBeGreaterThanOrEqual(5);
    expect(LEGAL_DOCUMENTS.terminos.otherDocId).toBe('privacidad');
    expect(LEGAL_DOCUMENTS.privacidad.otherDocId).toBe('terminos');
  });

  it('construye URLs de callback seguras solo para orígenes HTTP/HTTPS', () => {
    expect(buildSafeCallbackUrl('https://kimawen.amplify.app/', '/')).toBe(
      'https://kimawen.amplify.app/'
    );
    expect(buildSafeCallbackUrl('https://kimawen.amplify.app', '/?auth_action=reset-password')).toBe(
      'https://kimawen.amplify.app/?auth_action=reset-password'
    );
    expect(buildSafeCallbackUrl('file://')).toBeUndefined();
  });

  it('funciona en modo invitado offline (unavailable) cuando no hay variables de backend', async () => {
    const service = new KimawenAuthService({
      backendUrl: '',
      publishableKey: '',
    });

    expect(service.isConfigured()).toBe(false);
    const state = await service.initialize();
    expect(state.status).toBe('unavailable');
    expect(state.user).toBeNull();

    const signInResult = await service.signInWithEmail({
      email: 'a@b.com',
      password: 'Password123!',
    });
    expect(signInResult.ok).toBe(false);
    if (!signInResult.ok) {
      expect(signInResult.code).toBe('AUTH_UNAVAILABLE');
    }
  });

  it('maneja registro con verificación de email obligatoria sin iniciar sesión hasta confirmar', async () => {
    const mockClient = createMockAuthClient();
    const service = new KimawenAuthService({
      backendUrl: 'https://kimawen.backend.amplify.app',
      publishableKey: 'hpk_test',
      clientFactory: () => mockClient,
      getOrigin: () => 'https://kimawen.amplify.app',
    });

    const result = await service.signUpWithEmail({
      name: 'Viajero',
      email: 'Viajero@Example.com',
      password: 'Password123!',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.needsEmailVerification).toBe(true);
    }
    expect(mockClient.auth.signUp.email).toHaveBeenCalledWith({
      email: 'viajero@example.com',
      password: 'Password123!',
      name: 'Viajero',
      callbackURL: 'https://kimawen.amplify.app/',
    });
  });

  it('inicia sesión con email, actualiza el estado autenticado y cierra sesión volviendo a invitado', async () => {
    const mockClient = createMockAuthClient({
      signIn: {
        email: vi.fn(async () => ({
          data: {
            session: {
              access_token: 'jwt-123',
              user: {
                id: 'usr-42',
                email: 'kimawen.studio@gmail.com',
                name: 'Rodrigo',
                emailVerified: true,
              },
            },
          },
          error: null,
        })),
        social: vi.fn(async () => ({
          data: { provider: 'google', url: 'https://accounts.google.com/o/oauth2/v2/auth?ok=1' },
          error: null,
        })),
      },
    });

    const service = new KimawenAuthService({
      backendUrl: 'https://kimawen.backend.amplify.app',
      publishableKey: 'hpk_test',
      clientFactory: () => mockClient,
      getOrigin: () => 'https://kimawen.amplify.app',
    });

    const login = await service.signInWithEmail({
      email: 'kimawen.studio@gmail.com',
      password: 'Password123!',
    });
    expect(login.ok).toBe(true);
    expect(service.getState()).toMatchObject({
      status: 'authenticated',
      accessToken: 'jwt-123',
      user: {
        id: 'usr-42',
        email: 'kimawen.studio@gmail.com',
        name: 'Rodrigo',
        emailVerified: true,
      },
    });

    const logout = await service.signOut();
    expect(logout.ok).toBe(true);
    expect(service.getState().status).toBe('guest');
    expect(service.getState().user).toBeNull();
  });

  it('solicita URL de redirección OAuth para Google con el callback del origen actual', async () => {
    const mockClient = createMockAuthClient();
    const service = new KimawenAuthService({
      backendUrl: 'https://kimawen.backend.amplify.app',
      publishableKey: 'hpk_test',
      clientFactory: () => mockClient,
      getOrigin: () => 'https://kimawen.amplify.app',
    });

    const google = await service.signInWithGoogle();
    expect(google.ok).toBe(true);
    if (google.ok) {
      expect(google.data?.redirectUrl).toContain('accounts.google.com');
    }
    expect(mockClient.auth.signIn.social).toHaveBeenCalledWith({
      provider: 'google',
      callbackURL: 'https://kimawen.amplify.app/',
    });
  });

  it('envía recuperación y restablecimiento de contraseña correctamente', async () => {
    const mockClient = createMockAuthClient();
    const service = new KimawenAuthService({
      backendUrl: 'https://kimawen.backend.amplify.app',
      publishableKey: 'hpk_test',
      clientFactory: () => mockClient,
      getOrigin: () => 'https://kimawen.amplify.app',
    });

    const req = await service.requestPasswordReset('Test@Example.com');
    expect(req.ok).toBe(true);
    expect(mockClient.auth.requestPasswordReset).toHaveBeenCalledWith({
      email: 'test@example.com',
      redirectTo: 'https://kimawen.amplify.app/?auth_action=reset-password',
    });

    const reset = await service.resetPassword({ token: 'tok-99', newPassword: 'NewPassword123!' });
    expect(reset.ok).toBe(true);
    expect(mockClient.auth.resetPassword).toHaveBeenCalledWith({
      token: 'tok-99',
      newPassword: 'NewPassword123!',
    });
  });

  it('exige escribir ELIMINAR y borra la cuenta vía DELETE /api/me volviendo a modo invitado', async () => {
    const mockClient = createMockAuthClient({
      getSession: vi.fn(async () => ({
        data: {
          session: {
            access_token: 'jwt-del',
            user: {
              id: 'usr-9',
              email: 'test@kimawen.app',
              name: 'Viajero',
              emailVerified: true,
            },
          },
        },
        error: null,
      })),
    });

    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          ok: true,
          deleted: true,
          message: 'Cuenta eliminada definitivamente.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const service = new KimawenAuthService({
      backendUrl: 'https://kimawen.backend.amplify.app',
      publishableKey: 'hpk_test',
      clientFactory: () => mockClient,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    await service.initialize();
    expect(service.getState().status).toBe('authenticated');

    const bad = await service.deleteAccount('otra-cosa');
    expect(bad.ok).toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();

    const deleted = await service.deleteAccount(' eliminar ');
    expect(deleted.ok).toBe(true);
    expect(mockFetch).toHaveBeenCalledWith(
      '/api/me',
      expect.objectContaining({
        method: 'DELETE',
        credentials: 'same-origin',
      })
    );
    expect(mockClient.auth.signOut).toHaveBeenCalled();
    expect(service.getState().status).toBe('guest');
    expect(service.getState().user).toBeNull();
  });
});
