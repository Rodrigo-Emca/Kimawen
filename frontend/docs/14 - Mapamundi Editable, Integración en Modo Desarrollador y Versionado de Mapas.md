# 14 - Mapamundi Editable, Integración en Modo Desarrollador y Versionado de Mapas

- **Fecha:** 15/12/2026
- **Rama:** `013-mejora-rebranding-kymos-a-kimawen`
- **Versión objetivo:** `v0.2.2` (próximo pasaje a `develop`)
- **Tareas asociadas:** `T-040` (Completada), `T-041` (En curso), `T-042` (Pendiente)

---

## 1. Problema / Mejora que dispara este desarrollo

El visor mundial anterior (`DevWorldView` en `#dev → Mundo y Regiones`) dependía de imágenes WebP estáticas exportadas desde Azgaar, lo que impedía modificar costas, pintar biomas, agregar relieves/cuevas, trazar áreas bloqueadas o colocar eventos de gameplay directamente dentro de Kimawen. Además, era necesario formalizar cómo se versionan y promueven entre entornos (`dev → develop → main`) tanto el Mapamundi como los mapas de zonas/pueblos.

---

## 2. Solución / Desarrollo implementado

### A. Motor y Editor de Mapamundi Editable (`frontend/src/world-editable/`)
- **Importación fiel desde Azgaar + `world-atlas.json`** (`frontend/scripts/generate-editable-world.mjs` → `frontend/public/world-editable/editable-world.json`): 40 polígonos vectoriales de costas/lagos (1.669 nodos editables), 4.193 pinceladas base de biomas, 197 ríos, 35 regiones, 615 asentamientos, 641 rutas, 13 eventos, 11 Bosques Especiales nombrados y 10 cuevas acordes a cada bioma (incluyendo 3 grutas marinas sobre rutas marítimas).
- **Dirección de arte cartográfica RPG:** texturas tileables propias (`ocean-texture.png`, `land-texture.png`, `terrain-grass.png`, `terrain-sand.png`, `terrain-forest.png`, `terrain-rock.png`), 3 niveles de densidad de bosques pintados en el fondo (`canopy-sparse.png`, `canopy-evergreen.png`, `canopy-autumn-sparse.png`, `canopy-autumn.png`) y 15 sellos PNG transparentes (montañas, colinas, volcanes, mesetas, fortalezas, Bosques Especiales y 4 variedades de cuevas).
- **Herramientas de edición y UX:**
  - Costas editables por **Nodos (`N`)**, **Empujar Costa (`E`)**, **+ Isla (`I`)** y **+ Lago (`L`)** con recálculo en vivo de superficie de tierra firme (`km²` y `%`).
  - Pincel de **Biomas (`B`)**, **Sellos (`S`)** con regla estricta de silueta completa dentro de tierra firme (9 puntos top/laterales/base) para bosques/montañas y libre (`any`) para cuevas, modal de nombre obligatorio para Bosques Especiales, **+ Río (`R`)**, **+ Camino (`C`)**, **+ Pueblo (`P`)**, **+ Bloqueo (`X`)**, **+ Evento (`M`)**, **Undo/Redo** y deselección con `Esc` o clic en mar vacío.
  - Cabecera y barra de herramientas compactas sin scroll externo, paneles laterales minimizables/expandibles con flechas y tooltip en hover (`Tab` para vista libre), zoom mínimo dinámico por pantalla, marco dorado con rosa de los vientos integrada, ríos recortados contra lagos (`evenodd`) y tipografía en espacio de pantalla con jerarquía visual y anti-superposición.
  - Guardado local en disco (`GET/PUT /__dev/editable-world` vía `vite-dev-editable-world-plugin.mjs`) + Exportar PNG y JSON.

### B. Integración en `#dev → Mundo` y limpieza del editor anterior
- Renombrado el botón *"Mundo y Regiones"* → **🌍 Mundo** en `frontend/src/ui/dev-editor/dev-launcher.ts`.
- Integrado `EditableWorldApp` en `frontend/src/main.ts` bajo `#dev-world` (con botones `← Desarrollo` y `Menú`, `dispose()` limpio y redirección `302` desde `/mapamundieditable` → `/#dev-world`).
- Eliminados los 7 archivos obsoletos de `DevWorldView` (`dev-world*.ts` y `styles/dev-world.css`) y la página temporal `mapamundieditable.html`.

### C. Regla oficial de Versionado y Ciclo de Vida de Mapas (`skills/gestionar-versiones/SKILL.md`)
- El **Mapamundi** y los **mapas normales** (pueblos, rutas, áreas y parcelas) guardan en su nombre/metadato la versión sincronizada con la versión SemVer del juego (ej. `0.2.2` para el próximo release).
- **Propagación por entornos:** toda edición impacta primero en **Desarrollo (`dev`)**, luego pasa a **`develop`** (afectando a los jugadores *testers*) mediante el pasaje correspondiente con actualización de versión, y finalmente a **Producción (`main`)** (afectando a todos los jugadores finales) una vez aprobado.
- Dentro de la interfaz in-game **no es necesario mostrar el número de versión del mapa**, pero las actualizaciones del mapa **sí deben anunciarse en las Notas de la Versión**.

---

## 3. Test

- `npm --prefix frontend test` → **18 / 18 archivos · 135 / 135 tests OK** (incluyendo `src/world-editable/__tests__/geometry.test.ts`).
- `npm --prefix frontend run build` → **`tsc --noEmit && vite build` sin errores**.
- Verificación en vivo de `http://localhost:5173/#dev`, `http://localhost:5173/#dev-world` y `GET/PUT /__dev/editable-world` (**HTTP 200**).

## 4. Actualización del Mapa del Jugador (`M` / Guía del Viajero) y Versionado (`T-042`)

- **Fuente única compartida:** [player-world-map.view.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/world/player-world-map.view.ts) ahora carga `editable-world.json` a través de `loadEditableWorldForPlayer()` y lo adapta mediante [atlas-adapter.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/world-editable/atlas-adapter.ts) conservando la escala `6×` (`7668 × 5460`) para compatibilidad total con los límites de zoom del jugador (`75%–125%`), los radios de niebla de exploración y los marcadores personales guardados.
- **Niebla de guerra y anti-spoiler preservados:** [player-world-map-renderer.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/world/player-world-map-renderer.ts) genera una silueta cartográfica oscurecida libre de spoilers para áreas inexploradas (`renderUnexploredSilhouetteCanvas`) y revela el nuevo Mapamundi Editable vivo únicamente dentro de los círculos descubiertos (con rutas filtradas por regiones desbloqueadas y rutas bloqueadas deshabilitadas).
- **Versionado sincronizado de mapas (`v0.2.2`):** se añadió `mapVersion` en `EditableWorldDocument` (`public/world-editable/editable-world.json` marcado como `"0.2.2"`) y en `MapDocument` (`core/map-editor/types.ts`), más helpers de exportación con versión en el nombre (`formatVersionedMapFilename` / `buildMapExportFilename`). La versión del mapa **no se muestra** dentro de la interfaz del jugador y se anunciará en las Notas de la Versión al promover a `develop` → `main`.
- **Verificación:** `138/138` tests unitarios en verde (incluyendo `atlas-adapter.test.ts`) y build `tsc --noEmit && vite build` sin errores.
