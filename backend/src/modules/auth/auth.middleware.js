import { createServerAuth, serializeCookie } from '@aws-amplifygen3/auth-js/server';
import { sendError } from '../../http/responses.js';

export function extractBearerToken(req) {
  const header = req?.headers?.authorization ?? req?.headers?.Authorization;
  if (typeof header !== 'string') return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim() ?? '';
  return token.length > 0 ? token : null;
}

export function normalizeAuthUser(rawUser) {
  if (!rawUser || typeof rawUser.id !== 'string' || !rawUser.id.trim()) {
    return null;
  }
  const email = typeof rawUser.email === 'string' ? rawUser.email.trim() : '';
  const fallbackName = email ? email.split('@')[0] : 'Viajero';
  const name =
    typeof rawUser.name === 'string' && rawUser.name.trim() ? rawUser.name.trim() : fallbackName;

  return {
    id: rawUser.id.trim(),
    email,
    name,
    emailVerified: Boolean(rawUser.emailVerified),
  };
}

function appendSetCookies(res, cookies) {
  if (!res || !Array.isArray(cookies) || cookies.length === 0) return;
  const serialized = cookies.map((cookie) => serializeCookie(cookie));
  const existing = res.getHeader?.('Set-Cookie');
  if (!existing) {
    res.setHeader?.('Set-Cookie', serialized);
  } else if (Array.isArray(existing)) {
    res.setHeader?.('Set-Cookie', [...existing, ...serialized]);
  } else {
    res.setHeader?.('Set-Cookie', [String(existing), ...serialized]);
  }
}

function isSecureRequest(req) {
  const proto = String(req?.headers?.['x-forwarded-proto'] ?? '').toLowerCase();
  if (proto === 'https') return true;
  const host = String(req?.headers?.host ?? '').toLowerCase();
  return host.startsWith('localhost') || host.startsWith('127.0.0.1');
}

export function createAmplifyAuthVerifier(config, { fetchImpl } = {}) {
  const backendUrl = config?.amplifyAuth?.backendUrl?.replace(/\/+$/, '') ?? '';
  const publishableKey = config?.amplifyAuth?.publishableKey ?? '';

  if (!backendUrl || !publishableKey) {
    return null;
  }

  return async (req, res) => {
    const cookieHeader = typeof req?.headers?.cookie === 'string' ? req.headers.cookie : '';
    const bearerToken = extractBearerToken(req);

    if (!cookieHeader && !bearerToken) {
      return {
        authenticated: false,
        statusCode: 401,
        message: 'Se requiere iniciar sesión para acceder a este recurso.',
      };
    }

    if (cookieHeader) {
      try {
        const serverAuth = createServerAuth({
          baseUrl: `${backendUrl}/auth`,
          publishableKey,
          cookies: cookieHeader,
          secureCookies: isSecureRequest(req),
          ...(fetchImpl ? { fetch: fetchImpl } : {}),
          setCookies: (cookies) => appendSetCookies(res, cookies),
        });
        const { data, error } = await serverAuth.getUser();
        const user = normalizeAuthUser(data?.user);
        if (!error && user) {
          return { authenticated: true, user };
        }
      } catch {
        // Si falló la cookie, intentamos Bearer si vino en la cabecera
      }
    }

    if (bearerToken) {
      try {
        const fetcher = fetchImpl ?? globalThis.fetch;
        const response = await fetcher(`${backendUrl}/auth/get-session`, {
          method: 'GET',
          headers: {
            apikey: publishableKey,
            authorization: `Bearer ${bearerToken}`,
            origin: new URL(backendUrl).origin,
          },
        });
        if (response.ok) {
          const payload = await response.json().catch(() => null);
          const user = normalizeAuthUser(payload?.user ?? payload?.session?.user);
          if (user) {
            return { authenticated: true, user };
          }
        }
      } catch {
        // Continúa al rechazo 401
      }
    }

    return {
      authenticated: false,
      statusCode: 401,
      message: 'Tu sesión no es válida o expiró. Volvé a iniciar sesión.',
    };
  };
}

export function requireAuth(handler, { authVerifier } = {}) {
  return async (req, res, context) => {
    const verifier = authVerifier ?? createAmplifyAuthVerifier(context.config);
    if (!verifier) {
      sendError(
        res,
        503,
        'Servicio de autenticación no configurado en este entorno.',
        context.config.corsOrigin
      );
      return;
    }

    const result = await verifier(req, res, context);
    if (!result?.authenticated || !result.user) {
      sendError(
        res,
        result?.statusCode ?? 401,
        result?.message ?? 'No autorizado.',
        context.config.corsOrigin
      );
      return;
    }

    await handler(req, res, { ...context, user: result.user });
  };
}
