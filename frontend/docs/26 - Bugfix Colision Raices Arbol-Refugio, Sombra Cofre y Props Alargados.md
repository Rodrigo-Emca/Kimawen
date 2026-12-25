# 26 — Bugfix Colisión Raíces Árbol-Refugio, Sombra del Cofre y Profundidad en Props Alargados

- **Fecha:** 25/12/2026
- **Rama:** `026-bugfix-colision-arbol-refugio-y-sombra-cofre` (`29e02f1`)
- **Versión objetivo:** `v0.7.0`

## 1. Problema / Mejora que dispara este desarrollo
- El Gran Árbol-Refugio (`5×4`) bloqueaba una caja rectangular demasiado amplia impidiendo caminar por el claro de tierra entre sus raíces y la fogata.
- El cofre con musgo daba sensación de flotar respecto al terreno por su sombra de contacto, y props alargados `2×1`/`1×2` (cofre y tronco con musgo) presentaban solapamientos de profundidad al caminar delante/detrás/costado.

## 2. Solución / Desarrollo implementado
- **Contorno orgánico de 3 círculos en `src/core/world/collision.ts`:** reemplazada la caja rectangular del Gran Árbol-Refugio por 3 círculos ceñidos al tronco central y raíces laterales, liberando el espacio frontal hacia la fogata y el hueco.
- **Sombra de contacto y profundidad ortográfica en `src/scenes/editor/props-layer.ts` y `src/scenes/world/world-viewport.ts`:** ajustada la base visual del cofre y agregado sesgo de profundidad ortográfico (`resolveElongatedPropDepthBias`) para props alargados `2×1`/`1×2`.

## 3. Test
- `npm --prefix frontend test`: suite completa en verde.
- `npm --prefix frontend run build`: `tsc --noEmit && vite build` sin errores.
