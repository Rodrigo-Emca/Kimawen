# 01 - Limpieza del prototipo base y pantalla inicial de Kymos

- **Fecha:** 2026-12-03
- **Versión:** v0.1.0 *(rama `001-inicio-de-proyecto`)*
- **Tipo:** Feature

## 1. Problema / Mejora que dispara este desarrollo

Tras completar la migración inicial de estructura multiplataforma en `00`, `Kymos-Frontend` todavía contenía el código del prototipo arcade 2D anterior (*Recolector 2D*). Para comenzar el verdadero desarrollo de **Kymos**, era necesario limpiar todos los módulos de aquel prototipo conservando únicamente las utilidades reutilizables, definir una primera paleta de colores cálida y tranquila, y construir la primera pantalla inicial con el menú de acceso del juego.

## 2. Solución / Desarrollo implementado

Se depuró `Kymos-Frontend` y se implementó la pantalla inicial animada de **Kymos** con estética tranquila, cálida y *soft-pixel* menos rígida/cuadrada:

- **Limpieza selectiva del código anterior:**
  - Se eliminaron 13 módulos del prototipo arcade (`game.ts`, `player.ts`, `enemy.ts`, `powerup.ts`, `collectible.ts`, `records.ts`, `renderer.ts`, `screen-state.ts`, `characters.ts`, `character-art.ts`, `audio.ts`, `input.ts`, `types.ts`) y sus 8 suites de tests asociadas.
  - Se conservaron y desacoplaron las utilidades reutilizables (`src/fullscreen.ts`, `src/audio-settings.ts` con clave `kymos_audio_settings`, `src/touch-joystick.ts`) junto a toda la infraestructura de compilación Web, Mobile y PC (Electron).
- **Paleta inicial *"Valle al Atardecer"* (`src/theme.ts`):**
  - Cielo y atmósfera cálida (`#2B243B`, `#5B4568`, `#DA8D6B`, `#F3C784`, `#FCE4B0`).
  - Naturaleza serena (`#3A5243`, `#5E8058`, `#88A96B`, `#B4C97D`).
  - Arquitectura y UI pergamino (`#FAF1DF`, `#EFE0C2`, `#352620`, `#7D5540`, `#A85644`, `#E8A85A`, `#FFD88A`).
- **Escena viva de fondo (`src/title-scene.ts`, `960×540`):**
  - Paisaje animado de atardecer en el valle con nubes a la deriva, bruma dorada entre montañas, arroyo con reflejos, cabaña en perspectiva 3/4 con techo de tejas, porche, chimenea con humo suave y farol iluminado, huerta, arco de piedra musgoso, pasto meciéndose y luciérnagas flotantes.
- **Pantalla inicial y menú de acceso (`index.html`, `src/style.css`, `src/main.ts`):**
  - Título **Kymos** con emblema de farol y tipografía *Fraunces* + *Pixelify Sans* + *Nunito*.
  - Menú translúcido cálido con bordes suavizados y opciones preparadas (*Iniciar aventura*, *Continuar viaje*, *Cuenta · Google / Email*, *Ajustes*, *Acerca de Kymos*), navegación con mouse/toque/teclado (`↑`/`↓`) y botón funcional de pantalla completa (`F` / `⛶`).
- **Ajuste de Electron (`electron/main.cjs`):**
  - Actualizado `backgroundColor` de la ventana a `#2b243b` para coincidir con el crepúsculo de la pantalla inicial.

- **Archivos afectados:**
  - `src/theme.ts`, `src/title-scene.ts`, `src/main.ts`, `src/style.css`, `index.html` — paleta inicial, escena viva y pantalla de menú de Kymos.
  - `src/audio-settings.ts`, `src/touch-joystick.ts`, `tests/audio-settings.test.ts` — desacoplamiento de utilidades reutilizables.
  - `tests/title-scene.test.ts` — pruebas unitarias de la paleta hexadecimal y generación determinista de luciérnagas.
  - `electron/main.cjs` — color de fondo inicial sincronizado con el tema.
  - `CHANGELOG.md`, `docs/mejoras-e-issues.md` — registro de cambios y backlog actualizado.

## 3. Test

- **Tests automatizados (`npm test`):** ejecutados con Vitest; **4 archivos de prueba, 12/12 tests aprobados** (`702 ms`: `fullscreen.test.ts`, `audio-settings.test.ts`, `touch-joystick.test.ts`, `title-scene.test.ts`).
- **Compilación y tipado (`npm run build`):** `tsc --noEmit && vite build --base=./` completado sin errores (`233 ms`; bundle `dist/` liviano de `23.66 kB` JS / `6.65 kB` CSS).
- **Prueba visual manual:** levantado servidor Vite en `http://localhost:5173/` y revisado por el usuario en navegador, validando menú inicial, movimiento suave, luciérnagas y rediseño de la cabaña/fondo.
