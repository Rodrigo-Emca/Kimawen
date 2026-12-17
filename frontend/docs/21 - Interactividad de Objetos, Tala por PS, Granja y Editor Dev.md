# 21 - Interactividad de Objetos, Tala por PS, Granja y Editor Dev (`#dev-interactions`)

- **Fecha:** 2026-12-17
- **Rama:** `021-feature-interactividad-objetos-tala-y-granja`
- **Versión objetivo:** `v0.5.0` *(MINOR · nueva jugabilidad)*

## Resumen

Se implementó el primer ciclo completo de jugabilidad interactiva en el valle HD-2D junto con su herramienta de diseño y balance dentro del Modo Desarrollador (**`🪓 Interactividad y Cultivos`**, `#dev-interactions`, 100 % excluida de Producción):

1. **Tala y recolección por PS (`src/core/gameplay/`):** cada árbol, roca, tronco o arbusto define su **vida (`maxHp` en PS)**, herramienta requerida (`axe`, `pickaxe`, `any`, `none`), recompensas (`drops`) y objeto residual opcional (`res-stump`). Los árboles arrancan en **`50 PS`** y el **Hacha de Leñador Básica** inflige **`10 PS` por golpe (`1.0 golpe/s`)** = **5 hachazos** exactos (escalable a futuras hachas con más ataque o velocidad).
2. **Granja y cultivos interactivos (`T-005`):** sobre parcelas de **Tierra Arada (`terrain-soil-tilled`)**, el jugador puede plantar semillas directamente desde su **Bolsa**, regarlas cuando pidan agua (`💧`), observar su crecimiento visual en 3D (**Semilla → Brote → Fruto maduro**) y cosechar los frutos al inventario (soportando plantas que rebrotan). Cada semilla tiene tiempos independientes de **riego (`waterIntervalSec`)**, **brote (`sproutAfterSec`)** y **fructificación (`fruitAfterSec`)**.
3. **Editor Dev de Interactividad (`#dev-interactions` + `/__dev/interactions`):** nueva 5.ª tarjeta en el Centro de Desarrollador con 3 pestañas (**Objetos del Mapa**, **Herramientas e Ítems** y **Semillas y Cultivos**), simulador automático de golpes/segundos y línea de tiempo de cultivo, persistencia directa en `src/core/gameplay/gameplay-data.json` y botón **`▶ Probar en el valle`**.

## Cambios principales

- **Núcleo puro (`src/core/gameplay/`):**
  - `types.ts`, `gameplay-data.json`, `catalog.ts`: fuente única de verdad de ítems (herramientas, recursos, semillas y cosechas) y reglas de interactividad por `assetId`, con validación estricta y cálculos `computeHitsToHarvest()` / `computeSecondsToHarvest()`.
  - `harvest-engine.ts`: resolución de herramienta (mano equipada o mejor compatible de la bolsa con auto-equipamiento), daño por golpe en PS y generación de drops.
  - `farm-engine.ts`: máquina de estados determinista de parcelas (`seed` → `sprout` → `mature`), ventana de humedad/riego, rebrote opcional y serialización hacia `SavedHomesteadCrop`.
- **Inventario, stacks y persistencia (`src/core/characters/equipment.ts`, `src/core/save/`):**
  - Soporte de stacks apilables (`qty`, `stackable`, `maxStack`), `addItemToBag()`, `consumeItemFromBag()`, `countItemInBag()`, `getSeedsInBag()` y bolsa inicial ampliada a `18` huecos con hacha básica, pico, regadera y kit inicial de semillas.
  - Persistencia compatible hacia atrás en `KimawenSavePayloadV1` (`inventory.bagStacks` + `homestead.removedObjectIds`, `homestead.placedObjects` y `homestead.crops`).
  - Badges de cantidad (`×N`) y metadatos de herramientas/semillas en `PlayerProfileDrawer` y `GameMenuView` (Inventario).
- **Escena HD-2D y HUD (`src/core/world/interactions.ts`, `src/scenes/world/`, `src/ui/world/world.view.ts`):**
  - Menús contextuales vivos con PS actuales/restantes, golpes estimados, selector de semillas de la bolsa y estado de riego/crecimiento.
  - `FarmCropsRenderLayer`: renderizado 3D de humedad, semilla, brote, fruto con color de acento e insignias flotantes (`💧` / fruto listo).
  - Feedback in-game: caminata automática al objeto (`walkToObjectAndRun`), bucle rítmico por `hitsPerSecond`, sacudida del árbol/roca, partículas, barra de vida `PS` y textos flotantes (`-10 PS`, `+3 🪵 Tronco de Madera`, `💧 Regado`).
- **Modo Desarrollador (Solo `DEV`):**
  - `scripts/vite-dev-interactions-plugin.mjs` montado en `vite.tunnel.config.mjs` (`GET/PUT /__dev/interactions`).
  - `DevInteractionsRepository`, `DevInteractionsView`, `styles/dev-interactions.css` e integración en `DevHubModel`, `DevLauncherView` y `src/main.ts` (excluido completamente de `dist/`).

## Verificación

- `npm --prefix frontend test`: **177 / 177 tests aprobados** (`25 / 25` archivos, incluyendo `tests/gameplay-interactions.test.ts` y `tests/dev-hub.test.ts`).
- `npm --prefix frontend run build`: compilación limpia sin errores (`3.39s`, `0` chunks dev en `dist/`).
