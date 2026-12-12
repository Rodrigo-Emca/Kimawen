# Kimawen

Repositorio unificado (monorepo) de **Kimawen** *(anteriormente Kymos)* — videojuego multiplataforma para Navegador Web, Mobile y PC (Windows Electron), preparado para su despliegue y evolución sobre **AWS Amplify**.

## Estructura del Repositorio

```text
Kimawen/
├── frontend/                  # Cliente Web, Mobile y PC (Vite + TypeScript + Three.js + Electron)
├── backend/                   # Servidor, API REST y migraciones SQL PostgreSQL (Node.js ESM)
├── skills/                    # Skills reutilizables de documentación, arte, Git, versiones y PC
├── .agents/skills.json        # Registro automático de skills del workspace
├── MIGRACION-AWS-AMPLIFY.md   # Contexto, decisión técnica y hoja de ruta de migración a AWS Amplify
└── README.md
```

## Puesta en Marcha Local

### 1. Variables de entorno (nunca subir a Git)
* Copia `backend/.env.example` a `backend/.env` y completa tus credenciales locales (`DATABASE_URL`, `DB_SCHEMA=dev`, etc.).

### 2. Instalar dependencias
```powershell
npm --prefix frontend install
npm --prefix backend install
```

### 3. Levantar en modo desarrollo
```powershell
npm --prefix backend run dev
npm --prefix frontend run dev
```
* **Frontend local:** `http://localhost:5173/`
* **Backend local:** `http://127.0.0.1:3001/`

### 4. Tests y compilación
```powershell
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix backend test
npm --prefix backend run check
```

### 5. Generar ejecutables de PC (Windows x64)
```powershell
npm --prefix frontend run build:pc
```
Genera `frontend/PC-PORTABLE/` y `frontend/PC-INSTALADOR/` (ambas ignoradas en Git).

## Documentación Clave
* **Contexto de migración a AWS Amplify:** [MIGRACION-AWS-AMPLIFY.md](./MIGRACION-AWS-AMPLIFY.md)
* **Punto de reanudación y estado actual (`v0.2.1`):** [frontend/docs/ESTADO-ACTUAL.md](./frontend/docs/ESTADO-ACTUAL.md)
* **Tableros de tareas pendientes:** [frontend/docs/tareas-pendientes.md](./frontend/docs/tareas-pendientes.md) · [backend/docs/tareas-pendientes.md](./backend/docs/tareas-pendientes.md)
