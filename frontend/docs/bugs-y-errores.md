# Registro de Bugs y Errores — Kymos Frontend

Historial vivo de errores detectados en **Kymos-Frontend**, su causa raíz, solución aplicada y validación de regresión. Numeración correlativa `B-001`, `B-002`...

## Resumen rápido

| ID | Bug / Error | Severidad | Estado | Rama de corrección |
| :-: | :--- | :---: | :--- | :---: |
| B-001 | `tests/audio-settings.test.ts` falló tras eliminar `src/records.ts` y renombrar la clave de storage | Media | Resuelto (03/12/2026) | `#001` |
| B-002 | Terrenos *seamless* renderizados en negro en WebGL2 tras cambiar tamaño de `CanvasTexture` | Alta | Resuelto (03/12/2026) | `#004` |
| B-003 | Cambios consecutivos en el Editor de Mapas no se veían en escena hasta usar Deshacer/Rehacer | Alta | Resuelto (05/12/2026) | `#004` |
| B-004 | Pestañas del panel lateral del Editor del Mundo (`Regiones / Pueblos / Cont. / Rutas / Planos`) se solapan horizontalmente | Baja | Resuelto (09/12/2026) | `#008` |
| B-005 | Botón `✕` de cierre en la barra superior de la Guía del Viajero tiene distinto tamaño que el botón global Fullscreen (`⛶`) a su lado | Baja | Resuelto (11/12/2026) | `#012` |
| B-006 | Indicador de versión del menú principal quedó fijo en `v0.1.0` tras subir a `v0.2.0` | Media | Resuelto (11/12/2026) | `#012` |
| B-007 | Abrir Condiciones del Servicio / Política de Privacidad desde Cuenta y pulsar «Volver» regresaba a la pantalla inicial perdiendo los datos escritos | Media | Resuelto (16/12/2026) | `#015` |
| B-008 | Scroll vertical innecesario en el modal de `⚙ Ajustes` cortando la sección Pantalla | Baja | Resuelto (16/12/2026) | `#016` |
| B-009 | Conflicto de la tecla `Esc` en Pantalla Completa (sale de fullscreen en navegador al intentar abrir/cerrar el libro) | Alta | Resuelto (16/12/2026) | `#020` |
| B-010 | Cultivos maduros tras pausa/foco quedaban con visual de brote hasta cosechar uno | Media | Resuelto (17/12/2026) | `#021` |
| B-011 | Área clicable del personaje demasiado grande bloqueando clics en celdas de cultivo adyacentes | Media | Resuelto (17/12/2026) | `#021` |

---

### B-001 - `tests/audio-settings.test.ts` falló tras eliminar `src/records.ts` y renombrar la clave de storage

- **Severidad:** Media
- **Estado:** Resuelto el 03/12/2026 en `#001` (`001-inicio-de-proyecto`)
- **Módulo afectado:** `src/core/services/audio-settings.ts`, `tests/audio-settings.test.ts`

#### 1. Síntoma y pasos para reproducir
Al ejecutar `npm test` y `npm run build` tras limpiar el prototipo anterior, TypeScript reportó `TS2307: Cannot find module '../src/records'` y el test de carga de JSON corrupto esperaba la clave antigua `videojuego_2d_audio_settings`.

#### 2. Causa raíz
`audio-settings.ts` y su test tenían acoplamiento al módulo eliminado `records.ts` (por el tipo `StorageLike`) y a la clave de almacenamiento del prototipo previo.

#### 3. Solución y verificación de regresión
Se centralizó `StorageLike` en `src/core/types.ts`, se actualizó la clave a `kymos_audio_settings` en el servicio y en el test, y se validó con `npm test` (12/12 aprobados) y `npm run build`.

---

### B-002 - Terrenos *seamless* renderizados en negro en WebGL2 tras cambiar tamaño de `CanvasTexture`

- **Severidad:** Alta
- **Estado:** Resuelto el 03/12/2026 en `#004` (`004-feature-biblioteca-recursos-y-editor-mapas`, commit `2f44113`)
- **Módulo afectado:** `src/scenes/editor/texture-cache.ts`, `src/scenes/editor/terrain-mesh.ts`

#### 1. Síntoma y pasos para reproducir
Al introducir la síntesis *seamless* de texturas de terreno en `EditorTextureCache.getSeamlessTerrainTexture()`, toda la superficie del mapa aparecía completamente negra en el navegador al abrir `/#dev`.

#### 2. Causa raíz
Se creaba un `<canvas>` placeholder de `4×4` transparente (`rgba(0,0,0,0)`) y al terminar `img.onload` se reemplazaba `texture.image` por un nuevo canvas de `256×256`. En WebGL2 (Three.js moderno), una textura con mipmaps ya inicializada con `texStorage2D` a `4×4` es inmutable en dimensiones y falla al intentar actualizarla con otra resolución.

#### 3. Solución y verificación de regresión
Se inicializa cada `<canvas>` directamente en **`256×256`** pre-rellenado con el `colorHint` cálido del terreno, y `paintSeamlessIntoCanvas()` dibuja sobre ese mismo canvas antes de marcar `texture.needsUpdate = true` (`texSubImage2D`). Validado en navegador, `npm test` (28/28) y `npm run build`.

---

### B-003 - Cambios consecutivos en el Editor de Mapas no se veían en escena hasta usar Deshacer/Rehacer

- **Severidad:** Alta
- **Estado:** Resuelto el 05/12/2026 en `#004` (`004-feature-biblioteca-recursos-y-editor-mapas`)
- **Módulo afectado:** `src/scenes/editor/editor-viewport.ts`, `src/ui/dev-editor/dev-editor.view.ts`, `src/ui/dev-editor/editor-state.ts`

#### 1. Síntoma y pasos para reproducir
Al colocar varios árboles o pintar terreno en trazos consecutivos dentro del Editor (`/ #dev`), el primer intento se dibujaba correctamente, pero los intentos siguientes no aparecían en el mapa 3D aunque los botones Deshacer/Rehacer se habilitaban. Al pulsar Deshacer y luego Rehacer, todos los cambios aparecían de golpe.

#### 2. Causa raíz
Al finalizar el primer trazo, `MapEditorState.commitStroke()` hacía `this.workingMap = this.history.current()`, generando un nuevo clon de `MapDocument`. Sin embargo, `MapEditorViewport` conservaba la referencia al mapa anterior (`this.map`) y `refreshTerrain()` / `refreshObjects()` reconstruían las mallas leyendo esa referencia desactualizada hasta que `Undo`/`Redo` invocaba `viewport.setMap()`.

#### 3. Solución y verificación de regresión
Se añadió `MapEditorViewport.syncMap(map)` y parámetros `map` opcionales en `refreshTerrain(map)` y `refreshObjects(map)`, pasando siempre `this.state.getMap()` desde `DevEditorView` tanto durante el trazo como al hacer `commitStroke()`. Validado en navegador y cubierto con prueba de regresión en `tests/editor-state.test.ts` (`npm test`: 32/32 aprobados).

---

### B-004 - Pestañas del panel lateral del Editor del Mundo (`Regiones / Pueblos / Cont. / Rutas / Planos`) se solapan horizontalmente

- **Severidad:** Baja *(UI solo-dev)*
- **Estado:** Resuelto el 09/12/2026 en `#008` (`008-feature-editor-y-mapa-del-mundo`)
- **Módulo afectado:** `src/styles/dev-world.css`

#### 1. Síntoma y pasos para reproducir
Al abrir `#dev-world`, las 5 pestañas del panel izquierdo (`Regiones`, `Pueblos`, `Cont.`, `Rutas`, `Planos`) exceden el ancho fijo de la columna y el texto de `Regiones` se superpone sobre `Pueblos` (`referencias/Test/Corregir botones.png`).

#### 2. Causa raíz
`.dev-world-tabs` utilizaba `grid-template-columns: repeat(5, minmax(0, 1fr))` dentro de una columna de `270px`, dejando solo `~41px` por botón frente a etiquetas como `Regiones` (`~56px`).

#### 3. Solución y verificación de regresión
Se cambió `.dev-world-tabs` a `display: flex; flex-wrap: wrap; gap: 5px;` con `.dev-world-tab { flex: 1 1 auto; min-width: max-content; white-space: nowrap; }` y se amplió ligeramente la columna izquierda a `286px`. Validado con `npm test` (`108/108`) y `npm run build`.

---

### B-005 - Botón `✕` de cierre en la barra superior de la Guía del Viajero tiene distinto tamaño que el botón global Fullscreen (`⛶`)

- **Severidad:** Baja *(UI / consistencia visual)*
- **Estado:** Resuelto el 11/12/2026 en `#012` (`012-bugfix-menu-principal-version-y-libro`)
- **Módulo afectado:** `src/styles/game-menu.css` (`.gmenu-top-close-btn`, `.gmenu-topbar`), `src/styles/base.css` (`.global-fullscreen-btn`)

#### 1. Síntoma y pasos para reproducir
Al abrir la Guía del Viajero en partida (`referencias/Test/Bugs/Captura de pantalla 2026-12-11 231241.png`), el botón `✕` en la esquina superior derecha de la barra del libro mide `36×36px`, viéndose más pequeño y ligeramente desalineado respecto al botón global de Pantalla Completa (`40×40px`) ubicado inmediatamente a su derecha.

#### 2. Causa raíz
`.gmenu-top-close-btn` definía `width: 36px; height: 36px; border-radius: 9px;` mientras que `.global-fullscreen-btn` usa `width: 40px; height: 40px; border-radius: 11px;`.

#### 3. Solución y verificación de regresión
Se igualaron las dimensiones (`40×40px`), radio de borde (`11px`), estilo visual y padding vertical de `.gmenu-topbar` (`12px`, `min-height: 64px`) para alinear al píxel `.gmenu-top-close-btn` (y el nuevo botón «Salir de la partida») con `.global-fullscreen-btn`. Validado con `npm test` (`127/127`) y `npm run build` (`dist_dev_files=0`).

---

### B-006 - Indicador de versión del menú principal quedó fijo en `v0.1.0` tras subir a `v0.2.0`

- **Severidad:** Media *(coherencia de release y versionado)*
- **Estado:** Resuelto el 11/12/2026 en `#012` (`012-bugfix-menu-principal-version-y-libro`)
- **Módulo afectado:** `src/config/app-version.ts`, `index.html`, `src/main.ts`, `src/ui/title-menu/title-menu.controller.ts`

#### 1. Síntoma y pasos para reproducir
Tras promover y publicar la versión `v0.2.0` en `main` (`referencias/Test/Bugs/Captura de pantalla 2026-12-11 231347.png`), el chip superior izquierdo de la pantalla inicial continuaba mostrando `Kymos · v0.1.0` (y el toast `Acerca` también tenía `v0.1.0` fijo).

#### 2. Causa raíz
El texto `v0.1.0` había sido escrito de forma estática en `index.html` y `title-menu.controller.ts` en lugar de leerse automáticamente desde `package.json`.

#### 3. Solución y verificación de regresión
Se creó `src/config/app-version.ts` importando `package.json` (`APP_VERSION` + `formatAppVersionLabel()`) e inyectándolo automáticamente en el badge superior (`#app-version-label`), el toast `Acerca` y el sistema de Notas de la Versión. Cubierto con pruebas de regresión en `tests/release-status.test.ts` (`127/127` aprobados) y `npm run build` limpio.

---

### B-007 - Abrir Condiciones del Servicio / Política de Privacidad desde Cuenta regresaba a la pantalla inicial y perdía los datos escritos

- **Severidad:** Media *(UX / pérdida de formulario)*
- **Estado:** Resuelto el 16/12/2026 en `#015` (`015-bugfix-modal-legal-cuenta`)
- **Módulo afectado:** `src/ui/title-menu/account-modal.ts`, `src/ui/title-menu/legal-document-modal.ts`, `src/config/legal-documents.ts`, `src/styles/account-modal.css`, `public/privacidad.html`, `public/terminos.html`, `src/main.ts`

#### 1. Síntoma y pasos para reproducir
Al abrir **Cuenta · Google / Email**, comenzar a escribir datos en *Iniciar sesión* o *Crear cuenta*, abrir **Condiciones del Servicio** o **Política de Privacidad** y pulsar **«← Volver a Kimawen»**, el navegador regresaba a la pantalla inicial cerrando el modal de Cuenta y descartando lo escrito.

#### 2. Causa raíz
Los enlaces legales navegaban directamente a páginas estáticas (`./terminos.html` y `./privacidad.html`) cuyo botón de retorno apuntaba a `./` (pantalla inicial sin estado de modal).

#### 3. Solución y verificación de regresión
1. Se creó `LegalDocumentModal` (`src/ui/title-menu/legal-document-modal.ts`) con contenido compartido (`src/config/legal-documents.ts`) que se abre **encima** de `AccountModal` sin desmontarlo ni re-renderizar sus campos (`← Volver a Cuenta` y `Esc` cierran solo el sub-modal legal conservando intacto todo lo escrito en el formulario).
2. En las páginas públicas independientes (`public/privacidad.html` y `public/terminos.html`, necesarias para Google Auth Platform) se actualizó el botón de retorno a `./?auth_action=open-account`, manejado en `src/main.ts` mediante `shouldOpenAccountModalFromSearch()` para reabrir automáticamente el modal de Cuenta.
3. Validado con pruebas unitarias en `tests/auth-service.test.ts` y `npm run build` limpio.

---

### B-008 - Scroll vertical innecesario en el modal de `⚙ Ajustes` cortando la sección Pantalla

- **Severidad:** Baja *(UI / usabilidad)*
- **Estado:** Resuelto el 16/12/2026 en `#016` (`016-mejora-ajustes-y-centro-desarrollador`)
- **Módulo afectado:** `src/ui/title-menu/settings-modal.ts`, `src/styles/title-settings-modal.css`

#### 1. Síntoma y pasos para reproducir
Al abrir `⚙ Ajustes` desde el menú inicial (tanto en `develop`/Producción como en entorno local DEV), el contenedor `.kimawen-settings-card` mostraba una barra de desplazamiento vertical nativa cortando parte de la sección **Pantalla** (`referencias/05-test-y-bugs/bugs/Corregir scroll vertical.png`).

#### 2. Causa raíz
`.kimawen-settings-card` tenía una altura máxima fija reducida (`max-height: min(86vh, 690px)`) mientras que las secciones de Audio (2 filas apiladas), Cámara y HUD (3 filas + toggle) y Pantalla (título + botón en bloque) superaban ~700px de altura total.

#### 3. Solución y verificación de regresión
1. Se amplió `max-height` a `min(94vh, 840px)` y el ancho de preferencias (`kimawen-settings-card--preferences`) a `min(556px, 94vw)`.
2. Se reorganizó **Audio** en grilla de 2 columnas en escritorio (apilada en móviles `<= 480px`), **Pantalla** en una fila compacta horizontal (`🖥 Pantalla · Atajo: F` + botón) y se ajustó el ritmo vertical de encabezados y paddings.
3. Se añadió estilizado sutil de scrollbar oscuro/dorado solo como respaldo para pantallas muy pequeñas. Validado con `npm --prefix frontend test` (`152/152`) y `npm --prefix frontend run build`.

---

### B-009 - Conflicto de la tecla `Esc` en Pantalla Completa (sale de fullscreen al abrir/cerrar la Guía del Viajero)

- **Severidad:** Alta *(UX / atajo de uso muy frecuente en partida)*
- **Estado:** Resuelto el 16/12/2026 en `#020` (`020-bugfix-atajo-libro-pantalla-completa`)
- **Módulo afectado:** `src/platform/fullscreen.ts`, `src/ui/common/global-fullscreen-button.ts`, `src/core/world/game-menu.ts`, `src/scenes/world/world-viewport.ts`, `src/ui/world/world.view.ts`, `src/ui/world/game-menu-sections.ts`

#### 1. Síntoma y pasos para reproducir
Al jugar en **Pantalla Completa (`⛶` / `F`)** desde navegador web y presionar **`Esc`** para abrir o cerrar el libro (**Guía del Viajero**), el navegador interceptaba `Esc` para abandonar el modo Pantalla Completa.

#### 2. Causa raíz
Por seguridad de la Fullscreen API de los navegadores web, la tecla `Esc` fuerza la salida de Pantalla Completa a nivel del navegador salvo que la app solicite **Keyboard Lock** (`navigator.keyboard.lock(['Escape'])`, soportado en Chromium/Edge/Electron) o brinde un atajo dedicado adicional compatible con todos los navegadores (Firefox, Safari, etc.). Además, `WorldViewport` tenía un manejador duplicado de `KeyF` que colisionaba con `mountGlobalFullscreenButton()`.

#### 3. Solución y verificación de regresión
1. **Keyboard Lock automático en Pantalla Completa (`src/platform/fullscreen.ts`, `src/ui/common/global-fullscreen-button.ts`):** al entrar en Pantalla Completa (y al recuperar el foco de la ventana), se solicita `navigator.keyboard.lock(['Escape'])` en navegadores compatibles (Chrome, Edge, Brave, Opera, Electron) y se libera con `unlock()` al salir. Así, un **toque corto de `Esc`** abre/cierra el libro sin salir de Pantalla Completa, mientras que **mantener pulsado `Esc`** o pulsar **`F` / `⛶`** sale limpiamente (se ignora `event.repeat` para evitar parpadeos al mantener `Esc`).
2. **Atajo dedicado universal `Tab` (`src/core/world/game-menu.ts`, `src/ui/world/world.view.ts`):** se incorporó `resolveBookToggleKey()` habilitando **`Tab`** para abrir y cerrar la Guía del Viajero en 100 % de los navegadores (incluidos Firefox y Safari) sin abandonar nunca Pantalla Completa, respetando entradas de texto (`INPUT`/`TEXTAREA`/`SELECT`/`contentEditable`) y modales externos (`AccountModal`, `ConnectionHealthModal`, `AuthRequiredToSaveModal`).
3. **Limpieza y pistas UI:** se eliminó el listener duplicado de `KeyF` en `WorldViewport` y se actualizaron los tooltips y ayudas visibles en HUD y Libro a **`Tab` / `Esc`** (y en `⛶` activo a *«F o mantener Esc»* cuando aplica).
4. **Validación:** nuevas pruebas unitarias en `tests/fullscreen.test.ts` y `tests/game-menu.test.ts` (`172/172` tests en verde) + `npm run build` limpio (`dev_chunks=0`).

---

### B-010 - Cultivos maduros tras pausa o cambio de ventana quedaban con imagen de brote hasta cosechar uno

- **Severidad:** Media *(sincronización visual de cultivos in-game)*
- **Estado:** Resuelto el 17/12/2026 en `#021` (`021-feature-interactividad-objetos-tala-y-granja`)
- **Módulo afectado:** `src/ui/world/world.view.ts`, `src/core/gameplay/farm-engine.ts`

#### 1. Síntoma y pasos para reproducir
Tras regar varios cultivos y dejar al personaje en pausa (o volver de la pausa/ventana), cuando los cultivos ya estaban listos para cosechar su malla 3D continuaba mostrando la etapa de brote; recién al cosechar uno de ellos, el resto de las parcelas actualizaba su visual a fruto maduro.

#### 2. Causa raíz
`stepLiveFarmPlots()` en `WorldView` retornaba temprano cuando `this.viewport.isPaused()` era `true` (pese a que el crecimiento usa tiempo real de reloj `Date.now()`) y tampoco se disparaba al salir de pausa, al recuperar el foco de la ventana ni antes de abrir el menú contextual. Además, el redondeo acumulado a 2 decimales en `advanceFarmPlot()` podía arrastrar centésimas tras muchos ticks.

#### 3. Solución y verificación de regresión
1. Se habilitó el avance visual continuo de cultivos y rebrotes en tiempo real cada `500 ms` sin bloquearlo por pausa, disparando además una sincronización inmediata al cerrar la pausa/modales, al volver a la pestaña (`visibilitychange` / `window.focus`) y antes de construir el menú contextual del objeto.
2. Se aumentó la precisión interna de `advanceFarmPlot()` a milésimas con ajuste exacto al umbral `totalRequiredSec`.
3. Cubierto con prueba de regresión multi-tick en `tests/gameplay-interactions.test.ts` y verificado con `npm --prefix frontend test` (`177/177`) y `npm --prefix frontend run build`.

---

### B-011 - Área clicable del personaje demasiado grande bloqueando clics en parcelas de cultivo adyacentes

- **Severidad:** Media *(UX / precisión de interacción en huerta)*
- **Estado:** Resuelto el 17/12/2026 en `#021` (`021-feature-interactividad-objetos-tala-y-granja`)
- **Módulo afectado:** `src/scenes/world/player-mesh.ts`

#### 1. Síntoma y pasos para reproducir
Al pararse junto a las parcelas de Tierra Arada o entre cultivos, intentar hacer clic sobre las celdas vecinas abría accidentalmente el menú contextual del personaje en lugar del menú del cultivo.

#### 2. Causa raíz
`PlayerCharacterMesh.getHoverTargetMeshes()` devolvía el plano completo del spritesheet (`spriteMesh`, `~1.91 × 1.91` tiles incluyendo toda su área transparente lateral/superior) más el cartel de nombre (`nameplate.mesh`), interceptando el raycaster mucho antes que los objetos cercanos.

#### 3. Solución y verificación de regresión
Se incorporó un hitbox ovalado invisible dedicado (`hitColliderMesh`, `CircleGeometry` con `colorWrite: false` / `depthWrite: false`) centrado exclusivamente sobre el torso y la cabeza del personaje (`~0.46 × 0.84` tiles, `PLAYER_HITBOX_WIDTH_RATIO = 0.24`, `PLAYER_HITBOX_HEIGHT_RATIO = 0.44`, `PLAYER_HITBOX_CENTER_Y_RATIO = 0.37`), excluyendo márgenes, extremidades, orejas/astas y el cartel de nombre. Validado con pruebas unitarias en `tests/gameplay-interactions.test.ts` y `npm --prefix frontend run build`.
