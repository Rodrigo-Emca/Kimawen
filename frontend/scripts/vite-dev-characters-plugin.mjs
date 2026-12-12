import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const API_PREFIX = '/__dev/characters';
const STAT_KEYS = [
  'fuerza',
  'agilidad',
  'inteligencia',
  'resistencia',
  'destreza',
  'carisma',
  'suerte',
  'energia',
];
const STAT_BUDGET = 25;
const MIN_STAT = 1;
const MAX_STAT = 6;

function readJsonBody(req) {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks = [];
    let total = 0;
    const maxBytes = 1024 * 1024;

    req.on('data', (chunk) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      total += buf.length;
      if (total > maxBytes) {
        rejectPromise(new Error('El payload de personajes supera el máximo permitido (1 MB).'));
        req.destroy();
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolvePromise(text ? JSON.parse(text) : null);
      } catch (err) {
        rejectPromise(err);
      }
    });
    req.on('error', rejectPromise);
  });
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function validateCharactersPayload(characters) {
  if (!Array.isArray(characters) || characters.length === 0) {
    return 'El catálogo debe contener al menos un personaje.';
  }
  const seenIds = new Set();
  for (const entry of characters) {
    if (!entry || typeof entry !== 'object') {
      return 'Entrada de personaje inválida.';
    }
    if (typeof entry.id !== 'string' || !entry.id.trim()) {
      return 'Cada personaje debe tener un id válido.';
    }
    if (seenIds.has(entry.id)) {
      return `ID duplicado en el catálogo: "${entry.id}".`;
    }
    seenIds.add(entry.id);

    if (typeof entry.latinName !== 'string' || !entry.latinName.trim()) {
      return `El personaje "${entry.id}" requiere un nombre en latín.`;
    }
    if (typeof entry.commonName !== 'string' || !entry.commonName.trim()) {
      return `El personaje "${entry.id}" requiere un nombre común.`;
    }
    if (!entry.baseStats || typeof entry.baseStats !== 'object') {
      return `El personaje "${entry.id}" no tiene bloque baseStats.`;
    }

    let sum = 0;
    for (const key of STAT_KEYS) {
      const val = entry.baseStats[key];
      if (!Number.isInteger(val) || val < MIN_STAT || val > MAX_STAT) {
        return `Stat "${key}" inválido en "${entry.latinName}" (debe ser entero entre ${MIN_STAT} y ${MAX_STAT}).`;
      }
      sum += val;
    }
    if (sum !== STAT_BUDGET) {
      return `Los stats de "${entry.latinName}" suman ${sum} puntos y deben sumar exactamente ${STAT_BUDGET}.`;
    }
  }
  return null;
}

/**
 * Plugin EXCLUSIVO de desarrollo de Vite (`npm run dev`):
 * lee y guarda cambios del catálogo de personajes y stats directamente en
 * `src/core/characters/catalog-data.json`. Nunca se incluye en `vite build`.
 */
export function createDevCharactersPlugin(catalogFilePath) {
  return {
    name: 'kimawen-dev-characters-fs',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '';
        const pathname = rawUrl.split('?')[0];
        if (pathname !== API_PREFIX) {
          next();
          return;
        }

        const method = (req.method ?? 'GET').toUpperCase();

        try {
          if (method === 'GET') {
            if (!existsSync(catalogFilePath)) {
              sendJson(res, 404, { ok: false, error: 'catalog-data.json no encontrado.' });
              return;
            }
            const raw = readFileSync(catalogFilePath, 'utf8');
            const characters = JSON.parse(raw);
            sendJson(res, 200, { ok: true, characters });
            return;
          }

          if (method === 'PUT') {
            const body = await readJsonBody(req);
            const characters = body?.characters;
            const validationError = validateCharactersPayload(characters);
            if (validationError) {
              sendJson(res, 400, { ok: false, error: validationError });
              return;
            }

            writeFileSync(catalogFilePath, JSON.stringify(characters, null, 2) + '\n', 'utf8');
            sendJson(res, 200, { ok: true, characters });
            return;
          }

          sendJson(res, 405, { ok: false, error: 'Método HTTP no permitido.' });
        } catch (err) {
          sendJson(res, 500, {
            ok: false,
            error: err instanceof Error ? err.message : 'Error interno al guardar personajes.',
          });
        }
      });
    },
  };
}
