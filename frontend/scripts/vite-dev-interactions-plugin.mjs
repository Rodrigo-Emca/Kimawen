import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const API_PREFIX = '/__dev/interactions';

function readJsonBody(req) {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks = [];
    let total = 0;
    const maxBytes = 512 * 1024;

    req.on('data', (chunk) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      total += buf.length;
      if (total > maxBytes) {
        rejectPromise(new Error('El payload de interactividad supera el máximo permitido (512 KB).'));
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

function validateGameplayConfigPayload(config) {
  if (!config || typeof config !== 'object') {
    return 'Objeto de configuración de interactividad inválido.';
  }
  if (config.schemaVersion !== 1) {
    return 'schemaVersion debe ser 1.';
  }
  if (!Array.isArray(config.items) || config.items.length === 0) {
    return 'Debe existir al menos un ítem.';
  }

  const ids = new Set();
  for (let i = 0; i < config.items.length; i += 1) {
    const item = config.items[i];
    if (!item || typeof item.id !== 'string' || !item.id.trim()) {
      return `Ítem #${i + 1} sin ID válido.`;
    }
    if (ids.has(item.id)) {
      return `ID de ítem duplicado: "${item.id}".`;
    }
    ids.add(item.id);
    if (typeof item.name !== 'string' || !item.name.trim()) {
      return `El ítem "${item.id}" requiere nombre.`;
    }
    if (!Number.isInteger(item.maxStack) || item.maxStack < 1 || item.maxStack > 999) {
      return `maxStack inválido en "${item.id}".`;
    }
    if (item.category === 'tool') {
      const ts = item.toolStats;
      if (
        !ts ||
        typeof ts !== 'object' ||
        typeof ts.attackDamage !== 'number' ||
        !Number.isFinite(ts.attackDamage) ||
        ts.attackDamage < 0 ||
        typeof ts.hitsPerSecond !== 'number' ||
        !Number.isFinite(ts.hitsPerSecond) ||
        ts.hitsPerSecond <= 0 ||
        ts.hitsPerSecond > 10
      ) {
        return `Estadísticas de herramienta inválidas en "${item.id}".`;
      }
    }
    if (item.category === 'seed') {
      const cp = item.cropProfile;
      if (
        !cp ||
        typeof cp !== 'object' ||
        typeof cp.waterIntervalSec !== 'number' ||
        cp.waterIntervalSec < 1 ||
        typeof cp.sproutAfterSec !== 'number' ||
        cp.sproutAfterSec < 1 ||
        typeof cp.fruitAfterSec !== 'number' ||
        cp.fruitAfterSec < 1 ||
        typeof cp.harvestItemId !== 'string' ||
        !cp.harvestItemId.trim()
      ) {
        return `Perfil de cultivo inválido en semilla "${item.id}".`;
      }
    }
  }

  if (!config.objects || typeof config.objects !== 'object' || Array.isArray(config.objects)) {
    return 'Falta el diccionario objects.';
  }
  for (const [assetId, cfg] of Object.entries(config.objects)) {
    if (!cfg || typeof cfg !== 'object' || cfg.assetId !== assetId) {
      return `Configuración de objeto inválida para "${assetId}".`;
    }
    if (cfg.mode === 'harvestable') {
      if (typeof cfg.maxHp !== 'number' || !Number.isFinite(cfg.maxHp) || cfg.maxHp <= 0) {
        return `El objeto recolectable "${assetId}" requiere maxHp > 0.`;
      }
      if (
        cfg.rarityTier !== undefined &&
        (!Number.isInteger(cfg.rarityTier) || cfg.rarityTier < 1 || cfg.rarityTier > 5)
      ) {
        return `rarityTier inválido en "${assetId}" (1..5).`;
      }
      if (cfg.regrowth?.enabled) {
        if (
          typeof cfg.regrowth.sproutAfterSec !== 'number' ||
          cfg.regrowth.sproutAfterSec < 1 ||
          typeof cfg.regrowth.adultAfterSproutSec !== 'number' ||
          cfg.regrowth.adultAfterSproutSec < 1
        ) {
          return `Tiempos de regeneración inválidos en "${assetId}".`;
        }
      }
      if (!Array.isArray(cfg.drops)) {
        return `Falta el arreglo drops en "${assetId}".`;
      }
      for (const drop of cfg.drops) {
        if (!ids.has(drop.itemId)) {
          return `Drop en "${assetId}" referencia ítem inexistente "${drop.itemId}".`;
        }
      }
    }
  }

  return null;
}

/**
 * Plugin EXCLUSIVO de desarrollo de Vite (`npm run dev`):
 * lee y guarda la configuración de interactividad de objetos, herramientas y semillas
 * directamente en `src/core/gameplay/gameplay-data.json`. Nunca se incluye en `vite build`.
 */
export function createDevInteractionsPlugin(filePath) {
  return {
    name: 'kimawen-dev-interactions-fs',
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
            if (!existsSync(filePath)) {
              sendJson(res, 404, { ok: false, error: 'gameplay-data.json no encontrado.' });
              return;
            }
            const raw = readFileSync(filePath, 'utf8');
            const config = JSON.parse(raw);
            sendJson(res, 200, { ok: true, config });
            return;
          }

          if (method === 'PUT') {
            const body = await readJsonBody(req);
            const config = body?.config;
            const validationError = validateGameplayConfigPayload(config);
            if (validationError) {
              sendJson(res, 400, { ok: false, error: validationError });
              return;
            }

            writeFileSync(filePath, JSON.stringify(config, null, 2) + '\n', 'utf8');
            sendJson(res, 200, { ok: true, config });
            return;
          }

          sendJson(res, 405, { ok: false, error: 'Método HTTP no permitido.' });
        } catch (err) {
          sendJson(res, 500, {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : 'Error interno al guardar gameplay-data.json.',
          });
        }
      });
    },
  };
}
