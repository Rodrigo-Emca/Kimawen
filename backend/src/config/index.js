import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BACKEND_ROOT, parseEnvFile } from './env.js';

export { parseEnvFile };

function readPackageVersion() {
  try {
    const raw = readFileSync(resolve(BACKEND_ROOT, 'package.json'), 'utf8');
    const pkg = JSON.parse(raw);
    return typeof pkg.version === 'string' && pkg.version.trim() ? pkg.version.trim() : '0.1.0';
  } catch {
    return '0.1.0';
  }
}

export function loadConfig(env = process.env, { loadDotEnv = true } = {}) {
  const fileEnv = loadDotEnv ? parseEnvFile() : {};
  const merged = { ...fileEnv, ...env };

  const parsedPort = Number.parseInt(merged.PORT ?? '3001', 10);
  const port = Number.isInteger(parsedPort) && parsedPort >= 0 && parsedPort <= 65535 ? parsedPort : 3001;

  const supabaseUrl = merged.SUPABASE_URL?.trim() || '';
  const supabasePublishableKey = merged.SUPABASE_PUBLISHABLE_KEY?.trim() || '';
  const supabaseSecretKey = merged.SUPABASE_SECRET_KEY?.trim() || '';
  const databaseUrl = merged.DATABASE_URL?.trim() || '';
  const amplifyDatabaseHost = merged.AMPLIFY_DATABASE_HOST?.trim() || '';
  const amplifyBackendBranchArn = merged.AMPLIFY_BACKEND_BRANCH_ARN?.trim() || '';
  const amplifyBackendUrl = merged.AMPLIFY_BACKEND_URL?.trim() || '';
  const amplifyPublishableKey = merged.AMPLIFY_BACKEND_PUBLISHABLE_KEY?.trim() || '';
  const amplifyManaged = Boolean(amplifyDatabaseHost || amplifyBackendBranchArn);
  const dbSchema = merged.DB_SCHEMA?.trim() || (amplifyManaged ? 'public' : 'dev');

  return {
    nodeEnv: merged.NODE_ENV?.trim() || 'development',
    serviceName: 'kimawen-backend',
    version: readPackageVersion(),
    host: merged.HOST?.trim() || '127.0.0.1',
    port,
    corsOrigin: merged.CORS_ORIGIN?.trim() || '*',
    amplifyAuth: {
      backendUrl: amplifyBackendUrl,
      publishableKey: amplifyPublishableKey,
      configured: Boolean(amplifyBackendUrl && amplifyPublishableKey),
    },
    supabase: {
      url: supabaseUrl,
      publishableKey: supabasePublishableKey,
      secretKey: supabaseSecretKey,
      configured: Boolean(supabaseUrl && supabaseSecretKey),
    },
    database: {
      url: databaseUrl,
      schema: dbSchema,
      amplifyManaged,
      configured: Boolean(databaseUrl || amplifyManaged),
    },
  };
}
