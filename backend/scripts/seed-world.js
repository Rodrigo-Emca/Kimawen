import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config/index.js';
import { assertSafeSchema, createDbPool, qualifyTable } from '../src/db/pool.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const backendRoot = resolve(__dirname, '..');
const migrationPath = resolve(backendRoot, 'sql', '001_world_atlas.sql');
const defaultAtlasPath = resolve(
  backendRoot,
  '..',
  'frontend',
  'public',
  'world',
  'world-atlas.json'
);

export async function runMigration(client, schema) {
  const safeSchema = assertSafeSchema(schema);
  const rawSql = readFileSync(migrationPath, 'utf8');
  const renderedSql = rawSql.replaceAll('{{SCHEMA}}', safeSchema);
  await client.query(renderedSql);
}

export async function seedWorldAtlas(client, schema, atlas) {
  const tConfig = qualifyTable(schema, 'world_config');
  const tContinents = qualifyTable(schema, 'world_continents');
  const tRegions = qualifyTable(schema, 'world_regions');
  const tPlans = qualifyTable(schema, 'world_settlement_plans');
  const tSettlements = qualifyTable(schema, 'world_settlements');
  const tRoutes = qualifyTable(schema, 'world_routes');

  const w = atlas.world;
  await client.query(
    `INSERT INTO ${tConfig} (
      id, name, subtitle, history, notes, azgaar_version, seed,
      image_width, image_height, graph_width, graph_height,
      distance_scale_km, width_km, height_km, total_area_km2, land_area_km2, layers, updated_at
    ) VALUES (
      'main', $1, $2, $3, $4, $5, $6,
      $7, $8, $9, $10,
      $11, $12, $13, $14, $15, $16::jsonb, NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      azgaar_version = EXCLUDED.azgaar_version,
      seed = EXCLUDED.seed,
      image_width = EXCLUDED.image_width,
      image_height = EXCLUDED.image_height,
      graph_width = EXCLUDED.graph_width,
      graph_height = EXCLUDED.graph_height,
      distance_scale_km = EXCLUDED.distance_scale_km,
      width_km = EXCLUDED.width_km,
      height_km = EXCLUDED.height_km,
      total_area_km2 = EXCLUDED.total_area_km2,
      land_area_km2 = EXCLUDED.land_area_km2,
      layers = EXCLUDED.layers`,
    [
      w.name,
      w.subtitle ?? '',
      w.history ?? '',
      w.notes ?? '',
      w.azgaarVersion ?? '',
      w.seed ?? '',
      w.imageWidth ?? 7668,
      w.imageHeight ?? 5460,
      w.graphWidth ?? 1278,
      w.graphHeight ?? 910,
      w.distanceScaleKmPerPx ?? 4,
      w.widthKm ?? 5112,
      w.heightKm ?? 3640,
      w.totalAreaKm2 ?? 18607680,
      w.landAreaKm2 ?? 3917984,
      JSON.stringify(atlas.layers ?? []),
    ]
  );

  for (const c of atlas.continents ?? []) {
    await client.query(
      `INSERT INTO ${tContinents} (
        id, name, original_name, x, y, area, area_km2, history, resources, relevant_data, notes, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, NOW())
      ON CONFLICT (id) DO UPDATE SET
        area = EXCLUDED.area,
        area_km2 = EXCLUDED.area_km2`,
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
      `INSERT INTO ${tRegions} (
        id, continent_id, azgaar_state_id, name, original_name, title, color,
        x, y, area, area_km2, capital_settlement_id, status, release_order,
        history, resources, relevant_data, notes, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9, $10, $11, $12, $13, $14,
        $15, $16::jsonb, $17, $18, NOW()
      )
      ON CONFLICT (id) DO UPDATE SET
        continent_id = EXCLUDED.continent_id,
        azgaar_state_id = EXCLUDED.azgaar_state_id,
        area = EXCLUDED.area,
        area_km2 = EXCLUDED.area_km2,
        capital_settlement_id = EXCLUDED.capital_settlement_id`,
      [
        r.id,
        r.continentId ?? null,
        r.azgaarStateId ?? null,
        r.name,
        r.originalName ?? r.name,
        r.title ?? r.name,
        r.color ?? '#7ca37a',
        r.x,
        r.y,
        r.area ?? 0,
        r.areaKm2 ?? 0,
        r.capitalSettlementId ?? null,
        r.status ?? 'planificada',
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
      `INSERT INTO ${tPlans} (
        id, name, source_name, image_url, geo_json_url, notes, zones, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, NOW())
      ON CONFLICT (id) DO UPDATE SET
        image_url = EXCLUDED.image_url,
        geo_json_url = EXCLUDED.geo_json_url`,
      [
        p.id,
        p.name,
        p.sourceName ?? '',
        p.imageUrl,
        p.geoJsonUrl ?? null,
        p.notes ?? '',
        JSON.stringify(p.zones ?? []),
      ]
    );
  }

  // Batch upsert settlements (615 rows in chunks of 100)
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
        area_km2 = EXCLUDED.area_km2`,
      params
    );
  }

  // Batch upsert routes (641 rows in chunks of 100)
  const routes = atlas.routes ?? [];
  for (let offset = 0; offset < routes.length; offset += 100) {
    const chunk = routes.slice(offset, offset + 100);
    const values = [];
    const params = [];
    let idx = 1;
    for (const rt of chunk) {
      values.push(
        `($${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}, $${idx++}::jsonb, $${idx++}::jsonb, $${idx++}, $${idx++}, $${idx++}, NOW())`
      );
      params.push(
        rt.id,
        rt.azgaarRouteId ?? null,
        rt.routeType,
        rt.lengthKm ?? 0,
        rt.fromSettlementId ?? null,
        rt.toSettlementId ?? null,
        JSON.stringify(rt.connectedSettlementIds ?? []),
        JSON.stringify(rt.points ?? []),
        rt.isEnabled ?? true,
        rt.costMultiplier ?? 1.0,
        rt.notes ?? ''
      );
    }
    await client.query(
      `INSERT INTO ${tRoutes} (
        id, azgaar_route_id, route_type, length_km, from_settlement_id, to_settlement_id,
        connected_settlement_ids, points, is_enabled, cost_multiplier, notes, updated_at
      ) VALUES ${values.join(', ')}
      ON CONFLICT (id) DO UPDATE SET
        route_type = EXCLUDED.route_type,
        length_km = EXCLUDED.length_km,
        from_settlement_id = EXCLUDED.from_settlement_id,
        to_settlement_id = EXCLUDED.to_settlement_id,
        connected_settlement_ids = EXCLUDED.connected_settlement_ids,
        points = EXCLUDED.points`,
      params
    );
  }
}

async function main() {
  const args = process.argv.slice(2);
  const skipMigration = args.includes('--skip-migration');
  const positionalArgs = args.filter((arg) => !arg.startsWith('--'));

  const config = loadConfig();
  const hasPgFields = Boolean(process.env.PGHOST && process.env.PGUSER && process.env.PGPASSWORD && process.env.PGDATABASE);
  if (!config.database.configured && !hasPgFields) {
    console.error('DATABASE_URL o variables PGHOST/PGUSER/PGPASSWORD/PGDATABASE no están configuradas.');
    process.exit(1);
  }

  const schema = assertSafeSchema(hasPgFields ? (process.env.DB_SCHEMA || 'public') : config.database.schema);
  const atlasPath = positionalArgs[0] ? resolve(positionalArgs[0]) : defaultAtlasPath;
  const atlas = JSON.parse(readFileSync(atlasPath, 'utf8'));

  const pool = hasPgFields
    ? createDbPool({
        database: {
          configured: true,
          pgFields: {
            host: process.env.PGHOST,
            port: Number(process.env.PGPORT || 5432),
            user: process.env.PGUSER,
            password: process.env.PGPASSWORD,
            database: process.env.PGDATABASE,
            ssl: true,
          },
        },
      })
    : createDbPool(config);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (!skipMigration) {
      await runMigration(client, schema);
    }
    await seedWorldAtlas(client, schema, atlas);
    await client.query('COMMIT');

    const summary = await client.query(`
      SELECT
        (SELECT COUNT(*)::int FROM ${qualifyTable(schema, 'world_continents')}) AS continents,
        (SELECT COUNT(*)::int FROM ${qualifyTable(schema, 'world_regions')}) AS regions,
        (SELECT COUNT(*)::int FROM ${qualifyTable(schema, 'world_settlements')}) AS settlements,
        (SELECT COUNT(*)::int FROM ${qualifyTable(schema, 'world_routes')}) AS routes,
        (SELECT COUNT(*)::int FROM ${qualifyTable(schema, 'world_settlement_plans')}) AS plans
    `);
    console.log(`Seed completado en schema "${schema}":`, summary.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((err) => {
    console.error('Error ejecutando migración/seed:', err.message);
    process.exit(1);
  });
}
