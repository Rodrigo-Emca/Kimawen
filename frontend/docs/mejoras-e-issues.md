# Mejoras Futuras e Issues — Kymos Frontend

Registro vivo del backlog y seguimiento de mejoras técnicas, funcionales e issues de **Kymos-Frontend**. Sigue la estructura de 3 secciones definida en la skill `crear-documentacion`.

## Resumen rápido

| # | Título | Tipo | Estado |
| :-: | :--- | :--- | :--- |
| 01 | Conectar récords y estado de jugador con la API de `Kymos-Backend` | Mejora | No realizada |
| 02 | Desacoplar el estado de partida del bucle del navegador (`GameEngine`) | Deuda técnica | No realizada |
| 03 | Recalcular resolución HiDPI del canvas al cambiar zoom o tamaño de ventana | Issue | No realizada |
| 04 | Mostrar versión actual del cliente (`vX.Y.Z`) en el menú principal | Mejora | Realizada el 11/12/2026 en `12 - Fixes Post-Release, Menú Principal Inteligente, Notas de Versión y Salida del Libro` |
| 05 | Ícono personalizado (`.ico`) para los ejecutables de PC (Portable e Instalador) | Mejora | Realizada el 16/12/2026 en `17 - Icono Oficial en Ejecutables PC Portable e Instalador` |
| 06 | Revisar vulnerabilidades en `devDependencies` (`npm audit`) | Issue | No realizada |
| 07 | Guardado de partida y opción "Volver al menú" desde pausa | Mejora | No realizada |
| 08 | Evolucionar el cliente hacia el corte vertical (*Vertical Slice*) de Kymos | Mejora | No realizada |
| 09 | Pulir arte del fondo de la pantalla inicial (ilustración dedicada o parallax con capas) | Mejora | No realizada |
| 10 | Pantallas de carga y transiciones de zona en vista diorama 2.5D con horizonte | Mejora | No realizada |
| 11 | Reemplazar los 7 sprites pequeños "Base v1" restantes por láminas HD-2D dedicadas | Mejora | No realizada |
| 12 | Aislar el Editor de Desarrollador fuera de Producción y reutilizar piezas en el Modo Granja del jugador | Arquitectura / Mejora | Parcial (Aislamiento en Producción completado el 05/12/2026 · Modo Granja pendiente) |
| 13 | Capas de diagnóstico en el Editor de Desarrollador (caminabilidad `walkable` y puntos de aparición) | Mejora | No realizada |
| 14 | Sistema de variantes lógicas de tamaño por objeto (`<nombre>_WxH`) y redimensionado con 4 flechas en el Editor | Diseño / Mejora | No realizada |
| 15 | Ampliación de la Biblioteca de Recursos: investigación y generación Soft Pixel Art de árboles, plantas y objetos varios | Arte / Mejora | No realizada |
| 16 | Reglas de restricción de colocación por superficie (tierra, agua, orilla y semillas solo en Tierra Arada) | Diseño / Lógica | No realizada |
| 17 | Animaciones ambientales en juego (viento en árboles/plantas, agua viva y pincel de zonas de efecto) | Arte / Atmósfera *(debatible)* | No realizada |
| 18 | Estética de libro antiguo / pergamino cálido para menús, test, Libro de Tareas y transiciones | Arte / UI | No realizada |
| 19 | Generador / editor propio de planos detallados para pueblos y ciudades (evolución sobre referencias Watabou) | Herramientas / Diseño | No realizada |
| 20 | Botón global de Pantalla Completa (`⛶`) en esquina superior derecha en todas las pantallas (Web y Móvil) | UX / Multiplataforma | Realizada el 09/12/2026 en `09 - UX Global Fullscreen, Ajustes Dev y Menú General Guía del Viajero` |
| 21 | Mover acceso `🛠 Desarrollador` dentro del panel `⚙ Ajustes` (conservando exclusión en `develop`/`main`/Producción) | UI / Arquitectura | Realizada el 09/12/2026 en `09 - UX Global Fullscreen, Ajustes Dev y Menú General Guía del Viajero` |
| 22 | Menú General In-Game estilo *Hogwarts Legacy* en Pixel Art / Libro Antiguo integrando el Mapa del Mundo | Arte / UI | Realizada el 09/12/2026 en `09 - UX Global Fullscreen, Ajustes Dev y Menú General Guía del Viajero` |
| 23 | Mapa del Jugador inmersivo a pantalla completa estilo *Genshin* con barra lateral, filtros anti-spoiler y hasta 25 marcadores personales | Gameplay / UI | Realizada el 09/12/2026 en `08 - Editor del Mundo, Métricas Reales, Rutas de Viaje y Mapa del Jugador` |
| 24 | Paneo libre con mouse por todo el Mapa del Jugador (incluyendo zonas con niebla) y botón «Recentrar al origen» | Gameplay / UX | Realizada el 11/12/2026 en `10 - Mapa Libre del Jugador, Libro Antiguo con Índice Lateral y Diario de Misiones` |
| 25 | Libro de la «Guía del Viajero» a mayor tamaño/altura, diseño antiguo más desgastado e índice lateral con pestañas sobresalientes (*thumb index*) | Arte / UI | Realizada el 11/12/2026 en `10 - Mapa Libre del Jugador, Libro Antiguo con Índice Lateral y Diario de Misiones` |
| 26 | Diario de Misiones en 2 páginas por Capítulos (1 por continente), reubicación de Hitos y nueva sección de Árbol de Tecnologías / Habilidades | Diseño / Gameplay / UI | Parcial (Diario de Misiones en 2 páginas con 6 capítulos realizado el 11/12/2026 en `10 - ...`; pendiente definir fusión de Hitos y Árbol de Tecnologías) |
| 27 | Integrar el Mapa del Mundo dentro de las dos páginas fijas del libro «Guía del Viajero» (con pliegue central sutil y barra inferior de filtros/marcadores) | Arte / UX / UI | Realizada el 11/12/2026 en `11 - Atlas Integrado en el Libro Guía del Viajero` |
| 28 | Notificación de Notas de la Versión y Avisos de Actualización Programada / Ventana de Mantenimiento (hora Argentina) en el menú principal | UX / Operaciones | Realizada el 11/12/2026 en `12 - Fixes Post-Release, Menú Principal Inteligente, Notas de Versión y Salida del Libro` |
| 29 | Menú principal inteligente y regla de 1 sola partida por jugador/email (Continuar deshabilitado sin partida, reordenamiento y alerta de borrado al iniciar nueva aventura) | Gameplay / UX | Realizada el 11/12/2026 en `12 - Fixes Post-Release, Menú Principal Inteligente, Notas de Versión y Salida del Libro` |
| 30 | Acceso rápido e intuitivo «Salir de la partida» dentro de la pantalla general del libro (`Esc`), junto al botón de pantalla completa / cierre | UX / UI | Realizada el 11/12/2026 en `12 - Fixes Post-Release, Menú Principal Inteligente, Notas de Versión y Salida del Libro` |

---

### 01 - Conectar récords y estado de jugador con la API de `Kymos-Backend`

- **Tipo:** Mejora
- **Prioridad:** Alta
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
Actualmente `src/records.ts` guarda los récords únicamente en `localStorage` del navegador. Ahora que `Kymos-Backend` expone los endpoints base `/api/health` y `/api/records`, conviene integrar un cliente HTTP desacoplado con fallback local offline.

#### 2. Solución / Desarrollo propuesto
Crear un módulo `src/api-client.ts` configurable mediante variable de entorno de Vite (`VITE_API_BASE_URL`) que consulte y registre resultados en `Kymos-Backend`, conservando `localStorage` como respaldo si el servidor no está disponible.

#### 3. Test / Criterio de verificación
Tests unitarios simulando `fetch` (éxito, timeout y modo offline) más prueba de integración local levantando `Kymos-Backend` y `Kymos-Frontend` en conjunto.

---

### 02 - Desacoplar el estado de partida del bucle del navegador (`GameEngine`)

- **Tipo:** Deuda técnica
- **Prioridad:** Alta
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
`src/game.ts` combina reglas del juego con APIs del navegador (`requestAnimationFrame`, `localStorage`, `<canvas>`), dificultando pruebas unitarias completas del estado de partida y la futura sincronización cliente-servidor.

#### 2. Solución / Desarrollo propuesto
Extraer una clase pura `GameEngine` sin referencias al DOM que reciba `step(dt, input)` y emita eventos de dominio, dejando `src/game.ts` como adaptador de renderizado y entrada.

#### 3. Test / Criterio de verificación
Suite `tests/game-engine.test.ts` ejecutándose bajo `npm test` sin depender de un navegador.

---

### 03 - Recalcular resolución HiDPI del canvas al cambiar zoom o tamaño de ventana

- **Tipo:** Issue
- **Prioridad:** Media
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
`Renderer.configureCanvasResolution()` solo se invoca una vez al inicializarse; cambiar el zoom del navegador o mover la ventana entre monitores con distinto `devicePixelRatio` puede restar nitidez al canvas.

#### 2. Solución / Desarrollo propuesto
Escuchar cambios de `window.resize` y `devicePixelRatio` para recalcular el canvas dinámicamente y limpiar listeners en `Game.stop()`.

#### 3. Test / Criterio de verificación
Cambiar el zoom del navegador (100 % → 150 %) y verificar en DevTools que la resolución interna del `<canvas>` se actualiza sin distorsionar las coordenadas lógicas.

---

### 04 - Mostrar versión actual del cliente (`vX.Y.Z`) en el menú principal

- **Tipo:** Mejora
- **Prioridad:** Baja
- **Estado:** Realizada el 11/12/2026 en `12 - Fixes Post-Release, Menú Principal Inteligente, Notas de Versión y Salida del Libro` (`B-006`)

#### 1. Problema / Mejora que dispara este desarrollo
La versión del cliente figura en `package.json`, `CHANGELOG.md` y el instalador de PC, pero aún no se muestra en pantalla al jugador.

#### 2. Solución / Desarrollo propuesto
Importar `"version"` desde `package.json` en tiempo de build y renderizar una etiqueta discreta `vX.Y.Z` en el menú principal.

#### 3. Test / Criterio de verificación
Incrementar versión con `gestionar-versiones`, ejecutar `npm run build` y confirmar que la etiqueta visible refleja automáticamente la nueva versión.

---

### 05 - Ícono personalizado (`.ico`) para los ejecutables de PC (Portable e Instalador)

- **Tipo:** Mejora
- **Prioridad:** Baja
- **Estado:** Realizada el 16/12/2026 en `17 - Icono Oficial en Ejecutables PC Portable e Instalador` (`#017`)

#### 1. Problema / Mejora que dispara este desarrollo
Los ejecutables de `PC-PORTABLE/` y `PC-INSTALADOR/` usan actualmente el ícono genérico de Electron.

#### 2. Solución / Desarrollo propuesto
Enlazar el ícono oficial multi-resolución (`public/favicon.ico`: `16×16`, `32×32`, `48×48` y `256×256`) en `scripts/build-exe.mjs`, `electron-builder.json`, el hook `scripts/after-pack-icon.cjs` (`resedit` puro JS para el `.exe` interno del instalador sin depender de `winCodeSign`) y `electron/main.cjs`.

#### 3. Test / Criterio de verificación
Compilados `PC-PORTABLE/Kimawen v0.3.1/Kimawen.exe` y `PC-INSTALADOR/Kimawen Setup 0.3.1.exe` y verificadas sus entradas PE de íconos (`16×16`, `32×32`, `48×48`, `256×256`) con `resedit`.

---

### 06 - Revisar vulnerabilidades en `devDependencies` (`npm audit`)

- **Tipo:** Issue
- **Prioridad:** Baja
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
Las herramientas de desarrollo y empaquetado (`vitest`, `electron`, `electron-builder`) pueden acumular avisos de seguridad en dependencias transitivas.

#### 2. Solución / Desarrollo propuesto
Ejecutar `npm audit` y actualizar paquetes compatibles con Node 20 sin romper la suite de tests ni los scripts de PC.

#### 3. Test / Criterio de verificación
Validar `npm audit`, `npm test`, `npm run build` y `npm run build:pc`.

---

### 07 - Guardado de partida y opción "Volver al menú" desde pausa

- **Tipo:** Mejora
- **Prioridad:** Media
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
El botón **Continuar Juego** del menú principal está preparado, pero todavía no existe botón para volver al menú desde pausa ni persistencia de partida en curso.

#### 2. Solución / Desarrollo propuesto
Añadir botón **Volver al menú** en el overlay de pausa conectado a `Game.returnToMenu()` y serializar el estado de sesión en almacenamiento local (y a futuro en `Kymos-Backend`).

#### 3. Test / Criterio de verificación
Pruebas unitarias de serialización/restauración y verificación manual del flujo `Pausa → Menú → Continuar Juego`.

---

### 08 - Evolucionar el cliente hacia el corte vertical (*Vertical Slice*) de Kymos

- **Tipo:** Mejora
- **Prioridad:** Alta
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
El código migrado en el hito `00` provee la infraestructura multiplataforma (Web, Mobile, PC) y un prototipo arcade 2D base, pero el diseño final descrito en `referencias/resumen_proyecto_videojuego.md` apunta a un mundo abierto relajado con exploración, granja/microeconomía, combate/magia y misiones literarias.

#### 2. Solución / Desarrollo propuesto
Definir el motor gráfico/arquitectura del *Vertical Slice* de Kymos reutilizando la estructura de compilación Web/Mobile/PC, el sistema de versionado, la documentación incremental y la comunicación desacoplada con `Kymos-Backend`.

#### 3. Test / Criterio de verificación
Validar un primer corte vertical jugable en Web, Mobile y PC con pruebas automatizadas del núcleo de reglas.

---

### 09 - Pulir arte del fondo de la pantalla inicial (ilustración dedicada o parallax con capas)

- **Tipo:** Mejora
- **Prioridad:** Media
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
La escena actual de `src/title-scene.ts` funciona como base cálida y animada en Canvas 2D (luciérnagas, humo, movimiento suave), pero una ilustración artesanal por capas (o fondos dedicados en *soft-pixel* / pintura digital) elevará notablemente el acabado visual de la cabaña y el paisaje.

#### 2. Solución / Desarrollo propuesto
Mantener los efectos dinámicos en Canvas (luciérnagas, humo de chimenea, nubes y destellos de farol) superpuestos sobre capas ilustradas en PNG/WebP o assets definitivos cuando se consolide la dirección de arte de Kymos.

#### 3. Test / Criterio de verificación
Comprobar carga sin errores en Web, Mobile y PC (Electron) manteniendo 60 FPS fluidos y nitidez en pantallas HiDPI.

---

### 10 - Pantallas de carga y transiciones de zona en vista diorama 2.5D con horizonte

- **Tipo:** Mejora
- **Prioridad:** Baja
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
Durante la exploración visual de la rama `#003`, se eligió la vista isométrica 3/4 en Soft Pixel Art / HD-2D para la jugabilidad principal, mientras que las vistas diorama 2.5D con horizonte abierto (`public/concepts/escenarios/05-soft-pixel-hd2d-diorama-25d.jpg`) destacaron por su valor atmosférico y narrativo.

#### 2. Solución / Desarrollo propuesto
Reutilizar ilustraciones en estilo **Soft Pixel Art / HD-2D con perspectiva diorama 2.5D y horizonte** como fondos para **pantallas de carga**, transiciones entre regiones/biomas o aperturas de capítulos/estaciones, acompañadas de textos breves o consejos literarios.

#### 3. Test / Criterio de verificación
Mostrar la transición 2.5D al cargar una partida o cambiar de escenario sin saltos visuales ni demoras perceptibles en Web, Mobile y PC.

---

### 11 - Reemplazar los 7 sprites pequeños "Base v1" restantes por láminas HD-2D dedicadas

- **Tipo:** Mejora
- **Prioridad:** Media
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
En la Fase 2 (`T-009`), 24 de los 31 recursos iniciales ya cuentan con arte Soft Pixel Art HD-2D definitivo (los 8 terrenos, 4 árboles, 3 arbustos, 4 props de piedras/madera, 2 muelles, puente de madera y 2 modelos de cabaña en mal estado). Quedan 7 piezas menores con sprites limpios **Base v1** (`plant-reeds`, `plant-lilypad`, `plant-wildflowers`, `struct-fence-wood`, `struct-fence-broken`, `struct-plot-stake` y `farm-sprouts`).

#### 2. Solución / Desarrollo propuesto
Al renovarse la cuota de generación de imágenes, generar las 3 láminas restantes sobre fondo `#FF00FF`, recortarlas con `SpriteSlicer` y reemplazar los archivos `.png` en las mismas rutas de `public/assets/library/` sin modificar ningún código del editor ni del catálogo.

#### 3. Test / Criterio de verificación
Ejecutar `npm test` (`tests/asset-library.test.ts`) e inspeccionar visualmente los 30 recursos en `http://localhost:5173/concepts/library.html`.

---

### 12 - Aislar el Editor de Desarrollador fuera de Producción y reutilizar piezas en el Modo Granja del jugador

- **Tipo:** Arquitectura / Mejora
- **Prioridad:** Alta *(exclusión en Producción completada; reutilización en Modo Granja para etapa jugable)*
- **Estado:** Parcial — Parte 1 (**Aislamiento en Producción**, `T-014`) realizada el 05/12/2026 en `04 - Biblioteca de recursos, visor HD-2D 3D y editor de mapas.md`; Parte 2 (reutilización controlada en el Modo Edición de Granja del jugador) pendiente para cuando exista el mundo jugable.

#### 1. Problema / Mejora que dispara este desarrollo
El **Editor de Mapas de Desarrollador** (`src/ui/dev-editor/`, ruta `/#dev` y botón `🛠 Desarrollador`) es una herramienta interna de creación de mundos y **no debe pasar a Producción** ni quedar expuesta al jugador final. El jugador sí contará en el futuro con una modalidad de juego para editar/decorar su granja, pero bajo reglas y límites propios de partida (sin pintado libre de biomas, sin creación arbitraria de mapas ni herramientas de desarrollador).

#### 2. Solución / Desarrollo propuesto
1. **Exclusión en Producción (`T-014`):** proteger la ruta `/#dev`, la importación diferida de `DevEditorView` y el botón `🛠 Desarrollador` con `import.meta.env.DEV` (o variable `VITE_ENABLE_DEV_EDITOR=true` solo en entornos locales), de modo que el build de Producción (`dist/`, `PC-PORTABLE` y `PC-INSTALADOR`) excluya completamente el editor mediante *tree-shaking*.
2. **Reutilización selectiva futura (Modo Edición de Granja del jugador):** cuando se desarrolle la modalidad jugable de edición de parcela, reutilizar únicamente los módulos compartibles (`src/core/map-editor/` formato `kymos-map-v1`, `src/assets/library/`, visor HD-2D y UX puntuales como colocación controlada, traslado estilo garra mecánica de cercas/parcelas y contorno real en hover) dentro de una UI propia de juego con inventario, costos y restricciones de zona.

#### 3. Test / Criterio de verificación
Confirmar en `npm run build` (producción) que no aparece el botón `🛠 Desarrollador`, que abrir `/#dev` redirige al menú principal y que `dist/assets/` no contiene el chunk `dev-editor.view`.

---

### 13 - Capas de diagnóstico en el Editor de Desarrollador (caminabilidad `walkable` y puntos de aparición)

- **Tipo:** Mejora
- **Prioridad:** Baja *(solo herramienta interna de desarrollo)*
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
Al diseñar mapas definitivos jugables para el *Vertical Slice*, resulta muy útil comprobar de un vistazo qué celdas bloquean el paso del personaje (agua, árboles, cercas, rocas) y dónde aparecerán el jugador o los NPCs.

#### 2. Solución / Desarrollo propuesto
Añadir un botón opcional en el dock de vista del Editor de Desarrollador (solo dev) que superponga un mapa de calor verde/rojo basado en la propiedad `walkable` del catálogo y permita marcar puntos nombrados (`spawn`, NPCs, portales de zona) en el JSON `kymos-map-v1`.

#### 3. Test / Criterio de verificación
Activar la capa en un mapa `80×80` y verificar que coincide con las colisiones de movimiento del personaje al cargar el escenario en el juego.

---

### 14 - Sistema de variantes lógicas de tamaño por objeto (`<nombre>_WxH`) y redimensionado con 4 flechas en el Editor

- **Tipo:** Diseño / Mejora
- **Prioridad:** Alta *(registrada también como tarea `T-015`)*
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
Actualmente cada objeto tiene un único tamaño fijo (por ejemplo `bridge-wood` de `2×1`), por lo que sobre un río de 4 tiles el puente termina a mitad del agua. Además, contar con tamaños variados pero acotados aporta gran riqueza visual al diseño de mapas sin perder coherencia.

#### 2. Solución / Desarrollo propuesto
1. **Variantes lógicas de diseño por objeto:** definir en el catálogo qué tamaños existen para cada familia de objeto con convención explícita `<nombre>_WxH` (ej. `cabaña_base_4x3`, `cabaña_base_5x3`, `cabaña_base_4x4`; puentes `2×1`, `3×1`, `4×1`, `5×1`, `4×2`; árboles `1×1`, `2×2`, `3×3` y opcionalmente gigante `4×4`; muelles escalables), descartando proporciones ilógicas (no cabañas `50×25` ni `2×1`).
2. **Tiradores de 4 flechas en `Seleccionar`:** al seleccionar un objeto en el Editor de Mapas, mostrar flechas en los 4 lados del objeto que permitan agrandarlo o reducirlo paso a paso entre sus variantes permitidas (validando límites del mapa, colisiones y registrando el cambio en Undo/Redo).

#### 3. Test / Criterio de verificación
Pruebas unitarias de cambio de variante/footprint con validación de colisiones y Undo/Redo + prueba en navegador estirando un puente de `2×1` a `4×1` sobre un río de 4 tiles y variando el tamaño de árboles y cabañas.

---

### 15 - Ampliación de la Biblioteca de Recursos: investigación y generación Soft Pixel Art de árboles, plantas y objetos varios

- **Tipo:** Arte / Mejora
- **Prioridad:** Media *(registrada también como tarea `T-016`)*
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
La Biblioteca base de 31 recursos permite armar la parcela inicial, pero para poblar múltiples biomas, pueblos, bosques y estaciones se necesita una variedad mucho mayor de flora y props ambientales con coherencia artística.

#### 2. Solución / Desarrollo propuesto
Investigar referencias de **árboles, plantas y objetos varios** (faroles, bancos, pozos, barriles, carretas, carteles, hongos, cultivos estacionales, vegetación ribereña, etc.) y generar nuevas láminas en estilo **Soft Pixel Art / HD-2D** siguiendo la skill `skills/crear-recursos-mapa/SKILL.md`, recortarlas y registrarlas en `src/assets/library/catalog.ts` (coordinado además con las variantes de tamaño de `T-015`).

#### 3. Test / Criterio de verificación
Suite `tests/asset-library.test.ts` en verde comprobando archivos PNG no vacíos, IDs únicos y revisión visual en la Biblioteca y en el visor 3D del Editor.

---

### 16 - Reglas de restricción de colocación por superficie (tierra, agua, orilla y semillas solo en Tierra Arada)

- **Tipo:** Diseño / Lógica
- **Prioridad:** Alta *(registrada también como tarea `T-017`)*
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
Actualmente es posible colocar objetos en superficies incoherentes (por ejemplo, un árbol en medio de un río o laguna, o brotes de cultivo directamente sobre pasto sin arar), porque `canPlaceObject()` solo comprueba límites del mapa y solapamiento con otros objetos.

#### 2. Solución / Desarrollo propuesto
Agregar restricciones declarativas en `AssetDefinition` (`placementRule`) validadas centralmente en `src/core/map-editor/map-operations.ts` (reutilizables tanto en el Editor de Mapas como en la jugabilidad real de granja):
- **Solo tierra firme:** árboles, cabañas, cercas, rocas, cajones, arbustos y parcelas de Tierra Arada.
- **Solo agua:** nenúfares y flora/objetos acuáticos.
- **Orilla / transición agua-tierra:** juncos, muelles y puentes.
- **Solo sobre Tierra Arada (`canHostCrops`):** semillas y cultivos (`farm-sprouts` y futuros cultivos), impidiendo sembrar en pasto, arena o agua.

#### 3. Test / Criterio de verificación
Tests unitarios en `tests/map-editor.test.ts` verificando rechazo de árboles sobre agua, rechazo de semillas fuera de Tierra Arada y aceptación de cada objeto en sus superficies válidas + vista previa en rojo/verde en el Editor.

---

### 17 - Animaciones ambientales en juego (viento en árboles/plantas, agua viva y pincel de zonas de efecto) *(debatible)*

- **Tipo:** Arte / Atmósfera *(registrada también como tarea `T-018`)*
- **Prioridad:** Media *(a debatir al avanzar en el mundo jugable)*
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
Para reforzar la estética cálida y viva de Kymos en modo juego (`play`), conviene incorporar movimiento sutil en el entorno (árboles meciéndose con viento suave, reflejos o corriente en ríos y estanques) manteniendo el mapa completamente quieto en pausa y durante la edición.

#### 2. Solución / Desarrollo propuesto
- Animar por shader o transformaciones livianas los árboles, juncos, flores y agua **únicamente cuando el reloj de simulación del juego esté corriendo** (detenido en pausa y en el Editor de Mapas).
- **Opción a evaluar:** añadir en el Editor de Desarrollador una capa opcional tipo **pincel de zonas de efecto** (ej. viento fuerte/suave, corriente de río, luciérnagas, hojas cayendo) persistida en `kymos-map-v1` para controlar exactamente qué áreas del mapa activan cada efecto durante la partida.

#### 3. Test / Criterio de verificación
Comprobar que los efectos corren a 60 FPS en Web/Mobile/PC durante `play`, se congelan instantáneamente en pausa y no se ejecutan en el Editor salvo que se habilite una vista previa manual.

---

### 18 - Estética de libro antiguo / pergamino cálido para menús, test, Libro de Tareas y transiciones

- **Tipo:** Arte / UI
- **Prioridad:** Media *(a definir al pulir UI y Libro de Tareas)*
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
Dado que Kymos utiliza una paleta cálida de marrones, madera, pergamino y tintes literarios, unificar varias pantallas de interfaz (Test del Viajero, fichas de personaje, Libro de Tareas, notas de parche y transiciones) bajo una estética de **libro antiguo** puede reforzar muchísimo la identidad del juego.

#### 2. Solución / Desarrollo propuesto
Evolucionar paneles y transiciones actuales (que hoy usan oscurecimiento cálido neutro) hacia encuadernación de cuero marrón, hojas de pergamino con marcadores de página, textura sutil de papel y animaciones suaves de paso de página cuando corresponda.

#### 3. Test / Criterio de verificación
Validación visual en escritorio y móvil garantizando legibilidad, contraste accesible y rendimiento fluido a 60 FPS.

---

### 19 - Generador / editor propio de planos detallados para pueblos y ciudades (evolución sobre referencias Watabou)

- **Tipo:** Herramientas / Diseño *(anotado en rama `#008`)*
- **Prioridad:** Media *(a definir en etapas posteriores)*
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
Los planos exportados desde **Watabou** resultan excelentes como referencia inicial para definir la estructura general de pueblos y ciudades (río, puentes, barrios, parcelas y densidad), pero presentan mucho menor nivel de detalle visual y flexibilidad que el mapa mundi de Azgaar y el estilo propio de Kymos.

#### 2. Solución / Desarrollo propuesto
Construir un generador y/o editor propio dentro del Modo Desarrollador de Kymos que permita crear planos de pueblos y ciudades más detallados, coherentes con el estilo gráfico de Kymos y conectados directamente con las parcelas y escenas del Editor de Mapas por tiles (`public/maps/`), reemplazando progresivamente las referencias iniciales de Watabou.

#### 3. Test / Criterio de verificación
Poder generar o editar un plano de localidad en Kymos con edificios, calles, parcelas y puntos de interés con exportación JSON propia y vinculación 1-a-1 con las zonas jugables de `world-atlas.json`.

---

### 20 - Botón global de Pantalla Completa (`⛶`) en esquina superior derecha en todas las pantallas (Web y Móvil)

- **Tipo:** UX / Multiplataforma *(registrada también como tarea `T-035`, realizada en `#009`)*
- **Prioridad:** Alta
- **Estado:** Realizada el 09/12/2026 en `09 - UX Global Fullscreen, Ajustes Dev y Menú General Guía del Viajero`

#### 1. Problema / Mejora que dispara este desarrollo
Dado que Kymos se jugará principalmente en navegador web y celular, actualmente el botón de pantalla completa no está presente de forma uniforme en todas las pantallas (falta en Test del Viajero, Creador de Personaje, Mapa del Mundo y vistas auxiliares).

#### 2. Solución / Desarrollo propuesto
Montar un componente/botón flotante o slot global en la esquina superior derecha reutilizando `src/platform/fullscreen.ts`, visible y coherente en todas las pantallas sin chocar con botones de cierre (`✕`) ni HUD.

#### 3. Test / Criterio de verificación
Recorrer todas las pantallas en escritorio y viewport móvil verificando acceso inmediato a pantalla completa y sincronización del icono al alternar con clic o tecla `F`.

---

### 21 - Mover acceso `🛠 Desarrollador` dentro del panel `⚙ Ajustes` (conservando exclusión en `develop`/`main`/Producción)

- **Tipo:** UI / Arquitectura *(registrada también como tarea `T-036`, realizada en `#009`)*
- **Prioridad:** Media
- **Estado:** Realizada el 09/12/2026 en `09 - UX Global Fullscreen, Ajustes Dev y Menú General Guía del Viajero`

#### 1. Problema / Mejora que dispara este desarrollo
Mantener el botón `🛠 Desarrollador` visible en la barra superior de la pantalla inicial ensucia el encabezado del juego. Conviene agruparlo dentro de `⚙ Ajustes` (donde se centralizarán futuras opciones del juego), garantizando que siga sin llegar a `develop`, `main` ni a compilaciones de Producción.

#### 2. Solución / Desarrollo propuesto
Eliminar el botón `#btn-dev-mode` de la barra superior de `index.html` e inyectar condicionalmente la entrada «Modo Desarrollador» dentro del modal/panel de `Ajustes` únicamente cuando `import.meta.env.DEV` esté activo (y/o bandera local de desarrollo), verificando tree-shaking total en `dist/`.

#### 3. Test / Criterio de verificación
Verificar en `npm run dev` que aparece dentro de `Ajustes` y abre el hub dev, y en `npm run build` que desaparece completamente del DOM y del bundle (`dist/` sin chunks dev).

---

### 22 - Menú General In-Game estilo *Hogwarts Legacy* en Pixel Art / Libro Antiguo integrando el Mapa del Mundo

- **Tipo:** Arte / UI *(registrada también como tarea `T-037`, realizada en `#009`, articulada con mejora `#18`)*
- **Prioridad:** Media
- **Estado:** Realizada el 09/12/2026 en `09 - UX Global Fullscreen, Ajustes Dev y Menú General Guía del Viajero`

#### 1. Problema / Mejora que dispara este desarrollo
Actualmente las pantallas del jugador en partida (Mapa, Mi Perfil, Bolsa, Pausa) se abren de forma aislada. Integrarlas en un Menú General unificado —inspirado en el libro guía de *Hogwarts Legacy* (`referencias/Test/Hogwarts legacy ejemplo1.png` y `Hogwarts legacy ejemplo2.png`) pero reinterpretado en **Soft Pixel Art**— potenciará enormemente la inmersión y coherencia del juego.

#### 2. Solución / Desarrollo propuesto
Diseñar un Menú General a pantalla completa con portada/hub radial estilo libro antiguo y barra de navegación superior (`Equipo`, `Inventario`, `Talentos/Actividades`, `Colecciones`, `Mapa`, `Misiones`, `Correo`, `Ajustes`), donde el Mapa del Mundo inmersivo viva como una pestaña de primer nivel accesible también directo con `M`.

#### 3. Test / Criterio de verificación
Navegación fluida entre todas las pestañas en escritorio y móvil, apertura directa a Mapa con `M` y cierre limpio al juego con `Esc` / `M` / `✕`.

---

### 23 - Mapa del Jugador inmersivo a pantalla completa estilo *Genshin* con barra lateral, filtros anti-spoiler y hasta 25 marcadores personales

- **Tipo:** Gameplay / UI *(registrada también como tarea `T-034`, realizada en `#008`)*
- **Prioridad:** Alta
- **Estado:** Realizada el 09/12/2026 en `08 - Editor del Mundo, Métricas Reales, Rutas de Viaje y Mapa del Jugador`

#### 1. Problema / Mejora que dispara este desarrollo
Abrir el mapa como modal con márgenes reduce la inmersión y el espacio útil (`referencias/Test/MapaJugadorCompleta.png` / `MapaJugadorOculto.png`). Además, el jugador necesita poder anotar hallazgos (lugares importantes, criaturas, plantas, tesoros, mazmorras) y filtrar vistas útiles sin arruinar la exploración (`referencias/Test/MapaGenshinIdeal.png`).

#### 2. Solución / Desarrollo propuesto
Convertir `PlayerWorldMapModal` en una vista inmersiva `100vw × 100vh` (cierre con `M`, `Esc` o `✕` arriba a la derecha), con barra lateral izquierda colapsable, filtro visual colorido apropiado para exploración, reducción de ruido en etiquetas `???`, y CRUD de hasta `25` marcadores personales (título `≤ 25` caracteres, categorías con ícono) guardados en `localStorage` y `player_world_discovery` (`~2–3 KB` por jugador).

#### 3. Test / Criterio de verificación
Tests unitarios del núcleo de marcadores (límite 25, truncado/validación de 25 caracteres, categorías y serialización) + validación visual inmersiva en navegador.

---

### 24 - Paneo libre con mouse por todo el Mapa del Jugador (incluyendo zonas con niebla) y botón «Recentrar al origen»

- **Tipo:** Gameplay / UX
- **Prioridad:** Alta *(mejora inmediata sobre el Mapa del Jugador)*
- **Estado:** Realizada el 11/12/2026 en `10 - Mapa Libre del Jugador, Libro Antiguo con Índice Lateral y Diario de Misiones`

#### 1. Problema / Mejora que dispara este desarrollo
Actualmente en `PlayerWorldMapModal` (`src/ui/world/player-world-map.view.ts`), tanto `minScale` como `clampOffsets()` restringen la cámara al rectángulo `activeBounds` de las regiones jugables iniciales (`referencias/Test/Captura de pantalla 2026-12-11 202900.png`: el zoom queda anclado en `75%` sobre la región inicial). En consecuencia, aunque el jugador puede acercar el zoom y ya existe un botón `Centrar` abajo a la derecha, el mapa queda estático en su encuadre inicial y no permite desplazarse con el mouse ni alejarse para dimensionar el resto del mundo cubierto por niebla/oscurecido. Si bien la ubicación inicial definitiva y cuánto territorio se revela al empezar se definirán mucho más adelante, resulta muy valioso (tanto para pruebas como para sensación de escala) poder recorrer libremente el mapa completo oscurecido.

#### 2. Solución / Desarrollo propuesto
- Separar en `src/ui/world/player-world-map.view.ts` el **encuadre inicial** (centrado en la posición/región inicial del jugador) de los **límites de paneo de la cámara**, permitiendo arrastrar con el mouse (y alejar la vista) por todo el lienzo del atlas (`0..1 × 0..1`) manteniendo ocultas/oscurecidas las zonas no descubiertas.
- Incorporar un botón visible y claro de **«Recentrar al origen»** (evolucionando o complementando el control actual `⌖`) para devolver inmediatamente la cámara al punto inicial / posición actual del jugador.

#### 3. Test / Criterio de verificación
Abrir el Mapa del Jugador (`M`) en Vista Jugador, arrastrar libremente con el mouse hacia zonas cubiertas por niebla fuera de la región inicial, confirmar que no se revelan datos/spoilers de lugares inexplorados y verificar que pulsar «Recentrar» devuelve la cámara al punto de origen.

---

### 25 - Libro de la «Guía del Viajero» a mayor tamaño/altura, diseño antiguo más desgastado e índice lateral con pestañas sobresalientes (*thumb index*)

- **Tipo:** Arte / UI *(evolución sobre `#18` y `#22`)*
- **Prioridad:** Media
- **Estado:** Realizada el 11/12/2026 en `10 - Mapa Libre del Jugador, Libro Antiguo con Índice Lateral y Diario de Misiones`

#### 1. Problema / Mejora que dispara este desarrollo
Algunas secciones de la «Guía del Viajero» —en particular **Equipo** e **Inventario** (`referencias/Test/Captura de pantalla 2026-12-11 202844.png`, donde casi la mitad inferior de la pantalla queda vacía debajo del libro)— desaprovechan mucho espacio vertical (mientras que **Actividades** y **Colecciones** aprovechan mejor el área). Además, el formato de libro abierto puede ganar mucho en inmersión con mayor altura útil, un acabado más antiguo/degradado (menos plano) y una navegación física integrada al propio libro mediante pestañas laterales (`referencias/Test/Captura de pantalla 2026-12-11 203755.png`).

#### 2. Solución / Desarrollo propuesto
- **Aprovechamiento de pantalla y proporciones (`src/styles/game-menu.css` y `src/ui/world/game-menu-sections.ts`):** incrementar la altura/tamaño del libro abierto para aprovechar mejor el viewport y reorganizar las vistas de **Equipo** e **Inventario** evitando zonas muertas inferiores.
- **Acabado antiguo más profundo:** reforzar texturas de pergamino envejecido, bordes suavemente desgastados/degradados, pliegue central con sombra de lomo y encuadernación más orgánica.
- **Índice lateral con pestañas sobresalientes (*thumb index* / separadores laterales):** añadir a un costado del libro pestañas/solapas que sobresalgan de las páginas (similar a los índices laterales de biblias o cuadernos de campo, con solapas salientes), referenciando al resto de las secciones de la Guía (desde Equipo poder tocar Inventario, Actividades, Colecciones, Mapa, Misiones, Correo, Ajustes, etc.) para navegar directamente entre vistas.

#### 3. Test / Criterio de verificación
Revisar visualmente todas las secciones de la Guía del Viajero en escritorio y móvil confirmando que Equipo e Inventario ocupan equilibradamente la altura del libro, que el diseño antiguo mantiene alto contraste de lectura y que las pestañas laterales sobresalientes permiten navegar sin solaparse con el botón global Fullscreen ni con los controles internos.

---

### 26 - Diario de Misiones en 2 páginas por Capítulos (1 por continente), reubicación de Hitos y nueva sección de Árbol de Tecnologías / Habilidades

- **Tipo:** Diseño / Gameplay / UI
- **Prioridad:** Media *(no unir Desafíos y Misiones aún hasta confirmar alcance)*
- **Estado:** Parcial — Parte 1 (Diario de Misiones en 2 páginas con los 6 capítulos continentales, viñeta ilustrada, instrucciones y recompensas) realizada el 11/12/2026 en `10 - Mapa Libre del Jugador, Libro Antiguo con Índice Lateral y Diario de Misiones`; Parte 2 (reubicación de Hitos/Desafíos y nueva sección de Árbol de Tecnologías / Habilidades) pendiente de definición final.

#### 1. Problema / Mejora que dispara este desarrollo
Actualmente **Desafíos** y **Misiones** ocupan dos secciones separadas en la Guía del Viajero (heredadas de la referencia visual de *Hogwarts Legacy*, donde Desafíos mide porcentaje global de hitos y Misiones lista encargos). Sin embargo, hitos como *«Llegada al Valle»* o *«Preparado para el Camino»* pueden convivir de forma más natural como una subsección especial dentro del Diario de Misiones, liberando el espacio actual de *Desafíos* para un **Árbol de Tecnologías / Habilidades** donde el jugador invierta puntos ganados en misiones. A la vez, la vista de Misiones requiere una estructura editorial escalable de libro abierto en dos páginas.

#### 2. Solución / Desarrollo propuesto
- **Reorganización de Desafíos → Hitos + Árbol de Tecnologías:**
  - Mover los hitos de progreso (*Llegada al Valle*, *Preparado para el Camino*, etc.) a una subsección dedicada dentro del Diario de Misiones (cuando se confirme el diseño).
  - Reemplazar la sección actual de *Desafíos* por páginas de libro dedicadas a un **Árbol de Tecnologías / Habilidades**, alimentado por puntos obtenidos al completar misiones para desbloquear y mejorar habilidades del personaje.
- **Nuevo Diario de Misiones en formato libro de 2 páginas (`src/core/world/game-menu.ts`, `src/ui/world/game-menu-sections.ts`):**
  - **Página izquierda (Índice de Capítulos y Misiones):** subsecciones navegables por **Capítulos** —creando tantos capítulos de muestra como los **6 continentes** del mapa maestro para visualizar cómo luciría una versión final— más subsección de Hitos/Secundarias. Cada capítulo muestra su encabezado (`Capítulo 1: <subtítulo>`) y debajo la lista clicable de sus misiones como subtítulos.
  - **Página derecha (Detalle de Misión):** encabezado estructurado del estilo `Capítulo 1 · Misión 17: La búsqueda del tridente`, acompañado de ilustración/imagen de apoyo, narrativa, instrucciones/objetivos paso a paso, recompensas (incluyendo puntos de habilidad/tecnología) y cualquier dato útil para el jugador.

#### 3. Test / Criterio de verificación
Validar pruebas unitarias del modelo de capítulos/misiones (6 capítulos continentales + subsecciones) y verificar en navegador que seleccionar cualquier misión en la página izquierda actualiza inmediatamente la ficha completa en la página derecha, manteniendo preparado el enlace de recompensas hacia el futuro Árbol de Tecnologías.

---

### 27 - Integrar el Mapa del Mundo dentro de las dos páginas fijas del libro «Guía del Viajero»

- **Tipo:** Arte / UX / UI *(referencia `referencias/Test/Captura de pantalla 2026-12-11 212816.png`)*
- **Prioridad:** Alta
- **Estado:** Realizada el 11/12/2026 en `11 - Atlas Integrado en el Libro Guía del Viajero`

#### 1. Problema / Mejora que dispara este desarrollo
Al abrir la pestaña `Mapa`, el libro desaparecía para dar paso a un mapa oscuro a pantalla completa que se sentía desconectado del resto de la Guía del Viajero.

#### 2. Solución / Desarrollo propuesto
Incrustar el atlas interactivo dentro de la plantilla fija del libro abierto (lengüetas izquierdas, encuadernación y paso de página 3D), abarcando ambas páginas con un pliegue central sutil que no bloquea el arrastre con el mouse, manteniendo el rango de zoom actual y ubicando los filtros y herramientas de marcadores en la franja inferior del libro.

#### 3. Test / Criterio de verificación
Navegar hacia/desde `Mapa` con paso de página 3D, arrastrar libremente el mapa con el mouse sin scroll vertical externo, probar `⌖ Origen`, filtros y creación/lista de hasta 25 marcadores, y validar `npm test` (`113/113`) + `npm run build`.

---

### 28 - Notificación de Notas de la Versión y Avisos de Actualización Programada / Ventana de Mantenimiento (hora Argentina)

- **Tipo:** UX / Operaciones *(articulada con tarea `T-030` y mejora `#04`)*
- **Prioridad:** Alta
- **Estado:** Realizada el 11/12/2026 en `12 - Fixes Post-Release, Menú Principal Inteligente, Notas de Versión y Salida del Libro`

#### 1. Problema / Mejora que dispara este desarrollo
Cuando se publica una nueva versión en Producción (ej. `v0.2.0`), el jugador no recibe una notificación visible en el menú principal con las novedades del parche. Asimismo, cuando se programa un pasaje a Producción con ventana de mantenimiento, se necesita anunciar con anticipación día y hora (hora Argentina, `ART / UTC-3`) y, durante la franja horaria activa, mantener visible el menú de Kymos pero bloqueando el acceso a la partida con un aviso claro.

#### 2. Solución / Desarrollo propuesto
- **Notificación de Notas de la Versión en el menú principal:** indicador/campana o banner clicable (y apertura automática una vez al cambiar de versión) mostrando número de versión, fecha y lista de cambios legibles para jugadores.
- **Sistema de Actualizaciones Programadas / Modo Mantenimiento:** manifiesto o endpoint liviano configurable con ventana programada (`startsAt` / `endsAt` en hora Argentina `UTC-3`, mensaje de anuncio previo y estado activo):
  - *Antes de la ventana:* aviso discreto en el menú principal indicando fecha y hora Argentina de la próxima actualización.
  - *Durante la ventana:* el menú principal sigue mostrándose, pero los botones **Iniciar aventura** / **Continuar viaje** bloquean el ingreso mostrando el aviso **«Actualización de versión en progreso»**.

#### 3. Test / Criterio de verificación
Pruebas unitarias evaluando estado previo, dentro de ventana horaria (`ART`) y posterior al mantenimiento + verificación visual en el menú principal comprobando el bloqueo con mensaje al intentar iniciar o continuar partida durante la ventana activa.

---

### 29 - Menú principal inteligente y regla de 1 sola partida por jugador/email (alerta de sobrescritura)

- **Tipo:** Gameplay / UX *(registrada también como tarea `T-038`)*
- **Prioridad:** Alta
- **Estado:** Realizada el 11/12/2026 en `12 - Fixes Post-Release, Menú Principal Inteligente, Notas de Versión y Salida del Libro`

#### 1. Problema / Mejora que dispara este desarrollo
Actualmente en el menú principal **Iniciar aventura** siempre figura primero y **Continuar viaje** permanece habilitado incluso cuando todavía no existe ninguna partida creada. Además, la regla de negocio del juego será **1 sola partida por jugador/email**, por lo que iniciar una aventura nueva teniendo ya una creada debe proteger al jugador de perder su personaje y progreso por accidente.

#### 2. Solución / Desarrollo propuesto
- **Sin partida guardada:** mostrar **Iniciar aventura** en primer lugar y **Continuar viaje** visible pero **deshabilitado** (`disabled` + estilo atenuado + tooltip explicativo).
- **Con partida existente:**
  - Mover **Continuar viaje** al **primer lugar** (acción primaria con chip del personaje guardado).
  - Renombrar el segundo botón a **Iniciar nueva aventura**.
  - Al hacer clic en **Iniciar nueva aventura**, abrir una **alerta/modal de confirmación** advirtiendo claramente que solo se permite 1 partida por jugador y que continuar **borrará la partida y el personaje anterior** de forma permanente.

#### 3. Test / Criterio de verificación
Probar en navegador ambos estados (storage limpio sin personaje vs con personaje guardado), comprobar deshabilitación, cambio de orden y etiqueta, cancelación segura en el modal y borrado + inicio limpio al confirmar.

---

### 30 - Acceso rápido e intuitivo «Salir de la partida» en la pantalla general del libro (`Esc`)

- **Tipo:** UX / UI *(registrada también como tarea `T-039`)*
- **Prioridad:** Alta
- **Estado:** Realizada el 11/12/2026 en `12 - Fixes Post-Release, Menú Principal Inteligente, Notas de Versión y Salida del Libro`

#### 1. Problema / Mejora que dispara este desarrollo
Los jugadores asocian naturalmente la tecla **`Esc`** con pausar o salir al menú principal. Aunque `Esc` abre correctamente la Guía del Viajero, hoy la opción para volver al menú principal solo aparece dentro de la pestaña *Ajustes*, resultando poco intuitiva de encontrar rápidamente.

#### 2. Solución / Desarrollo propuesto
Mantener `Esc` para abrir/cerrar la Guía del Viajero y añadir un botón directo y claro de **«Salir de la partida»** (ej. icono de puerta/salida con tooltip o etiqueta breve) accesible directamente desde la pantalla general del libro (junto a los botones de cierre `✕` y pantalla completa `⛶` en la barra superior, y también en el pie de la Portada).

#### 3. Test / Criterio de verificación
Pulsar `Esc` en partida, verificar que el botón «Salir de la partida» es visible sin tener que entrar en Ajustes, confirmar que mantiene armonía de tamaño con `✕` (`B-005`) y `⛶`, y comprobar retorno limpio al menú principal.
