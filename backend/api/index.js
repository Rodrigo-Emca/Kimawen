import { createRequestHandler } from '../src/app.js';
import { loadConfig } from '../src/config/index.js';

/**
 * Punto de entrada Serverless para Vercel (`vercel.json` redirige todas las rutas aquí).
 * Reutiliza íntegramente el Router modular de `src/app.js` sin afectar `npm start` local.
 */
const config = loadConfig(process.env, { loadDotEnv: false });
const handler = createRequestHandler({ config });

export default function vercelHandler(req, res) {
  return handler(req, res);
}
