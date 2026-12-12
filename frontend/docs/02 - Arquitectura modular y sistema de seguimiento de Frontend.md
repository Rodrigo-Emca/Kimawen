# 02 - Arquitectura modular y sistema de seguimiento de Frontend

- **Fecha:** 2026-12-03
- **Versión:** v0.1.0 *(rama `002-refactor-arquitectura-modular-y-documentacion`)*
- **Tipo:** Refactor

## 1. Problema / Mejora que dispara este desarrollo

Con la pantalla inicial de Kymos ya funcionando desde `#001`, el archivo `src/title-scene.ts` concentraba ~760 líneas y `src/` mantenía una estructura plana. Antes de sumar Three.js, autenticación con Supabase y sistemas jugables (granja, inventario, misiones, combate), era prioritario establecer una **arquitectura modular en archivos pequeños y aislados** y un **sistema formal de documentación y seguimiento** (tareas pendientes, bugs/errores, mejoras y guía de arquitectura) para evitar archivos extensos y regresiones al crecer el proyecto.

## 2. Solución / Desarrollo implementado

Se reorganizó `Kymos-Frontend/src/` en capas independientes con flujo unidireccional (`main.ts → ui/ & scenes/ → platform/ & core/ → config/`) y se completó el sistema de seguimiento en `docs/`:

- **Separación por capas en `src/`:**
  - `src/config/theme.ts` — paleta oficial *"Valle al Atardecer"*.
  - `src/core/types.ts` y `src/core/services/audio-settings.ts` — contratos puros y servicios sin dependencia del DOM.
  - `src/platform/fullscreen.ts` y `src/platform/touch-joystick.ts` — adaptadores Web, Mobile y Electron.
  - `src/scenes/title/` — la escena de inicio (~760 líneas) quedó dividida en 8 módulos pequeños y quirúrgicos (`index.ts`, `constants.ts`, `particles.ts`, `sky-layer.ts`, `landscape-layer.ts`, `props-layer.ts`, `cottage-layer.ts`, `foreground-layer.ts`).
  - `src/ui/title-menu/title-menu.controller.ts` — controlador aislado del menú inicial.
  - `src/styles/` — hojas divididas en `tokens.css`, `base.css` y `title-screen.css`.
  - `src/main.ts` — reducido a un ensamblador mínimo de 17 líneas.
- **Sistema de documentación y seguimiento (`docs/`):**
  - Creados `docs/README.md` (índice maestro), `docs/arquitectura-modular.md` (reglas de tamaño y mapa de carpetas), `docs/tareas-pendientes.md` (`T-001`–`T-007`) y `docs/bugs-y-errores.md` (`B-001`), complementando `docs/mejoras-e-issues.md`.
  - Actualizados `README.md` y la skill compartida `skills/crear-documentacion` con plantillas para tareas y bugs.

- **Archivos afectados:**
  - `src/main.ts`, `src/config/theme.ts`, `src/core/*`, `src/platform/*`, `src/scenes/title/*`, `src/ui/title-menu/*`, `src/styles/*` — nueva estructura modular en archivos pequeños.
  - `tests/*.test.ts` — rutas de importación actualizadas a la nueva estructura.
  - `docs/README.md`, `docs/arquitectura-modular.md`, `docs/tareas-pendientes.md`, `docs/bugs-y-errores.md`, `README.md`, `CHANGELOG.md` — documentación y tableros vivos.

## 3. Test

- **Tests automatizados (`npm test`):** ejecutados con Vitest; **4 archivos de prueba, 12/12 tests aprobados** (`873 ms`).
- **Compilación y tipado (`npm run build`):** `tsc --noEmit && vite build --base=./` completado sin errores (`17` módulos transformados en `312 ms`, bundle `dist/assets/*.js` de `22.98 kB`).
- **Verificación en vivo:** recarga en caliente de Vite activa en `http://localhost:5173/` sin errores de compilación.
