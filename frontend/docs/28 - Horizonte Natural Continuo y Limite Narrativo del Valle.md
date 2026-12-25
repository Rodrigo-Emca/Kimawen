# 28 — Horizonte Natural Continuo y Límite Narrativo del Valle

- **Fecha:** 25/12/2026
- **Rama:** `028-mejora-horizonte-natural-y-limite-valle` (`21a41cf`)
- **Versión objetivo:** `v0.7.0`

## 1. Problema / Mejora que dispara este desarrollo
- Al acercarse a los confines del mapa hexagonal se divisaba el fondo oscuro exterior del diorama. Se requería extender visualmente la naturaleza alrededor del valle sin alterar el área jugable y avisar con un mensaje narrativo si el jugador intenta ir más allá.

## 2. Solución / Desarrollo implementado
- **Horizonte natural de 40 tiles (`src/scenes/world/world-horizon-layer.ts`):** plano continuo de pradera, relieve sutil y bosques perimetrales rodeando completamente el mapa jugable para eliminar cualquier vacío negro.
- **Límite narrativo (`src/core/world/valley-boundary.ts`, `src/scenes/world/world-viewport.ts`):** detección al empujar manualmente o hacer clic fuera de los límites explorables, mostrando excusas inmersivas rotativas (*«No podemos ir más allá...»*).

## 3. Test
- `npm --prefix frontend test`: suite completa en verde.
- `npm --prefix frontend run build`: `tsc --noEmit && vite build` sin errores.
