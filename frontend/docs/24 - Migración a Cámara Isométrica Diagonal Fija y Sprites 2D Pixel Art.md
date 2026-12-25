# 24 - Migración a Cámara Isométrica Diagonal Fija y Sprites 2D Pixel Art

- **Rama:** `024-mejora-camara-isometrica-fija`
- **Fecha:** 24/12/2026
- **Tipo:** Mejora / Dirección Visual HD-2D
- **Alcance:** Mapa jugable y Editor de Mapas jugables *(sin modificar el Mapamundi / Atlas)*.

## Resumen Ejecutivo
Se migró el mapa jugable (y su visor en el Editor de Mapas) desde cámara ortográfica rotativa 360° (`Q`/`E`) a una **cámara isométrica diagonal fija (`45°`, pitch `~35.264°`)**, inspirada en *Sea of Stars* y la guía visual oficial de Kimawen. Con un único ángulo consistente, las estructuras, plantas, arbustos, rocas, cofres, troncos, tocones y cercas dejaron de depender de bloques 3D procedurales y ahora se renderizan como **sprites 2D Soft Pixel Art** con iluminación dinámica de Three.js, sombras proyectadas y transparencia automática por oclusión (`~0.4`).

## Cambios Principales

### 1. Cámara Isométrica Diagonal Fija y Zoom Conservado
- `frontend/src/scenes/editor/camera-math.ts`: se fija y exporta `FIXED_ISOMETRIC_YAW_RAD = DEFAULT_YAW_RAD` (`45°`).
- `frontend/src/scenes/world/follow-camera.ts` y `frontend/src/scenes/world/world-viewport.ts`:
  - Se deshabilitan la rotación con `Q`/`E` y el giro con clic en rueda (`button === 1`).
  - Se mantienen intactos el movimiento `WASD` / Flechas / clic-to-move alineado a pantalla, el paneo/ojeada con clic derecho (`panSpeed`), el recentrado con `R` y el sistema de zoom completo (`125%–250%`, rebote elástico a `100%`, rueda, `+/-` y `zoomSpeed`).
- `frontend/src/scenes/editor/camera.ts` y `frontend/src/ui/dev-editor/dev-editor.view.ts`:
  - Misma cámara isométrica diagonal fija en el Editor de Mapas jugables, retirando los botones `⟲ Q` / `E ⟳` y el atajo de cámara `Q`/`E`.
- **Mapamundi / Atlas intacto:** `EditableWorldRenderer` y `PlayerWorldMapView` no fueron modificados.

### 2. Limpieza de UI de Rotación y Compatibilidad
- `frontend/src/core/services/camera-settings.ts`: se conserva lectura y guardado retrocompatible de `rotationSpeed` en `localStorage` para no romper perfiles previos.
- `frontend/src/ui/title-menu/settings-modal.ts`, `frontend/src/ui/world/game-menu-sections.ts`, `frontend/src/ui/world/game-menu.view.ts` y `frontend/src/ui/world/world.view.ts`:
  - Se retiró el slider `Velocidad de rotación` y los controles `↺ / ↻` en Ajustes de Cámara, conservando `Movimiento de cámara`, `Velocidad de zoom`, `Zoom (125%–250%)` y `Centrar cámara (R)`.
  - Se limpió `Q/E girar` de la guía de controles inferior del mundo (manteniendo `Q`/`E` dentro del Libro abierto para pasar páginas).

### 3. Sprites 2D con Iluminación Dinámica, Oclusión y Plataformas Multicapa Transitables
- `frontend/src/assets/library/catalog.ts` y `frontend/src/assets/library/types.ts`:
  - 17 activos pasan de `renderStyle: 'structure'` a `renderStyle: 'billboard'` (cabañas, cofre, cajón, roca, tronco, tocón, cercas, estaca, brotes, arbustos, juncos, nenúfares y flores silvestres).
  - Se mantienen como `renderStyle: 'structure'` únicamente las 3 plataformas transitables sobre agua (`dock-fishing`, `dock-trade`, `bridge-wood`), que conservan cubierta transitable inferior + pilotes/barandas en profundidad real para que el personaje camine encima pasando detrás de la baranda delantera y delante de la trasera.
- `frontend/src/core/world/collision.ts`: el colisionador reducido al tronco queda acotado a `category === 'arboles'`, preservando el colisionador de footprint completo para cabañas (`4×3`), cofres (`2×1`) y troncos caídos (`2×1`).
- `frontend/src/scenes/editor/props-layer.ts`:
  - Sprites 2D con `MeshLambertMaterial` y normales inclinadas HD-2D para recibir iluminación dinámica real de Three.js (ciclo día/noche, sol, luces puntuales de faroles/fogatas) + sombras proyectadas con `MeshDepthMaterial` por alpha.
  - Cercas en plano 2D orientado a lo largo de la línea de cerca (con respaldo volumétrico solo si quedan exactamente de canto a `45°`/`225°`).
  - Detección de oclusión en tiempo real (`updatePlayerOcclusion`): baja suavemente la opacidad a `0.4` cuando el personaje pasa por detrás de cabañas o árboles altos.

### 4. Regeneración de 10 Sprites Soft Pixel Art (Grupo B + Rediseño de Arbustos)
Siguiendo `referencias/02-arte-y-conceptos/guia-estilo-visual-ia-kimawen.md` (contorno sepia `#2B1E1B`, sin `#000000`, paleta *"Valle al Atardecer"*):
- `plantas/plant-bush-lush.png`, `plant-bush-flowers.png`, `plant-bush-berries.png` (rediseño completo orgánico coherente con los árboles)
- `plantas/plant-wildflowers.png`, `plant-reeds.png`, `plant-lilypad.png`
- `estructuras/farm-sprouts.png`, `struct-plot-stake.png`, `struct-fence-wood.png`, `struct-fence-broken.png`

### 5. Utilidades exclusivas de desarrollo (`import.meta.env.DEV`)
- `frontend/src/core/services/dev-settings.ts`, `frontend/src/ui/title-menu/settings-modal.ts` y `frontend/src/main.ts`:
  - Nuevo toggle exclusivo de **Ajustes → Modo Desarrollador**: **«Activar Test del Viajero y creación de personaje»** (persistido en `localStorage`). Al desactivarlo, **«Iniciar aventura»** salta directo al mapa jugable con el personaje de prueba **`Kaelo`**.
  - Normalización automática en DEV si se abre un hash `#dev*` bajo un subdirectorio inexistente (ej. `/concepts/library.html#dev-interactions` → `/#dev-interactions`), evitando rutas relativas `./assets/...` rotas.

## Verificación
- Pruebas automatizadas (`npm --prefix frontend test`) y compilación de producción (`npm --prefix frontend run build`) verificadas con exclusión total del Modo Dev (`dist_dev_chunks=0`, `dev_toggle_in_prod=0`).
