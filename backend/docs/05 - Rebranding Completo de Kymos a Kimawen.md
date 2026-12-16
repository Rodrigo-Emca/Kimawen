# 05 - Rebranding Completo de Kymos a Kimawen

- **Fecha:** 2026-12-12
- **Versión:** v0.2.1 *(rama `#013` en curso)*
- **Rama:** `013-mejora-rebranding-kymos-a-kimawen`
- **Tipo:** Mejora

## 1. Problema / Mejora que dispara este desarrollo

Tras la consolidación del monorepo **Kimawen**, el backend aún exponía el nombre de servicio `kymos-backend`, el esquema de documento `kymos-world-atlas-v1`, la ruta heredada `../Kymos-Frontend/public/world/world-atlas.json` en `scripts/seed-world.js` y metadatos/documentación bajo el nombre anterior **Kymos**.

## 2. Solución / Desarrollo implementado

Se renombró la identidad del servicio y sus contratos al estándar **Kimawen**, adaptando además el seeder a la estructura del monorepo y conservando compatibilidad de entrada con el esquema previo del atlas.

- **Archivos afectados:**
  - `backend/package.json` y `backend/package-lock.json` — paquete `kimawen-backend`, descripción y autor `Kimawen`.
  - `backend/src/config/index.js` — `serviceName: 'kimawen-backend'`.
  - `backend/src/modules/world/world.repository.js` — `schemaVersion: 'kimawen-world-atlas-v1'`.
  - `backend/src/modules/world/world.service.js` — validación de `replaceAtlas` aceptando `kimawen-world-atlas-v1` (y `kymos-world-atlas-v1` como fallback de compatibilidad).
  - `backend/scripts/seed-world.js` — ruta por defecto corregida a `../frontend/public/world/world-atlas.json` y mensaje de error apuntando a `backend/.env`.
  - `backend/.env.example`, `backend/README.md` y `backend/tests/` (`server.test.js`, `world.test.js`) — actualizados a `kimawen-backend` y `kimawen-world-atlas-v1`.
  - **Base de datos Supabase (`DB_SCHEMA=dev` únicamente):** actualizados `dev.world_config` (`main` → `Mundo de Kimawen (Pendiente de nombre)`) y `dev.world_regions` (`region-14`). Los schemas `develop` y `public` permanecen intactos hasta promoción explícita.

## 3. Test

- **Tests automatizados (`Set-Location backend; npm test`):** `3/3` suites · **`10/10` tests en verde** (verificando `data.service === 'kimawen-backend'` en `/`, `/api/health` y el adaptador `api/index.js`, además de todo el módulo `/api/world`).
- **Verificación de sintaxis (`Set-Location backend; npm run check`):** todos los módulos ESM de `src/` y `api/index.js` validados sin errores.
