# 01 - Limpieza de base arcade y preparación para Supabase

- **Fecha:** 2026-12-03
- **Versión:** v0.1.0 *(rama `001-inicio-de-proyecto`)*
- **Tipo:** Refactor

## 1. Problema / Mejora que dispara este desarrollo

En sincronía con la limpieza del prototipo arcade en `Kymos-Frontend` (hito `01`), `Kymos-Backend` todavía incluía el servicio en memoria `src/records-service.js` y los endpoints `/api/records` heredados del prototipo 2D anterior. Además, quedó configurada y probada la conectividad con **Supabase** (Auth, Data API y Session Pooler IPv4), por lo que convenía dejar el servidor backend completamente limpio y listo para recibir las tablas y endpoints reales de **Kymos**.

## 2. Solución / Desarrollo implementado

- **Limpieza de código residual del prototipo anterior:**
  - Eliminados `src/records-service.js` y `tests/records-service.test.js`.
  - Simplificado `src/server.js` dejando únicamente el núcleo HTTP desacoplado con soporte CORS (`GET, POST, PUT, DELETE, OPTIONS` + cabecera `Authorization` preparada para JWT de Supabase Auth), el endpoint `GET /api/health` (incluyendo el `schema` activo) y respuesta JSON `404` estándar.
- **Actualización de scripts, documentación y tests:**
  - Ajustado `npm run check` en `package.json`, `tests/server.test.js`, `README.md`, `CHANGELOG.md` y `docs/mejoras-e-issues.md` para reflejar el estado real limpio del backend y su preparación para Supabase (`docs/guia-base-de-datos-supabase.md`).

- **Archivos afectados:**
  - `src/server.js`, `tests/server.test.js`, `package.json` — limpieza de endpoints heredados y actualización de healthcheck/CORS.
  - `src/records-service.js`, `tests/records-service.test.js` — eliminados.
  - `README.md`, `CHANGELOG.md`, `docs/mejoras-e-issues.md` — documentación sincronizada con la base limpia.

## 3. Test

- **Verificación de sintaxis (`npm run check`):** `node --check` sobre `src/config.js`, `src/server.js` y `src/index.js` aprobado sin errores.
- **Tests automatizados (`npm test`):** ejecutado `node --test tests`; **1 suite, 2/2 tests aprobados** (`209 ms`), validando `GET /api/health` (`200 OK`) y rutas inexistentes (`404`).
- **Conectividad externa con Supabase (prueba previa en `.env` local):** verificados `200 OK` en Supabase Auth (`/auth/v1/health`), `200 OK` en Data API con Secret Key y conexión TCP IPv4 + respuesta TLS `"S"` contra el Session Pooler PostgreSQL.
