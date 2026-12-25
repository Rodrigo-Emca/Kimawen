# 22 - Almacenamiento en Cofre de la Cabaña y Modal Dual Mochila ↔ Cofre

- **Fecha:** 2026-12-17
- **Rama:** `022-feature-almacenamiento-cofre-y-mochila`
- **Versión objetivo:** `v0.5.0` *(MINOR · jugabilidad de almacenamiento persistente)*

## Resumen

Se implementó el sistema de almacenamiento persistente en el hogar del jugador con un **Cofre de Madera con Musgo (`2×1` tiles)** ubicado al costado derecho de la cabaña inicial y un **modal dual** que abre simultáneamente la **Mochila del jugador (1/3 izquierdo)** y el **Cofre (2/3 derecho centrado)** para intercambiar ítems con fluidez.

## Cambios principales

1. **Arte HD-2D y modelo 3D (`crear-recursos-mapa`):**
   - Nuevo sprite transparente `256×256` en estilo *Soft Pixel Art / HD-2D*: `public/assets/library/estructuras/struct-chest-wood-mossy.png` (madera de cedro cálida, flejes y cerradura de hierro forjado, toques de musgo oliva y contorno `#2b1e1b` sin halo).
   - Registrado en `src/assets/library/catalog.ts` (`footprint: 2×1`, `walkable: false`, `renderStyle: 'structure'`).
   - Modelo 3D coincidente `buildMossyWoodChest()` en `src/scenes/editor/structure-models.ts` + material `ironForged` en `pixel-textures.ts` para rotación HD-2D con sombras reales.
   - Ubicado al costado derecho de la cabaña en `public/maps/parcela-inicial-del-valle.json` (`obj-homestead-chest-main` en `(42, 38)`) y en el generador de respaldo `src/core/map-editor/demo-map.ts`.

2. **Motor espacial 2D (`src/core/gameplay/spatial-inventory.ts` + `chest-storage.ts`):**
   - **Cofre en cuadrícula espacial (`12×8 = 96` casilleros):** límite calculado para ~500 ítems mixtos con tamaños realistas (`W×H`) y acumulaciones entre `1` y `10` (ej. troncos `2×1` hasta `5`, semillas `1×1` hasta `10`, piedras `1×1` hasta `5`, trigo `2×1` hasta `6`, bayas/zanahorias/manzanas `1×1` hasta `8`, fibras `1×1` hasta `10`, herramientas `1×2`/`1×1` de a `1`, vestimenta `2×1`/`2×2` de a `1`).
   - **Mochila de 4 bolsillos auto-organizados (estilo *Pokémon*, `68` casilleros totales):**
     - **Compartimento Principal (`8×4 = 32`):** madera, piedra y vestimenta grande.
     - **Bolsillo Delantero (`6×3 = 18`, horizontal):** cosechas, frutas y fibras.
     - **Lateral Izquierdo (`3×3 = 9`):** semillas y objetos chicos.
     - **Lateral Derecho (`3×3 = 9`):** herramientas de mano y accesorios.
   - **Arte Soft Pixel Art del bolso gastado (`public/assets/ui/bolso/`):** 5 sprites transparentes `256×256` con remiendos y escala uniforme (`bag-closed.png`, `bag-main.png`, `bag-front.png`, `bag-side-left.png`, `bag-side-right.png`) que abren visualmente cada bolsillo al cambiar de solapa.
   - **Persistencia exacta (`SaveManager`):** `bagStacks` y `inventory.chests` guardan `gridX` y `gridY` de cada bloque (compatible hacia atrás con partidas previas).

3. **Interfaz dual Mochila ↔ Cofre (`src/ui/world/chest-storage-modal.ts`, `player-profile-drawer.ts`, `game-menu-sections.ts`):**
   - **Arrastrar (Drag & Drop):** mueve el grupo entero (al otro inventario o reubica/fusiona dentro de la misma cuadrícula).
   - **Clic simple inteligente:** si el ítem tiene **1 sola unidad**, lo transfiere de inmediato al otro inventario sin abrir el contador; si tiene **2 o más unidades**, despliega el **selector numérico de cantidad** (barra deslizante, botones `−`/`+`/`Todo` y confirmación).
   - **Integración unificada:** la mochila organizada en 4 bolsillos con las 5 vistas del bolso gastado funciona igual en el modal del cofre, en **Mi Perfil → Mochila** y en la **Guía del Viajero → Inventario (`I`)**.
   - **Regla de acceso frontal (`findFrontApproachForObject` + `walkToObjectFrontAndRun`):** exige pararse frente al cierre del cofre (reutilizable para futuros cofres de tesoro `1×1` y cofres comprables en el pueblo `T-045`).

4. **Normalización «Madera y Pergamino» y rediseño ilustrado de Inventario y Libro (`T-046` a `T-049`):**
   - Guía oficial movida y formalizada en `frontend/docs/guia-de-estilo-ui.md`, regla permanente agregada a `GEMINI.md` y tokens normalizados en `src/styles/tokens.css`.
   - Capas ilustradas dedicadas en `public/assets/ui/`: enredaderas botánicas PNG transparentes (`decor/`), interior de cofre abierto (`cofre/chest-interior-bg.jpg`), portada vertical tradicional en cuero repujado sin borde residual (`libro/book-cover-vertical.png`, con respaldo horizontal en `book-cover-horizontal-bg.jpg`), marco de medallón en bronce y pergamino (`libro/book-medallion-frame.png`) y libro abierto en pergamino (`libro/book-open-spread-bg.jpg`).
   - Portada del Libro renovada con el **personaje animado en vivo** (`CharacterSpritePreview`) dentro del medallón central, cabecera despejada (`✦ GUÍA DEL VIAJERO ✦`, nombre y `Nv. 1`), rombo `DESAFÍOS` centrado sobre las filigranas y las 9 páginas internas con pestañas laterales derechas en cuero.

## Verificación

- `npm --prefix frontend test`: **191 / 191 tests aprobados** (`27 / 27` archivos, incluyendo `tests/chest-storage.test.ts` y verificación en disco de todos los sprites y capas UI).
- `npm --prefix frontend run build`: compilación limpia sin errores (`0` chunks dev en `dist/`).
- `npm --prefix backend test` y `npm --prefix backend run check`: en verde, versión sincronizada en **`v0.5.0`**.
