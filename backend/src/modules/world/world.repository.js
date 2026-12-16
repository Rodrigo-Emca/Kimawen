import { qualifyTable } from '../../db/pool.js';

function toNum(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toStringArray(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item).trim()).filter(Boolean);
}

function mapConfigRow(row) {
  return {
    name: row.name,
    subtitle: row.subtitle ?? '',
    history: row.history ?? '',
    notes: row.notes ?? '',
    azgaarVersion: row.azgaar_version ?? '',
    seed: row.seed ?? '',
    imageWidth: toNum(row.image_width, 7668),
    imageHeight: toNum(row.image_height, 5460),
    graphWidth: toNum(row.graph_width, 1278),
    graphHeight: toNum(row.graph_height, 910),
    distanceScaleKmPerPx: toNum(row.distance_scale_km, 4),
    widthKm: toNum(row.width_km, 5112),
    heightKm: toNum(row.height_km, 3640),
    totalAreaKm2: toNum(row.total_area_km2, 18607680),
    landAreaKm2: toNum(row.land_area_km2, 3917984),
  };
}

function mapContinentRow(row) {
  return {
    id: row.id,
    name: row.name,
    originalName: row.original_name ?? row.name,
    x: toNum(row.x),
    y: toNum(row.y),
    area: toNum(row.area),
    areaKm2: toNum(row.area_km2),
    history: row.history ?? '',
    resources: toStringArray(row.resources),
    relevantData: row.relevant_data ?? '',
    notes: row.notes ?? '',
  };
}

function mapRegionRow(row) {
  return {
    id: row.id,
    continentId: row.continent_id ?? null,
    azgaarStateId: row.azgaar_state_id != null ? toNum(row.azgaar_state_id) : null,
    name: row.name,
    originalName: row.original_name ?? row.name,
    title: row.title ?? row.name,
    color: row.color ?? '#7ca37a',
    x: toNum(row.x),
    y: toNum(row.y),
    area: toNum(row.area),
    areaKm2: toNum(row.area_km2),
    capitalSettlementId: row.capital_settlement_id ?? null,
    status: row.status ?? 'planificada',
    releaseOrder: row.release_order != null ? toNum(row.release_order) : null,
    history: row.history ?? '',
    resources: toStringArray(row.resources),
    relevantData: row.relevant_data ?? '',
    notes: row.notes ?? '',
  };
}

function mapSettlementRow(row) {
  return {
    id: row.id,
    regionId: row.region_id,
    name: row.name,
    originalName: row.original_name ?? row.name,
    kind: row.kind,
    x: toNum(row.x),
    y: toNum(row.y),
    population: toNum(row.population),
    areaKm2: toNum(row.area_km2, 0.1),
    hasPort: Boolean(row.has_port),
    hasWalls: Boolean(row.has_walls),
    hasCitadel: Boolean(row.has_citadel),
    status: row.status ?? 'planificada',
    history: row.history ?? '',
    resources: toStringArray(row.resources),
    relevantData: row.relevant_data ?? '',
    notes: row.notes ?? '',
    planId: row.plan_id ?? null,
    linkedMapIds: toStringArray(row.linked_map_ids),
  };
}

function mapRouteRow(row) {
  return {
    id: row.id,
    azgaarRouteId: row.azgaar_route_id != null ? toNum(row.azgaar_route_id) : null,
    routeType: row.route_type,
    lengthKm: toNum(row.length_km),
    fromSettlementId: row.from_settlement_id ?? null,
    toSettlementId: row.to_settlement_id ?? null,
    connectedSettlementIds: toStringArray(row.connected_settlement_ids),
    points: Array.isArray(row.points) ? row.points : [],
    isEnabled: row.is_enabled !== false,
    costMultiplier: toNum(row.cost_multiplier, 1),
    notes: row.notes ?? '',
  };
}

function mapPlanRow(row) {
  return {
    id: row.id,
    name: row.name,
    sourceName: row.source_name ?? '',
    imageUrl: row.image_url,
    geoJsonUrl: row.geo_json_url ?? null,
    notes: row.notes ?? '',
    zones: Array.isArray(row.zones) ? row.zones : [],
  };
}

export class PostgresWorldRepository {
  constructor(pool, schema) {
    this.pool = pool;
    this.schema = schema;
  }

  async getFullAtlas() {
    const tConfig = qualifyTable(this.schema, 'world_config');
    const tContinents = qualifyTable(this.schema, 'world_continents');
    const tRegions = qualifyTable(this.schema, 'world_regions');
    const tSettlements = qualifyTable(this.schema, 'world_settlements');
    const tRoutes = qualifyTable(this.schema, 'world_routes');
    const tPlans = qualifyTable(this.schema, 'world_settlement_plans');

    const [cfgRes, contRes, regRes, setRes, routeRes, planRes] = await Promise.all([
      this.pool.query(`SELECT * FROM ${tConfig} WHERE id = 'main' LIMIT 1`),
      this.pool.query(`SELECT * FROM ${tContinents} ORDER BY area_km2 DESC, id ASC`),
      this.pool.query(`SELECT * FROM ${tRegions} ORDER BY COALESCE(release_order, 999) ASC, id ASC`),
      this.pool.query(`SELECT * FROM ${tSettlements} ORDER BY id ASC`),
      this.pool.query(`SELECT * FROM ${tRoutes} ORDER BY COALESCE(azgaar_route_id, 999999) ASC, id ASC`),
      this.pool.query(`SELECT * FROM ${tPlans} ORDER BY id ASC`),
    ]);

    if (cfgRes.rows.length === 0) return null;
    const cfgRow = cfgRes.rows[0];

    return {
      schemaVersion: 'kimawen-world-atlas-v1',
      updatedAt: cfgRow.updated_at ? new Date(cfgRow.updated_at).toISOString() : new Date().toISOString(),
      world: mapConfigRow(cfgRow),
      layers: Array.isArray(cfgRow.layers) ? cfgRow.layers : [],
      continents: contRes.rows.map(mapContinentRow),
      regions: regRes.rows.map(mapRegionRow),
      settlements: setRes.rows.map(mapSettlementRow),
      routes: routeRes.rows.map(mapRouteRow),
      settlementPlans: planRes.rows.map(mapPlanRow),
    };
  }

  async updateMeta(patch) {
    const tConfig = qualifyTable(this.schema, 'world_config');
    const res = await this.pool.query(
      `UPDATE ${tConfig}
       SET name = COALESCE($1, name),
           subtitle = COALESCE($2, subtitle),
           history = COALESCE($3, history),
           notes = COALESCE($4, notes),
           updated_at = NOW()
       WHERE id = 'main'
       RETURNING *`,
      [patch.name ?? null, patch.subtitle ?? null, patch.history ?? null, patch.notes ?? null]
    );
    return res.rows[0] ? mapConfigRow(res.rows[0]) : null;
  }

  async updateContinent(id, patch) {
    const tContinents = qualifyTable(this.schema, 'world_continents');
    const res = await this.pool.query(
      `UPDATE ${tContinents}
       SET name = COALESCE($2, name),
           x = COALESCE($3, x),
           y = COALESCE($4, y),
           history = COALESCE($5, history),
           resources = COALESCE($6::jsonb, resources),
           relevant_data = COALESCE($7, relevant_data),
           notes = COALESCE($8, notes),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        id,
        patch.name ?? null,
        patch.x ?? null,
        patch.y ?? null,
        patch.history ?? null,
        patch.resources ? JSON.stringify(patch.resources) : null,
        patch.relevantData ?? null,
        patch.notes ?? null,
      ]
    );
    return res.rows[0] ? mapContinentRow(res.rows[0]) : null;
  }

  async updateRegion(id, patch) {
    const tRegions = qualifyTable(this.schema, 'world_regions');
    const hasOrder = Object.prototype.hasOwnProperty.call(patch, 'releaseOrder');
    const res = await this.pool.query(
      `UPDATE ${tRegions}
       SET name = COALESCE($2, name),
           title = COALESCE($3, title),
           x = COALESCE($4, x),
           y = COALESCE($5, y),
           status = COALESCE($6, status),
           release_order = CASE WHEN $7::boolean THEN $8 ELSE release_order END,
           history = COALESCE($9, history),
           resources = COALESCE($10::jsonb, resources),
           relevant_data = COALESCE($11, relevant_data),
           notes = COALESCE($12, notes),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        id,
        patch.name ?? null,
        patch.title ?? null,
        patch.x ?? null,
        patch.y ?? null,
        patch.status ?? null,
        hasOrder,
        hasOrder ? (patch.releaseOrder ?? null) : null,
        patch.history ?? null,
        patch.resources ? JSON.stringify(patch.resources) : null,
        patch.relevantData ?? null,
        patch.notes ?? null,
      ]
    );
    return res.rows[0] ? mapRegionRow(res.rows[0]) : null;
  }

  async updateSettlement(id, patch) {
    const tSettlements = qualifyTable(this.schema, 'world_settlements');
    const hasPlan = Object.prototype.hasOwnProperty.call(patch, 'planId');
    const res = await this.pool.query(
      `UPDATE ${tSettlements}
       SET name = COALESCE($2, name),
           region_id = COALESCE($3, region_id),
           kind = COALESCE($4, kind),
           x = COALESCE($5, x),
           y = COALESCE($6, y),
           population = COALESCE($7, population),
           has_port = COALESCE($8, has_port),
           has_walls = COALESCE($9, has_walls),
           has_citadel = COALESCE($10, has_citadel),
           status = COALESCE($11, status),
           history = COALESCE($12, history),
           resources = COALESCE($13::jsonb, resources),
           relevant_data = COALESCE($14, relevant_data),
           notes = COALESCE($15, notes),
           plan_id = CASE WHEN $16::boolean THEN $17 ELSE plan_id END,
           linked_map_ids = COALESCE($18::jsonb, linked_map_ids),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [
        id,
        patch.name ?? null,
        patch.regionId ?? null,
        patch.kind ?? null,
        patch.x ?? null,
        patch.y ?? null,
        patch.population ?? null,
        patch.hasPort ?? null,
        patch.hasWalls ?? null,
        patch.hasCitadel ?? null,
        patch.status ?? null,
        patch.history ?? null,
        patch.resources ? JSON.stringify(patch.resources) : null,
        patch.relevantData ?? null,
        patch.notes ?? null,
        hasPlan,
        hasPlan ? (patch.planId ?? null) : null,
        patch.linkedMapIds ? JSON.stringify(patch.linkedMapIds) : null,
      ]
    );
    return res.rows[0] ? mapSettlementRow(res.rows[0]) : null;
  }

  async updateRoute(id, patch) {
    const tRoutes = qualifyTable(this.schema, 'world_routes');
    const res = await this.pool.query(
      `UPDATE ${tRoutes}
       SET is_enabled = COALESCE($2, is_enabled),
           cost_multiplier = COALESCE($3, cost_multiplier),
           notes = COALESCE($4, notes),
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id, patch.isEnabled ?? null, patch.costMultiplier ?? null, patch.notes ?? null]
    );
    return res.rows[0] ? mapRouteRow(res.rows[0]) : null;
  }

  async saveFullAtlas(atlas) {
    const tConfig = qualifyTable(this.schema, 'world_config');
    const tContinents = qualifyTable(this.schema, 'world_continents');
    const tRegions = qualifyTable(this.schema, 'world_regions');
    const tPlans = qualifyTable(this.schema, 'world_settlement_plans');
    const tSettlements = qualifyTable(this.schema, 'world_settlements');
    const tRoutes = qualifyTable(this.schema, 'world_routes');

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const w = atlas.world;
      await client.query(
        `UPDATE ${tConfig}
         SET name = $1, subtitle = $2, history = $3, notes = $4, updated_at = NOW()
         WHERE id = 'main'`,
        [w.name, w.subtitle ?? '', w.history ?? '', w.notes ?? '']
      );

      for (const c of atlas.continents ?? []) {
        await client.query(
          `INSERT INTO ${tContinents} (id, name, original_name, x, y, area, area_km2, history, resources, relevant_data, notes, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, NOW())
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name, x = EXCLUDED.x, y = EXCLUDED.y,
             history = EXCLUDED.history, resources = EXCLUDED.resources,
             relevant_data = EXCLUDED.relevant_data, notes = EXCLUDED.notes, updated_at = NOW()`,
          [
            c.id,
            c.name,
            c.originalName ?? c.name,
            c.x,
            c.y,
            c.area ?? 0,
            c.areaKm2 ?? 0,
            c.history ?? '',
            JSON.stringify(c.resources ?? []),
            c.relevantData ?? '',
            c.notes ?? '',
          ]
        );
      }

      for (const r of atlas.regions ?? []) {
        await client.query(
          `UPDATE ${tRegions}
           SET name = $2, title = $3, x = $4, y = $5, status = $6, release_order = $7,
               history = $8, resources = $9::jsonb, relevant_data = $10, notes = $11, updated_at = NOW()
           WHERE id = $1`,
          [
            r.id,
            r.name,
            r.title ?? r.name,
            r.x,
            r.y,
            r.status,
            r.releaseOrder ?? null,
            r.history ?? '',
            JSON.stringify(r.resources ?? []),
            r.relevantData ?? '',
            r.notes ?? '',
          ]
        );
      }

      for (const p of atlas.settlementPlans ?? []) {
        await client.query(
          `INSERT INTO ${tPlans} (id, name, source_name, image_url, geo_json_url, notes, zones, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, NOW())
           ON CONFLICT (id) DO UPDATE SET
             name = EXCLUDED.name, notes = EXCLUDED.notes, zones = EXCLUDED.zones, updated_at = NOW()`,
          [p.id, p.name, p.sourceName ?? '', p.imageUrl, p.geoJsonUrl ?? null, p.notes ?? '', JSON.stringify(p.zones ?? [])]
        );
      }

      const settlements = atlas.settlements ?? [];
      for (let offset = 0; offset < settlements.length; offset += 100) {
        const chunk = settlements.slice(offset, offset + 100);
        const values = [];
        const params = [];
        let idx = 1;
        for (const s of chunk) {
          values.push(
            `($${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}::jsonb, $${idx++}, $${idx++}, $${idx++}, $${idx++}::jsonb, NOW())`
          );
          params.push(
            s.id,
            s.regionId,
            s.name,
            s.originalName ?? s.name,
            s.kind,
            s.x,
            s.y,
            s.population ?? 0,
            s.areaKm2 ?? 0.1,
            Boolean(s.hasPort),
            Boolean(s.hasWalls),
            Boolean(s.hasCitadel),
            s.status ?? 'planificada',
            s.history ?? '',
            JSON.stringify(s.resources ?? []),
            s.relevantData ?? '',
            s.notes ?? '',
            s.planId ?? null,
            JSON.stringify(s.linkedMapIds ?? [])
          );
        }
        await client.query(
          `INSERT INTO ${tSettlements} (
            id, region_id, name, original_name, kind, x, y, population, area_km2,
            has_port, has_walls, has_citadel, status, history, resources,
            relevant_data, notes, plan_id, linked_map_ids, updated_at
          ) VALUES ${values.join(', ')}
          ON CONFLICT (id) DO UPDATE SET
            region_id = EXCLUDED.region_id, name = EXCLUDED.name, kind = EXCLUDED.kind,
            x = EXCLUDED.x, y = EXCLUDED.y, population = EXCLUDED.population,
            has_port = EXCLUDED.has_port, has_walls = EXCLUDED.has_walls, has_citadel = EXCLUDED.has_citadel,
            status = EXCLUDED.status, history = EXCLUDED.history, resources = EXCLUDED.resources,
            relevant_data = EXCLUDED.relevant_data, notes = EXCLUDED.notes,
            plan_id = EXCLUDED.plan_id, linked_map_ids = EXCLUDED.linked_map_ids, updated_at = NOW()`,
          params
        );
      }

      if (Array.isArray(atlas.routes)) {
        for (const rt of atlas.routes) {
          if (rt.notes || rt.isEnabled === false || (rt.costMultiplier && rt.costMultiplier !== 1)) {
            await client.query(
              `UPDATE ${tRoutes}
               SET is_enabled = $2, cost_multiplier = $3, notes = $4, updated_at = NOW()
               WHERE id = $1`,
              [rt.id, rt.isEnabled !== false, rt.costMultiplier ?? 1, rt.notes ?? '']
            );
          }
        }
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    return this.getFullAtlas();
  }

  async getPlayerDiscovery(playerId) {
    const tDisc = qualifyTable(this.schema, 'player_world_discovery');
    const res = await this.pool.query(`SELECT * FROM ${tDisc} WHERE player_id = $1 LIMIT 1`, [playerId]);
    if (!res.rows[0]) return null;
    const row = res.rows[0];
    return {
      playerId: row.player_id,
      currentSettlementId: row.current_settlement_id ?? null,
      unlockedRegionIds: toStringArray(row.unlocked_region_ids),
      discoveredSettlementIds: toStringArray(row.discovered_settlement_ids),
      mentionedSettlementIds: toStringArray(row.mentioned_settlement_ids),
      customMarkers: Array.isArray(row.custom_markers) ? row.custom_markers : [],
    };
  }

  async savePlayerDiscovery(playerId, state) {
    const tDisc = qualifyTable(this.schema, 'player_world_discovery');
    const res = await this.pool.query(
      `INSERT INTO ${tDisc} (
        player_id, current_settlement_id, unlocked_region_ids, discovered_settlement_ids, mentioned_settlement_ids, custom_markers, updated_at
      ) VALUES ($1, $2, $3::jsonb, $4::jsonb, $5::jsonb, $6::jsonb, NOW())
      ON CONFLICT (player_id) DO UPDATE SET
        current_settlement_id = EXCLUDED.current_settlement_id,
        unlocked_region_ids = EXCLUDED.unlocked_region_ids,
        discovered_settlement_ids = EXCLUDED.discovered_settlement_ids,
        mentioned_settlement_ids = EXCLUDED.mentioned_settlement_ids,
        custom_markers = EXCLUDED.custom_markers,
        updated_at = NOW()
      RETURNING *`,
      [
        playerId,
        state.currentSettlementId ?? null,
        JSON.stringify(state.unlockedRegionIds ?? []),
        JSON.stringify(state.discoveredSettlementIds ?? []),
        JSON.stringify(state.mentionedSettlementIds ?? []),
        JSON.stringify(state.customMarkers ?? []),
      ]
    );
    const row = res.rows[0];
    return {
      playerId: row.player_id,
      currentSettlementId: row.current_settlement_id ?? null,
      unlockedRegionIds: toStringArray(row.unlocked_region_ids),
      discoveredSettlementIds: toStringArray(row.discovered_settlement_ids),
      mentionedSettlementIds: toStringArray(row.mentioned_settlement_ids),
      customMarkers: Array.isArray(row.custom_markers) ? row.custom_markers : [],
    };
  }
}

export class MemoryWorldRepository {
  constructor(initialAtlas = null) {
    this.atlas = initialAtlas ? structuredClone(initialAtlas) : null;
    this.discovery = new Map();
  }

  async getFullAtlas() {
    return this.atlas ? structuredClone(this.atlas) : null;
  }

  async updateMeta(patch) {
    if (!this.atlas) return null;
    this.atlas.world = { ...this.atlas.world, ...patch };
    this.atlas.updatedAt = new Date().toISOString();
    return structuredClone(this.atlas.world);
  }

  async updateContinent(id, patch) {
    if (!this.atlas) return null;
    const target = this.atlas.continents.find((c) => c.id === id);
    if (!target) return null;
    Object.assign(target, patch);
    this.atlas.updatedAt = new Date().toISOString();
    return structuredClone(target);
  }

  async updateRegion(id, patch) {
    if (!this.atlas) return null;
    const target = this.atlas.regions.find((r) => r.id === id);
    if (!target) return null;
    Object.assign(target, patch);
    this.atlas.updatedAt = new Date().toISOString();
    return structuredClone(target);
  }

  async updateSettlement(id, patch) {
    if (!this.atlas) return null;
    const target = this.atlas.settlements.find((s) => s.id === id);
    if (!target) return null;
    Object.assign(target, patch);
    this.atlas.updatedAt = new Date().toISOString();
    return structuredClone(target);
  }

  async updateRoute(id, patch) {
    if (!this.atlas) return null;
    const target = (this.atlas.routes ?? []).find((rt) => rt.id === id);
    if (!target) return null;
    Object.assign(target, patch);
    this.atlas.updatedAt = new Date().toISOString();
    return structuredClone(target);
  }

  async saveFullAtlas(atlas) {
    this.atlas = structuredClone(atlas);
    this.atlas.updatedAt = new Date().toISOString();
    return structuredClone(this.atlas);
  }

  async getPlayerDiscovery(playerId) {
    return this.discovery.has(playerId) ? structuredClone(this.discovery.get(playerId)) : null;
  }

  async savePlayerDiscovery(playerId, state) {
    const saved = {
      playerId,
      currentSettlementId: state.currentSettlementId ?? null,
      unlockedRegionIds: [...(state.unlockedRegionIds ?? [])],
      discoveredSettlementIds: [...(state.discoveredSettlementIds ?? [])],
      mentionedSettlementIds: [...(state.mentionedSettlementIds ?? [])],
      customMarkers: structuredClone(state.customMarkers ?? []),
    };
    this.discovery.set(playerId, saved);
    return structuredClone(saved);
  }
}
