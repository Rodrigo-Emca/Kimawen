# 08 - Editor del Mundo, Métricas Reales, Rutas de Viaje y Mapa del Jugador

**Fecha:** 08/12/2026 *(ampliado el 09/12/2026)*  
**Rama:** `008-feature-editor-y-mapa-del-mundo` *(etapa en curso — Fases A–G)*

---

## 1. Problema / Mejora que dispara este desarrollo

Se necesitaba incorporar una etapa completa de **creación y edición del mundo de Kymos** que permitiera:
1. Integrar el mapa mundi maestro generado en **Azgaar** (`seed 889299812`, `1278×910`, `4 km/px`) en **Escala 6 (`7668×5460`)** convertido a `.webp` de alta calidad (`13` capas, `16,64 MB` totales frente a `117,41 MB` en PNG) y el plano de referencia **Watabou** del *Pueblo Inicial* (`4095×4095` WebP + GeoJSON), manteniendo los PNG originales como copias de seguridad fuera de Git (`referencias/mundo/png-backup/`).
2. Editar nombres de mundo, continentes, regiones y pueblos, su estado de lanzamiento progresivo región por región, **historia/lore**, **recursos** y **datos relevantes**, sincronizando contra **Supabase PostgreSQL (`DB_SCHEMA=dev`)** con respaldo local en `public/world/world-atlas.json`.
3. Calcular y mostrar dimensiones exactas del mundo (`5.112 × 3.640 km`, `18.607.680 km²`, tierra firme `3.917.984 km²` / `21,1%`), superficies exactas en `km²`/`ha` para continentes, regiones y asentamientos, y distancias exactas en kilómetros de las **641 rutas** (`24` principales, `410` secundarias, `207` marítimas · `101.465 km` totales) con simulador de viaje Dijkstra.
4. Dar acceso al **Mapa del Mundo para el jugador en partida** (`🗺` en HUD, tecla `M` y menú de pausa) con exploración estilo *Genshin Impact* (foco en regiones habilitadas, niebla oscurecida dejando ver contornos tierra/agua y etiquetas `???` para lugares aún no descubiertos ni mencionados), más un toggle solo-dev para alternar entre *Vista Jugador* y *Mapa completo (Dev)*.

---

## 2. Solución / Desarrollo implementado

### Núcleo puro (`src/core/world-atlas/` y `src/core/api-config.ts`)
* **[`src/core/api-config.ts`](../src/core/api-config.ts):** resolución de `VITE_API_URL` (o `http://127.0.0.1:3001` en `import.meta.env.DEV`).
* **[`src/core/world-atlas/types.ts`](../src/core/world-atlas/types.ts):** modelos de `WorldMetadata` (con `widthKm`, `heightKm`, `totalAreaKm2`, `landAreaKm2`, `distanceScaleKmPerPx`, `history`), `WorldContinent`, `WorldRegion`, `WorldSettlement` (con `areaKm2`, `history`, `resources`, `relevantData`), `WorldRoute` (`road_primary`, `road_secondary`, `sea_route`), `TravelQuote` y `PlayerWorldDiscoveryState`.
* **[`src/core/world-atlas/travel.ts`](../src/core/world-atlas/travel.ts):** cálculo determinista de superficie urbana `estimateSettlementAreaKm2`, formateadores `formatAreaKm2` / `formatDistanceKm` y motor Dijkstra `computeTravelQuote`.
* **[`src/core/world-atlas/discovery.ts`](../src/core/world-atlas/discovery.ts):** reglas puras de descubrimiento (`unknown` → `mentioned` → `discovered`), regiones jugables y cálculo de límites normalizados `computeRegionsBounds`.
* **[`scripts/import-azgaar-map.mjs`](../scripts/import-azgaar-map.mjs):** extracción 1:1 en Escala 6 de `6` continentes, `35` regiones (con `continentId`), `615` asentamientos (con integridad referencial garantizada) y `641` rutas con polilíneas normalizadas.

### Editor del Mundo en Modo Desarrollador (`src/ui/dev-editor/`, excluido de producción)
* **[`dev-world-canvas.ts`](../src/ui/dev-editor/dev-world-canvas.ts):** zoom mínimo dinámico al encuadre completo, zoom máximo limitado a **`150%`** (`maxScale = 1.5`), etiquetas HUD 1:1 nítidas con *smart zoom* y ficha flotante visible de dimensiones globales (`5.112 × 3.640 km`).
* **[`dev-world-repository.ts`](../src/ui/dev-editor/dev-world-repository.ts):** lectura/escritura sincronizada con `Kymos-Backend` (`/api/world`) en Supabase `dev` + respaldo automático en `public/world/world-atlas.json` vía `/__dev/world`.
* **[`dev-world-inspector.ts`](../src/ui/dev-editor/dev-world-inspector.ts) y [`dev-world-routes-panel.ts`](../src/ui/dev-editor/dev-world-routes-panel.ts):** superficies fijas en `km²`/`ha`, edición de Historia/Lore, Recursos (chips) y Datos relevantes, listado de rutas conectadas por pueblo y pestaña **Rutas** con simulador de viaje Dijkstra.
* **[`dev-world-plan-modal.ts`](../src/ui/dev-editor/dev-world-plan-modal.ts):** visor interactivo del plano Watabou del *Pueblo Inicial* con overlay GeoJSON y zonas vinculables a mapas jugables.

### Mapa del Mundo In-Game para el Jugador (`src/ui/world/`, actualizado 09/12/2026)
* **[`src/core/world-atlas/markers.ts`](../src/core/world-atlas/markers.ts):** núcleo puro de marcadores personales del jugador (`MAX_PLAYER_MARKERS = 25`, `MAX_MARKER_TITLE_LENGTH = 25`, 6 categorías: *Lugar importante*, *Criatura*, *Planta / Recurso*, *Tesoro*, *Mazmorra*, *Nota*) y zoom máximo calibrado **`WORLD_MAP_MAX_ZOOM = 1.15`** (`115%`, validado empíricamente sobre `mundo-altura.png` `7668×5460` como punto límite antes de pérdida de nitidez).
* **[`player-world-map-sidebar.ts`](../src/ui/world/player-world-map-sidebar.ts), [`player-world-map.view.ts`](../src/ui/world/player-world-map.view.ts) y [`src/styles/player-world-map.css`](../src/styles/player-world-map.css):**
  * **Pantalla completa inmersiva (`100vw × 100vh`):** sin bordes de modal, cierre mediante `M`, `Esc` (cancelando primero colocación de marcador si está activa) o botón **`✕`** en esquina superior derecha.
  * **Capa visual del jugador:** relieve topográfico colorido (**`mundo-altura.webp`**) revelado bajo niebla oscura limpia (`mundo-base.webp`), con **caminos vectoriales SVG** recortados por la misma máscara de exploración (cero spoilers).
  * **Barra lateral colapsable estilo *Genshin Impact*:** filtros anti-spoiler (*Ciudades y pueblos*, *Caminos revelados*, *Indicios en la niebla* como puntos discretos `?` desactivados por defecto para evitar saturación de carteles), gestor de hasta **25 marcadores personales** con filtro por categoría y ficha contextual flotante para lugares y marcadores.
  * **Toggle exclusivo Dev (`import.meta.env.DEV`):** alterna en un clic entre *Vista Jugador* y *Mapa completo (Dev)*, con botones de prueba para simular mención y descubrimiento de áreas.
* **[`world.view.ts`](../src/ui/world/world.view.ts):** botón **`🗺`** en HUD junto a `⛶` y `☰`, atajo **`M`**, `Esc` escalonado y entrada **«🗺 Mapa del Mundo (M)»** en el menú de pausa.
* **Fix Editor del Mundo (`B-004`):** corrección de las 5 pestañas solapadas en `src/styles/dev-world.css` y ajuste de zoom máximo a `115%` en `dev-world-canvas.ts`.

---

## 3. Test

* **Tests unitarios (`npm --prefix Kymos-Frontend test`):**
  * `14/14` archivos pasados · **`108/108` tests en verde** (incluyendo `8` tests en `tests/world-atlas.test.ts` cubriendo dimensiones `5.112 × 3.640 km`, áreas, `641` rutas, Dijkstra, descubrimiento `unknown -> mentioned -> discovered`, zoom calibrado `115%`, CRUD de marcadores, tope estricto de `25` marcadores y recorte a `25` caracteres).
* **Build de producción (`npm --prefix Kymos-Frontend run build`):**
  * `tsc --noEmit && vite build --base=./` completado sin errores en `1.85s` (`dist_dev_count = 0`: los módulos de `dev-editor/` permanecen 100 % excluidos de `dist/`).
