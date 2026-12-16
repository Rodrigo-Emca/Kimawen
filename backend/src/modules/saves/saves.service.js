import { validateCharacterNameFormat } from '../characters/character-name.validator.js';

export const MAX_SAVE_PAYLOAD_BYTES = 256 * 1024;
export const SUPPORTED_SAVE_SCHEMA_VERSION = 1;

function createValidationError(message, code = 'INVALID_SAVE') {
  const err = new Error(message);
  err.statusCode = 400;
  err.code = code;
  return err;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeMapId(raw) {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return 'valle-inicial';
  if (value.length > 80) {
    throw createValidationError('El identificador del mapa es demasiado largo.', 'INVALID_MAP_ID');
  }
  return value;
}

export class SavesService {
  constructor(repository) {
    this.repository = repository;
  }

  async getPlayerSave(playerId) {
    const save = await this.repository.getByPlayerId(playerId);
    return {
      hasSave: Boolean(save),
      save,
    };
  }

  async savePlayerState(user, body) {
    if (!isPlainObject(body)) {
      throw createValidationError('El cuerpo de guardado debe ser un objeto JSON.');
    }

    if (!isPlainObject(body.payload)) {
      throw createValidationError('El campo payload de la partida es obligatorio y debe ser un objeto.');
    }

    const payloadBytes = Buffer.byteLength(JSON.stringify(body.payload), 'utf8');
    if (payloadBytes > MAX_SAVE_PAYLOAD_BYTES) {
      const err = new Error('La partida excede el tamaño máximo permitido (256 KB).');
      err.statusCode = 413;
      err.code = 'PAYLOAD_TOO_LARGE';
      throw err;
    }

    const rawCharacterName =
      typeof body.characterName === 'string'
        ? body.characterName
        : typeof body.payload?.character?.name === 'string'
          ? body.payload.character.name
          : '';

    const nameCheck = validateCharacterNameFormat(rawCharacterName);
    if (!nameCheck.valid) {
      throw createValidationError(nameCheck.message, `INVALID_NAME_${nameCheck.code.toUpperCase()}`);
    }

    const rawSchemaVersion =
      body.schemaVersion ?? body.payload?.schemaVersion ?? SUPPORTED_SAVE_SCHEMA_VERSION;
    const schemaVersion = Number(rawSchemaVersion);
    if (!Number.isInteger(schemaVersion) || schemaVersion < 1) {
      throw createValidationError('schemaVersion debe ser un entero mayor o igual a 1.');
    }

    let expectedVersion = null;
    if (body.expectedVersion !== undefined && body.expectedVersion !== null) {
      const parsed = Number(body.expectedVersion);
      if (!Number.isInteger(parsed) || parsed < 0) {
        throw createValidationError('expectedVersion debe ser un entero mayor o igual a 0.');
      }
      expectedVersion = parsed;
    }

    const forceOverwrite = Boolean(body.forceOverwrite);
    const mapId = sanitizeMapId(body.mapId ?? body.payload?.location?.mapId ?? 'valle-inicial');

    const normalizedPayload = {
      ...body.payload,
      schemaVersion,
      character: isPlainObject(body.payload.character)
        ? { ...body.payload.character, name: nameCheck.sanitized }
        : { name: nameCheck.sanitized },
    };

    const save = await this.repository.upsertSave({
      playerId: user.id,
      playerEmail: user.email ?? '',
      playerDisplayName: user.name ?? '',
      characterName: nameCheck.sanitized,
      characterNameNormalized: nameCheck.normalized,
      expectedVersion,
      forceOverwrite,
      schemaVersion,
      mapId,
      payload: normalizedPayload,
    });

    return { save };
  }

  async deletePlayerSave(playerId) {
    return this.repository.deleteByPlayerId(playerId);
  }

  async checkCharacterNameAvailability(rawName, requesterPlayerId = null) {
    const formatCheck = validateCharacterNameFormat(rawName);
    if (!formatCheck.valid) {
      return formatCheck;
    }

    const existingOwner = await this.repository.findOwnerByNormalizedName(formatCheck.normalized);
    if (existingOwner && existingOwner.playerId !== requesterPlayerId) {
      return {
        ...formatCheck,
        valid: false,
        available: false,
        code: 'taken',
        message: 'Ese nombre ya pertenece a otro viajero. Prueba con otro o usa Aleatorio.',
      };
    }

    return formatCheck;
  }
}
