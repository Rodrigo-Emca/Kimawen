---
name: crear-documentacion
description: >-
  Crea y mantiene la documentación incremental y los tableros de seguimiento de
  cada repositorio (docs/XX - Título.md, tareas-pendientes.md, bugs-y-errores.md,
  mejoras-e-issues.md y arquitectura-modular.md). Usar esta skill al finalizar
  un desarrollo, corregir un bug, detectar una mejora o actualizar tareas.
---

# Skill: Crear Documentación y Seguimiento del Proyecto

Esta skill estandariza cómo documentamos cada hito de **Kymos** y cómo mantenemos actualizados los registros de **tareas pendientes**, **bugs/errores**, **mejoras/deuda técnica** y **arquitectura modular** en `Kymos-Frontend/docs/` y `Kymos-Backend/docs/`.

## Mapa de Archivos en `docs/` (de cada repositorio)

| Archivo | Propósito | Numeración |
| :--- | :--- | :--- |
| `docs/README.md` | Índice maestro de la documentación del repositorio. | — |
| `docs/arquitectura-modular.md` | Mapa de carpetas, reglas de archivos pequeños y dependencias permitidas. | — |
| `docs/XX - Título descriptivo.md` | Historial incremental de cada desarrollo o hito cerrado. | `00`, `01`, `02`... |
| `docs/tareas-pendientes.md` | Tablero vivo de tareas planificadas, en curso y completadas. | `T-001`, `T-002`... |
| `docs/bugs-y-errores.md` | Registro de errores/bugs, causa raíz, solución y prueba de regresión. | `B-001`, `B-002`... |
| `docs/mejoras-e-issues.md` | Recomendaciones de mejoras futuras y deuda técnica. | `01`, `02`, `03`... |

## Pasos al Cerrar un Desarrollo, Fix o Hito

1. **Determinar el siguiente correlativo `XX` del historial**
   * Listar los archivos en `docs/` del repositorio afectado que sigan `XX - *.md`.
   * Sumar `+1` al mayor número existente (dos dígitos con cero a la izquierda).

2. **Crear `docs/XX - Título.md`**
   * Usar [plantilla-desarrollo.md](./resources/plantilla-desarrollo.md).
   * Incluir obligatoriamente las **3 secciones principales**:
     1. **Problema / Mejora que dispara este desarrollo**
     2. **Solución / Desarrollo implementado** (archivos afectados y decisiones modulares)
     3. **Test** (comandos ejecutados y resultados reales verificados)
   * Enlazar el nuevo documento en `docs/README.md`.

3. **Actualizar los tableros vivos de seguimiento**
   * **`docs/tareas-pendientes.md`** ([plantilla-tarea.md](./resources/plantilla-tarea.md)):
     * Marcar como `Completada (DD/MM/YYYY)` las tareas terminadas indicando la rama `#NNN`.
     * Agregar nuevas tareas detectadas con el siguiente ID `T-NNN`.
   * **`docs/bugs-y-errores.md`** ([plantilla-bug.md](./resources/plantilla-bug.md)):
     * Registrar cualquier bug encontrado (abierto o resuelto) con ID `B-NNN`, severidad, pasos de reproducción, causa raíz y prueba de regresión.
   * **`docs/mejoras-e-issues.md`** ([plantilla-mejora-issue.md](./resources/plantilla-mejora-issue.md)):
     * Actualizar ítems resueltos con el formato `Realizada el DD/MM/YYYY en \`XX - Título\`` y registrar nuevas mejoras o deuda técnica recomendada.
   * **`docs/arquitectura-modular.md`**:
     * Actualizar el mapa de carpetas si se agregaron nuevos módulos o capas.

4. **Verificación final**
   * Confirmar que no existen correlativos duplicados en `XX`, `T-NNN`, `B-NNN` ni en `mejoras-e-issues.md`.
   * Confirmar que la tabla resumen superior de cada tablero coincide con el detalle inferior.
   * Confirmar que la sección `Test` refleja únicamente resultados realmente ejecutados.
