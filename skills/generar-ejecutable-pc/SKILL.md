---
name: generar-ejecutable-pc
description: >-
  Compila y empaqueta el videojuego para PC (Windows x64) generando siempre dos
  carpetas de salida: PC-PORTABLE (ejecutable portable listo para abrir sin
  instalar) y PC-INSTALADOR (instalador clásico NSIS con selección de carpeta,
  acceso directo en el Escritorio y desinstalador). Usar esta skill cuando el
  usuario diga "Genera el ejecutable PC" o pida compilar/actualizar las versiones
  de escritorio del juego.
---

# Skill: Generar Ejecutable PC (Portable + Instalador)

Esta skill estandariza el empaquetado del videojuego web (Vite + TypeScript + HTML5 Canvas) en **dos distribuciones para Windows x64**:

1. **`frontend/PC-PORTABLE/`**: contiene la subcarpeta versionada `Kimawen v<version>/` con `Kimawen.exe` y su runtime embebido (`resources/app/` sin `.asar`, para evitar bloqueos `EBUSY` en Windows). No requiere instalación; el usuario abre la carpeta y hace doble clic en el `.exe`.
2. **`frontend/PC-INSTALADOR/`**: contiene el instalador clásico `Kimawen Setup <version>.exe` (NSIS en español) que muestra el asistente paso a paso, permite elegir carpeta de instalación, crea acceso directo en el Escritorio y en el Menú Inicio, y registra el desinstalador en Windows.

> **Directorio de trabajo:** todos los comandos de esta skill se ejecutan dentro de **`frontend/`** (o usando `npm --prefix frontend ...`). Consulta también `frontend/docs/guia-plataformas-web-mobile-pc.md`.

## Requisitos previos del proyecto

* El build web debe compilarse con rutas relativas (`vite build --base=./`) para que Electron cargue `dist/index.html` vía `file://`.
* `electron/main.cjs` debe mantener `app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')` para que la música arranque automáticamente en escritorio.
* `electron-builder.json` controla la configuración NSIS (`oneClick: false`, `allowToChangeInstallationDirectory: true`, `createDesktopShortcut: true`, `createStartMenuShortcut: true`, idioma español).

## Pasos

0. **Confirmar versión y disparador en pasajes a `main` (skills `gestionar-versiones` y `gestionar-repositorios`)**
   * Verificar `"version"` en `frontend/package.json`: `electron-builder.json` usa automáticamente `${version}` para nombrar `PC-INSTALADOR/Kimawen Setup <version>.exe`. Si corresponde un nuevo release (`patch`/`minor`/`major`), aplicar primero la skill `gestionar-versiones`.
   * Cada vez que se realice un pasaje **`develop` → `main`**, el asistente debe comprobar qué versión existe actualmente en `frontend/PC-PORTABLE/` y `frontend/PC-INSTALADOR/` y preguntar explícitamente al usuario si desea regenerar ambos binarios (indicando *"versión actual → nueva versión"*).

1. **Validar la lógica antes de empaquetar**
   * Ejecutar `npm test` y confirmar que todas las pruebas unitarias pasan.

2. **Compilar la versión web con rutas relativas**
   * Ejecutar `npm run build` (`tsc --noEmit && vite build --base=./`).
   * Verificar que `dist/index.html` referencia los assets con `./assets/...`.

3. **Generar ambas versiones de escritorio**
   * **Versión portable (`PC-PORTABLE/`):** ejecutar `node scripts/build-exe.mjs` (o `npm run build:pc:portable`).
   * **Versión con instalador completo (`PC-INSTALADOR/`):** ejecutar `node scripts/build-installer.mjs` (o `npm run build:pc:installer`).
   * Alternativamente, ejecutar todo en un paso con `npm run build:pc`.
   * *Nota de entorno:* en Windows sandbox, `vite build` y las descargas/empaquetado de Electron/NSIS pueden requerir ejecución fuera del sandbox por permisos de red o borrado/creación de carpetas.

4. **Verificar los artefactos generados**
   * Comprobar que existe `frontend/PC-PORTABLE/Kimawen v<version>/Kimawen.exe` y `frontend/PC-PORTABLE/Kimawen v<version>/resources/app/dist/index.html`.
   * Comprobar que existe `frontend/PC-INSTALADOR/Kimawen Setup <version>.exe`.
   * Reportar al usuario ambas rutas, tamaños aproximados y recordar que las carpetas `PC-PORTABLE/` y `PC-INSTALADOR/` están ignoradas en `.gitignore`.

## Consideraciones de distribución

* **Windows SmartScreen:** los ejecutables sin firma digital (*Code Signing Certificate*) pueden mostrar el aviso *"Windows protegió su PC"* al descargarse desde internet; en pruebas se ejecuta con *"Más información → Ejecutar de todas formas"*. Para distribución comercial se recomienda firmar los binarios o publicar en itch.io / Steam / Microsoft Store.
* **Ícono personalizado:** cuando se agregue un archivo `.ico`, configurarlo tanto en `scripts/build-exe.mjs` como en `electron-builder.json` y `electron/main.cjs`.
