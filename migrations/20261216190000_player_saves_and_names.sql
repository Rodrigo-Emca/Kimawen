-- Migración de partidas guardadas y unicidad global de nombres de personaje (Kimawen #018)
-- 1 partida activa por jugador en public.saves (payload JSONB extensible) + índice UNIQUE global de nombre.

CREATE TABLE IF NOT EXISTS public.saves (
  player_id TEXT PRIMARY KEY DEFAULT auth.uid()
    REFERENCES public.players(id) ON DELETE CASCADE,
  character_name TEXT NOT NULL
    CHECK (char_length(btrim(character_name)) BETWEEN 3 AND 20),
  character_name_normalized TEXT NOT NULL
    CHECK (char_length(character_name_normalized) BETWEEN 3 AND 20),
  save_version INTEGER NOT NULL DEFAULT 1
    CHECK (save_version >= 1),
  schema_version INTEGER NOT NULL DEFAULT 1
    CHECK (schema_version >= 1),
  map_id TEXT NOT NULL DEFAULT 'valle-inicial'
    CHECK (char_length(btrim(map_id)) BETWEEN 1 AND 80),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(payload) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_saves_character_name_normalized
  ON public.saves (character_name_normalized);

CREATE INDEX IF NOT EXISTS idx_saves_updated_at
  ON public.saves (updated_at DESC);

ALTER TABLE public.saves ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS saves_own_select ON public.saves;
CREATE POLICY saves_own_select
  ON public.saves
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = player_id);

DROP POLICY IF EXISTS saves_own_insert ON public.saves;
CREATE POLICY saves_own_insert
  ON public.saves
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = player_id);

DROP POLICY IF EXISTS saves_own_update ON public.saves;
CREATE POLICY saves_own_update
  ON public.saves
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = player_id)
  WITH CHECK ((SELECT auth.uid()) = player_id);

DROP POLICY IF EXISTS saves_own_delete ON public.saves;
CREATE POLICY saves_own_delete
  ON public.saves
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = player_id);

-- Grants mínimos por columna: player_id se asigna desde auth.uid() cuando accede el rol authenticated.
GRANT SELECT, DELETE ON public.saves TO authenticated;
GRANT INSERT (
  character_name,
  character_name_normalized,
  save_version,
  schema_version,
  map_id,
  payload
) ON public.saves TO authenticated;
GRANT UPDATE (
  character_name,
  character_name_normalized,
  save_version,
  schema_version,
  map_id,
  payload,
  updated_at
) ON public.saves TO authenticated;
