# 09 - UX Global Fullscreen, Ajustes Dev y Menú General «Guía del Viajero»

**Fecha:** 09/12/2026  
**Rama:** `009-mejora-ux-global-y-menu-general` *(nacida desde `#008` en espejo en ambos repositorios)*

---

## Contexto y Objetivo
Con el Mapa del Mundo inmersivo (`#008`) validado en navegador, esta mejora aborda tres frentes visuales y de experiencia de usuario clave para Web y Móvil:
1. **`T-035` — Botón Global de Pantalla Completa (`⛶`):** presencia uniforme en la esquina superior derecha de **todas** las pantallas (pantalla inicial, Test del Viajero, Creador de Personaje, mundo jugable, Guía del Viajero, Mapa del Mundo y vistas Dev) sin colisiones.
2. **`T-036` — Limpieza del Menú Inicial (`⚙ Ajustes`):** retirar `🛠 Desarrollador` de la barra superior y alojarlo dentro de un panel real de **`⚙ Ajustes`** inyectado estrictamente bajo `import.meta.env.DEV` (cero rastros en compilaciones de Producción).
3. **`T-037` — Menú General In-Game («Guía del Viajero»):** unificar todas las pantallas de partida bajo un libro antiguo inmersivo a pantalla completa inspirado en *Hogwarts Legacy* en clave **Soft Pixel Art**, integrando nativamente el Mapa del Mundo (`M`), Equipo/Perfil (`P`), Inventario (`I`), Actividades, Colecciones, Desafíos, Misiones (`J`), Correo y Ajustes (`Esc`).

---

## Cambios Implementados (`Kymos-Frontend`)

### 1. Botón Global de Pantalla Completa (`T-035`)
* **[`src/ui/common/global-fullscreen-button.ts`](../src/ui/common/global-fullscreen-button.ts) y [`src/styles/base.css`](../src/styles/base.css):**
  * Componente único montado en `document.body` (`z-index: 900`, `40×40px`, esquina superior derecha con `safe-area-inset`), con icono pixel-art dinámico (entrar/salir), estado visual activo y atajo global **`F`** (ignorado al escribir en inputs/textarea/select).
  * En dispositivos táctiles solicita `preferLandscape: true` al entrar en pantalla completa.
  * Eliminados los botones duplicados de pantalla completa en `index.html` y `WorldView`, y ajustados márgenes derechos en `.world-hud-actions`, `.pmap-top-right-bar`, `.cc-header`, `.quiz-header`, `.dev-topbar` y `.dev-chars-topbar` para evitar cualquier solapamiento.

### 2. Panel de Ajustes en Pantalla Inicial y Aislamiento Dev (`T-036`)
* **[`src/ui/title-menu/settings-modal.ts`](../src/ui/title-menu/settings-modal.ts) y [`src/styles/title-settings-modal.css`](../src/styles/title-settings-modal.css):**
  * Al pulsar **`⚙ Ajustes`** en la pantalla inicial se abre un modal cálido con sliders de **Audio** (`AudioSettingsStore`), **Cámara y HUD** (`CameraSettingsStore` + `WorldUiSettingsStore`) y control rápido de **Pantalla Completa**.
  * La tarjeta **«🛠 Modo Desarrollador (Solo local DEV)»** solo se renderiza cuando `src/main.ts` inyecta el callback `onOpenDevMode` dentro de `if (import.meta.env.DEV)`.
  * Retirado `#btn-dev-mode` de `index.html`; verificado en `npm run build` con **`dist_dev_count = 0`**.

### 3. Menú General In-Game («Guía del Viajero», `T-037`)
* **[`src/core/world/game-menu.ts`](../src/core/world/game-menu.ts):** núcleo puro (sin DOM) con las 9 secciones ordenadas (`GAME_MENU_SECTIONS`), navegación circular (`cycleGameMenuSection` para `Q`/`E`) y cálculo en vivo de progreso (`computeGuideProgress` para Desafíos `%`, Colecciones, Misiones y Correo personalizado).
* **[`src/ui/world/game-menu-sections.ts`](../src/ui/world/game-menu-sections.ts), [`src/ui/world/game-menu.view.ts`](../src/ui/world/game-menu.view.ts) y [`src/styles/game-menu.css`](../src/styles/game-menu.css):**
  * **Portada Radial en cuero antiguo (`Esc` / botón `📖`):** tapa de cuero con rayos dorados, medallón central de Kymos, placa superior con retrato y nombre del viajero y **9 nodos romboidales** adaptables a móvil.
  * **Libro abierto con barra superior (`[Portada] [Q] 9 pestañas [E] [✕]`):**
    * **Equipo (`P`)** e **Inventario (`I`):** Paper-Doll completo y Bolsa sincronizados en tiempo real con el `PlayerProfileDrawer` rápido.
    * **Actividades** y **Colecciones:** tarjetas iluminadas verticales inspiradas en el manuscrito de referencia con bonus y conteos reales.
    * **Desafíos**, **Misiones (`J`)** y **Correo del Valle:** progreso en vivo, encargos narrativos y cartas personalizadas al nombre y especie del personaje.
    * **Mapa (`M`):** integración nativa embebida (`embeddedInMenu: true`) de `PlayerWorldMapModal` sin perder la niebla, los 25 marcadores ni el toggle Dev.
    * **Ajustes:** reemplaza el antiguo modal de pausa unificando selector de escenario, cámara, audio y regreso a la pantalla inicial.

---

## Verificación y Calidad
* **`npm test`:** `15/15` archivos · **`111/111` tests en verde** (incluyendo nueva suite `tests/game-menu.test.ts`).
* **`npm run build`:** TypeScript + Vite limpios (`dist_dev_count = 0`, cero chunks de desarrollo en Producción).
