# Changelog — Kimawen Backend

Todos los cambios relevantes de este repositorio se documentan en este archivo siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [Versionado Semántico (SemVer)](https://semver.org/lang/es/).

> **Sincronización con Frontend:** este repositorio comparte prefijo `MAJOR.MINOR` con `Kimawen-Frontend` (skill `gestionar-versiones` y `gestionar-repositorios`).

## [Unreleased]

## [0.7.0] - 2026-12-25

> **Tipo de versión:** Actualización (`MINOR`) · Sincronizada en espejo con `Kimawen-Frontend v0.7.0` (compatible con `public.saves` JSONB sin migraciones SQL adicionales).

### Cambiado
- Sincronización de versión `0.7.0` con los hitos `#026`–`#029` de `Kimawen-Frontend` (colisiones y sombras por silueta/fogata, bordes sellados, horizonte natural continuo y acceso interior al Gran Árbol-Refugio y Casa en el Árbol).

## [0.6.0] - 2026-12-24

> **Tipo de versión:** Actualización (`MINOR`) · Sincronizada en espejo con `Kimawen-Frontend v0.6.0` (compatible con `public.saves` JSONB sin migraciones SQL adicionales).

### Cambiado
- Sincronización de versión `0.6.0` con las actualizaciones de audio híbrido (`#023`), cámara isométrica diagonal fija con sprites 2D (`#024`) y mapa hexagonal con relieve y «El Claro del Árbol-Refugio» (`#025`) de `Kimawen-Frontend`.

## [0.5.0] - 2026-12-17

> **Tipo de versión:** Actualización (`MINOR`) · Sincronizada en espejo con `Kimawen-Frontend v0.5.0` (compatible con `public.saves` JSONB para cofres y posiciones `gridX`/`gridY` sin migraciones SQL adicionales).

### Cambiado
- Sincronización de versión `0.5.0` con la actualización de interactividad, tala, granja, almacenamiento espacial y rediseño visual de `Kimawen-Frontend` (`#021` y `#022`).

## [0.4.0] - 2026-12-16

> **Tipo de versión:** Actualización (`MINOR`) · Sincronizada con `Kimawen-Frontend v0.4.0`.

### Agregado
- **Migración `public.saves` con RLS e índice único global de nombres (`#018`, `T-003`, `docs/07 - Migracion public.saves, API de Guardado con Conflictos y Nombres Unicos.md`):**
  - Nueva migración `migrations/20261216190000_player_saves_and_names.sql` con `public.saves` (`1` partida por jugador, FK `ON DELETE CASCADE` → `public.players`, `payload JSONB`, `save_version`, `schema_version`), índice `UNIQUE` global `uq_saves_character_name_normalized`, políticas RLS por `auth.uid()` y `GRANT` mínimos por columna.
- **API de guardado de partidas con control optimista de conflictos (`#018`, `T-005`):**
  - Nuevo módulo `src/modules/saves/` (`saves.repository.js`, `saves.service.js`, `saves.routes.js`) exponiendo `GET/PUT/DELETE /api/saves` con transacción PostgreSQL (`FOR UPDATE`), límite `256 KB`, `409 SAVE_CONFLICT` adjuntando `serverSave` y `409 NAME_TAKEN`.
  - Actualizado `DELETE /api/me` (`auth.service.js`) para borrar `saves` antes de `players`, liberando el nombre de personaje al eliminar la cuenta.
- **API de unicidad global de nombres de personaje (`#018`, `T-007`):**
  - Nuevo módulo `src/modules/characters/` (`character-name.validator.js`, `characters.routes.js`) exponiendo `GET /api/characters/check-name?name=...` (`3–20` caracteres, insensible a mayúsculas, tolerando el nombre propio si el jugador está autenticado) y suite de pruebas `tests/saves.test.js`.

## [0.3.1] - 2026-12-16

> **Tipo de versión:** Corrección (`PATCH`) · Sincronizada en espejo con `Kimawen-Frontend v0.3.1` (sin cambios de esquema SQL ni endpoints).

### Cambiado
- Sincronización de versión `0.3.1` con el bugfix `B-007` de `Kimawen-Frontend` (`#015`).

## [0.3.0] - 2026-12-16

> **Tipo de versión:** Actualización (`MINOR`) · Sincronizada con `Kimawen-Frontend v0.3.0`.

### Agregado
- **Autenticación Amplify Gen 3, Middleware API y Migración `public.players` con RLS (`#014`, `T-004`, `T-003` parcial, `docs/06 - Autenticacion Amplify Gen 3, Middleware API y Migracion Players RLS.md`):**
  - Bloque `backend.auth` en `amplify.jsonc` (`appName: "Kimawen"`, `emailAndPassword.requireEmailVerification: true`, `socialProviders.google` con `${env:GOOGLE_CLIENT_SECRET}` y bloque `env.production.backend.auth` sin orígenes `localhost`).
  - Migración `migrations/20261216150000_players_auth.sql` creando `public.players` vinculada a `auth.uid()` (`TEXT`) con `GRANT` por columna y políticas RLS para `authenticated`.
  - Módulo `src/modules/auth/` (`auth.middleware.js`, `auth.service.js` y `auth.routes.js`) usando `@aws-amplifygen3/auth-js/server` con endpoints `GET /api/auth/status`, `GET /api/me` protegido y `DELETE /api/me` para eliminación definitiva de cuenta y datos asociados (`200`/`400`/`401`/`503`), más tests unitarios en `tests/auth.test.js`.

## [0.2.2] - 2026-12-16

> **Tipo de versión:** Mejora (`PATCH`) · Sincronizada con `Kimawen-Frontend v0.2.2`.

### Agregado
- **Configuración AWS Amplify Gen 3 full-stack y PostgreSQL 17 (`#013`):** soporte para despliegue full-stack con `@aws-amplifygen3/db-js`, adaptador Node.js y automatizaciones operativas (`iniciar-jornada`, `monitorear-aws`, tarea pre-release `T-010`).

### Cambiado
- **Rebranding completo de Kymos a Kimawen (`#013`, `docs/05 - Rebranding Completo de Kymos a Kimawen.md`):** nombre del paquete (`kimawen-backend`), respuestas del servicio (`GET /`, `GET /api/health`) y documentación actualizados a **Kimawen**.

## [0.2.1] - 2026-12-12

> **Tipo de versión:** Corrección (`PATCH`) · Sincronizada con `Kymos-Frontend v0.2.1` (sin cambios de esquema SQL ni migraciones pendientes).

### Cambiado
- Sincronización de versión `0.2.1` en espejo con el release de correcciones post-lanzamiento y mejoras UX de `Kymos-Frontend` (`#012`).

## [0.2.0] - 2026-12-11

> **Tipo de versión:** Actualización (`MINOR`) · Sincronizada con `Kymos-Frontend v0.2.0`.

### Agregado
- **Atlas del Mundo en Supabase, Rutas en km, API de Viajes y Marcadores Personales (`#008`, `docs/04 - Atlas del Mundo en Supabase, Rutas en km y API de Viajes.md`):**
  - Pool PostgreSQL (`pg`) con conexión TLS y soporte estricto de `DB_SCHEMA` (`dev`, `develop`, `public`) en `src/db/pool.js` (`T-002`).
  - Migración SQL idempotente `sql/001_world_atlas.sql` con RLS habilitado (`world_config`, `world_continents`, `world_regions`, `world_settlement_plans`, `world_settlements`, `world_routes` y `player_world_discovery` con columna `custom_markers jsonb`) y seeder idempotente `scripts/seed-world.js` (`T-008`, `T-009`).
  - Módulo `src/modules/world/` con `GET/PUT /api/world`, `GET /api/world/routes`, `GET /api/world/travel/quote` (motor Dijkstra tierra+mar en `km`), `PATCH /api/world/*` y `GET/PUT /api/world/discovery/:playerId` con validación estricta de hasta `25` marcadores (`≤ 25` chars) y pruebas unitarias en memoria (`tests/world.test.js`).
- **Adaptador serverless para Vercel (`#007`, `api/index.js`, `vercel.json`):** `createRequestHandler()` en `src/app.js`, endpoint informativo `GET /`, soporte transparente de `req.body` en `readJsonBody` y pruebas unitarias del handler serverless (`docs/03 - Adaptador serverless Vercel para despliegue continuo.md`).
- **Arquitectura modular y sistema de seguimiento (`src/` y `docs/`):** separación en `config/`, `http/` (`cors`, `responses`, `router`), `modules/health/` y `app.js`, más `docs/README.md`, `docs/arquitectura-modular.md`, `docs/tareas-pendientes.md` y `docs/bugs-y-errores.md` (`docs/02 - Arquitectura modular y sistema de seguimiento de Backend.md`).
- Carga automática de `.env` (`src/config/env.js`), plantilla `.env.example` y guía de arquitectura **Supabase + Schemas** (`dev` / `develop` / `public`) en `docs/guia-base-de-datos-supabase.md` (`docs/01 - Limpieza de base arcade y preparación para Supabase.md`).

### Cambiado
- `GET /api/health` ahora informa el `schema` de base de datos activo y habilita cabecera `Authorization` en CORS para futuros tokens JWT de Supabase Auth.

### Eliminado
- Servicio en memoria `src/records-service.js` y endpoints `/api/records` heredados del prototipo arcade 2D anterior.

## [0.1.0] - 2026-12-03

### Agregado
- **Estructura base del servidor Kymos** en Node.js 20+ (ESM sin dependencias externas iniciales) con pruebas nativas (`node --test`) (`docs/00 - Inicio del proyecto Backend y arquitectura API base.md`).
- **Configuración y fuente de versión (`src/config.js`):** carga `PORT`, `HOST`, `CORS_ORIGIN` y la versión directamente desde `package.json`.
- **Servicio de récords y ranking (`src/records-service.js`):** lógica desacoplada de validación y ordenamiento del Top 5 migrada para centralizar la autoridad de rankings en el servidor.
- **Servidor HTTP base (`src/server.js`, `src/index.js`):** endpoints `GET /api/health`, `GET /api/records` y `POST /api/records` con soporte CORS para `Kymos-Frontend`.
- **Documentación incremental y control de mejoras** (`docs/` y `docs/mejoras-e-issues.md`).
