import { createDatabaseConnector } from '@aws-amplifygen3/db-js';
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

class AmplifyManagedPool {
  constructor() {
    this._pool = null;
    this._poolPromise = null;
  }

  async _ensurePool() {
    if (this._pool) return this._pool;
    if (!this._poolPromise) {
      this._poolPromise = (async () => {
        const connector = createDatabaseConnector();
        const pgConfig = await connector.pgConfig();
        const pool = new Pool({
          ...pgConfig,
          connectionTimeoutMillis: Math.max(pgConfig.connectionTimeoutMillis ?? 15_000, 25_000),
        });
        this._pool = pool;
        return pool;
      })().catch((err) => {
        this._poolPromise = null;
        throw err;
      });
    }
    return this._poolPromise;
  }

  async query(...args) {
    const pool = await this._ensurePool();
    return pool.query(...args);
  }

  async connect() {
    const pool = await this._ensurePool();
    return pool.connect();
  }

  async end() {
    if (this._pool) {
      const toClose = this._pool;
      this._pool = null;
      this._poolPromise = null;
      await toClose.end();
    }
  }
}

export function createDbPool(config) {
  if (!config?.database?.configured) {
    return null;
  }

  if (config.database.pgFields) {
    return new Pool({
      ...config.database.pgFields,
      max: 5,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 25_000,
    });
  }

  if (config.database.amplifyManaged) {
    return new AmplifyManagedPool();
  }

  if (!config.database.url) {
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
let sharedPoolKey = null;

export function getSharedDbPool(config) {
  if (!config?.database?.configured) {
    return null;
  }
  const key = config.database.amplifyManaged
    ? `amplify:${process.env.AMPLIFY_BACKEND_BRANCH_ARN ?? ''}:${process.env.AMPLIFY_DATABASE_HOST ?? ''}`
    : config.database.url;
  if (!key) {
    return null;
  }
  if (!sharedPool || sharedPoolKey !== key) {
    sharedPool = createDbPool(config);
    sharedPoolKey = key;
  }
  return sharedPool;
}

export async function closeSharedDbPool() {
  if (sharedPool) {
    const toClose = sharedPool;
    sharedPool = null;
    sharedPoolKey = null;
    await toClose.end();
  }
}
