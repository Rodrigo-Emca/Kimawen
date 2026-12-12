# Arquitectura Modular — Kymos Backend

Esta guía establece cómo organizamos **Kymos-Backend** para mantener archivos pequeños, desacoplados y fáciles de corregir o ampliar conforme crezca el juego.

## Principios Fundamentales

1. **Una sola responsabilidad por archivo:** cada módulo cumple una tarea específica (ej. cargar `.env`, responder JSON, enrutar, validar un dominio, consultar BD).
2. **Archivos pequeños y quirúrgicos:** apuntar a **~30–180 líneas por archivo**. Si un archivo supera ~200 líneas o mezcla HTTP con lógica de negocio o SQL, se separa en `*.routes.js`, `*.service.js` y `*.repository.js`.
3. **Dominio independiente de HTTP y de la BD:** los servicios de negocio reciben repositorios inyectados; así `npm test` corre en milisegundos sin tocar Supabase ni levantar bases externas.
4. **Flujo de dependencias unidireccional (sin ciclos):**
   ```text
   index.js ─▶ app.js ─▶ modules/<dominio>/*.routes.js ─▶ *.service.js ─▶ *.repository.js ─▶ db/
                     └─▶ http/ (router, cors, responses) & config/
   ```

---

## Mapa de Carpetas (`src/`)

```text
src/
├── index.js                         # Arranque del servidor HTTP (~12 líneas)
├── app.js                           # Ensambla Router, CORS, manejo de errores y módulos
├── config/
│   ├── env.js                       # Parser liviano de .env sin dependencias
│   └── index.js                     # loadConfig() (puerto, CORS, Supabase, DB_SCHEMA, versión)
├── http/
│   ├── cors.js                      # Cabeceras CORS (incl. PATCH) y manejo de OPTIONS
│   ├── responses.js                 # Helpers sendJson(), sendError(), readJsonBody()
│   └── router.js                    # Enrutador modular por método + parámetros (:id)
├── db/
│   └── pool.js                      # Pool PostgreSQL (pg) con TLS y qualifyTable(schema, table)
└── modules/                         # Módulos verticales de negocio (uno por dominio)
    ├── health/
    │   └── health.routes.js         # GET /, GET /api/health
    ├── world/
    │   ├── world.travel.js          # Motor puro Dijkstra de distancias en km y tarifas base
    │   ├── world.repository.js      # PostgresWorldRepository (DB_SCHEMA) + MemoryWorldRepository
    │   ├── world.service.js         # Reglas de negocio (scope dev/playable, validaciones)
    │   └── world.routes.js          # Endpoints /api/world, /routes, /travel/quote, /discovery
    └── (futuro: auth/, players/, saves/, farm/, quests/, economy/)
```

---

## Patrón para cada nuevo módulo en `src/modules/<dominio>/`

Cuando agreguemos una nueva capacidad (por ejemplo `saves` o `farm`), la dividimos en archivos cortos dentro de su carpeta:

| Archivo | Responsabilidad |
| :--- | :--- |
| `<dominio>.routes.js` | Registra rutas en `Router`, lee body/params y delega al servicio. |
| `<dominio>.service.js` | Reglas de negocio puras, validaciones y control de conflictos (sin HTTP ni SQL). |
| `<dominio>.repository.js` | Consultas SQL parametrizadas contra PostgreSQL respetando `DB_SCHEMA`. |
| `tests/<dominio>.test.js` | Tests unitarios del servicio + tests HTTP de integración en memoria. |
