# Guía de Plataformas y Distribución: Navegador Web, Mobile y PC

Este documento concentra toda la lógica técnica, archivos involucrados y comandos necesarios para ejecutar, compilar y distribuir **Kymos-Frontend** en sus tres objetivos de plataforma: **Navegador Web**, **Dispositivos Móviles** y **PC (Windows x64 Portable e Instalador)**.

---

## 1. Aplicación para Navegador Web

### Arquitectura y archivos clave
* **Empaquetador:** Vite (`vite.tunnel.config.mjs` + `package.json`).
* **Punto de entrada:** `index.html` → `src/main.ts`.
* **Tipado:** `tsconfig.json` (TypeScript estricto `ES2022`).
* **Pantalla completa en escritorio:** `src/fullscreen.ts` envuelve la Fullscreen API (`toggleFullscreen()`, tecla `F` y botón en menú/HUD) preservando la proporción `800:540`.

### Comandos
```powershell
npm run dev       # Servidor de desarrollo con recarga en caliente
npm run build     # Validación de tipos (tsc --noEmit) + build estático en dist/ con rutas relativas (--base=./)
npm run preview   # Sirve el resultado de dist/ localmente
```

### Detalle clave de build
* `vite build --base=./` genera rutas relativas (`./assets/...`) dentro de `dist/index.html`. Esto permite desplegar `dist/` en cualquier subruta web **y** reutilizar exactamente el mismo build dentro de Electron vía `file://`.

---

## 2. Aplicación para Mobile (Web Responsive + Táctil)

### Arquitectura y archivos clave
* **Viewport y comportamiento táctil (`index.html`, `src/style.css`):**
  * Meta viewport con `viewport-fit=cover`, `user-scalable=no`, `apple-mobile-web-app-capable="yes"` y `theme-color`.
  * Bloqueo de gestos accidentales (`touch-action: none`, `overscroll-behavior: none`) sobre el área de juego y respeto por áreas seguras (`env(safe-area-inset-*)`).
  * Preservación de proporción del canvas (`aspect-ratio: 800 / 540`) usando `100dvh`.
* **Controles táctiles en 360° (`src/touch-joystick.ts`, `src/input.ts`):**
  * `computeJoystickState()` convierte el desplazamiento del pulgar en un vector analógico `[-1, 1]` con zona muerta suave (`14 %`).
  * `TouchJoystickController` soporta **joystick lateral dedicado** (`#mobile-touch-pad`, ubicado a la izquierda en modo horizontal) y **joystick flotante** al tocar directamente sobre la arena.
* **Orientación horizontal obligatoria y pantalla completa (`src/fullscreen.ts`, `index.html`, `src/game.ts`):**
  * `shouldPromptLandscape()` detecta dispositivos táctiles en orientación vertical y muestra `#rotate-overlay` (pausando automáticamente la partida si está activa mediante `pauseIfPlaying()`).
  * El botón de pantalla completa móvil intenta bloquear orientación horizontal con `screen.orientation.lock('landscape')` en navegadores compatibles.
* **Pruebas en teléfono real mediante túnel (`vite.tunnel.config.mjs`):**
  * Configura `server.host = true` y `server.allowedHosts = true` (y lo mismo en `preview`) para evitar bloqueos de hosts de Vite 6 al exponer el juego por **ngrok**, **Cloudflare Tunnel** o **VS Code Dev Tunnels**.

### Flujo de prueba en Mobile
1. Ejecutar `npm run dev` (o `npm run dev:tunnel`).
2. Abrir un túnel hacia el puerto de Vite (por ejemplo `ngrok http 5173` o `cloudflared tunnel --url http://localhost:5173`).
3. Abrir la URL HTTPS generada desde el teléfono y probar en orientación horizontal y pantalla completa.

---

## 3. Aplicación de Escritorio para PC (Windows x64: Portable + Instalador)

El cliente de PC envuelve el mismo build web (`dist/`) dentro de **Electron** generando siempre **dos distribuciones independientes** (ambas carpetas de salida están ignoradas en `.gitignore`):

1. **`PC-PORTABLE/Kymos v<version>/Kymos.exe`** — Carpeta autocontenida lista para descomprimir y ejecutar sin instalación.
2. **`PC-INSTALADOR/Kymos Setup <version>.exe`** — Instalador clásico NSIS en español con asistente paso a paso, elección de carpeta, accesos directos en Escritorio/Menú Inicio y desinstalador registrado en Windows.

### Archivos clave
* **`electron/main.cjs`:**
  * Crea la ventana `BrowserWindow` con aislamiento de seguridad (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`).
  * Habilita `autoplay-policy=no-user-gesture-required` para que la música arranque automáticamente en escritorio.
  * Soporta pantalla completa con `F11` (además de `F`) y carga `dist/index.html`.
* **`scripts/build-exe.mjs` (Portable):**
  * Lee `"version"` desde `package.json`.
  * Usa `@electron/packager` filtrando estrictamente `package.json`, `dist/` y `electron/`.
  * Usa `asar: false` para evitar bloqueos `EBUSY` en Windows durante inspección/empaquetado y limpia versiones portables anteriores.
* **`electron-builder.json` + `scripts/build-installer.mjs` (Instalador NSIS):**
  * Usa `electron-builder` en modo NSIS x64 (`oneClick: false`, `allowToChangeInstallationDirectory: true`, idioma español `es_ES` / `1034`).
  * Inyecta automáticamente `${version}` desde `package.json` en `Kymos Setup ${version}.exe`.
  * Desactiva auto-descubrimiento de certificados (`CSC_IDENTITY_AUTO_DISCOVERY=false`) para builds locales sin firma digital.

### Comandos
```powershell
npm run desktop:dev        # Compila dist/ y abre la ventana Electron en modo prueba
npm run build:pc:portable  # Genera solo PC-PORTABLE/Kymos v<version>/
npm run build:pc:installer # Genera solo PC-INSTALADOR/Kymos Setup <version>.exe
npm run build:pc           # Genera ambas distribuciones (Portable + Instalador)
```

### Relación con las skills del workspace
* Antes de compilar un release de PC, actualizar la versión con **`skills/gestionar-versiones/SKILL.md`**.
* Para automatizar la compilación completa y verificación de artefactos, usar **`skills/generar-ejecutable-pc/SKILL.md`**.
