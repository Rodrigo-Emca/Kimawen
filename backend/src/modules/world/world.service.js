import { computeTravelQuote } from './world.travel.js';

const VALID_STATUSES = new Set(['planificada', 'en_desarrollo', 'disponible']);
const VALID_KINDS = new Set(['capital', 'ciudad', 'pueblo', 'aldea']);
const VALID_ROUTE_TYPES = new Set(['road_primary', 'road_secondary', 'sea_route']);
const VALID_MARKER_CATEGORIES = new Set([
  'important',
  'creature',
  'resource',
  'treasure',
  'dungeon',
  'note',
]);
const MAX_CUSTOM_MARKERS = 25;
const MAX_MARKER_TITLE_LENGTH = 25;

function sanitizeCustomMarkers(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const result = [];
  for (const item of value) {
    if (result.length >= MAX_CUSTOM_MARKERS) break;
    if (!item || typeof item !== 'object') continue;
    const x = Number(item.x);
    const y = Number(item.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const title = String(item.title ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_MARKER_TITLE_LENGTH);
    if (!title) continue;
    const rawId = String(item.id ?? '').trim();
    const id = rawId && !seen.has(rawId) ? rawId.slice(0, 64) : `mk-${result.length + 1}`;
    seen.add(id);
    const category = VALID_MARKER_CATEGORIES.has(item.category) ? item.category : 'important';
    result.push({
      id,
      x: Math.round(Math.max(0, Math.min(1, x)) * 100000) / 100000,
      y: Math.round(Math.max(0, Math.min(1, y)) * 100000) / 100000,
      category,
      title,
      createdAt: typeof item.createdAt === 'string' ? item.createdAt.slice(0, 40) : new Date().toISOString(),
    });
  }
  return result;
}

function httpError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode });
}

function cleanStringArray(value) {
  if (!Array.isArray(value)) return undefined;
  return value.map((item) => String(item).trim()).filter(Boolean);
}

export class WorldService {
  constructor(repository) {
    this.repository = repository;
  }

  async getAtlas({ scope = 'dev' } = {}) {
    const atlas = await this.repository.getFullAtlas();
    if (!atlas) {
      throw httpError(404, 'El Atlas del Mundo aún no fue inicializado en la base de datos.');
    }

    if (scope !== 'playable') {
      return atlas;
    }

    let playableRegions = atlas.regions.filter((r) => r.status === 'disponible');
    if (playableRegions.length === 0) {
      playableRegions = atlas.regions.filter((r) => r.status === 'en_desarrollo');
    }
    if (playableRegions.length === 0 && atlas.regions.length > 0) {
      playableRegions = [atlas.regions[0]];
    }

    const regionIds = new Set(playableRegions.map((r) => r.id));
    const settlements = atlas.settlements.filter((s) => regionIds.has(s.regionId));
    const settlementIds = new Set(settlements.map((s) => s.id));
    const routes = (atlas.routes ?? []).filter(
      (rt) =>
        rt.isEnabled !== false &&
        (settlementIds.has(rt.fromSettlementId) ||
          settlementIds.has(rt.toSettlementId) ||
          (rt.connectedSettlementIds ?? []).some((id) => settlementIds.has(id)))
    );

    return {
      ...atlas,
      regions: playableRegions,
      settlements,
      routes,
    };
  }

  async listRoutes({ type = '', settlementId = '' } = {}) {
    const atlas = await this.repository.getFullAtlas();
    if (!atlas) {
      throw httpError(404, 'El Atlas del Mundo aún no fue inicializado en la base de datos.');
    }

    let routes = atlas.routes ?? [];
    if (type) {
      if (!VALID_ROUTE_TYPES.has(type)) {
        throw httpError(400, `Tipo de ruta inválido: "${type}".`);
      }
      routes = routes.filter((rt) => rt.routeType === type);
    }
    if (settlementId) {
      routes = routes.filter(
        (rt) =>
          rt.fromSettlementId === settlementId ||
          rt.toSettlementId === settlementId ||
          (rt.connectedSettlementIds ?? []).includes(settlementId)
      );
    }

    const totalKm = Math.round(routes.reduce((acc, r) => acc + (Number(r.lengthKm) || 0), 0) * 10) / 10;
    return { count: routes.length, totalKm, routes };
  }

  async quoteTravel({ from, to, allowSea = true } = {}) {
    if (!from || !to) {
      throw httpError(400, 'Debes indicar los parámetros "from" y "to" con IDs de asentamientos.');
    }
    const atlas = await this.repository.getFullAtlas();
    if (!atlas) {
      throw httpError(404, 'El Atlas del Mundo aún no fue inicializado en la base de datos.');
    }

    const hasFrom = atlas.settlements.some((s) => s.id === from);
    const hasTo = atlas.settlements.some((s) => s.id === to);
    if (!hasFrom) throw httpError(404, `Asentamiento de origen no encontrado: "${from}".`);
    if (!hasTo) throw httpError(404, `Asentamiento de destino no encontrado: "${to}".`);

    return computeTravelQuote(atlas, from, to, { allowSea });
  }

  async patchMeta(body) {
    if (!body || typeof body !== 'object') {
      throw httpError(400, 'El cuerpo debe ser un objeto JSON.');
    }
    const patch = {};
    if (typeof body.name === 'string') {
      if (!body.name.trim()) throw httpError(400, 'El nombre del mundo no puede estar vacío.');
      patch.name = body.name.trim();
    }
    if (typeof body.subtitle === 'string') patch.subtitle = body.subtitle;
    if (typeof body.history === 'string') patch.history = body.history;
    if (typeof body.notes === 'string') patch.notes = body.notes;

    const updated = await this.repository.updateMeta(patch);
    if (!updated) throw httpError(404, 'Configuración del mundo no encontrada.');
    return updated;
  }

  async patchContinent(id, body) {
    if (!body || typeof body !== 'object') throw httpError(400, 'Cuerpo inválido.');
    const patch = {};
    if (typeof body.name === 'string') {
      if (!body.name.trim()) throw httpError(400, 'El nombre no puede estar vacío.');
      patch.name = body.name.trim();
    }
    if (typeof body.x === 'number' && Number.isFinite(body.x)) patch.x = body.x;
    if (typeof body.y === 'number' && Number.isFinite(body.y)) patch.y = body.y;
    if (typeof body.history === 'string') patch.history = body.history;
    if (Array.isArray(body.resources)) patch.resources = cleanStringArray(body.resources);
    if (typeof body.relevantData === 'string') patch.relevantData = body.relevantData;
    if (typeof body.notes === 'string') patch.notes = body.notes;

    const updated = await this.repository.updateContinent(id, patch);
    if (!updated) throw httpError(404, `Continente no encontrado: "${id}".`);
    return updated;
  }

  async patchRegion(id, body) {
    if (!body || typeof body !== 'object') throw httpError(400, 'Cuerpo inválido.');
    const patch = {};
    if (typeof body.name === 'string') {
      if (!body.name.trim()) throw httpError(400, 'El nombre de la región no puede estar vacío.');
      patch.name = body.name.trim();
    }
    if (typeof body.title === 'string') patch.title = body.title;
    if (typeof body.x === 'number' && Number.isFinite(body.x)) patch.x = body.x;
    if (typeof body.y === 'number' && Number.isFinite(body.y)) patch.y = body.y;
    if (typeof body.status === 'string') {
      if (!VALID_STATUSES.has(body.status)) throw httpError(400, `Estado inválido: "${body.status}".`);
      patch.status = body.status;
    }
    if (Object.prototype.hasOwnProperty.call(body, 'releaseOrder')) {
      patch.releaseOrder = body.releaseOrder == null ? null : Number(body.releaseOrder);
    }
    if (typeof body.history === 'string') patch.history = body.history;
    if (Array.isArray(body.resources)) patch.resources = cleanStringArray(body.resources);
    if (typeof body.relevantData === 'string') patch.relevantData = body.relevantData;
    if (typeof body.notes === 'string') patch.notes = body.notes;

    const updated = await this.repository.updateRegion(id, patch);
    if (!updated) throw httpError(404, `Región no encontrada: "${id}".`);
    return updated;
  }

  async patchSettlement(id, body) {
    if (!body || typeof body !== 'object') throw httpError(400, 'Cuerpo inválido.');
    const patch = {};
    if (typeof body.name === 'string') {
      if (!body.name.trim()) throw httpError(400, 'El nombre del asentamiento no puede estar vacío.');
      patch.name = body.name.trim();
    }
    if (typeof body.regionId === 'string' && body.regionId.trim()) patch.regionId = body.regionId.trim();
    if (typeof body.kind === 'string') {
      if (!VALID_KINDS.has(body.kind)) throw httpError(400, `Tipo inválido: "${body.kind}".`);
      patch.kind = body.kind;
    }
    if (typeof body.x === 'number' && Number.isFinite(body.x)) patch.x = body.x;
    if (typeof body.y === 'number' && Number.isFinite(body.y)) patch.y = body.y;
    if (typeof body.population === 'number' && Number.isFinite(body.population)) {
      patch.population = Math.max(0, Math.round(body.population));
    }
    if (typeof body.hasPort === 'boolean') patch.hasPort = body.hasPort;
    if (typeof body.hasWalls === 'boolean') patch.hasWalls = body.hasWalls;
    if (typeof body.hasCitadel === 'boolean') patch.hasCitadel = body.hasCitadel;
    if (typeof body.status === 'string') {
      if (!VALID_STATUSES.has(body.status)) throw httpError(400, `Estado inválido: "${body.status}".`);
      patch.status = body.status;
    }
    if (typeof body.history === 'string') patch.history = body.history;
    if (Array.isArray(body.resources)) patch.resources = cleanStringArray(body.resources);
    if (typeof body.relevantData === 'string') patch.relevantData = body.relevantData;
    if (typeof body.notes === 'string') patch.notes = body.notes;
    if (Object.prototype.hasOwnProperty.call(body, 'planId')) patch.planId = body.planId || null;
    if (Array.isArray(body.linkedMapIds)) patch.linkedMapIds = cleanStringArray(body.linkedMapIds);

    const updated = await this.repository.updateSettlement(id, patch);
    if (!updated) throw httpError(404, `Asentamiento no encontrado: "${id}".`);
    return updated;
  }

  async patchRoute(id, body) {
    if (!body || typeof body !== 'object') throw httpError(400, 'Cuerpo inválido.');
    const patch = {};
    if (typeof body.isEnabled === 'boolean') patch.isEnabled = body.isEnabled;
    if (typeof body.costMultiplier === 'number' && body.costMultiplier > 0) {
      patch.costMultiplier = Math.round(body.costMultiplier * 100) / 100;
    }
    if (typeof body.notes === 'string') patch.notes = body.notes;

    const updated = await this.repository.updateRoute(id, patch);
    if (!updated) throw httpError(404, `Ruta no encontrada: "${id}".`);
    return updated;
  }

  async replaceAtlas(atlas) {
    const validSchemas = new Set(['kimawen-world-atlas-v1', 'kymos-world-atlas-v1']);
    if (!atlas || typeof atlas !== 'object' || !validSchemas.has(atlas.schemaVersion)) {
      throw httpError(400, 'Documento de Atlas inválido (schemaVersion esperado: kimawen-world-atlas-v1).');
    }
    if (!atlas.world?.name?.trim()) {
      throw httpError(400, 'El mundo debe tener un nombre válido.');
    }
    return this.repository.saveFullAtlas(atlas);
  }

  async getPlayerDiscovery(playerId) {
    if (!playerId?.trim()) throw httpError(400, 'playerId es obligatorio.');
    const found = await this.repository.getPlayerDiscovery(playerId.trim());
    if (found) {
      return {
        ...found,
        customMarkers: sanitizeCustomMarkers(found.customMarkers),
      };
    }
    return {
      playerId: playerId.trim(),
      currentSettlementId: null,
      unlockedRegionIds: [],
      discoveredSettlementIds: [],
      mentionedSettlementIds: [],
      customMarkers: [],
    };
  }

  async savePlayerDiscovery(playerId, body) {
    if (!playerId?.trim()) throw httpError(400, 'playerId es obligatorio.');
    if (!body || typeof body !== 'object') throw httpError(400, 'Cuerpo inválido.');
    if (Array.isArray(body.customMarkers) && body.customMarkers.length > MAX_CUSTOM_MARKERS) {
      throw httpError(
        400,
        `El máximo permitido de marcadores personales es ${MAX_CUSTOM_MARKERS}.`
      );
    }
    return this.repository.savePlayerDiscovery(playerId.trim(), {
      currentSettlementId: body.currentSettlementId ?? null,
      unlockedRegionIds: cleanStringArray(body.unlockedRegionIds) ?? [],
      discoveredSettlementIds: cleanStringArray(body.discoveredSettlementIds) ?? [],
      mentionedSettlementIds: cleanStringArray(body.mentionedSettlementIds) ?? [],
      customMarkers: sanitizeCustomMarkers(body.customMarkers),
    });
  }
}
