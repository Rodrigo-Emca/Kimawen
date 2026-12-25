# 23 - Sistema Híbrido de Audio, Música (BGM), Ambiente y SFX

- **Rama:** `023-feature-sistema-audio-musica-y-sfx`
- **Fecha:** 24/12/2026
- **Tarea asociada:** `T-050`
- **Referencia de diseño:** `referencias/01-vision-e-ideas/guia-audio-musica-y-sfx.md`

---

## 1. Problema / Mejora que dispara este desarrollo

Hasta `v0.5.0`, **Kimawen** contaba únicamente con el almacenamiento de preferencias de volumen (`AudioSettingsStore` de 2 canales) y controles visuales en *Ajustes*, pero **sin ningún motor de audio activo**: el menú inicial, el Test del Viajero, el valle HD-2D, los pasos del personaje, la tala, la granja, la Guía del Viajero y el cofre funcionaban completamente en silencio.

Se necesitaba un sistema de audio integral que:
1. Hiciera sonar el juego **desde hoy** con música acogedora, ambiente suave y efectos de sonido orgánicos (100 % libres de copyright).
2. Permitiera reemplazar **sin tocar código** cualquier pista o efecto por archivos reales `.ogg`/`.mp3` (por ejemplo de ElevenMusic, Kenney.nl CC0 o Freesound CC0) siguiendo exactamente los IDs de la guía de audio.
3. Separara los controles en **3 canales en vivo** (`Música`, `Ambiente` y `Efectos (SFX)`) tanto en el menú inicial como dentro de la Guía del Viajero.

---

## 2. Solución / Desarrollo implementado

Se diseñó un **Motor Híbrido de Audio (File-First + Síntesis Cálida Web Audio API)** respetando estrictamente la arquitectura modular por capas (`core/` puro sin DOM y `platform/` para Web Audio API):

### A. Núcleo puro de catálogo y ajustes (`src/core/`)
- [types.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/core/types.ts) y [audio-settings.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/core/services/audio-settings.ts):
  - Extensión de `AudioSettings` a **3 canales** (`musicVolume`, `ambientVolume`, `sfxVolume`) con compatibilidad hacia atrás para saves previos de 2 canales y clave legacy `kymos_audio_settings`.
  - Patrón reactivo (`subscribe()`) + singleton compartido `getAudioSettingsStore()` para ajustar volúmenes en vivo desde cualquier modal.
- [audio-catalog.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/core/audio/audio-catalog.ts) y [index.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/core/audio/index.ts):
  - Catálogo tipado con los **35 cues** definidos en la guía (`6` pistas BGM, `3` capas ambientales y `26` SFX de UI, Libro, Movimiento, Tala/Minería, Granja, Cofre/Mochila y Emotes).
  - Funciones puras testeadas: `resolveFootstepSurface()`, `pickFootstepSfxId()`, `resolveHarvestHitSfxId()`, `parseAudioManifest()` y `resolveManifestTrackUrl()`.

### B. Motor híbrido Web Audio API (`src/platform/audio/`)
- [audio-engine.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/platform/audio/audio-engine.ts):
  - `KimawenAudioEngine` (`getAudioEngine()`) con desbloqueo automático de `AudioContext` en el primer gesto del jugador, 3 buses de ganancia en vivo, crossfades suaves entre escenas, cooldown anti-spam por SFX, variación orgánica de tono (`pitchJitter`) y atenuación automática al cambiar de pestaña (`visibilitychange`).
  - Lectura de `public/audio/manifest.json`: si un ID tiene un `.ogg`/`.mp3` registrado, se decodifica y reproduce desde caché (`AudioBuffer`); si no, cae limpiamente al sintetizador cálido sin generar errores 404.
  - Exposición de `getActiveCredits()` para mostrar automáticamente acreditaciones (como *"Made with ElevenMusic"*) en **Acerca** y **Ajustes > Audio**.
- [procedural-sfx.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/platform/audio/procedural-sfx.ts) y [procedural-bgm.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/platform/audio/procedural-bgm.ts):
  - Síntesis orgánica cálida (ruido rosa/marrón filtrado para pergamino, pasos, agua y brisa; voces pulsadas tipo kalimba/guitarra/arpa y flauta suave para las pistas BGM y silbido).

### C. Integración de eventos en vistas y UI
- **Escenas y BGM** ([main.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/main.ts), [world.view.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/world/world.view.ts)):
  - Pantalla inicial: `bgm_menu_atardecer` + `amb_viento_y_pajaros`.
  - Test del Viajero / Creador: `bgm_test_viajero` + `amb_viento_y_pajaros`.
  - Valle jugable: `bgm_valle_dia` + `amb_viento_y_pajaros` (con crossfade a `bgm_libro_viajero` al abrir la Guía del Viajero y retorno al cerrar).
  - Editores `#dev-*`: silencio limpio (`stopSceneAudio()`).
- **SFX conectados:**
  - Menú inicial y notas ([title-menu.controller.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/title-menu/title-menu.controller.ts), [main.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/main.ts)): `sfx_ui_hover`, `sfx_ui_click`, `sfx_notif_suave` y créditos dinámicos en *Acerca*.
  - Test del Viajero ([traveler-quiz.view.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/character-creator/traveler-quiz.view.ts)): `sfx_ui_click`, `sfx_carta_voltear`.
  - Movimiento y emotes ([world-viewport.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/scenes/world/world-viewport.ts)): pasos por superficie (`pasto`, `tierra/arado`, `madera` en puentes/muelles), `sfx_salto`, `sfx_aterrizaje`, `sfx_emote_silbido`.
  - Tala, minería, granja y almacenamiento ([world.view.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/world/world.view.ts), [chest-storage-modal.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/world/chest-storage-modal.ts)): `sfx_tala_golpe`, `sfx_minar_golpe`, `sfx_tala_caida`, `sfx_sembrar`, `sfx_regar`, `sfx_cosechar`, `sfx_cofre_abrir`, `sfx_cofre_cerrar`, `sfx_mochila_abrir`, `sfx_item_tomar`, `sfx_item_soltar`, `sfx_item_error`.
  - Guía del Viajero y Atlas ([game-menu.view.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/world/game-menu.view.ts), [player-world-map.view.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/world/player-world-map.view.ts)): `sfx_libro_abrir`, `sfx_libro_cerrar`, `sfx_libro_pagina`, `sfx_mapa_marcador`.
- **UI de Ajustes de 3 canales y Manifiesto Plug-and-Play:**
  - [settings-modal.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/title-menu/settings-modal.ts), [title-settings-modal.css](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/styles/title-settings-modal.css) y [game-menu-sections.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/world/game-menu-sections.ts): 3 deslizadores en vivo (`Música`, `Ambiente`, `Efectos (SFX)`) con sonido de muestra al soltar `Efectos (SFX)`.
  - [manifest.json](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/public/audio/manifest.json) y [README.md](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/public/audio/README.md) listos para enchufar pistas reales `.ogg`/`.mp3`.

### D. Integración en el Editor del Desarrollador (`#dev-interactions`, solo DEV)
- **Sonidos por objeto** ([types.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/core/gameplay/types.ts), [catalog.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/core/gameplay/catalog.ts), [dev-audio-panel.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/dev-editor/dev-audio-panel.ts)):
  - Nueva propiedad opcional `sounds?: ObjectAudioConfig` en `gameplay-data.json` (`onHitSfx`, `onDestroySfx`, `onOpenSfx`, `onCloseSfx`, `onPlantSfx`, `onWaterSfx`, `onHarvestSfx`, `onInspectSfx`, soportando automático, cualquier SFX del catálogo o `'none'` silencio explícito).
  - Tarjeta **`🔊 Sonidos del Objeto`** embebida en cada objeto dentro de `#dev-interactions → 🌲 Objetos del Mapa`, con botón **`▶ Probar`** y reproducción sincronizada en el Simulador InPlay ([dev-interaction-simulator.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/dev-editor/dev-interaction-simulator.ts)) y en el juego real ([world.view.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/world/world.view.ts)).
- **Estudio de Música y Sonidos (`#dev-interactions → 🎵 Música y Sonidos`)**:
  - Nueva 4ª pestaña en [dev-interactions.view.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/dev-editor/dev-interactions.view.ts) con mezclador en vivo (3 canales), reproducción/prueba de las 6 pistas BGM, 3 ambientes y 26 SFX, escaneo de archivos reales `.ogg`/`.mp3` en `frontend/public/audio/`, asignación directa en `manifest.json` (con recarga en vivo vía `reloadManifest()`) y editor de créditos.
  - Plugin solo-dev [vite-dev-audio-plugin.mjs](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/scripts/vite-dev-audio-plugin.mjs) (`GET/PUT /__dev/audio`) y repositorio [dev-audio-repository.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/src/ui/dev-editor/dev-audio-repository.ts), 100 % excluidos del bundle de Producción.

---

## 3. Test

Comandos ejecutados y verificados en esta rama:

- `npm --prefix frontend test` → **28 suites / 196 pruebas aprobadas (`0` fallos)**, incluyendo las pruebas de [audio-catalog.test.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/tests/audio-catalog.test.ts) (`resolveObjectActionSfx`, superficies, manifest) y [audio-settings.test.ts](file:///C:/Users/Users/Desktop/Repositorios/Kimawen/frontend/tests/audio-settings.test.ts).
- `npm --prefix frontend run build` (`tsc --noEmit && vite build --base=./`) → **0 errores de TypeScript**, build limpio y **`dist_dev_chunks=0`**.
- `npm --prefix backend test` → **23 pruebas aprobadas (`0` fallos)**.
