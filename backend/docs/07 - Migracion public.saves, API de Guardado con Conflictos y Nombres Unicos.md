# 07 - Migración public.saves, API de Guardado con Conflictos y Nombres Únicos

- **Fecha:** 2026-12-16
- **Rama:** `018-feature-persistencia-partidas-bbdd`
- **Versión objetivo:** `v0.4.0` (`MINOR`)
- **Tareas cerradas:** `T-003` (cierre completo), `T-005` y `T-007`.

## Resumen

Se incorporó la persistencia de partidas en PostgreSQL 17 (`public.saves`) con RLS por jugador, índice único global de nombres de personaje y los módulos REST de guardado con control optimista de conflictos (`409 SAVE_CONFLICT`) y validación global de nombres.

## Cambios principales

1. **Migración SQL (`migrations/20261216190000_player_saves_and_names.sql`):**
   - Tabla `public.saves` (`1` partida por jugador, FK `ON DELETE CASCADE` → `public.players(id)`), columnas `character_name`, `character_name_normalized`, `save_version`, `schema_version`, `map_id`, `payload JSONB`, `created_at` y `updated_at`.
   - Índice único global `uq_saves_character_name_normalized` (`UNIQUE` insensible a mayúsculas).
   - Políticas RLS completas (`SELECT`/`INSERT`/`UPDATE`/`DELETE` con `(SELECT auth.uid()) = player_id`) y `GRANT` mínimos por columna para `authenticated`.
   - Actualización de `deletePlayerGameRows` en `src/modules/auth/auth.service.js` para borrar `saves` antes de `players` al eliminar definitivamente la cuenta (`DELETE /api/me`), liberando el nombre de personaje.
2. **Módulo `src/modules/saves/` (`saves.repository.js`, `saves.service.js`, `saves.routes.js`):**
   - `GET /api/saves`, `PUT /api/saves` (tope `256 KB`) y `DELETE /api/saves` protegidos con `requireAuth`.
   - Transacción PostgreSQL (`BEGIN` / `FOR UPDATE` / `COMMIT` / `ROLLBACK`) con upsert defensivo de `public.players`, detección de conflictos optimistas (`409 SAVE_CONFLICT` adjuntando `serverSave`), soporte `forceOverwrite` y mapeo de violación `23505` a `409 NAME_TAKEN`.
   - `MemorySavesRepository` para pruebas en memoria sin dependencia de base externa.
3. **Módulo `src/modules/characters/` (`character-name.validator.js`, `characters.routes.js`):**
   - `GET /api/characters/check-name?name=...`: valida formato (`3–20` chars, sin nombres reservados) y disponibilidad global insensible a mayúsculas, permitiendo al dueño actual confirmar su propio nombre si envía sesión autenticada.

## Verificación

- `npm --prefix backend run check`: sintaxis validada en todos los módulos.
- `npm --prefix backend test`: `23/23` pruebas en verde (`6` suites, incluyendo `tests/saves.test.js` con ciclo completo de `GET/PUT/DELETE /api/saves`, conflictos `409`, nombres únicos y transacción `PostgresSavesRepository`).
