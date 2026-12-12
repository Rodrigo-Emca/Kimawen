# 13 - Rebranding Completo de Kymos a Kimawen

- **Fecha:** 2026-12-12
- **Versión:** v0.2.1 *(rama `#013` en curso)*
- **Rama:** `013-mejora-rebranding-kymos-a-kimawen`
- **Tipo:** Mejora

## 1. Problema / Mejora que dispara este desarrollo

Tras la unificación del monorepo **Kimawen** (`frontend/`, `backend/` y `skills/`), toda la identidad visible del juego (pantalla inicial, título de ventana, libro «Guía del Viajero», notas de versión, correos, misiones, test del viajero, modales de ajustes y editor dev), así como el código fuente, clases CSS, empaquetado de PC (Electron/NSIS), claves de almacenamiento local y documentación operativa/skills aún conservaban el nombre anterior **Kymos**.

El objetivo de esta mejora `#013` es completar el rebranding integral de **Kymos → Kimawen** sin romper compatibilidad con partidas, ajustes ni mapas locales ya guardados por el desarrollador o jugadores de prueba.

## 2. Solución / Desarrollo implementado

Se migraron de forma coordinada todos los textos visibles, símbolos, clases CSS, scripts, manifiestos y pruebas del frontend, conservando lectura de respaldo (*fallback*) hacia claves y formatos previos (`kymos_*`, `kymos-map-v1`, `kymos-world-atlas-v1`) mientras todas las nuevas escrituras usan exclusivamente `kimawen_*` / `kimawen-*`.

- **Identidad visible e interfaz del juego:**
  - `frontend/index.html` — título `<title>Kimawen</title>`, `<h1 class="brand-title">Kimawen</h1>`, badge inicial y todos los `aria-label`.
  - `frontend/src/config/app-version.ts` y `frontend/src/config/release-notes.ts` — formato `Kimawen · vX.Y.Z` y textos de notas de versión actualizados.
  - `frontend/src/ui/title-menu/` (`settings-modal.ts`, `release-notes-modal.ts`, `new-adventure-confirm-modal.ts`, `title-menu.controller.ts`) y `frontend/src/styles/title-settings-modal.css` — textos visibles (`KIMAWEN · PREFERENCIAS`, `Kimawen vX.Y.Z`, regla de 1 partida) y migración de clases/IDs `.kymos-*` → `.kimawen-*`.
  - `frontend/src/ui/world/` (`game-menu-sections.ts`, `game-menu.view.ts`, `player-world-map.view.ts`, `world.view.ts`) y `frontend/src/core/world/` (`game-menu.ts`, `game-menu-quests.ts`, `map-loader.ts`) — sello de portada del libro (`KIMAWEN`), `COMPENDIO DE KIMAWEN`, misiones, correo de bienvenida y cargador del Atlas.
  - `frontend/src/core/characters/quiz-data.json` y `frontend/src/ui/dev-editor/*.ts` — textos del Test del Viajero y herramientas dev (`frontend/public/maps/`, `Kimawen-Backend`).
- **Código, símbolos, Electron y empaquetado PC:**
  - `frontend/package.json` y `frontend/package-lock.json` — paquete `kimawen-frontend`, descripción y autor `Kimawen`.
  - `frontend/electron-builder.json`, `frontend/electron/main.cjs`, `frontend/scripts/build-exe.mjs` — `appId: com.kimawen.game`, `productName: Kimawen`, `Kimawen.exe` y `Kimawen Setup ${version}.exe`.
  - `frontend/src/config/theme.ts` (`KIMAWEN_PALETTE`), `frontend/src/scenes/title/index.ts` (`KimawenTitleScene`), `frontend/src/main.ts`, `frontend/src/ui/common/` (`kimawen-global-fullscreen-btn`, `kimawen-screen-transition-curtain`).
  - `frontend/scripts/vite-dev-*.mjs`, `frontend/scripts/import-azgaar-map.mjs` y `frontend/public/` (`maps/index.json`, `maps/parcela-inicial-del-valle.json`, `world/world-atlas.json`) — actualizados a `kimawen-map-v1`, `kimawen-maps-index-v1` y `kimawen-world-atlas-v1`.
- **Compatibilidad retroactiva (*fallback* de lectura sin pérdida de datos):**
  - `frontend/src/core/characters/profile-storage.ts`, `name-registry.ts`, `frontend/src/core/services/` (`audio-settings.ts`, `camera-settings.ts`, `release-status.ts`, `title-menu-state.ts`, `world-ui-settings.ts`), `frontend/src/core/map-editor/` (`map-storage.ts`, `map-serializer.ts`, `types.ts`), `frontend/src/core/world-atlas/operations.ts` y `player-world-map.view.ts` — escriben bajo prefijo `kimawen_*` / `kimawen-*` y leen con respaldo desde las claves/formatos `kymos_*` previos si aún existen en el navegador o en archivos `.json` exportados.
- **Skills y documentación:**
  - Actualización integral de `skills/` (`gestionar-repositorios`, `gestionar-versiones`, `crear-documentacion`, `crear-recursos-mapa`, `generar-ejecutable-pc`) al monorepo **Kimawen** y a la numeración histórica correlativa desde `#013`.

## 3. Test

- **Tests automatizados (`Set-Location frontend; npm test`):** `17/17` archivos de prueba y **`128/128` tests en verde** (incluyendo pruebas nuevas de compatibilidad de lectura con claves legacy `kymos_audio_settings` y `kymos_active_character_v1`).
- **Compilación y tipado (`Set-Location frontend; npm run build`):** `tsc --noEmit && vite build --base=./` completado sin errores en `2.38s` (`dist_dev_files = 0`, sin chunks de Modo Desarrollador en `dist/`).
- **Auditoría de referencias (`git grep -in "kymos"`):** 0 referencias visibles o activas restantes en UI, código o empaquetado (solo constantes explícitas `LEGACY_*` de compatibilidad y referencias históricas).
