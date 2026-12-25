# 29 — Acceso Interior al Gran Árbol-Refugio y Casa en el Árbol

- **Fecha:** 25/12/2026
- **Rama:** `029-feature-acceso-arbol-refugio-y-casa-interior` (`bf40efa`)
- **Versión objetivo:** `v0.7.0`

## 1. Problema / Mejora que dispara este desarrollo
- Se requería habilitar el acceso al interior del Gran Árbol-Refugio desde el hueco de su base en el valle jugable, con transición difuminada hacia un mapa dedicado de las copas (plataformas inferior y superior, escalera colgante, puente y porche) y acceso a un segundo mapa interior para la Casa en el Árbol, definiendo límites caminables, zonas colocables para mobiliario y modales de confirmación en cada cruce.

## 2. Solución / Desarrollo implementado
- **Núcleo puro de interiores (`src/core/interiors/`):**
  - `types.ts`, `tree-refuge-maps.ts`, `interior-navigation.ts`, `placement-zones.ts`, `index.ts`.
  - Geometría compartida (`CANOPY_UPPER_PLATFORM`, `CANOPY_LOWER_PLATFORM` ampliada, `CANOPY_LADDER_GEOM` angulada `~27.5°` con solapamiento continuo en ambos pisos, `CANOPY_BRIDGE_GEOM` paralela al píxel en ambos extremos y `CANOPY_HOUSE_PORCH`).
  - Zonas colocables validadas con reserva de accesos: plataforma inferior `5×7`, plataforma superior `4×4` (despejada sin telescopio fijo) y casa interior `10×5`.
- **Visor 2.5D y renderizador por capas reales (`src/scenes/interiors/`):**
  - `tree-canopy-renderer.ts`: fondo estático cacheado del valle visto desde arriba con texturas reales de la biblioteca, balanceo vivo de la escalera (`computeLadderSwayX`), ménsulas diagonales cortas apoyadas sobre la rama gruesa del árbol y separación en pasadas trasera/delantera siempre visibles (sin barandas fantasma).
  - `interior-viewport.ts`: zoom bloqueado al máximo (`lockZoom: true`) en las copas, mismo spritesheet animado de Kaelo sincronizado con el balanceo de la escalera, audio de pasos en madera, supresión de re-disparo tras rechazar un portal y overlay DEV (`G`) de zonas colocables.
- **Assets limpios (`public/assets/interiors/`):** `tree-refuge-base.png` (rama derecha y follaje 100 % continuos sin halos), `tree-house-body-abandoned.png` / `repaired.png` (cabaña fiel sin porche pegado) y `tree-house-interior-abandoned.png` / `repaired.png`.
- **Modales de confirmación «Madera y Pergamino» (`src/ui/world/world.view.ts`, `src/styles/world-hud.css`, `src/scenes/world/world-viewport.ts`):**
  - En el valle: se dispara justo frente al hueco (`<= 0.62` tiles) cuando el jugador intenta avanzar hacia adentro con teclado o mouse (o con `E` / aviso).
  - En interiores: pregunta antes de bajar al valle, entrar a la casa o salir al porche (`Aceptar` / `Rechazar`, `Enter` / `Esc`).

## 3. Test
- `npm --prefix frontend test`: `29/29` archivos · `207/207` tests en verde (incluyendo `tests/interiors.test.ts` con recorrido continuo por escalera hacia plataforma superior y validación de zonas colocables).
- `npm --prefix frontend run build`: `tsc --noEmit && vite build` sin errores.
