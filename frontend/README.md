# Kimawen — Frontend

Cliente oficial de **Kimawen** desarrollado con **Vite + TypeScript + HTML5 Canvas** y soporte de empaquetado para **Navegador Web**, **Mobile** y **PC (Windows x64 Portable e Instalador NSIS)**.

> Forma parte del monorepo unificado **`Kimawen`** junto a `backend/`, sincronizado por correlativo de hitos (`XX`) y versión `MAJOR.MINOR` (ver `../skills/gestionar-repositorios/SKILL.md`).

## Requisitos

* **Node.js 20+** y **npm 10+**

## Comandos principales

| Comando | Plataforma / Propósito |
| :--- | :--- |
| `npm install` | Instala las dependencias del cliente y empaquetadores Electron. |
| `npm run dev` | Inicia el servidor web local y habilita túneles para probar en **Mobile** (`vite.tunnel.config.mjs`). |
| `npm run build` | Verifica TypeScript (`tsc --noEmit`) y compila la app web en `dist/` con rutas relativas (`--base=./`). |
| `npm run preview` | Previsualiza el build compilado de `dist/`. |
| `npm test` | Ejecuta la suite de pruebas unitarias con Vitest. |
| `npm run desktop:dev` | Compila `dist/` y abre el juego en ventana **Electron** (PC). |
| `npm run build:pc:portable` | Genera el ejecutable portable en `PC-PORTABLE/Kimawen v<version>/Kimawen.exe`. |
| `npm run build:pc:installer` | Genera el instalador clásico NSIS en `PC-INSTALADOR/Kimawen Setup <version>.exe`. |
| `npm run build:pc` | Compila y genera **ambas** distribuciones de PC (Portable + Instalador). |

## Documentación y Seguimiento

* **Índice general de documentación:** [docs/README.md](./docs/README.md)
* **Arquitectura modular:** [docs/arquitectura-modular.md](./docs/arquitectura-modular.md)
* **Guía multiplataforma (Web, Mobile y PC):** [docs/guia-plataformas-web-mobile-pc.md](./docs/guia-plataformas-web-mobile-pc.md)
* **Tableros vivos:** [tareas-pendientes.md](./docs/tareas-pendientes.md) · [bugs-y-errores.md](./docs/bugs-y-errores.md) · [mejoras-e-issues.md](./docs/mejoras-e-issues.md)
* **Control de versiones:** [CHANGELOG.md](./CHANGELOG.md) (fuente única de verdad: `"version"` en [package.json](./package.json))
