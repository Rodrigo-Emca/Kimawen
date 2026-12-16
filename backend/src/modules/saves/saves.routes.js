import { readJsonBody, sendError, sendJson } from '../../http/responses.js';
import { requireAuth } from '../auth/auth.middleware.js';
import { MAX_SAVE_PAYLOAD_BYTES } from './saves.service.js';

export function registerSavesRoutes(router, savesService, config, { authVerifier } = {}) {
  router.get(
    '/api/saves',
    requireAuth(
      async (_req, res, { user, config: reqConfig }) => {
        const result = await savesService.getPlayerSave(user.id);
        sendJson(
          res,
          200,
          {
            ok: true,
            hasSave: result.hasSave,
            save: result.save,
          },
          reqConfig.corsOrigin
        );
      },
      { authVerifier }
    )
  );

  router.put(
    '/api/saves',
    requireAuth(
      async (req, res, { user, config: reqConfig }) => {
        try {
          const body = await readJsonBody(req, MAX_SAVE_PAYLOAD_BYTES + 16 * 1024);
          const result = await savesService.savePlayerState(user, body);
          sendJson(
            res,
            200,
            {
              ok: true,
              save: result.save,
            },
            reqConfig.corsOrigin
          );
        } catch (error) {
          const statusCode = typeof error?.statusCode === 'number' ? error.statusCode : 500;
          const extra = {};
          if (error?.code) extra.code = error.code;
          if (error?.serverSave !== undefined) extra.serverSave = error.serverSave;
          sendError(
            res,
            statusCode,
            error?.message ?? 'No se pudo guardar la partida.',
            reqConfig.corsOrigin,
            extra
          );
        }
      },
      { authVerifier }
    )
  );

  router.delete(
    '/api/saves',
    requireAuth(
      async (_req, res, { user, config: reqConfig }) => {
        const result = await savesService.deletePlayerSave(user.id);
        sendJson(
          res,
          200,
          {
            ok: true,
            deleted: Boolean(result?.deleted),
          },
          reqConfig.corsOrigin
        );
      },
      { authVerifier }
    )
  );
}
