import { readJsonBody, sendJson } from '../../http/responses.js';

const MAX_ATLAS_BODY_BYTES = 4 * 1024 * 1024;

export function registerWorldRoutes(router, worldService, config) {
  const cors = config.corsOrigin;

  router.get('/api/world', async (_req, res, { url }) => {
    const scope = url.searchParams.get('scope') === 'playable' ? 'playable' : 'dev';
    const atlas = await worldService.getAtlas({ scope });
    sendJson(res, 200, { ok: true, scope, atlas }, cors);
  });

  router.put('/api/world', async (req, res) => {
    const body = await readJsonBody(req, MAX_ATLAS_BODY_BYTES);
    const atlas = await worldService.replaceAtlas(body);
    sendJson(res, 200, { ok: true, atlas }, cors);
  });

  router.get('/api/world/routes', async (_req, res, { url }) => {
    const type = url.searchParams.get('type') ?? '';
    const settlementId = url.searchParams.get('settlementId') ?? '';
    const data = await worldService.listRoutes({ type, settlementId });
    sendJson(res, 200, { ok: true, ...data }, cors);
  });

  router.get('/api/world/travel/quote', async (_req, res, { url }) => {
    const from = url.searchParams.get('from') ?? '';
    const to = url.searchParams.get('to') ?? '';
    const allowSea = url.searchParams.get('allowSea') !== 'false';
    const quote = await worldService.quoteTravel({ from, to, allowSea });
    sendJson(res, 200, { ok: true, quote }, cors);
  });

  router.patch('/api/world/meta', async (req, res) => {
    const body = await readJsonBody(req);
    const world = await worldService.patchMeta(body);
    sendJson(res, 200, { ok: true, world }, cors);
  });

  router.patch('/api/world/continents/:id', async (req, res, { params }) => {
    const body = await readJsonBody(req);
    const continent = await worldService.patchContinent(params.id, body);
    sendJson(res, 200, { ok: true, continent }, cors);
  });

  router.patch('/api/world/regions/:id', async (req, res, { params }) => {
    const body = await readJsonBody(req);
    const region = await worldService.patchRegion(params.id, body);
    sendJson(res, 200, { ok: true, region }, cors);
  });

  router.patch('/api/world/settlements/:id', async (req, res, { params }) => {
    const body = await readJsonBody(req);
    const settlement = await worldService.patchSettlement(params.id, body);
    sendJson(res, 200, { ok: true, settlement }, cors);
  });

  router.patch('/api/world/routes/:id', async (req, res, { params }) => {
    const body = await readJsonBody(req);
    const route = await worldService.patchRoute(params.id, body);
    sendJson(res, 200, { ok: true, route }, cors);
  });

  router.get('/api/world/discovery/:playerId', async (_req, res, { params }) => {
    const discovery = await worldService.getPlayerDiscovery(params.playerId);
    sendJson(res, 200, { ok: true, discovery }, cors);
  });

  router.put('/api/world/discovery/:playerId', async (req, res, { params }) => {
    const body = await readJsonBody(req);
    const discovery = await worldService.savePlayerDiscovery(params.playerId, body);
    sendJson(res, 200, { ok: true, discovery }, cors);
  });
}
