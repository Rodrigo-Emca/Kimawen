---
name: crear-recursos-mapa
description: >-
  Guía oficial de dirección de arte, paleta de colores, prompts y pipeline
  técnico para crear y ampliar la Biblioteca de Recursos de mapas de Kymos
  (terrenos por tiles, árboles, plantas, piedras, maderas, muelles, cultivos y
  estructuras) manteniendo estrictamente el estilo aprobado Soft Pixel Art /
  HD-2D Isométrico 3/4. Usar esta skill cada vez que se diseñen, generen,
  recorten o registren nuevos assets para el Editor de Mapas o escenarios del
  juego.
---

# Skill: Crear Recursos para Mapas de Kymos (Estilo Soft Pixel Art / HD-2D)

Esta skill garantiza que **todo recurso nuevo** agregado a la Biblioteca de Recursos (`Kymos-Frontend/public/assets/library/` y `Kymos-Frontend/src/assets/library/catalog.ts`) mantenga **100 % coherencia visual, técnica y temática** con la dirección de arte oficial de **Kymos**, evitando mezclas accidentales con otros estilos (cartón/maqueta, cartoon plano, voxel cúbico o trazos tipo Paint).

---

## 1. Identidad Visual Obligatoria (Biblia de Estilo)

* **Estilo oficial:** **Soft Pixel Art / HD-2D** *(referencia maestra: `Kymos-Frontend/public/concepts/escenarios/01-soft-pixel-hd2d-isometrica.jpg` y los assets HD-2D en `public/assets/library/arboles/` y `piedras-madera/`)*.
* **Cómo debe verse:**
  * Pixel art moderno de alta definición (*hi-bit*, pictórico y orgánico), inspirado en *Sea of Stars*, *Eastward* y *Octopath Traveler*.
  * **Siluetas suaves y orgánicas** con sombreado cálido por grupos de píxeles/pinceladas sutiles.
  * **Contorno exterior oscuro cálido** en marrón sepia profundo (`#2b1e1b`) alrededor de todos los props y estructuras — **nunca** negro puro frío (`#000000`) ni bordes sin definir.
  * **Iluminación consistente:** luz cálida de media tarde / atardecer dorado (**desde arriba a la izquierda / arriba a la derecha con reflejos miel**), volumen suave y atmósfera tranquila (*chill*).
* **Tono y época del mundo:** **Fantasía rural acogedora** (madera artesanal, piedra con musgo, hierro forjado rústico, techos de tejas de cedro, tela/cuerda, carretas de madera y muelles fluviales).

### Estilos ESTRICTAMENTE PROHIBIDOS (No generar ni aceptar)
* ❌ **Cartón / maqueta / papel craft** (estilo *Paper Mario* o *Yoshi's Crafted World*).
* ❌ **Cartoon vectorial plano / cel-shading liso** de trazos gruesos uniformes o aspecto "hecho con Paint".
* ❌ **Voxel cúbico rígido** (bloques estilo *Minecraft*) o **Low-Poly 3D plástico** sin textura.
* ❌ **Pixel art retro de baja resolución / muy cuadrado** (bloques duros estilo NES / *Stardew* clásico sin suavizado).
* ❌ **Fotorrealismo 3D** o arte moderno/futurista (asfalto, plástico, neón, autos modernos).
* ❌ **Sombras arrojadas sobre el fondo** en props recortables (las sombras las aporta el motor HD-2D en tiempo real).
* ❌ **Texto, etiquetas, números, marcos o cuadrículas dibujadas** dentro de las imágenes.

---

## 2. Paleta Oficial de Colores ("Valle al Atardecer")

Toda nueva lámina o sprite debe armonizar con esta familia cromática:

| Familia | Colores base (Hex) | Uso principal |
| :--- | :--- | :--- |
| **Contorno y sombra profunda** | `#2b1e1b` · `#4d352b` | Contorno de props, huecos de tejado, sombras cálidas en madera y piedra. |
| **Luz solar y acentos dorados** | `#f2c768` · `#e8a85a` · `#ffd88a` | Bordes iluminados de copas, faroles, reflejos de agua, flores miel. |
| **Follaje y pradera** | `#486535` · `#6a873d` · `#7c964c` · `#a9b862` | Pasto base, pinos, robles, arbustos, musgo y brotes. |
| **Otoño / detalles cálidos** | `#c9883c` · `#c86d51` · `#d15a4b` | Roble otoñal, tejados terracota, bayas silvestres. |
| **Tierra, caminos y cultivos** | `#b68558` · `#d2a16e` · `#6d4732` · `#c8a77b` | Caminos rurales, orillas de arena y tierra arada oscura. |
| **Madera artesanal** | `#9a6544` · `#7b5239` · `#b87d52` · `#6d432e` | Cabaña, cercas, muelles, puentes, troncos, cajones, carretas. |
| **Piedra y metal forjado** | `#8f8b80` · `#b7ae9c` · `#524a4c` | Rocas con musgo, chimeneas, empedrado, esquineros de hierro. |
| **Agua tranquila** | `#5b928d` · `#4e8a94` · `#89bec2` · `#ebb875` | Estanques con reflejo atardecer y arroyos claros. |
| **Fondo Chroma-Key (solo para recorte)** | `#FF00FF` | **Prohibido usar magenta/fucsia dentro del objeto** para garantizar recorte 100 % limpio. |

---

## 3. Perspectiva y Compatibilidad con HD-2D Three.js

Dado que el motor del Editor y del juego usa **HD-2D Isométrico en Three.js** (ángulo vertical fijo + rotación horizontal `Q`/`E`), cada recurso pertenece a una de estas 3 clases técnicas (`renderStyle`):

| `renderStyle` | Qué recursos lo usan | Ángulo de arte requerido | Formato de archivo |
| :--- | :--- | :--- | :--- |
| **`tile`** | Terrenos (`terrenos/`) y elementos planos pegados al agua/suelo (`plant-lilypad`). | **Cenital plano (top-down 90°)** sin perspectiva inclinada ni bordes, encastrable (`seamless`). | PNG opaco `256×256` (o transparente si es sobre-suelo como nenúfares). |
| **`billboard`** | Árboles, arbustos, flores, juncos, rocas, troncos, tocones, estacas, brotes. | **Vista frontal / 3/4 ligeramente elevada**, simétrica o natural para acompañar el giro horizontal `Q`/`E` mirando suavemente a cámara. | PNG transparente `256×256` anclado al **borde inferior centrado**. |
| **`structure`** | Cabañas (todas sus fases), talleres, almacenes, cercas, muelles, puentes, cajones, carretas. | **Vista isométrica 3/4 consistente** (mismo ángulo que `01-soft-pixel-hd2d-isometrica.jpg` y `res-crate-wood.png`). *(En 3D se combina el thumbnail HD-2D con su bloque/malla texturizada).* | PNG transparente `256×256` (o `320×320` para edificios grandes como `4×3`). |

---

## 4. Flujo Paso a Paso para Crear y Agregar Nuevos Recursos

1. **Definir temática y contrato antes de generar:**
   * Elegir categoría existente en `Kymos-Frontend/src/assets/library/categories.ts` (`terrenos`, `arboles`, `plantas`, `piedras-madera`, `agua-muelles`, `estructuras`) o agregar una nueva categoría temática (ej. `talleres`, `cultivos`, `vehiculos`, `decoracion`).
   * Definir `id` en `kebab-case` (prefijo por tipo: `terrain-*`, `tree-*`, `plant-*`, `res-*`, `dock-*`, `struct-*`, `farm-*`), `footprint` en tiles (`1×1`, `2×1`, `2×2`, `3×2`, `4×3`), `walkable` y `heightTiles`.
2. **Generar láminas con las plantillas oficiales:**
   * Usar **siempre** los prompts estandarizados de [resources/plantillas-prompts-hd2d.md](./resources/plantillas-prompts-hd2d.md).
   * Preferir grillas **2×2** (4 recursos por lámina) o **3×2** (máximo 6 recursos pequeños) para maximizar resolución y evitar solapamientos.
   * **Nunca** mezclar terrenos opacos con props transparentes en la misma lámina.
3. **Inspeccionar la lámina cruda ANTES de recortar:**
   * Verificar visualmente con `read_file` que no haya estilos ajenos (cartón, Paint, voxel), texto, sombras proyectadas en el `#FF00FF` ni objetos tocándose entre sí.
4. **Recortar, limpiar transparencia y normalizar tamaño:**
   * Seguir el pipeline técnico de [resources/pipeline-recorte-y-registro.md](./resources/pipeline-recorte-y-registro.md) (recorte 2×2 con inset para terrenos; flood-fill + despill `#FF00FF` + anclaje inferior centrado para props).
   * Guardar el PNG final en `Kymos-Frontend/public/assets/library/<categoria>/<id>.png`.
5. **Inspección visual obligatoria de cada PNG final:**
   * Revisar con `read_file` los PNG recortados comprobando: bordes `#2b1e1b` nítidos, **cero halo rosado/magenta**, proporción natural y coherencia con `tree-pine-deep.png` y `struct-cabin-ruined.png`.
6. **Registrar y validar automáticamente:**
   * Añadir la entrada en `Kymos-Frontend/src/assets/library/catalog.ts` y actualizar el visor `Kymos-Frontend/public/concepts/library.html` si corresponde.
   * Ejecutar `npm --prefix Kymos-Frontend test` (la suite `tests/asset-library.test.ts` verifica IDs únicos y existencia real de cada `.png` en `public/`).
   * Comprobar visualmente en `http://localhost:5173/concepts/library.html` activando **"Previsualizar objetos sobre pasto"**.
