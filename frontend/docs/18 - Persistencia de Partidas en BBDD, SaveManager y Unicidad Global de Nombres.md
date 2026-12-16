# 18 - Persistencia de Partidas en BBDD, SaveManager y Unicidad Global de Nombres

- **Fecha:** 2026-12-16
- **Rama:** `018-feature-persistencia-partidas-bbdd`
- **Versión objetivo:** `v0.4.0` (`MINOR`)
- **Tareas cerradas:** `T-007` (Frontend) · sincronizada con Backend `T-003`, `T-005` y `T-007`.

## Resumen

Se implementó la capa completa de persistencia local + nube de partidas para Kimawen, manteniendo el modo invitado 100 % funcional sin conexión y sumando sincronización multi-dispositivo, control optimista de conflictos (`409 SAVE_CONFLICT`) y validación global de nombres de personaje en tiempo real.

## Cambios principales

1. **Contrato extensible de guardado (`src/core/save/types.ts`, `save-serializer.ts`):**
   - `KimawenSavePayloadV1` (`schemaVersion: 1`) organizado en 8 bloques modulares:
     - **Activos hoy:** `character`, `location` (`mapId`, `x`, `z`, `facingRad`), `inventory` (equipamiento + bolsa) y `world` (descubrimiento y hasta 25 marcadores propios).
     - **Tipados y reservados para futuras etapas:** `economy` (`coins`), `inventory.chests`, `homestead` (deltas de parcela personal editable: `tileOverrides`, `placedObjects`, `removedObjectIds`, `crops`), `quests` (`active`, `completed`) y `worldFlags` (banderas de eventos/NPCs condicionales entre dispositivos).
   - `normalizeSavePayload()` valida, sanitiza y completa valores por defecto en partidas parciales o versiones previas; `restoreEquipmentFromSaveInventory()` reconstruye el equipo de forma segura mediante `findInventoryItemById()`.
2. **Motor `SaveManager` (`src/core/save/save-manager.ts`):**
   - Persistencia local siempre prioritaria (`kimawen_save_envelope_v1`, sincronizada con `CharacterProfileStore` y `kimawen.player.world-discovery.v1`).
   - Sincronización automática al iniciar sesión (`syncOnAuthChange`): descarga desde `GET /api/saves`, vincula partidas de invitado si la nube está vacía, o detecta divergencias abriendo `SaveConflictModal` (`src/ui/title-menu/save-conflict-modal.ts`).
   - Control de conflictos `409 SAVE_CONFLICT` (`expectedVersion` / `forceOverwrite`) y liberación atómica en nube con `DELETE /api/saves` al reiniciar partida o eliminar la cuenta.
3. **Integración in-game (`WorldViewport`, `WorldView`, `GameMenuView`, `ConnectionHealthModal`, `main.ts`):**
   - Restauración segura de coordenadas `(x, z, facingRad)` si el tile sigue siendo transitable (`isTileWalkable`), con respaldo automático al punto de aparición seguro.
   - **Modelo híbrido inteligente de autoguardado:**
     - **En línea (orbe verde):** autoguardado en eventos clave (equipar, cambiar mapa, abrir libro, salir), cada **3 minutos** solo si hubo cambios (`fingerprint` distinto), y al ocultar/cerrar pestaña (`visibilitychange`/`pagehide`) con `keepalive: true`.
     - **Sin conexión (orbe rojo):** autoguardado online pausado; guarda periódicamente en local (`localStorage` en navegador con aviso de guardar manualmente y no cerrar pestaña; archivo persistente del sistema en PC Electron) y sincroniza automáticamente al recuperar red (`online`).
     - **Modo invitado (orbe gris):**
       - En **Navegador / Móvil / Tablet (`web`)**: no guarda ni en BBDD ni en local (`AUTH_REQUIRED`), los botones **`💾 Guardar`** (Libro + Salud de Conexión) se muestran en gris y al pulsarlos abren `AuthRequiredToSaveModal` (*«Para guardar tu progreso, por favor registrate o logueate con tu cuenta»*) enlazado a `AccountModal`: con **Google** guarda al regresar del OAuth vía handoff temporal en `sessionStorage`, y con **Correo / Contraseña** exige correo verificado (avisando *«Validá tu mail»* si falta verificar).
       - En **App instalada de PC (`pc`)**: permite jugar y guardar offline localmente en el sistema, recomendando registrarse o iniciar sesión para respaldar en la nube.
   - **Rediseño del HUD superior:** eliminada la tarjeta redundante de ubicación (`Parcela Inicial`); la tarjeta superior izquierda ahora integra el ícono del libro **`📖`** (abre la portada), el **nombre del personaje** (abre Perfil y Equipo), el **orbe de estado de conexión** (tooltip en hover + clic abre `ConnectionHealthModal`) y el **nombre del mapa actual** debajo. A la derecha queda el botón **`🗺`** alineado junto a **`⛶`**.
   - Botón **`💾 Guardar`** siempre visible en la portada y en la barra superior de todas las secciones del libro (`Esc`), con estados visuales **spinner `Guardando...`**, **`✓ Guardado`** y **`⚠ En local` / `⚠ Reintentar`**.
   - **Guardado automático al salir:** pulsar **`🚪 Salir de la partida`** muestra el aviso **«Volviendo al menú · Guardando partida...»**, espera la sincronización (con tope seguro de `4.5 s` y Plan B local) y recién entonces regresa al menú principal.
4. **Unicidad global en Creador de Personaje (`character-creator.view.ts`, `character-onboarding.controller.ts`):**
   - `CharacterNameRegistry` conectado a `GET /api/characters/check-name` con *debounce* de `240 ms`, estado visual `⏳ Comprobando disponibilidad...` y degradación limpia offline.
   - Manejo de carrera en `onConfirm`: si otro jugador reservó el nombre en el mismo instante (`409 NAME_TAKEN`), el creador permanece abierto mostrando el aviso sin perder la especie elegida.

## Verificación

- `npm --prefix frontend test`: `163/163` pruebas en verde (`23/23` archivos, incluyendo `tests/save-serializer.test.ts` y `tests/save-manager.test.ts`).
- `npm --prefix frontend run build`: compilación limpia sin chunks ni strings de desarrollo (`dev_chunks=0`, `dev_strings=0`).
