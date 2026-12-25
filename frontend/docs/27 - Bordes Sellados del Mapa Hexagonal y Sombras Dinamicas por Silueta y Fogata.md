# 27 — Bordes Sellados del Mapa Hexagonal y Sombras Dinámicas por Silueta y Fogata

- **Fecha:** 25/12/2026
- **Rama:** `027-mejora-bordes-mapa-y-sombras-dinamicas` (`aab8de5`)
- **Versión objetivo:** `v0.7.0`

## 1. Problema / Mejora que dispara este desarrollo
- Los bordes del mapa hexagonal mostraban zonas abiertas en los cortes de ríos y aristas perimetrales.
- Las sombras debían compartir un origen solar coherente en el sureste (~4–5 del reloj), respetar la silueta animada de Kaelo sin opacar sus colores, y proyectar sombras radiales dinámicas cuando el personaje u objetos se acercan a una fogata o farol.

## 2. Solución / Desarrollo implementado
- **Sellado de bordes (`src/scenes/editor/terrain-mesh.ts`, `src/core/world/collision.ts`):** cerrados los cortes perimetrales y secciones de río y protegido el anillo exterior de 1 tile.
- **Luz solar SE y silueta animada (`src/scenes/world/world-viewport.ts`, `src/scenes/world/player-mesh.ts`):** movido `SUN_OFFSET` a `(27, 26, 5)`, añadidos materiales de profundidad (`MeshDepthMaterial` + `MeshDistanceMaterial`) para proyectar la silueta exacta de Kaelo y calibrado `emissiveMap: 0.46` para mantener su color vibrante.
- **Sombras radiales de fogata (`src/scenes/editor/props-layer.ts`):** activado `castShadow` (`1024×1024`) sobre las 2 fuentes de luz cálidas más cercanas al jugador.

## 3. Test
- `npm --prefix frontend test`: suite completa en verde.
- `npm --prefix frontend run build`: `tsc --noEmit && vite build` sin errores.
