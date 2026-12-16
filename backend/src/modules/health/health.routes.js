import { sendJson } from '../../http/responses.js';

export function registerHealthRoutes(router, config) {
  router.get('/', (_req, res) => {
    sendJson(
      res,
      200,
      {
        status: 'ok',
        service: config.serviceName,
        version: config.version,
        environment: config.nodeEnv,
        endpoints: [
          '/api/health',
          '/api/auth/status',
          '/api/me',
          '/api/saves',
          '/api/characters/check-name',
          '/api/world',
          '/api/world/routes',
          '/api/world/travel/quote',
          '/api/world/discovery/:playerId',
        ],
      },
      config.corsOrigin
    );
  });

  router.get('/api/health', (_req, res) => {
    sendJson(
      res,
      200,
      {
        status: 'ok',
        service: config.serviceName,
        version: config.version,
        schema: config.database.schema,
        timestamp: new Date().toISOString(),
      },
      config.corsOrigin
    );
  });
}
