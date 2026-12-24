import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

const API_PREFIX = '/__dev/audio';
const ALLOWED_AUDIO_EXTS = new Set(['.ogg', '.mp3', '.wav', '.m4a', '.webm']);

function readJsonBody(req) {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks = [];
    let total = 0;
    const maxBytes = 256 * 1024;

    req.on('data', (chunk) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      total += buf.length;
      if (total > maxBytes) {
        rejectPromise(new Error('El payload de manifest.json supera el máximo permitido (256 KB).'));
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

function scanAudioFiles(audioDir) {
  if (!existsSync(audioDir)) return [];
  const results = [];

  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const ext = extname(entry.name).toLowerCase();
        if (ALLOWED_AUDIO_EXTS.has(ext)) {
          const rel = relative(audioDir, fullPath).replace(/\\/g, '/');
          const sizeBytes = statSync(fullPath).size;
          results.push({
            path: rel,
            sizeKb: Math.round((sizeBytes / 1024) * 10) / 10,
          });
        }
      }
    }
  };

  walk(audioDir);
  results.sort((a, b) => a.path.localeCompare(b.path));
  return results;
}

function sanitizeManifestPayload(raw) {
  if (!raw || typeof raw !== 'object') {
    return { error: 'Objeto manifest inválido.' };
  }
  const tracks = {};
  if (raw.tracks && typeof raw.tracks === 'object' && !Array.isArray(raw.tracks)) {
    for (const [k, v] of Object.entries(raw.tracks)) {
      if (typeof v !== 'string') continue;
      const trimmed = v.trim().replace(/^\/+/, '');
      if (!trimmed) continue;
      if (trimmed.includes('..') || /^https?:\/\//i.test(trimmed)) {
        return { error: `Ruta inválida en manifest para "${k}": "${trimmed}".` };
      }
      tracks[k] = trimmed;
    }
  }

  const credits = [];
  if (Array.isArray(raw.credits)) {
    for (const item of raw.credits) {
      if (typeof item === 'string' && item.trim()) {
        credits.push(item.trim());
      }
    }
  }

  return {
    manifest: {
      version: 1,
      tracks,
      credits,
    },
  };
}

/**
 * Plugin EXCLUSIVO de desarrollo de Vite (`npm run dev`):
 * lee/escanea `public/audio/` y guarda `public/audio/manifest.json` directamente en disco.
 * Nunca se incluye en compilaciones de Producción (`vite build`).
 */
export function createDevAudioPlugin(audioDir) {
  const manifestPath = join(audioDir, 'manifest.json');

  return {
    name: 'kimawen-dev-audio-fs',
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
            let manifest = { version: 1, tracks: {}, credits: [] };
            if (existsSync(manifestPath)) {
              const parsed = JSON.parse(readFileSync(manifestPath, 'utf8'));
              const sanitized = sanitizeManifestPayload(parsed);
              if (sanitized.manifest) manifest = sanitized.manifest;
            }
            const files = scanAudioFiles(audioDir);
            sendJson(res, 200, { ok: true, manifest, files });
            return;
          }

          if (method === 'PUT') {
            const body = await readJsonBody(req);
            const sanitized = sanitizeManifestPayload(body?.manifest);
            if (sanitized.error) {
              sendJson(res, 400, { ok: false, error: sanitized.error });
              return;
            }
            if (!existsSync(audioDir)) {
              mkdirSync(audioDir, { recursive: true });
            }
            writeFileSync(manifestPath, JSON.stringify(sanitized.manifest, null, 2) + '\n', 'utf8');
            const files = scanAudioFiles(audioDir);
            sendJson(res, 200, { ok: true, manifest: sanitized.manifest, files });
            return;
          }

          sendJson(res, 405, { ok: false, error: 'Método HTTP no permitido.' });
        } catch (err) {
          sendJson(res, 500, {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : 'Error interno al gestionar public/audio/manifest.json.',
          });
        }
      });
    },
  };
}
