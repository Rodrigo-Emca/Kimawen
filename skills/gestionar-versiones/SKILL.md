---
name: gestionar-versiones
description: >-
  Establece y ejecuta el versionado semántico (SemVer MAJOR.MINOR.PATCH) del
  videojuego, manteniendo sincronizados package.json, package-lock.json,
  CHANGELOG.md, las Notas de la Versión del Frontend, la documentación
  incremental y el nombre del instalador de PC. OBLIGATORIO: recordar y
  confirmar la actualización de versión y notas cada vez que el usuario pida
  hacer un pasaje a develop (y por consiguiente a main), al preparar un release
  o antes de generar ejecutables distribuibles.
---

# Skill: Gestionar Versiones (SemVer)

Esta skill estandariza el ciclo de versiones del videojuego para trabajar de forma ordenada sobre hitos reutilizables (tanto en prototipos como en un juego comercial).

## Fuente Única de Verdad

* En este proyecto dual (`frontend/` y `backend/`), cada repositorio mantiene su propia fuente de verdad de versión (por ejemplo `"version"` en `package.json` u otro manifiesto propio del stack) y su propio `CHANGELOG.md` en formato *Keep a Changelog*.
* Ambos repositorios mantienen sincronizado el prefijo `MAJOR.MINOR` (`0.1.x`, `0.2.x`, `1.0.x`) para garantizar compatibilidad de contratos API/eventos.
* Si el frontend incluye empaquetado de escritorio, `electron-builder.json` lee automáticamente `${version}` desde `package.json` para nombrar el instalador (`<Nombre> Setup ${version}.exe`).

## Reglas de Versionado Semántico (`MAJOR.MINOR.PATCH`)

| Tipo de cambio | Cuándo aplicarlo | Ejemplo |
| :--- | :--- | :--- |
| **PATCH (`x.y.Z`)** | Correcciones de bugs, ajustes visuales menores, refactors internos o mejoras de rendimiento sin nuevas mecánicas. | `0.1.0 → 0.1.1` |
| **MINOR (`x.Y.0`)** | Nuevas funcionalidades jugables, pantallas, personajes, niveles, audio o sistemas compatibles con partidas/datos previos. | `0.1.1 → 0.2.0` |
| **MAJOR (`X.0.0`)** | Primer lanzamiento estable completo (`1.0.0`) o cambios incompatibles en formato de guardado, arquitectura o reglas principales. | `0.9.2 → 1.0.0` |

> **Etapa de desarrollo (`0.x.y`):** mientras el juego esté en desarrollo previo al lanzamiento completo, usar `0.MINOR.PATCH`. Reservar `1.0.0` para la primera versión completa lista para jugadores externos.

## Regla Obligatoria de Recordatorio en Cada Pasaje a `develop` y `main`

> **GATILLO AUTOMÁTICO:** En cuanto el usuario indique realizar un pasaje/merge hacia **`develop`** (y por consiguiente hacia **`main`**), el asistente **DEBE detenerse antes de ejecutar el merge y recordar explícitamente al usuario** que ese pasaje implica:
> 1. **Actualizar el número de versión SemVer** (`package.json`, `package-lock.json`, indicador visible en el Frontend y prefijo `MAJOR.MINOR` sincronizado entre `frontend/` y `backend/`).
> 2. **Proponer el incremento correspondiente** (`PATCH`, `MINOR` o `MAJOR`) según lo desarrollado en la rama (ej. `v0.1.0 → v0.2.0` si hay nuevas funcionalidades, o `v0.1.0 → v0.1.1` si es un bugfix/parche).
> 3. **Documentar las Notas de la Versión** con:
>    - **Número de versión** (`vX.Y.Z`)
>    - **Fecha de lanzamiento** (`YYYY-MM-DD`)
>    - **Tipo de versión** (`Actualización`, `Parche`, `Bugfix`, `Balanceo` o `Mejora`)
>    - **Detalle claro de cambios** en `CHANGELOG.md` y (una vez implementada `T-030`) en el manifiesto de **Notas de la Versión** visible para jugadores dentro del Frontend.
>
> 4. **En pasajes `develop` → `main`, preguntar por Ejecutables PC y Portable (`generar-ejecutable-pc`):** revisar la versión actual en `frontend/PC-PORTABLE/` y `frontend/PC-INSTALADOR/` y preguntar explícitamente al usuario si desea actualizarlos, indicando explícitamente la versión actual y la versión destino (ej. `v0.3.1 → v0.4.0`).
> 5. **En actualizaciones de `develop`, revisar Preview Environments residuales de AWS:** verificar `aws amplifygen3 branch list --all --profile Kimawen` y proponer la limpieza de toda rama residual de `preview` para conservar únicamente `develop` (más `production`).
>
> No completar el pasaje a `develop` / `main` sin antes recibir confirmación del usuario sobre el número de versión (o confirmación explícita de omitir el bump en un caso excepcional).

## Política de Parches de Balanceo y Notificación a Jugadores

* **Criterio de justicia en stats de personajes:** una vez publicados a jugadores reales, los ajustes sobre los 8 atributos base de una especie deben ser **excepcionales** (solo ante desequilibrios claros o bugs), ya que modificar de golpe las estadísticas de un personaje elegido resulta injusto para quien lo seleccionó por su identidad mecánica.
* **Registro obligatorio en notas de parche:** cualquier cambio de balanceo en personajes, stats o mecánicas visibles debe documentarse explícitamente con el detalle *antes → después* y el motivo del ajuste tanto en `CHANGELOG.md` como en las **Notas de Parche visibles dentro de la app** (ver tarea `T-030` en `frontend/docs/tareas-pendientes.md`).
* **Notificación in-game al detectar nueva versión:** cada parche publicado en Producción debe incrementar versión y notificar una vez al jugador las novedades, nuevas funciones y cualquier ajuste de balanceo aplicado (destacando especialmente si afecta a la especie activa del jugador).

## Versionado y Ciclo de Vida de Mapas (Mapamundi y Mapas de Zonas)

* **Fuente única compartida:** el **Mapamundi** es un único mundo evolutivo (editado desde `#dev → Mundo`) y es el mismo mapa que ven los jugadores en partida. La misma regla de versionado y despliegue aplica también a los **mapas normales** (pueblos, rutas, parcelas y áreas jugables).
* **Sincronización con la versión SemVer del juego:** todo mapa (Mapamundi y mapas de zonas) guarda en su nombre/metadato la versión sincronizada con la versión objetivo del juego (por ejemplo, `v0.2.2` para la próxima publicación).
* **Propagación estricta por entornos (3 niveles):**
  1. **Desarrollo (`dev` / rama numerada `NNN`):** al modificar el Mapamundi o un mapa de zona, los cambios impactan únicamente en el entorno de desarrollo.
  2. **Pre-producción / Testing (`develop`):** mediante el pasaje correspondiente (junto con el incremento SemVer y notas de versión), el mapa actualizado pasa a `develop` y afecta a los jugadores *testers* de ese entorno.
  3. **Producción (`main`):** una vez validado y aprobado en `develop`, se promueve a `main` y la actualización del mapa llega a todos los jugadores del entorno final.
* **Comunicación al jugador:** dentro de la interfaz del juego **no hace falta mostrar la versión del mapa**, pero toda actualización relevante del Mapamundi o de mapas de zonas **debe anunciarse en las Notas de la Versión** del release correspondiente.

## Pasos para Publicar o Avanzar una Versión

1. **Definir el tipo de incremento (`patch`, `minor` o `major`)**
   * Evaluar los cambios completados desde la versión anterior según la tabla de arriba.
   * Si se inicia una iteración nueva en curso, registrar cambios bajo la sección `## [Unreleased]` en `CHANGELOG.md` hasta cerrar la versión.

2. **Actualizar la versión en `package.json` (y `package-lock.json`)**
   * Ejecutar `npm version <patch|minor|major> --no-git-tag-version` (mantiene `package.json` y `package-lock.json` sincronizados sin crear commits ni tags inesperados).
   * Alternativamente, actualizar `"version"` manualmente si no existe `package-lock.json`.

3. **Actualizar `CHANGELOG.md`**
   * Seguir el formato de [plantilla-changelog.md](./resources/plantilla-changelog.md).
   * Mover los cambios cerrados desde `[Unreleased]` hacia `## [X.Y.Z] - YYYY-MM-DD`, agrupados en `Agregado`, `Cambiado`, `Corregido` o `Eliminado`, referenciando los documentos correspondientes de `docs/`.

4. **Integración con las demás skills**
   * **Repositorios (`gestionar-repositorios`):** al cerrar una versión tras validar en `develop`, promover `develop` → `main` y crear el tag anotado `vX.Y.Z` de forma sincronizada en `frontend/` y `backend/`.
   * **Documentación (`crear-documentacion`):** incluir la versión objetivo (ej. `v0.2.0`) y el correlativo `XX` en el documento `docs/XX - Título.md` del hito.
   * **Ejecutable PC (`generar-ejecutable-pc`):** si se solicita compilar el juego para escritorio, ejecutar primero el cambio de versión para que `PC-INSTALADOR/` genere automáticamente `<Nombre> Setup X.Y.Z.exe` con la nueva versión.

5. **Verificación final**
   * Ejecutar los tests y el build de cada repositorio afectado confirmando que no hay regresiones.
   * Comprobar que la versión declarada en cada repositorio coincide con la entrada más reciente de su `CHANGELOG.md` y que el `MAJOR.MINOR` entre `frontend/` y `backend/` sigue sincronizado.
   * Crear el tag `git -C <repo> tag -a vX.Y.Z -m "Release vX.Y.Z"` siguiendo la skill `gestionar-repositorios`.
