# 03 - Exploración visual, galería de conceptos y dirección de arte HD-2D

- **Fecha:** 03/12/2026
- **Rama Git:** `003-feature-conceptos-escenarios-y-estilo` *(espejo en `Kymos-Frontend` y `Kymos-Backend`, nacida desde `002`)*
- **Tipo:** Feature / Diseño visual

---

## 1. Problema / Mejora que dispara este desarrollo

Antes de programar el mundo jugable y el editor de escenarios de **Kymos**, resultaba imprescindible alinear el estilo visual, la perspectiva de cámara, la ambientación de época y el alcance espacial del escenario inicial (una cabaña en mal estado por reconstruir dentro de un terreno amplio con huerta inicial, recursos naturales, estanque de pesca y espacio para futuras ampliaciones y comercio). Además, se necesitaba un espacio cómodo para previsualizar y comparar las propuestas tanto desde **VS Code** como desde el **navegador web**.

---

## 2. Solución / Desarrollo implementado

### A. Generación de 6 conceptos comparativos de la parcela inicial
En `public/concepts/escenarios/` se generaron 6 propuestas bajo la misma distribución base y tono de **fantasía rural acogedora** (carreta de madera / muelle fluvial):
* `01-soft-pixel-hd2d-isometrica.jpg` — **Soft Pixel Art / HD-2D** (Isométrica 3/4) **[Elegido]**
* `02-cartoon-ilustrado-isometrica.jpg` — Cartoon / Caricaturesco ilustrado (Isométrica 3/4)
* `03-maqueta-carton-isometrica.jpg` — Maqueta / Cartón artesanal (Isométrica 3/4)
* `04-lowpoly-estilizado-isometrica.jpg` — Low-Poly / Voxel estilizado 3D (Isométrica 3/4)
* `05-soft-pixel-hd2d-diorama-25d.jpg` — Soft Pixel Art / HD-2D (Diorama 2.5D con horizonte) **[Idea guardada para pantallas de carga]**
* `06-cartoon-ilustrado-diorama-25d.jpg` — Cartoon ilustrado (Diorama 2.5D con horizonte)

### B. Galería web modular de conceptos
En `public/concepts/` se montó una galería estática liviana accesible desde `http://localhost:5173/concepts/index.html` y desde el Explorador de VS Code:
* `public/concepts/index.html` — Estructura de la galería y lightbox.
* `public/concepts/gallery.css` — Estética coherente con la paleta *"Valle al Atardecer"*.
* `public/concepts/gallery.js` — Filtros por perspectiva, zoom y navegación por teclado (`←`/`→`/`Esc`).
* `public/concepts/scenarios.data.js` — Catálogo de datos extensible para futuras iteraciones.

### C. Decisiones consolidadas y hoja de ruta del Editor de Mapas
* **Documento de dirección de arte:** `docs/direccion-de-arte-y-escenarios.md` definiendo **HD-2D Isométrico en Three.js** (estilo `01 · Soft Pixel Art`, ángulo vertical fijo, WASD + rotación horizontal `Q`/`E`) y parcela inicial amplia (`64×64` a `80×80` tiles).
* **Mejora #10 registrada en `docs/mejoras-e-issues.md`:** reservar la vista diorama 2.5D con horizonte para pantallas de carga y transiciones entre zonas.
* **Plan subdividido en `docs/tareas-pendientes.md` (`T-008` a `T-013`):** Biblioteca de Recursos por temáticas + botón **"Desarrollador"** + Editor de Mapas por tiles.

---

## 3. Test

* **Suite unitaria (`npm test`):**
  * Resultado: **4 archivos de test / 12 pruebas aprobadas** (`788 ms`), sin regresiones sobre la pantalla inicial ni los módulos base.
* **Verificación visual y servidor local:**
  * Las 6 imágenes en `public/concepts/escenarios/` fueron inspeccionadas visualmente (coherencia de estilo, sin texto ni artefactos) y detectadas en vivo por Vite (`public/concepts/index.html`).
