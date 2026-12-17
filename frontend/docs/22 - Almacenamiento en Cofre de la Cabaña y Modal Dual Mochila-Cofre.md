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

2. **Motor puro de cofre (`src/core/gameplay/chest-storage.ts`):**
   - Capacidad inicial configurable de **`500` ítems totales** (`gameplay-data.json` modo `'storage'`).
   - Transferencias bidireccionales sin pérdida de ítems: `depositBagItemToChest` (stack completo o de a `1`), `withdrawChestItemToBag`, `depositResourcesFromBagToChest` (*Guardar recursos*) y `sortAndCompactChest` (*Ordenar*).
   - Serialización y restauración hacia `KimawenSavePayloadV1.inventory.chests` (`serializeChestsToSave`, `restoreChestsFromSave`), protegiendo también el caso en que la mochila quede vacía al guardar.

3. **Interfaz dual Mochila ↔ Cofre (`src/ui/world/chest-storage-modal.ts` + `world-hud.css`):**
   - **Panel izquierdo (1/3):** Mochila del jugador con conteo de huecos, botón rápido **Guardar recursos →**, clic/arrastrar para depositar todo el stack y botón **`+1`** (`Shift+Clic`) para mover 1 unidad.
   - **Panel derecho (2/3 centrado):** Cofre de la Cabaña con miniatura del sprite, barra y contador `N / 500 ítems`, filtros por categoría (*Todos, Recursos, Semillas, Cosechas, Equipo*), buscador, ordenamiento, Drag & Drop y retiro completo o de a `1`.
   - Integrado en `WorldView` al elegir **«Abrir cofre»** en el menú radial del cofre: aplica la **regla estricta de acceso frontal** (`findFrontApproachForObject` + `walkToObjectFrontAndRun`, reutilizable para futuros cofres de tesoro `1×1` en cualquier rotación), obligando al personaje a caminar y quedar parado frente al cierre del cofre y bloqueando la apertura si hay obstáculos delante. Pausa movimiento sin detener `WorldClock`, cierra con `Esc` y guarda automáticamente en cada transferencia.

## Verificación

- `npm --prefix frontend test`: **190 / 190 tests aprobados** (`27 / 27` archivos, incluyendo `tests/chest-storage.test.ts` y `tests/asset-library.test.ts`).
- `npm --prefix frontend run build`: compilación limpia sin errores (`0` chunks dev en `dist/`).
