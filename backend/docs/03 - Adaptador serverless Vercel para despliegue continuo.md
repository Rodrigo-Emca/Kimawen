# 03 - Adaptador serverless Vercel para despliegue continuo

- **Rama:** `007-chore-adaptador-vercel-backend`
- **Fecha:** 07/12/2026
- **Objetivo:** Habilitar el despliegue continuo de `Kymos-Backend` en **Vercel** escuchando desde `main` sin modificar el flujo local (`npm run dev` / `npm start`) ni añadir dependencias externas.

## Cambios realizados
- **`src/app.js`:** se extrajo `createRequestHandler()` para reutilizar el mismo `Router`, CORS y manejo de errores tanto en `http.createServer` local como en entornos serverless.
- **`src/modules/health/health.routes.js`:** se añadió `GET /` informando servicio, versión y endpoints activos (`/api/health`).
- **`src/http/responses.js`:** `readJsonBody(req)` ahora soporta de forma transparente cuerpos ya parseados por runtimes serverless (`req.body`) además del stream nativo de Node.
- **`api/index.js` y `vercel.json`:** punto de entrada serverless de Vercel con *rewrite* `/(.*)` → `/api/index.js`.
- **`tests/server.test.js` y `package.json`:** se añadió verificación sintáctica de `api/index.js` y pruebas de `GET /` y del handler serverless.

## Variables de entorno recomendadas en Vercel (Producción `main`)
- `NODE_ENV=production`
- `CORS_ORIGIN=https://kymos-valley.vercel.app`
- `DB_SCHEMA=public` *(en Preview/`develop`: `DB_SCHEMA=develop`)*
- *(Más adelante, al activar Supabase: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `DATABASE_URL`)*
