import pg from 'pg';

const { Pool } = pg;

const SCHEMA_NAME_PATTERN = /^[a-z_][a-z0-9_]*$/;

export function assertSafeSchema(schema) {
  const clean = typeof schema === 'string' ? schema.trim() : '';
  if (!SCHEMA_NAME_PATTERN.test(clean)) {
    throw new Error(`Nombre de schema PostgreSQL inválido: "${schema}".`);
  }
  return clean;
}

export function qualifyTable(schema, tableName) {
  const safeSchema = assertSafeSchema(schema);
  const safeTable = assertSafeSchema(tableName);
  return `"${safeSchema}"."${safeTable}"`;
}

export function createDbPool(config) {
  if (!config?.database?.configured || !config.database.url) {
    return null;
  }

  const isLocalHost =
    config.database.url.includes('localhost') || config.database.url.includes('127.0.0.1');

  return new Pool({
    connectionString: config.database.url,
    max: 5,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 12_000,
    ssl: isLocalHost ? false : { rejectUnauthorized: false },
  });
}

let sharedPool = null;
let sharedPoolUrl = null;

export function getSharedDbPool(config) {
  if (!config?.database?.configured || !config.database.url) {
    return null;
  }
  if (!sharedPool || sharedPoolUrl !== config.database.url) {
    sharedPool = createDbPool(config);
    sharedPoolUrl = config.database.url;
  }
  return sharedPool;
}

export async function closeSharedDbPool() {
  if (sharedPool) {
    const toClose = sharedPool;
    sharedPool = null;
    sharedPoolUrl = null;
    await toClose.end();
  }
}
