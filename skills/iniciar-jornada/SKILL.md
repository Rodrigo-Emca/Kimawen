---
name: iniciar-jornada
description: >-
  Rutina de inicio de jornada diaria para Kimawen. Activar cuando el usuario
  escriba "Inicia", "/Inicia", "empezamos el día" o equivalente, y también una
  vez al día al detectar la primera sesión de una nueva fecha (comparando
  aws-ops/ultimo-reporte.json). Revisa Git y pendientes del día anterior,
  ejecuta el reporte diario de consumos AWS (monitorear-aws), valida tests
  rápidos y levanta automáticamente los servidores locales de desarrollo como
  último paso.
---

# Skill: Iniciar Jornada Diaria (`Inicia`)

Rutina integral de arranque diario para **Kimawen** que en menos de 1 minuto verifica el estado del código, los pendientes del día anterior, la salud/consumos de AWS y deja listo el entorno de trabajo.

## Cuándo Activarse

1. **Explícitamente:** cuando el usuario escriba **`Inicia`** (o `/inicia`, *"arrancamos el día"*, *"check diario"*).
2. **Automáticamente 1 vez al día:** al iniciar un nuevo día calendario (cuando `lastRunDate` en `aws-ops/ultimo-reporte.json` es anterior a la fecha local de hoy `YYYY-MM-DD`).

## Pasos de Ejecución

### 1. Auditoría rápida de Git y pendientes del día anterior
- Ejecutar:
  ```powershell
  git status --short --branch
  git log -n 5 --oneline
  ```
- Revisar `frontend/docs/tareas-pendientes.md`, `backend/docs/tareas-pendientes.md`, `frontend/docs/bugs-y-errores.md` y `backend/docs/bugs-y-errores.md` buscando:
  - Cambios sin commitear o ramas abiertas del día anterior sin integrar.
  - Tareas marcadas `En curso` o bugs abiertos de severidad Alta/Crítica.

### 2. Reporte diario de consumos y salud de AWS
- Activar y ejecutar la skill **`monitorear-aws`** (`skills/monitorear-aws/SKILL.md`):
  - Verificar créditos restantes, gasto del mes, estado del backend PostgreSQL 17 (`READY`/`PAUSED`), `BCU-hours`, almacenamiento, tráfico en CloudWatch y ramas de BD activas.
  - Actualizar `aws-ops/ultimo-reporte.json` con la fecha de hoy (`lastRunDate`).
  - Destacar cualquier indicador en **ATENCIÓN** o **URGENTE**.

### 3. Chequeo rápido de salud del código (Tests)
- Ejecutar las suites rápidas (tardan ~2-3 segundos en total):
  ```powershell
  npm --prefix backend test
  npm --prefix frontend test
  ```
- Reportar conteo exacto de tests (`pass / fail`). Si hay algún fallo, marcarlo como prioridad urgente antes de empezar código nuevo.

### 4. Entrega del Resumen del Día (compacto y accionable)

Presentar un resumen breve con 4 bloques (incluyendo las URLs locales activas del paso 5):
1. **Git y pendientes:** rama actual, estado limpio/pendiente y qué quedó abierto del día anterior.
2. **AWS (semáforo):** plan/créditos, gasto del mes, BCU-hours, almacenamiento, ramas de BD y alertas si hay.
3. **Tests:** resultado de `backend` y `frontend`.
4. **Entorno local y sugerencia:** URLs locales levantadas (`http://localhost:3001` y `http://localhost:5173`) y propuesta del primer paso del día.

### 5. Levantar entorno de desarrollo local (último paso)
- Verificar si los puertos locales del entorno dev (`3001` backend y `5173` frontend) ya están escuchando:
  ```powershell
  Get-NetTCPConnection -LocalPort 3001,5173 -State Listen -ErrorAction SilentlyContinue | Select-Object LocalPort, OwningProcess
  ```
- Para cualquier servidor que no esté activo, levantarlo automáticamente en segundo plano como demonio **fuera del sandbox** (para que el usuario pueda abrirlo desde su navegador local), salvo que el usuario haya pedido explícitamente no iniciarlo:
  - Backend: `npm --prefix backend run dev` (`http://localhost:3001`)
  - Frontend: `npm --prefix frontend run dev` (`http://localhost:5173`)
- Si alguno ya estaba corriendo, no duplicarlo e informar que continúa activo.

> **Regla de seguridad:** `iniciar-jornada` nunca hace `git push`, merges a `develop`/`main`, deploys a AWS ni elimina recursos automáticamente.
