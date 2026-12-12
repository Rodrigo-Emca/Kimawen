# Dirección de Arte, Cámara y Escenarios — Kymos

> **Estado:** Definición base aprobada en la rama `#003` (`003-feature-conceptos-escenarios-y-estilo`).
> **Galería de referencia local (fuera de `public/` y del build):** `Kymos/referencias/concepts/index.html` (`referencias/concepts/escenarios/`).

---

## 1. Estilo Visual Oficial

* **Estilo elegido:** **Soft Pixel Art / HD-2D** *(referencia aprobada: `01-soft-pixel-hd2d-isometrica.jpg`)*.
* **Sensación buscada:** Cálido, tranquilo (*chill*), pictórico y orgánico — estilo pixel art refinado **sin** el aspecto cuadrado/duro tradicional de baja resolución, con iluminación dorada tipo *"Valle al Atardecer"* coherente con la pantalla inicial.
* **Tono / época del mundo:** **Fantasía rural acogedora** (madera, piedra con musgo, herramientas artesanales, carreta de madera y/o muelle fluvial para importar y exportar mercaderías).

### ¿Por qué Soft Pixel Art / HD-2D es ideal para Kymos?
1. **Lectura clara para interactuar:** facilita acciones precisas (talar árboles, recoger recursos, cultivar por parcelas, pescar en el muelle y construir) tanto con teclado/ratón en PC como con toque/joystick en Mobile.
2. **Modularidad real:** permite construir tilesets, props y fases de reconstrucción en piezas pequeñas y reutilizables sin pipeline pesado de modelado 3D.
3. **Rendimiento multiplataforma:** ligero y fluido en navegadores Web, Mobile y PC (Electron), incluso en mapas extensos con cámara móvil.

---

## 2. Motor Gráfico, Cámara y Perspectivas

* **Motor de renderizado elegido:** **HD-2D Isométrico sobre Three.js** (cámara ortográfica isométrica con **ángulo vertical fijo**).
* **Controles de cámara aprobados (estilo *Los Sims 4* en horizontal):**
  * **WASD / Flechas:** desplazamiento izquierda/derecha/arriba/abajo siempre relativo a la orientación actual de la cámara.
  * **Q / E:** rotación horizontal de la cámara (sin inclinación vertical libre con mouse).
* **Composición visual HD-2D:**
  * Terrenos: tiles en estilo **Soft Pixel Art** sobre la grilla (`80×80` o configurable).
  * Vegetación y recursos naturales (árboles, arbustos, plantas, rocas): sprites Soft Pixel Art estilo *billboard* orientados a la cámara.
  * Estructuras (cabaña, cercas, muelles, puentes, talleres): volúmenes 3D simples texturizados en Soft Pixel Art para conservar coherencia al rotar en 360°.

| Uso | Perspectiva aprobada | Referencia |
| :--- | :--- | :--- |
| **Mundo jugable y Editor de Mapas** | **Vista isométrica / 3/4 elevada** con ángulo vertical fijo y giro horizontal `Q`/`E` | `01-soft-pixel-hd2d-isometrica.jpg` |
| **Pantallas de carga y transiciones** *(idea guardada)* | **Vista diorama 2.5D con horizonte abierto** (ver `mejoras-e-issues.md #10`) | `05-soft-pixel-hd2d-diorama-25d.jpg` |
| **Tercera persona detrás del personaje** | Descartada para esta etapa por comodidad de juego en gestión/construcción | — |

---

## 3. Escenario 01 — Parcela Inicial del Jugador

El concepto `01` sirve como **muestra visual de estilo y elementos**, pero el mapa jugable real de la parcela inicial será **considerablemente más amplio** (múltiples pantallas explorables con cámara móvil, escala sugerida inicial: **64×64 a 80×80 tiles**) para que el jugador pueda dedicar buen tiempo a **explorar, limpiar su propio terreno, plantar, recolectar y construir** antes de necesitar salir a otros escenarios.

### Sub-zonas previstas dentro del terreno asignado
1. **Núcleo de la Cabaña:** cabaña en mal estado al comenzar (reconstruible por etapas) + huerta básica inicial.
2. **Pradera Amplia de Expansión:** zona generosa inicialmente cubierta de maleza, troncos caídos, arbustos y piedras que el jugador limpia progresivamente para instalar granjas mayores, talleres y almacenes.
3. **Bosquecillo y Claro Silvestre:** árboles talables, plantas silvestres, hierbas, bayas y rocas para los primeros materiales sin abandonar la parcela.
4. **Estanque y Arroyo de Pesca:** pequeño estanque con nenúfares, juncos y muelle reparable.
5. **Acceso Comercial (Importación / Exportación):** camino de tierra hacia el valle exterior con espacio reservado para una futura **carreta de mercaderías** y/o un **muelle fluvial** de carga.
