# Plan y Contexto de Migración a AWS Amplify — Kimawen *(ex Kymos)*

> **Fecha de decisión:** 12/12/2026  
> **Versión base de partida:** `v0.2.1` (`Kymos-Frontend` + `Kymos-Backend`)  
> **Nuevo nombre del juego y repositorio unificado:** **`Kimawen`** (`https://github.com/Rodrigo-Emca/Kimawen`)  
> **Destino de infraestructura:** **AWS Amplify** (Plan Basic `$0/mes` → escalable a Pro `$20/mes`)

---

## 1. Contexto y Decisión

Hasta la versión `v0.2.1`, el proyecto operaba con dos repositorios espejo independientes (`Kymos-Frontend` y `Kymos-Backend`) desplegados sobre dos proveedores separados (**Vercel Hobby** + **Supabase Free**).

Coincidiendo con el cambio de nombre del juego a **Kimawen** y justo **antes** de implementar Autenticación (`T-002` / `T-004`) y Guardado en la Nube (`T-003` / `T-005` / `T-007`), se decidió:

1. **Migrar la infraestructura a AWS Amplify** para unificar Frontend, Backend, Base de Datos PostgreSQL, Autenticación y futuros servicios bajo una única cuenta AWS (registrada con un Gmail dedicado al proyecto).
2. **Unificar ambos repositorios en un solo monorepo (`Kimawen`)** con `frontend/`, `backend/`, `skills/` y documentación centralizada, reduciendo la fricción operativa y aprovechando el flujo nativo de AWS Amplify.

---

## 2. Comparativa de Referencia: Vercel + Supabase vs. AWS Amplify

| Dimensión | Stack previo (Vercel Hobby + Supabase Free) | AWS Amplify (Plan Basic `$0/mes`) |
| :--- | :--- | :--- |
| **Costo gratuito y límites** | `$0/mes` en dos cuentas distintas. Vercel Hobby **prohíbe uso comercial**. | `$0/mes` en una sola cuenta con **tope duro** (pausa sin *overages* automáticos). Permite uso en producción/comercial. |
| **Costo al escalar (Plan Pro)** | Vercel Pro (`$20`) + Supabase Pro (`$25`) = **`$45/mes`**. | Amplify Pro todo incluido = **`$20/mes`** (`10 GB` PostgreSQL, `1 TB` CDN, Auth, `10` backends). |
| **Transferencia / CDN** | `100 GB/mes` (Vercel) + `5 GB/mes` egress (Supabase). | **`100 GB/mes`** transferencia + **`1M` requests/mes** (clave para los ~`26 MB` de assets/mapas WebP). |
| **Base de datos PostgreSQL** | `500 MB`, pausa tras `7 días` de inactividad. | **PostgreSQL 17 gestionado: `1 GB` por backend** (hasta `2` backends), `100 BCU-hrs/mes`; duerme tras `5 min` de inactividad y pausa tras `7 días`. |
| **Autenticación (Google / Email)** | Supabase Auth (`50k MAU` gratis). | **Amazon Cognito** integrado (tier gratuito muy amplio). |
| **Multijugador / WebSockets futuro** | Vercel Serverless no soporta WebSockets persistentes (requeriría 3.er proveedor). | Todo en la misma cuenta AWS (API Gateway WebSockets, AppSync Events, App Runner/ECS) + S3 para instaladores PC. |

---

## 3. Ventajas Clave de la Migración y del Monorepo `Kimawen`

1. **Una sola cuenta, un solo panel y menor costo futuro:** centraliza Hosting, PostgreSQL, Cognito, S3 y futuras capacidades en tiempo real; al pasar a pago ahorra más del 50 % (`$20/mes` vs. `$45/mes`).
2. **Flujo nativo de AWS Amplify:** al usar un solo repositorio (`Kimawen`), una única app de Amplify puede gestionar ramas (`develop` y `main`), compilar el frontend (`appRoot: frontend`), aprovisionar PostgreSQL 17/Cognito y sincronizar variables de entorno automáticamente.
3. **Timing óptimo:** las tareas de Login (`T-002`, `T-004`) y Guardado/Personajes en BD (`T-003`, `T-005`, `T-007`) todavía no fueron codificadas, por lo que no hay retrabajo ni migración de usuarios reales.
4. **SQL 100 % portable:** el esquema actual del Atlas del Mundo (`backend/sql/001_world_atlas.sql`) y el acceso vía `pg` (`backend/src/db/pool.js`) son PostgreSQL estándar y migran sin reescritura de lógica de dominio.
5. **Menos burocracia en Git:** se elimina el mantenimiento de ramas espejo duplicadas en dos repositorios; un cambio Full-Stack (Front + Back) vive en una única rama y un único commit atómico, y permite compartir contratos TypeScript en el futuro.
6. **Compatibilidad intacta con ejecutables de PC (`.exe`):** `frontend/scripts/build-exe.mjs` y `frontend/scripts/build-installer.mjs` son autocontenidos dentro de `frontend/` (`ALLOWED_ROOT_ENTRIES = ['package.json', 'dist', 'electron']`), por lo que `PC-PORTABLE` y `PC-INSTALADOR` continúan funcionando sin exponer código de `backend/` ni secretos.

---

## 4. Consideraciones Técnicas y Operativas Necesarias

### 4.1. Cuenta AWS, Correo y Seguridad (Día 1)
* **Correo dedicado:** crear un Gmail exclusivo para **Kimawen** para registrar la cuenta Root de AWS (también servirá para alertas de facturación y la futura pantalla de consentimiento OAuth de Google).
* **Vinculación con GitHub:** no es necesario que el email de AWS coincida con el de GitHub. Se vincula mediante la **GitHub App oficial de AWS Amplify** (autorizando únicamente el repositorio `Rodrigo-Emca/Kimawen`).
* **Protección de costos y acceso:**
  * Activar **MFA (2FA)** en el Gmail del proyecto y en el usuario Root de AWS.
  * Crear una alerta en **AWS Budgets** (ej. umbral `$0.50` / `$1.00`) porque servicios fuera del paquete plano de Amplify (como **Route 53** para dominios propios o logs excesivos de **CloudWatch**) se facturan aparte según consumo.
  * Operar el día a día con un usuario **IAM** (evitando usar el Root para tareas cotidianas).

### 4.2. Arquitectura del Backend Node.js en AWS
* Amplify Hosting compila y sirve el frontend estático (`frontend/dist/`), pero **no** levanta un proceso Node.js HTTP permanente standalone.
* `backend/src/app.js` ya separa `createRequestHandler()`, por lo que la migración del backend requiere únicamente:
  1. Agregar un adaptador liviano para **AWS Lambda** (Function URL / API Gateway o Amplify Function) equivalente al actual `backend/api/index.js` de Vercel.
  2. Configurar **reintentos / timeouts tolerantes** en `backend/src/db/pool.js` para absorber los pocos segundos de *cold start* cuando PostgreSQL serverless despierta tras 5 minutos de inactividad.
  3. Permitir en **CORS** tanto el dominio web de Amplify como el origen de la aplicación de escritorio **Electron** (`file://` / `null`).
  4. Mantener **el Modo Desarrollador (`import.meta.env.DEV`) 100 % excluido** de builds de Producción (`dist/` sin chunks dev).

### 4.3. Base de Datos y Entornos
* El plan Basic ofrece hasta **2 backends** con PostgreSQL 17 (`1 GB` cada uno), permitiendo mantener separación clara entre entornos (`develop` / `main`) o continuar con la estrategia de schemas `DB_SCHEMA` (`dev`, `develop`, `public`) según convenga.
* Aplicar `backend/sql/001_world_atlas.sql` y ejecutar `backend/scripts/seed-world.js` sobre la nueva instancia PostgreSQL de AWS antes de conectar el frontend.
* Recordar que, al igual que Supabase Free, el plan Basic pausa el backend tras **7 días de inactividad** completa.

### 4.4. Variables Sensibles y Archivos Excluidos de Git
* **Nunca** subir `.env`, `.env.local`, claves privadas (`SUPABASE_SECRET_KEY`, credenciales PostgreSQL, llaves AWS) ni artefactos generados (`node_modules/`, `dist/`, `PC-PORTABLE/`, `PC-INSTALADOR/`).
* Mantener `backend/.env.example` como única plantilla versionada y cargar los valores reales exclusivamente en las **Variables de Entorno / Secrets de AWS Amplify**.

### 4.5. Ejecutable de PC (`Electron`)
* Mantener `frontend/node_modules` independiente (sin hoisting de workspaces que rompa la ruta `node_modules/.bin/electron-builder.cmd` en `build-installer.mjs`).
* Al compilar el `.exe` de producción, inyectar la URL HTTPS pública del backend en AWS (`VITE_API_BASE_URL` / configuración Amplify).
* Al hacer el rebranding completo a **Kimawen**, actualizar nombres visibles en `frontend/scripts/build-exe.mjs`, `frontend/electron-builder.json`, `frontend/index.html`, `package.json` y `skills/generar-ejecutable-pc/SKILL.md`, conservando compatibilidad de lectura (*fallback*) con claves locales previas (`kymos_*` / `kymos-map-v1`) para no perder mapas ni partidas de prueba.

---

## 5. Hoja de Ruta Sugerida para Ejecutar la Migración

1. **Fase 0 — Repositorio unificado `Kimawen` *(en curso)*:** crear `C:\Users\Users\Desktop\Repositorios\Kimawen` limpio (sin `.env` ni secretos) y subirlo a `https://github.com/Rodrigo-Emca/Kimawen` con ramas `main` y `develop`. Dejar `Kymos-Frontend` y `Kymos-Backend` archivados como respaldo histórico.
2. **Fase 1 — Alta de cuenta AWS:** registrar AWS con el Gmail dedicado de Kimawen, activar 2FA/MFA y crear alerta en AWS Budgets.
3. **Fase 2 — Amplify Hosting (Frontend):** conectar `Rodrigo-Emca/Kimawen` (monorepo `appRoot: frontend`) para `main` y `develop`, validando build limpio (`dist_dev_files = 0`).
4. **Fase 3 — PostgreSQL 17 + Backend en AWS:** aprovisionar PostgreSQL 17 en Amplify, migrar `001_world_atlas.sql` + seed, y desplegar `backend/` con adaptador Lambda + pruebas de `/api/health` y `/api/world`.
5. **Fase 4 — Rebranding completo a `Kimawen`:** actualizar identidad visual, título, `package.json`, `skills/` y nombres de instaladores PC.
6. **Fase 5 — Nuevas features sobre AWS:** retomar `T-002` / `T-004` (Login Google/Email con Amazon Cognito) y `T-003` / `T-005` / `T-007` (tablas `players`/`saves`, guardado en nube y unicidad global de nombres).
