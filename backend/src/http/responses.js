import { buildCorsHeaders } from './cors.js';

const DEFAULT_MAX_BODY_BYTES = 32 * 1024;

export function sendJson(res, statusCode, payload, corsOrigin = '*') {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...buildCorsHeaders(corsOrigin),
  });
  res.end(body);
}

export function sendError(res, statusCode, message, corsOrigin = '*', extra = {}) {
  sendJson(res, statusCode, { error: message, ...extra }, corsOrigin);
}

export function readJsonBody(req, maxBytes = DEFAULT_MAX_BODY_BYTES) {
  // Soporte transparente para runtimes serverless (ej. Vercel) que pueden pre-parsear req.body
  if (req.body !== undefined) {
    if (typeof req.body === 'string') {
      const raw = req.body.trim();
      if (!raw) {
        return Promise.reject(
          Object.assign(new Error('El cuerpo JSON no puede estar vacío.'), { statusCode: 400 })
        );
      }
      try {
        return Promise.resolve(JSON.parse(raw));
      } catch {
        return Promise.reject(
          Object.assign(new Error('JSON inválido en el cuerpo de la petición.'), { statusCode: 400 })
        );
      }
    }
    if (req.body && typeof req.body === 'object') {
      return Promise.resolve(req.body);
    }
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        reject(Object.assign(new Error('El cuerpo excede el tamaño máximo permitido.'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        reject(Object.assign(new Error('El cuerpo JSON no puede estar vacío.'), { statusCode: 400 }));
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('JSON inválido en el cuerpo de la petición.'), { statusCode: 400 }));
      }
    });

    req.on('error', reject);
  });
}
