# 04 - Biblioteca de recursos, visor HD-2D 3D y editor de mapas

> **Fecha:** 03/12/2026 – 05/12/2026  
> **Rama:** `004-feature-biblioteca-recursos-y-editor-mapas` (espejo en `Kymos-Frontend` y `Kymos-Backend`)  
> **Tareas asociadas:** `T-008` (Completada), `T-009` (Completada), `T-010` (Completada), `T-011` (Completada el 05/12/2026), `T-012` (Completada el 05/12/2026), `T-014` (Completada el 05/12/2026)

> **⚠️ Alcance y regla de Producción (NO pasa a Producción):**  
> El **Modo Desarrollador / Editor de Mapas** (`src/ui/dev-editor/`, ruta `/#dev` y botón `🛠 Desarrollador`) es una **herramienta interna exclusiva del desarrollador** para diseñar escenarios y **NO debe incluirse ni quedar accesible en compilaciones de Producción** (Web pública, Mobile ni ejecutables PC distribuibles — ver tarea `T-014` y mejora `#12`). Cuando el juego incorpore su propia modalidad de edición/decoración de granja para el jugador, se reutilizarán únicamente piezas controladas del motor (`kymos-map-v1`, Biblioteca, visor HD-2D y mecánicas puntuales como mover/colocar objetos permitidos), nunca este editor libre.

---

## 1. Problema / Mejora que dispara este desarrollo

Una vez aprobada la dirección visual (**Estilo 01 · Soft Pixel Art / HD-2D Isométrico** en Three.js con ángulo vertical fijo y giro horizontal `Q`/`E`), se necesitaba pasar de conceptos estáticos a herramientas reales para construir los escenarios de Kymos:

1. Un **motor puro de mapas por tiles** capaz de manejar terrenos amplios (`80×80` hasta `160×160`), con soporte de **subdivisión diagonal en triángulos** (para curvas naturales de ríos/estanques y calles diagonales sin efecto escalonado) y **rotación en pasos de 45°** (`0°..315°`).
2. Una **Biblioteca de Recursos** organizada por temáticas con el estilo oficial Soft Pixel Art y una **Skill dedicada** (`skills/crear-recursos-mapa/`) para garantizar coherencia artística al ampliar el catálogo.
3. Un **Modo Desarrollador** accesible desde la web con visor Three.js HD-2D híbrido (terrenos continuos *seamless* + agua con desnivel + estructuras/plantas/nenúfares en 3D anclados al piso + árboles en 2D Soft Pixel Art + sombras de atardecer) y herramientas completas de edición.

---

## 2. Solución / Desarrollo implementado

Siguiendo la regla de módulos pequeños y desacoplados (`docs/arquitectura-modular.md`), el desarrollo se dividió en 4 fases progresivas:

### Fase 1 (`T-008`) — Motor puro de mapas (`src/core/map-editor/`)
- [types.ts](../src/core/map-editor/types.ts): esquema `kymos-map-v1`, dimensiones `16..160` (`80×80` por defecto), paleta compacta de terrenos, `diagonalTiles` (`nw | ne | sw | se`) y `ObjectRotation` de 8 ángulos (`0°..315°`).
- [map-factory.ts](../src/core/map-editor/map-factory.ts), [map-operations.ts](../src/core/map-editor/map-operations.ts), [history-stack.ts](../src/core/map-editor/history-stack.ts) y [map-serializer.ts](../src/core/map-editor/map-serializer.ts): creación, clonado profundo, pintado de tile, brocha (`1×1`/`3×3`/`5×5`), pintado triangular (`paintTerrainTriangle` con fusión automática de mitades opuestas), relleno `floodFillTerrain`, colocación/borrado con validación de footprint, pila Undo/Redo y validación estricta JSON.
- [demo-map.ts](../src/core/map-editor/demo-map.ts): mapa inicial **Parcela Inicial del Valle (`80×80`)** con cabaña en mal estado, huerta, estanque y arroyo con orillas suavizadas a 45°, sendero diagonal, puente, muelles, cabaña alternativa a 45° y bosque.

### Fase 2 (`T-009`) — Biblioteca de Recursos Soft Pixel Art (`src/assets/library/` + `public/assets/library/`)
- Catálogo tipado con **31 recursos en 6 temáticas** (`terrenos`, `arboles`, `plantas`, `piedras-madera`, `agua-muelles`, `estructuras`) en [catalog.ts](../src/assets/library/catalog.ts), [categories.ts](../src/assets/library/categories.ts), [types.ts](../src/assets/library/types.ts) (con campo futuro `modelUrl` para `.glb` de Blockbench) y [sprite-loader.ts](../src/assets/library/sprite-loader.ts).
- Visor web de la Biblioteca en [public/concepts/library.html](../public/concepts/library.html).
- Skill oficial del workspace `skills/crear-recursos-mapa/` con paleta, prompts y pipeline de recorte.

### Fase 3 (`T-010`) + Refinamiento HD-2D Híbrido (`src/scenes/editor/`)
- **Cámara HD-2D fija** ([camera-math.ts](../src/scenes/editor/camera-math.ts), [camera.ts](../src/scenes/editor/camera.ts)): `OrthographicCamera` con inclinación vertical fija (`~35.264°`), giro horizontal fluido `Q`/`E`, `WASD` relativo a la cámara, arrastre de paneo, zoom suave y detección automática del triángulo bajo el cursor (`worldToTileHit`).
- **Terreno continuo *seamless* y desnivel de agua** ([texture-cache.ts](../src/scenes/editor/texture-cache.ts), [terrain-mesh.ts](../src/scenes/editor/terrain-mesh.ts), [triangle-geometry.ts](../src/scenes/editor/triangle-geometry.ts)): texturas `256×256` sin costuras proyectadas en UVs de mundo (cuando **Grilla** y **Triángulos** están desactivados, el suelo se ve natural y sin cuadrícula), agua hundida (`y = -0.15`), taludes 3D solo en orillas reales (incluidas diagonales a 45°) y grilla de cuadrados (`G`) + diagonales (`T`) independientes.
- **Renderizado híbrido 3D + 2D** ([pixel-textures.ts](../src/scenes/editor/pixel-textures.ts), [cabin-model.ts](../src/scenes/editor/cabin-model.ts), [structure-models.ts](../src/scenes/editor/structure-models.ts), [plant-models.ts](../src/scenes/editor/plant-models.ts), [props-layer.ts](../src/scenes/editor/props-layer.ts), [editor-viewport.ts](../src/scenes/editor/editor-viewport.ts)):
  - **En 3D anclados al suelo con sombras suaves:** cabañas (Modelos A y B), muelles de pesca y carga, puente arqueado, cercas (con estiramiento `√2` a 45°), cajones, rocas, tronco caído, tocón, estacas, arbustos (frondoso/flores/bayas), juncos, flores silvestres, brotes de cultivo y nenúfares 3D con flor de loto.
  - **En 2D Soft Pixel Art (`billboard`):** los 4 árboles (`Pino de Bosque`, `Pino Soleado`, `Roble de Pradera`, `Roble Dorado`), elegidos expresamente en 2D tras comparar contra una prueba 3D.
- **Acceso desde la web:** botón **🛠 Desarrollador** en [index.html](../index.html) y enrutador con carga diferida (`import()`) en [main.ts](../src/main.ts) (soporta acceso directo en `/#dev`).

### Fase 4 (`T-011`) — Herramientas de Edición, HUD estable y Panel de Biblioteca (`src/ui/dev-editor/`)
- [editor-state.ts](../src/ui/dev-editor/editor-state.ts): estado puro sin DOM con herramienta inicial **`Seleccionar`** (cambia a **`Mover`** al levantar objetos), selección múltiple acumulativa (`Shift + Clic`) y de grupos conectados del mismo tipo (`Ctrl + Shift + Clic`), traslado en bloque estilo *garra mecánica* respetando orden y rotación, **`Pintar`** unificado (`Pintar` con brochas `1×1`/`3×3`/`5×5` y triángulos, **`Rectángulo`** por arrastre con `Shift` cuadrado, y **`Rellenar`**), **`Colocar`** sin objeto preseleccionado, **`Borrar`** (restaura terreno base debajo de terrenos pintados y pide confirmación en objetos), **`Copiar`**, cancelación universal con **`Esc`** e historial Undo/Redo (`Ctrl+Z` / `Ctrl+Y`).
- **Tierra Arada (Huerta) redefinida como objeto cultivable** ([catalog.ts](../src/assets/library/catalog.ts), [map-operations.ts](../src/core/map-editor/map-operations.ts), [demo-map.ts](../src/core/map-editor/demo-map.ts)): `terrain-soil-tilled` pasa a `estructuras` (`kind: 'prop'`, `canHostCrops: true`), permitiendo plantar cultivos (`isCrop: true`, como `farm-sprouts`) encima de la parcela y mover toda la huerta en bloque con `Ctrl + Shift + Clic`.
- [library-panel.ts](../src/ui/dev-editor/library-panel.ts): panel lateral colapsable que inicia **minimizado por defecto** como píldora compacta (`📚 Biblioteca ▶`), se abre automáticamente filtrando **Terrenos** al elegir **Pintar**, en **Todos** al elegir **Colocar**, y se minimiza al cambiar a otra herramienta.
- [new-map-modal.ts](../src/ui/dev-editor/new-map-modal.ts) y [confirm-modal.ts](../src/ui/dev-editor/confirm-modal.ts): asistente **+ Nuevo Mapa** y modal compacto de confirmación al eliminar objetos (evita borrados accidentales).
- [dev-editor.view.ts](../src/ui/dev-editor/dev-editor.view.ts), [props-layer.ts](../src/scenes/editor/props-layer.ts) y [dev-editor.css](../src/styles/dev-editor.css): HUD flexible de 3 filas sin solapamientos, botón desplegable de **Pintar** en segunda fila, dock agrupado de cámara y grillas (`# Grilla` activa y `◢ Triángulos` inactivo por defecto), **contorno real del objeto en hover** (aristas 3D `EdgesGeometry` + shader pixel-perfect de silueta en árboles 2D + borde en parcelas planas) y vista previa de grupos suspendidos con caché a 60 FPS.

### Aislamiento automático de Producción (`T-014`)
- [src/main.ts](../src/main.ts), [src/vite-env.d.ts](../src/vite-env.d.ts) e [index.html](../index.html): el botón `#btn-dev-mode` nace oculto (`hidden`) y toda la inicialización del editor (`dev-editor.css`, importación diferida de `DevLauncherView` / `DevEditorView` y manejo de `/#dev`) queda protegida dentro de `if (import.meta.env.DEV)`. En compilaciones de Producción (`npm run build`, Web y ejecutables PC), Vite elimina el editor del bundle (tree-shaking: **17 módulos, `23.35 kB` JS + `6.77 kB` CSS**, sin `dev-editor.view`), elimina `#btn-dev-mode`/`#dev-editor-root` del DOM y limpia `#dev` si alguien intenta acceder manualmente.

### Fase 5 (`T-012`) — Persistencia multimapa directa en `public/maps/`, Selector previo y Exportar/Importar `.json`
- [scripts/vite-dev-maps-plugin.mjs](../scripts/vite-dev-maps-plugin.mjs) y [vite.tunnel.config.mjs](../vite.tunnel.config.mjs): plugin exclusivo de desarrollo (`apply: 'serve'`, API local `/__dev/maps`) que persiste, lista, lee, renombra (sin dejar archivos huérfanos) y elimina archivos `.json` reales directamente en `Kymos-Frontend/public/maps/`, manteniendo actualizado el manifiesto `public/maps/index.json` para el futuro `MapLoader` del juego.
- [map-storage.ts](../src/core/map-editor/map-storage.ts) y [dev-map-repository.ts](../src/ui/dev-editor/dev-map-repository.ts): servicio puro multimapa sobre `StorageLike` + repositorio híbrido que usa `public/maps/*.json` como fuente primaria y `localStorage` como respaldo y memoria del último mapa activo.
- [dev-launcher.ts](../src/ui/dev-editor/dev-launcher.ts): pantalla previa **«Selecciona un mapa para editar»** al pulsar `🛠 Desarrollador` desde el Menú principal (listado con buscador, crear **+ Nuevo Mapa**, **↑ Importar `.json`**, **🌿 Abrir Demo 80×80**, renombrar, duplicar, descargar `.json` y eliminar).
- [maps-modal.ts](../src/ui/dev-editor/maps-modal.ts) y [dev-editor.view.ts](../src/ui/dev-editor/dev-editor.view.ts): botón **`💾 Guardar` (`Ctrl+S`)** con punto indicador de cambios sin guardar, gestor **`📂 Mapas`** con aviso ante cambios pendientes, exportación manual `.json` y avisos flotantes (*toast*).

---

## 3. Test

Comandos ejecutados y verificados al cerrar la rama `#004` (`05/12/2026`):

- **`npm --prefix Kymos-Frontend test`** → **9 archivos / 37 pruebas aprobadas** (`1.59 s`):
  - `tests/audio-settings.test.ts` (3)
  - `tests/fullscreen.test.ts` (3)
  - `tests/touch-joystick.test.ts` (4)
  - `tests/title-scene.test.ts` (2)
  - `tests/asset-library.test.ts` (3 — incluye `terrain-soil-tilled` como prop `canHostCrops` y `farm-sprouts` como `isCrop`)
  - `tests/map-editor.test.ts` (6 — incluye triángulos, fusión opuesta y giros 45°)
  - `tests/editor-camera.test.ts` (5 — incluye pitch fijo, vectores WASD, `worldToTileHit` y cobertura 100 % de modelos 3D)
  - `tests/editor-state.test.ts` (6 — incluye cambios consecutivos tras `commitStroke`, garra mecánica individual y grupal `Shift+Clic`/`Ctrl+Shift+Clic`, `Rectángulo`/`Rellenar`, borrado de terreno a base, confirmación de objetos y cancelación con `ESC`)
  - `tests/map-storage.test.ts` (5 — incluye multimapa `localStorage`, renombrado, duplicado, importación/exportación `80×80`, rechazo de JSON corrupto y test real del plugin solo-dev de disco en directorio temporal con `index.json`)
- **`npm --prefix Kymos-Frontend run build`** (`tsc --noEmit && vite build --base=./`) → **0 errores** (`433 ms`), generando un bundle de Producción limpio de **17 módulos (`23.35 kB` JS + `6.77 kB` CSS)** sin ningún código ni estilo del editor.
- **QA manual en navegador (`http://localhost:5173/` → `🛠 Desarrollador`)** validado junto al usuario: edición, garra mecánica individual/grupal, contorno real, guardado directo en `public/maps/`, **detención completa y reinicio de servidores** verificando persistencia intacta del mapa al volver a entrar.

### Próximo paso natural del proyecto
- Integrar la rama `#004` en `develop` cuando el usuario lo autorice, y abrir el siguiente hito (`#005`) hacia el **Vertical Slice jugable** (`T-013` `MapLoader` + `T-003`/`T-004` escena jugable HD-2D y movimiento del personaje, o bien `T-002` en Backend/Frontend para Supabase Auth + BD `dev`).
