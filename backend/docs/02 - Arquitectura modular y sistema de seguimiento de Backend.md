# 02 - Arquitectura modular y sistema de seguimiento de Backend

- **Fecha:** 2026-12-03
- **Versión:** v0.1.0 *(rama `002-refactor-arquitectura-modular-y-documentacion`)*
- **Tipo:** Refactor

## 1. Problema / Mejora que dispara este desarrollo

En sincronía con `#002` en `Kymos-Frontend`, `Kymos-Backend` tenía su lógica de configuración y servidor concentrada en dos archivos planos (`src/config.js` y `src/server.js`). Antes de sumar el pool PostgreSQL de Supabase, autenticación JWT y los módulos de negocio de Kymos (`saves`, `players`, `farm`, `quests`, `economy`), era necesario establecer una arquitectura modular en archivos chicos con enrutamiento extensible y los tableros vivos de documentación y seguimiento.

## 2. Solución / Desarrollo implementado

Se reorganizó `Kymos-Backend/src/` en 8 módulos pequeños (entre 11 y 49 líneas cada uno) y se creó el sistema de documentación y seguimiento:

- **Arquitectura modular (`src/`):**
  - `src/config/env.js` y `src/config/index.js` — lectura segura de `.env` y configuración centralizada (`DB_SCHEMA` por defecto en `dev`).
  - `src/http/cors.js`, `src/http/responses.js`, `src/http/router.js` — utilidades HTTP reutilizables y enrutador modular por método/ruta.
  - `src/modules/health/health.routes.js` — primer módulo vertical de ejemplo (`GET /api/health`) que define el patrón para los futuros dominios (`auth`, `players`, `saves`, `farm`, `quests`, `economy`).
  - `src/app.js` y `src/index.js` — ensamblador del servidor y punto de entrada mínimo.
- **Sistema de documentación y seguimiento (`docs/`):**
  - Creados `docs/README.md`, `docs/arquitectura-modular.md`, `docs/tareas-pendientes.md` (`T-001`–`T-006`) y `docs/bugs-y-errores.md` (`B-001`, `B-002`), integrados con `docs/guia-base-de-datos-supabase.md` y `docs/mejoras-e-issues.md`.
- **Cobertura de pruebas:**
  - Agregado `tests/router.test.js` y actualizado `tests/server.test.js` junto al script `npm run check` en `package.json`.

- **Archivos afectados:**
  - `src/index.js`, `src/app.js`, `src/config/*`, `src/http/*`, `src/modules/health/health.routes.js` — nueva arquitectura modular.
  - `src/config.js`, `src/server.js` — reemplazados y eliminados.
  - `tests/router.test.js`, `tests/server.test.js`, `package.json` — tests del router modular y validación de sintaxis.
  - `docs/README.md`, `docs/arquitectura-modular.md`, `docs/tareas-pendientes.md`, `docs/bugs-y-errores.md`, `README.md`, `CHANGELOG.md` — documentación y tableros vivos.

## 3. Test

- **Verificación de sintaxis (`npm run check`):** `node --check` sobre los 8 archivos modulares en `src/` aprobado sin errores.
- **Tests automatizados (`npm test`):** ejecutado `node --test tests`; **2 suites, 3/3 tests aprobados** (`268 ms`), cubriendo el `Router` modular, `GET /api/health` (validando `schema: "dev"`) y respuestas `404`.
