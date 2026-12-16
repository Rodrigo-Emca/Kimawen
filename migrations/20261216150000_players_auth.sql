-- Migración de cuentas y perfiles de jugadores para Kimawen (Amplify Gen 3 Auth + PostgreSQL 17 RLS)
-- Vincula cada jugador con auth.uid() (TEXT) y restringe todo acceso por Row Level Security.

CREATE TABLE IF NOT EXISTS public.players (
  id TEXT PRIMARY KEY DEFAULT auth.uid(),
  email TEXT NOT NULL DEFAULT COALESCE(auth.email(), ''),
  display_name TEXT NOT NULL DEFAULT COALESCE(auth.jwt() ->> 'name', ''),
  auth_provider TEXT NOT NULL DEFAULT 'email'
    CHECK (auth_provider IN ('email', 'google')),
  preferred_locale TEXT NOT NULL DEFAULT 'es',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_players_lower_email
  ON public.players (LOWER(email));

ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS players_own_select ON public.players;
CREATE POLICY players_own_select
  ON public.players
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS players_own_insert ON public.players;
CREATE POLICY players_own_insert
  ON public.players
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS players_own_update ON public.players;
CREATE POLICY players_own_update
  ON public.players
  FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS players_own_delete ON public.players;
CREATE POLICY players_own_delete
  ON public.players
  FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = id);

-- Grants mínimos por columna: el id y email los fija PostgreSQL desde el JWT verificado
GRANT SELECT, DELETE ON public.players TO authenticated;
GRANT INSERT (display_name, auth_provider, preferred_locale) ON public.players TO authenticated;
GRANT UPDATE (display_name, auth_provider, preferred_locale, updated_at) ON public.players TO authenticated;
