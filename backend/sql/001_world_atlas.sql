-- Migración 001: Atlas del Mundo, Superficies, Rutas de Viaje y Descubrimiento del Jugador
-- Idempotente por schema (reemplazar {{SCHEMA}} por dev, develop o public).

CREATE SCHEMA IF NOT EXISTS "{{SCHEMA}}";

CREATE TABLE IF NOT EXISTS "{{SCHEMA}}"."world_config" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  history TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  azgaar_version TEXT NOT NULL DEFAULT '',
  seed TEXT NOT NULL DEFAULT '',
  image_width INTEGER NOT NULL DEFAULT 7668,
  image_height INTEGER NOT NULL DEFAULT 5460,
  graph_width INTEGER NOT NULL DEFAULT 1278,
  graph_height INTEGER NOT NULL DEFAULT 910,
  distance_scale_km NUMERIC(8, 2) NOT NULL DEFAULT 4,
  width_km INTEGER NOT NULL DEFAULT 5112,
  height_km INTEGER NOT NULL DEFAULT 3640,
  total_area_km2 BIGINT NOT NULL DEFAULT 18607680,
  land_area_km2 BIGINT NOT NULL DEFAULT 3917984,
  layers JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "{{SCHEMA}}"."world_continents" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  original_name TEXT NOT NULL DEFAULT '',
  x NUMERIC(8, 4) NOT NULL,
  y NUMERIC(8, 4) NOT NULL,
  area INTEGER NOT NULL DEFAULT 0,
  area_km2 BIGINT NOT NULL DEFAULT 0,
  history TEXT NOT NULL DEFAULT '',
  resources JSONB NOT NULL DEFAULT '[]'::jsonb,
  relevant_data TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "{{SCHEMA}}"."world_regions" (
  id TEXT PRIMARY KEY,
  continent_id TEXT NULL REFERENCES "{{SCHEMA}}"."world_continents"(id) ON DELETE SET NULL,
  azgaar_state_id INTEGER NULL,
  name TEXT NOT NULL,
  original_name TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '#7ca37a',
  x NUMERIC(8, 4) NOT NULL,
  y NUMERIC(8, 4) NOT NULL,
  area INTEGER NOT NULL DEFAULT 0,
  area_km2 BIGINT NOT NULL DEFAULT 0,
  capital_settlement_id TEXT NULL,
  status TEXT NOT NULL DEFAULT 'planificada'
    CHECK (status IN ('planificada', 'en_desarrollo', 'disponible')),
  release_order INTEGER NULL,
  history TEXT NOT NULL DEFAULT '',
  resources JSONB NOT NULL DEFAULT '[]'::jsonb,
  relevant_data TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_world_regions_status
  ON "{{SCHEMA}}"."world_regions"(status);

CREATE TABLE IF NOT EXISTS "{{SCHEMA}}"."world_settlement_plans" (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source_name TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL,
  geo_json_url TEXT NULL,
  notes TEXT NOT NULL DEFAULT '',
  zones JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "{{SCHEMA}}"."world_settlements" (
  id TEXT PRIMARY KEY,
  region_id TEXT NOT NULL REFERENCES "{{SCHEMA}}"."world_regions"(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  original_name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('capital', 'ciudad', 'pueblo', 'aldea')),
  x NUMERIC(8, 4) NOT NULL,
  y NUMERIC(8, 4) NOT NULL,
  population INTEGER NOT NULL DEFAULT 0,
  area_km2 NUMERIC(10, 2) NOT NULL DEFAULT 0.10,
  has_port BOOLEAN NOT NULL DEFAULT FALSE,
  has_walls BOOLEAN NOT NULL DEFAULT FALSE,
  has_citadel BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'planificada'
    CHECK (status IN ('planificada', 'en_desarrollo', 'disponible')),
  history TEXT NOT NULL DEFAULT '',
  resources JSONB NOT NULL DEFAULT '[]'::jsonb,
  relevant_data TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  plan_id TEXT NULL REFERENCES "{{SCHEMA}}"."world_settlement_plans"(id) ON DELETE SET NULL,
  linked_map_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_world_settlements_region
  ON "{{SCHEMA}}"."world_settlements"(region_id);

CREATE INDEX IF NOT EXISTS idx_world_settlements_status
  ON "{{SCHEMA}}"."world_settlements"(status);

CREATE TABLE IF NOT EXISTS "{{SCHEMA}}"."world_routes" (
  id TEXT PRIMARY KEY,
  azgaar_route_id INTEGER NULL,
  route_type TEXT NOT NULL CHECK (route_type IN ('road_primary', 'road_secondary', 'sea_route')),
  length_km NUMERIC(10, 1) NOT NULL DEFAULT 0,
  from_settlement_id TEXT NULL REFERENCES "{{SCHEMA}}"."world_settlements"(id) ON DELETE SET NULL,
  to_settlement_id TEXT NULL REFERENCES "{{SCHEMA}}"."world_settlements"(id) ON DELETE SET NULL,
  connected_settlement_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  points JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  cost_multiplier NUMERIC(6, 2) NOT NULL DEFAULT 1.00,
  notes TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_world_routes_type
  ON "{{SCHEMA}}"."world_routes"(route_type);

CREATE TABLE IF NOT EXISTS "{{SCHEMA}}"."player_world_discovery" (
  player_id TEXT PRIMARY KEY,
  current_settlement_id TEXT NULL REFERENCES "{{SCHEMA}}"."world_settlements"(id) ON DELETE SET NULL,
  unlocked_region_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  discovered_settlement_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  mentioned_settlement_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  custom_markers JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE "{{SCHEMA}}"."player_world_discovery"
  ADD COLUMN IF NOT EXISTS custom_markers JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Seguridad Supabase: habilitar RLS en todas las tablas del schema
ALTER TABLE "{{SCHEMA}}"."world_config" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "{{SCHEMA}}"."world_continents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "{{SCHEMA}}"."world_regions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "{{SCHEMA}}"."world_settlement_plans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "{{SCHEMA}}"."world_settlements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "{{SCHEMA}}"."world_routes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "{{SCHEMA}}"."player_world_discovery" ENABLE ROW LEVEL SECURITY;
