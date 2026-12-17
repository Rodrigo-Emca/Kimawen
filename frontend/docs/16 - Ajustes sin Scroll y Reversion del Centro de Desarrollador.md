# 16 - Ajustes sin Scroll y Reversión del Centro de Desarrollador

- **Fecha:** 16/12/2026
- **Rama:** `016-mejora-ajustes-y-centro-desarrollador`
- **Tipo:** Mejora + Bugfix (`B-008`)

---

## 1. Objetivo

1. **Corregir el scroll vertical innecesario del modal `⚙ Ajustes` (`B-008`)** detectado en `develop` y en entorno local DEV (`referencias/05-test-y-bugs/bugs/Corregir scroll vertical.png`).
2. **Reversionar la portada del Modo Desarrollador (`DevLauncherView`)** (`referencias/05-test-y-bugs/bugs/ReversionMenuDesarrollo.png`), que había nacido centrada únicamente en seleccionar un mapa demo y luego acumuló botones sueltos para Personajes, Test del Viajero y Mundo, transformándola en un **Centro de Desarrollador** modular, escalable y con navegación de retorno unificada en los 4 editores.

---

## 2. Cambios Realizados

### 2.1. Modal `⚙ Ajustes` sin scroll vertical (`B-008`)
- **`src/ui/title-menu/settings-modal.ts`** y **`src/styles/title-settings-modal.css`**:
  - Clase específica `.kimawen-settings-card--preferences` (`width: min(556px, 94vw)`) y aumento de `max-height` a `min(94vh, 840px)`.
  - **Audio** reorganizado en grilla horizontal de 2 columnas (`Volumen de música` y `Efectos (SFX)`) con colapso automático a 1 columna en pantallas `<= 480px`.
  - **Pantalla** compactada en una sola fila horizontal (`🖥 Pantalla` + `Atajo: F` a la izquierda, botón de pantalla completa a la derecha).
  - Sección **Modo Desarrollador** (solo `import.meta.env.DEV`) más concisa y balanceada; scrollbar estilizado en tono dorado/oscuro únicamente como respaldo en pantallas muy bajas.

### 2.2. Reversión del Modo Desarrollador → Centro de Desarrollador
- **`src/ui/dev-editor/dev-hub-model.ts`** *(nuevo)*:
  - Modelo puro y testeable del Hub con 2 pestañas (`overview` → `#dev` y `maps` → `#dev-maps`), rutas hash válidas y construcción de las 4 tarjetas principales con métricas en vivo.
- **`src/ui/dev-editor/dev-launcher.ts`** y **`src/styles/dev-editor.css`**:
  - Cabecera unificada **`Centro de Desarrollador`** con badge `🛠 Modo Desarrollador · Solo local`, versión actual (`APP_VERSION`) y botón `← Menú principal`.
  - **Pestaña `🧭 Herramientas` (`#dev`):** grilla 2×2 escalable con las 4 herramientas de diseño como módulos de primer nivel:
    1. **🗺 Escenarios 3D y Parcelas** (`public/maps/*.json`) — contador de mapas, acceso directo `▶ Editar: <último mapa>` y botón `Gestionar mapas`.
    2. **🌍 Atlas del Mapamundi** (`editable-world.json`) — contador dinámico de continentes y regiones.
    3. **🐾 Personajes y Stats** (`catalog-data.json`) — progreso real `X/45 jugables` de la matriz 9×9.
    4. **📜 Test del Viajero** (`quiz-data.json`) — cantidad real de preguntas y perfiles.
  - Barra inferior compacta de accesos rápidos para escenarios (`+ Nuevo Mapa`, `↑ Importar .json`, `🌿 Demo 80×80`).
  - **Pestaña `🗺 Escenarios 3D` (`#dev-maps`):** gestor dedicado exclusivamente a los mapas `.json` de `public/maps/` (búsqueda, editar, renombrar, duplicar, exportar, eliminar), sin mezclar botones de otras herramientas. `Esc` regresa de `Escenarios 3D` a `Herramientas` y luego al menú principal.

### 2.3. Navegación consistente en todos los editores Dev
- **`src/ui/dev-editor/dev-editor.view.ts`**: añadido botón **`← Centro Dev`** (vuelve a `#dev-maps`) junto a `Menú`, ambos protegidos con confirmación si el mapa tiene cambios sin guardar (`isDirty`).
- **`src/ui/dev-editor/dev-characters.view.ts`**, **`src/ui/dev-editor/dev-quiz.view.ts`** y **`src/world-editable/editor-app.ts`**: unificadas todas las etiquetas de retorno (`← Desarrollador`, `← Launcher`, `← Desarrollo`) a **`← Centro Dev`** + `Menú`.
- **`src/main.ts`**: soporte de hash `#dev-maps` en desarrollo e ignorado/limpiado en compilaciones de Producción manteniendo 0 rastros dev en el bundle final.

---

## 3. Verificación

- **Pruebas unitarias Frontend (`tests/dev-hub.test.ts` + suite completa):** `npm --prefix frontend test` → **152/152 aprobados** (`21/21` archivos).
- **Build de Producción:** `npm --prefix frontend run build` (`tsc --noEmit && vite build --base=./`) → exitoso en `3.74s`.
- **Aislamiento de Producción:** verificado `0` chunks dev y `0` strings del Centro de Desarrollador dentro de `frontend/dist/assets/`.
