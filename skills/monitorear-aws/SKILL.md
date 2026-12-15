---
name: monitorear-aws
description: >-
  Consulta y genera un reporte claro del estado, consumos, créditos restantes,
  uso de PostgreSQL 17 (BCU-hours, almacenamiento, ramas activas) y tráfico
  CloudWatch de Kimawen en AWS Amplify Gen 3, alertando si algún recurso se
  acerca a sus límites gratuitos o está pausado. Activar cuando el usuario pida
  revisar consumos, costos, créditos o estado de AWS, o como parte de la skill
  iniciar-jornada.
---

# Skill: Monitorear Consumos y Salud de AWS (Kimawen)

Genera un diagnóstico rápido y determinista del estado del proyecto AWS `531246764346` (`us-east-2`, perfil CLI `Kimawen`, app Amplify Gen 3 `kimawen`) y alerta si algún consumo se acerca a sus topes.

## Reglas Obligatorias

1. **Terminología AWS:** usar siempre *"proyecto"* (no *"cuenta"*), *"Región seleccionada"* (`us-east-2`) y *"AWS Settings"* (`settings.aws.com`).
2. **Fecha real siempre:** determinar la fecha actual del sistema antes de consultar Cost Explorer o CloudWatch.
3. **Cálculos deterministas:** hacer toda suma, conversión de bytes a MB/GB o porcentaje mediante código (Python en `aws___run_script` o Node.js), nunca mentalmente.
4. **No inventar precios ni planes de Amplify:** Cost Explorer refleja el proyecto completo, no el plan específico de Amplify. Para límites oficiales referenciar `https://aws.amazon.com/amplify/pricing/`.
5. **Solo lectura en AWS:** esta skill nunca modifica ni elimina recursos sin confirmación explícita del usuario.

## Procedimiento

### 1. Consultar estado del proyecto, créditos, costos y métricas CloudWatch (vía `aws-mcp` `aws___run_script`)

Ejecutar un único script Python que obtenga:
- `freetier:GetAccountPlanState` (`us-east-1`): `accountPlanType`, `accountPlanStatus`, `accountPlanRemainingCredits`, `accountPlanExpirationDate`.
- `freetier:GetFreeTierUsage` (`us-east-1`): ítems reportados de capa gratuita con uso y porcentaje.
- `ce:GetCostAndUsage` (`us-east-1`, del 1 del mes actual a mañana, `MONTHLY`, `UnblendedCost` y `NetUnblendedCost`, agrupado por `SERVICE`).
- `cloudwatch:ListMetrics` + `cloudwatch:GetMetricData` (`us-east-2`, namespace `AWS/AmplifyGen3`, mes actual hasta ahora):
  - `WebRequests` (`Sum`)
  - `WebDataTransferOut` (`Sum` -> convertir a MB y GB)
  - `ComputeInvocations` (`Sum`) y `ComputeDuration` (`Sum`)
  - `DatabaseStorageBytes` (`Maximum` -> convertir a MB)

### 2. Consultar estado de Amplify Gen 3 y ramas de BD (CLI local con `--profile Kimawen`)

```powershell
aws amplifygen3 app get --app kimawen --profile Kimawen
aws amplifygen3 branch list --all --profile Kimawen
```

Si hay ramas activas en `production` o `preview`, inspeccionar almacenamiento y `BCU-hours` si hace falta con:
```powershell
aws amplifygen3 branch get --name production --env production --profile Kimawen
```

### 3. Evaluar semáforo de alertas

| Indicador | OK | ATENCIÓN | URGENTE |
| :--- | :--- | :--- | :--- |
| **Gasto del mes (Cost Explorer)** | `$0.00 USD` | `> $0.00` y `< $5.00` | `>= $5.00 USD` |
| **Créditos restantes (`FREE`)** | `>= $100 USD` | `$50 – $99.99 USD` | `< $50 USD` o vencimiento `< 30 días` |
| **Estado Backend Amplify** | `READY` | `CREATING` / `PAUSING` | `PAUSED` o `FAILED` |
| **BCU-hours del mes** | `< 70 BCU-hrs` | `70 – 89 BCU-hrs` | `>= 90 BCU-hrs` |
| **Almacenamiento BD (por rama)** | `< 700 MB` | `700 – 899 MB` | `>= 900 MB` |
| **Transferencia web del mes** | `< 70 GB` | `70 – 89 GB` | `>= 90 GB` |
| **Ramas de BD activas** | `<= 2` | `3` | `>= 4` *(sugerir limpiar ramas viejas)* |

### 4. Persistir el último chequeo local

Actualizar `aws-ops/ultimo-reporte.json` con la fecha actual (`lastRunDate: "YYYY-MM-DD"`), marca temporal, semáforo (`OK` / `ATENCION` / `URGENTE`) y métricas resumidas. *(Nunca guardar credenciales ni tokens en ese archivo).*

### 5. Formato de salida al usuario

Presentar una tabla compacta con:
- **Semáforo general** (`OK` / `ATENCIÓN` / `URGENTE`)
- **Plan AWS y créditos**: tipo, créditos restantes, fecha de vencimiento, gasto del mes
- **Amplify Gen 3 (`kimawen`)**: estado backend, `BCU-hours` del mes, almacenamiento BD, transferencia/requests del mes y ramas de BD activas
- **Alertas o acciones sugeridas** (solo si hay algo en `ATENCIÓN` o `URGENTE`, por ejemplo ramas de BD sobrantes para limpiar o backend pausado)
