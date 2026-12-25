# Tareas Pendientes — Kymos Frontend

Tablero vivo de tareas planificadas, en curso y completadas de **Kymos-Frontend**. Cada tarea lleva ID correlativo (`T-001`, `T-002`...), prioridad, rama asociada (`#NNN`) y criterio claro de cierre.

## Resumen rápido

| ID | Tarea | Prioridad | Rama | Estado |
| :-: | :--- | :---: | :---: | :--- |
| T-001 | Definir arquitectura modular por capas y sistema de seguimiento en `docs/` | Alta | `#002` | Completada (03/12/2026) |
| T-002 | Integrar pantalla de acceso (Login Google / Email) conectada a AWS Amplify Gen 3 Auth + logo oficial y páginas legales | Alta | `#014` | Completada (16/12/2026) |
| T-003 | Configurar Three.js HD-2D Isométrico (escena jugable `src/scenes/world/`, luz cálida y cámara de seguimiento) | Alta | `#005` | Completada (06/12/2026) |
| T-004 | Implementar personaje jugable, colisiones reales, teclado/móvil, click-to-move A\* y menú contextual | Alta | `#005` | Completada (06/12/2026) |
| T-005 | Crear primer módulo de granja (parcelas interactivas en `src/core/farm/` / `src/core/gameplay/`) | Media | `#021` | Completada (17/12/2026) |
| T-006 | Construir UI del Libro de Tareas y primer diálogo con NPC literario | Media | Pendiente | Pendiente |
| T-007 | Conectar guardado local (PC/caché) + sincronización con `Kymos-Backend` | Alta | `#018` | Completada (16/12/2026) |
| T-008 | Fase 1 Editor · Modelo de datos de mapas por tiles (`80×80`), operaciones puras, Undo/Redo y JSON | Alta | `#004` | Completada (03/12/2026) |
| T-009 | Fase 2 Editor · Biblioteca de Recursos Soft Pixel Art organizada por temáticas | Alta | `#004` | Completada (03/12/2026) |
| T-010 | Fase 3 Editor · Botón "Desarrollador" y visor HD-2D Three.js con WASD, zoom y giro `Q`/`E` | Alta | `#004` | Completada (03/12/2026) |
| T-011 | Fase 4 Editor · Herramientas de pintado, selección múltiple/mover, contorno y Biblioteca | Alta | `#004` | Completada (05/12/2026) |
| T-012 | Fase 5 Editor · Guardado multimapa en `public/maps/`, selector previo y exportar/importar `.json` | Alta | `#004` | Completada (05/12/2026) |
| T-013 | Fase 6 Editor · Puente `MapLoader` para abrir mapas creados en el Editor desde la aventura | Media | `#005` | Completada (06/12/2026) |
| T-014 | Excluir el Modo Desarrollador / Editor de Mapas de compilaciones de Producción (`import.meta.env.DEV`) | Alta | `#004` | Completada (05/12/2026) |
| T-015 | Diseño + Editor · Variantes lógicas de tamaño por objeto (`<nombre>_WxH`) y redimensionado con 4 flechas en `Seleccionar` | Alta | Pendiente | Pendiente |
| T-016 | Arte + Biblioteca · Investigar y expandir variedad de árboles, plantas y objetos varios en Soft Pixel Art | Media | Pendiente | Pendiente |
| T-017 | Reglas de colocación de objetos por superficie (solo tierra, solo agua, orilla/puentes y semillas solo sobre Tierra Arada) | Alta | Pendiente | Pendiente |
| T-018 | Animaciones ambientales en juego (viento en árboles/plantas, movimiento en agua/ríos y posibles zonas de efecto pintables) | Media *(debatible)* | Pendiente | Pendiente |
| T-019 | Personajes · Catálogo tipado de especies latinas, 8 stats base, generador aleatorio y servicio de unicidad de nombre | Alta | `#006` | Completada (06/12/2026) |
| T-020 | Arte Personajes · Pipeline Soft Pixel Art con túnica inicial básica común y spritesheet direccional HD-2D (frente/costado/espalda, caminar/correr) | Alta | `#006` | Completada (06/12/2026) |
| T-021 | UI Creación de Personaje · Menú al iniciar nueva aventura (nombre único + aleatorio, género, selector de especie y panel de stats) | Alta | `#006` | Completada (06/12/2026) |
| T-022 | Mundo HD-2D · Integrar personaje elegido en `WorldView` con render direccional sincronizado a la rotación `Q`/`E` | Alta | `#006` | Completada (06/12/2026) |
| T-023 | Modo Desarrollador (Solo DEV) · Inspector y editor web de personajes, sus 8 stats base y Matriz 9×9 | Media | `#006` | Completada (06/12/2026) |
| T-024 | Personaje In-Game · Animaciones de inactividad (*Idle* expresivo a los 15–20 s: dormirse, silbar o distraerse + gestos faciales) | Media | `#006` | Completada (06/12/2026) |
| T-025 | Personaje In-Game · Salto corto cosmético con `Space` + partículas de polvo al correr (`Shift`) y aterrizar | Media | `#006` | Completada (06/12/2026) |
| T-026 | Arte + Catálogo · Producción paso a paso de los 42 personajes restantes de la Matriz 9×9 (9 puros + 33 híbridos) | Alta | `#006` | Pausada (`20/45`: 9/9 puras ocultas + 11/36 híbridos jugables · se retomará luego) |
| T-027 | Modo Desarrollador (Solo DEV) · Botón `▶ Probar en el mapa` directo desde el Editor de Personajes | Media | `#006` | Completada (06/12/2026) |
| T-028 | Personaje In-Game · Etiqueta opcional de nombre flotante sobre el personaje (semitransparente + resalte en hover, alternable en Pausa) | Baja | `#006` | Completada (06/12/2026) |
| T-029 | Diseño + UI · Test del Viajero (5 preguntas + 5 cartas revelables 3D), transiciones de oscurecimiento, menú completo preservado y Editor Dev del Test (`#dev-quiz`) | Media | `#006` | Completada (07/12/2026) |
| T-030 | Versionado + UI · Sistema de Notas de Parche, notificaciones en menú principal y avisos de actualización programada / mantenimiento (hora Argentina) | Alta | `#012` | Completada (11/12/2026) |
| T-031 | Personaje In-Game · Menú contextual al hacer clic en el Personaje ("Mi Perfil" estilo Paper-Doll, Bolsa paralela, Stats `0–10` + `5`, Actividades y zoom `125%–250%` elástico) | Alta | `#006` | Completada (06/12/2026) |
| T-032 | Pantalla Principal · Rediseño 100 % Pixel Art 16-bit (`480×270`) con atardecer rosa-dorado, montañas, pinos, robles, cabaña humeante, lago reflectante, muelle y puente | Alta | `#006` | Completada (06/12/2026) |
| T-033 | Mundo Maestro · Editor del Mundo Escala 6 WebP (`#dev-world`), métricas exactas (`km²`/rutas), sync Supabase `dev` y Mapa del Jugador estilo *Genshin Impact* (`M`) | Alta | `#008` | Completada (08/12/2026) |
| T-034 | Mapa del Jugador Inmersivo (`M`) a pantalla completa estilo *Genshin*, barra lateral con filtros anti-spoiler, hasta 25 marcadores propios (`≤25` chars) y fix de pestañas en `#dev-world` | Alta | `#008` | Completada (09/12/2026) |
| T-035 | UI Global · Botón de Pantalla Completa (`⛶`) fijo en esquina superior derecha en todas las pantallas (Web y Móvil) | Alta | `#009` | Completada (09/12/2026) |
| T-036 | Menú Inicial · Mover botón `🛠 Desarrollador` dentro del panel `⚙ Ajustes` (conservando exclusión estricta en `develop`/`main`/Producción) | Media | `#009` | Completada (09/12/2026) |
| T-037 | Menú General In-Game estilo *Hogwarts Legacy* en Pixel Art / Libro Antiguo (hub radial + barra superior integrando Mapa, Perfil, Inventario, Misiones y Ajustes) | Media | `#009` | Completada (09/12/2026) |
| T-038 | Menú Principal · Flujo inteligente de 1 partida por jugador/email (Continuar deshabilitado sin partida, reordenamiento y confirmación de borrado en Nueva aventura) | Alta | `#012` | Completada (11/12/2026) |
| T-039 | Libro In-Game + Fixes Post-Release · Igualar tamaño botón `✕` (`B-005`), automatizar versión `vX.Y.Z` desde `package.json` (`B-006`) y agregar botón visible «Salir de la partida» en el libro (`Esc`) | Alta | `#012` | Completada (11/12/2026) |
| T-040 | Mapamundi Editable · Motor cartográfico multicapa con costas por nodos, biomas/bosques en 3 densidades, sellos con límites, cuevas variadas, paneles plegables e integración en `#dev → Mundo` | Alta | `#013` | Completada (15/12/2026) |
| T-041 | Mapamundi Editable · Optimizar fluidez de `zoom +` (`>200%`) y paneo, más alineación del botón `⛶` en barra superior | Alta | `#013` | Completada (15/12/2026) |
| T-042 | Mapa del Jugador (`M` / Libro) · Reemplazar mapa estático por el nuevo Mapamundi Editable conservando niebla de guerra, límites de zoom y versionado sincronizado (`dev → develop → main`) | Alta | `#013` | Completada (15/12/2026) |
| T-043 | Jugabilidad + Modo Dev · Sistema de interactividad de objetos por PS (tala/recolección con herramientas por ataque y golpes/s), cultivos por semilla con tiempos de riego/brote/fruto y Editor Dev (`#dev-interactions`) | Alta | `#021` | Completada (17/12/2026) |
| T-044 | Almacenamiento Realista · Cofre en cuadrícula espacial (`12×8`) con tamaños `W×H`, stacks `1–10`, drag-drop de grupo / contador al clic y Mochila de 4 bolsillos auto-organizados con arte Soft Pixel Art del bolso gastado | Alta | `#022` | Completada (17/12/2026) |
| T-045 | Expansión de Almacenamiento · Compra de cofres adicionales en el pueblo, transporte como ítem en mochila o carreta y colocación libre en cualquier punto del mapa del jugador | Media | Por asignar | Pendiente |
| T-046 | Guía de Estilo UI (`Madera y Pergamino`) · Normalización de paleta, tokens CSS (`tokens.css`) y documentación oficial (`docs/guia-de-estilo-ui.md`) | Alta | `#022` | Completada (17/12/2026) |
| T-047 | Rediseño UI Almacenamiento Dual · Marcos de madera con brotes botánicos, cabeceras Mochila/Cofre igualadas en altura, fondos ilustrados integrados y slots biselados en pergamino | Alta | `#022` | Completada (17/12/2026) |
| T-048 | Rediseño UI Portada del Libro («Guía del Viajero») · Tapa de cuero cosido, esquineros dorados, filigrana, anillo conector de 8 rombos y medallón central del farol | Alta | `#022` | Completada (17/12/2026) |
| T-049 | Rediseño UI Páginas Internas del Libro Abierto · Hojas de pergamino cálido (`#EFE2C6`), separadores laterales de cuero a la derecha, Paper-Doll botánico y barras segmentadas | Alta | `#022` | Completada (17/12/2026) |
| T-050 | Sistema Híbrido de Audio · Motor Web Audio (BGM, Ambiente y SFX), ajustes de 3 canales en vivo y manifiesto plug-and-play `.ogg`/`.mp3` | Alta | `#023` | Completada (24/12/2026) |

---

### T-001 - Definir arquitectura modular por capas y sistema de seguimiento en `docs/`
- **Prioridad:** Alta
- **Rama:** `002-refactor-arquitectura-modular-y-documentacion`
- **Estado:** Completada el 03/12/2026
- **Descripción:** Refactorizar `src/` en capas pequeñas (`config/`, `core/`, `platform/`, `scenes/title/`, `ui/`, `styles/`) y establecer tableros de tareas, bugs y mejoras.
- **Criterio de cierre:** Ningún archivo monolítico en `src/`, documentación en `docs/arquitectura-modular.md` y suite `npm test` + `npm run build` en verde.

---

### T-002 - Integrar pantalla de acceso (Login Google / Email) conectada a AWS Amplify Gen 3 Auth
- **Prioridad:** Alta
- **Rama:** `014-feature-auth-email-y-google`
- **Estado:** Completada el 16/12/2026 (`146/146` tests + build limpio sin chunks dev)
- **Descripción:** Conectado el botón **Cuenta · Google / Email** del menú inicial con `@aws-amplifygen3/backend-client-js` (`auth-service.ts` + `account-modal.ts`), con verificación de email obligatoria, recuperación de contraseña, acceso con Google OAuth 2.0, modo invitado local opcional, logotipo oficial (`120×120` PNG + favicon) y páginas públicas `/privacidad.html` y `/terminos.html`.
- **Criterio de cierre:** Inicio/cierre de sesión con Email y Google, flujo de verificación y recuperación cubiertos con tests unitarios (`tests/auth-service.test.ts`) y build limpio.

---

### T-003 - Configurar Three.js y montar la escena HD-2D jugable del *Vertical Slice*
- **Prioridad:** Alta
- **Rama:** `005-feature-vertical-slice-mundo-y-personaje`
- **Estado:** Completada el 06/12/2026 (validada en navegador + 50/50 tests + build limpio)
- **Descripción:** Montar `src/scenes/world/` (`world-viewport.ts`, `follow-camera.ts`, `player-mesh.ts`) reutilizando terreno continuo y props híbridos HD-2D sin grillas ni herramientas del editor, con iluminación cálida *"Valle al Atardecer"*, cámara de seguimiento con giro `Q`/`E` + clic rueda, paneo con clic derecho, zoom `75%–250%` y HUD limpio (`⛶` + `☰`) con menú de pausa y ajustes de cámara.
- **Criterio de cierre:** Transición fluida desde **Iniciar aventura** hacia el valle 3D jugable y regreso limpio al menú principal manteniendo el Editor fuera de Producción.

---

### T-004 - Implementar personaje jugable, colisiones reales y navegación multiplataforma
- **Prioridad:** Alta
- **Rama:** `005-feature-vertical-slice-mundo-y-personaje`
- **Estado:** Completada el 06/12/2026 (validada en navegador + 50/50 tests)
- **Descripción:** Implementar `src/core/world/` (`collision.ts`, `player-controller.ts`, `pathfinding.ts`, `interactions.ts`) y `src/core/services/camera-settings.ts`: movimiento 360° con `WASD`/Flechas + `Shift` para correr + joystick táctil móvil, colisiones reales con deslizamiento y cruce elevado sobre puentes/muelles, **clic izquierdo A\*** con diagnóstico de obstáculos, **mantener clic izquierdo para seguir al cursor** y menú contextual estilo *Los Sims* en objetos.
- **Criterio de cierre:** Movimiento fluido y colisiones precisas en navegador + pruebas unitarias en `tests/world-core.test.ts` en verde.

---

### T-005 - Crear primer módulo de granja (parcelas interactivas en `src/core/gameplay/farm-engine.ts`)
- **Prioridad:** Media
- **Rama:** `021-feature-interactividad-objetos-tala-y-granja`
- **Estado:** Completada el 17/12/2026 (`177/177` tests + build limpio sin chunks dev)
- **Descripción:** Implementado el ciclo completo de cultivo (parcela vacía → siembra de semilla desde la bolsa → riego periódico con temporizador → brote → fruto maduro → cosecha con soporte de rebrote), capa 3D `FarmCropsRenderLayer`, persistencia en `SaveManager` (`homestead.crops`) y configuración editable desde `#dev-interactions`.
- **Criterio de cierre:** Tests unitarios completos del ciclo de cultivo en `tests/gameplay-interactions.test.ts` + interacción funcional en escena 3D.

---

### T-006 - Construir UI del Libro de Tareas y primer diálogo con NPC literario
- **Prioridad:** Media
- **Rama:** Por asignar
- **Estado:** Pendiente
- **Descripción:** Crear `src/core/quests/` y los paneles HTML/CSS `src/ui/quest-book/` y `src/ui/dialog/` con la primera misión narrativa jugable.
- **Criterio de cierre:** Aceptar, avanzar y completar una misión desde el NPC viendo el progreso reflejado en el Libro de Tareas.

---

### T-007 - Conectar guardado local (PC/caché) + sincronización con `Kymos-Backend`
- **Prioridad:** Alta
- **Rama:** `018-feature-persistencia-partidas-bbdd`
- **Estado:** Completada el 16/12/2026 (`163/163` tests + build limpio sin chunks dev)
- **Descripción:** Implementado contrato extensible `KimawenSavePayloadV1` (`src/core/save/types.ts`, `save-serializer.ts`), motor `SaveManager` (`save-manager.ts`) con `saveVersion`, `updatedAt`, resolución de conflictos (`SaveConflictModal`), guardado automático/manual en `WorldView`/`GameMenuView` y unicidad global de nombre en el Creador de Personaje.
- **Criterio de cierre:** Pruebas unitarias en `tests/save-serializer.test.ts` y `tests/save-manager.test.ts` cubriendo guardado local/nube, resolución de conflictos `409` y degradación offline.

---

### T-008 - Fase 1 Editor · Modelo de datos de mapas por tiles y lógica pura
- **Prioridad:** Alta
- **Rama:** `004-feature-biblioteca-recursos-y-editor-mapas`
- **Estado:** Completada el 03/12/2026
- **Descripción:** Crear `src/core/map-editor/` (sin DOM) con formato `kymos-map-v1`, creación de mapas `N×M` (ej. `80×80`) con terreno base, pintado de tiles, relleno por área, colocación/borrado de objetos con footprint, pila de deshacer/rehacer y serialización/validación JSON.
- **Criterio de cierre:** Suite de tests unitarios en Vitest en verde + `npm run build` sin errores.

---

### T-009 - Fase 2 Editor · Biblioteca de Recursos Soft Pixel Art organizada por temáticas
- **Prioridad:** Alta
- **Rama:** `004-feature-biblioteca-recursos-y-editor-mapas`
- **Estado:** Completada el 03/12/2026
- **Descripción:** Construir el catálogo modular (`src/assets/library/`) y los recursos visuales iniciales en estilo `01 · Soft Pixel Art / HD-2D` agrupados por temáticas (Terrenos, Árboles, Plantas y Arbustos, Piedras y Madera, Agua y Muelles, Estructuras y Granja).
- **Criterio de cierre:** Todos los recursos catalogados, renderizables y listos para previsualización en el panel lateral y uso sobre mapas.

---

### T-010 - Fase 3 Editor · Botón "Desarrollador" y visor HD-2D Three.js
- **Prioridad:** Alta
- **Rama:** `004-feature-biblioteca-recursos-y-editor-mapas`
- **Estado:** Completada el 03/12/2026
- **Descripción:** Añadir acceso **"Desarrollador"** en la web y montar el visor HD-2D Isométrico en Three.js con ángulo vertical fijo, desplazamiento WASD relativo a cámara, rotación horizontal `Q`/`E`, zoom y grilla activable.
- **Criterio de cierre:** Navegación fluida a 60 FPS en un mapa `80×80` y retorno limpio al menú de Kymos.

---

### T-011 - Fase 4 Editor · Herramientas de pintado, selección múltiple/mover, contorno y Biblioteca
- **Prioridad:** Alta
- **Rama:** `004-feature-biblioteca-recursos-y-editor-mapas`
- **Estado:** Completada el 05/12/2026 (validada en navegador + 32/32 tests + build limpio)
- **Descripción:** Integrar asistente "Nuevo Mapa", navegador colapsable de la Biblioteca (minimizada por defecto y filtrada según herramienta), botón desplegable de **Pintar** (`Pintar`, `Rectángulo` con `Shift` cuadrado y `Rellenar`), **Seleccionar/Mover** estilo garra mecánica individual y grupal (`Shift+Clic` / `Ctrl+Shift+Clic`), Tierra Arada como objeto cultivable, **Borrar** con confirmación en objetos y restauración de terreno base, contorno real en hover, `Copiar`, `Esc` y `Ctrl+Z` / `Ctrl+Y`.
- **Criterio de cierre:** Editor validado en navegador sin solapamientos de HUD ni bugs de refresco; suite `npm test` (32/32) y `npm run build` en verde.

---

### T-012 - Fase 5 Editor · Guardado multimapa en `public/maps/`, selector previo y exportar/importar `.json`
- **Prioridad:** Alta
- **Rama:** `004-feature-biblioteca-recursos-y-editor-mapas`
- **Estado:** Completada el 05/12/2026 (validada en navegador tras reinicio completo de servidores + 37/37 tests)
- **Descripción:** Implementar persistencia multimapa directa en disco (`Kymos-Frontend/public/maps/*.json` + `index.json` vía plugin solo-dev de Vite `/__dev/maps`, con respaldo en `localStorage`), pantalla previa de selección de mapa al pulsar `🛠 Desarrollador` (`dev-launcher.ts`), gestor `📂 Mapas` (`maps-modal.ts`), botón `💾 Guardar` (`Ctrl+S`), renombrado, duplicación, eliminación confirmada y exportación/importación validada `.json` (`kymos-map-v1`).
- **Criterio de cierre:** Guardar un mapa en `public/maps/`, detener y volver a levantar los servidores con `npm run dev` confirmando que reaparece intacto; `npm test` (37/37) y `npm run build` (17 módulos sin código del editor) en verde.

---

### T-013 - Fase 6 Editor · Puente `MapLoader` hacia el juego principal
- **Prioridad:** Media
- **Rama:** `005-feature-vertical-slice-mundo-y-personaje`
- **Estado:** Completada el 06/12/2026
- **Descripción:** Implementar `src/core/world/map-loader.ts` para cargar mapas reales desde `public/maps/index.json` y `public/maps/*.json` al pulsar **Iniciar aventura** (con selector de escenario en el menú de pausa y respaldo automático al valle inicial integrado).
- **Criterio de cierre:** Cargar mapas creados en el Editor desde **Iniciar aventura** con validación estricta `kymos-map-v1` y tests unitarios en verde.

---

### T-014 - Excluir el Modo Desarrollador / Editor de Mapas de compilaciones de Producción
- **Prioridad:** Alta
- **Rama:** `004-feature-biblioteca-recursos-y-editor-mapas`
- **Estado:** Completada el 05/12/2026
- **Descripción:** El Editor de Mapas (`src/ui/dev-editor/`, ruta `/#dev` y botón `🛠 Desarrollador`) es una herramienta interna exclusiva del desarrollador y **no debe pasar a Producción**. Se condicionó su montaje, hoja de estilos (`dev-editor.css`), ruta `/#dev` y botón `#btn-dev-mode` mediante `import.meta.env.DEV` en `src/main.ts` + clase `hidden` inicial en `index.html`. En Producción se eliminan `#btn-dev-mode` y `#dev-editor-root` del DOM y Vite descarta por completo el editor del bundle.
- **Criterio de cierre:** Verificado con `npm run build`: `dist/` compila solo 17 módulos (`23.35 kB` JS + `6.77 kB` CSS) sin ningún chunk `dev-editor.view` ni `dev-editor.css`, y `npm test` mantiene 32/32 pruebas en verde.

---

### T-015 - Diseño + Editor · Variantes lógicas de tamaño por objeto (`<nombre>_WxH`) y redimensionado con 4 flechas en `Seleccionar`
- **Prioridad:** Alta *(tarea clave de Diseño de Objetos y Editor)*
- **Rama:** Por asignar
- **Estado:** Pendiente
- **Descripción:** Al cruzar ríos anchos (ej. 4 tiles con un puente fijo de `2×1`) o variar escala de escenarios, un tamaño único por recurso queda corto. Se debe definir un sistema de **variantes lógicas de tamaño por objeto** con nomenclatura explícita (ej. `cabaña_base_4x3`, `cabaña_base_5x3`, `cabaña_base_4x4`; puentes `2×1`..`5×1` o `4×2`; árboles `1×1`, `2×2`, `3×3` y eventualmente árbol gigante `4×4`; muelles escalables) acotado siempre a proporciones realistas (sin tamaños absurdos como una cabaña `50×25` o `2×1`). En la herramienta **`Seleccionar`** del Editor, al seleccionar un objeto aparecerán **4 flechas en sus lados** para agrandarlo o reducirlo saltando únicamente entre las variantes de tamaño válidas definidas para ese objeto.
- **Criterio de cierre:** Catálogo de variantes lógicas definido y documentado + tiradores de 4 flechas funcionales en el Editor que permiten estirar un puente para cruzar un río de 4 tiles y alternar tamaños válidos en árboles, cabañas y estructuras respetando colisiones y Undo/Redo.

---

### T-016 - Arte + Biblioteca · Investigar y expandir variedad de árboles, plantas y objetos varios en Soft Pixel Art
- **Prioridad:** Media *(tarea de Arte y Diseño de Catálogo)*
- **Rama:** Por asignar
- **Estado:** Pendiente
- **Descripción:** Ampliar la Biblioteca de Recursos más allá de los 31 assets iniciales investigando especies y referencias reales/literarias de **árboles** (ej. sauces, abedules, frutales, árboles otoñales/floridos), **plantas y flora** (helechos, hongos, enredaderas, cultivos variados por estación) y **objetos varios de entorno/vida cotidiana** (faroles, bancos, pozos de agua, carretas, carteles, barriles, fogatas, piedras decorativas, muebles rurales), generando todas las imágenes estrictamente bajo la guía oficial `skills/crear-recursos-mapa/SKILL.md` (estilo Soft Pixel Art / HD-2D y paleta *"Valle al Atardecer"*).
- **Criterio de cierre:** Nuevos packs de sprites recortados e integrados en `public/assets/library/` y `src/assets/library/catalog.ts`, pasando `tests/asset-library.test.ts` y visualizados sin mezclas de estilo en el Editor y la galería de Biblioteca.

---

### T-017 - Reglas de colocación de objetos por superficie (tierra, agua, orilla y semillas en Tierra Arada)
- **Prioridad:** Alta *(regla compartida entre Editor de Mapas y futura jugabilidad de granja)*
- **Rama:** Por asignar
- **Estado:** Pendiente
- **Descripción:** Actualmente `canPlaceObject()` solo valida límites y superposición entre footprints, permitiendo colocar un árbol en medio de un río/estanque o brotes sobre pasto común. Se debe definir un sistema tipado de **restricciones de colocación por objeto** en `AssetDefinition` (`placementRule`) y aplicarlo en `canPlaceObject()`:
  - **Solo tierra firme (`land-only`):** árboles, cabañas, cercas, rocas, troncos, arbustos, cajones y parcelas de Tierra Arada (bloqueado en agua).
  - **Solo agua (`water-only`):** nenúfares y elementos acuáticos.
  - **Orilla / agua-tierra (`shore` / `bridge`):** juncos, muelles y puentes (ej. puente cruzando agua con apoyos válidos).
  - **Solo sobre Tierra Arada (`tilled-soil-only`):** semillas y brotes de cultivo (`isCrop: true`), exigiendo una parcela `canHostCrops` debajo y bloqueando cualquier otro terreno.
- **Criterio de cierre:** Validación pura implementada en `src/core/map-editor/map-operations.ts` con tests unitarios cubriendo todos los tipos de superficie + feedback visual rojo/verde en el Editor y reutilizable en el futuro modo jugable.

---

### T-018 - Animaciones ambientales en juego (viento en árboles/plantas, agua viva y zonas de efecto) *(a definir / debatible)*
- **Prioridad:** Media *(debatible según rendimiento y alcance del Vertical Slice)*
- **Rama:** Por asignar
- **Estado:** Pendiente
- **Descripción:** Dar sensación de vida y atmósfera a los escenarios mediante animaciones sutiles **exclusivamente durante la partida activa (`play`)** — permaneciendo estáticas en pausa y dentro del Editor de Mapas:
  - **Viento suave:** balanceo sutil en copas de árboles 2D, juncos, flores silvestres y brotes de cultivo.
  - **Agua con vida:** reflejos suaves, vaivén o sentido de corriente en estanques y arroyos.
  - **Zonas de efecto pintables en el Editor (a evaluar):** herramienta tipo pincel de zonas (ej. zona de viento, corriente de río, luciérnagas u hojas cayendo) guardada como capa opcional en `kymos-map-v1` para que solo esas áreas activen el efecto en tiempo de juego.
- **Criterio de cierre:** Definir si se aplica de forma global por tipo de objeto/terreno o mediante zonas pintables en el Editor; implementar con impacto mínimo en FPS (60 FPS en PC y móvil) y pausa limpia al congelar la simulación.

---

### T-019 - Personajes · Catálogo tipado de especies latinas, 8 stats base, generador aleatorio y unicidad de nombre
- **Prioridad:** Alta
- **Rama:** `006-feature-seleccion-y-creacion-de-personajes`
- **Estado:** Completada el 06/12/2026 — `src/core/characters/` implementado (catálogo latino con presupuesto fijo de 25 pts en 8 stats, generador aleatorio por género, `CharacterNameRegistry` case-insensitive API-ready y `CharacterProfileStore`) con 9 pruebas unitarias en `tests/characters-core.test.ts` (68/68 tests en verde).
- **Descripción:** Crear `src/core/characters/` (lógica pura sin DOM) con: catálogo de especies puras e híbridas (`biblia-de-personajes.md`) usando nomenclatura latina y los 8 atributos definitivos (presupuesto fijo inmutable), generador de nombres aleatorios de fantasía acogedora y servicio de validación de unicidad de nombre (formato + consulta a API/Backend con respaldo local para modo offline/dev).
- **Criterio de cierre:** Tests unitarios en Vitest validando presupuesto de stats, unicidad case-insensitive, normalización de nombres y generador aleatorio sin duplicados inmediatos.

---

### T-020 - Arte Personajes · Pipeline Soft Pixel Art con túnica inicial básica y spritesheet direccional HD-2D
- **Prioridad:** Alta
- **Rama:** `006-feature-seleccion-y-creacion-de-personajes`
- **Estado:** Completada el 06/12/2026 — Set piloto de 3 personajes contrastantes aprobado (`Vulpes-Cervus`, `Procyon-Bubo` y `Procyon-Hydrochoerus`), cada uno con spritesheet `3×3` (`576×576`), retrato (`256×256`), túnica inicial común de lino, escala normalizada y eje vertical estable.
- **Descripción:** Transformar los conceptos iniciales de personajes en assets Soft Pixel Art optimizados (`public/assets/characters/`) donde **todos visten la misma túnica inicial básica** (sin ropa de rol ni herramientas, preparándolos para futuro equipamiento y baúl). Primero validar **1 personaje de prueba** sobre el mapa real hasta asegurar fluidez visual/animación sin cortes, y luego completar un **set piloto de 2 a 3 personajes bien distintos** con retratos y spritesheets direccionales (frente, espalda, costado espejable; reposo, caminata y carrera).
- **Criterio de cierre:** Set piloto de 2 a 3 personajes disponible en `public/assets/characters/` con túnica común consistente, fondos limpios, proporciones homogéneas y movimiento validado en navegador sin glitches.

---

### T-021 - UI Creación de Personaje · Menú en "Iniciar nueva aventura"
- **Prioridad:** Alta
- **Rama:** `006-feature-seleccion-y-creacion-de-personajes`
- **Estado:** Completada el 06/12/2026 — Validada en navegador por el usuario (`src/ui/character-creator/`, `src/styles/character-creator.css` y flujo en `src/main.ts` con vista previa animada 2D, validación en vivo + `🎲 Aleatorio`, género, especies piloto y barras de los 8 stats).
- **Descripción:** Intercalar una vista dedicada (`src/ui/character-creator/`) al pulsar **Iniciar nueva aventura** donde el jugador ingresa su **nombre único** (con validación en vivo y botón **🎲 Aleatorio**), elige su **género**, selecciona su **especie/híbrido** de entre las opciones disponibles visualizando su retrato, nombre en latín y los **8 stats base**, y confirma para entrar al mundo.
- **Criterio de cierre:** Flujo completo navegable con ratón, teclado y táctil; impide avanzar si el nombre está vacío, inválido o repetido; suite de tests y `npm run build` en verde.

---

### T-022 - Mundo HD-2D · Integrar personaje elegido en `WorldView` con render direccional
- **Prioridad:** Alta
- **Rama:** `006-feature-seleccion-y-creacion-de-personajes`
- **Estado:** Completada el 06/12/2026 — Validada en navegador por el usuario: el personaje elegido entra al valle con su spritesheet direccional real (`WorldViewport`), insignia compacta arriba a la izquierda, saludo de llegada y ficha con los 8 stats dentro del menú de pausa (`Esc` / `☰`).
- **Descripción:** Conectar el perfil del personaje creado (`nombre`, `género`, `especie`, `stats`) con `WorldView` y actualizar el render del personaje en `src/scenes/world/` para mostrar el spritesheet direccional Soft Pixel Art del personaje elegido, seleccionando dinámicamente frente/costado/espalda según el ángulo relativo entre `facingRad` y `cameraYawRad` (`Q`/`E`) y animando reposo, caminata y carrera (`Shift`).
- **Criterio de cierre:** El jugador entra al mapa jugable con el personaje seleccionado, lo ve girar correctamente respecto a la cámara en 360°, caminar/correr con fluidez y mantiene colisiones, A\* y menú contextual intactos.

---

### T-023 - Modo Desarrollador (Solo DEV) · Inspector y editor web de personajes, stats y Matriz 9×9
- **Prioridad:** Media *(Paso extra de la etapa `#006`)*
- **Rama:** `006-feature-seleccion-y-creacion-de-personajes`
- **Estado:** Completada el 06/12/2026 — Implementado y validado en navegador (`dev-characters.view.ts`, `dev-species-matrix.ts`, `dev-characters-repository.ts`, `dev-characters.css` y plugin solo-dev `/__dev/characters` hacia `catalog-data.json`), con Matriz 9×9 minimizada por defecto que se auto-minimiza al seleccionar personaje; 100 % excluido de Producción (`dist/dev-* = 0`, 70/70 tests).

---

### T-024 - Personaje In-Game · Animaciones de inactividad (*Idle* expresivo a los 15–20 s + gestos faciales)
- **Prioridad:** Media *(antes de cerrar `#006`)*
- **Rama:** `006-feature-seleccion-y-creacion-de-personajes`
- **Estado:** Completada el 06/12/2026 — Validado en navegador: máquina de estados pura (`player-idle-emote.ts`), símbolos flotantes (`player-emotes.ts`), gestos faciales pixel art automáticos (`face-expression-canvas.ts` + `player-face-expressions.ts`: ojos cerrados `◡ ◡` al dormir, `◠ ◠` + `o` al silbar, `> <` al jugar) y previsualización interactiva de todos los estados en el Editor Dev de Personajes (74/74 tests).
- **Descripción:** Dar vida al personaje cuando el jugador permanece **15 a 20 segundos sin moverse ni hacer clic en ninguna acción**, alternando micro-animaciones acogedoras (por ejemplo: quedarse dormido cabeceando con `Zzz` flotantes, silbar una melodía con notas musicales suaves, o distraerse/jugar mirando alrededor). Cualquier entrada de movimiento, salto o interacción cancela inmediatamente la animación de ocio y regresa al estado activo.
- **Criterio de cierre:** Temporizador puro testeado con Vitest (reinicio ante movimiento/clics/salto) + al menos 2–3 micro-animaciones visibles en `PlayerCharacterMesh` que se interrumpan sin cortes al moverse.

---

### T-025 - Personaje In-Game · Salto corto cosmético con `Space` + partículas de polvo
- **Prioridad:** Media *(antes de cerrar `#006`)*
- **Rama:** `006-feature-seleccion-y-creacion-de-personajes`
- **Estado:** Completada el 06/12/2026 — Validado en navegador: salto corto en arco `Y` con `Space` (`player-jump.ts`), sombra dinámica, compresión elástica al caer y pool de partículas cálidas (`dust-particles.ts`) al despegar, aterrizar y correr con `Shift`, sin alterar colisiones ni agua (72/72 tests).
- **Descripción:** Permitir que el personaje dé un **pequeño salto expresivo al pulsar la Barra Espaciadora (`Space`)** — puramente visual/cosmético en esta etapa (arco suave en altura `Y` + reducción sutil de la sombra de contacto + pequeña compresión elástica al aterrizar) acompañado de **2–3 motitas cálidas de polvo** tanto al aterrizar del salto como al correr con `Shift`. **Restricción clave:** no altera el mapa de colisiones ni permite saltar ríos, cercas ni caer al agua.
- **Criterio de cierre:** Lógica de física vertical cosmética testeada (incluyendo enfriamiento/no doble salto en el aire y bloqueo cuando está en pausa) + animación fluida y partículas sutiles en `WorldViewport` / `PlayerCharacterMesh` tanto en reposo como al caminar o correr.

---

### T-026 - Arte + Catálogo · Producción paso a paso de los personajes restantes de la Matriz 9×9
- **Prioridad:** Alta *(pausada temporalmente al cierre de `#006`; se retomará más adelante en una rama dedicada)*
- **Rama:** `006-feature-seleccion-y-creacion-de-personajes` *(lote inicial `20/45` entregado)*
- **Estado:** Pausada el 07/12/2026 (`20 / 45` completos: `9/9` especies puras de referencia ocultas + `11/36` híbridos jugables: Grupo C `Procyon` completo `6/6` + `5/8` Grupo A `Vulpes`). Quedan **25 híbridos jugables** por producir (`3` de Grupo A `Vulpes`, `7` de Grupo B `Felis` y `15` de Grupo D).
- **Descripción:** Completar progresivamente las **9 especies puras** y los **36 híbridos simétricos** de la Matriz 9×9 siguiendo estrictamente la Biblia de Personajes (bípedos, Soft Pixel Art con túnica inicial de lino y cinturón de cuerda, spritesheet `3×3` `576×576` con eje vertical estable, retrato `256×256` y ficha de 25 pts en `catalog-data.json`), trabajando en lotes controlados con validación visual por cada grupo.
- **Criterio de cierre:** Las 45 especies/híbridos de la matriz 9×9 con spritesheet, retrato, ficha balanceada en 25 pts y seleccionables desde la Matriz 9×9 del Editor Dev y el creador de personaje.

---

### T-027 - Modo Desarrollador (Solo DEV) · Botón `▶ Probar en el mapa` desde el Editor de Personajes
- **Prioridad:** Media *(antes de cerrar `#006` — acelerador de QA para `T-026`)*
- **Rama:** `006-feature-seleccion-y-creacion-de-personajes`
- **Estado:** Completada el 06/12/2026 — Validado en navegador: lanza el valle directamente con el personaje y stats en edición y vuelve en 1 clic al Editor de Personajes (`dist/dev-* = 0`, 70/70 tests).
- **Descripción:** Añadir un botón **`▶ Probar en el mapa`** dentro de **🐾 Personajes y Stats** (solo `import.meta.env.DEV`) para entrar directamente al valle HD-2D controlando al personaje seleccionado (y volver con un clic al Editor de Personajes al salir), sin tener que pasar cada vez por el flujo de creación de nombre nuevo al validar los 42 personajes restantes.
- **Criterio de cierre:** Lanzamiento directo de cualquier personaje con spritesheet desde el Editor Dev hacia `WorldView` y retorno limpio al Editor Dev, 100 % excluido de Producción.

---

### T-028 - Personaje In-Game · Etiqueta opcional de nombre sobre el personaje
- **Prioridad:** Baja *(antes de cerrar `#006`)*
- **Rama:** `006-feature-seleccion-y-creacion-de-personajes`
- **Estado:** Completada el 06/12/2026 — Validado en navegador: cartel proporcionado con compensación isométrica (`player-nameplate.ts`), semitransparente en reposo (`0.36`) que resalta suavemente al pasar el mouse sobre el personaje (`0.98`) y toggle persistente en el menú de Pausa (`world-ui-settings.ts`).
- **Descripción:** Mostrar opcionalmente el **nombre del personaje** flotando sutilmente sobre su cabeza en el valle HD-2D (con estética cálida acorde a la UI y un interruptor *Mostrar nombre sobre el personaje* dentro del menú de Pausa persistido en `localStorage`), sentando la base visual para futuras sesiones cooperativas/multijugador.
- **Criterio de cierre:** Etiqueta legible que sigue al personaje en 360°/zoom/salto sin interferir con clics y toggle funcional persistente en Pausa.

---

### T-029 - Diseño + UI · Test del Viajero, 5 cartas revelables y Editor Dev del Test (`#dev-quiz`)
- **Prioridad:** Media *(etapa `#006`)*
- **Rama:** `006-feature-seleccion-y-creacion-de-personajes`
- **Estado:** Completada el 07/12/2026 — Validada en navegador (13 archivos / 100 tests en verde + build limpio `dist_dev_count = 0`).
- **Descripción:** Al pulsar **✦ Iniciar aventura**, el jugador ingresa con una transición de oscurecimiento cálido directamente al **Test del Viajero** (5 preguntas narrativas con regreso a pregunta anterior y aviso de confirmación al volver al menú). Al finalizar, descubre **5 cartas boca abajo (`I`–`V`) con flip 3D** una por una junto a su ficha viva animada y sus 8 stats; al voltear las 5 aparece de forma discreta el botón **`Elegir otro personaje`** que abre el menú completo preservado de **Crea tu Viajero** (con scroll y dado `🎲 Azar`). Al elegir una carta del test pasa directo a **Nombre y Género**. Incluye además el **Editor, Analizador de Resultados (`1.024` caminos) y Simulador del Test** exclusivo de desarrollo en **🛠 Desarrollador → 📜 Test del Viajero (`#dev-quiz`, `quiz-data.json`)**.
- **Criterio de cierre:** Test escalable automáticamente a los futuros 36 híbridos, transiciones de oscurecimiento entre pantallas y preguntas, 5 cartas revelables + menú completo preservado y suite Vitest + build de Producción limpio.

---

### T-030 - Versionado + UI · Sistema de Notas de Parche, Notificaciones en Menú Principal y Avisos de Actualización Programada (Hora Argentina)
- **Prioridad:** Alta *(registrada también como mejora `#28`)*
- **Rama:** `012-bugfix-menu-principal-version-y-libro`
- **Estado:** Completada el 11/12/2026 — Implementado en `src/config/release-notes.ts`, `public/release-status.json`, `src/core/services/release-status.ts` y `src/ui/title-menu/release-notes-modal.ts` (9 tests en `tests/release-status.test.ts` + `127/127` en verde).
- **Descripción:** Complementar el versionado SemVer (`skills/gestionar-versiones/SKILL.md` y `CHANGELOG.md`) con un mecanismo in-game en el menú principal para:
  - Mostrar notificaciones / modal de **Notas de la Versión** (`patch-notes.json` sincronizado con `package.json`), diferenciando *Nuevas funciones*, *Correcciones* y *Balanceo de Personajes / Stats*, abriéndose automáticamente una vez al detectar nueva versión y reabrible desde el menú.
  - Soportar **avisos de actualización programada / ventana de mantenimiento en hora Argentina (`ART / UTC-3`)**: antes de la ventana muestra fecha y hora del pasaje a Producción; durante la ventana mantiene visible el menú principal pero bloquea **Iniciar aventura** / **Continuar viaje** mostrando **«Actualización de versión en progreso»**.
- **Criterio de cierre:** Modal de notas de versión + ventana de mantenimiento testeados con pruebas unitarias de fechas/versiones y validados en navegador.

---

### T-031 - Personaje In-Game · Menú contextual del Personaje y Panel Lateral "Mi Perfil"
- **Prioridad:** Alta *(etapa `#006`)*
- **Rama:** `006-feature-seleccion-y-creacion-de-personajes`
- **Estado:** Completada el 06/12/2026 — Validada en navegador: menú contextual al hacer clic sobre el personaje, panel lateral derecho «Mi Perfil» con Paper-Doll estilo *Diablo / Albion*, Bolsa paralela con ítems piloto, barras `0–10 (+5)` con descripción en hover, solapa de Actividades/Bonus en vivo y cámara `125%–250%` con rebote elástico desde `100%` (75/75 tests).
- **Descripción:** Al hacer clic sobre el personaje propio en el valle HD-2D, abrir un menú contextual estilo *Los Sims* incluyendo la opción **«Mi Perfil»** (además de abrir la Bolsa o disparar gestos rápidos). **«Mi Perfil»** despliega un panel lateral derecho con 2 solapas:
  1. **Equipamiento y Atributos (Paper-Doll estilo *Diablo / Albion Online*):** personaje en el centro superior rodeado por ranuras únicas de equipamiento (limitando a 1 objeto por ranura, preparado para reflejar visualmente ropa/bastones/armas sobre el personaje en futuras etapas), **desplegable paralelo de «Bolsa»** y **barras de stats simplificadas (`0–10` natural + hasta `+5` extra por equipamiento)** con la descripción en *hover*.
  2. **Actividades y Bonus:** vista técnica con los modificadores derivados de los atributos efectivos (ej. `Movimiento +X%` por Agilidad, recolección, magia, comercio, energía diaria).
  - *Ajuste de cámara incluido:* zoom inicial y límite mínimo en reposo fijado en **`125%`**, máximo acercamiento en **`250%`**, y **alejamiento elástico temporal hasta `100%`** con la rueda del mouse que vuelve suavemente a `125%` al dejar de girar la rueda.
- **Criterio de cierre:** Clic sobre el personaje abre el menú contextual, **«Mi Perfil»** muestra el Paper-Doll con las 2 solapas + Bolsa desplegable paralela, equipar/desequipar ítems actualiza en vivo las barras `0–10 (+5)` y los bonus de actividades, cámara calibrada a `125%–250%` con rebote elástico desde `100%`, con pruebas unitarias y build limpio.

---

### T-032 - Pantalla Principal · Rediseño 100 % Pixel Art 16-bit (`480×270`)
- **Prioridad:** Alta *(etapa `#006`)*
- **Rama:** `006-feature-seleccion-y-creacion-de-personajes`
- **Estado:** Completada el 06/12/2026 — Validada en navegador (93/93 tests + build limpio `51.22 kB`, `dist_dev_count = 0`).
- **Descripción:** Reemplazar la pantalla inicial vectorial oscura por un paisaje vivo 100 % Pixel Art 16-bit en resolución nativa `480×270` (`image-rendering: pixelated`): cielo con dithering Bayer 2×2 en atardecer rosa-dorado, nubes luminosas, cordillera alpina, colinas de pinos, árboles pixelados meciéndose suavemente con la brisa, cabaña acogedora con chimenea humeante, huerta, lago reflectante, muelle con farolito, sendero continuo con puente arqueado y luciérnagas, con menú centrado y chip del personaje guardado en *Continuar viaje* (sin parallax de mouse).
- **Criterio de cierre:** Escena pixel art nítida y coherente con el estilo actual del juego, menú centrado legible y pruebas + build en verde.

---

### T-033 - Mundo Maestro · Editor del Mundo Escala 6 WebP, Métricas Reales, Sync Supabase y Mapa del Jugador
- **Prioridad:** Alta *(etapa `#008`)*
- **Rama:** `008-feature-editor-y-mapa-del-mundo`
- **Estado:** Completada el 08/12/2026 — Validada con `107/107` tests en Frontend, `10/10` tests en Backend, seed real en Supabase (`dev`) y build de producción limpio (`1.70s`).
- **Descripción:** Integrar las 13 capas Azgaar Escala 6 (`7668×5460` WebP) y el plano Watabou del Pueblo Inicial, implementar el Editor del Mundo (`#dev-world`, zoom máximo `150%`, ficha visible `5.112 × 3.640 km`, superficies en `km²`/`ha`, Historia/Recursos/Datos relevantes, 641 rutas con simulador Dijkstra y persistencia sincronizada contra Supabase `dev`), y agregar el Mapa del Mundo in-game (`🗺`, tecla `M`, menú de pausa) con niebla de exploración estilo *Genshin Impact* (`???` + contornos tierra/agua) y toggle exclusivo dev.
- **Criterio de cierre:** Editor funcional conectado a Supabase `dev`, Mapa del Jugador accesible desde HUD y pausa con niebla progresiva y tests/build en verde.

---

### T-034 - Mapa del Jugador Inmersivo a Pantalla Completa, Marcadores Propios (25), Filtros Anti-Spoiler y Fix Pestañas `#dev-world`
- **Prioridad:** Alta *(etapa `#008` — ampliación de experiencia del Mapa y pulido del Editor)*
- **Rama:** `008-feature-editor-y-mapa-del-mundo`
- **Estado:** Completada el 09/12/2026 — Validada con `108/108` tests en Frontend, `10/10` tests en Backend, migración aplicada en Supabase `dev` y build de Producción limpio (`dist_dev_count = 0`).
- **Descripción:** Evolucionar el Mapa del Jugador (`M`) de modal centrado a **pantalla completa inmersiva (`100vw × 100vh`)** estilo mapa interactivo de *Genshin Impact* (`referencias/Test/MapaGenshinIdeal.png`), cerrable con `M`, `Esc` o botón `✕` en esquina superior derecha. Incorporar barra lateral colapsable con información del mapa, filtros acotados que no spoileen la exploración (ciudades/pueblos descubiertos, rutas reveladas y categorías de marcadores propios) y **sistema de marcadores personalizados del jugador** (límite `25` marcadores, título de hasta `25` caracteres, categorías: lugar importante, criatura, planta/recurso, tesoro, mazmorra) persistidos en local + Supabase (`player_world_discovery`). Incluye además la corrección visual de las 5 pestañas solapadas en `#dev-world` (`B-004`, `referencias/Test/Corregir botones.png`).
- **Criterio de cierre:** Mapa in-game inmersivo a pantalla completa validado en navegador, CRUD de hasta 25 marcadores con tope y validación de 25 caracteres, filtros anti-spoiler funcionando sin saturar de carteles `???`, pestañas de `#dev-world` alineadas sin solapamiento, y tests + build en verde.

---

### T-035 - UI Global · Botón de Pantalla Completa (`⛶`) en Esquina Superior Derecha en Todas las Pantallas
- **Prioridad:** Alta *(usabilidad Web y Móvil)*
- **Rama:** `009-mejora-ux-global-y-menu-general`
- **Estado:** Completada el 09/12/2026 — Implementado en `src/ui/common/global-fullscreen-button.ts`, sincronizado con `F` y márgenes ajustados en todas las vistas (`111/111` tests + build limpio).
- **Descripción:** Como Kymos se jugará principalmente desde navegador web y celular, unificar un botón discreto y accesible de **Pantalla Completa (`⛶`)** fijo en la **esquina superior derecha** de **todas las pantallas** (pantalla inicial, Test del Viajero, Creador de Personaje, mundo jugable, Mapa del Mundo y vistas de desarrollo), sincronizado con `src/platform/fullscreen.ts` y el atajo `F`.
- **Criterio de cierre:** Botón visible y funcional sin solapar controles propios en cada vista en escritorio y móvil, actualizando su estado visual al entrar/salir de fullscreen.

---

### T-036 - Menú Inicial · Mover `🛠 Desarrollador` Dentro de `⚙ Ajustes` (Solo Entorno Local Dev)
- **Prioridad:** Media *(limpieza del menú inicial y preparación del panel de Ajustes)*
- **Rama:** `009-mejora-ux-global-y-menu-general`
- **Estado:** Completada el 09/12/2026 — Modal `TitleSettingsModal` (`src/ui/title-menu/settings-modal.ts`) con acceso Dev inyectado únicamente bajo `import.meta.env.DEV` y verificado con `dist_dev_count = 0`.
- **Descripción:** Retirar el botón `🛠 Desarrollador` de la barra superior de la pantalla inicial y ubicarlo dentro del panel **`⚙ Ajustes`** (donde progresivamente vivirán las configuraciones del juego), manteniendo estrictamente la regla de exclusión para que **no pase a `develop`, `main` ni compilaciones de Producción** (`import.meta.env.DEV` / gate local).
- **Criterio de cierre:** Botón `Desarrollador` accesible únicamente desde `Ajustes` en entorno local de desarrollo y 100 % ausente en builds de producción (`dist_dev_count = 0`).

---

### T-037 - Menú General In-Game Estilo *Hogwarts Legacy* en Pixel Art / Libro Antiguo
- **Prioridad:** Media *(arquitectura de UI de partida — etapa `#009`)*
- **Rama:** `009-mejora-ux-global-y-menu-general`
- **Estado:** Completada el 09/12/2026 — «Guía del Viajero» implementada (`src/core/world/game-menu.ts`, `game-menu.view.ts`, `game-menu-sections.ts`, `game-menu.css`) con portada radial en cuero antiguo, barra superior `Q`/`E`, Mapa del Mundo embebido y pruebas unitarias (`tests/game-menu.test.ts`, `111/111` en verde).
- **Descripción:** Unificar las pantallas del jugador en partida (Mapa del Mundo, Mi Perfil / Equipamiento, Inventario / Bolsa, Libro de Misiones, Colecciones, Talentos/Actividades, Correo y Ajustes) bajo un **Menú General inmersivo a pantalla completa** inspirado en el libro guía de *Hogwarts Legacy* (`referencias/Test/Hogwarts legacy ejemplo1.png` y `Hogwarts legacy ejemplo2.png`), adaptado íntegramente a la identidad **Soft Pixel Art / libro antiguo cálido** de Kymos (hub radial inicial + barra superior de pestañas para saltar entre secciones sin salir del libro).
- **Criterio de cierre:** Navegación completa entre pestañas (incluyendo el Mapa del Mundo inmersivo como sección integrada) con soporte mouse, teclado y táctil a 60 FPS.

---

### T-038 - Menú Principal · Flujo Inteligente y Regla de 1 Partida por Jugador/Email
- **Prioridad:** Alta *(mejora `#29`)*
- **Rama:** `012-bugfix-menu-principal-version-y-libro`
- **Estado:** Completada el 11/12/2026 — Implementado en `src/core/services/title-menu-state.ts`, `src/ui/title-menu/new-adventure-confirm-modal.ts`, `src/ui/title-menu/title-menu.controller.ts` y `src/main.ts` (4 tests en `tests/title-menu-state.test.ts` + `127/127` en verde).
- **Descripción:** Si no existe partida creada, deshabilitar **Continuar viaje**. Cuando ya hay una partida iniciada, mover **Continuar viaje** al primer lugar, renombrar el botón secundario a **Iniciar nueva aventura** y mostrar una alerta de confirmación advirtiendo que se borrará la partida y el personaje anterior (regla de 1 sola partida por jugador/email).
- **Criterio de cierre:** Ambos estados verificados con pruebas y validación visual en navegador, incluyendo confirmación/cancelación segura al iniciar nueva aventura.

---

### T-039 - Fixes Post-Release `v0.2.0` (`B-005`, `B-006`) y Botón «Salir de la partida» en el Libro (`Esc`)
- **Prioridad:** Alta *(mejoras `#04`, `#30` y bugs `B-005`, `B-006`)*
- **Rama:** `012-bugfix-menu-principal-version-y-libro`
- **Estado:** Completada el 11/12/2026 — Botón `✕` igualado a `40×40px` (`B-005`), botón «Salir de la partida» visible en Portada y barra del libro (`#30`) y versión automática desde `package.json` (`src/config/app-version.ts`, `B-006` / `#04`), validado con `127/127` tests y `npm run build` (`dist_dev_files=0`).
- **Descripción:**
  1. Igualar el tamaño del botón `✕` de cierre en la barra superior de la Guía del Viajero (`40×40px`, `B-005`) al del botón global de pantalla completa (`⛶`).
  2. Automatizar la versión visible en el menú principal (`Kymos · vX.Y.Z`) directamente desde `package.json` (`B-006` / mejora `#04`).
  3. Incorporar un botón directo e intuitivo de **«Salir de la partida»** en la pantalla general del libro abierto (`Esc`, junto a `✕`/`⛶` y en la portada, mejora `#30`).
- **Criterio de cierre:** Versión sincronizada automáticamente con `package.json`, botones alineados y retorno al menú principal en 1 clic desde la pantalla general del libro.

---

### T-040 - Mapamundi Editable e Integración en `#dev → Mundo`
- **Prioridad:** Alta
- **Rama:** `013-mejora-rebranding-kymos-a-kimawen`
- **Estado:** Completada el 15/12/2026 — Documentada en `docs/14 - Mapamundi Editable, Integración en Modo Desarrollador y Versionado de Mapas.md` (`135/135` tests + build limpio).
- **Descripción:** Sustituir el editor estático `DevWorldView` en `#dev` (botón renombrado a **🌍 Mundo**) por el nuevo editor cartográfico editable con costas vectoriales por nodos, pinceles de biomas y bosques en 3 densidades, Bosques Especiales nombrados, 4 variedades de cuevas, ríos/lagos sin solapamiento, áreas bloqueadas, eventos, paneles minimizables y guardado en disco.
- **Criterio de cierre:** Integración completa en `#dev-world`, editor viejo retirado, `135/135` tests y build sin errores.

---

### T-041 - Optimización de fluidez al hacer `zoom +` en `EditableWorldRenderer` y barra superior
- **Prioridad:** Alta
- **Rama:** `013-mejora-rebranding-kymos-a-kimawen`
- **Estado:** Completada el 15/12/2026 (`135/135` tests + build limpio).
- **Descripción:** Eliminar la ralentización al hacer zoom profundo (`> 200%`) y paneo sosteniendo clic/rueda: caché de viewport HD con sharpening diferido (nunca durante arrastre activo), horneado de fronteras políticas de 31 KB y relleno político en caché de terreno, eliminación de `ctx.clip()` costosos por cuadro, recorte de rutas/asentamientos al viewport y alineación del botón global de pantalla completa (`⛶`) dentro de la fila superior de `#dev-world`.
- **Criterio de cierre:** Zoom y paneo fluidos en todo el rango (`fitZoom` a `1000%`), nitidez vectorial al detener la cámara y barra superior limpia.

---

### T-042 - Integrar el nuevo Mapamundi Editable en el Mapa del Jugador (`M` / Libro) y Versionado de Mapas
- **Prioridad:** Alta
- **Rama:** `013-mejora-rebranding-kymos-a-kimawen`
- **Estado:** Completada el 15/12/2026 (`138/138` tests + build limpio).
- **Descripción:** Reemplazar el mapa estático en `PlayerWorldMapView` (al abrir con `M` o desde la Guía del Viajero) por el nuevo Mapamundi Editable, conservando las limitaciones de zoom del jugador y el ocultamiento de zonas inexploradas, con versión del mapa sincronizada con la versión del juego (`dev → develop → main`, anunciada en las Notas de la Versión sin mostrarse dentro del mapa in-game).
- **Criterio de cierre:** El jugador ve el nuevo Mapamundi en partida con niebla de exploración y límites de zoom intactos, sincronizado al flujo de versiones `dev → develop → main`.

---

### T-044 - Almacenamiento Realista · Cofre en Cuadrícula Espacial (`12×8`) y Mochila de 4 Bolsillos Auto-organizados
- **Prioridad:** Alta
- **Rama:** `022-feature-almacenamiento-cofre-y-mochila`
- **Estado:** Completada el 17/12/2026 (`191/191` tests + build limpio sin chunks dev)
- **Descripción:** Evolucionar el cofre de la cabaña y la mochila del jugador a un sistema espacial por cuadrículas (`W×H` por objeto, stacks realistas `1–10`): cofre `12×8` (~500 unidades mixtas), traspaso drag-and-drop de grupo completo, selector numérico de cantidad al clic simple, y mochila estilo *Pokémon* con 4 bolsillos auto-organizados (`main` `8×4`, `front` `6×3`, `side-left` `3×3`, `side-right` `3×3`) acompañados de 5 sprites Soft Pixel Art del bolso gastado de tela con remiendos.
- **Criterio de cierre:** Cuadrículas espaciales 2D con persistencia completa en `SaveManager`, 5 PNGs limpios en `public/assets/ui/bolso/`, tests unitarios y build de producción limpio.

---

### T-045 - Expansión de Almacenamiento · Compra de Cofres en el Pueblo, Transporte en Mochila/Carreta y Colocación Libre
- **Prioridad:** Media *(planificada para etapa de Pueblo / Comercio / Carreta)*
- **Rama:** Por asignar
- **Estado:** Pendiente
- **Descripción:** Permitir que, tras contar con el cofre inicial junto a la cabaña, el jugador pueda comprar cofres adicionales en el pueblo; el cofre adquirido se entrega como ítem físico transportable en la mochila o en una carreta para colocarlo libremente en cualquier lugar válido de su parcela/mapa, heredando automáticamente la regla de acceso frontal (`findFrontApproachForObject`), cuadrícula espacial independiente y persistencia en `inventory.chests` + `homestead.placedObjects`.
- **Criterio de cierre:** Compra de cofre en tienda del pueblo, transporte como ítem, colocación interactiva en el mapa y almacenamiento persistente independiente por cada cofre colocado.

---

### T-050 - Sistema Híbrido de Audio · Música (BGM), Ambiente y SFX + Ajustes de 3 Canales
- **Prioridad:** Alta
- **Rama:** `023-feature-sistema-audio-musica-y-sfx`
- **Estado:** Completada el 24/12/2026 (`195/195` tests + build limpio sin chunks dev)
- **Descripción:** Implementar catálogo puro de audio (`src/core/audio/`), ajustes reactivos de 3 canales (`Música`, `Ambiente`, `Efectos (SFX)`), motor híbrido Web Audio API (`src/platform/audio/`) con síntesis cálida orgánica y soporte plug-and-play para archivos reales `.ogg`/`.mp3` vía `public/audio/manifest.json` (con créditos automáticos), conectado a pantalla inicial, Test del Viajero, valle, pasos por superficie, salto/aterrizaje, tala/minería, granja, Guía del Viajero, Atlas, cofre y mochila.
- **Criterio de cierre:** Audio audible en tiempo real con controles de 3 canales sincronizados, tests unitarios (`audio-catalog.test.ts` y `audio-settings.test.ts`) y build limpio sin chunks dev.
