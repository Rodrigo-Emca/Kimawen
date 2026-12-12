# 07 - Sistema de personajes, Mi Perfil, Pantalla Pixel Art 16-bit y Test del Viajero

- **Rama:** `006-feature-seleccion-y-creacion-de-personajes`
- **Fecha de cierre:** 07/12/2026
- **Tareas completadas:** `T-019`, `T-020`, `T-021`, `T-022`, `T-023`, `T-024`, `T-025`, `T-027`, `T-028`, `T-029`, `T-031`, `T-032` (`T-026` entregada en `20/45` y pausada para retomar en una etapa posterior).

---

## 1. Resumen de lo construido

### Catálogo y Arte Soft Pixel Art (`20 / 45`)
- **9 / 9 especies puras de referencia** (`vulpes`, `felis`, `procyon`, `bubo`, `hydrochoerus`, `ursus`, `meles`, `castor`, `cervus`) registradas con `playable: false` (modelos de referencia ocultos al jugador, visibles y testeables desde el Editor Dev).
- **11 / 36 híbridos jugables** (`playable: true`): Grupo C `Procyon` completo (`6/6`) y `5/8` de Grupo A `Vulpes`. Todos comparten túnica inicial común de lino, spritesheet direccional `3×3` (`576×576`), retrato `256×256`, `faceRig` calibrado y 8 stats base que suman exactamente `25` puntos.

### Personaje In-Game y Panel «Mi Perfil»
- Render direccional sincronizado con la rotación de cámara (`Q`/`E`), salto corto cosmético con `Space` y partículas cálidas de polvo (`src/core/world/player-jump.ts`, `src/scenes/world/dust-particles.ts`).
- Animaciones de inactividad expresivas a los 15–20 s (`sleep`, `whistle`, `play`) con gestos faciales pixel art sobre el spritesheet (`src/scenes/world/face-expression-canvas.ts`) y etiqueta opcional de nombre sobre el personaje (`player-nameplate.ts`).
- Menú contextual sobre el propio personaje y panel lateral **«Mi Perfil»** estilo Paper-Doll (*Diablo / Albion*), Bolsa paralela, barras `0–10 (+5)`, solapa de Actividades/Bonus en vivo y zoom `125%–250%` con rebote elástico desde `100%`.

### Pantalla Principal 100 % Pixel Art 16-bit (`T-032`)
- Nuevo renderizador nativo `480×270` (`image-rendering: pixelated`) en `src/scenes/title/`: cielo en atardecer rosa-dorado con dithering Bayer 2×2, nubes cálidas, montañas alpinas, colinas de pinos, árboles pixelados con brisa, cabaña humeante, huerta, lago reflectante, muelle con farolito, puente arqueado y luciérnagas, con menú centrado y chip del viajero guardado en *Continuar viaje* (sin parallax de mouse).

### Test del Viajero, 5 Cartas Revelables y Editor Dev (`T-029`)
- **Motor puro escalable** (`src/core/characters/personality-quiz.ts` + `quiz-data.json`): pondera los 8 stats y evalúa dinámicamente `getPlayableCharacters()`, compatible de inmediato cuando se agreguen los 25 híbridos restantes.
- **Flujo con transiciones de oscurecimiento cálido** (`src/ui/common/screen-transition.ts`): *Iniciar aventura* → 5 preguntas con regreso a pregunta anterior y confirmación al abandonar → **5 cartas boca abajo (`I`–`V`) con flip 3D** y ficha viva animada debajo → botón discreto `Elegir otro personaje` al revelar las 5 cartas (abre el menú completo preservado de *Crea tu Viajero*) o paso directo a **Nombre y Género**.
- **Herramientas Solo DEV (`import.meta.env.DEV`):**
  - Filtros en el catálogo de **🐾 Personajes y Stats** (`Todos`, `Jugables`, `Ocultos`, `Híbridos`, `Puros` + especie base).
  - **📜 Test del Viajero (`#dev-quiz`):** edición en disco de `quiz-data.json` (`/__dev/quiz`), analizador combinatorio exacto de los **1.024 caminos posibles** (cobertura `#1` y `Top 5` por especie + los 8 perfiles editables) y simulador interactivo en vivo + `▶ Probar Test`.

---

## 2. Verificación final
- **Pruebas unitarias (`npm test`):** `13` archivos / **`100` tests en verde**.
- **Compilación de Producción (`npm run build`):** limpia (`tsc --noEmit` + `vite build`), **`dist_dev_count = 0`** y **`dist_concepts = False`**.
