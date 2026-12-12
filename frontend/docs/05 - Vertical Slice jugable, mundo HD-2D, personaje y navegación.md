# 05 - Vertical Slice jugable, mundo HD-2D, personaje y navegación

- **Fecha:** 06/12/2026
- **Rama:** `005-feature-vertical-slice-mundo-y-personaje`
- **Tareas cerradas:** `T-013` (Puente `MapLoader`), `T-003` (Escena jugable HD-2D `src/scenes/world/`), `T-004` (Personaje jugable, colisiones reales, teclado/joystick táctil, click-to-move A\* y menú contextual de objetos)
- **Estado:** Completada y validada en navegador (`50/50` tests + `npm run build` sin errores y sin código del editor)

---

## 1. Objetivo del Hito

Dar vida al primer **Vertical Slice jugable** de Kymos conectando el botón **«✦ Iniciar aventura»** de la Pantalla Inicial con los mapas reales diseñados en el Editor (`public/maps/*.json`), incorporando al personaje viajero en estilo **Soft Pixel Art / HD-2D**, cámara de seguimiento personalizable, colisiones reales del entorno, navegación automática inteligente y las bases de interacción estilo *Los Sims*.

---

## 2. Arquitectura y Módulos Implementados

### 2.1 Núcleo puro de mundo (`src/core/world/` — 0 DOM / 0 Three.js)
- **`map-loader.ts` (`T-013`):** lee `public/maps/index.json` (`kymos-maps-index-v1`), prioriza escenarios poblados (`objectCount > 0`) sobre mapas vacíos, valida cada archivo `.json` con `parseMapDocument` y recurre de forma transparente a `createStarterValleyMap()` si falta algún archivo o está corrupto.
- **`collision.ts` (`T-004`):** genera una grilla rápida de transitabilidad (`WorldCollisionMap`) a partir de `MapDocument` y el atributo `walkable` del catálogo:
  - Bloquea agua (`terrain-water-pond`, `terrain-water-river`), orillas diagonales de agua, cabañas, cercas, rocas, arbustos y troncos centrados de árboles 2×2 (permitiendo rodear las copas con naturalidad).
  - **Puentes y muelles transitables** (`bridge-wood`, `dock-fishing`, `dock-trade`) habilitan el paso **encima del agua** y devuelven elevación de superficie (`getSurfaceElevationAt`) para que el personaje suba suavemente sobre las tablas.
  - `resolveCircleMovement` subdivide pasos largos y aplica deslizamiento circular limpio contra esquinas y muros.
- **`player-controller.ts` (`T-004`):** busca un punto de aparición seguro frente a la cabaña (`findSafeSpawnPoint`), proyecta la entrada de movimiento en 360° relativa al ángulo actual de la cámara (`cameraYawRad`), controla caminar (`4.6` tiles/s), correr con `Shift` (`6.8` tiles/s), giro suave y ciclo de paso.
- **`pathfinding.ts`:** algoritmo **A\* (A-Estrella)** en 8 direcciones con cola de prioridad binaria (`MinHeap`), heurística Octile, prevención de corte de esquinas, suavizado por línea de vista (`smoothWaypoints`), cálculo de aproximación a objetos (`findApproachTileForObject`) y diagnóstico inteligente de obstáculos al fallar la ruta (`"No es posible llegar ahí por ahora (Obstáculo: Río / Cerca / Estanque...)"`).
- **`interactions.ts`:** define qué props son interactivos (`isInteractiveWorldAsset`, dejando puentes, hierbas y juncos como paso directo) y arma el menú contextual estilo *Los Sims* (`buildObjectInteractionMenu`) con **`👣 Ir aquí`** más acciones temáticas preparadas (`🪓 Talar`, `🔨 Inspeccionar y reparar`, `🎣 Pescar`, `🌾 Sembrar semillas`, `⛏ Picar piedra`, etc.).
- **`src/core/services/camera-settings.ts`:** almacén puro y persistente en `localStorage` (`kymos_camera_settings_v1`) para las velocidades de rotación, movimiento de cámara y zoom (`0.3×` a `2.0×`).

### 2.2 Escena jugable HD-2D (`src/scenes/world/`)
- **`player-mesh.ts`:** personaje viajero 3D en proporciones Soft Pixel Art (~1.18 tiles) con túnica verde bosque, bufanda terracota, sombrero de campo, mochila con farolito cálido, sombra proyectada y animación de caminata/reposo.
- **`follow-camera.ts`:** cámara ortográfica isométrica de pitch fijo (`~35.264°`) con seguimiento exponencial suave del personaje:
  - **Rango de zoom acotado para exploración:** **`75%`** (alejamiento máximo) hasta **`250%`** (acercamiento al personaje), partiendo en `100%`.
  - **Rotación horizontal:** teclas `Q`/`E` o **clic en la rueda del mouse + arrastrar a los lados** (sin autoscroll nativo).
  - **Paneo/ojeada temporal:** **clic derecho + arrastrar** desplaza el encuadre hasta `7.5` tiles alrededor del personaje y regresa suavemente al volver a caminar o pulsar `R`.
  - **Raycasting:** `createRaycasterFromScreen` y `screenToWorldGround` para picking 3D y navegación por clic.
- **`world-viewport.ts`:** reutiliza `TerrainMeshLayer` (sin grillas), `PropsRenderLayer` (con `pickObjectUid` y contorno dorado en hover) e iluminación *"Valle al Atardecer"*. Soporta:
  - Movimiento manual (`WASD` / Flechas / `Shift` + Joystick táctil en móvil).
  - **Clic izquierdo corto en terreno:** ruta automática A\* con anillo dorado pulsante en destino y soporte de **`Shift` para correr durante la caminata automática**.
  - **Mantener presionado clic izquierdo en terreno (`>170 ms` o arrastre):** seguimiento continuo al cursor (con `Shift` para correr) y detención limpia al soltar.
  - **Clic izquierdo en objeto interactivo:** detiene cualquier ruta automática y abre el menú contextual estilo *Los Sims*.

### 2.3 HUD jugable y menú de pausa (`src/ui/world/` + `src/styles/world-hud.css`)
- **Esquina superior derecha minimalista:** únicamente dos botones de icono con tooltip nativo (`title`) al pasar el mouse: **`⛶`** (*Pantalla completa*, atajo `F`) y **`☰`** (*Menú de pausa y cámara*, atajo `Esc`).
- **Menú de Pausa (`Esc`):** selector de **Escenario activo** (mapas de `public/maps/` + parcela base), acordeón **🎥 Cámara** (lectura y control de ángulo `°`, lectura y control de zoom `75%–250%`, y los 3 deslizadores de velocidad de rotación, movimiento y zoom) y botón **Volver a la pantalla inicial**.
- **Menú contextual flotante de objetos** posicionado junto al clic dentro de los márgenes visibles y **toast de alerta** para destinos bloqueados.
- **Carga diferida y aislamiento de Producción preservado (`T-014`):** `src/main.ts` importa `world-hud.css`, `map-loader.ts` y `world.view.ts` de forma diferida al iniciar aventura, manteniendo `src/ui/dev-editor/` 100% excluido del bundle de Producción.

---

## 3. Verificación Ejecutada

- **Tests unitarios (`npm test`):** **10 archivos / 50 tests en verde** (incluyendo 13 pruebas nuevas en `tests/world-core.test.ts` cubriendo `MapLoader`, colisiones con puentes y costas diagonales, troncos de árboles, `CameraSettingsStore`, pathfinding A\*, diagnóstico de obstáculos `Río`/`Cerca` y menú contextual).
- **Compilación de Producción (`npm run build`):** `tsc --noEmit` + `vite build --base=./` sin errores (`55` módulos, `dist/assets/index-*.js` en `26.05 kB`, chunks de mundo jugable con *code-splitting* y cero trazas de `DevEditorView`, `DevLauncherView` ni `/__dev/maps`).
- **Validación manual en navegador:** caminata, carrera con `Shift`, colisiones, rotación con `Q`/`E` y rueda del mouse, paneo con clic derecho, zoom `75%–250%`, controles de cámara dentro del Menú, pantalla completa, clic-para-caminar A\*, mantener clic izquierdo para seguir al cursor, alertas de obstáculos y menú contextual en objetos.
