# 00 - Inicio del proyecto Frontend y migración de base multiplataforma

- **Fecha:** 2026-12-03
- **Versión:** v0.1.0
- **Tipo:** Inicio

## 1. Problema / Mejora que dispara este desarrollo

Al iniciar el proyecto **Kymos** con dos repositorios separados (`Kymos-Frontend` y `Kymos-Backend`), existía una tercera carpeta base con el prototipo inicial del videojuego que combinaba código cliente, empaquetado de escritorio, skills y documentación en un solo directorio. Era necesario migrar todo el código y la infraestructura de cliente a `Kymos-Frontend`, dejar su documentación incremental y control de versiones propios (`docs/` y `CHANGELOG.md`), y documentar formalmente la lógica multiplataforma para **Navegador Web**, **Mobile** y **PC (Portable e Instalador)**.

## 2. Solución / Desarrollo implementado

Se migró y adaptó a **Kymos** (`v0.1.0`) la estructura base del cliente en la rama sincronizada `feat/00-inicio-proyecto`:

- **Núcleo cliente y pruebas (`index.html`, `src/`, `tests/`, `tsconfig.json`):**
  - Código TypeScript + HTML5 Canvas a 60 FPS, menú principal, selección de personajes, audio procedural Web Audio API, enemigos, power-ups, récords locales, controles táctiles 360° y pantalla completa.
  - Suite completa de pruebas unitarias en Vitest (`11` archivos de test).
- **Infraestructura multiplataforma (`vite.tunnel.config.mjs`, `electron/`, `scripts/`, `electron-builder.json`, `package.json`):**
  - **Web:** `npm run dev`, `npm run build` (`tsc --noEmit && vite build --base=./`) y `npm run preview`.
  - **Mobile:** viewport táctil responsive, joystick lateral izquierdo en horizontal, aviso de rotación (`#rotate-overlay`), pantalla completa con bloqueo horizontal y soporte de túneles (`host: true`, `allowedHosts: true`).
  - **PC Windows x64:** ventana Electron (`electron/main.cjs`), empaquetado portable (`scripts/build-exe.mjs` → `PC-PORTABLE/Kymos v<version>/Kymos.exe`) e instalador NSIS en español (`scripts/build-installer.mjs` + `electron-builder.json` → `PC-INSTALADOR/Kymos Setup <version>.exe`).
- **Documentación, plataforma y versionado (`docs/`, `CHANGELOG.md`, `README.md`, `.gitignore`):**
  - Se creó la guía técnica completa de distribución en `docs/guia-plataformas-web-mobile-pc.md`.
  - Se inicializaron `docs/mejoras-e-issues.md`, `CHANGELOG.md` (`v0.1.0`, sincronizado en `MAJOR.MINOR` con `Kymos-Backend`) y `.gitignore` excluyendo `node_modules/`, `dist/`, `PC-PORTABLE/` y `PC-INSTALADOR/`.

- **Archivos afectados:**
  - `package.json`, `package-lock.json`, `tsconfig.json`, `.gitignore`, `README.md`, `CHANGELOG.md` — manifiestos, scripts y versionado `v0.1.0`.
  - `index.html`, `src/*`, `tests/*` — código base del cliente y suite Vitest.
  - `vite.tunnel.config.mjs`, `electron/main.cjs`, `electron-builder.json`, `scripts/build-exe.mjs`, `scripts/build-installer.mjs` — configuración Web, Mobile y PC (Portable + Instalador).
  - `docs/00 - Inicio del proyecto Frontend y migración de base multiplataforma.md`, `docs/guia-plataformas-web-mobile-pc.md`, `docs/mejoras-e-issues.md` — documentación inicial y backlog.

## 3. Test

- **Tests automatizados (`npm test`):** ejecutados con Vitest; **11 archivos de prueba, 42/42 tests aprobados** (`968 ms`).
- **Compilación y tipado (`npm run build`):** `tsc --noEmit && vite build --base=./` completado sin errores (`315 ms`); verificado que `dist/index.html` referencia `./assets/...` con rutas relativas compatibles con web y Electron.
- **Pruebas manuales:** no se generó el ejecutable `.exe` en este hito de configuración inicial; los scripts y configuraciones quedaron verificados y documentados para ejecutarse con `npm run build:pc` (skill `generar-ejecutable-pc`).
