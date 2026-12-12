# Kymos-Backend

Servidor y API oficial de **Kymos**, diseñado de forma desacoplada para dar soporte a persistencia, rankings, economía, misiones y futuras funciones multijugador de `Kymos-Frontend`.

> Este repositorio es independiente de `Kymos-Frontend`, pero ambos trabajan de forma sincronizada por correlativo de hitos (`XX`) y versión `MAJOR.MINOR` (ver `../skills/gestionar-repositorios/SKILL.md`).

## Requisitos

* **Node.js 20+** (sin dependencias externas requeridas para la base `v0.1.0`).

## Comandos principales

| Comando | Propósito |
| :--- | :--- |
| `npm run dev` | Levanta el servidor con recarga automática (`node --watch src/index.js`). |
| `npm start` | Inicia el servidor en `http://127.0.0.1:3001` (configurable con `HOST` y `PORT`). |
| `npm test` | Ejecuta las pruebas unitarias y de API HTTP (`node --test`). |
| `npm run check` | Verifica la sintaxis de todos los módulos en `src/`. |

## Endpoints iniciales (`v0.1.0`)

* `GET /api/health` — Estado del servicio, nombre, versión activa desde `package.json` y `schema` de BD configurado.

## Documentación y Seguimiento

* **Índice general de documentación:** [docs/README.md](./docs/README.md)
* **Arquitectura modular:** [docs/arquitectura-modular.md](./docs/arquitectura-modular.md)
* **Guía de Base de Datos (Supabase y Schemas):** [docs/guia-base-de-datos-supabase.md](./docs/guia-base-de-datos-supabase.md)
* **Tableros vivos:** [tareas-pendientes.md](./docs/tareas-pendientes.md) · [bugs-y-errores.md](./docs/bugs-y-errores.md) · [mejoras-e-issues.md](./docs/mejoras-e-issues.md)
* **Control de versiones:** [CHANGELOG.md](./CHANGELOG.md) (fuente única de verdad: `"version"` en [package.json](./package.json))
