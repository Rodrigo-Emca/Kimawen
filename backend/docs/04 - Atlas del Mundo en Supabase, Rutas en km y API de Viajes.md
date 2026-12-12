# 04 - Atlas del Mundo en Supabase, Rutas en km y API de Viajes

**Fecha:** 08/12/2026 *(ampliado el 09/12/2026)*  
**Rama:** `008-feature-editor-y-mapa-del-mundo` *(etapa en curso)*

---

## 1. Problema / Mejora que dispara este desarrollo

Al incorporar el mapa mundi maestro de Kymos (generado en Azgaar a `4 km/px` sobre `1278×910` y exportado en Escala 6 `7668×5460` WebP), surgió la necesidad de:
1. Persistir toda la geografía estática del mundo (`5.112 × 3.640 km`, `18.607.680 km²`, `6` continentes, `35` regiones, `615` asentamientos y `641` rutas con `101.465 km` totales) en **Supabase PostgreSQL** respetando la separación por `DB_SCHEMA` (`dev` primero, con RLS habilitado).
2. Permitir que el equipo edite desde el Editor del Mundo únicamente los campos narrativos y de diseño (`name`, `history`, `resources`, `relevantData`, `notes`, `status`, `releaseOrder`) manteniendo inmutables las superficies y distancias geométricas calculadas.
3. Disponer de una API HTTP modular que sirva tanto el atlas completo (`?scope=dev`) como las regiones habilitadas para el jugador (`?scope=playable`), calcule distancias reales en kilómetros mediante Dijkstra para el futuro sistema de viajes pagos y guarde el progreso de exploración por jugador (`player_world_discovery`).

---

## 2. Solución / Desarrollo implementado

### Base de datos PostgreSQL (`src/db/`, `sql/`, `scripts/`)
* **Dependencia:** se instaló `pg` en `Kymos-Backend/package.json`.
* **[`src/db/pool.js`](../src/db/pool.js):** pool TLS para Supabase Session Pooler con validación estricta de identificadores de schema (`assertSafeSchema`, `qualifyTable`).
* **[`sql/001_world_atlas.sql`](../sql/001_world_atlas.sql):** migración SQL idempotente parametrizada por `{{SCHEMA}}` con **Row Level Security (RLS)** habilitado en las 7 tablas:
  * `world_config`, `world_continents`, `world_regions`, `world_settlement_plans`, `world_settlements`, `world_routes`, `player_world_discovery`.
* **[`scripts/seed-world.js`](../scripts/seed-world.js)** (`npm run seed:world`): ejecuta la migración en `DB_SCHEMA=dev` e inserta/actualiza de forma idempotente toda la geografía estática y las `641` rutas sin sobreescribir textos editados manualmente.

### Enrutador HTTP y Módulo `world` (`src/http/`, `src/modules/world/`)
* **[`src/http/router.js`](../src/http/router.js) y [`src/http/cors.js`](../src/http/cors.js):** añadidos método `PATCH` y soporte de parámetros dinámicos (`:id`, `:playerId`).
* **[`src/modules/world/world.travel.js`](../src/modules/world/world.travel.js):** motor puro Dijkstra sobre las polilíneas normalizadas de `world_routes` (incluyendo empalmes compartidos por `cellId` entre ramales secundarios, caminos principales y rutas marítimas).
* **[`src/modules/world/world.repository.js`](../src/modules/world/world.repository.js):** `PostgresWorldRepository` (SQL parametrizado por schema) + `MemoryWorldRepository` (pruebas 100% en memoria).
* **[`src/modules/world/world.service.js`](../src/modules/world/world.service.js) y [`src/modules/world/world.routes.js`](../src/modules/world/world.routes.js):**
  * `GET /api/world?scope=dev|playable`
  * `PUT /api/world`
  * `GET /api/world/routes?type=&settlementId=`
  * `GET /api/world/travel/quote?from=&to=&allowSea=true|false`
  * `PATCH /api/world/meta`, `PATCH /api/world/continents/:id`, `PATCH /api/world/regions/:id`, `PATCH /api/world/settlements/:id`, `PATCH /api/world/routes/:id`
  * `GET / PUT /api/world/discovery/:playerId` *(incluye persistencia de `customMarkers` en columna `custom_markers jsonb` con validación estricta de máximo `25` marcadores, título `≤ 25` caracteres y categorías permitidas).*

---

## 3. Test

* **Suite automatizada en memoria (`npm test`):**
  * `node --test tests` → **10/10 tests pasados (`3` suites, `0` fallos)** incluyendo `tests/world.test.js` (scopes `dev`/`playable`, filtro de rutas, Dijkstra multi-tramo tierra+mar y `allowSea=false`, `PATCH` con preservación de áreas fijas y `GET/PUT /api/world/discovery/:playerId`).
* **Verificación sintáctica (`npm run check`):** todos los módulos JS validados sin errores.
* **Validación real contra Supabase (`DB_SCHEMA=dev`):**
  * `node scripts/seed-world.js` → `Seed completado en schema "dev": { continents: 6, regions: 35, settlements: 615, routes: 641, plans: 1 }`.
  * Smoke test HTTP contra `http://127.0.0.1:3001`: `GET /api/world?scope=dev` (`615` asentamientos, `641` rutas), `GET /api/world?scope=playable` (`1` región, `46` asentamientos, `62` rutas), `GET /api/world/travel/quote` (`270.7 km`, `4` paradas) y `PATCH /api/world/meta` + restauración verificados con éxito.
