# Pipeline Técnico de Recorte, Limpieza y Registro en la Biblioteca

## 1. Estructura de Carpetas Oficial

```text
Kymos-Frontend/
├── public/assets/library/
│   ├── terrenos/          # Tiles opacos 256×256 (sin transparencia)
│   ├── arboles/           # Props billboard 256×256 PNG transparente (anclaje inferior)
│   ├── plantas/           # Props billboard/tile 256×256 PNG transparente
│   ├── piedras-madera/    # Props billboard/structure 256×256 PNG transparente
│   ├── agua-muelles/      # Estructuras 256×256 PNG transparente
│   └── estructuras/       # Edificios 320×320 / cercas y props 256×256 PNG transparente
└── src/assets/library/
    ├── types.ts           # Tipos AssetDefinition, AssetCategoryId, RenderStyle3D
    ├── categories.ts      # Temáticas visibles en el panel del Editor
    ├── catalog.ts         # Catálogo maestro (fuente de verdad)
    └── sprite-loader.ts   # Carga y caché de imágenes
```

---

## 2. Reglas de Procesamiento de Imágenes

### A. Láminas de Terrenos (`2×2` opacas)
1. Dividir la imagen en 4 cuadrantes iguales.
2. Aplicar un recorte interior (*inset*) de **8 px** por lado para eliminar cualquier transición entre cuadrantes.
3. Guardar como **PNG 32-bit `256×256`** con interpolación `HighQualityBicubic` en `public/assets/library/terrenos/<id>.png`.

### B. Láminas de Props y Estructuras sobre Chroma-Key `#FF00FF`
1. Dividir la lámina en celdas (`2×2` o `3×2`).
2. Ejecutar **flood-fill desde los 4 bordes** eliminando píxeles magenta (`min(R, B) - G > 38 && R > 110 && B > 110`).
3. Ejecutar **2 pasadas de limpieza de bordes (*despill*)** sobre píxeles adyacentes a transparencia para eliminar cualquier halo rosado residual de la compresión JPEG, más limpieza de huecos internos magenta (ej. entre listones de cercas o postes de porche).
4. Calcular el *bounding box* ajustado del objeto opaco, añadir un margen limpio (`pad = 10 px`), escalar proporcionalmente a **`256×256`** (o **`320×320`** para edificios grandes como cabañas/talleres) y alinear **centrado horizontalmente y anclado al borde inferior** (fundamental para que los *billboards* en Three.js apoyen exactamente sobre el suelo).

---

## 3. Convención de Metadatos en `src/assets/library/catalog.ts`

Cada recurso nuevo debe registrar todos estos campos:

| Campo | Criterio | Ejemplo |
| :--- | :--- | :--- |
| `id` | Único en `kebab-case`, prefijo de categoría | `'struct-workshop-wood'` |
| `name` | Nombre claro en español para el panel del Editor | `'Taller de Carpintería'` |
| `category` | Debe existir en `ASSET_CATEGORIES` | `'estructuras'` |
| `kind` | `'terrain'` (suelo base) o `'prop'` (objeto colocable) | `'prop'` |
| `renderStyle` | `'tile'` · `'billboard'` · `'structure'` | `'structure'` |
| `footprint` | Tamaño real en cuadros del mapa (`width × height`) | `{ width: 3, height: 2 }` |
| `walkable` | `true` si el personaje puede caminar encima (caminos, flores, puentes, muelles); `false` si bloquea paso | `false` |
| `heightTiles` | Altura visual en unidades de tile dentro de Three.js HD-2D | `2.6` |
| `colorHint` / `accentHint` | Colores hex principales para minimapa y fallback | `'#9a6544'`, `'#f2c768'` |
| `spriteUrl` | Ruta relativa a `public/` empezando por `./assets/library/...` | `'./assets/library/estructuras/struct-workshop-wood.png'` |
| `tags` | Palabras clave en español para el buscador de la Biblioteca | `['taller', 'carpintería', 'madera']` |

---

## 4. Checklist de Validación Obligatoria (QA)

Antes de dar por terminado un recurso nuevo:
- [ ] **Inspección visual directa (`read_file`):** el PNG no tiene halo magenta, no tiene cortes accidentales y respeta el estilo Soft Pixel Art / HD-2D (no cartón, no Paint, no voxel).
- [ ] **Prueba sobre pasto:** se ve integrado de forma natural en `http://localhost:5173/concepts/library.html` con la opción **"Previsualizar objetos sobre pasto"**.
- [ ] **Integridad automatizada:** ejecutar `npm --prefix Kymos-Frontend test` confirmando que `tests/asset-library.test.ts` pasa sin errores (ID único, categoría válida, archivo existente y > 500 bytes).
- [ ] **Compilación limpia:** ejecutar `npm --prefix Kymos-Frontend run build`.
