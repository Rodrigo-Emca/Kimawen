export const CHARACTER_NAME_MIN_LENGTH = 3;
export const CHARACTER_NAME_MAX_LENGTH = 20;

const ALLOWED_NAME_PATTERN = /^[\p{L}\p{N}](?:[\p{L}\p{N} '-]*[\p{L}\p{N}])?$/u;
const HAS_AT_LEAST_ONE_LETTER = /\p{L}/u;

const RESERVED_SYSTEM_NAMES = new Set([
  'admin',
  'administrador',
  'moderador',
  'sistema',
  'soporte',
  'staff',
  'root',
  'null',
  'undefined',
  'kimawen',
  'gm',
]);

export function sanitizeCharacterName(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ');
}

export function normalizeCharacterName(raw) {
  return sanitizeCharacterName(raw).normalize('NFKC').toLowerCase();
}

export function validateCharacterNameFormat(raw) {
  const sanitized = sanitizeCharacterName(raw);
  const normalized = normalizeCharacterName(sanitized);

  if (sanitized.length === 0) {
    return {
      valid: false,
      available: false,
      code: 'empty',
      sanitized,
      normalized,
      message: 'Escribe un nombre para tu personaje.',
    };
  }

  if (sanitized.length < CHARACTER_NAME_MIN_LENGTH) {
    return {
      valid: false,
      available: false,
      code: 'too-short',
      sanitized,
      normalized,
      message: `El nombre debe tener al menos ${CHARACTER_NAME_MIN_LENGTH} caracteres.`,
    };
  }

  if (sanitized.length > CHARACTER_NAME_MAX_LENGTH) {
    return {
      valid: false,
      available: false,
      code: 'too-long',
      sanitized,
      normalized,
      message: `El nombre no puede superar ${CHARACTER_NAME_MAX_LENGTH} caracteres.`,
    };
  }

  if (!ALLOWED_NAME_PATTERN.test(sanitized) || !HAS_AT_LEAST_ONE_LETTER.test(sanitized)) {
    return {
      valid: false,
      available: false,
      code: 'invalid-chars',
      sanitized,
      normalized,
      message: 'Usa solo letras, números, espacios, guion o apóstrofe.',
    };
  }

  if (RESERVED_SYSTEM_NAMES.has(normalized)) {
    return {
      valid: false,
      available: false,
      code: 'reserved',
      sanitized,
      normalized,
      message: 'Ese nombre está reservado por el mundo de Kimawen.',
    };
  }

  return {
    valid: true,
    available: true,
    code: 'valid',
    sanitized,
    normalized,
    message: 'Nombre disponible.',
  };
}
