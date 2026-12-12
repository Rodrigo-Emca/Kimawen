# 12 - Fixes Post-Release, Menú Principal Inteligente, Notas de Versión y Salida del Libro

> **Fecha:** 11/12/2026  
> **Rama:** `012-bugfix-menu-principal-version-y-libro` *(espejo en `Kymos-Frontend` y `Kymos-Backend`)*  
> **Cobertura:** Bugs `B-005` y `B-006`, Mejoras `#04`, `#28`, `#29`, `#30` y Tareas `T-030`, `T-038`, `T-039`.

---

## 1. Resumen de cambios implementados

### 1.1. Armonía de tamaño `✕` vs `⛶` (`B-005`) y acceso «Salir de la partida» (`#30` / `T-039`)
- **`src/styles/game-menu.css`:**
  - `.gmenu-top-close-btn` igualado al píxel con `.global-fullscreen-btn` (`40×40px`, `border-radius: 11px`, borde dorado cálido y misma elevación), ajustando `.gmenu-topbar` (`min-height: 64px`, `padding: 12px max(60px, ...) 12px 14px`) para alineación vertical y separación uniforme de `8px` junto a `⛶`.
  - Nuevo botón `.gmenu-top-exit-btn` (`height: 40px`, `border-radius: 11px`, acento terracota cálido) y contenedor flotante `.gmenu-hub-top-actions` en la Portada del libro.
- **`src/ui/world/game-menu-sections.ts` y `src/ui/world/game-menu.view.ts`:**
  - Al pulsar **`Esc`** en partida (Portada de la Guía del Viajero), el jugador ve directamente arriba a la derecha junto a `⛶` los botones **`🚪 Salir de la partida`** y **`✕`**.
  - En todas las pestañas abiertas del libro (Mapa, Equipo, Inventario, Misiones, etc.), la barra superior también incluye **`🚪 Salir`** junto a `✕` y `⛶`, respetando etiquetas personalizadas en pruebas dev (`exitLabel`).
  - **Escalado proporcional de la Portada del Libro y corrección móvil (`game-menu.css`):** en pantallas de laptop, escritorio y pantalla completa la portada radial escala dinámicamente en relación al viewport (`--hub-cover-w`, `clamp()` en altura, medallón, retrato, rombos y etiquetas) sin scroll vertical; en móvil (`≤ 920px`) se reservó una cabecera superior fija (`68px`) para evitar que `Salir de la partida`, `✕` y `⛶` se superpongan sobre «GUÍA DEL VIAJERO».

### 1.2. Versión visible automatizada desde `package.json` (`B-006` / `#04`)
- **`src/config/app-version.ts`:** lee `version` directamente desde `package.json` (`APP_VERSION`) y expone `formatAppVersionLabel()` (`Kymos · vX.Y.Z`).
- **`index.html`, `src/main.ts` y `src/ui/title-menu/title-menu.controller.ts`:** eliminada toda referencia estática a `v0.1.0`; el badge superior izquierdo y el mensaje `Acerca` se actualizan automáticamente ante cada futuro incremento SemVer (`npm version`).

### 1.3. Menú principal inteligente y regla de 1 sola partida por jugador/email (`#29` / `T-038`)
- **`src/core/services/title-menu-state.ts` (lógica pura sin DOM):**
  - **Sin partida guardada:** **Iniciar aventura** en 1.er lugar (primario) y **Continuar viaje** visible pero `disabled` con tooltip explicativo.
  - **Con partida existente:** **Continuar viaje** sube al 1.er lugar (primario, con chip del personaje guardado) y el 2.º botón pasa a **Iniciar nueva aventura**.
  - `clearSavedAdventureLocalData()`: elimina limpiamente el perfil activo (`kymos_active_character_v1`), la exploración/marcadores locales del mapa (`kymos.player.world-discovery.v1`) y libera el nombre anterior en `CharacterNameRegistry` (`kymos_character_names_v1`).
- **`src/ui/title-menu/new-adventure-confirm-modal.ts`:** modal accesible (`role="alertdialog"`) mostrando el retrato/nombre del personaje actual y advirtiendo que solo se permite **1 partida por jugador/email**, requiriendo confirmación explícita antes de borrar y reiniciar.
- **`src/ui/title-menu/title-menu.controller.ts`:** navegación por teclado (`↑`/`↓`, `W`/`S`) actualizada para respetar el orden dinámico del DOM y omitir botones deshabilitados.

### 1.4. Notas de la Versión y Ventana de Mantenimiento en hora Argentina (`#28` / `T-030`)
- **`src/config/release-notes.ts` y `public/release-status.json`:** catálogo de notas orientadas al jugador sincronizado con `APP_VERSION` + manifiesto liviano opcional para configurar ventanas de actualización programada (`startsAt` / `endsAt` en ISO-8601 `UTC-3`).
- **`src/core/services/release-status.ts` (lógica pura sin DOM):**
  - `formatArgentinaDateTime()` / `formatArgentinaWindow()` en `America/Argentina/Buenos_Aires` con `hourCycle: 'h23'`.
  - `evaluateMaintenanceWindow()` diferenciando `none`, `upcoming` (aviso previo con fecha/hora ART), `active` (menú visible pero bloqueando *Iniciar* y *Continuar* con **«Actualización de versión en progreso»**) y `ended`.
  - `ReleaseNotesSeenStore` (`kymos_last_seen_version_v1`): muestra badge `NUEVO` y notificación en el menú principal una sola vez cada vez que sube la versión.
- **`src/ui/title-menu/release-notes-modal.ts` y `src/main.ts`:** badge de versión clicable en la barra superior, banner dinámico en el menú principal, modal de novedades + historial, reevaluación periódica cada 30 s y soporte de vista previa solo-DEV (`?maintenance=active` y `?maintenance=upcoming` bajo `import.meta.env.DEV`).

---

## 2. Verificación y pruebas

- **Nuevas suites de pruebas unitarias:**
  - `tests/release-status.test.ts` (9 tests: sincronización `package.json`, fases `none`/`upcoming`/`active`/`ended` en ART, formato `h23` en medianoche, `ReleaseNotesSeenStore` y merge de manifiesto).
  - `tests/title-menu-state.test.ts` (4 tests: sin partida, con partida, mantenimiento activo y borrado limpio de partida/mapa/nombre).
  - `tests/game-menu.test.ts` (+1 test: presencia del botón «Salir de la partida» y cierre `✕` en portada y topbar).
- **Resultados:**
  - `npm --prefix Kymos-Frontend test` → **`17/17` archivos · `127/127` tests aprobados**.
  - `npm --prefix Kymos-Frontend run build` → compilación TypeScript + Vite exitosa (`2.09s`, **`dist_dev_files=0`**).
