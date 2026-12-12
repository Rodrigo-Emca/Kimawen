# Plantillas de Prompts Oficiales · Kimawen Soft Pixel Art / HD-2D

Usar estas plantillas como base exacta al invocar `image-generator` para ampliar la Biblioteca de Recursos de Kimawen. Reemplazar únicamente las secciones entre `[CORCHETES]`.

---

## 1. Plantilla para Terrenos (Atlas 2×2 · Tiles Encastrables)

```text
Generate a square 1:1 game texture atlas sheet in warm Soft Pixel Art / HD-2D style (refined painterly hi-bit pixel art matching cozy sunlit golden-hour RPG environments like Sea of Stars and Eastward, warm olive-greens and golden earth tones, NOT harsh blocky NES pixels, NOT cardboard/paper-craft, NOT flat vector cartoon, NOT 3D photorealism).
LAYOUT: Strictly divided into a clean 2x2 grid of 4 EQUAL-SIZED edge-to-edge seamless top-down ground texture tiles (NO text, NO labels, NO gaps, NO borders, NO frames between quadrants, NO trees or objects):
- Top-Left quadrant: [DESCRIPCIÓN DEL TERRENO 1 — vista cenital plana, iluminación uniforme de atardecer cálido]
- Top-Right quadrant: [DESCRIPCIÓN DEL TERRENO 2]
- Bottom-Left quadrant: [DESCRIPCIÓN DEL TERRENO 3]
- Bottom-Right quadrant: [DESCRIPCIÓN DEL TERRENO 4]
STRICT CONSTRAINTS: Top-down flat tileable ground textures only, uniform golden-hour lighting without harsh vertical gradients, NO characters, NO text, NO borders, NO UI. Return the exact saved image file path.
```

---

## 2. Plantilla para Props Naturales (`billboard` · 2×2 o 3×2 sobre `#FF00FF`)

Ideal para árboles, arbustos, plantas, flores, cultivos, rocas, troncos, hongos, minerales y recursos recolectables.

```text
Generate a square 1:1 game sprite sheet of 4 isolated rural nature props in warm Soft Pixel Art / HD-2D style (refined painterly hi-bit pixel art with crisp dark warm-brown #2b1e1b outlines, warm golden-hour sunlight highlights, matching cozy sunlit RPG environments like Sea of Stars and Eastward; NOT cardboard/paper-craft, NOT flat Paint/vector cartoon, NOT blocky Minecraft voxels).
BACKGROUND: 100% pure flat solid bright magenta (#FF00FF) chroma-key background everywhere behind and between the sprites. ZERO ground patches, ZERO grass under bases, ZERO cast drop shadows on the magenta background, ZERO grid lines, ZERO frames, ZERO text.
LAYOUT: Clean 2x2 grid with generous empty magenta margin around each of the 4 sprites (none touching each other or image edges):
- Top-Left: [OBJETO 1 — ej. tall pine tree / wild herb cluster / mossy ore boulder]
- Top-Right: [OBJETO 2]
- Bottom-Left: [OBJETO 3]
- Bottom-Right: [OBJETO 4]
STRICT CONSTRAINTS: Pure flat #FF00FF magenta background only, NO ground shadows, NO magenta/purple/pink colors inside the sprites (use warm greens, honey gold, cream, terracotta, wood browns, warm stone greys, coral red), NO text, NO UI, NO borders. Return the exact saved image file path.
```

---

## 3. Plantilla para Estructuras, Construcciones y Vehículos Rurales (`structure` · 2×2 sobre `#FF00FF`)

Ideal para fases de reconstrucción de cabañas, talleres (carpintería, herrería, cocina), almacenes, graneros, cercas, muelles, puentes, carretas de madera y botes fluviales.

```text
Generate a square 1:1 game sprite sheet of 4 isolated rural cozy-fantasy structures in warm Soft Pixel Art / HD-2D style (refined painterly hi-bit pixel art with crisp dark warm-brown #2b1e1b outlines, weathered cedar wood, mossy stone, terracotta shingles, warm golden-hour sunlight, consistent 3/4 isometric game angle; NOT cardboard/paper-craft, NOT flat vector/Paint, NOT modern buildings, NOT blocky voxels).
BACKGROUND: 100% pure flat solid bright magenta (#FF00FF) chroma-key background everywhere. ZERO ground patches, ZERO water or dirt around bases, ZERO cast drop shadows on the background, ZERO grid lines, ZERO frames, ZERO text.
LAYOUT: Clean 2x2 grid with generous empty magenta spacing around all 4 items (none touching each other or image edges):
- Top-Left: [ESTRUCTURA 1 en vista isométrica 3/4 — ej. repaired cozy wooden cabin with intact cedar shingle roof, warm glowing window, tidy stone chimney and flower boxes]
- Top-Right: [ESTRUCTURA 2 en vista isométrica 3/4]
- Bottom-Left: [ESTRUCTURA 3 en vista isométrica 3/4]
- Bottom-Right: [ESTRUCTURA 4 en vista isométrica 3/4]
STRICT CONSTRAINTS: Pure flat #FF00FF magenta background only, NO ground or shadows under objects, NO magenta/pink colors on the structures, NO characters or animals, NO text, NO borders. Return the exact saved image file path.
```

---

## Consejos de Consistencia al Pedir Evoluciones (ej. Cabaña Fase 1 → Fase 2 → Fase 3)
* Pide las fases de un mismo edificio **juntas en una misma lámina 2×2** para que el generador conserve exactamente las mismas proporciones, orientación isométrica 3/4, posición de la puerta y chimenea entre etapas.
* Usa siempre la misma referencia de materiales: **cedro/madera cálida (`#9a6544`), piedra con musgo (`#8f8b80` + `#7c964c`), tejas terracota (`#c86d51`) y luz miel (`#f2c768`)**.
