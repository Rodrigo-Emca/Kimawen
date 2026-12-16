import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const API_PREFIX = '/__dev/quiz';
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

function readJsonBody(req) {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks = [];
    let total = 0;
    const maxBytes = 512 * 1024;

    req.on('data', (chunk) => {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      total += buf.length;
      if (total > maxBytes) {
        rejectPromise(new Error('El payload del test supera el máximo permitido (512 KB).'));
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

function validateQuizPayload(quiz) {
  if (!quiz || typeof quiz !== 'object') {
    return 'Objeto de configuración del test inválido.';
  }
  if (
    !Number.isInteger(quiz.recommendationCount) ||
    quiz.recommendationCount < 3 ||
    quiz.recommendationCount > 6
  ) {
    return 'recommendationCount debe ser un entero entre 3 y 6.';
  }
  if (!quiz.profiles || typeof quiz.profiles !== 'object') {
    return 'Falta el bloque profiles.';
  }
  for (const key of STAT_KEYS) {
    const p = quiz.profiles[key];
    if (!p || typeof p.title !== 'string' || !p.title.trim() || typeof p.subtitle !== 'string' || !p.subtitle.trim()) {
      return `Perfil inválido para "${key}" (requiere title y subtitle).`;
    }
  }
  if (!Array.isArray(quiz.questions) || quiz.questions.length === 0) {
    return 'El test debe contener al menos una pregunta.';
  }
  const seenQ = new Set();
  for (let i = 0; i < quiz.questions.length; i++) {
    const q = quiz.questions[i];
    if (!q || typeof q.id !== 'string' || !q.id.trim()) {
      return `Pregunta #${i + 1} sin ID válido.`;
    }
    if (seenQ.has(q.id)) {
      return `ID de pregunta duplicado: "${q.id}".`;
    }
    seenQ.add(q.id);
    if (typeof q.chapter !== 'string' || !q.chapter.trim() || typeof q.prompt !== 'string' || !q.prompt.trim()) {
      return `Pregunta #${i + 1} requiere capítulo y enunciado.`;
    }
    if (!Array.isArray(q.options) || q.options.length < 2) {
      return `Pregunta #${i + 1} debe tener al menos 2 opciones.`;
    }
    const seenOpt = new Set();
    for (let j = 0; j < q.options.length; j++) {
      const opt = q.options[j];
      if (!opt || typeof opt.id !== 'string' || !opt.id.trim() || seenOpt.has(opt.id)) {
        return `Opción #${j + 1} de pregunta #${i + 1} con ID inválido o duplicado.`;
      }
      seenOpt.add(opt.id);
      if (typeof opt.label !== 'string' || !opt.label.trim()) {
        return `Opción #${j + 1} de pregunta #${i + 1} sin texto.`;
      }
      if (!opt.weights || typeof opt.weights !== 'object') {
        return `Opción #${j + 1} de pregunta #${i + 1} sin pesos.`;
      }
      let sum = 0;
      for (const key of STAT_KEYS) {
        const w = opt.weights[key];
        if (w === undefined || w === 0) continue;
        if (!Number.isInteger(w) || w < 0 || w > 5) {
          return `Peso inválido "${key}" en pregunta #${i + 1}, opción #${j + 1}.`;
        }
        sum += w;
      }
      if (sum <= 0) {
        return `Opción #${j + 1} de pregunta #${i + 1} debe sumar al menos 1 punto en algún atributo.`;
      }
    }
  }
  return null;
}

/**
 * Plugin EXCLUSIVO de desarrollo de Vite (`npm run dev`):
 * lee y guarda cambios del Test del Viajero directamente en
 * `src/core/characters/quiz-data.json`. Nunca se incluye en `vite build`.
 */
export function createDevQuizPlugin(quizFilePath) {
  return {
    name: 'kimawen-dev-quiz-fs',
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
            if (!existsSync(quizFilePath)) {
              sendJson(res, 404, { ok: false, error: 'quiz-data.json no encontrado.' });
              return;
            }
            const raw = readFileSync(quizFilePath, 'utf8');
            const quiz = JSON.parse(raw);
            sendJson(res, 200, { ok: true, quiz });
            return;
          }

          if (method === 'PUT') {
            const body = await readJsonBody(req);
            const quiz = body?.quiz;
            const validationError = validateQuizPayload(quiz);
            if (validationError) {
              sendJson(res, 400, { ok: false, error: validationError });
              return;
            }

            writeFileSync(quizFilePath, JSON.stringify(quiz, null, 2) + '\n', 'utf8');
            sendJson(res, 200, { ok: true, quiz });
            return;
          }

          sendJson(res, 405, { ok: false, error: 'Método HTTP no permitido.' });
        } catch (err) {
          sendJson(res, 500, {
            ok: false,
            error: err instanceof Error ? err.message : 'Error interno al guardar quiz-data.json.',
          });
        }
      });
    },
  };
}
