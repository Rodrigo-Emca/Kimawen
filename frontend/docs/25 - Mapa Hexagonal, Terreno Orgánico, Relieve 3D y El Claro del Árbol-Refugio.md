# 25 - Mapa Hexagonal, Terreno Orgánico, Relieve 3D y El Claro del Árbol-Refugio

- **Rama:** `025-feature-mapa-hexagonal-relieve-y-arbol-refugio`
- **Fecha:** 24/12/2026
- **Tipo:** Feature / Motor de Terreno & Rediseño de Escenario Inicial
- **Alcance:** Mapa jugable, Editor de Mapas jugables y Parcela Inicial *(Mapamundi / Atlas intacto)*.

## Resumen Ejecutivo
Se evolucionó el motor de terreno del mapa jugable para soportar **silueta hexagonal simétrica en vista isométrica diagonal `45°`**, **transiciones orgánicas pixel-art sin bordes cuadrados en L** (mediante *Pixel-Quantized Terrain Splatting* en shader sobre `MeshLambertMaterial`), un **sistema completo de relieve con riscos rocosos, depresiones y rampas caminables**, y el **rediseño completo del mapa inicial `80×80`: «El Claro del Árbol-Refugio»** basado en el arte conceptual oficial.

## Cambios Principales

### 1. Silueta Externa Hexagonal (conservando grilla interna cuadrada + triángulos)
- `frontend/src/core/map-editor/hex-bounds.ts`, `types.ts`, `map-factory.ts`, `map-operations.ts`, `map-serializer.ts`:
  - Campo retrocompatible `shape?: 'rect' | 'hex'`.
  - Polígono hexagonal regular alineado a los ejes de pantalla `45°` (`u`/`v`) para lucir simétrico y equilibrado.
  - Bloqueo automático en colisiones (`collision.ts`), A\* (`pathfinding.ts`), pintura/colocación en Editor y límite de cámara (`camera-math.ts`, `follow-camera.ts`).
  - Diorama de base en prisma hexagonal (`ExtrudeGeometry`) y grilla `G`/`T` recortada al interior del hexágono (`terrain-mesh.ts`).

### 2. Terreno Orgánico con *Pixel-Quantized Terrain Splatting*
- `frontend/src/scenes/editor/terrain-mesh.ts`:
  - Reemplazo de mallas cuadradas separadas por una **malla única subdividida en 4 triángulos por tile** con textura de pesos `2×` (`DataTexture`) y shader en `MeshLambertMaterial` (`onBeforeCompile`).
  - Cuantización a rejilla pixel-art (`16 texels/tile`) + ruido orgánico determinístico + sombreado cálido de 1 px en fronteras pasto/camino: elimina esquinas rectas a 90° manteniendo nitidez *hi-bit*, iluminación dinámica, luces puntuales y sombras suaves en un solo draw call.

### 3. Sistema de Relieve: Riscos, Mesetas, Cráter y Rampas
- `frontend/src/core/map-editor/types.ts`, `map-operations.ts`, `map-serializer.ts`:
  - Campos retrocompatibles `elevationCells?: number[]` (`-2..+4`, paso `ELEVATION_STEP_Y = 0.85`), `ramps?: RampTile[]` y `spawnPoint?: TileCoord`.
- `frontend/src/scenes/editor/pixel-textures.ts`, `terrain-mesh.ts` y `props-layer.ts`:
  - Textura pixel-art estratificada `cliffRock` (piedra cálida con grietas sepia y labio superior de césped/musgo) generada automáticamente en todo salto vertical `>= 0.48`.
  - Rampas con interpolación continua de vértices y de altura del personaje (`getSurfaceElevationAt`).
  - Props, árboles, fogatas y cursores del editor se elevan automáticamente sobre la altura local del terreno.
- `frontend/src/core/world/collision.ts` y `pathfinding.ts`:
  - `canStepBetweenTiles` impide trepar riscos sin rampa tanto en movimiento manual como en A\* y suavizado de ruta.
- `frontend/src/ui/dev-editor/`:
  - Nueva herramienta **⛰ Relieve** (`Subir +1` / `Bajar −1` / `Rampa N/E/S/O` / `Quitar rampa`) y selector **⬡ Hexagonal / ▢ Rectangular** en `NewMapModal`.

### 4. Nuevos Assets y Efectos Dinámicos
- **Gran Árbol-Refugio (`struct-tree-refuge-abandoned`, `struct-tree-refuge-repaired`)**: `5×4` tiles, `heightTiles: 11.5`, oclusión suave `0.4` al pasar por detrás.
- **Fogata animada (`prop-campfire`)**: spritesheet `4×1` con bounding box compartida (sin vibración), animación orgánica a `~7 FPS` (`[0,1,2,3,1,2,0,3]`), `PointLight` `#ff9f43` con parpadeo y halo aditivo cálido en el suelo.
- **Puente de madera roto (`bridge-wood-broken`)**, **Tocón con hacha (`res-stump-axe`)**, **Piedras de cráter estelar (`res-meteor-pebbles`)** y **Farol de sendero (`prop-lantern-post`)** con `PointLight` cálida.

### 5. Rediseño de «El Claro del Árbol-Refugio» (`demo-map.ts` + `parcela-inicial-del-valle.json`)
- Mapa hexagonal `80×80` con spawn del viajero dentro del **Cráter de Caída** hundido al Noroeste (`elevation = -1`) conectado por rampa y sendero sinuoso al **Gran Árbol-Refugio** central, rodeado por fogata, cofre con musgo, huerta inicial y tocón con hacha, enmarcado por riscos al Norte/Oeste/Noreste y un río ancho infranqueable con puente roto al Sureste que deja ver la cabaña abandonada y el farol de la orilla opuesta.
