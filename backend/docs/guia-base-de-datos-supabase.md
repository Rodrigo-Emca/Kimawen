# Guía de Base de Datos (Supabase PostgreSQL) y Separación por Schemas

Este documento explica cómo se conecta **Kymos-Backend** a **Supabase** (Auth + PostgreSQL) y cómo aislamos los entornos **Desarrollo (`dev`)**, **Testing (`develop`)** y **Producción (`public`)** dentro de una misma instancia PostgreSQL.

---

## 1. Arquitectura de Conexión

* **`Kymos-Frontend`** utiliza **Supabase Auth** (Google y Email) para autenticar al jugador y obtener su token de sesión (JWT).
* **`Kymos-Backend`** recibe las peticiones del cliente, valida la identidad y ejecuta las reglas de negocio y consultas sobre **Supabase PostgreSQL**.
* En Supabase se mantiene:
  * **Enable Data API:** habilitado.
  * **Grant API access to new tables automatically:** deshabilitado (evita exponer tablas públicas por accidente).
  * **Enable RLS on new tables automatically:** habilitado (toda tabla nueva nace protegida por Row Level Security).

---

## 2. Separación de Entornos mediante Schemas (`DB_SCHEMA`)

Mientras operemos sobre un único proyecto Supabase (`Kymos-Backend-Prod`), aislamos los datos de cada entorno usando **schemas independientes de PostgreSQL** alineados directamente con el flujo de ramas Git de 3 niveles (`skills/gestionar-repositorios/SKILL.md`):

| Entorno | Rama Git asociada | Valor de `DB_SCHEMA` | Tablas usadas | Propósito |
| :--- | :--- | :---: | :--- | :--- |
| **Desarrollo local** | Ramas de 3er nivel (`001-...`, `002-bugfix-...`, `003-feature-...`) | `dev` | `dev.*` | Pruebas diarias en local; se puede reiniciar sin afectar otros entornos. |
| **Testing / Staging** | `develop` | `develop` | `develop.*` | Entorno intermedio de integración y QA antes de pasar a producción. |
| **Producción** | `main` | `public` *(o `prod`)* | `public.*` | Datos reales de jugadores en producción. |

### Reglas operativas de schemas
1. **Un solo código, múltiples entornos:** `Kymos-Backend` lee `DB_SCHEMA` desde `.env` (cargado por `src/config.js`) y dirige las consultas al schema correspondiente (`SET search_path TO <DB_SCHEMA>, public` o calificación explícita).
2. **Orden de migraciones SQL:** toda migración nueva se aplica y prueba primero en `dev`, luego en `develop`, y únicamente tras validar QA se aplica en `public` (producción).
3. **Pruebas automatizadas (`npm test`):** corren **100 % en memoria** sin conectarse a Supabase para ser instantáneas, deterministas y nunca ensuciar datos reales.

### Qué queda aislado vs. qué se comparte (en 1 solo proyecto Supabase)
* ✅ **Aislado al 100 % por schema:** partidas guardadas, inventarios, granjas, progreso de misiones, economía y récords.
* ⚠️ **Compartido mientras exista un solo proyecto Supabase:**
  * El directorio de cuentas de **Supabase Auth (`auth.users`)** es único, aunque el progreso del juego de una cuenta en `dev` es independiente de su progreso en `public`.
  * Los límites de almacenamiento y conexiones del plan Free se comparten entre los 3 schemas.
* **Escalado futuro sin refactor:** cuando el juego requiera aislamiento físico total (BD + Auth separados), basta con crear proyectos Supabase independientes por entorno y cambiar únicamente las variables del `.env`.

---

## 3. Configuración de Variables de Entorno (`.env`)

El repositorio incluye [`.env.example`](../.env.example) como plantilla pública sin secretos. El archivo real `.env` es **estrictamente local** y está ignorado en `.gitignore`.

| Variable | Uso | Nota importante |
| :--- | :--- | :--- |
| `SUPABASE_URL` | URL base del proyecto (`https://<ref>.supabase.co`) | Obtenida en *Project Settings → Data API*. |
| `SUPABASE_PUBLISHABLE_KEY` | Clave pública (`sb_publishable_...` / `anon`) | Segura para Auth y configuración cliente. |
| `SUPABASE_SECRET_KEY` | Clave privada (`sb_secret_...` / `service_role`) | **Nunca** exponer en `Kymos-Frontend` ni subir a Git. |
| `DATABASE_URL` | URI PostgreSQL (**Session Pooler**, puerto `5432`) | Usar siempre **Session Pooler** (IPv4) en lugar de Direct Connection (solo IPv6). Si la contraseña tiene caracteres especiales (`#`, `/`, `@`, `%`), deben ir codificados en formato URL (`%23`, `%2F`, etc.). |
| `DB_SCHEMA` | Schema activo (`dev`, `develop` o `public`) | En desarrollo local mantener siempre `DB_SCHEMA=dev`. |
