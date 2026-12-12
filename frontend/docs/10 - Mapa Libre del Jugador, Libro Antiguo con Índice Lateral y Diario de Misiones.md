# 10 - Mapa Libre del Jugador, Libro Antiguo con Índice Lateral y Diario de Misiones

**Fecha:** 11/12/2026  
**Rama:** `010-mejora-mapa-libre-y-libro-guia` *(creada en espejo en ambos repositorios desde `#009`)*

---

## 1. Problema / Mejora que dispara este desarrollo
Tras validar `#009` en navegador, se detectaron tres mejoras clave de usabilidad, estética y estructura narrativa (registradas como `#24`, `#25` y `#26` en `mejoras-e-issues.md` junto a sus capturas en `referencias/Test/`):
1. **`#24` — Mapa del Jugador estático:** al restringir `minScale` y `clampOffsets()` a `activeBounds` de la región inicial, el mapa no permitía arrastrar con el mouse ni alejar el zoom para explorar el resto del atlas cubierto por niebla.
2. **`#25` — Libro de la «Guía del Viajero»:** vistas como **Equipo** e **Inventario** dejaban casi la mitad inferior de la pantalla vacía, con páginas de pergamino demasiado planas y sin navegación directa desde el borde del libro.
3. **`#26` (Parte 1) — Diario de Misiones escalable:** se requería evolucionar **Misiones** a un libro abierto de dos páginas con **6 Capítulos** (uno por cada continente del atlas maestro) en el índice izquierdo y ficha detallada con ilustración, relato, instrucciones y recompensas en la página derecha — manteniendo **Desafíos** separado hasta definir su reemplazo por el futuro Árbol de Tecnologías / Habilidades.

---

## 2. Solución / Desarrollo implementado (`Kymos-Frontend`)

### 1. Paneo libre y botón «⌖ Origen» en el Mapa del Jugador (`#24`)
* **[`src/ui/world/player-world-map.view.ts`](../src/ui/world/player-world-map.view.ts):**
  * Se desacopló el encuadre de inicio (`homeBounds` + `getOriginFocusPoint()` sobre el asentamiento actual del jugador) de los límites de cámara.
  * `clampOffsets()` opera ahora sobre el lienzo completo del atlas (`0..1 × 0..1`) permitiendo arrastrar libremente con el mouse sobre los 6 continentes oscurecidos bajo niebla sin revelar spoilers, mientras que `updateMinScale()` conserva el rango de zoom original basado en `homeBounds` (`~75%–115%` en Vista Jugador).
  * El control de recentrado pasó a mostrar **`⌖ Origen`** en Vista Jugador (volviendo instantáneamente al punto de partida del jugador) y **`⌖ Mapa`** en vista Dev.

### 2. Libro Antiguo a mayor altura, diseño degradado e índice lateral sobresaliente (`#25`)
* **[`src/ui/world/game-menu-book.ts`](../src/ui/world/game-menu-book.ts) y [`src/styles/game-menu.css`](../src/styles/game-menu.css):**
  * Nuevo envoltorio unificado `renderOpenBookSpread()` con tapa de cuero envejecido (`.gmenu-book-binding`), hojas apiladas laterales (`.gmenu-book-pages-stack`), pergamino degradado y curtido con sombras en las esquinas, marco interior ornamental y lomo central profundo.
  * Altura y proporción ampliadas (`min-height: calc(100vh - 90px)`, `width: min(1340px, 95vw)`) para aprovechar el viewport completo.
  * **Índice lateral izquierdo con lengüetas sobresalientes (`renderBookThumbIndex` / `.gmenu-book-thumb-index`):** lengüetas cortas solo con iconos grandes (`56×50px`, `1.48rem`, con tooltip al pasar el mouse) adheridas al borde izquierdo del libro para saltar directamente a cualquier vista de la Guía del Viajero.
* **[`src/ui/world/game-menu-sections.ts`](../src/ui/world/game-menu-sections.ts):**
  * **Equipo:** Paper-Doll expandido con ranuras más altas, retrato mayor y franja inferior de resumen en ambas páginas; barras de estadísticas distribuidas uniformemente a todo el alto.
  * **Inventario:** evolucionado a libro abierto de 2 páginas (izquierda: Bolsa con barra de capacidad, filtros y huecos libres visuales; derecha: Equipamiento puesto clicable para desequipar rápido).
  * **Actividades y Colecciones:** integradas dentro del mismo libro abierto de 2 páginas con tarjetas de manuscrito iluminado (encabezados con acento de color y balance vertical) y sus pestañas laterales sobresalientes.
  * **Desafíos, Correo y Ajustes:** unificados bajo el mismo libro antiguo alto con índice lateral.
  * **Efecto 3D de paso de página y transición suave:** al navegar entre secciones del libro (con pestañas superiores, `Q`/`E` o el índice lateral) una hoja de pergamino gira en 3D sobre el lomo central (`perspective` + `rotateY` en dirección adelante/atrás con sombra móvil y aclarado progresivo); al cambiar hacia/desde **Portada** o **Mapa** se aplica una transición cálida de oscurecimiento/iluminación (`resolveMenuTransition`). Respeta `prefers-reduced-motion`.

### 3. Diario de Misiones en 2 páginas con 6 Capítulos continentales (`#26` — Parte 1)
* **[`src/core/world/game-menu-quests.ts`](../src/core/world/game-menu-quests.ts), [`src/core/world/game-menu.ts`](../src/core/world/game-menu.ts) y [`src/ui/world/game-menu.view.ts`](../src/ui/world/game-menu.view.ts):**
  * Modelo puro de **6 Capítulos** alineados 1-a-1 con los 6 continentes de `public/world/world-atlas.json` (`Continente Noroeste`, `Continente Norte`, `Isla del Lago Oriental`, `Archipiélago Central`, `Continente Sureste`, `Isla Austral`) y 13 misiones (conservando progreso en vivo en el Capítulo 1 y ejemplos narrativos como *Capítulo 4 · Misión 8: La búsqueda del tridente*).
  * **Página izquierda:** índice desplegable de capítulos con subtítulo continental y lista clicable de misiones.
  * **Página derecha:** encabezado `Capítulo X · Misión Y: <Título>`, viñeta ilustrada SVG dedicada por continente (`renderQuestIllustrationSvg`), metadatos de ubicación/estado, narrativa, lista de instrucciones paso a paso y recompensas (incluyendo puntos para el futuro Árbol de Tecnologías).
  * **Desafíos** permanece separado sin fusionar hasta confirmación de diseño.

---

## 3. Test
* **`npm --prefix Kymos-Frontend test`:** `15/15` archivos · **`113/113` tests en verde** (incluyendo 6 capítulos continentales y resolución de transiciones de paso de página en `tests/game-menu.test.ts`).
* **`npm --prefix Kymos-Frontend run build`:** TypeScript (`tsc --noEmit`) + Vite build limpios (`99` módulos, `0` chunks de desarrollo en `dist/`).
