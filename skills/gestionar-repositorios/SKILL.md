---
name: gestionar-repositorios
description: >-
  Controla y sincroniza el versionado Git en 3 niveles (main -> develop -> ramas
  numeradas 001/002/003...) de los dos repositorios independientes del proyecto
  (Kymos-Frontend y Kymos-Backend): creación obligatoria en espejo en ambos
  repos, formato de commits, flujo de integración a develop y main, etiquetas
  SemVer y verificación de estado conjunto. Usar esta skill al iniciar un nuevo
  hito, crear ramas, hacer commits, preparar merges/releases o auditar Git.
---

# Skill: Gestionar Repositorios (Flujo de 3 Niveles — Frontend + Backend)

Esta skill estandariza el control de versiones Git del workspace **Kymos**, donde `Kymos-Frontend` y `Kymos-Backend` mantienen **repositorios Git independientes** pero operan **estrictamente en espejo** en numeración, nomenclatura y niveles de ramas.

## Mapa de Repositorios del Workspace

| Carpeta | ¿Es repo Git? | Remoto (`origin`) | Rol |
| :--- | :---: | :--- | :--- |
| `.` (raíz del workspace) | No | — | Contiene `skills/`, `.agents/`, `referencias/`, `README.md` y los dos repositorios. **Nunca ejecutar `git init` aquí.** |
| `Kymos-Frontend/` | **Sí** | `Rodrigo-Emca/Kymos-Frontend.git` | Cliente del videojuego (Web, Mobile y PC Electron; repositorio propio). |
| `Kymos-Backend/` | **Sí** | `Rodrigo-Emca/Kymos-Backend.git` | Servidor / API / lógica backend (repositorio propio). |
| `skills/` y `referencias/` | No | — | Skills del asistente y documentos de visión compartidos (fuera de Git). |

> **Regla de aislamiento:** ejecutar siempre comandos explícitos con `git -C Kymos-Frontend ...` y `git -C Kymos-Backend ...`, verificando previamente que ambos directorios resuelvan a sus respectivos `.git`.

---

## Arquitectura de Ramas en 3 Niveles

```text
Nivel 1:  main        (Producción · DB_SCHEMA=public · tags vX.Y.Z)
            │
            ▼
Nivel 2:  develop     (Entorno de Testing / QA · DB_SCHEMA=develop)
            │
            ├──▶ Nivel 3: 001-inicio-de-proyecto            (Desarrollo · DB_SCHEMA=dev)
            ├──▶ Nivel 3: 002-bugfix-titulo-del-bugfix      (Desarrollo · DB_SCHEMA=dev)
            ├──▶ Nivel 3: 003-feature-titulo-de-la-feature  (Desarrollo · DB_SCHEMA=dev)
            └──▶ Nivel 3: 008-feature-skins-de-personajes   (Desarrollo · DB_SCHEMA=dev)
```

### Nivel 1 — `main` (Producción)
* Representa siempre el código listo para **Producción** (`DB_SCHEMA=public`).
* **Nunca desarrollar directamente sobre `main`.**
* Solo recibe integraciones verificadas provenientes de `develop` (y lleva los tags anotados `vX.Y.Z`).

### Nivel 2 — `develop` (Entorno de Testing / Pre-producción)
* Nace inicialmente desde `main` en **ambos repositorios** (`Kymos-Frontend` y `Kymos-Backend`).
* Actúa como **entorno de test intermedio** (`DB_SCHEMA=develop`) entre las ramas de 3er nivel y `main`.
* Toda rama de 3er nivel **nace desde `develop`** y se integra de regreso a **`develop`**.
* Una vez validado el conjunto en `develop`, se integra `develop` → `main` para publicar a producción.

### Nivel 3 — Ramas Numeradas de Trabajo (`001`, `002`, `003`, ...)
* **Numeración correlativa global de 3 dígitos (`NNN`):** `001`, `002`, `003`, ..., `008`, etc.
* Si la última rama existente es `007-...`, la siguiente **siempre** será `008-...`.
* **Formato Git-válido (sin espacios ni `#` para evitar errores en Git, GitHub y PowerShell):**
  * Rama inicial: **`001-inicio-de-proyecto`** *(título legible: `#001 - Inicio de proyecto`)*
  * Ramas de trabajo: **`<NNN>-<tipo>-<titulo-kebab-case>`**
    * `002-bugfix-titulo-del-bugfix` *(título legible: `#002 - Bugfix - Título del bugfix`)*
    * `003-feature-titulo-de-la-feature` *(título legible: `#003 - Feature - Título de la feature`)*
    * `008-feature-skins-de-personajes` *(título legible: `#008 - Feature - Skins de personajes`)*

**Tipos permitidos en Nivel 3:**

| Tipo en rama | Etiqueta legible | Equivale en `docs/` | Cuándo usarlo |
| :--- | :--- | :--- | :--- |
| `feature` | `Feature` | `Feature` | Nueva funcionalidad jugable o técnica. |
| `bugfix` | `Bugfix` | `Fix` | Corrección de errores o regresiones. |
| `mejora` | `Mejora` | `Mejora` | Optimización o mejora sobre algo ya existente. |
| `refactor` | `Refactor` | `Refactor` | Reestructuración interna sin cambio funcional externo. |
| `chore` | `Chore` | `Mejora` | Configuración, tooling, CI/CD, dependencias o documentación. |

### Regla Obligatoria de Sincronía Espejo (Front ↔ Back)
> **REGLA ESTRICTA:** Toda rama de 3er nivel **DEBE crearse con EXACTAMENTE el mismo nombre en `Kymos-Frontend` Y en `Kymos-Backend`, SIN EXCEPCIÓN**, incluso cuando el ajuste solo requiera modificar código en Frontend o solo en Backend.

* **Ejemplo:** si la última rama es `007-...` y decidimos encarar **"Skins de personajes"** (aunque solo cambie código visual en Frontend), se crea **`008-feature-skins-de-personajes`** desde `develop` en **`Kymos-Frontend`** **Y** en **`Kymos-Backend`**.
* Esto garantiza trazabilidad 1-a-1, automatización uniforme de scripts/CI y que ambos repositorios jamás pierdan la cuenta del correlativo `NNN`.
* Al integrar a `develop`, el repositorio con cambios hace merge normal (`--no-ff`) y el repositorio sin cambios de código queda sincronizado en el mismo estado limpio (y puede cerrar o conservar la rama espejo según la convención de PR/automatización).

---

## Formato de Commits y Tags

### Commits (`#NNN - TIPO - Título`)
Todo commit debe seguir exactamente la nomenclatura unificada con la rama:

```text
#<NNN> - <TIPO> - <Título descriptivo en español>
```

Tipos en mayúsculas: `FEATURE`, `BUGFIX`, `MEJORA`, `REFACTOR`, `CHORE`, `DOCS`, `MERGE` (y `RELEASE` para pasajes `develop` → `main` con versión `vX.Y.Z`).

Ejemplos:
* `#001 - FEATURE - Configurar base multiplataforma y pantalla inicial`
* `#002 - REFACTOR - Arquitectura modular y sistema de seguimiento`
* `#003 - BUGFIX - Corregir conexión IPv4 al Session Pooler de Supabase`
* `#008 - FEATURE - Agregar selector de skins de personajes`
* `#008 - MERGE - Integrar 008-feature-skins-de-personajes en develop`
* `v0.2.0 - RELEASE - Promover develop a main para release 0.2.0`

### Versiones y Tags (`vX.Y.Z`)
* Integrado con **`gestionar-versiones`** (SemVer `MAJOR.MINOR.PATCH`).
* Los tags anotados (`git -C <repo> tag -a vX.Y.Z -m "Release vX.Y.Z"`) se crean sobre **`main`** al promover `develop` → `main`.
* Ambos repositorios mantienen sincronizado el prefijo `MAJOR.MINOR` (`0.1.x`, `0.2.x`, `1.0.x`).

---

## Flujo Operativo Paso a Paso

### 1. Auditoría inicial
Verificar que solo `Kymos-Frontend` y `Kymos-Backend` tienen `.git`, comprobar ramas activas y validar que no haya cambios sin guardar. Ver comandos listos para PowerShell en [referencia-comandos.md](./resources/referencia-comandos.md).

### 2. Abrir una nueva rama de 3er nivel (`NNN`)
1. Revisar todas las ramas (locales y remotas) de **ambos** repositorios para determinar el mayor `NNN` existente y calcular `NNN + 1` (con 3 dígitos).
2. Cambiar a `develop` en **ambos** repositorios (`Kymos-Frontend` y `Kymos-Backend`).
3. Crear exactamente la misma rama `<NNN>-<tipo>-<titulo-kebab-case>` en **ambos** repositorios.

### 3. Desarrollo y commits atómicos
1. Trabajar en local contra `DB_SCHEMA=dev` (backend) haciendo commits `#<NNN> - <TIPO> - <Título>`.
2. Ejecutar tests y builds antes de integrar.

### 4. Promoción Nivel 3 → `develop` (Testing / QA)
1. **RECORDATORIO OBLIGATORIO DE VERSIONADO (`gestionar-versiones`):** en cuanto el usuario indique realizar el pasaje a `develop` (y por consiguiente a `main`), **recordarle antes del merge** que este pasaje implica actualizar el número de versión del juego (`package.json`, `package-lock.json` y versión visible en Frontend) y registrar las **Notas de la Versión** (fecha, número, tipo: *Actualización / Parche / Bugfix / Balanceo* y detalle en `CHANGELOG.md` + manifiesto de notas in-game). Proponer el incremento SemVer adecuado y confirmar con el usuario antes de integrar.
2. Validar pruebas automatizadas y build en el/los repositorios modificados.
3. Actualizar documentación incremental (`crear-documentacion`) referenciando `#NNN` y la nueva versión.
4. Integrar `<NNN>-<tipo>-<slug>` en `develop` mediante merge `--no-ff` (o Pull Request) y probar en entorno `develop` (`DB_SCHEMA=develop`).

### 5. Promoción `develop` → `main` (Producción / Release)
1. Aplicar la skill **`gestionar-versiones`** actualizando `package.json` y `CHANGELOG.md`.
2. Integrar `develop` en `main` en ambos repositorios (`--no-ff` o Pull Request).
3. Crear el tag anotado `vX.Y.Z` sobre `main` en ambos repositorios.

### 6. Publicación en remoto (`origin`)
* **No ejecutar `git push` automáticamente** salvo que el usuario lo solicite explícitamente.
* Cuando el usuario pida subir cambios, empujar cada repositorio por separado (ramas y `--follow-tags` si aplica) y reportar ambos resultados.

---

## Reglas de Seguridad y Verificación

* Verificar siempre `git -C <repo> status --short --branch` al inicio y al final de cada operación.
* **Nunca ejecutar pasajes/merges hacia `develop` ni hacia `main` de forma automática:** el pasaje a `develop` (y luego a `main`) se realiza **únicamente** cuando el usuario lo solicita explícitamente, y **siempre recordando primero** la actualización del versionado y las Notas de la Versión (`gestionar-versiones`).
* **Nunca ejecutar `git push` de forma automática** sin confirmación del usuario.
* Nunca ejecutar `git push --force`, `git reset --hard` ni eliminar ramas remotas sin autorización explícita del usuario.
* Confirmar que archivos sensibles como `Kymos-Backend/.env` permanecen ignorados en `.gitignore`.
