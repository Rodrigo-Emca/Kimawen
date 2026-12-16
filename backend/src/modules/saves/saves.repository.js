import { qualifyTable } from '../../db/pool.js';

function clonePayload(payload) {
  return payload && typeof payload === 'object' ? structuredClone(payload) : {};
}

function mapSaveRow(row) {
  if (!row) return null;
  return {
    playerId: row.player_id,
    characterName: row.character_name,
    characterNameNormalized: row.character_name_normalized,
    saveVersion: Number(row.save_version),
    schemaVersion: Number(row.schema_version),
    mapId: row.map_id,
    payload: clonePayload(row.payload),
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    updatedAt:
      row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

function createConflictError(serverSave) {
  const err = new Error(
    'Tu partida fue actualizada desde otro dispositivo. Elegí qué versión conservar.'
  );
  err.statusCode = 409;
  err.code = 'SAVE_CONFLICT';
  err.serverSave = serverSave;
  return err;
}

function createNameTakenError() {
  const err = new Error(
    'Ese nombre de personaje ya pertenece a otro viajero. Elegí otro nombre.'
  );
  err.statusCode = 409;
  err.code = 'NAME_TAKEN';
  return err;
}

export class MemorySavesRepository {
  constructor(initialSaves = []) {
    this.byPlayerId = new Map();
    for (const item of initialSaves) {
      if (item?.playerId) {
        this.byPlayerId.set(item.playerId, structuredClone(item));
      }
    }
  }

  async getByPlayerId(playerId) {
    const record = this.byPlayerId.get(playerId);
    return record ? structuredClone(record) : null;
  }

  async findOwnerByNormalizedName(normalizedName) {
    for (const record of this.byPlayerId.values()) {
      if (record.characterNameNormalized === normalizedName) {
        return { playerId: record.playerId };
      }
    }
    return null;
  }

  async upsertSave({
    playerId,
    characterName,
    characterNameNormalized,
    expectedVersion = null,
    forceOverwrite = false,
    schemaVersion = 1,
    mapId = 'valle-inicial',
    payload = {},
  }) {
    const current = this.byPlayerId.get(playerId) ?? null;

    if (!forceOverwrite && expectedVersion !== null && expectedVersion !== undefined) {
      const currentVersion = current ? current.saveVersion : 0;
      if (currentVersion !== expectedVersion) {
        throw createConflictError(current ? structuredClone(current) : null);
      }
    }

    for (const other of this.byPlayerId.values()) {
      if (
        other.playerId !== playerId &&
        other.characterNameNormalized === characterNameNormalized
      ) {
        throw createNameTakenError();
      }
    }

    const now = new Date().toISOString();
    const nextRecord = {
      playerId,
      characterName,
      characterNameNormalized,
      saveVersion: current ? current.saveVersion + 1 : 1,
      schemaVersion,
      mapId,
      payload: clonePayload(payload),
      createdAt: current ? current.createdAt : now,
      updatedAt: now,
    };

    this.byPlayerId.set(playerId, nextRecord);
    return structuredClone(nextRecord);
  }

  async deleteByPlayerId(playerId) {
    const existed = this.byPlayerId.delete(playerId);
    return { deleted: existed };
  }
}

export class PostgresSavesRepository {
  constructor(pool, schema = 'public') {
    this.pool = pool;
    this.schema = schema;
    this.savesTable = qualifyTable(schema, 'saves');
    this.playersTable = qualifyTable(schema, 'players');
  }

  async getByPlayerId(playerId) {
    const { rows } = await this.pool.query(
      `SELECT player_id, character_name, character_name_normalized,
              save_version, schema_version, map_id, payload, created_at, updated_at
       FROM ${this.savesTable}
       WHERE player_id = $1`,
      [playerId]
    );
    return mapSaveRow(rows[0] ?? null);
  }

  async findOwnerByNormalizedName(normalizedName) {
    const { rows } = await this.pool.query(
      `SELECT player_id
       FROM ${this.savesTable}
       WHERE character_name_normalized = $1
       LIMIT 1`,
      [normalizedName]
    );
    return rows[0] ? { playerId: rows[0].player_id } : null;
  }

  async upsertSave({
    playerId,
    playerEmail = '',
    playerDisplayName = '',
    characterName,
    characterNameNormalized,
    expectedVersion = null,
    forceOverwrite = false,
    schemaVersion = 1,
    mapId = 'valle-inicial',
    payload = {},
  }) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      // Asegura que exista el registro padre en public.players antes de guardar
      await client.query(
        `INSERT INTO ${this.playersTable} (id, email, display_name)
         VALUES ($1, $2, $3)
         ON CONFLICT (id) DO NOTHING`,
        [playerId, playerEmail ?? '', playerDisplayName ?? '']
      );

      const currentRes = await client.query(
        `SELECT player_id, character_name, character_name_normalized,
                save_version, schema_version, map_id, payload, created_at, updated_at
         FROM ${this.savesTable}
         WHERE player_id = $1
         FOR UPDATE`,
        [playerId]
      );
      const current = mapSaveRow(currentRes.rows[0] ?? null);

      if (!forceOverwrite && expectedVersion !== null && expectedVersion !== undefined) {
        const currentVersion = current ? current.saveVersion : 0;
        if (currentVersion !== expectedVersion) {
          await client.query('ROLLBACK');
          throw createConflictError(current);
        }
      }

      const nameConflict = await client.query(
        `SELECT player_id
         FROM ${this.savesTable}
         WHERE character_name_normalized = $1
           AND player_id <> $2
         LIMIT 1`,
        [characterNameNormalized, playerId]
      );
      if (nameConflict.rows.length > 0) {
        await client.query('ROLLBACK');
        throw createNameTakenError();
      }

      let savedRow;
      if (!current) {
        const insertRes = await client.query(
          `INSERT INTO ${this.savesTable} (
             player_id, character_name, character_name_normalized,
             save_version, schema_version, map_id, payload
           )
           VALUES ($1, $2, $3, 1, $4, $5, $6::jsonb)
           RETURNING player_id, character_name, character_name_normalized,
                     save_version, schema_version, map_id, payload, created_at, updated_at`,
          [
            playerId,
            characterName,
            characterNameNormalized,
            schemaVersion,
            mapId,
            JSON.stringify(payload),
          ]
        );
        savedRow = insertRes.rows[0];
      } else {
        const nextVersion = current.saveVersion + 1;
        const updateRes = await client.query(
          `UPDATE ${this.savesTable}
           SET character_name = $2,
               character_name_normalized = $3,
               save_version = $4,
               schema_version = $5,
               map_id = $6,
               payload = $7::jsonb,
               updated_at = NOW()
           WHERE player_id = $1
           RETURNING player_id, character_name, character_name_normalized,
                     save_version, schema_version, map_id, payload, created_at, updated_at`,
          [
            playerId,
            characterName,
            characterNameNormalized,
            nextVersion,
            schemaVersion,
            mapId,
            JSON.stringify(payload),
          ]
        );
        savedRow = updateRes.rows[0];
      }

      await client.query('COMMIT');
      return mapSaveRow(savedRow);
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Ignorar rollback redundante
      }
      if (error?.code === '23505') {
        throw createNameTakenError();
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async deleteByPlayerId(playerId) {
    const { rowCount } = await this.pool.query(
      `DELETE FROM ${this.savesTable} WHERE player_id = $1`,
      [playerId]
    );
    return { deleted: rowCount > 0 };
  }
}
