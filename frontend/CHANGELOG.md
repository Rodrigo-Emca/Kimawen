# Changelog — Kimawen Frontend

Todos los cambios relevantes de este repositorio se documentan en este archivo siguiendo [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y [Versionado Semántico (SemVer)](https://semver.org/lang/es/).

> **Sincronización con Backend:** este repositorio comparte prefijo `MAJOR.MINOR` con `Kimawen-Backend` (skill `gestionar-versiones` y `gestionar-repositorios`).

## [Unreleased]

## [0.7.0] - 2026-12-25

> **Tipo de versión:** Actualización (`MINOR`) · Sincronizada con `Kimawen-Backend v0.7.0`.

### Agregado
- **Acceso interior al Gran Árbol-Refugio y Casa en el Árbol (`#029`, `docs/29 - Acceso Interior al Gran Arbol-Refugio y Casa en el Arbol.md`):**
  - Nuevo núcleo puro `src/core/interiors/` (`tree-refuge-maps.ts`, `interior-navigation.ts`, `placement-zones.ts`) y visor dedicado `src/scenes/interiors/` (`InteriorSceneViewport` + `TreeCanopyRenderer`) con transición difuminada desde el Valle.
  - **Mapa 1 — Copas del Árbol-Refugio (`arbol-refugio-copas`):** zoom fijo al máximo (`lockZoom: true`), fondo estático del valle visto desde las alturas, plataformas superior (despejada sin telescopio fijo) e inferior ampliada (`5×7` colocable), escalera colgante angulada (`~27.5°`) con balanceo vivo sincronizado con Kaelo, puente colgante conectado al píxel en ambos extremos y porche completo de la casa en capas reales (sin barandas fantasma) con ménsulas apoyadas en la rama.
  - **Mapa 2 — Interior de la Casa en el Árbol (`arbol-refugio-casa-interior`):** planta de madera rústica (`1344×756`), zona colocable `10×5` con umbral de puerta reservado y soporte para variantes *abandonada* y *reparada*.
  - **Modales de confirmación «Madera y Pergamino»** (`Aceptar` / `Rechazar`, `Enter` / `Esc`) en todos los portales interiores y al avanzar hacia el hueco de la base del árbol en el valle jugable.
- **Horizonte natural continuo y límite narrativo del valle (`#028`, `docs/28 - Horizonte Natural Continuo y Limite Narrativo del Valle.md`):**
  - Nueva capa `WorldHorizonLayer` extendiendo pradera, arboledas y terreno continuo 40 tiles alrededor de los bordes jugables (cero vacío negro o violeta).
  - Avisos narrativos inmersivos (`valley-boundary.ts`) cuando el jugador intenta avanzar o hacer clic fuera del límite explorable.
- **Sombras dinámicas por silueta, luz solar SE y sombras de fogatas (`#027`, `docs/27 - Bordes Sellados del Mapa Hexagonal y Sombras Dinamicas por Silueta y Fogata.md`):**
  - Sol lateral SE (`SUN_OFFSET = (27, 26, 5)`), silueta animada proyectada por Kaelo (`MeshDepthMaterial` + `MeshDistanceMaterial`) con vitalidad restaurada (`emissiveMap: 0.46`) y sombras radiales dinámicas en las 2 fuentes de fuego/faroles más cercanos (`1024×1024`).

### Corregido
- **Colisión orgánica del Gran Árbol-Refugio, sombra del cofre y profundidad en props alargados (`#026`, `docs/26 - Bugfix Colision Raices Arbol-Refugio, Sombra Cofre y Props Alargados.md`):**
  - Contorno de colisión de 3 círculos en las raíces del Gran Árbol-Refugio dejando transitable el claro entre el árbol y la fogata.
  - Sombra de contacto y acortamiento visual del cofre contra el suelo, y orden de profundidad ortográfico para props alargados `2×1`/`1×2` (`struct-chest-wood-mossy`, `res-log-mossy`).
- **Sellado de bordes del mapa hexagonal y corte de ríos (`#027`):** cierre limpio de caras laterales y anillo exterior de 1 tile sin grietas visuales.

## [0.6.0] - 2026-12-24

> **Tipo de versión:** Actualización (`MINOR`) · Sincronizada con `Kimawen-Backend v0.6.0`.

### Agregado
- **Sistema híbrido de audio (BGM, Ambiente y SFX) y Estudio de Audio Dev (`#023`, `T-050`, `docs/23 - Sistema Híbrido de Audio, Música (BGM), Ambiente y SFX.md`):**
  - Motor Web Audio híbrido (`KimawenAudioEngine`) con música cálida, ambientes naturales y 26 efectos SFX listos de fábrica más soporte *plug-and-play* de pistas `.ogg`/`.mp3` desde `public/audio/manifest.json`.
  - Ajustes de audio ampliados a **3 canales independientes en tiempo real** (*Música*, *Ambiente* y *Efectos SFX*) en portada y en la Guía del Viajero.
  - Sonidos configurables por objeto y pestaña `🎵 Música y Sonidos` dentro de `#dev-interactions` (solo `DEV`).
- **Mapa hexagonal, terreno orgánico, sistema de relieve 3D y «El Claro del Árbol-Refugio» (`#025`, `docs/25 - Mapa Hexagonal, Terreno Orgánico, Relieve 3D y El Claro del Árbol-Refugio.md`):**
  - Silueta externa **hexagonal (`shape: 'hex'`)** alineada a la cámara isométrica `45°` manteniendo grilla interna cuadrada + triángulos y base de diorama hexagonal.
  - **Terreno orgánico sin bordes cuadrados en L** mediante *Pixel-Quantized Terrain Splatting* en shader sobre `MeshLambertMaterial` (1 draw call terrestre, nitidez pixel art, iluminación dinámica y sombras suaves).
  - **Sistema de relieve (`elevationCells` + `ramps`)** con riscos rocosos automáticos (`cliffRock`), colisiones/A\* que bloquean acantilados sin rampa, interpolación continua sobre rampas y herramienta **⛰ Relieve** en `#dev-maps`.
  - Rediseño completo del mapa inicial `80×80` **«El Claro del Árbol-Refugio»**: spawn dentro del **Cráter de Caída** (`nivel -1`) con rampa de salida, **Gran Árbol-Refugio** (`5×4`, oclusión `0.4`), **fogata animada** a ~7 FPS con `PointLight` parpadeante y halo cálido, cofre con musgo, huerta `4×4`, tocón con hacha, riscos perimetrales y río ancho con **puente roto** hacia la cabaña y el farol de la orilla opuesta.
- **Toggle exclusivo DEV de inicio rápido (`#024`):** en `⚙ Ajustes → Modo Desarrollador` (eliminado en Producción), permite saltar el Test del Viajero y creación de personaje para entrar directo al mapa con el viajero de prueba `Kaelo`.

### Cambiado
- **Migración del mapa jugable a cámara isométrica diagonal fija (`#024`, `docs/24 - Migración a Cámara Isométrica Diagonal Fija y Sprites 2D Pixel Art.md`):**
  - Eliminada la rotación horizontal 360° (`Q`/`E` y clic de rueda) en el mapa jugable y Editor de Mapas jugables *(sin alterar el Mapamundi / Atlas)*, manteniendo intactos el zoom `125%–250%` con rebote elástico y el paneo con clic derecho.
  - Migrados 17 activos a sprites 2D Soft Pixel Art con iluminación dinámica de Three.js, sombras reales unificadas por silueta (sin óvalos planos falsos) y transparencia automática por oclusión (`~0.4`) al caminar detrás de árboles o estructuras altas.
  - Regenerados 10 sprites en estilo *hi-bit Sea of Stars* (rediseño completo de los 3 arbustos, cercas, estaca, brotes, juncos, nenúfares y flores silvestres).

## [0.5.0] - 2026-12-17

> **Tipo de versión:** Actualización (`MINOR`) · Sincronizada con `Kimawen-Backend v0.5.0`.

### Agregado
- **Interactividad de mundo, tala por PS, agricultura y Editor Dev (`#021`, `T-005`, `T-043`, `docs/21 - Interactividad de Objetos, Tala por PS, Granja y Editor Dev.md`):**
  - Sistema de tala de árboles por PS y ataque/cadencia del hacha con rareza de `1` a `5` estrellas (`★`), recompensas graduadas y regeneración automática en tiempo real (*tronco talado → brote en crecimiento → árbol adulto*).
  - Sistema de agricultura en tierra fértil con siembra desde la mochila, ciclos de riego, brote y cosecha sincronizados por marcas de tiempo reales mediante el reloj unificado `WorldClock`.
  - Nuevo **menú radial de 12 casilleros** tipo reloj con foco 3D sobre el objeto seleccionado, paginación en casilleros `8` (Volver/Anterior) y `4` (Siguiente), y submenú `🌱 Sembrar → Semillas`.
  - Nuevo **Editor de Interactividad** en Modo Desarrollador (`#dev-interactions`, solo `DEV`) con **Simulador In-Play** a escala real del juego y filtros por interactividad y tier.
- **Almacenamiento espacial: Cofre 12×8 con musgo y Mochila de 4 bolsillos (`#022`, `T-044`, `docs/22 - Almacenamiento en Cofre de la Cabaña y Modal Dual Mochila-Cofre.md`):**
  - Nuevo **Cofre de Madera con Musgo (`2×1` tiles)** junto a la cabaña inicial (sprite HD-2D `256×256` + modelo 3D) con regla de **acceso frontal estricto** (`findFrontApproachForObject`) y cuadrícula espacial `12×8` (`96` casilleros, persistente al guardar/cargar con `gridX`/`gridY`).
  - **Mochila auto-organizada en 4 bolsillos** (*Principal `8×4`, Delantero `6×3`, Semillas `3×3`, Herramientas `3×3`*) con 5 ilustraciones Soft Pixel Art del bolso gastado (`public/assets/ui/bolso/`) y tamaños espaciales (`W×H`) + stacks realistas (`1–10`) por objeto.
  - Traspaso ágil entre Mochila y Cofre: **arrastrar** mueve el grupo entero o reubica dentro de la cuadrícula; **clic simple** transfiere de inmediato si es `1` unidad o abre el selector de cantidad si el bloque tiene más de `1`.

### Cambiado
- **Rediseño visual oficial «Madera y Pergamino» en Almacenamiento y Libro (`#022`, `T-046` a `T-049`, `docs/guia-de-estilo-ui.md`):**
  - Paleta oficial normalizada en `tokens.css` (sin contornos `#000000`, madera `#5C3B24`/`#3A2314`, pergamino `#EFE2C6`/`#DFCCA6`, casillas biseladas `#E2CEAB` y acentos dorados `#E5B567`).
  - Modal dual Mochila ↔ Cofre con cabeceras de altura igualada, enredaderas botánicas ilustradas en PNG transparente y fondos integrados del bolso y del cofre abierto.
  - Libro «Guía del Viajero» renovado con **portada vertical tradicional (`3:4`) en cuero repujado** (conservando copia de respaldo de la portada horizontal), **personaje animado en vivo** dentro del medallón central de bronce y pergamino, y las 9 páginas internas montadas sobre libro abierto ilustrado con pestañas laterales derechas.

### Corregido
- **`B-010` (`#021`):** Cultivos y rebrotes de árboles ahora actualizan su apariencia 3D y colisiones de forma autónoma en tiempo real a través de `WorldClock` incluso al estar en pausa o al regresar a la pestaña, sin requerir clics manuales.
- **`B-011` (`#021`):** Ajustada el área clicable del personaje a un óvalo ceñido a cabeza y torso para evitar que interfiera con parcelas y objetos adyacentes.

## [0.4.1] - 2026-12-17

> **Tipo de versión:** Bugfix (`PATCH`) · Prefijo sincronizado con `Kimawen-Backend 0.4.x`.

### Corregido
- **Atajo de la Guía del Viajero en Pantalla Completa (`#020`, `B-009`, `docs/20 - Atajo del Libro en Pantalla Completa (B-009).md`):**
  - Agregado **`Tab`** como atajo universal dedicado para abrir y cerrar la Guía del Viajero en todos los navegadores (incluidos Firefox y Safari) sin abandonar nunca Pantalla Completa, respetando campos de texto y modales activos.
  - Activado **Keyboard Lock** automático (`navigator.keyboard.lock(['Escape'])`) en navegadores compatibles (Chrome, Edge, Brave, Opera y PC Electron): un **toque corto de `Esc`** abre/cierra el libro sin salir de Pantalla Completa, mientras que **mantener `Esc`** o pulsar **`F` / `⛶`** sale limpiamente.
  - Añadido aviso breve anclado debajo del botón `⛶` al entrar en Pantalla Completa y actualizadas las pistas visuales del HUD y del libro a **`Tab` / `Esc`**.
  - Eliminado manejador duplicado de la tecla `F` en `WorldViewport`.

## [0.4.0] - 2026-12-16

> **Tipo de versión:** Actualización (`MINOR`) · Sincronizada con `Kimawen-Backend v0.4.0`.

### Agregado
- **Persistencia de partidas en la nube y autoguardado híbrido inteligente (`#018`, `T-007`, `docs/18 - Persistencia de Partidas en BBDD, SaveManager y Unicidad Global de Nombres.md`):**
  - Contrato extensible `KimawenSavePayloadV1` (`src/core/save/types.ts`, `save-serializer.ts`) guardando personaje, mapa/posición exacta, equipamiento/bolsa y exploración/marcadores del mapamundi, con secciones tipadas preparadas para economía, cofres, parcela editable (`homestead`), misiones y banderas narrativas (`worldFlags`).
  - Motor `SaveManager` (`src/core/save/save-manager.ts`) con control de versiones (`saveVersion`), resolución explícita de conflictos multi-dispositivo (`SaveConflictModal`), autoguardado en eventos clave + cada 3 minutos solo con cambios + `keepalive` al cerrar pestaña, Plan B offline en `localStorage`/PC con reconexión automática (`online`) y guardado automático con aviso al volver al menú principal.
  - Diferenciación Web vs PC en modo invitado (orbe gris): en navegador/móvil los botones **`💾 Guardar`** aparecen en gris y guían al modal de cuenta (`AuthRequiredToSaveModal` → `AccountModal`, con guardado inmediato al volver de Google OAuth y verificación obligatoria de correo en Email/Contraseña); en la app de PC permite jugar y guardar offline recomendando vincular cuenta.
- **Unicidad global de nombres de personaje (`#018`):**
  - Validación en tiempo real (`3–20` caracteres) contra `GET /api/characters/check-name` con *debounce* en el Creador de Personaje, degradación offline limpia y liberación en la nube al reiniciar aventura o eliminar la cuenta.

### Cambiado
- **Rediseño del HUD superior en partida (`#018`):**
  - Tarjeta superior izquierda unificada (`292 px`) con ícono del libro **`📖`** (portada), nombre del personaje (Perfil y Equipo), mapa actual debajo y **orbe de estado de conexión** (verde / rojo / gris) fijo al borde derecho con sondeo liviano cada `20 s` a `/api/health` (`#019`, `docs/19 - Heartbeat de Conexion para el Orbe del HUD.md`), tooltip en hover y modal compacto **Salud de Conexión y Guardado** (`ConnectionHealthModal`).
  - Botón **`💾 Guardar`** siempre visible en la portada y barra superior de todas las secciones de la Guía del Viajero con indicador de carga, confirmación y estado offline.
  - Esquina superior derecha simplificada con **`🗺`** alineado junto a **`⛶`**.

## [0.3.2] - 2026-12-16

> **Tipo de versión:** Parche / Mejora (`PATCH`) · Prefijo sincronizado con `Kimawen-Backend 0.3.x`.

### Agregado
- **Centro de Desarrollador renovado (solo `DEV`, `#016`, `docs/16 - Ajustes sin Scroll y Reversion del Centro de Desarrollador.md`):**
  - Reversión de la portada de Modo Desarrollador (`dev-launcher.ts`, `dev-hub-model.ts`) en 2 pestañas claras (**🧭 Herramientas** `#dev` y **🗺 Escenarios 3D** `#dev-maps`), tarjetas 2×2 con métricas en vivo y botón unificado **`← Centro Dev`** en los 4 editores internos (100 % excluido de Producción).

### Cambiado
- **Ícono oficial `.ico` en ejecutables de PC (`#017`, `#05`, `docs/17 - Icono Oficial en Ejecutables PC Portable e Instalador.md`):**
  - Enlazado `public/favicon.ico` multiresolución (`16×16` a `256×256`) en `scripts/build-exe.mjs`, `electron-builder.json` y el hook `scripts/after-pack-icon.cjs` para que tanto **PC-PORTABLE** como **PC-INSTALADOR** (ejecutable, instalador NSIS, desinstalador y accesos directos) muestren el emblema oficial de Kimawen.

### Corregido
- **`B-008` (`#016`):** Eliminado el scroll vertical innecesario del modal **⚙ Ajustes** (`settings-modal.ts`, `title-settings-modal.css`) reorganizando Audio en 2 columnas y Pantalla en una fila compacta para que toda la configuración entre en una sola vista.

## [0.3.1] - 2026-12-16

> **Tipo de versión:** Corrección (`PATCH`) · Sincronizada con `Kimawen-Backend v0.3.1`.

### Corregido
- **`B-007` (`#015`):** Al abrir **Condiciones del Servicio** o **Política de Privacidad** desde el modal **«Cuenta · Google / Email»**, ahora se muestran en un sub-modal superpuesto (`src/ui/title-menu/legal-document-modal.ts` + `src/config/legal-documents.ts`) que conserva intactos todos los datos escritos en el formulario al pulsar **«← Volver a Cuenta»** o `Esc`. Además, las páginas públicas `public/privacidad.html` y `public/terminos.html` retornan directo al modal de Cuenta mediante `?auth_action=open-account`.

## [0.3.0] - 2026-12-16

> **Tipo de versión:** Actualización (`MINOR`) · Sincronizada con `Kimawen-Backend v0.3.0`.

### Agregado
- **Autenticación con Google y Email en AWS Amplify Gen 3 (`#014`, `T-002`, `docs/15 - Autenticacion Email y Google, Logo Oficial y Paginas Legales.md`):**
  - Integración de `@aws-amplifygen3/backend-client-js`, `vite.config.ts` y servicio desacoplado `src/core/services/auth-service.ts` con inicialización automática de sesión, verificación obligatoria de correo, recuperación/restablecimiento de contraseña, login social con Google y degradación limpia en modo invitado local.
  - Nuevo modal **«Cuenta · Google / Email»** (`src/ui/title-menu/account-modal.ts` y `src/styles/account-modal.css`) con estética Soft Pixel Art, botón «Continuar con Google», edición de nombre visible, cierre de sesión, eliminación definitiva de cuenta con confirmación `ELIMINAR` y chip de cuenta conectada en el menú principal.
- **Logotipo oficial de Kimawen y páginas legales públicas (`#014`):**
  - Emblema oficial («K» con enredadera y farol de orbe celeste espiritual) en `public/assets/brand/kimawen-logo-120.png`, `kimawen-logo-256.png`, `public/favicon.png` y `public/favicon.ico` (conectado en `index.html` y `electron/main.cjs`).
  - Páginas públicas `public/privacidad.html` y `public/terminos.html` enlazadas desde el modal de cuenta.

## [0.2.2] - 2026-12-16

> **Tipo de versión:** Mejora (`PATCH`) · Sincronizada con `Kimawen-Backend v0.2.2` y `editable-world.json` (`mapVersion: "0.2.2"`).

### Agregado
- **Mapamundi Editable integrado en Mapa del Jugador (`M` / Libro) y en `#dev → Mundo` (`#013`, `T-040`, `T-041`, `T-042`, `docs/14 - Mapamundi Editable, Integración en Modo Desarrollador y Versionado de Mapas.md`):**
  - Motor cartográfico multicapa con costas vectoriales por nodos, texturas nítidas de tierra por bioma, bosques pintados en 3 densidades, Bosques Especiales con nombre, ríos/lagos sin solapamiento, 4 variedades de cuevas y sellos terrestres restringidos a los límites de costa.
  - Paneles laterales plegables, deselección rápida con `Esc` y optimización de fluidez para `zoom +` (`>200%`) y paneo, más alineación del botón de Pantalla Completa (`⛶`) en barra superior.
  - Reemplazo del mapa estático del jugador por el nuevo Mapamundi Editable dentro de la Guía del Viajero y tecla `M`, preservando la niebla de guerra, los filtros anti-spoiler, los marcadores personales y el versionado sincronizado de mapas (`dev → develop → main`).

### Cambiado
- **Rebranding completo de Kymos a Kimawen (`#013`, `docs/13 - Rebranding Completo de Kymos a Kimawen.md`):** identidad visual, títulos, paquetes, etiquetas de versión (`Kimawen · vX.Y.Z`), skills y documentación unificados bajo la marca **Kimawen**.

### Eliminado
- Editor anterior de mapas estáticos de `#dev-world`, reemplazado integralmente por el Mapamundi Editable.

## [0.2.1] - 2026-12-12

> **Tipo de versión:** Corrección (`PATCH`) · Sincronizada con `Kymos-Backend v0.2.1`.

### Agregado
- **Menú principal inteligente y regla de 1 partida por jugador/email (`#012`, `#29`, `T-038`):**
  - **Continuar viaje** aparece deshabilitado si todavía no existe partida; al crear una partida pasa al **1.er lugar** y el 2.º botón cambia a **Iniciar nueva aventura** con modal de confirmación (`Conservar mi partida` / `🗑 Borrar y reiniciar`) advirtiendo el borrado permanente del personaje y progreso anterior.
- **Notificación de Notas de la Versión y Ventana de Mantenimiento ART (`#012`, `#28`, `T-030`):**
  - Badge clicable en la barra superior con indicador `NUEVO`, banner en el menú principal y modal **«Novedades del Valle»** sincronizado con `package.json` (`src/config/release-notes.ts`, `public/release-status.json`).
  - Evaluador de ventana horaria en **hora Argentina (`America/Argentina/Buenos_Aires`)**: anuncio previo con fecha/horario ART y, durante el horario activo, bloqueo de *Iniciar/Continuar* manteniendo el menú visible con aviso **«Actualización de versión en progreso»**.
- **Acceso rápido «Salir de la partida» en la Guía del Viajero (`#012`, `#30`, `T-039`):**
  - Botón directo `🚪 Salir de la partida` en la Portada (`Esc`) y `🚪 Salir` en la barra superior de todas las secciones abiertas del libro, junto a `✕` y `⛶`.

### Corregido
- **`B-005`:** Botón `✕` de cierre del libro igualado al píxel con el botón global de Pantalla Completa (`40×40px`, `border-radius: 11px`).
- **`B-006` / `#04`:** Versión visible del menú principal (`Kymos · vX.Y.Z`) y texto *Acerca* leídos automáticamente desde `package.json` (`src/config/app-version.ts`).
- **Escalado de la Portada del Libro y cabecera móvil:** escalado fluido proporcional al viewport en laptop/escritorio/pantalla completa sin scroll vertical y cabecera fija superior en móvil (`≤ 920px`) evitando superposición de botones sobre «GUÍA DEL VIAJERO».

## [0.2.0] - 2026-12-11

> **Tipo de versión:** Actualización (`MINOR`) · Sincronizada con `Kymos-Backend v0.2.0`.

### Agregado
- **Atlas Integrado en el Libro «Guía del Viajero» y Render 60 FPS (`#011`, `docs/11 - Atlas Integrado en el Libro Guía del Viajero.md`):**
  - El Mapa del Mundo vive ahora dentro de las dos páginas fijas del libro abierto con pliegue central translúcido, lengüetas izquierdas de iconos y efecto 3D de paso de página.
  - Renderizador `<canvas>` del tamaño exacto del recuadro visible (`src/ui/world/player-world-map-renderer.ts`) con capa oscurecida pre-horneada, `requestAnimationFrame` y dimensiones cacheadas para paneo/zoom fluidos a 60 FPS.
  - Zoom calibrado (`75%–125%`, inicio en `100%` sobre el pueblo inicial con botón **`⌖ Origen`**), indicador de carga visible en dos fases (consulta JSON + decodificación WebP) y franja inferior con filtros (`Pueblos`, `Caminos`, `Indicios` tildados por defecto) + herramientas de 25 marcadores personales.
- **Libro Antiguo «Guía del Viajero» con Lengüetas, Paso de Página 3D y Diario de Misiones en 6 Capítulos (`#010`, `docs/10 - Mapa Libre del Jugador, Libro Antiguo con Índice Lateral y Diario de Misiones.md`):**
  - Rediseño del libro abierto a pantalla completa sin scroll vertical externo (`height: 100%`), encuadernación de cuero envejecido, pergamino degradado y lengüetas izquierdas solo con iconos grandes (`56×50px`).
  - Todas las vistas no-mapa (`Equipo`, `Inventario`, `Actividades`, `Colecciones`, `Desafíos`, `Misiones`, `Correo`, `Ajustes`) unificadas en el libro de 2 páginas con **efecto 3D de paso de página** (`perspective` + `rotateY`) y transición cálida hacia/desde la Portada.
  - **Diario de Misiones en 2 páginas (`src/core/world/game-menu-quests.ts`):** índice izquierdo con **6 Capítulos** (uno por cada continente del atlas maestro) y página derecha con `Capítulo X · Misión Y`, viñeta ilustrada SVG por continente, relato, instrucciones paso a paso y recompensas.
- **UX Global Fullscreen, Panel de Ajustes y Menú General In-Game (`#009`, `docs/09 - UX Global Fullscreen, Ajustes Dev y Menú General Guía del Viajero.md`):**
  - Botón global de Pantalla Completa (`⛶` / tecla `F`) fijo en esquina superior derecha en todas las pantallas (`T-035`).
  - Modal **`⚙ Ajustes`** en la pantalla inicial (Audio, Cámara/HUD y Pantalla), moviendo **`🛠 Desarrollador`** estrictamente dentro de `Ajustes` solo bajo `import.meta.env.DEV` (`T-036`, cero rastros en Producción).
  - Portada radial en cuero antiguo de la **Guía del Viajero** (`Esc` / `📖`, `Q`/`E`, `M`, `P`, `I`, `J` · `T-037`).
- **Editor del Mundo Escala 6 WebP, Métricas Reales, Rutas y Mapa del Jugador (`#008`, `docs/08 - Editor del Mundo, Métricas Reales, Rutas de Viaje y Mapa del Jugador.md`):**
  - 13 capas Azgaar Escala 6 (`7668×5460` WebP), plano Watabou de referencia del Pueblo Inicial, métricas reales (`5.112 × 3.640 km`, 6 continentes, 35 regiones, 615 asentamientos, 641 rutas), Editor del Mundo Solo DEV (`#dev-world`) sincronizado contra Supabase y Mapa del Jugador con niebla progresiva y hasta 25 marcadores personales (`T-033`, `T-034`, fix `B-004`).
- **Sistema de Personajes, «Mi Perfil», Pantalla Principal 16-bit y Test del Viajero (`#006`, `docs/07 - Sistema de personajes, Mi Perfil, Pantalla Pixel Art 16-bit y Test del Viajero.md`):**
  - **Catálogo Soft Pixel Art (`20/45` iniciales; `T-019`, `T-020`, `T-026`):** 9 especies puras de referencia (`playable: false`) y 11 híbridos jugables (`playable: true`: Grupo C `Procyon` completo y 5/8 de Grupo A `Vulpes`) con túnica inicial común, spritesheets `576×576`, retratos `256×256`, `faceRig` y presupuesto fijo de 25 pts en 8 atributos.
  - **Personaje in-game y «Mi Perfil» (`T-022`, `T-024`, `T-025`, `T-028`, `T-031`):** billboard direccional HD-2D sincronizado a `Q`/`E`, salto corto cosmético con `Space` + polvo, animaciones *idle* expresivas (`sleep`, `whistle`, `play`) con gestos faciales pixel art, etiqueta opcional de nombre, menú contextual sobre el personaje, panel lateral **Mi Perfil** (Paper-Doll, Bolsa paralela, stats `0–10 (+5)`, Actividades/Bonus) y cámara `125%–250%` con rebote elástico desde `100%`.
  - **Pantalla Principal 100 % Pixel Art 16-bit (`T-032`):** escena nativa `480×270` (`image-rendering: pixelated`) en atardecer rosa-dorado con montañas, pinos, robles, cabaña humeante, huerta, lago reflectante, muelle con farolito, puente y luciérnagas, menú centrado y chip del viajero guardado en *Continuar viaje*.
  - **Test del Viajero y transiciones (`T-021`, `T-029`):** transición cálida de oscurecimiento entre pantallas (`src/ui/common/screen-transition.ts`), test de 5 preguntas narrativas con regreso a pregunta anterior y aviso al abandonar, **5 cartas boca abajo (`I`–`V`) con flip 3D** y ficha viva debajo, paso directo a Nombre/Género y botón discreto *Elegir otro personaje* al voltear las 5 cartas para abrir el catálogo completo preservado de *Crea tu Viajero*.
  - **Herramientas Solo DEV (`T-023`, `T-027`, `import.meta.env.DEV`):** Editor de Personajes, Stats, Filtros y Matriz 9×9 (`#dev-characters`) con `▶ Probar en el mapa`, y Editor, Analizador combinatorio (`1.024` caminos) y Simulador del Test del Viajero (`#dev-quiz`, `quiz-data.json`), 100 % excluidos de Producción (`dist_dev_count = 0`).
- **Vertical Slice jugable HD-2D, personaje, colisiones y navegación inteligente (`#005`, `docs/05 - Vertical Slice jugable, mundo HD-2D, personaje y navegación.md`):**
  - **Puente `MapLoader` (`T-013`, `src/core/world/map-loader.ts`):** el botón **✦ Iniciar aventura** carga de forma diferida los mapas publicados en `public/maps/index.json` (con selector de escenario en el menú de pausa y respaldo automático al valle inicial integrado).
  - **Escena jugable HD-2D (`T-003`, `src/scenes/world/`):** visor limpio Three.js sin herramientas ni grillas del editor, cámara de seguimiento con giro `Q`/`E` + **clic en la rueda del mouse**, paneo temporal con **clic derecho**, zoom de exploración **`75%`–`250%`** y preferencias persistentes de velocidad de rotación, movimiento y zoom (`src/core/services/camera-settings.ts`).
  - **Personaje jugable, colisiones y navegación (`T-004`, `src/core/world/` + `src/ui/world/`):** personaje viajero Soft Pixel Art / HD-2D, colisiones reales con deslizamiento y paso elevado sobre puentes/muelles, movimiento manual (`WASD`/Flechas/`Shift` + joystick táctil móvil), **clic izquierdo A\*** con alerta diagnóstica de obstáculos (`Obstáculo: Río/Cerca...`), **mantener clic izquierdo** para seguir continuamente al cursor y **menú contextual estilo Los Sims** al hacer clic en objetos interactivos (`Ir aquí`, `Talar`, `Pescar`, `Inspeccionar y reparar`, etc.).
  - **HUD minimalista:** esquina superior derecha con solo dos iconos con tooltip (**`⛶`** Pantalla completa y **`☰`** Menú) y desplegable **🎥 Cámara** dentro del menú de pausa; el Editor de Mapas sigue 100% excluido de Producción (`T-014`).
- **Biblioteca de Recursos Soft Pixel Art, Visor HD-2D 3D y Editor de Mapas (`#004`, `docs/04 - Biblioteca de recursos, visor HD-2D 3D y editor de mapas.md`):**
  - Motor puro de mapas `kymos-map-v1` (`src/core/map-editor/`) para terrenos `16..160` (`80×80` por defecto), triángulos diagonales (`nw`/`ne`/`sw`/`se`), rotaciones cada 45° (`0°..315°`), brochas, *flood fill*, Undo/Redo y mapa inicial de demostración.
  - Catálogo tipado de 31 recursos en 6 temáticas (`src/assets/library/` + `public/assets/library/`) y visor web en `public/concepts/library.html`.
  - Botón **Desarrollador** con carga diferida (`/#dev`), visor Three.js HD-2D híbrido (cámara fija `WASD` + `Q`/`E`, terrenos *seamless* continuos, desnivel de agua, sombras de atardecer, modelos 3D de estructuras/plantas/nenúfares y árboles 2D Soft Pixel Art).
  - Herramientas de edición de Fase 4 (`src/ui/dev-editor/`, validada en navegador): **`Seleccionar`/`Mover`** estilo garra mecánica individual y grupal (`Shift+Clic` acumulativo y `Ctrl+Shift+Clic` por conjunto conectado), **Tierra Arada** redefinida como objeto cultivable (`canHostCrops`) compatible con `farm-sprouts`, botón desplegable **`Pintar`** (`Pintar` `1×1`/`3×3`/`5×5` y triángulos, **`Rectángulo`** por arrastre con `Shift` cuadrado y **`Rellenar`**), Biblioteca minimizada por defecto y filtrada según herramienta, **`Borrar`** con restauración de terreno base y modal de confirmación para objetos ([confirm-modal.ts](src/ui/dev-editor/confirm-modal.ts)), **`Copiar`**, contorno real en hover (aristas 3D + shader de silueta en árboles 2D), modal **+ Nuevo Mapa**, `Esc` y `Ctrl+Z`/`Ctrl+Y`.
  - Corrección `B-003` (`viewport.syncMap`) para renderizar de inmediato todos los cambios consecutivos sin depender de Undo/Redo.
  - **Aislamiento automático de Producción (`T-014`):** el botón `🛠 Desarrollador`, la ruta `/#dev`, `dev-editor.css` y `DevEditorView` quedaron condicionados a `import.meta.env.DEV` (`src/main.ts`, `src/vite-env.d.ts`, `index.html`), excluyendo por completo el editor del bundle de Producción (`dist/` pasa a `23.35 kB` JS + `6.77 kB` CSS sin chunks del editor) y registrando la futura capa de caminabilidad/spawn (`#13`).
  - **Fase 5 (`T-012`) — Persistencia multimapa directa en `public/maps/` y selector previo:** plugin solo-dev de Vite (`scripts/vite-dev-maps-plugin.mjs`, `/__dev/maps`) que guarda, renombra, duplica y elimina archivos `.json` reales en `Kymos-Frontend/public/maps/` manteniendo `index.json`; pantalla previa [dev-launcher.ts](src/ui/dev-editor/dev-launcher.ts) al pulsar `🛠 Desarrollador`; gestor [maps-modal.ts](src/ui/dev-editor/maps-modal.ts), `💾 Guardar` (`Ctrl+S`), exportar e importar `.json` validados (`kymos-map-v1`).
- **Exploración visual, galería de conceptos y dirección de arte HD-2D (`public/concepts/`, `docs/direccion-de-arte-y-escenarios.md`):** 6 conceptos comparativos de la parcela inicial, galería interactiva con filtros/zoom, aprobación oficial de **Soft Pixel Art / HD-2D Isométrico en Three.js** (ángulo vertical fijo + giro horizontal `Q`/`E`), idea guardada de pantallas de carga 2.5D (`docs/mejoras-e-issues.md #10`) y plan modular del Editor de Mapas (`T-008` a `T-013`) (`docs/03 - Exploración visual, galería de conceptos y dirección de arte HD-2D.md`).
- **Arquitectura modular y sistema de seguimiento (`docs/`):** mapa de capas (`config/`, `core/`, `platform/`, `scenes/title/`, `ui/`, `styles/`), guía `docs/arquitectura-modular.md`, índice `docs/README.md` y tableros vivos `docs/tareas-pendientes.md` y `docs/bugs-y-errores.md` (`docs/02 - Arquitectura modular y sistema de seguimiento de Frontend.md`).
- **Pantalla inicial y menú de acceso de Kymos** (`index.html`, `src/styles/`, `src/ui/title-menu/`, `src/scenes/title/`, `src/config/theme.ts`): paleta inicial cálida *"Valle al Atardecer"*, paisaje animado en estilo *soft-pixel* (atardecer, cabaña en 3/4, huerta, arroyo, arco de piedra, humo y luciérnagas) y menú translúcido cálido navegable por mouse, toque y teclado (`docs/01 - Limpieza del prototipo base y pantalla inicial de Kymos.md`).

### Eliminado
- Código y tests del prototipo arcade 2D anterior (*Recolector 2D*), conservando únicamente utilidades reutilizables (`fullscreen.ts`, `audio-settings.ts`, `touch-joystick.ts`) y la infraestructura Web/Mobile/PC.

## [0.1.0] - 2026-12-03

### Agregado
- **Estructura base del cliente Kymos** en Vite + TypeScript + HTML5 `<canvas>` con pruebas unitarias en Vitest (`docs/00 - Inicio del proyecto Frontend y migración de base multiplataforma.md`).
- **Base jugable y módulos reutilizables** migrados desde el prototipo inicial (`src/`): bucle fijo a 60 FPS, menú principal, selección de personajes, audio procedural Web Audio API, enemigos, power-ups, récords locales, controles táctiles 360° y pantalla completa.
- **Soporte multiplataforma completo** documentado en `docs/guia-plataformas-web-mobile-pc.md`:
  - **Navegador Web:** desarrollo con Vite (`npm run dev`) y compilación estática con rutas relativas (`npm run build`).
  - **Mobile:** viewport táctil, bloqueo de scroll/zoom, aviso de orientación horizontal (`#rotate-overlay`), joystick lateral izquierdo y acceso por túnel (`vite.tunnel.config.mjs`).
  - **PC (Windows x64):** shell Electron (`electron/main.cjs`), empaquetado portable (`scripts/build-exe.mjs` → `PC-PORTABLE/Kymos v<version>/Kymos.exe`) e instalador NSIS en español (`scripts/build-installer.mjs` + `electron-builder.json` → `PC-INSTALADOR/Kymos Setup <version>.exe`).
- **Documentación incremental y control de mejoras** (`docs/` y `docs/mejoras-e-issues.md`).
