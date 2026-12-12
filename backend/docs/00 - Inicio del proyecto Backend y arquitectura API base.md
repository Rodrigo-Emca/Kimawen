# 00 - Inicio del proyecto Backend y arquitectura API base

- **Fecha:** 2026-12-03
- **Versión:** v0.1.0
- **Tipo:** Inicio

## 1. Problema / Mejora que dispara este desarrollo

Al separar el proyecto **Kymos** en dos repositorios independientes (`Kymos-Frontend` y `Kymos-Backend`), el prototipo base anterior solo contenía código cliente sin una capa de servidor dedicada. Para trabajar ambos repositorios de forma sincronizada desde el inicio —siguiendo el principio de separación cliente-servidor y manteniendo documentación incremental y versionado SemVer en cada repositorio— era necesario inicializar la estructura base de `Kymos-Backend` dentro de la rama `feat/00-inicio-proyecto`.

## 2. Solución / Desarrollo implementado

Se creó la estructura inicial desacoplada de **Kymos-Backend** (`v0.1.0`) sobre Node.js 20+ (ESM sin dependencias externas iniciales):

- **Configuración y fuente de verdad de versión (`src/config.js`, `package.json`):**
  - Lee `"version"` directamente desde `package.json` (`0.1.0`, sincronizada en `MAJOR.MINOR` con `Kymos-Frontend`) y carga variables de entorno `HOST`, `PORT` y `CORS_ORIGIN`.
- **Lógica de dominio de récords (`src/records-service.js`):**
  - Extrae y centraliza en el servidor la validación (`validateWinRecordInput`), comparación (`compareWinRecords`) y mantenimiento del ranking Top 5 (`RecordsService`) originalmente presentes solo en el cliente.
- **Servidor HTTP base (`src/server.js`, `src/index.js`):**
  - Factory desacoplada `createAppServer()` sobre `node:http` con cabeceras CORS, límite de cuerpo JSON (`16 KB`) y endpoints `GET /api/health`, `GET /api/records` y `POST /api/records`.
- **Documentación, versionado y pruebas (`docs/`, `CHANGELOG.md`, `README.md`, `tests/`):**
  - Se inicializaron `docs/mejoras-e-issues.md`, `CHANGELOG.md` (`v0.1.0`), `.gitignore` y la suite de pruebas nativas con `node --test`.

- **Archivos afectados:**
  - `package.json`, `.gitignore`, `README.md`, `CHANGELOG.md` — configuración del repositorio, scripts y versionado `v0.1.0`.
  - `src/config.js`, `src/records-service.js`, `src/server.js`, `src/index.js` — núcleo del servidor HTTP y servicio de récords.
  - `tests/records-service.test.js`, `tests/server.test.js` — pruebas unitarias y de integración HTTP.
  - `docs/00 - Inicio del proyecto Backend y arquitectura API base.md`, `docs/mejoras-e-issues.md` — documentación inicial y backlog de backend.

## 3. Test

- **Verificación de sintaxis (`npm run check`):** ejecutado `node --check` sobre `src/config.js`, `src/records-service.js`, `src/server.js` y `src/index.js`; aprobado sin errores.
- **Tests automatizados (`npm test`):** ejecutado `node --test tests`; **3 suites, 8/8 tests aprobados** (`210 ms`), validando normalización de récords, ordenamiento del Top 5, `GET /api/health`, `POST /api/records`, `GET /api/records`, error `400` ante payload inválido y `404` en rutas desconocidas.
- **Pruebas manuales:** no requeridas adicionalmente al cubrirse el ciclo HTTP real sobre puerto efímero en `tests/server.test.js`.
