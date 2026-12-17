# 20 - Atajo del Libro en Pantalla Completa (`B-009`) y Reglas de Release en Skills

- **Fecha:** 2026-12-16
- **Rama:** `020-bugfix-atajo-libro-pantalla-completa`
- **Versión objetivo:** `v0.4.1` *(PATCH)*

## Resumen

Se resolvió el bug **`B-009`** (conflicto de `Esc` en Pantalla Completa al abrir/cerrar la Guía del Viajero desde navegador web) mediante una solución combinada que funciona en **100 % de los navegadores y en PC Electron**, además de eliminar un listener duplicado de la tecla `F` en partida e incorporar las nuevas reglas operativas de limpieza de AWS Preview y actualización de ejecutables PC en las skills del repositorio.

## Cambios principales

- **`src/platform/fullscreen.ts` y `src/ui/common/global-fullscreen-button.ts`:**
  - Agregados `isEscapeKeyLockSupported()`, `lockEscapeKeyForFullscreen()` y `unlockEscapeKeyForFullscreen()` usando la **Keyboard Lock API** (`navigator.keyboard.lock(['Escape'])`).
  - Al entrar en Pantalla Completa (y al recuperar el foco de la ventana), un **toque corto de `Esc`** abre/cierra el libro sin abandonar Pantalla Completa en Chrome, Edge, Brave, Opera y Electron; para salir de Pantalla Completa por teclado se mantiene pulsado `Esc` (~1 s) o se presiona **`F` / `⛶`**.
  - Actualizado el tooltip del botón `⛶` activo indicando *«F o mantener Esc»* cuando el navegador soporta Keyboard Lock, y añadido un aviso breve anclado justo debajo del botón `⛶` (esquina superior derecha, sin solaparse con el cartel nativo central del navegador) al activar Pantalla Completa: *«Esc o Tab para abrir el libro · Esc mantenido o F para salir de pantalla completa»*.
- **`src/core/world/game-menu.ts`, `src/scenes/world/world-viewport.ts`, `src/ui/world/world.view.ts` y `src/ui/world/game-menu-sections.ts`:**
  - Agregado el helper puro `resolveBookToggleKey()` habilitando **`Tab`** como atajo universal dedicado del Libro en todos los navegadores (incluidos Firefox y Safari) y preservando **`Esc`** con filtro `!event.repeat` para evitar parpadeos al mantener pulsado `Esc`.
  - Protegido contra interferencias con campos de texto (`INPUT`/`TEXTAREA`/`SELECT`/`contentEditable`) y modales activos (`AccountModal`, `ConnectionHealthModal`, `AuthRequiredToSaveModal`).
  - Eliminado el manejador duplicado de `KeyF` en `WorldViewport` (ahora gestionado únicamente por `mountGlobalFullscreenButton()`).
  - Actualizadas las pistas visuales en HUD (`📖` y barra inferior) y Guía del Viajero (`✕` y pie de portada) a **`Tab` / `Esc`**.
- **Skills (`skills/`):**
  - Actualizadas `gestionar-repositorios`, `gestionar-versiones`, `generar-ejecutable-pc` y `referencia-comandos.md` para limpiar Preview Environments residuales de AWS en cada pasaje a `develop` y preguntar siempre si actualizar PC Portable/Instalador (mostrando `versión actual → destino`) en cada pasaje `develop → main`.

## Verificación

- `npm --prefix frontend test`: **172 / 172 tests aprobados** (`24 / 24` archivos, incluyendo nuevos casos de regresión en `tests/fullscreen.test.ts` y `tests/game-menu.test.ts`).
- `npm --prefix frontend run build`: compilación limpia sin errores (`3.22s`, `dev_chunks=0`).
