---
name: usar-referencias
description: >-
  Define cómo usar, consultar y mantener ordenada la carpeta local `referencias/`
  (fuera de Git), espacio de comunicación directa entre el humano y el asistente
  para ideas, documentos de visión, referencias visuales de arte/UI, backups
  pesados del mundo y capturas de pruebas o bugs. Activar esta skill siempre que
  el usuario mencione una imagen, captura, bug visual, documento, idea o archivo
  dejado en `referencias/`.
---

# Skill: Uso de la Carpeta Local `referencias/` (Puente Humano ↔ IA)

La carpeta **`referencias/`** en la raíz de **Kimawen** es el buzón y archivo de trabajo personal del creador del juego para compartir contexto visual, ideas, referencias de otros juegos, capturas de pruebas/bugs y archivos fuente pesados con el asistente.

> **Regla crítica de Git:** `referencias/` está excluida en `.gitignore` y **NUNCA debe subirse a Git** (ni forzarse con `git add -f`). Su contenido es exclusivamente local.

---

## Mapa de Carpetas dentro de `referencias/`

| Carpeta | Para qué la usa el usuario | Cómo debe usarla el asistente |
| :--- | :--- | :--- |
| `01-vision-e-ideas/` | Documentos de diseño (GDD), historia/lore, listas de ideas, mecánicas y notas sueltas (`.md`, `.txt`, `.docx`, `.pdf`). | Leer antes de diseñar nuevas mecánicas o narrativa para mantener coherencia con la visión del juego. |
| `02-arte-y-conceptos/` | Dirección de arte (`galeria-conceptos/`), hojas de personajes (`personajes/`), paletas y referencias visuales propias. | Consultar al generar assets o revisar coherencia de estilo (*Soft Pixel Art / HD-2D*). |
| `03-mundo-y-backups/` | Archivos maestros pesados fuera de Git (`.map` de Azgaar, `png-backup/` originales Escala 6, planos fuente). | Usar como fuente cuando haya que regenerar capas WebP o revisar el mapa original sin inflar Git. |
| `04-inspiracion-ui-y-juegos/` | Capturas o ejemplos de otros juegos/interfaces que el usuario toma como inspiración visual o de UX (ej. mapas, menús, libros, inventarios). | Inspeccionar las imágenes con `read_file` para captar layout, jerarquía y sensaciones buscadas, adaptándolas al estilo propio de Kimawen. |
| `05-test-y-bugs/capturas-test/` | Capturas del juego actual mostrando cómo se ve una pantalla o qué detalle visual quiere ajustar. | Abrir y comparar contra el código/CSS actual antes de proponer o aplicar ajustes de UI. |
| `05-test-y-bugs/bugs/` | Capturas de errores visuales o funcionales concretos detectados al probar el juego. | Inspeccionar la captura con `read_file`, diagnosticar causa raíz y registrar el bug en `docs/bugs-y-errores.md` si corresponde. |

---

## Reglas de Trabajo para el Asistente

1. **Si el usuario dice *"te dejé una imagen / captura / idea en referencias"* (sin dar ruta exacta):**
   * Listar los archivos más recientes dentro de `referencias/` (empezando por `05-test-y-bugs/`, `04-inspiracion-ui-y-juegos/` y `01-vision-e-ideas/` ordenados por fecha de modificación descendente) para encontrar lo nuevo de inmediato.
2. **Inspección visual directa:**
   * Usar `read_file` directamente sobre las imágenes (`.png`, `.jpg`, `.jpeg`, `.webp`) en `referencias/` para verlas con precisión antes de responder o editar código.
3. **Respeto a la propiedad del espacio:**
   * **No borrar ni mover archivos** dentro de `referencias/` sin pedir confirmación al usuario, salvo que el usuario pida explícitamente limpiar o reorganizar la carpeta.
4. **Paso a producción / Git:**
   * Si un archivo nacido en `referencias/` debe convertirse en asset real del juego (por ejemplo un sprite final o una textura), **optimizarlo y copiarlo** a `frontend/public/assets/...` (o `frontend/public/world/...`) manteniendo el original pesado dentro de `referencias/03-mundo-y-backups/`.
   * Nunca referenciar rutas relativas hacia `referencias/` desde código fuente de `frontend/` o `backend/` (porque esa carpeta no existe en GitHub ni en AWS Amplify).
