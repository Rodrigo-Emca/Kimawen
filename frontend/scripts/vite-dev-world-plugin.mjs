import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const API_PREFIX = '/__dev/world';
const EXPECTED_SCHEMA = 'kimawen-world-atlas-v1';
const ACCEPTED_SCHEMAS = new Set([EXPECTED_SCHEMA, 'kymos-world-atlas-v1']);

function readJsonBody(req) {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks = [];
    let total = 0;
    const maxBytes = 5 * 1024 * 1024;

    req.on('data', (chunk) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      total += buf.length;
      if (total > maxBytes) {
        rejectPromise(new Error('El payload del atlas supera el máximo permitido (5 MB).'));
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

function validateAtlasPayload(atlas) {
  if (!atlas || typeof atlas !== 'object') {
    return 'El payload del atlas es inválido.';
  }
  if (!ACCEPTED_SCHEMAS.has(atlas.schemaVersion)) {
    return `schemaVersion inválido (esperado "${EXPECTED_SCHEMA}").`;
  }
  if (!atlas.world || typeof atlas.world.name !== 'string' || !atlas.world.name.trim()) {
    return 'El mundo debe tener un nombre válido.';
  }
  if (!Array.isArray(atlas.regions) || !Array.isArray(atlas.settlements)) {
    return 'El atlas debe incluir arreglos de regiones y asentamientos.';
  }
  return null;
}

/**
 * Plugin EXCLUSIVO de desarrollo de Vite (`npm run dev`):
 * lee y guarda cambios del Atlas del Mundo directamente en
 * `public/world/world-atlas.json`. Nunca se incluye en `vite build`.
 */
export function createDevWorldPlugin(atlasFilePath) {
  return {
    name: 'kimawen-dev-world-fs',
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
            if (!existsSync(atlasFilePath)) {
              sendJson(res, 404, { ok: false, error: 'world-atlas.json no encontrado.' });
              return;
            }
            const raw = readFileSync(atlasFilePath, 'utf8');
            const atlas = JSON.parse(raw);
            sendJson(res, 200, { ok: true, atlas });
            return;
          }

          if (method === 'PUT') {
            const body = await readJsonBody(req);
            const atlas = body?.atlas;
            const validationError = validateAtlasPayload(atlas);
            if (validationError) {
              sendJson(res, 400, { ok: false, error: validationError });
              return;
            }

            const toSave = {
              ...atlas,
              updatedAt: new Date().toISOString(),
            };
            mkdirSync(dirname(atlasFilePath), { recursive: true });
            writeFileSync(atlasFilePath, JSON.stringify(toSave, null, 2) + '\n', 'utf8');
            sendJson(res, 200, { ok: true, atlas: toSave });
            return;
          }

          sendJson(res, 405, { ok: false, error: 'Método HTTP no permitido.' });
        } catch (err) {
          sendJson(res, 500, {
            ok: false,
            error: err instanceof Error ? err.message : 'Error interno al guardar el atlas.',
          });
        }
      });
    },
  };
}
