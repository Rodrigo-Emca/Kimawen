import { readJsonBody, sendError, sendJson } from '../../http/responses.js';
import { requireAuth } from './auth.middleware.js';
import {
  createAmplifyAccountDeleter,
  isValidDeleteConfirmation,
} from './auth.service.js';

export function registerAuthRoutes(
  router,
  config,
  { authVerifier, accountDeleter, dbPool } = {}
) {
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

  router.delete(
    '/api/me',
    requireAuth(
      async (req, res, { user, config: reqConfig }) => {
        const body = await readJsonBody(req);
        if (!isValidDeleteConfirmation(body?.confirmation)) {
          sendError(
            res,
            400,
            'Debés escribir ELIMINAR para confirmar la eliminación definitiva de tu cuenta.',
            reqConfig.corsOrigin
          );
          return;
        }

        const deleter =
          accountDeleter ?? createAmplifyAccountDeleter({ config: reqConfig, dbPool });
        if (!deleter) {
          sendError(
            res,
            503,
            'Servicio de eliminación de cuentas no configurado en este entorno.',
            reqConfig.corsOrigin
          );
          return;
        }

        const result = await deleter({ user, config: reqConfig });
        sendJson(
          res,
          200,
          {
            ok: true,
            deleted: Boolean(result?.deleted ?? true),
            userId: user.id,
            message:
              'Tu cuenta de Kimawen y todos tus datos asociados fueron eliminados definitivamente.',
          },
          reqConfig.corsOrigin
        );
      },
      { authVerifier }
    )
  );
}
