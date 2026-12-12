# Mejoras Futuras e Issues — Kymos Backend

Registro vivo del backlog y seguimiento de mejoras técnicas, funcionales e issues de **Kymos-Backend**. Sigue la estructura de 3 secciones definida en la skill `crear-documentacion`.

## Resumen rápido

| # | Título | Tipo | Estado |
| :-: | :--- | :--- | :--- |
| 01 | Conectar pool PostgreSQL de Supabase y primeras tablas de Kymos | Mejora | No realizada |
| 02 | Tipado estricto con TypeScript y contratos compartidos con `Kymos-Frontend` | Mejora | No realizada |
| 03 | Autenticación y perfiles de jugador | Mejora | No realizada |
| 04 | Capa en tiempo real (WebSockets) para sincronización multijugador | Mejora | No realizada |
| 05 | Módulos de dominio de Kymos (granja, microeconomía, eventos estacionales y libro de misiones) | Mejora | No realizada |
| 06 | Variables de entorno (`.env.example`), logging estructurado y rate limiting | Mejora | No realizada |

---

### 01 - Conectar pool PostgreSQL de Supabase y primeras tablas de Kymos

- **Tipo:** Mejora
- **Prioridad:** Alta
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
La conectividad con Supabase (Auth, Data API y Session Pooler IPv4) ya fue verificada en `.env`, pero `Kymos-Backend` todavía no tiene driver `pg` ni migraciones SQL para las tablas iniciales (`players`, `saves`) separadas por `DB_SCHEMA`.

#### 2. Solución / Desarrollo propuesto
Agregar cliente PostgreSQL (`pg`) configurado contra `DATABASE_URL` y `DB_SCHEMA` (`dev` / `develop` / `public`), crear las primeras migraciones SQL en `supabase/migrations/` y exponer un healthcheck extendido con `SELECT NOW()`.

#### 3. Test / Criterio de verificación
Tests unitarios con repositorios en memoria bajo `npm test` y verificación de lectura/escritura real contra el schema `dev` de Supabase.

---

### 02 - Tipado estricto con TypeScript y contratos compartidos con `Kymos-Frontend`

- **Tipo:** Mejora
- **Prioridad:** Media
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
La base `v0.1.0` usa Node ESM puro sin dependencias para arrancar de inmediato, mientras que `Kymos-Frontend` utiliza TypeScript estricto. Al crecer los DTOs y endpoints, conviene unificar tipado estático en ambos repositorios.

#### 2. Solución / Desarrollo propuesto
Incorporar `typescript`, `@types/node` y un pipeline `tsc` + validación de esquemas en tiempo de ejecución para los contratos de API.

#### 3. Test / Criterio de verificación
Compilación `npm run build` sin errores y ejecución completa de la suite `npm test`.

---

### 03 - Autenticación y perfiles de jugador

- **Tipo:** Mejora
- **Prioridad:** Media
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
Para guardar progreso de mundo, inventario, granja y récords asociados a una cuenta real, los jugadores necesitan identidad segura más allá de un `playerName` libre.

#### 2. Solución / Desarrollo propuesto
Implementar registro/login con contraseñas hasheadas (`scrypt`/`argon2`), tokens de sesión y perfil persistente de jugador.

#### 3. Test / Criterio de verificación
Pruebas automatizadas cubriendo registro, login válido/inválido, protección de rutas privadas y expiración de sesión.

---

### 04 - Capa en tiempo real (WebSockets) para sincronización multijugador

- **Tipo:** Mejora
- **Prioridad:** Media
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
La visión de Kymos contempla escalar a funciones multijugador sobre una arquitectura cliente-servidor desacoplada, donde HTTP REST no es suficiente para sincronizar posiciones o eventos en vivo.

#### 2. Solución / Desarrollo propuesto
Agregar un servidor WebSocket desacoplado por salas/regiones con protocolo versionado (`vX.Y`) y validación autoritativa de acciones del jugador.

#### 3. Test / Criterio de verificación
Pruebas automatizadas simulando dos clientes conectados a una misma sala recibiendo actualizaciones de estado coherentes.

---

### 05 - Módulos de dominio de Kymos (granja, microeconomía, eventos estacionales y libro de misiones)

- **Tipo:** Mejora
- **Prioridad:** Alta
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
Una vez definido el *Vertical Slice* de Kymos, el servidor deberá gestionar de forma modular cultivos, economía interna, calendario estacional y progreso del libro de tareas y misiones literarias.

#### 2. Solución / Desarrollo propuesto
Crear módulos independientes (`src/modules/farm`, `src/modules/economy`, `src/modules/quests`, `src/modules/seasons`) con endpoints REST/eventos claros y tests por dominio.

#### 3. Test / Criterio de verificación
Tests unitarios por módulo validando reglas de negocio (cosecha, comercio justo, avance de misiones) sin depender de HTTP.

---

### 06 - Variables de entorno (`.env.example`), logging estructurado y rate limiting

- **Tipo:** Mejora
- **Prioridad:** Baja
- **Estado:** No realizada

#### 1. Problema / Mejora que dispara este desarrollo
Antes de exponer `Kymos-Backend` a internet o pruebas con jugadores externos, hace falta estandarizar la configuración por entorno y proteger los endpoints públicos.

#### 2. Solución / Desarrollo propuesto
Documentar `.env.example`, añadir logging estructurado por request y aplicar limitación de tasa básica en rutas `POST`.

#### 3. Test / Criterio de verificación
Pruebas verificando respuesta `429 Too Many Requests` al exceder el umbral y arranque correcto con variables personalizadas.
