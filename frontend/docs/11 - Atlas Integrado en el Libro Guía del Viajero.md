# 11 - Atlas Integrado en las Páginas del Libro «Guía del Viajero»

**Fecha:** 11/12/2026  
**Rama:** `011-mejora-mapa-integrado-en-libro` *(creada en espejo en ambos repositorios desde `#010`)*

---

## 1. Problema / Mejora que dispara este desarrollo
Aunque el Mapa del Mundo ya estaba conectado a la pestaña `Mapa` de la «Guía del Viajero», abrirlo reemplazaba el libro por un lienzo oscuro a pantalla completa, rompiendo la continuidad visual respecto a las demás secciones del libro (referencia bocetada por el usuario en `referencias/Test/Captura de pantalla 2026-12-11 212816.png`). Se registró como mejora `#27` incrustar el mapa directamente dentro de la plantilla fija de dos páginas del libro abierto, con un pliegue central sutil y herramientas de filtros/marcadores en la franja inferior.

---

## 2. Solución / Desarrollo implementado (`Kymos-Frontend`)

### 1. Plantilla fija de libro y paso de página 3D para `Mapa`
* **[`src/core/world/game-menu.ts`](../src/core/world/game-menu.ts):** `isBookSpreadSection()` incluye ahora `'mapa'`, de modo que las 9 secciones del libro (`Equipo` → `Ajustes`, pasando por `Mapa`) comparten el **efecto 3D de paso de página** al navegar con lengüetas izquierdas, pestañas superiores o `Q`/`E`.
* **[`src/ui/world/game-menu-book.ts`](../src/ui/world/game-menu-book.ts) y [`src/ui/world/game-menu.view.ts`](../src/ui/world/game-menu.view.ts):**
  * Nueva función `renderMapBookFrame(transition)` que reutiliza la misma encuadernación de cuero, hojas apiladas, lengüetas izquierdas de iconos y animación de paso de página.
  * `PlayerWorldMapModal.setHost()` permite reasignar el contenedor DOM dentro del libro conservando el atlas y el estado de descubrimiento en caché (sin recargas ni parpadeos).

### 2. Atlas interactivo a doble página con pliegue central y barra inferior (`#27`)
* **[`src/ui/world/player-world-map.view.ts`](../src/ui/world/player-world-map.view.ts), [`src/ui/world/player-world-map-sidebar.ts`](../src/ui/world/player-world-map-sidebar.ts) y [`src/styles/player-world-map.css`](../src/styles/player-world-map.css):**
  * **Cabecera del libro (`.pmap-book-header`):** título de región/mundo, conteo de exploración, toggle `🗺 Jugador / 🌍 Dev` (solo local) y controles de zoom (`−`, `%`, `+`, `⌖ Origen`) calibrados en **`75%–125%`** iniciando por defecto en **`100%`**.
  * **Renderizador `<canvas>` 60 FPS (`src/ui/world/player-world-map-renderer.ts`):** reemplaza el antiguo DOM `<svg mask>` + `filter` de `7668×5460` (41,8 MP) por un `<canvas>` del tamaño exacto del recuadro visible, capa oscura pre-horneada una sola vez, `requestAnimationFrame`, caché de dimensiones del viewport (`ResizeObserver`) y visibilidad cacheada por pin para un arrastre y zoom totalmente fluidos sin tirones.
  * **Indicador de carga en dos fases:** pantalla legible en pergamino con brújula animada y barra de carga mientras consulta el atlas (`pmap-book-loading-state`) + overlay suave sobre el lienzo mientras decodifica y pre-hornea las capas WebP `7668×5460` (`pmap-canvas-loading-overlay`).
  * **Área central continua del mapa (`.pmap-book-canvas-wrap`):** ocupa ambas páginas del libro con un **pliegue central translúcido** (`.pmap-book-center-fold`, `pointer-events: none`) que separa visualmente izquierda y derecha con suavidad sin impedir arrastrar libremente con el mouse por todo el mundo oscurecido.
  * **Franja inferior de herramientas (`.pmap-book-toolbar`):**
    * **Izquierda:** filtros (`🏘 Pueblos`, `🛤 Caminos`, `❓ Indicios` — los tres activados por defecto).
    * **Derecha:** botón **`+ Marcador`**, chips filtrables por las 6 categorías con contador, botón `Ocultar/Todos` y acceso **`📋 X/25`** que despliega un popover flotante para localizar y enfocar marcadores guardados.
  * Sin scroll vertical externo en escritorio (`height: 100%` estricto).

---

## 3. Test
* **`npm --prefix Kymos-Frontend test`:** `15/15` archivos · **`113/113` tests en verde** (actualizada la suite `tests/game-menu.test.ts` validando que `mapa` participa en el paso de página 3D entre vistas de libro).
* **`npm --prefix Kymos-Frontend run build`:** TypeScript + Vite limpios (`99` módulos, `0` chunks dev en `dist/`).
