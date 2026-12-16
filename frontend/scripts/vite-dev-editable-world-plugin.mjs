import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const API_PREFIX = '/__dev/editable-world';
const EXPECTED_SCHEMA = 'kimawen-editable-world-v1';

function readJsonBody(req) {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks = [];
    let total = 0;
    const maxBytes = 25 * 1024 * 1024;

    req.on('data', (chunk) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      total += buf.length;
      if (total > maxBytes) {
        rejectPromise(new Error('El payload del mapa editable supera el máximo permitido (25 MB).'));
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

/**
 * Plugin aislado de desarrollo de Vite para `/mapamundieditable`:
 * 1) Reescribe `/mapamundieditable` -> `/mapamundieditable.html`
 * 2) Expone GET/PUT `/__dev/editable-world` apuntando a `public/world-editable/editable-world.json`
 *    sin tocar en ningún momento `public/world/world-atlas.json`.
 */
export function createEditableWorldPlugin(editableWorldPath) {
  return {
    name: 'kimawen-dev-editable-world',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '';
        const [pathname, query] = rawUrl.split('?');

        if (pathname === '/mapamundieditable' || pathname === '/mapamundieditable/') {
          res.statusCode = 302;
          res.setHeader('Location', '/#dev-world');
          res.end();
          return;
        }

        if (pathname !== API_PREFIX) {
          next();
          return;
        }

        const method = (req.method ?? 'GET').toUpperCase();

        try {
          if (method === 'GET') {
            if (!existsSync(editableWorldPath)) {
              sendJson(res, 404, { ok: false, error: 'editable-world.json no encontrado.' });
              return;
            }
            const raw = readFileSync(editableWorldPath, 'utf8');
            const doc = JSON.parse(raw);
            sendJson(res, 200, { ok: true, doc });
            return;
          }

          if (method === 'PUT') {
            const body = await readJsonBody(req);
            const doc = body?.doc;
            if (!doc || typeof doc !== 'object' || doc.schemaVersion !== EXPECTED_SCHEMA) {
              sendJson(res, 400, { ok: false, error: `schemaVersion inválido (esperado "${EXPECTED_SCHEMA}").` });
              return;
            }
            const toSave = {
              ...doc,
              updatedAt: new Date().toISOString(),
            };
            mkdirSync(dirname(editableWorldPath), { recursive: true });
            writeFileSync(editableWorldPath, JSON.stringify(toSave), 'utf8');
            sendJson(res, 200, { ok: true, updatedAt: toSave.updatedAt });
            return;
          }

          sendJson(res, 405, { ok: false, error: 'Método HTTP no permitido.' });
        } catch (err) {
          sendJson(res, 500, {
            ok: false,
            error: err instanceof Error ? err.message : 'Error interno al procesar editable-world.json.',
          });
        }
      });
    },
  };
}
