# Arquitectura Modular — Kymos Frontend

Esta guía define cómo organizamos el código de **Kymos-Frontend** para que el proyecto pueda crecer sin convertirse en archivos gigantes difíciles de mantener.

## Principios Fundamentales

1. **Una sola responsabilidad por archivo:** cada archivo resuelve un único problema concreto (ej. solo cielo, solo cabaña, solo menú, solo estado de granja).
2. **Archivos pequeños y quirúrgicos:** apuntar a **~50–220 líneas por módulo**. Si un archivo supera **~250–300 líneas** o mezcla lógica pura con dibujo/DOM, se divide en submódulos dentro de su carpeta.
3. **Lógica de juego desacoplada del navegador (`core/`):** las reglas de negocio (granja, inventario, combate, misiones, economía) **no importan `window`, `document`, Canvas ni Three.js**. Así se prueban rápido con Vitest y se sincronizan limpio con `Kymos-Backend`.
4. **Flujo de dependencias unidireccional (sin ciclos):**
   ```text
   main.ts ─▶ ui/ & scenes/ ─▶ platform/ & core/ ─▶ config/
   ```
   * `config/` y `core/` nunca importan de `scenes/` ni `ui/`.
5. **Regla obligatoria para objetos con cambios de estado por tiempo (`WorldClock`):**
   * Toda entidad del mundo cuyo estado cambie con el paso del tiempo (cultivos, rebrotes de árboles, talleres/hornos, cofres/recursos regenerables, clima o eventos) debe calcular sus etapas determinísticamente con marcas temporales reales (`Date.now()`) en lógica pura (`src/core/`), sin perder precisión tras múltiples ticks.
   * Su actualización visual 3D y de colisiones debe registrarse en el **reloj unificado de entidades** (`WorldView.stepLiveWorldEntities(nowMs)`), invocado desde el propio bucle de render (`WorldViewport.onWorldClockTick` cada `~250 ms` reales **sin bloquearse por `isPaused()`**), además de sincronizarse inmediatamente al salir de pausa/modales, al volver el foco/visibilidad de pestaña y antes de abrir un menú contextual. Ningún cambio temporal puede depender de que el jugador interactúe con otro objeto para refrescar la escena.

---

## Mapa de Carpetas (`src/`)

```text
src/
├── main.ts                          # Enrutador liviano de vistas (Title Screen <-> Mundo jugable <-> Dev lazy)
├── config/
│   └── theme.ts                     # Paleta oficial ("Valle al Atardecer") y constantes globales
├── assets/
│   └── library/                     # Catálogo tipado de la Biblioteca de Recursos (31 assets en 6 temáticas)
│       ├── types.ts                 # AssetDefinition, RenderStyle3D, TileFootprint, modelUrl
│       ├── categories.ts            # Las 6 temáticas oficiales de recursos
│       ├── catalog.ts               # Inventario completo y utilidades de búsqueda/filtro
│       ├── sprite-loader.ts         # Precarga y caché de imágenes PNG
│       └── index.ts
├── core/                            # Lógica pura del juego (100 % testeable sin navegador)
│   ├── types.ts                     # Tipos compartidos (Vector2, StorageLike, AudioSettings...)
│   ├── audio/                       # Catálogo puro de pistas BGM, ambiente, SFX y manifiesto (0 DOM)
│   │   ├── audio-catalog.ts         # IDs oficiales, superficies de paso, cosecha y parser manifest.json
│   │   └── index.ts
│   ├── services/
│   │   ├── audio-settings.ts        # Preferencias reactivas de audio en 3 canales (Música/Ambiente/SFX)
│   │   ├── camera-settings.ts       # Preferencias persistentes de velocidad de cámara y zoom
│   │   └── world-ui-settings.ts     # Preferencias HUD del valle (ej. visibilidad de etiqueta de nombre)
│   ├── map-editor/                  # Motor puro de mapas por tiles (kymos-map-v1)
│   │   ├── types.ts                 # MapDocument, DiagonalTileOverlay, ObjectRotation (0°..315°)
│   │   ├── map-factory.ts           # Creación, validación de límites y clonado profundo
│   │   ├── map-operations.ts        # Pintado cuadrado/brocha/triángulo, flood fill y objetos
│   │   ├── history-stack.ts         # Pila genérica Undo / Redo acotada
│   │   ├── map-serializer.ts        # Serialización y validación estricta JSON
│   │   ├── map-storage.ts           # Servicio puro multimapa sobre StorageLike y nombres .json
│   │   ├── demo-map.ts              # Generador de la Parcela Inicial 80×80
│   │   └── index.ts
│   ├── characters/                  # Núcleo puro de personajes, especies latinas, stats y nombres (0 DOM)
│   │   ├── catalog-data.json        # Fuente única editable de especies, descripciones, faceRig y 8 stats (25 pts)
│   │   ├── equipment.ts             # Ranuras de equipo, Bolsa, stats efectivos 0–10 (+5) y bonus de actividades
│   │   ├── types.ts                 # CharacterStats (8), CharacterGender, CharacterSpeciesDefinition, Profile
│   │   ├── catalog.ts               # 9 especies base latinas, catálogo jugable con 25 pts fijos y factory
│   │   ├── name-registry.ts         # Normalización, validación y unicidad case-insensitive (API-ready T-007)
│   │   ├── name-generator.ts        # Generador aleatorio acogedor sin duplicados y respaldo silábico
│   │   ├── profile-storage.ts       # Persistencia desacoplada del perfil activo sobre StorageLike
│   │   └── index.ts
│   ├── world/                       # Núcleo puro del mundo jugable (0 DOM / 0 Three.js)
│   │   ├── map-loader.ts            # Cargador de mapas reales desde public/maps/ con fallback
│   │   ├── collision.ts             # Transitabilidad, puentes sobre agua, costas diagonales y deslizamiento
│   │   ├── valley-boundary.ts       # Detección de empuje en borde del valle y mensajes narrativos
│   │   ├── player-controller.ts     # Spawn seguro, movimiento 360° relativo a cámara y sprint
│   │   ├── player-jump.ts           # Física vertical cosmética de salto corto (Space) sin alterar colisiones
│   │   ├── player-idle-emote.ts     # Máquina de estados de inactividad 15–20 s (sleep, whistle, play)
│   │   ├── player-sprite-direction.ts # Ángulo relativo cámara–jugador, histéresis y ciclo de frames HD-2D
│   │   ├── pathfinding.ts           # A* 8 direcciones, suavizado y diagnóstico de obstáculos
│   │   ├── interactions.ts          # Catálogo de menú contextual estilo Los Sims por objeto
│   │   └── index.ts
│   ├── interiors/                   # Núcleo puro de interiores del Árbol-Refugio y Casa (0 DOM)
│   │   ├── types.ts                 # InteriorMapDefinition, WalkableRegion, PlacementZone, InteriorPortal
│   │   ├── tree-refuge-maps.ts      # Geometría compartida de Copas del Árbol-Refugio y Casa Interior
│   │   ├── interior-navigation.ts   # Polígonos caminables, deslizamiento isométrico, escalera y portales
│   │   ├── placement-zones.ts       # Grillas colocables isométricas/rectangulares y reserva de accesos
│   │   └── index.ts
│   ├── world-atlas/                 # Núcleo puro del Atlas del Mundo (continentes, regiones, pueblos, rutas y descubrimiento · 0 DOM)
│   │   ├── types.ts                 # WorldAtlasDocument, WorldRegion, WorldSettlement, WorldRoute, TravelQuote, Discovery
│   │   ├── operations.ts            # Validación, métricas de liberación, filtros y helpers puros
│   │   ├── travel.ts                # Superficies urbanas deterministas, formateadores km/km² y motor Dijkstra
│   │   ├── discovery.ts             # Estado de descubrimiento estilo Genshin (unknown/mentioned/discovered) y bounds
│   │   └── index.ts
│   ├── api-config.ts                # Resolución de URL base de Kymos-Backend (VITE_API_URL / dev local)
│   └── (futuro: farm/, inventory/, quests/, combat/, save/)
├── platform/                        # Adaptadores de navegador, móvil y Electron (PC)
│   ├── audio/                       # Motor híbrido Web Audio API (archivos .ogg/.mp3 + síntesis cálida)
│   │   ├── audio-engine.ts          # Buses en vivo (Música/Ambiente/SFX), crossfade y caché AudioBuffer
│   │   ├── procedural-bgm.ts        # Música cálida (kalimba/arpa/flauta) y ambientes (brisa/grillos/fogata)
│   │   ├── procedural-sfx.ts        # Síntesis orgánica de SFX (UI, libro, pasos, tala, granja, cofre)
│   │   └── index.ts
│   ├── fullscreen.ts                # Fullscreen API y detección de orientación móvil
│   └── touch-joystick.ts            # Joystick virtual analógico 360°
├── scenes/                          # Escenas visuales (divididas por capas independientes)
│   ├── title/                       # Escena animada 2D de la pantalla inicial
│   │   ├── index.ts                 # Orquestador del loop requestAnimationFrame
│   │   ├── constants.ts             # Dimensiones y helpers geométricos
│   │   ├── particles.ts             # Generadores de nubes, estrellas, aves, humo y luciérnagas
│   │   ├── sky-layer.ts             # Cielo, sol, estrellas, nubes y aves
│   │   ├── landscape-layer.ts       # Montañas, bruma, colinas, arroyo, sendero y árboles
│   │   ├── props-layer.ts           # Arco de piedra rúnico y parcela de huerta
│   │   ├── cottage-layer.ts         # Cabaña 3/4, ventanas iluminadas y farol
│   │   └── foreground-layer.ts      # Humo, pasto, flores, luciérnagas y grano sutil
│   ├── editor/                      # Visor HD-2D Isométrico en Three.js (Modo Desarrollador)
│   │   ├── camera-math.ts           # Matemática pura de cámara fija + Q/E + hit de triángulos
│   │   ├── camera.ts                # Controlador OrthographicCamera (WASD, Q/E, arrastre, zoom)
│   │   ├── texture-cache.ts         # Caché de sprites y síntesis seamless 256×256 para terrenos
│   │   ├── pixel-textures.ts        # Materiales Soft Pixel Art para modelos 3D
│   │   ├── triangle-geometry.ts     # Geometría de medios tiles triangulares (nw/ne/sw/se)
│   │   ├── terrain-mesh.ts          # Malla continua de terrenos, desnivel de agua y grillas G/T
│   │   ├── cabin-model.ts           # Cabañas rurales 3D (Modelos A y B)
│   │   ├── plant-models.ts          # Arbustos, juncos, flores, brotes y nenúfares 3D
│   │   ├── structure-models.ts      # Muelles, puente, cercas, cajones, rocas, troncos y estacas 3D
│   │   ├── props-layer.ts           # Render híbrido (3D + árboles 2D) y vista previa fantasma
│   │   ├── editor-viewport.ts       # Orquestador WebGLRenderer, sombras suaves e interacción
│   │   └── index.ts
│   ├── world/                       # Escena HD-2D jugable en Three.js (sin herramientas del editor)
│   │   ├── face-expression-canvas.ts # Generador Canvas 2D (sin Three.js) de gestos faciales pixel art
│   │   ├── player-face-expressions.ts # Atlas Texture Three.js de gestos faciales (sleep/whistle/play)
│   │   ├── player-emotes.ts         # Símbolos flotantes de inactividad (Zzz, ♪♫, ✦✿)
│   │   ├── player-nameplate.ts      # Etiqueta flotante semitransparente + resalte en hover sobre personaje
│   │   ├── dust-particles.ts        # Pool de partículas cálidas de polvo (salto y carrera)
│   │   ├── player-mesh.ts           # Billboard HD-2D direccional Soft Pixel Art (3×3 frente/costado/espalda)
│   │   ├── follow-camera.ts         # Cámara de seguimiento (Q/E, clic rueda, clic der., zoom 75%–250%)
│   │   ├── world-viewport.ts        # Orquestador jugable (WASD, click-to-move A*, hold-follow, picking 3D)
│   │   └── index.ts
├── ui/                              # Controladores de interfaz HTML/CSS superpuesta
│   ├── title-menu/
│   │   └── title-menu.controller.ts # Navegación del menú inicial, teclado y avisos
│   ├── character-creator/           # Pantalla de Creación / Selección de Personaje (lazy)
│   │   ├── character-creator.view.ts # Nombre único + Aleatorio, género, especies piloto y 8 stats
│   │   └── sprite-preview.ts        # Visor Canvas 2D animado (Frente/Perfil/Espalda · Quieto/Caminar)
│   ├── world/                       # HUD jugable, menú de pausa/cámara y menú contextual de objetos/personaje
│   │   ├── player-profile-drawer.ts # Panel lateral «Mi Perfil» (Paper-Doll, Bolsa paralela, Stats 0–10+5, Bonus)
│   │   ├── player-world-map.view.ts # Mapa del Mundo in-game estilo Genshin (niebla, ???, toggle solo-dev)
│   │   └── world.view.ts            # Orquestador HUD limpio (🗺 + ⛶ + ☰), pausa, cámara, mapas y joystick táctil
│   ├── dev-editor/                  # Interfaz del Modo Desarrollador (SOLO DEV · excluido de Producción)
│   │   ├── dev-launcher.ts          # Lanzador Dev: selector de mapas + acceso a Personajes, Stats e Interactividad/Audio
│   │   ├── dev-audio-panel.ts       # Tarjeta «Sonidos del Objeto» y pestaña «Música y Sonidos» (SOLO DEV)
│   │   ├── dev-audio-repository.ts  # Escaneo public/audio/ y guardado solo-dev de manifest.json (/__dev/audio)
│   │   ├── dev-characters.view.ts   # Inspector/Editor web de personajes, 8 stats y Matriz 9×9 colapsable
│   │   ├── dev-characters-repository.ts # Persistencia solo-dev hacia catalog-data.json (/__dev/characters)
│   │   ├── dev-species-matrix.ts    # Modelo 9×9 simétrico de las 9 especies base y 36 híbridos latinos
│   │   ├── dev-map-repository.ts    # Repositorio dev sincronizado con public/maps/*.json (/__dev/maps)
│   │   ├── editor-state.ts          # Estado puro: Seleccionar/Mover grupal, Pintar/Rect/Relleno, Undo/Redo
│   │   ├── library-panel.ts         # Panel lateral colapsable de la Biblioteca por temáticas
│   │   ├── maps-modal.ts            # Gestor multimapa (abrir, renombrar, duplicar, exportar/importar .json)
│   │   ├── new-map-modal.ts         # Asistente modal "Nuevo Mapa"
│   │   ├── confirm-modal.ts         # Modal compacto de confirmación al borrar objetos/mapas
│   │   ├── dev-world-repository.ts  # Persistencia solo-dev hacia public/world/world-atlas.json (/__dev/world)
│   │   ├── dev-world-canvas.ts      # Visor pan/zoom del Mapa Mundi con mezcla de capas WebP y pines
│   │   ├── dev-world-inspector.ts   # Inspector editable de Mundo, Continentes, Regiones y Asentamientos
│   │   ├── dev-world-plan-modal.ts  # Visor/anotador de planos Watabou (WebP + siluetas GeoJSON + zonas)
│   │   ├── dev-world.view.ts        # Orquestador de la vista «Mundo y Regiones» (SOLO DEV)
│   │   └── dev-editor.view.ts       # Orquestador del HUD flexible, atajos y visor Three.js
│   └── (futuro: storage-panel.ts, hud/, quest-book/, dialog/, auth/, settings/)
└── styles/                          # Hojas de estilo separadas por responsabilidad
    ├── tokens.css                   # Variables CSS de paleta y tipografías
    ├── base.css                     # Reset global y utilidades comunes
    ├── title-screen.css             # Estilos exclusivos de la pantalla de título
    ├── character-creator.css        # Estilos de la pantalla de creación y selección de personaje
    ├── world-hud.css                # Estilos del HUD jugable, pausa, cámara y menú contextual
    ├── dev-editor.css               # Estilos del Modo Desarrollador, Biblioteca y modales
    ├── dev-characters.css           # Estilos del Editor Dev de Personajes, Stats y Matriz 9×9 (SOLO DEV)
    └── dev-world.css                # Estilos del Editor Dev del Mundo, Regiones y Planos Watabou (SOLO DEV)
```

---

## Receta rápida: ¿Dónde pongo cada archivo nuevo?

| Si necesito agregar... | Va en... | Regla clave |
| :--- | :--- | :--- |
| Reglas de cultivo, inventario, misiones o combate | `src/core/<sistema>/` | Código TS puro + test en `tests/` sin DOM. |
| Cliente HTTP / Auth hacia `Kymos-Backend` o Supabase | `src/core/services/` o `src/services/` | Sin lógica visual; fácil de mockear en tests. |
| Nueva capa visual 2D o 3D (Three.js) | `src/scenes/<escena>/<capa>.ts` | Solo renderizado; lee estado desde `core/`. |
| Nueva pantalla o modal (Libro de Tareas, Ajustes, Login) | `src/ui/<componente>/` + `src/styles/<componente>.css` | Controlador pequeño separado del CSS. |
| Ajuste de móvil, controles táctiles o Electron | `src/platform/` | Encapsula APIs del navegador/SO. |
