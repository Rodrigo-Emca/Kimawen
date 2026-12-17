---
name: gestionar-repositorios
description: >-
  Controla y coordina el versionado Git en 3 niveles (main -> develop -> ramas
  numeradas 013/014/015...) del monorepo unificado Kimawen (frontend/ y
  backend/): nomenclatura correlativa histórica, formato de commits, flujo de
  integración a develop y main, etiquetas SemVer y verificación de estado. Usar
  esta skill al iniciar un nuevo hito, crear ramas, hacer commits, preparar
  merges/releases o auditar Git.
---

# Skill: Gestionar Repositorios (Flujo de 3 Niveles — Monorepo Kimawen)

Esta skill estandariza el control de versiones Git del monorepo unificado **Kimawen** (`Rodrigo-Emca/Kimawen`), donde `frontend/`, `backend/` y `skills/` viven bajo un **único repositorio Git**, manteniendo la **numeración histórica correlativa** heredada de la etapa previa (`001`–`012` → continuando desde **`013`** en adelante).

## Mapa del Workspace

| Carpeta | ¿En Git? | Rol |
| :--- | :---: | :--- |
| `.` (raíz de `Kimawen`) | **Sí** | Repositorio Git único (`Rodrigo-Emca/Kimawen.git`). |
| `frontend/` | **Sí** | Cliente del videojuego (Web, Mobile y PC Electron). |
| `backend/` | **Sí** | Servidor, API REST y migraciones SQL PostgreSQL. |
| `skills/` y `.agents/` | **Sí** | Skills del asistente y configuración del workspace. |
| `referencias/` y `.env*` | **No** | Ignorados en `.gitignore` (nunca versionar secretos ni backups pesados). |

---

## Arquitectura de Ramas en 3 Niveles

```text
Nivel 1:  main        (Producción · DB_SCHEMA=public · tags vX.Y.Z)
            │
            ▼
Nivel 2:  develop     (Entorno de Testing / QA · DB_SCHEMA=develop)
            │
            ├──▶ Nivel 3: 013-mejora-rebranding-kymos-a-kimawen   (Desarrollo · DB_SCHEMA=dev)
            ├──▶ Nivel 3: 014-feature-titulo-de-la-feature        (Desarrollo · DB_SCHEMA=dev)
            └──▶ Nivel 3: 015-bugfix-titulo-del-bugfix            (Desarrollo · DB_SCHEMA=dev)
```

### Nivel 1 — `main` (Producción)
* Representa siempre el código listo para **Producción** (`DB_SCHEMA=public`).
* **Nunca desarrollar directamente sobre `main`.**
* Solo recibe integraciones verificadas provenientes de `develop` (y lleva los tags anotados `vX.Y.Z`).

### Nivel 2 — `develop` (Entorno de Testing / Pre-producción)
* Actúa como **entorno de test intermedio** (`DB_SCHEMA=develop`) entre las ramas de 3er nivel y `main`.
* Toda rama de 3er nivel **nace desde `develop`** y se integra de regreso a **`develop`**.
* Una vez validado el conjunto en `develop`, se integra `develop` → `main` para publicar a producción.

### Nivel 3 — Ramas Numeradas de Trabajo (`013`, `014`, `015`, ...)
* **Numeración correlativa histórica de 3 dígitos (`NNN`):** continúa directamente el correlativo histórico del proyecto (`012` fue la última etapa previa en `v0.2.1`, por lo que las nuevas ramas en el monorepo continúan en `013`, `014`, `015`, ...).
* Si la última rama o hito documentado es `NNN`, la siguiente **siempre** será `NNN + 1`.
* **Formato Git-válido (sin espacios ni `#` para evitar errores en Git, GitHub y PowerShell):**
  * **`<NNN>-<tipo>-<titulo-kebab-case>`**
    * `013-mejora-rebranding-kymos-a-kimawen`
    * `014-feature-autenticacion-cognito`
    * `015-bugfix-colision-parcela-inicial`

**Tipos permitidos en Nivel 3:**

| Tipo en rama | Etiqueta legible | Equivale en `docs/` | Cuándo usarlo |
| :--- | :--- | :--- | :--- |
| `feature` | `Feature` | `Feature` | Nueva funcionalidad jugable o técnica. |
| `bugfix` | `Bugfix` | `Fix` | Corrección de errores o regresiones. |
| `mejora` | `Mejora` | `Mejora` | Optimización o mejora sobre algo ya existente. |
| `refactor` | `Refactor` | `Refactor` | Reestructuración interna sin cambio funcional externo. |
| `chore` | `Chore` | `Mejora` | Configuración, tooling, CI/CD, dependencias o documentación. |

### Ventaja del Monorepo
* Todo cambio (solo Frontend, solo Backend o Full-Stack) vive en **una única rama** `NNN-<tipo>-<slug>` y permite commits atómicos sincronizados entre `frontend/`, `backend/` y `docs/`.
* Cada hito se documenta siempre siguiendo `crear-documentacion` (`frontend/docs/XX - Título.md` y/o `backend/docs/XX - Título.md`).

---

## Formato de Commits y Tags

### Commits (`#NNN - TIPO - Título`)
Todo commit debe seguir exactamente la nomenclatura unificada con la rama:

```text
#<NNN> - <TIPO> - <Título descriptivo en español>
```

Tipos en mayúsculas: `FEATURE`, `BUGFIX`, `MEJORA`, `REFACTOR`, `CHORE`, `DOCS`, `MERGE` (y `RELEASE` para pasajes `develop` → `main` con versión `vX.Y.Z`).

Ejemplos:
* `#013 - MEJORA - Rebranding completo de Kymos a Kimawen en frontend, backend y skills`
* `#013 - DOCS - Documentar hito 013 de rebranding a Kimawen`
* `#013 - MERGE - Integrar 013-mejora-rebranding-kymos-a-kimawen en develop`
* `v0.2.2 - RELEASE - Promover develop a main para release 0.2.2`

### Versiones y Tags (`vX.Y.Z`)
* Integrado con **`gestionar-versiones`** (SemVer `MAJOR.MINOR.PATCH`).
* Los tags anotados (`git tag -a vX.Y.Z -m "Release vX.Y.Z"`) se crean sobre **`main`** al promover `develop` → `main`.
* `frontend/package.json` y `backend/package.json` mantienen sincronizado el prefijo `MAJOR.MINOR` (`0.2.x`, `0.3.x`, `1.0.x`).

---

## Flujo Operativo Paso a Paso

### 1. Auditoría inicial
Verificar rama activa, estado limpio y últimas ramas/documentos correlativos. Ver comandos listos para PowerShell en [referencia-comandos.md](./resources/referencia-comandos.md).

### 2. Abrir una nueva rama de 3er nivel (`NNN`)
1. Revisar las ramas existentes (`git branch -a`) y la documentación (`frontend/docs/`) para determinar el mayor correlativo `NNN` y calcular `NNN + 1` (con 3 dígitos).
2. Cambiar a `develop`: `git checkout develop`.
3. Crear la nueva rama: `git checkout -b <NNN>-<tipo>-<titulo-kebab-case>`.

### 3. Desarrollo y commits atómicos
1. Trabajar en local contra `DB_SCHEMA=dev` (backend) haciendo commits `#<NNN> - <TIPO> - <Título>`.
2. Ejecutar tests y builds de `frontend/` y `backend/` antes de integrar.

### 4. Promoción Nivel 3 → `develop` (Testing / QA)
1. **RECORDATORIO OBLIGATORIO DE VERSIONADO (`gestionar-versiones`):** en cuanto el usuario indique realizar el pasaje a `develop` (y por consiguiente a `main`), **recordarle antes del merge** que este pasaje implica actualizar el número de versión del juego (`frontend/package.json`, `backend/package.json`, `package-lock.json` y versión visible en Frontend) y registrar las **Notas de la Versión** (fecha, número, tipo: *Actualización / Parche / Bugfix / Balanceo* y detalle en `CHANGELOG.md` + manifiesto de notas in-game). Proponer el incremento SemVer adecuado y confirmar con el usuario antes de integrar.
2. Validar pruebas automatizadas y build en `frontend/` y `backend/`.
3. Actualizar documentación incremental (`crear-documentacion`) referenciando `#NNN` y la nueva versión.
4. Integrar `<NNN>-<tipo>-<slug>` en `develop` mediante merge `--no-ff` (o Pull Request) y probar en entorno `develop` (`DB_SCHEMA=develop`).
5. **LIMPIEZA OBLIGATORIA DE PREVIEW ENVIRONMENTS RESIDUALES EN AWS:** cada vez que se actualice `develop` (y tras subir `origin/develop`), auditar las ramas de backend de AWS Amplify Gen 3 con `aws amplifygen3 branch list --all --profile Kimawen`. Si existen ramas residuales en el entorno `preview` distintas de **`develop`** (por ejemplo ramas de Nivel 3 `016-*`, `017-*`, `018-*` generadas al pushear), **conservar únicamente `develop` en `preview`** (junto a `production` en `production`): listar las ramas residuales detectadas y, tras confirmación del usuario, eliminarlas con `aws amplifygen3 branch delete --name <rama> --env preview --profile Kimawen`.

### 5. Promoción `develop` → `main` (Producción / Release)
1. Aplicar la skill **`gestionar-versiones`** actualizando `package.json` y `CHANGELOG.md` (si corresponde ajuste de versión/notas).
2. Integrar `develop` en `main` (`--no-ff` o Pull Request).
3. Crear el tag anotado `vX.Y.Z` sobre `main`.
4. **PREGUNTA OBLIGATORIA DE EJECUTABLES PC (`generar-ejecutable-pc`):** en todo pasaje `develop` → `main`, comprobar qué versión tienen actualmente las carpetas locales `frontend/PC-PORTABLE/` (`Kimawen v<actual>/`) y `frontend/PC-INSTALADOR/` (`Kimawen Setup <actual>.exe`), y **preguntar explícitamente al usuario** si desea actualizar el **Ejecutable PC (Instalador) y Portable**, indicando la versión actual y la nueva versión objetivo (ej. *"Actualmente en `v0.3.1` → se actualizaría a `v0.4.0`"*). Si confirma, ejecutar la skill `generar-ejecutable-pc`.

### 6. Publicación en remoto (`origin`)
* **No ejecutar `git push` automáticamente** salvo que el usuario lo solicite explícitamente.
* Cuando el usuario pida subir cambios, empujar las ramas solicitadas (y `--follow-tags` si aplica) y reportar el resultado.

---

## Reglas de Seguridad y Verificación

* Verificar siempre `git status --short --branch` al inicio y al final de cada operación.
* **Nunca ejecutar pasajes/merges hacia `develop` ni hacia `main` de forma automática:** el pasaje a `develop` (y luego a `main`) se realiza **únicamente** cuando el usuario lo solicita explícitamente, y **siempre recordando primero** la actualización del versionado y las Notas de la Versión (`gestionar-versiones`).
* **Nunca ejecutar `git push` de forma automática** sin confirmación del usuario.
* Nunca ejecutar `git push --force`, `git reset --hard` ni eliminar ramas remotas sin autorización explícita del usuario.
* Confirmar que archivos sensibles como `backend/.env` y `.env.local` permanecen ignorados en `.gitignore`.
