import { sendJson } from '../../http/responses.js';
import { requireAuth } from './auth.middleware.js';

export function registerAuthRoutes(router, config, { authVerifier } = {}) {
  router.get('/api/auth/status', (_req, res) => {
    sendJson(
      res,
      200,
      {
        ok: true,
        authConfigured: Boolean(authVerifier || config.amplifyAuth?.configured),
        providers: ['email', 'google'],
      },
      config.corsOrigin
    );
  });

  router.get(
    '/api/me',
    requireAuth(
      (_req, res, { user }) => {
        sendJson(
          res,
          200,
          {
            ok: true,
            authenticated: true,
            user,
          },
          config.corsOrigin
        );
      },
      { authVerifier }
    )
  );
}
