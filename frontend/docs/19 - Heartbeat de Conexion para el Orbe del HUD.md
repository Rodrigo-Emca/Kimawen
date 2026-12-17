# 19 - Heartbeat de Conexión para el Orbe del HUD

- **Fecha:** 2026-12-16
- **Rama:** `019-mejora-heartbeat-conexion-orbe`
- **Versión objetivo:** `v0.4.0` (ajuste pre-release antes de promover a `main`) / `v0.4.1`

## Resumen

En sistemas como Windows con adaptadores virtuales activos (WSL, Docker, VPN), `navigator.onLine` puede permanecer en `true` aun al apagar el WiFi. Para que el **orbe de estado de conexión** del HUD refleje con precisión los cortes reales sin afectar el recorrido ni consumir base de datos, se incorporó un sondeo liviano periódico contra `GET /api/health`.

## Cambios principales

- **`src/core/save/connection-health.ts`:**
  - Agregados `CONNECTION_HEALTH_PING_INTERVAL_MS = 20_000` (`20 s`), `CONNECTION_HEALTH_PING_TIMEOUT_MS = 4_000` (`4 s`) y `probeBackendHealth()` usando `GET /api/health` (`cache: 'no-store'` + `AbortController`, sin tocar PostgreSQL).
  - Incorporado el flag `isServerReachable` en `computeConnectionHealthSnapshot()`.
- **`src/ui/world/world.view.ts` y `src/main.ts`:**
  - Heartbeat cada `20 s` activo **solo** cuando el jugador está autenticado y la pestaña está visible (`document.visibilityState === 'visible'`), además de un sondeo inmediato al volver a la pestaña o ante eventos `online`/`offline`.
  - Si detecta pérdida de conexión, el orbe pasa automáticamente a **🔴 rojo** sin interrumpir el juego; cuando el servidor vuelve a responder `200`, regresa a **🟢 verde** y sincroniza en silencio cualquier cambio local pendiente.
- **Pruebas:** `tests/connection-health.test.ts` ampliado (`169/169` tests en verde).
