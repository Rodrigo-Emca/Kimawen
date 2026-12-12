import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';

const API_PREFIX = '/__dev/maps';
const INDEX_FILENAME = 'index.json';

function slugifyMapName(name) {
  const normalized = String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'mapa-kimawen';
}

function toSummary(map, filename) {
  return {
    id: map.id,
    name: String(map.name ?? '').trim() || 'Mapa sin nombre',
    width: map.width,
    height: map.height,
    objectCount: Array.isArray(map.objects) ? map.objects.length : 0,
    createdAt: typeof map.createdAt === 'string' ? map.createdAt : new Date().toISOString(),
    updatedAt: typeof map.updatedAt === 'string' ? map.updatedAt : new Date().toISOString(),
    filename,
  };
}

function readAllMapRecords(mapsDir) {
  if (!existsSync(mapsDir)) return [];
  const entries = readdirSync(mapsDir, { withFileTypes: true });
  const records = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const file = basename(entry.name);
    if (!file.endsWith('.json') || file === INDEX_FILENAME) continue;
    try {
      const raw = readFileSync(resolve(mapsDir, file), 'utf8');
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        typeof parsed === 'object' &&
        (parsed.formatVersion === 'kimawen-map-v1' || parsed.formatVersion === 'kymos-map-v1') &&
        typeof parsed.id === 'string' &&
        parsed.id.trim()
      ) {
        records.push({ filename: file, map: parsed, summary: toSummary(parsed, file) });
      }
    } catch {
      // Ignoramos archivos JSON no válidos o ajenos al formato de mapa
    }
  }

  records.sort((a, b) => b.summary.updatedAt.localeCompare(a.summary.updatedAt));
  return records;
}

function syncIndexManifest(mapsDir) {
  mkdirSync(mapsDir, { recursive: true });
  const records = readAllMapRecords(mapsDir);
  const manifest = {
    formatVersion: 'kimawen-maps-index-v1',
    updatedAt: new Date().toISOString(),
    maps: records.map((r) => r.summary),
  };
  writeFileSync(resolve(mapsDir, INDEX_FILENAME), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return records;
}

function chooseFilename(mapsDir, mapId, mapName, existingRecords) {
  const baseSlug = slugifyMapName(mapName);
  const usedByOther = new Set(
    existingRecords.filter((r) => r.map.id !== mapId).map((r) => r.filename)
  );

  let candidate = `${baseSlug}.json`;
  let suffix = 2;
  while (usedByOther.has(candidate)) {
    candidate = `${baseSlug}-${suffix}.json`;
    suffix += 1;
  }
  return candidate;
}

function readJsonBody(req) {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks = [];
    let total = 0;
    const maxBytes = 8 * 1024 * 1024;

    req.on('data', (chunk) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      total += buf.length;
      if (total > maxBytes) {
        rejectPromise(new Error('El archivo de mapa excede el tamaño máximo permitido (8 MB).'));
        req.destroy();
        return;
      }
      chunks.push(buf);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolvePromise(JSON.parse(text));
      } catch {
        rejectPromise(new Error('Cuerpo JSON inválido.'));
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
 * Plugin EXCLUSIVO de Vite dev server (`configureServer`, jamás compilado en Producción):
 * persiste los mapas creados/editados directamente como archivos `.json` en `public/maps/`.
 */
export function createDevMapsPlugin(mapsDir = resolve(process.cwd(), 'public', 'maps')) {
  return {
    name: 'kimawen-dev-maps-disk-sync',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '';
        if (!rawUrl.startsWith(API_PREFIX)) {
          next();
          return;
        }

        const url = new URL(rawUrl, 'http://localhost');
        const pathname = url.pathname;
        const method = (req.method ?? 'GET').toUpperCase();

        try {
          mkdirSync(mapsDir, { recursive: true });

          // GET /__dev/maps -> lista todos los mapas guardados en public/maps/
          if (pathname === API_PREFIX && method === 'GET') {
            const records = readAllMapRecords(mapsDir);
            sendJson(res, 200, { ok: true, maps: records.map((r) => r.summary) });
            return;
          }

          // /__dev/maps/:id
          if (pathname.startsWith(`${API_PREFIX}/`)) {
            const id = decodeURIComponent(pathname.slice(API_PREFIX.length + 1)).trim();
            if (!id || id.includes('/') || id.includes('\\') || id.includes('..')) {
              sendJson(res, 400, { ok: false, error: 'Identificador de mapa inválido.' });
              return;
            }

            if (method === 'GET') {
              const records = readAllMapRecords(mapsDir);
              const found = records.find((r) => r.map.id === id);
              if (!found) {
                sendJson(res, 404, { ok: false, error: 'Mapa no encontrado en public/maps/.' });
                return;
              }
              sendJson(res, 200, {
                ok: true,
                map: found.map,
                summary: found.summary,
                filename: found.filename,
              });
              return;
            }

            if (method === 'PUT') {
              const body = await readJsonBody(req);
              if (
                !body ||
                typeof body !== 'object' ||
                (body.formatVersion !== 'kimawen-map-v1' && body.formatVersion !== 'kymos-map-v1') ||
                typeof body.name !== 'string' ||
                !body.name.trim()
              ) {
                sendJson(res, 400, { ok: false, error: 'Documento de mapa kimawen-map-v1 inválido.' });
                return;
              }

              const existingRecords = readAllMapRecords(mapsDir);
              const previous = existingRecords.find((r) => r.map.id === id);
              const mapToSave = {
                ...body,
                id,
                name: body.name.trim(),
                updatedAt: typeof body.updatedAt === 'string' ? body.updatedAt : new Date().toISOString(),
              };

              const targetFilename = chooseFilename(mapsDir, id, mapToSave.name, existingRecords);
              const targetPath = resolve(mapsDir, targetFilename);
              writeFileSync(targetPath, JSON.stringify(mapToSave, null, 2) + '\n', 'utf8');

              // Si cambió el nombre del archivo (por renombrado), eliminamos el archivo viejo
              if (previous && previous.filename !== targetFilename) {
                const oldPath = resolve(mapsDir, previous.filename);
                if (existsSync(oldPath)) {
                  unlinkSync(oldPath);
                }
              }

              syncIndexManifest(mapsDir);
              sendJson(res, 200, {
                ok: true,
                map: mapToSave,
                summary: toSummary(mapToSave, targetFilename),
                filename: targetFilename,
              });
              return;
            }

            if (method === 'DELETE') {
              const existingRecords = readAllMapRecords(mapsDir);
              const target = existingRecords.find((r) => r.map.id === id);
              if (!target) {
                sendJson(res, 404, { ok: false, error: 'Mapa no encontrado para eliminar.' });
                return;
              }
              const filePath = resolve(mapsDir, target.filename);
              if (existsSync(filePath)) {
                unlinkSync(filePath);
              }
              syncIndexManifest(mapsDir);
              sendJson(res, 200, { ok: true, deletedFilename: target.filename });
              return;
            }
          }

          sendJson(res, 405, { ok: false, error: 'Método o ruta no permitidos.' });
        } catch (err) {
          sendJson(res, 500, {
            ok: false,
            error: err instanceof Error ? err.message : 'Error interno gestionando public/maps/.',
          });
        }
      });
    },
  };
}
