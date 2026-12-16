# 06 - Autenticación Amplify Gen 3, Middleware API y Migración Players RLS

- **Fecha:** 16/12/2026
- **Rama:** `014-feature-auth-email-y-google`
- **Tareas asociadas:** `T-004` (Completada), `T-003` (Parcial · tabla `public.players` creada)

---

## 1. Objetivo
Configurar el bloque `backend.auth` nativo de **AWS Amplify Gen 3** para autenticación con **Email + Contraseña (verificación obligatoria)** y **Google OAuth 2.0**, crear la tabla `public.players` protegida con **Row Level Security**, e incorporar middleware de verificación de sesión/JWT en el servidor Node (`/api`).

---

## 2. Cambios realizados

### Infraestructura Amplify Gen 3 y Migración SQL
- Actualizado `amplify.jsonc` con `backend.auth` (`appName: "Kimawen"`, `emailAndPassword.requireEmailVerification: true`, `socialProviders.google` referenciando `${env:GOOGLE_CLIENT_SECRET}`, `trustedOrigins` de desarrollo local) y bloque independiente `env.production.backend.auth` sin `localhost`.
- Cargado el secreto `GOOGLE_CLIENT_SECRET` con `--scope BACKEND` en los entornos `preview` y `production` de AWS Amplify Gen 3 (sin exponer secretos en Git; copia local en `.secrets/client_secrets.env` ignorado por `.gitignore`).
- Creada migración `migrations/20261216150000_players_auth.sql`:
  - Tabla `public.players` con `id TEXT PRIMARY KEY DEFAULT auth.uid()`, `email`, `display_name`, `auth_provider` (`email` | `google`), `preferred_locale`, timestamps e índice en `LOWER(email)`.
  - RLS habilitado con 4 políticas independientes (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) usando `(SELECT auth.uid()) = id` y `GRANT` mínimos por columna para `authenticated`.

### Backend Node (`/api`)
- Instalado `@aws-amplifygen3/auth-js` en `backend/package.json`.
- Extendido `backend/src/config/index.js` con `config.amplifyAuth` (`AMPLIFY_BACKEND_URL`, `AMPLIFY_BACKEND_PUBLISHABLE_KEY`).
- Creado `backend/src/modules/auth/auth.middleware.js` (`createAmplifyAuthVerifier`, `requireAuth`, `extractBearerToken`, `normalizeAuthUser`) utilizando `createServerAuth` de `@aws-amplifygen3/auth-js/server` para cookies de sesión y validación contra `/auth/get-session` para tokens Bearer.
- Creado `backend/src/modules/auth/auth.service.js` (`createAmplifyAccountDeleter`, `isValidDeleteConfirmation`) que borra las filas del jugador en PostgreSQL (`player_world_discovery`, `players`) y elimina definitivamente el usuario, sesiones y cuentas vinculadas vía `createServerAdmin(...).deleteUser({ userId })`.
- Creado `backend/src/modules/auth/auth.routes.js`:
  - `GET /api/auth/status` (estado público sin exponer claves ni URLs internas).
  - `GET /api/me` (protegido con `requireAuth`, devuelve `200` con el usuario autenticado o `401`/`503`).
  - `DELETE /api/me` (protegido con `requireAuth`, exige confirmación `ELIMINAR`, elimina datos del jugador y cuenta en Amplify Auth).
- Registrado el módulo en `backend/src/app.js` y agregado a `npm --prefix backend run check`.

---

## 3. Validación
- `npm --prefix backend run check`: exit `0`.
- `npm --prefix backend test`: **18/18 pruebas en verde** (incluyendo 8 tests en `backend/tests/auth.test.js`).
