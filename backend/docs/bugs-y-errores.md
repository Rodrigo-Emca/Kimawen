# Registro de Bugs y Errores — Kymos Backend

Historial vivo de errores detectados en **Kymos-Backend**, su causa raíz, solución aplicada y validación de regresión. Numeración correlativa `B-001`, `B-002`...

## Resumen rápido

| ID | Bug / Error | Severidad | Estado | Rama de corrección |
| :-: | :--- | :---: | :--- | :---: |
| B-001 | `npm test` falló en Windows con glob `tests/*.test.js` en `node --test` | Media | Resuelto (03/12/2026) | `#001` |
| B-002 | Conexión directa a Supabase PostgreSQL falló por IPv6 (`EACCES`) y caracteres `#`/`/` en `DATABASE_URL` | Alta | Resuelto (03/12/2026) | `#001` |

---

### B-001 - `npm test` falló en Windows con glob `tests/*.test.js` en `node --test`

- **Severidad:** Media
- **Estado:** Resuelto el 03/12/2026 en `#001` (`001-inicio-de-proyecto`)
- **Módulo afectado:** `package.json`

#### 1. Síntoma y pasos para reproducir
Al ejecutar `npm test` en Windows (`cmd.exe`), Node 20 devolvió `Could not find '.../tests/*.test.js'` porque `cmd.exe` no expande el comodín `*`.

#### 2. Causa raíz
El script usaba un glob POSIX (`node --test tests/*.test.js`) en lugar de pasar el directorio directamente.

#### 3. Solución y verificación de regresión
Se cambió el script a `"test": "node --test tests"`, que descubre todos los `*.test.js` de forma multiplataforma en Windows, Linux y macOS. Validado con `npm test`.

---

### B-002 - Conexión directa a Supabase PostgreSQL falló por IPv6 (`EACCES`) y caracteres `#`/`/` en `DATABASE_URL`

- **Severidad:** Alta
- **Estado:** Resuelto el 03/12/2026 en `#001` (`001-inicio-de-proyecto`)
- **Módulo afectado:** `.env` (local), `docs/guia-base-de-datos-supabase.md`

#### 1. Síntoma y pasos para reproducir
1. La conexión directa (`db.<ref>.supabase.co:5432`) resolvió únicamente a IPv6 y falló con `EACCES`.
2. Al pasar a Session Pooler, la contraseña con `#` y `/` produjo `ERR_INVALID_URL`.

#### 2. Causa raíz
Supabase sirve la conexión directa solo por IPv6, y los caracteres reservados `#` y `/` rompen el parseo estándar RFC 3986 de URIs si no van codificados en porcentaje.

#### 3. Solución y verificación de regresión
Se cambió `DATABASE_URL` al **Session Pooler** (IPv4) y se codificaron los caracteres especiales de la contraseña (`%23`, `%2F`). Documentado como regla permanente en `docs/guia-base-de-datos-supabase.md` y validado con handshake TCP IPv4 + respuesta TLS `"S"` de PostgreSQL.
