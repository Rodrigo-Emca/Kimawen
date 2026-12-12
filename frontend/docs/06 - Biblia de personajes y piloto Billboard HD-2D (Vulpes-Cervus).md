# 06 - Biblia de personajes y piloto Billboard HD-2D (Vulpes-Cervus)

- **Fecha:** 2026-12-06
- **Versión:** v0.1.0 *(en desarrollo sobre rama `006-feature-seleccion-y-creacion-de-personajes`)*
- **Tipo:** Feature

## 1. Problema / Mejora que dispara este desarrollo

Hasta el hito `#005`, el personaje jugable del Vertical Slice era un placeholder armado con cubos 3D (`BoxGeometry`), visualmente desconectado de la dirección de arte **Soft Pixel Art / HD-2D** del valle y sin reflejar todavía el sistema de **especies híbridas bípedas** de Kymos. Adicionalmente:

- Las reglas de diseño de personajes vivían únicamente en un borrador `.docx` externo.
- Las carpetas de borradores conceptuales (`public/concepts/escenarios/` y `public/concepts/personajes/`, ~12.8 MB en conjunto) estaban ubicadas dentro de `public/`, provocando que Vite las copiara innecesariamente al build de producción (`dist/`).
- Antes de producir múltiples personajes y construir la pantalla de creación en **Iniciar nueva aventura**, era indispensable validar en el mapa real el formato técnico de renderizado y animación (caminar, correr, girar la cámara 360° con `Q`/`E`) con un primer personaje piloto.

## 2. Solución / Desarrollo implementado

Se estableció la documentación maestra de personajes, se limpió `public/` de borradores de referencia y se completó el **Paso 1 (Laboratorio de Personaje en Mapa)** con **`Vulpes-Cervus` (Zorro + Ciervo)** vestido con la **túnica inicial básica común** (lino natural con cinturón de cuerda trenzada, manos vacías):

1. **Biblia de Personajes y limpieza de `public/`:**
   - Consolidación de la guía oficial en `docs/biblia-de-personajes.md`: mandamientos inamovibles (anatomía 100 % bípeda, catálogo cerrado pre-diseñado, Soft Pixel Art, vestimenta inicial común, acceso abierto a roles, 8 stats base inmutables y nomenclatura latina con orden flexible/eufónico para las 9 especies base y los 36 híbridos simétricos).
   - Traslado de todo `public/concepts/` (`escenarios/`, `personajes/` y galerías internas) a `Kymos/referencias/concepts/` (fuera de Git y de `dist/`), reduciendo ~12.8 MB del build final.
2. **Pipeline Soft Pixel Art y Set Piloto de 3 Personajes (`T-020` · Pasos 1 y 2):**
   - **Paso 1 (`Vulpes-Cervus` · Zorro + Ciervo):** Generación y procesamiento de spritesheet `3×3` (`576×576`, celdas `192×192` transparentes, `232 KB`) con Fila 0 Frente, Fila 1 Perfil derecho (espejable a izquierda) y Fila 2 Espalda (Reposo, Paso A y Paso B), más retrato frontal `256×256` (`56.8 KB`). Ajuste de calidad tras prueba visual en navegador: anclaje horizontal de cada frame al **eje central de la cabeza/torso** (eliminando desplazamientos laterales causados por el movimiento de la cola), estabilización frontal de cabeza/hombros al caminar hacia la cámara y eliminación del balanceo `rotation.z` en vistas frontal/espalda.
   - **Paso 2 (`Procyon-Bubo` · Mapache + Búho y `Procyon-Hydrochoerus` · Mapache + Carpincho):** Generación y recorte del set piloto de 3 siluetas bien contrastantes (esbelto con astas, alado con pico/garras y robusto redondeado), todos vistiendo exactamente la misma **túnica inicial de lino color crema con cinturón de cuerda de cáñamo y manos vacías**. Se normalizó la altura del cuerpo sin astas (`MaxHeightPx` `150–154 px` con pies fijos en `baselineY = 182`) para que la línea de ojos, hombros, cinturón y densidad de píxel coincidan 1:1 en el mundo 3D y en los retratos `256×256` (`procyon-bubo`: `251.7 KB` + `35.2 KB`; `procyon-hydrochoerus`: `249.1 KB` + `33.3 KB`).
3. **Motor Billboard HD-2D Direccional sincronizado a cámara (`Q`/`E`):**
   - Módulo puro `src/core/world/player-sprite-direction.ts` que calcula la orientación relativa `playerFacingRad - cameraYawRad` con histéresis de `±6°` en diagonales (anti-parpadeo) y secuencia de caminata de 4 tiempos (`Paso A → Neutro → Paso B → Neutro`).
   - Reemplazo del placeholder de cubos en `src/scenes/world/player-mesh.ts` por un Billboard HD-2D Soft Pixel Art con compensación de perspectiva isométrica, sombra de contacto, respiración en reposo, rebote vertical al caminar/correr e inclinación sutil hacia adelante solo en perfil lateral.
   - Sincronización en tiempo real en `src/scenes/world/world-viewport.ts` al moverse y también al rotar la cámara estando quieto (`Q`/`E` o clic en rueda).
4. **Núcleo de Datos, Stats, Nombres y Pantalla de Creación (`T-019`, `T-021` y `T-022` · Pasos 3, 4 y 5):**
   - Capa pura `src/core/characters/` alimentada desde `catalog-data.json` con las 9 especies base latinas, presupuesto fijo inmutable de **25 puntos** en los 8 atributos, generador aleatorio acogedor por género, `CharacterNameRegistry` con unicidad insensible a mayúsculas y gancho asíncrono listo para `Kymos-Backend` (`T-007`), y `CharacterProfileStore`.
   - Pantalla `src/ui/character-creator/` (lazy) al pulsar **✦ Iniciar aventura** con validación en vivo, botón **🎲 Aleatorio**, selector de género, grilla de especies con retratos, vista previa animada 2D (`Frente/Perfil/Espalda` · `Caminar/Quieto`) y barras de los 8 stats.
   - Integración de punta a punta en `WorldView` y `WorldViewport`: el personaje elegido entra al valle con su spritesheet direccional real, insignia compacta en el HUD y ficha completa con sus 8 stats en el menú de pausa (`Esc` / `☰`).
5. **Herramienta Dev de Personajes, Stats y Matriz 9×9 (`T-023` · Paso Extra, Solo DEV):**
   - Acceso **🐾 Personajes y Stats** dentro de **🛠 Desarrollador** (`import.meta.env.DEV`, 100 % excluido de Producción) y middleware solo-dev `/__dev/characters` en `scripts/vite-dev-characters-plugin.mjs` que persiste cambios en `src/core/characters/catalog-data.json`.
   - Incluye sección **⊞ Matriz 9×9 de Especies Base e Híbridos** minimizada por defecto (con acceso simétrico `A+B = B+A`, creación de fichas borrador de 25 pts y auto-minimizado al elegir personaje), inspector con spritesheet animado y editor de los 8 stats con control de presupuesto.

- **Archivos afectados:**
  - `docs/biblia-de-personajes.md`, `docs/README.md`, `docs/direccion-de-arte-y-escenarios.md`, `docs/arquitectura-modular.md`, `docs/tareas-pendientes.md`, `docs/ESTADO-ACTUAL.md`.
  - `public/concepts/*` — retirados de `public/` y movidos a `Kymos/referencias/concepts/`.
  - `public/assets/characters/{vulpes-cervus,procyon-bubo,procyon-hydrochoerus}/{spritesheet.png, portrait.png}`.
  - `src/core/characters/{catalog-data.json, catalog.ts, types.ts, name-registry.ts, name-generator.ts, profile-storage.ts, index.ts}`.
  - `src/core/world/player-sprite-direction.ts`, `src/core/world/index.ts`.
  - `src/scenes/world/player-mesh.ts`, `src/scenes/world/world-viewport.ts`.
  - `src/ui/character-creator/{character-creator.view.ts, sprite-preview.ts}`, `src/styles/character-creator.css`.
  - `src/ui/world/world.view.ts`, `src/styles/world-hud.css`, `src/main.ts`, `index.html`.
  - `src/ui/dev-editor/{dev-launcher.ts, dev-characters.view.ts, dev-characters-repository.ts, dev-species-matrix.ts}`, `src/styles/dev-characters.css`, `scripts/vite-dev-characters-plugin.mjs`, `vite.tunnel.config.mjs`, `tsconfig.json`.
  - `tests/player-sprite-direction.test.ts` (9 tests) y `tests/characters-core.test.ts` (11 tests).

## 3. Test

- **Tests automatizados:** `npm --prefix Kymos-Frontend test` → **`12` archivos / `70` tests en verde** (incluyendo 9 de `player-sprite-direction.test.ts` y 11 de `characters-core.test.ts`).
- **Compilación / Tipado:** `npm --prefix Kymos-Frontend run build` (`tsc --noEmit && vite build --base=./`) → **limpio en `1.63s`**; verificado **`dist/concepts = 0`** y **`dist/dev-* = 0`** (Editor de Mapas y Editor de Personajes 100 % excluidos de Producción).
- **Pruebas manuales:** Validado en navegador por el usuario todo el flujo: creación de personaje, entrada al valle con los 3 híbridos piloto, movimiento/cámara 360°, ficha de pausa y herramienta Dev de Personajes y Stats con Matriz 9×9 colapsable.
