# Tareas Pendientes — Kymos Backend

Tablero vivo de tareas planificadas, en curso y completadas de **Kymos-Backend**. Cada tarea lleva ID correlativo (`T-001`, `T-002`...), prioridad, rama asociada (`#NNN`) y criterio claro de cierre.

## Resumen rápido

| ID | Tarea | Prioridad | Rama | Estado |
| :-: | :--- | :---: | :---: | :--- |
| T-001 | Definir arquitectura modular por capas y sistema de seguimiento en `docs/` | Alta | `#002` | Completada (03/12/2026) |
| T-002 | Crear módulo `src/db/` con pool PostgreSQL (`pg`) y soporte de `DB_SCHEMA` | Alta | `#008` | Completada (08/12/2026) |
| T-003 | Definir migraciones SQL iniciales (`players` y `saves`) en `migrations/` con RLS | Alta | `#014` / `#018` | Completada (16/12/2026) |
| T-004 | Implementar middleware de verificación de sesión/JWT Amplify Gen 3 (`src/modules/auth/` + `GET /api/me`) | Alta | `#014` | Completada (16/12/2026) |
| T-005 | Implementar endpoints de guardado y sincronización (`GET/PUT/DELETE /api/saves`) con `saveVersion` | Alta | `#018` | Completada (16/12/2026) |
| T-006 | Preparar módulo inicial de misiones y progreso del Libro de Tareas (`src/modules/quests/`) | Media | Pendiente | Pendiente |
| T-007 | Implementar unicidad global de nombres de personaje (`GET /api/characters/check-name` + índice `UNIQUE`) | Alta | `#018` | Completada (16/12/2026) |
| T-008 | Esquema Supabase del Mundo (`world_*`, `player_world_discovery`), seeder idempotente `dev`, API `/api/world` y motor Dijkstra de viajes | Alta | `#008` | Completada (08/12/2026) |
| T-009 | Extender `player_world_discovery` y `/api/world/discovery/:playerId` para persistir marcadores personales del jugador (`≤25` marcadores, título `≤25` chars) | Alta | `#008` | Completada (09/12/2026) |
| T-010 | Activar alertas automáticas 24/7 en AWS (AWS Budgets por email, CloudWatch Alarms `AWS/AmplifyGen3` y Spend Limit en AWS Settings > Billing) antes de `v1.0.0` | Media | Pre-release `v1.0.0` | Pendiente *(activar al lanzar versión limpia)* |

---

### T-001 - Definir arquitectura modular por capas y sistema de seguimiento en `docs/`
- **Prioridad:** Alta
- **Rama:** `002-refactor-arquitectura-modular-y-documentacion`
- **Estado:** Completada el 03/12/2026
- **Descripción:** Dividir `src/` en `config/`, `http/`, `modules/health/` y `app.js`, y crear tableros de tareas, bugs y arquitectura.
- **Criterio de cierre:** Todos los archivos en `src/` pequeños y con una sola responsabilidad, `npm run check` y `npm test` en verde.

---

### T-002 - Crear módulo `src/db/` con pool PostgreSQL (`pg`) y soporte de `DB_SCHEMA`
- **Prioridad:** Alta
- **Rama:** `008-feature-editor-y-mapa-del-mundo`
- **Estado:** Completada el 08/12/2026
- **Descripción:** Instalado `pg`, creado `src/db/pool.js` con conexión TLS contra el Session Pooler de Supabase y validación estricta de `DB_SCHEMA` (`dev`, `develop`, `public`).
- **Criterio de cierre:** Migración y consultas autenticadas ejecutadas contra `DB_SCHEMA=dev` + tests en verde.

---

### T-003 - Definir migraciones SQL iniciales (`players` y `saves`) en `migrations/` con RLS
- **Prioridad:** Alta
- **Rama:** `014-feature-auth-email-y-google` y `018-feature-persistencia-partidas-bbdd`
- **Estado:** Completada el 16/12/2026 — `migrations/20261216150000_players_auth.sql` (`public.players`) y `migrations/20261216190000_player_saves_and_names.sql` (`public.saves` con `payload jsonb`, índice `UNIQUE` global de nombre, FK `ON DELETE CASCADE`, RLS y `GRANT` mínimos).
- **Descripción:** Escribir migraciones SQL idempotentes con RLS habilitado para perfiles de jugador y partidas guardadas (`save_version`, `updated_at`, `payload jsonb`).
- **Criterio de cierre:** Migraciones versionadas en `migrations/` listas para aplicarse automáticamente en Amplify Gen 3 (`preview` y luego `production`).

---

### T-004 - Implementar middleware de verificación de sesión/JWT Amplify Gen 3 (`src/modules/auth/`)
- **Prioridad:** Alta
- **Rama:** `014-feature-auth-email-y-google`
- **Estado:** Completada el 16/12/2026 (`16/16` tests en verde)
- **Descripción:** Implementado `src/modules/auth/auth.middleware.js` (`createAmplifyAuthVerifier`, `requireAuth`) con `@aws-amplifygen3/auth-js/server` y `src/modules/auth/auth.routes.js` (`GET /api/auth/status` y `GET /api/me`).
- **Criterio de cierre:** Tests unitarios en `tests/auth.test.js` cubriendo sesión válida (`200`), credenciales ausentes/inválidas (`401`) y entorno sin auth configurado (`503`).

---

### T-005 - Implementar endpoints de guardado y sincronización (`GET/PUT/DELETE /api/saves`) con `saveVersion`
- **Prioridad:** Alta
- **Rama:** `018-feature-persistencia-partidas-bbdd`
- **Estado:** Completada el 16/12/2026 (`23/23` tests en verde)
- **Descripción:** Implementado `src/modules/saves/` (`saves.routes.js`, `saves.service.js`, `saves.repository.js`) con `PostgresSavesRepository` transaccional, `MemorySavesRepository`, control optimista de conflictos (`409 SAVE_CONFLICT` devolviendo `serverSave`) y borrado sincronizado en `DELETE /api/saves` y `DELETE /api/me`.
- **Criterio de cierre:** Tests HTTP y de repositorio en `tests/saves.test.js` pasando bajo `npm test`.

---

### T-006 - Preparar módulo inicial de misiones y progreso del Libro de Tareas (`src/modules/quests/`)
- **Prioridad:** Media
- **Rama:** Por asignar
- **Estado:** Pendiente
- **Descripción:** Modelar misiones principales y literarias secundarias con estados (`available`, `active`, `completed`) validados por el servidor.
- **Criterio de cierre:** Tests unitarios del motor de estados de misiones en `tests/`.

---

### T-007 - Implementar unicidad global de nombres de personaje (`src/modules/characters/`)
- **Prioridad:** Alta
- **Rama:** `018-feature-persistencia-partidas-bbdd`
- **Estado:** Completada el 16/12/2026 (`23/23` tests en verde)
- **Descripción:** Implementado `src/modules/characters/` (`character-name.validator.js`, `characters.routes.js`) exponiendo `GET /api/characters/check-name?name=...` respaldado por el índice único global `uq_saves_character_name_normalized` en `public.saves` y validación atómica en `PUT /api/saves` (`409 NAME_TAKEN`).
- **Criterio de cierre:** Tests HTTP y de servicio validando nombre disponible (`200`), nombre repetido con distinta capitalización (`taken` / `409 NAME_TAKEN`), nombre propio disponible y nombre inválido/reservado (`400 Bad Request`).

---

### T-008 - Esquema Supabase del Mundo, Seeder `dev`, API `/api/world` y Motor de Viajes
- **Prioridad:** Alta
- **Rama:** `008-feature-editor-y-mapa-del-mundo`
- **Estado:** Completada el 08/12/2026
- **Descripción:** Migración `sql/001_world_atlas.sql` con RLS habilitado (`world_config`, `world_continents`, `world_regions`, `world_settlements`, `world_routes`, `world_settlement_plans`, `player_world_discovery`), seeder idempotente `scripts/seed-world.js` aplicado en `DB_SCHEMA=dev`, y módulo `src/modules/world/` con motor Dijkstra de distancias en km.
- **Criterio de cierre:** `10/10` tests en memoria en verde + smoke test real contra Supabase `dev` verificado.

---

### T-009 - Persistencia de Marcadores Personales del Jugador en `player_world_discovery`
- **Prioridad:** Alta *(etapa `#008`)*
- **Rama:** `008-feature-editor-y-mapa-del-mundo`
- **Estado:** Completada el 09/12/2026 — Migración aplicada en `DB_SCHEMA=dev`, validación `≤ 25` marcadores / `≤ 25` chars activa en `world.service.js` y `10/10` tests en verde.
- **Descripción:** Agregar columna `custom_markers jsonb not null default '[]'::jsonb` a `player_world_discovery` (migración idempotente en `sql/001_world_atlas.sql`) y validar en `world.service.js` un máximo de `25` marcadores por jugador, título `≤ 25` caracteres, coordenadas normalizadas `[0..1]` y categoría permitida (`~2–3 KB` por jugador).
- **Criterio de cierre:** Tests unitarios en `tests/world.test.js` validando límites (`>25` marcadores y títulos largos) + migración aplicada en `DB_SCHEMA=dev`.

---

### T-010 - Activar alertas automáticas 24/7 de costos y límites en AWS antes de `v1.0.0`
- **Prioridad:** Media *(hito pre-release `v1.0.0`)*
- **Rama:** Por asignar *(antes de publicar la primera versión limpia)*
- **Estado:** Pendiente *(pospuesta explícitamente el 13/12/2026; mientras tanto se monitorea con `monitorear-aws` e `iniciar-jornada`)*
- **Descripción:** Configurar alertas automáticas 24/7 en AWS para proteger el proyecto `531246764346` (`kimawen`) en producción real:
  1. Presupuesto mensual por email en **AWS Budgets** (ej. umbral `$1.00 USD` al 50%, 80% y 100% real y proyectado).
  2. Alarmas en **Amazon CloudWatch** sobre métricas `AWS/AmplifyGen3` (`WebDataTransferOut` y `DatabaseStorageBytes`).
  3. Revisión/activación de **Spend Limit** en **AWS Settings > Billing** al pasar a plan pago.
- **Criterio de cierre:** Al menos 1 presupuesto activo en AWS Budgets con notificación por email verificada y alarmas CloudWatch creadas en `us-east-2` (detalles en `aws-ops/README.md`).
