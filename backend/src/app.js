import { createServer } from 'node:http';
import { loadConfig } from './config/index.js';
import { getSharedDbPool } from './db/pool.js';
import { sendPreflight } from './http/cors.js';
import { sendError } from './http/responses.js';
import { Router } from './http/router.js';
import { registerAuthRoutes } from './modules/auth/auth.routes.js';
import { registerCharactersRoutes } from './modules/characters/characters.routes.js';
import { registerHealthRoutes } from './modules/health/health.routes.js';
import { MemorySavesRepository, PostgresSavesRepository } from './modules/saves/saves.repository.js';
import { registerSavesRoutes } from './modules/saves/saves.routes.js';
import { SavesService } from './modules/saves/saves.service.js';
import { MemoryWorldRepository, PostgresWorldRepository } from './modules/world/world.repository.js';
import { registerWorldRoutes } from './modules/world/world.routes.js';
import { WorldService } from './modules/world/world.service.js';

function createDefaultWorldRepository(config) {
  const pool = getSharedDbPool(config);
  if (pool) {
    return new PostgresWorldRepository(pool, config.database.schema);
  }
  return new MemoryWorldRepository(null);
}

function createDefaultSavesRepository(config) {
  const pool = getSharedDbPool(config);
  if (pool) {
    return new PostgresSavesRepository(pool, config.database.schema);
  }
  return new MemorySavesRepository();
}

export function buildRouter(
  config,
  { worldRepository, savesRepository, authVerifier, accountDeleter } = {}
) {
  const router = new Router();
  const dbPool = getSharedDbPool(config);
  registerHealthRoutes(router, config);
  registerAuthRoutes(router, config, { authVerifier, accountDeleter, dbPool });

  const savesRepo = savesRepository ?? createDefaultSavesRepository(config);
  const savesService = new SavesService(savesRepo);
  registerSavesRoutes(router, savesService, config, { authVerifier });
  registerCharactersRoutes(router, savesService, config, { authVerifier });

  const repo = worldRepository ?? createDefaultWorldRepository(config);
  const worldService = new WorldService(repo);
  registerWorldRoutes(router, worldService, config);

  return router;
}

export function createRequestHandler({
  config = loadConfig(),
  worldRepository,
  savesRepository,
  authVerifier,
  accountDeleter,
  router = buildRouter(config, { worldRepository, savesRepository, authVerifier, accountDeleter }),
} = {}) {
  return async (req, res) => {
    const method = req.method ?? 'GET';
    const url = new URL(req.url ?? '/', `http://${req.headers?.host ?? 'localhost'}`);

    if (method === 'OPTIONS') {
      sendPreflight(res, config.corsOrigin);
      return;
    }

    const match = router.match(method, url.pathname);
    if (!match) {
      sendError(res, 404, 'Ruta no encontrada.', config.corsOrigin, { path: url.pathname });
      return;
    }

    try {
      await match.handler(req, res, { url, config, params: match.params ?? {} });
    } catch (error) {
      const statusCode = typeof error?.statusCode === 'number' ? error.statusCode : 500;
      sendError(res, statusCode, error?.message ?? 'Error interno del servidor.', config.corsOrigin);
    }
  };
}

export function createAppServer({
  config = loadConfig(),
  worldRepository,
  savesRepository,
  authVerifier,
  accountDeleter,
  router = buildRouter(config, { worldRepository, savesRepository, authVerifier, accountDeleter }),
} = {}) {
  return createServer(createRequestHandler({ config, router }));
}
