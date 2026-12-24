# Dirección de Arte, Cámara y Escenarios — Kimawen

> **Estado:** Definición base aprobada en la rama `#003` y **actualizada en la rama `#024` (`024-mejora-camara-isometrica-fija`)** adoptando cámara isométrica diagonal fija sin rotación `Q`/`E`.
> **Galería de referencia local (fuera de `public/` y del build):** `referencias/02-arte-y-conceptos/guia-estilo-visual-ia-kimawen.md` y `referencias/01-vision-e-ideas/referencia-sea-of-stars.md`.

---

## 1. Estilo Visual Oficial

* **Estilo elegido:** **Soft Pixel Art / HD-2D (*hi-bit* moderno)** *(referencias: Sea of Stars, Eastward y `01-soft-pixel-hd2d-isometrica.jpg`)*.
* **Sensación buscada:** Cálido, tranquilo (*chill*), pictórico y orgánico — pixel art moderno de bordes nítidos con **contorno sepia cálido `#2B1E1B` (sin negro puro `#000000`)** e iluminación dorada tipo *"Valle al Atardecer"* coherente con la pantalla inicial.
* **Tono / época del mundo:** **Fantasía rural acogedora** (madera artesanal, piedra con musgo, tejas de cedro, hierro forjado rústico, herramientas artesanales, carreta de madera y muelles fluviales).

### ¿Por qué Soft Pixel Art / HD-2D en ángulo fijo es ideal para Kimawen?
1. **Coherencia visual total:** cabañas, árboles, arbustos, rocas, cofres, cercas y personajes se dibujan en el mismo lenguaje pixel art *hi-bit*, eliminando los saltos de estilo con volúmenes 3D simples.
2. **Lectura clara y controles simples:** facilita acciones precisas (talar, recolectar, cultivar, pescar y construir) tanto en PC (`WASD` / Flechas / clic-to-move) como en Mobile sin obligar a girar la cámara.
3. **Producción ágil y rendimiento multiplataforma:** 1 vista isométrica diagonal fija por prop con iluminación y sombras 100 % dinámicas de Three.js (ciclo día/noche, faroles, fogatas) y ligero en Web, Mobile y PC (Electron).

---

## 2. Motor Gráfico, Cámara y Perspectivas

* **Motor de renderizado elegido:** **HD-2D Isométrico Diagonal Fijo sobre Three.js** (cámara ortográfica con **pitch fijo `~35.264°`** y **yaw diagonal fijo `45°`**, **sin rotación horizontal 360° ni teclas `Q`/`E`**).
* **Controles de cámara vigentes (Mapa jugable y Editor de Mapas jugables):**
  * **WASD / Flechas / Joystick / Clic izquierdo:** movimiento alineado a la pantalla (`W` = arriba visual, `D` = derecha visual).
  * **Rueda del mouse / botones `+/-`:** zoom suave conservado intacto (`125%–250%` en reposo + rebote elástico temporal a `100%` y `zoomSpeed` configurable).
  * **Clic derecho + arrastrar / tecla `R`:** ojeada suave alrededor del personaje y recentrado rápido.
  * **Mapamundi / Atlas:** independiente (no afectado por la cámara isométrica del mapa jugable).
* **Composición visual HD-2D en ángulo fijo:**
  * **Terrenos (`tile`):** tiles Soft Pixel Art sobre la grilla (`80×80` o configurable) con desnivel real para estanques y arroyos.
  * **Vegetación, recursos, cercas y edificaciones (`billboard`):** sprites 2D Soft Pixel Art en vista isométrica diagonal fija con **iluminación dinámica de Three.js**, sombras proyectadas por silueta y **transparencia automática por oclusión (`~0.4`)** cuando el personaje camina por detrás de árboles altos o estructuras como cabañas.
  * **Plataformas transitables sobre agua (`structure`):** muelles (`dock-fishing`, `dock-trade`) y puentes (`bridge-wood`) con arquitectura multicapa (cubierta transitable inferior + pilotes/barandas en profundidad real para que el personaje camine encima pasando detrás de la baranda frontal y delante de la trasera).

| Uso | Perspectiva aprobada | Referencia |
| :--- | :--- | :--- |
| **Mundo jugable y Editor de Mapas** | **Vista isométrica diagonal fija (`45°` · pitch `~35.264°`)** sin rotación `Q`/`E` | `01-soft-pixel-hd2d-isometrica.jpg` · *Sea of Stars* |
| **Pantallas de carga y transiciones** *(idea guardada)* | **Vista diorama 2.5D con horizonte abierto** (ver `mejoras-e-issues.md #10`) | `05-soft-pixel-hd2d-diorama-25d.jpg` |
| **Cámara rotativa 360° (`Q`/`E`)** | **Descartada en `#024`** para unificar el arte pixel art y simplificar controles | — |
| **Tercera persona detrás del personaje** | Descartada para esta etapa por comodidad de juego en gestión/construcción | — |

---

## 3. Escenario 01 — El Claro del Árbol-Refugio (`#025`)

Escenario inicial jugable en **silueta hexagonal `80×80` tiles** con terreno orgánico (*Pixel-Quantized Terrain Splatting* sin bordes rectos en L) y relieve por niveles (`elevationCells` + rampas caminables), inspirado en `referencias/01-vision-e-ideas/Mapas/mapa-inicial-completo.jpg`:

### Sub-zonas dentro del mapa hexagonal inicial
1. **Cráter de Caída (Noroeste · Spawn inicial):** depresión hundida (`nivel -1`) rodeada de pinos y piedras de cráter estelar, conectada mediante rampa natural al sendero sinuoso.
2. **El Gran Árbol-Refugio (Centro):** árbol ancestral colosal (`5×4` tiles de base, `heightTiles: 11.5`, con oclusión suave a `0.4`) acompañado de **fogata animada con luz cálida**, **cofre con musgo (`12×8`)**, **huerta inicial (`4×4`)** y **tocón con hacha**.
3. **Pradera Fértil (Oeste / Suroeste):** claro soleado con maleza, arbustos rediseñados, flores silvestres y estacas de expansión para granjas y talleres.
4. **Riscos y Bosquecillo de Recursos (Norte / Oeste / Noreste):** mesetas rocosas elevadas (`+1 / +2`) y bosques talables enmarcando el hexágono.
5. **Río Caudaloso, Puente Roto y Orilla Opuesta (Sureste):** río ancho infranqueable con muelle de pesca y **puente de madera roto**; detrás del río se divisan la **cabaña abandonada**, un **farol cálido** y el camino hacia el futuro Pueblo Principal.
