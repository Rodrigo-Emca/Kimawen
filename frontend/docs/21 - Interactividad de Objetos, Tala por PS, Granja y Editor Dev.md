# 21 - Interactividad de Objetos, Tala por PS, Granja y Editor Dev (`#dev-interactions`)

- **Fecha:** 2026-12-17
- **Rama:** `021-feature-interactividad-objetos-tala-y-granja`
- **Versión objetivo:** `v0.5.0` *(MINOR · nueva jugabilidad)*

## Resumen

Se implementó el primer ciclo completo de jugabilidad interactiva en el valle HD-2D junto con su herramienta de diseño y balance dentro del Modo Desarrollador (**`🪓 Interactividad y Cultivos`**, `#dev-interactions`, 100 % excluida de Producción):

1. **Tala y recolección inmersiva (`src/core/gameplay/`):** cada árbol, roca, tronco o arbusto define internamente su **vida (`maxHp` en PS)**, **rareza de 1 a 5 estrellas (`rarityTier`)**, herramienta requerida (`axe`, `pickaxe`, `any`, `none`), recompensas (`drops`) y regeneración. En la partida real **no se muestran números de PS ni de daño por golpe**: el jugador ve la animación de tala, siente el ritmo de su herramienta y deduce naturalmente que hachas más fuertes o veloces talan más rápido.
   - **Tiers de árboles configurados:** Pino de Bosque y Roble de Pradera (`★☆☆☆☆`, 50 PS, 3–4 Madera Común, 5 min + 5 min), Pino Soleado (`★★☆☆☆`, 70 PS, 2–3 Madera Soleada ★★, 7 min + 7 min) y Roble Dorado (`★★★☆☆`, 90 PS, 1–2 Madera Dorada ★★★, 10 min + 10 min).
2. **Respawn de árboles en 2 etapas (`regrowth-engine.ts` + `TreeRegrowthRenderLayer`):** un árbol talado queda como tocón, tras `sproutAfterSec` (ej. 5 min reales en Tier 1) brota una rama verde con hojas sobre el tocón (al clicarse muestra *«Este árbol aún está creciendo. Dale tiempo.»*), y tras `adultAfterSproutSec` (ej. 5 min reales adicionales) vuelve a crecer como árbol adulto talable, persistido en `SaveManager` (`homestead.regrowingNodes`).
3. **Granja y cultivos interactivos (`T-005`):** sobre parcelas de **Tierra Arada (`terrain-soil-tilled`)**, el jugador puede plantar semillas directamente desde su **Bolsa**, regarlas cuando pidan agua (`💧`), observar su crecimiento visual en 3D (**Semilla → Brote → Fruto maduro**) y cosechar los frutos al inventario (soportando plantas que rebrotan). Cada semilla tiene tiempos independientes de **riego (`waterIntervalSec`)**, **brote (`sproutAfterSec`)** y **fructificación (`fruitAfterSec`)**.
4. **Editor Dev de Interactividad (`#dev-interactions` + `/__dev/interactions`):** nueva 5.ª tarjeta en el Centro de Desarrollador con 3 pestañas (**Objetos del Mapa**, **Herramientas e Ítems** y **Semillas y Cultivos**), rareza 1–5★, configuración de respawn, simulador **InPlay** embebido (`DevInteractionSimulator`) debajo del texto de observación para probar en vivo personaje + objeto (tala, rebrote y cultivos) sin salir del editor, y persistencia directa en `src/core/gameplay/gameplay-data.json`.

## Cambios principales

- **Núcleo puro (`src/core/gameplay/`):**
  - `types.ts`, `gameplay-data.json`, `catalog.ts`: fuente única de verdad de ítems (herramientas, recursos, semillas y cosechas) y reglas de interactividad por `assetId`, con validación estricta y cálculos `computeHitsToHarvest()` / `computeSecondsToHarvest()`.
  - `harvest-engine.ts`: resolución de herramienta (mano equipada o mejor compatible de la bolsa con auto-equipamiento), daño por golpe en PS y generación de drops.
  - `farm-engine.ts`: máquina de estados determinista de parcelas (`seed` → `sprout` → `mature`), ventana de humedad/riego, rebrote opcional y serialización hacia `SavedHomesteadCrop`.
- **Inventario, stacks y persistencia (`src/core/characters/equipment.ts`, `src/core/save/`):**
  - Soporte de stacks apilables (`qty`, `stackable`, `maxStack`), `addItemToBag()`, `consumeItemFromBag()`, `countItemInBag()`, `getSeedsInBag()` y bolsa inicial ampliada a `18` huecos con hacha básica, pico, regadera y kit inicial de semillas.
  - Persistencia compatible hacia atrás en `KimawenSavePayloadV1` (`inventory.bagStacks` + `homestead.removedObjectIds`, `homestead.placedObjects` y `homestead.crops`).
  - Badges de cantidad (`×N`) y metadatos de herramientas/semillas en `PlayerProfileDrawer` y `GameMenuView` (Inventario).
- **Escena HD-2D, Menú Radial y HUD (`src/core/world/interactions.ts`, `src/core/world/radial-menu.ts`, `src/scenes/world/`, `src/ui/world/`):**
  - **Menú radial tipo reloj de 12 casilleros (`RadialContextMenu`):** reemplaza el desplegable clásico por un anillo translúcido de 12 sectores centrado sobre el objeto o personaje clickeado (con foco dorado 3D bloqueado en `WorldViewport.setFocusedInteractionObject`), reservando el **casillero 8** para **Volver** (cerrar/deseleccionar en pág. 1) o **Anterior** (en págs. > 1) y el **casillero 4** para **Siguiente** cuando se superan las 11 acciones disponibles.
  - **Reloj unificado `WorldClock` y hitbox compacta (`B-010`, `B-011`):** cultivos (`FarmCropsRenderLayer`) y rebrotes de árboles (`TreeRegrowthRenderLayer`) se sincronizan automáticamente desde el bucle de render (`WorldViewport.onWorldClockTick` cada `~250 ms` reales, sin bloquearse en pausa ni pérdida de foco), y la zona clicable del personaje se redujo a un óvalo central cabeza-torso para no tapar parcelas vecinas.
  - Feedback in-game: caminata automática al objeto (`walkToObjectAndRun`), bucle rítmico por `hitsPerSecond`, sacudida del árbol/roca, partículas y textos flotantes (`+3 🪵 Madera Común`, `💧 Regado`, sin exponer números de PS in-game).
- **Modo Desarrollador (Solo `DEV`):**
  - `scripts/vite-dev-interactions-plugin.mjs` montado en `vite.tunnel.config.mjs` (`GET/PUT /__dev/interactions`).
  - `DevInteractionsRepository`, `DevInteractionsView`, `styles/dev-interactions.css` e integración en `DevHubModel`, `DevLauncherView` y `src/main.ts` (excluido completamente de `dist/`).

## Verificación

- `npm --prefix frontend test`: **183 / 183 tests aprobados** (`26 / 26` archivos, incluyendo `tests/gameplay-interactions.test.ts`, `tests/radial-menu.test.ts` y `tests/dev-hub.test.ts`).
- `npm --prefix frontend run build`: compilación limpia sin errores (`4.13s`, `0` chunks dev en `dist/`).
